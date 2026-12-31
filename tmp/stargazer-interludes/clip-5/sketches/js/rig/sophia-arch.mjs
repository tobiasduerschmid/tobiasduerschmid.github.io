// Outer envelope of the rigid upper dental arch, in skull millimetres.
// Each radial section touches the incisal edge, enamel and gum in turn.
// Sample contacts on the inside of the cheek after resolving lip contact.
const slopes=[-.6,-.25,-.08,0,.13,.24,.4,.67,1.,1.5,2.4,4.];
const size=301,mid=150,rate=108;
const fade=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
function profile(meta,buf,rest){
  const index=new Uint16Array(buf,...meta.components[1]);
  const tint=new Float32Array(buf,...meta.tint);
  const datum=16958;
  const origin=[rest.getX(datum),rest.getY(datum)+.030,rest.getZ(datum)-.034];
  const crown=new Map();
  let anchor=0,best=1e6;
  for(let i=meta.teeth[0];i<meta.teeth[1];i++){
    if(tint[4*i]<.96)continue;
    const x=1e3*(rest.getX(i)-origin[0]),y=1e3*(rest.getY(i)-origin[1]),z=1e3*(rest.getZ(i)-origin[2]);
    const u=mid+rate*Math.atan2(x,z);
    if(z<.2)continue;
    crown.set(i,{u,y,r:Math.hypot(x,z)});
    const near=Math.abs(x)+Math.abs(y+1.);
    if(near<best){best=near;anchor=i;}
  }
  const span=new Float32Array(size*slopes.length).fill(-64);
  function edge(a,b){
    const lo=Math.max(0,Math.ceil(a.u)),hi=Math.min(size-1,Math.floor(b.u));
    if(lo>hi||a.u===b.u)return;
    for(let k=lo;k<=hi;k++){
      const t=(k-a.u)/(b.u-a.u);
      const r=a.r+t*(b.r-a.r),y=a.y+t*(b.y-a.y);
      let col=k;
      for(const slope of slopes){
        span[col]=Math.max(span[col],r-y*slope);
        col+=size;
      }
    }
  }
  for(let j=0;j<index.length;j+=3){
    const a=crown.get(index[j]),b=crown.get(index[j+1]),c=crown.get(index[j+2]);
    if(a&&b&&c){edge(a,b);edge(b,c);edge(c,a);}
  }
  // Bridge between crowns, without stretching the limit along the jaw.
  const smooth=span.slice();
  for(let j=3;j<smooth.length-3;j++){
    smooth[j]=Math.max(span[j],.5*(span[j+1]+span[j-1])-.012,.5*(span[j+2]+span[j-2])-.046,.5*(span[j+3]+span[j-3])-.081);
  }
  const links=new Map(),sites=[],weights=[],pairs=[];
  for(let i=0;i<meta.teeth[0];i++){
    const x=1e3*(rest.getX(i)-origin[0]),y=1e3*(rest.getY(i)-origin[1]),z=1e3*(rest.getZ(i)-origin[2]);
    if(Math.abs(x)>34.||z<.0||Math.abs(y)>16.)continue;
    const w=fade(2.,12.,z)*fade(14.,10.,Math.abs(y))*fade(31.,25.,Math.abs(x))*fade(0.,.20,-tint[4*i+3]);
    links.set(i,sites.length);
    sites.push(3*i);weights.push(w);
  }
  const face=new Uint16Array(buf,...meta.components[0]);
  const arcs=sites.map(()=>[]);
  for(let i=0;i<face.length;i+=3){
    const a=links.get(face[i]),b=links.get(face[i+1]),c=links.get(face[i+2]);
    if(a===undefined||b===undefined||c===undefined)continue;
    const at=pairs.length/3;
    pairs.push(a,b,c);
    arcs[a].push(at,b,c);arcs[b].push(at,c,a);arcs[c].push(at,a,b);
  }
  const edges=Uint16Array.from(pairs);
  const runs=Uint32Array.from(arcs.map(arr=>arr.length).concat(0));
  let end=0;
  for(let j=0;j<runs.length;j++){const count=runs[j];runs[j]=end;end+=count;}
  const incident=Uint16Array.from(arcs.flat());
  const offset=origin.map((value,k)=>1e3*(rest.array[3*anchor+k]-value));
  return {anchor:3*anchor,offset,smooth,sites,weights,edges,runs,incident};
}

export function enamelPressure(meta,buf,{position,rest}){
  const {anchor,offset,smooth,sites,weights,edges,runs,incident}=profile(meta,buf,rest);
  const arr=()=>new Float32Array(sites.length);
  const pressure=arr(),ux=arr(),uz=arr();
  const costs=new Float32Array(edges.length/3);
  const queued=new Uint8Array(sites.length),queue=new Uint16Array(sites.length);
  return (b,effort,bite)=>{
    const p=position.array;
    const gap=.074,give=.61;
    pressure.fill(0);
    for(let j=0;j<sites.length;j++){
      const i=sites[j],dx=p[i]-p[anchor],dy=p[i+1]-p[anchor+1],dz=p[i+2]-p[anchor+2];
      const x=1e3*(dx*b[0]+dy*b[1]+dz*b[2])+offset[0];
      const y=1e3*(dx*b[4]+dy*b[5]+dz*b[6])+offset[1];
      const z=1e3*(dx*b[8]+dy*b[9]+dz*b[10])+offset[2];
      const r=Math.sqrt(x*x+z*z);
      ux[j]=x/r;uz[j]=z/r;
      if(weights[j]===0||y< -4.5||z<=2.)continue;
      const f=mid+rate*Math.atan2(x,z),k=Math.floor(f);
      if(k<0||k>=size-1)continue;
      const t=f-k;
      let rim=100,a=k;
      for(const m of slopes){
        const d=(1.-t)*smooth[a]+t*smooth[a+1]+m*y;
        rim=Math.min(rim,d);
        a+=size;
      }
      const front=bite*fade(14.5,9.0,Math.abs(x));
      const depth=rim+gap+.035*(1.-front)-.063*front-r;
      const width=.7-.61*front;
      if(depth< -width)continue;
      const travel=depth<width?(depth+width)**2/(4.*width):depth;
      // Fade through the last few millimetres of the arch so the
      // inside of a moving cheek crosses the end continuously.
      const end=fade(mid,mid-16,Math.abs(f-mid))*fade(2.,4.,z);
      pressure[j]=end*weights[j]*travel;
    }
    // Let the pressure spread through connected tissue. Pushing just
    // one point to the crown can pinch a narrow strip of cheek flat.
    // Bound displacement gradients across the shortest altitude,
    // including triangles almost folded together at a commissure.
    for(let j=0;j<edges.length;j+=3){
      const a=sites[edges[j]],b=sites[edges[j+1]],c=sites[edges[j+2]];
      const x=p[a]-p[c],y=p[a+1]-p[c+1],z=p[a+2]-p[c+2];
      const u=p[b]-p[c],v=p[b+1]-p[c+1],w=p[b+2]-p[c+2];
      const area=(y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2;
      const side=Math.max(x*x+y*y+z*z,u*u+v*v+w*w,(x-u)**2+(y-v)**2+(z-w)**2,1.e-16);
      costs[j/3]=give*1e3*Math.sqrt(area/side);
    }
    let first=0,end=0;
    for(let j=0;j<sites.length;j++)if(pressure[j]>0){
      queue[end++]=j;queued[j]=1;
    }
    while(first<end){
      const index=queue[first++%sites.length];
      queued[index]=0;
      for(let k=runs[index];k<runs[index+1];k+=3){
        const depth=pressure[index]-costs[incident[k]];
        for(let side=1;side<=2;side++){
          const j=incident[k+side];
          if(pressure[j]+1.e-5>=depth)continue;
          pressure[j]=depth;
          if(!queued[j]){queue[end++%sites.length]=j;queued[j]=1;}
        }
      }
    }
    for(let j=0;j<sites.length;j++){
      if(pressure[j]===0)continue;
      const i=sites[j],ax=ux[j],az=uz[j];
      const force=effort*.001*pressure[j];
      p[i]+=force*(ax*b[0]+az*b[8]);
      p[i+1]+=force*(ax*b[1]+az*b[9]);
      p[i+2]+=force*(ax*b[2]+az*b[10]);
    }
  };
}

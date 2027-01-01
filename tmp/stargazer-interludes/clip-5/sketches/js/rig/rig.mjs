// One person's own MetaHuman face rig, evaluated as Epic's RigLogic does it (Unreal Engine 5.9, highest level of detail):
//   control board -> raw controls -> neck solver -> products of controls -> joints, blend shape weights, animated maps.
// Pure arithmetic without a page or a renderer; tools/sets/rig/prove.mjs holds it against Epic's own library.
// The tables come from faces/rig/<key>.{json,bin} (tools/sets/rig/compile_rig.py). Lengths inside: centimetres, DNA space.
const clamp01=x=>x<0?0:x>1?1:x;
const rad=Math.PI/180;
const kinds={f4:Float32Array,u2:Uint16Array,u4:Uint32Array,i2:Int16Array};

/** Euler angles in degrees to a quaternion, in the DNA's order. */
function quaternion(x,y,z,out,o){
  const a=x*rad/2,b=y*rad/2,c=z*rad/2;
  const sx=Math.sin(a),sy=Math.sin(b),sz=Math.sin(c),cx=Math.cos(a),cy=Math.cos(b),cz=Math.cos(c);
  out[o]=sx*cy*cz-cx*sy*sz;out[o+1]=cx*sy*cz+sx*cy*sz;out[o+2]=cx*cy*sz-sx*sy*cz;out[o+3]=cx*cy*cz+sx*sy*sz;
}
function times(a,i,b,j,out,o){
  const ax=a[i],ay=a[i+1],az=a[i+2],aw=a[i+3],bx=b[j],by=b[j+1],bz=b[j+2],bw=b[j+3];
  out[o]=aw*bx+ax*bw+ay*bz-az*by;out[o+1]=aw*by-ax*bz+ay*bw+az*bx;out[o+2]=aw*bz+ax*by-ay*bx+az*bw;out[o+3]=aw*bw-ax*bx-ay*by-az*bz;
}

// Epic's conditional table. Rows of the same input and output lie in one run; the first row of a run whose range holds the input counts.
function table(link,range,outputs){
  return (inputs,out)=>{
    out.fill(0,0,outputs);
    for(let row=0,done=-1;row<link.length/2;row++){
      const i=link[2*row],o=link[2*row+1],id=i*65536+o;
      if(id===done)continue;
      done=-1;
      const v=inputs[i];
      if(v>=range[4*row]&&v<=range[4*row+1]){out[o]+=range[4*row+2]*v+range[4*row+3];done=id;}
    }
    for(let o=0;o<outputs;o++)out[o]=clamp01(out[o]);
  };
}

// The interpolative solver that finds the neck's corrective weights from the rotations of neck_01, neck_02 and head.
function neckSolver(b){
  const inputs=b['rbf.in'],target=b['rbf.target'],scale=b['rbf.scale'],each=b['rbf.count'],to=b['rbf.out'],share=b['rbf.weight'];
  const n=scale.length,w=inputs.length,radius=b['rbf.kind'][5]*rad,threshold=b['rbf.kind'][6];
  const kernel=(a,i,c,j)=>{
    let sum=0;
    for(let q=0;q<w;q+=4){
      const dot=a[i+q]*c[j+q]+a[i+q+1]*c[j+q+1]+a[i+q+2]*c[j+q+2]+a[i+q+3]*c[j+q+3],square=dot*dot;
      const arc=square>1?0:Math.acos(2*square-1);
      sum+=arc*arc;
    }
    return Math.exp(-Math.sqrt(sum)/(radius*radius));
  };
  // Invert the matrix of the poses' influence on each other, once.
  const m=Array.from({length:n},(_,i)=>Float64Array.from({length:2*n},(_,j)=>j<n?kernel(target,i*w,target,j*w):+(j-n===i)));
  for(let c=0;c<n;c++){
    let p=c;
    for(let r=c+1;r<n;r++)if(Math.abs(m[r][c])>Math.abs(m[p][c]))p=r;
    [m[c],m[p]]=[m[p],m[c]];
    const d=1/m[c][c];
    for(let j=0;j<2*n;j++)m[c][j]*=d;
    for(let r=0;r<n;r++){
      const f=m[r][c];
      if(r!==c&&f)for(let j=0;j<2*n;j++)m[r][j]-=f*m[c][j];
    }
  }
  const now=new Float64Array(w),near=new Float64Array(n),weight=new Float64Array(n);
  return raw=>{
    for(let i=0;i<w;i++)now[i]=raw[inputs[i]];
    for(let i=0;i<n;i++)near[i]=kernel(target,i*w,now,0);
    let sum=0;
    for(let i=0;i<n;i++){
      let v=0;
      for(let j=0;j<n;j++)v+=m[i][n+j]*near[j];
      sum+=weight[i]=clamp01(v);
    }
    const even=sum>1?1/sum:1;
    for(let i=0,k=0;i<n;i++){
      const v=weight[i]*even*scale[i];
      for(let e=each[i];e>0;e--,k++)if(v>threshold)raw[to[k]]+=share[k]*v;
    }
  };
}

const necks=['neck_01','neck_02','head'];

export class Rig{
  constructor(meta,buffer){
    const b={};
    for(const [name,[kind,at,length]] of Object.entries(meta.block))b[name]=new kinds[kind](buffer,at,length);
    Object.assign(this,{meta,block:b,points:meta.points,joints:meta.joints.length});
    this.number=new Map(meta.controls.map((name,i)=>[name,i]));
    this.neck=necks.map(name=>meta.joints.indexOf(name));
    this.neckControl=this.number.get('neck_01.qx');
    this.inputs=new Float64Array(meta.inputs);
    this.weights=new Float32Array(meta.shapes.length);
    this.maps=new Float32Array(meta.maps.length);
    this.delta=new Float64Array(9*this.joints);
    this.board=table(b['gui.link'],b['gui.range'],meta.controls.length);
    this.mapped=table(b['map.link'],b['map.range'],meta.maps.length);
    this.solveNeck=b['rbf.in']?neckSolver(b):()=>{};
    // Products: the factors of one output lie together.
    const link=b['psd.link'],products=new Map();
    for(let i=0;i<link.length/2;i++){
      const row=link[2*i];
      if(!products.has(row))products.set(row,{row,from:[],gain:1});
      const p=products.get(row);
      p.from.push(link[2*i+1]);p.gain*=b['psd.value'][i];
    }
    this.products=[...products.values()];
    const bind=this.bind=this.chain(null,null);
    // From the bind pose into each joint's own space: the inverse of rotation and place (scale is 1 in every neutral joint).
    this.inverse=bind;
    this.matrices=new Float32Array(12*this.joints);
    /** Where the neutral shape stands (cm). The film's own shape may lie elsewhere: see seat(). */
    this.rest=Float32Array.from(b.position);
    this.jointMove=null;
  }

  /** The film's rest shape (cm) in place of the DNA's; `moved` joints (Map index -> [x,y,z] cm) stand elsewhere than in the DNA. */
  seat(rest,moved=null){
    this.rest=Float32Array.from(rest);
    if(moved){this.jointMove=moved;this.bind=this.inverse=this.chain(null,null);}
  }

  /** Raw controls from numbers by name; names of Epic's control board go through the rig's own table. Unknown names throw. */
  read(values,into=new Float64Array(this.meta.controls.length)){
    into.fill(0);
    for(let k=0;k<3;k++)into[this.neckControl+4*k+3]=1;
    let board=null;
    for(const [name,value] of Object.entries(values)){
      const i=this.number.get(name);
      if(i!==undefined){into[i]+=value;continue;}
      const j=this.meta.board.indexOf(name.replace(/^CTRL_/,''));
      if(j<0)throw Error('No such control on this rig: '+name);
      (board??=new Float64Array(this.meta.board.length))[j]=value;
    }
    if(board){
      const out=new Float64Array(into.length);
      this.board(board,out);
      for(let i=0;i<this.neckControl;i++)into[i]+=out[i];
    }
    return into;
  }

  /** RAW: one number per raw control. Fills `weights`, `maps`, `delta` (nine numbers a joint: place, angles, scale). */
  evaluate(raw){
    const x=this.inputs,b=this.block,n=this.meta.controls.length;
    x.fill(0);
    for(let i=0;i<n;i++)x[i]=raw[i];
    this.solveNeck(x);
    const product=this.products.map(({from,gain})=>{
      let v=gain;
      for(const i of from)v*=clamp01(x[i]);
      return Math.min(1,v);
    });
    for(let i=0;i<product.length;i++)x[this.products[i].row]=product[i];
    const start=b['joint.start'],attr=b['joint.attr'],value=b['joint.value'],d=this.delta;
    d.fill(0);
    for(let i=0;i<x.length;i++){
      const v=x[i];
      if(v)for(let k=start[i],end=start[i+1];k<end;k++)d[attr[k]]+=v*value[k];
    }
    const from=b['shape.in'];
    for(let i=0;i<from.length;i++)this.weights[i]=x[from[i]];
    this.mapped(x,this.maps);
    return this;
  }

  // Unreal's composition of a chain of bones: place, rotation and scale apart, so that a scaled parent never shears its child.
  chain(delta,raw){
    const b=this.block,n=this.joints,parent=b['joint.parent'],t0=b['joint.t'],r0=b['joint.r'];
    const t=new Float64Array(3*n),q=new Float64Array(4*n),s=new Float64Array(3*n).fill(1);
    const local=new Float64Array(4),turn=new Float64Array(4),l=new Float64Array(3);
    this.neutral??=(()=>{const all=new Float64Array(4*n);for(let j=0;j<n;j++)quaternion(r0[3*j],r0[3*j+1],r0[3*j+2],all,4*j);return all;})();
    for(let j=0;j<n;j++){
      for(let k=0;k<4;k++)local[k]=this.neutral[4*j+k];
      for(let k=0;k<3;k++){l[k]=t0[3*j+k]+(delta?delta[9*j+k]:0);if(delta)s[3*j+k]+=delta[9*j+6+k];}
      if(delta){quaternion(delta[9*j+3],delta[9*j+4],delta[9*j+5],turn,0);times(local,0,turn,0,local,0);}
      const e=raw?this.neck.indexOf(j):-1;
      if(e>=0)times(local,0,raw,this.neckControl+4*e,local,0);
      const p=parent[j];
      if(p===j){t.set(l,3*j);q.set(local,4*j);}
      else{
        const x=q[4*p],y=q[4*p+1],z=q[4*p+2],w=q[4*p+3],a=l[0]*s[3*p],c=l[1]*s[3*p+1],e2=l[2]*s[3*p+2];
        const u=2*(y*e2-z*c),v=2*(z*a-x*e2),o=2*(x*c-y*a);
        t[3*j]=t[3*p]+a+w*u+y*o-z*v;t[3*j+1]=t[3*p+1]+c+w*v+z*u-x*o;t[3*j+2]=t[3*p+2]+e2+w*o+x*v-y*u;
        times(q,4*p,local,0,q,4*j);
        for(let k=0;k<3;k++)s[3*j+k]*=s[3*p+k];
      }
      const move=this.jointMove?.get(j);
      if(move)for(let k=0;k<3;k++)t[3*j+k]+=move[k];
      const size=1/Math.hypot(q[4*j],q[4*j+1],q[4*j+2],q[4*j+3]);
      for(let k=0;k<4;k++)q[4*j+k]*=size;
    }
    return {t,q,s};
  }

  /**
   * What each joint does to a point of the bind pose: three rows of four numbers a joint, centimetres.
   * RAW gives the neck's rotations when they are part of the rig's own chain; the film passes null and lays its neck over it.
   */
  pose(raw=null){
    const {t,q,s}=this.chain(this.delta,raw),B=this.inverse,out=this.matrices;
    const a=new Float64Array(9),c=new Float64Array(9);
    const matrix=(q,i,m)=>{
      const x=q[i],y=q[i+1],z=q[i+2],w=q[i+3];
      m[0]=1-2*(y*y+z*z);m[1]=2*(x*y-w*z);m[2]=2*(x*z+w*y);m[3]=2*(x*y+w*z);m[4]=1-2*(x*x+z*z);m[5]=2*(y*z-w*x);m[6]=2*(x*z-w*y);m[7]=2*(y*z+w*x);m[8]=1-2*(x*x+y*y);
    };
    for(let j=0;j<this.joints;j++){
      matrix(q,4*j,a);matrix(B.q,4*j,c);
      for(let r=0;r<3;r++){
        let shift=t[3*j+r];
        for(let k=0;k<3;k++){
          let v=0;
          for(let e=0;e<3;e++)v+=a[3*r+e]*s[3*j+e]*c[3*k+e];
          out[12*j+4*r+k]=v;
          shift-=v*B.t[3*j+k];
        }
        out[12*j+4*r+3]=shift;
      }
    }
    return out;
  }

  /** The posed points on the processor (cm), for tests and for whoever needs single points: `only` lists them. */
  surface(out=new Float32Array(3*this.points)){
    const b=this.block,start=b['shape.start'],at=b['shape.at'],delta=b['shape.delta'],scale=b['shape.scale'],w=this.weights;
    const p=this.shaped??=new Float32Array(3*this.points);
    p.set(this.rest);
    for(let s=0;s<w.length;s++){
      const g=w[s]*scale[s];
      if(g)for(let k=start[s],end=start[s+1];k<end;k++){
        const i=3*at[k],d=3*k;
        p[i]+=g*delta[d];p[i+1]+=g*delta[d+1];p[i+2]+=g*delta[d+2];
      }
    }
    const first=b['skin.start'],joint=b['skin.joint'],share=b['skin.weight'],m=this.matrices;
    for(let i=0;i<this.points;i++){
      const px=p[3*i],py=p[3*i+1],pz=p[3*i+2];
      let x=0,y=0,z=0,sum=0;
      for(let k=first[i],end=first[i+1];k<end;k++){
        const g=share[k],o=12*joint[k];
        x+=g*(m[o]*px+m[o+1]*py+m[o+2]*pz+m[o+3]);
        y+=g*(m[o+4]*px+m[o+5]*py+m[o+6]*pz+m[o+7]);
        z+=g*(m[o+8]*px+m[o+9]*py+m[o+10]*pz+m[o+11]);
        sum+=g;
      }
      out[3*i]=x/sum;out[3*i+1]=y/sum;out[3*i+2]=z/sum;
    }
    return out;
  }
}

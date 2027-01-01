// Cheek and neck as the hair that hangs before them meets them. The hair goes with the head and the neck turns under it, so the skin below a
// tendril is another one in every picture. Here the skin of the moment is a height field round the axis of the neck: a small picture whose
// points are distances from that axis, made anew whenever the face is posed. Two things read it, both on the graphics card:
//   keepsOff     loose hair that comes after a turn of the head stays outside the skin
//   tendrilShade the soft shadow of the tendrils: every hair lays its own faint line on the skin, away from the strongest lamp. Hairs that
//                hang together add up to one shadow, close and dark where they touch, wide and faint where they stand off
import * as T from '/three/three.module.js';
import {hanging} from './film-groom-light.mjs';
import {follows} from './crew/follow.mjs';

const around=112,layers=46,layer=.004,above=.022;     // cells round the neck, cells from top to bottom and their height in metres
const turn=2*Math.PI;

export const skinField=`
  uniform sampler2D skinRound;
  uniform vec4 neckAxis;   // x and z of the axis, height of the upper edge, 1 when there is a field
  float skinAt(vec2 way,float y){
    return textureLod(skinRound,vec2(atan(way.x,way.y)/${turn.toFixed(7)},(neckAxis.z-y)/${(layers*layer).toFixed(4)}),0.).r;
  }`;

/** Below the ear only: P has gone from REST with the lag of the hair and may not have come nearer to the skin than a hair's breadth by that. */
export const keepsOff=`
  ${skinField}
  vec3 keepsOff(vec3 p,vec3 rest){
    float low=neckAxis.w*smoothstep(neckAxis.z,neckAxis.z-.01,p.y);
    if(low<=0.)return p;
    vec2 a=p.xz-neckAxis.xy,b=rest.xz-neckAxis.xy;
    float r=max(.001,length(a)),was=length(b)-skinAt(b,rest.y),missing=skinAt(a,p.y)+min(was,.0012)-r;
    // A larger step is the edge of the jaw, over which the hair hangs freely.
    missing=max(0.,missing)*(1.-smoothstep(.007,.012,missing));
    p.xz+=a/r*missing*low;
    return p;
  }`;

/** The skin of HEAD (crew/surface.mjs) round and below LINE, the height where cheek and ear stop holding the hair. */
export function neckField(line){
  const size=around*layers,far=new Float32Array(size),sum=new Float32Array(size),number=new Uint16Array(size),bytes=new Uint16Array(size);
  const texture=new T.DataTexture(bytes,around,layers,T.RedFormat,T.HalfFloatType);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.wrapS=T.RepeatWrapping;
  texture.wrapT=T.ClampToEdgeWrapping;
  const axis=new T.Vector4(0,0,line+above,0);
  let near,cells,wide;
  function begin(head){
    const rest=head.geometry.getAttribute('rest'),pinna=head.geometry.getAttribute('pinna'),found=[];
    const most=Math.min(24049,rest.count),deep=line+above-layers*layer;    // the skin of the head comes first, eyes and teeth after it
    let x=0,z=0,n=0;
    for(let i=0;i<most;i++){
      const y=rest.getY(i);
      if(y>line+above+.012||y<deep-.02||pinna&&pinna.getX(i)>.2)continue;
      found.push(i);
      if(y<line-.05){x+=rest.getX(i);z+=rest.getZ(i);n++;}
    }
    axis.set(x/Math.max(1,n),z/Math.max(1,n),line+above,n?1:0);
    near=Uint16Array.from(found);
    cells=new Int32Array(near.length);
    wide=new Float32Array(near.length);
  }
  return {texture,axis,update(head,inverse){
    if(!near)begin(head);
    if(!axis.w)return;
    const p=head.geometry.getAttribute('position').array,e=inverse.elements;
    far.fill(0);sum.fill(0);number.fill(0);
    for(let k=0;k<near.length;k++){
      const i=3*near[k],a=p[i],b=p[i+1],c=p[i+2];
      const row=Math.floor((axis.z-(e[1]*a+e[5]*b+e[9]*c+e[13]))/layer);
      if(row<0||row>=layers){cells[k]=-1;continue;}
      const x=e[0]*a+e[4]*b+e[8]*c+e[12]-axis.x,z=e[2]*a+e[6]*b+e[10]*c+e[14]-axis.y;
      const cell=cells[k]=row*around+Math.floor((Math.atan2(x,z)/turn+1)*around)%around;
      wide[k]=Math.sqrt(x*x+z*z);
      if(wide[k]>far[cell])far[cell]=wide[k];
    }
    // The outermost skin of each cell. The inside of a fold or of the mouth does not count.
    for(let k=0;k<near.length;k++)if(cells[k]>=0&&wide[k]>far[cells[k]]-.005){sum[cells[k]]+=wide[k];number[cells[k]]++;}
    for(let c=0;c<size;c++)far[c]=number[c]?sum[c]/number[c]:0;
    // Empty cells take the mean of their neighbours; then two passes that make all of them even.
    for(let go=0;go<7;go++){
      sum.set(far);
      for(let r=0,c=0;r<layers;r++)for(let a=0;a<around;a++,c++){
        const here=sum[c];
        if(here&&go<5)continue;
        const left=sum[a?c-1:c+around-1],right=sum[a<around-1?c+1:c-around+1],up=r?sum[c-around]:0,down=r<layers-1?sum[c+around]:0;
        const n=(here?2:0)+(left?1:0)+(right?1:0)+(up?1:0)+(down?1:0);
        if(n)far[c]=(2*here+left+right+up+down)/n;
      }
    }
    for(let c=0;c<size;c++)bytes[c]=T.DataUtils.toHalfFloat(far[c]);
    texture.needsUpdate=true;
  }};
}

/** HAIRS: the meshes of the lone hairs at rest. UNIFORMS: those of their material. KEY: the way to the strongest lamp in the head's axes, none if zero. */
export function tendrilShade(hairs,line,uniforms,key){
  const place=[],flow=[],give=[],index=[];
  for(const {geometry:{attributes:{position:p,loose}},userData:{samples:m}} of hairs){
    const at=(s,j,axis)=>.5*(p.array[3*(s+2*j)+axis]+p.array[3*(s+2*j+1)+axis]);
    for(let s=0;s<p.count;s+=2*m){
      const low=[];
      for(let j=0;j<m;j++)if(at(s,j,1)<line+above-.004)low.push(j);
      if(low.length<4)continue;
      low.forEach((j,k)=>{
        const before=Math.max(0,j-1),after=Math.min(m-1,j+1),ends=Math.min(1,k/2)*Math.min(1,(low.length-1-k)/3+.2);
        for(const side of [-1,1]){
          if(k&&side>0){const n=place.length/3;index.push(n-3,n-1,n-2,n-2,n-1,n);}
          place.push(at(s,j,0),at(s,j,1),at(s,j,2));
          flow.push(at(s,after,0)-at(s,before,0),at(s,after,1)-at(s,before,1),at(s,after,2)-at(s,before,2));
          give.push(loose.array[s+2*j]/255,side*ends);
        }
      });
    }
  }
  if(!index.length)return null;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(place,3));
  geometry.setAttribute('fibre',new T.Float32BufferAttribute(flow,3));
  geometry.setAttribute('give',new T.Float32BufferAttribute(give,2));
  geometry.setIndex(index);
  const coat=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    // It multiplies what is behind it, so it is right in every light, and leaves the alpha of the picture alone.
    blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{hang:uniforms.hang,trail:uniforms.trail,skullCentre:uniforms.skullCentre,skinRound:uniforms.skinRound,neckAxis:uniforms.neckAxis,key:{value:key}},
    vertexShader:`
      attribute vec3 fibre;
      attribute vec2 give;     // how loose the hair is here; which side of the line, less than 1 towards the ends of the hair
      uniform vec4 hang;
      uniform mat4 trail;
      uniform vec3 skullCentre,key;
      varying float across,dark;
      ${hanging}
      ${follows}
      ${keepsOff}
      // The place on the skin beside P, its normal, and in w how high P stands above it.
      vec4 foot(vec3 p,out vec3 n,out float even){
        vec2 a=p.xz-neckAxis.xy;
        float r=max(.001,length(a));
        a/=r;
        float skin=skinAt(a,p.y);
        vec2 b=vec2(a.y,-a.x)*.085;                    // along the skin, the way in which the angle grows
        float slope=(skinAt(a+b,p.y)-skinAt(a-b,p.y))/(.17*max(.01,skin)),rise=(skinAt(a,p.y+.01)-skinAt(a,p.y-.01))/.02;
        // Under the edge of the jaw a shadow would leap; there it fades.
        even=1.-smoothstep(.45,1.1,abs(rise));
        n=normalize(vec3(a.x-slope*a.y,-rise,a.y+slope*a.x));
        return vec4(neckAxis.x+a.x*skin,p.y,neckAxis.y+a.y*skin,(r-skin)*dot(n.xz,a));
      }
      void main(){
        vec3 lag=follows(position,trail,give.x,skullCentre),p=position+hangs(position,hang,skullCentre),n;
        p=keepsOff(p+lag,p);
        float even,there;
        vec4 first=foot(p,n,even);
        float high=first.w,h=max(0.,high);
        // Along the light, then down to the skin again. Only close to the skin: farther off the hair
        // is seen beside the neck and its line on the skin, millimetres away, reads as something drawn there (Sophia from the front, round 8).
        float along=dot(key,n),q=min(h,.0025)/max(.6,along);
        vec4 at=foot(p-(key-along*n)*q,n,there);
        float wide=.0005+.22*min(h,.02);
        dark=min(.4,2.1e-4/(2.*wide))*(1.-smoothstep(.0015,.006,h))*smoothstep(-.003,0.,high)
          *(1.-smoothstep(hang.w,hang.w+.012,p.y))*abs(give.y)*neckAxis.w*even*there*(1.-smoothstep(.0015,.004,abs(length(at.xz-neckAxis.xy)-length(first.xz-neckAxis.xy))));
        across=sign(give.y);
        vec3 side=cross(n,fibre);
        side*=inversesqrt(max(1.e-12,dot(side,side)));
        vec4 view=modelViewMatrix*vec4(at.xyz+n*.0002+side*(across*wide),1.);
        gl_Position=projectionMatrix*view;
        // The field is a little coarser than the skin. Draw the shadow four millimetres nearer the lens.
        view.xyz*=1.-.004/max(.1,length(view.xyz));
        vec4 nearer=projectionMatrix*view;
        gl_Position.z=nearer.z/nearer.w*gl_Position.w;
      }`,
    fragmentShader:`
      varying float across,dark;
      void main(){
        float soft=max(0.,exp(-3.2*across*across)-.041);
        gl_FragColor=vec4(1.-dark*soft*vec3(.80,.90,.94),1.);
      }`
  });
  coat.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,coat);
  mesh.name='Shadow of the tendrils';
  mesh.renderOrder=-1;     // on the skin, before the hairs over it
  mesh.frustumCulled=false;
  return mesh;
}

// Loose hair comes after the head: late, damped, and past the mark once before it rests. A hair is a small pendulum on the skull, and where a
// pendulum is follows from where its pivot has been. So nothing is simulated from picture to picture: the skull's earlier poses, weighted with
// the swing's answer to a push, say where the hair would be. A jump to any second gives the picture that playback gives.
import * as T from '/three/three.module.js';

const swing=10.5,damping=.58,step=.05,count=10;       // radians a second, share of critical damping, seconds, poses
const ring=swing*Math.sqrt(1-damping*damping);
const moments=Array.from({length:count},(_,i)=>(i+.5)*step);
const answers=moments.map(s=>Math.exp(-damping*swing*s)*Math.sin(ring*s));
const whole=answers.reduce((a,b)=>a+b);

/** The pose that hair hanging from a skull still follows at T: the mean of SKULLAT(earlier seconds) as the swing remembers them. */
export function trailing(skullAt,t){
  const mean=new T.Matrix4(),sum=mean.elements.fill(0);
  moments.forEach((ago,i)=>{
    const {elements}=skullAt(t-ago),share=answers[i]/whole;
    for(let k=0;k<16;k++)sum[k]+=share*elements[k];
  });
  return mean;
}

// How far a point of the hair goes along: `loose` of the way back to the trailing pose, at most about REACH, hardly towards the
// head and a little away from it, for it slides round cheek and neck and not through them. `trail` is that pose in the head's own axes, minus one.
const reach=.0105;
// Beside the ear, which stands in the way, a third of that: CENTRE is the middle of the skull, the ear reaches from its height six centimetres down.
export const follows=`
  vec3 follows(vec3 p,mat4 trail,float loose,vec3 centre){
    vec3 off=abs(p-centre);
    loose*=1.-.68*smoothstep(.045,.06,off.x)*(1.-smoothstep(.055,.075,centre.y-p.y))*smoothstep(-.035,-.015,centre.y-p.y);
    vec3 move=(trail*vec4(p,1.)).xyz*loose;
    float far=length(move);
    move/=sqrt(1.+far*far/${(reach*reach).toExponential(4)});
    vec2 out2=p.xz-centre.xz;
    out2*=inversesqrt(max(1.e-6,dot(out2,out2)));
    float inward=min(0.,dot(move.xz,out2));
    move.xz+=out2*(.12*length(move)-.8*inward);
    return move;
  }`;
/** The same for the shadow under the hair: adds the way to POINT, the place of the hair at rest being X, Y, Z. */
export function followsAt(point,x,y,z,trail,loose,centre){
  const e=trail.elements,{smoothstep}=T.MathUtils,down=centre.y-y;
  loose*=1-.68*smoothstep(Math.abs(x-centre.x),.045,.06)*(1-smoothstep(down,.055,.075))*smoothstep(down,-.035,-.015);
  let a=(e[0]*x+e[4]*y+e[8]*z+e[12])*loose,b=(e[1]*x+e[5]*y+e[9]*z+e[13])*loose,c=(e[2]*x+e[6]*y+e[10]*z+e[14])*loose;
  const soft=1/Math.sqrt(1+(a*a+b*b+c*c)/(reach*reach));
  a*=soft;b*=soft;c*=soft;
  let ox=x-centre.x,oz=z-centre.z;
  const size=Math.max(.001,Math.hypot(ox,oz));
  ox/=size;oz/=size;
  const out=.12*Math.hypot(a,b,c)-.8*Math.min(0,a*ox+c*oz);
  point.set(point.x+a+ox*out,point.y+b,point.z+c+oz*out);
}

/** How loose each of the M points of a hair is, from the length that hangs free of the rest: PLACE(j) gives a point, OPEN(j) the air round it, 0 to 1. */
export function looseness(m,place,open,out,at){
  let free=0;
  const last=new T.Vector3().copy(place(0)),air=j=>T.MathUtils.smoothstep(open(j),.35,.8);
  out[at]=0;
  for(let j=1;j<m;j++){
    const here=place(j);
    free+=here.distanceTo(last)*.5*(air(j-1)+air(j));
    last.copy(here);
    out[at+j]=Math.round(255*.8*free*free/(free*free+.0014));
  }
}

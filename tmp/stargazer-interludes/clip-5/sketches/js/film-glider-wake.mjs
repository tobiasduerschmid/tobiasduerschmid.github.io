import {contacts,flightPath} from './film-glide-path.mjs';
import {fade} from './film-architect-camera.mjs';

const sources=contacts.map(([x,z,t])=>{
  const [vx,,vz]=flightPath(t).nose, speed=Math.hypot(vx,vz);
  return {x,z,t,ux:vx/speed,uz:vz/speed};
});

// Match the vertical component of breakAt for the trajectory solver.
// Only one of the two short-lived packets is active at a time.
export function wakeHeight(x,z,time){
  let lift=0;
  for(const source of sources){
    const age=time-source.t;
    if(age<-.23||age>3.9)continue;
    const t=Math.max(0,age),exit=source.t<0;
    const dx=x-source.x,dz=z-source.z;
    const u=source.ux*dx+source.uz*dz-(.225*t+(exit?-.24:.08));
    const v=source.ux*dz-source.uz*dx;
    const r=Math.hypot(u*(.53+.29*fade(0,1.1,t)),v);
    const run=r-(.107+t*(exit?.698:.811));
    const envelope=fade(-.23,.086,age)*Math.exp(-1.46*t)*(1-fade(2.7,3.88,t));
    lift+=(exit?.019:.024)*envelope*Math.exp(-((run/(.127+.093*t))**2))*Math.cos(15.36*run);
  }
  return lift;
}

// As the displaced water falls back, a leading crest and a weaker trough
// propagate along an ellipse set by the animal's direction. The two contacts
// are asymmetric. Both the actual mesh and the reflected normal use this run.
export const crest=`
  uniform vec3 leaveSea,returnSea;
  float plume(float x){return exp(-x*x);}
  // Height, both partial derivatives, and local agitation.
  vec4 breakAt(vec2 p,vec3 entry,float time){
    float age=time-entry.z;
    if(age<-.23 || age>3.9)return vec4(.0);
    float t=max(.0,age);
    float leaving=step(entry.z,.0);
    vec2 axis=normalize(vec2(2.08,.52-.442*entry.z));
    vec2 side=vec2(-axis.y,axis.x);
    vec2 d=p-entry.xy-axis*(.225*t+.08-.32*leaving);
    vec2 across=vec2(dot(d,axis),dot(d,side));
    vec2 metric=vec2(.53+.29*smoothstep(.0,1.1,t),1.);
    float r=length(metric*across);
    vec2 dr=metric*metric*across/max(.001,r);
    float speed=.811-.113*leaving;
    float run=r-(.107+t*speed);
    float width=.127+.093*t;
    float angle=run*15.36;
    float envelope=smoothstep(-.23,.086,age)*exp(-1.46*t)*(1.-smoothstep(2.7,3.88,t));
    float packet=envelope*plume(run/width);
    float peak=(.024-.005*leaving)*packet;
    float slope=-peak*(15.36*sin(angle)+2.*run*cos(angle)/(width*width));
    float boil=plume(r/(.214+.29*t))*envelope;
    return vec4(peak*cos(angle),slope*(dr.x*axis+dr.y*side),packet+.77*boil);
  }
  vec4 impact(vec2 p,float time){
    return breakAt(p,leaveSea,time)+breakAt(p,returnSea,time);
  }`;

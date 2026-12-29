// A single lookup identifies the receiver at any point where its feet
// stir the sea. The stands are jittered by at most .31 of their spacing.
// The rings end before the nearest possible edge of a row (.435-.31).
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

export const spacing=74, row=.87;
const columns=41, rows=28;
export const relaySite={ x:-238, z:-502, radius:43.24 };

export function moorings(stands){
  const sites=new Float32Array(columns*rows*4);
  for (const {i,j,x,z,size,late} of stands) sites.set([x,z,size,late],4*((j+24)*columns+i+20));
  sites.set([0,0,1,0],4*(24*columns+20));
  const map=new T.DataTexture(sites,columns,rows,T.RGBAFormat,T.FloatType);
  map.needsUpdate=true;
  return map;
}

// One phase controls the light on the receiver and the water around it.
export const signalAt = /* glsl */`
  float litAt(float seconds,vec2 habit,vec2 waking,vec2 sleeping) {
    float on=mix(waking.x,waking.y,habit.y*.82+habit.x*.18);
    float off=mix(sleeping.x,sleeping.y,habit.y*.45+habit.x*.55);
    return smoothstep(on,on+.7,seconds)*(1.-smoothstep(off,off+.42,seconds));
  }`;

export const currents = /* glsl */`
  uniform sampler2D stations;
  uniform float receiverTime;
  uniform vec2 firstSignal, lastSignal;
  ${signalAt}
  const vec2 relay=vec2(${relaySite.x.toFixed(1)},${relaySite.z.toFixed(1)});

  // Rings of reflected bronze stay around each support. The stem
  // interrupts the long swell whose slopes ride over those rings.
  vec3 waterlight(vec2 p,float metre,vec2 drift,inout vec2 slope) {
    vec2 location=p/${spacing.toFixed(1)};
    float j=floor(location.y/${row}+.5), i=floor(location.x-.5*mod(j,2.)+.5);
    ivec2 cell=ivec2(i+20.,j+24.);
    vec4 site=texelFetch(stations,clamp(cell,ivec2(0),textureSize(stations,0)-1),0);
    vec3 light=vec3(0.);
    float fromTower=length(p-relay)-${relaySite.radius.toFixed(1)};
    if(abs(fromTower)<24.) {
      float life=smoothstep(11.,14.,receiverTime)*(1.-smoothstep(23.1,24.4,receiverTime));
      float shore=exp(-.19*abs(fromTower))*(1.-smoothstep(16.,24.,abs(fromTower)));
      light+=vec3(.136,.063,.018)*life*shore;
    }
    // A few living streaks follow the wind between the stations. Their
    // brightest flecks sit on the same short ripples that turn the mirror.
    float night=smoothstep(11.6,14.,receiverTime)*(1.-smoothstep(20.6,23.,receiverTime));
    float patchArea=.24*drift.x+.45*drift.y+.28*sin(.41*p.x+.74*p.y+.41*receiverTime)
        +.25*sin(.71*p.y-.25*p.x)+.22*sin(.97*p.y+.16*p.x+.20*receiverTime);
    float tide=smoothstep(.46,.84,patchArea)*night*(1.-smoothstep(.22,1.55,metre));
    float spark=smoothstep(.24,.50,drift.x*.48+drift.y);
    light+=vec3(.019,.38,.48)*tide*(.043+.85*spark*spark);
    if(site.z<=0.) return light;
    vec2 delta=(p-site.xy)/site.z;
    float r=length(delta);
    if(r>6.8) return light;
    bool ours=site.x==0. && site.y==0.;
    float power=ours?1.-smoothstep(21.15,23.5,receiverTime):
      litAt(receiverTime,vec2(site.w,length(site.xy)/1500.),firstSignal,lastSignal);
    float strength=smoothstep(11.6,12.9,receiverTime)*power;
    float reach=(1.-smoothstep(1.,6.8,r))*smoothstep(.10,.65,r);
    float phase=length(delta+.64*drift)*8.1-receiverTime*3.2+6.*site.w+.48*sin(delta.x*2.4+receiverTime*.67);
    float crest=cos(phase)+.38*sin(phase*1.59+.91*receiverTime+drift.y*2.);
    float clarity=1.-smoothstep(.16,.92,metre);
    slope+=delta/max(r,.08)*.014*crest*reach*clarity*strength;
    float exposed=smoothstep(-.14,.16,drift.x+.47*drift.y);
    float sparks=pow(clamp(.42+.54*crest,0.,1.),5.)*reach*clarity*exposed;
    float glow=exp(-.68*r*r)+.12*exp(-.14*r*r);
    light+=vec3(.009,.142,.18)*strength*reach*clarity*max(.0,crest-.66)*(.45+.58*exposed);
    return light+vec3(.21,.090,.021)*strength*(glow*(.45+.54*exposed)+.92*sparks);
  }`;

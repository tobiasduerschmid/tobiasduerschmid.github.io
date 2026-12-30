// Each shoulder sends out a shallow elliptical wave. The crest beneath
// the actor and the normal that reflects its wing share this profile.
import * as T from '/three/three.module.js';

const ripple = /* glsl */`
  vec3 shoulderWave(vec2 p,vec4 station,float clock){
    vec2 d=p-station.xy;
    if(dot(d,d)>6.25)return vec3(0.);
    vec2 forward=station.zw;
    vec2 gradient=d+.93*forward*dot(forward,d);
    float r=sqrt(dot(d,gradient)+.0001);
    // A passing wave reaches one wing before the other. Interference
    // breaks the smooth ring into short, independently moving arcs.
    float bend=dot(d,vec2(3.2,4.7))-.83*clock+station.y;
    float phase=17.*r-5.05*clock+dot(station.xy,vec2(.81,.32))+.94*sin(bend);
    vec2 change=17.*gradient/r+.94*cos(bend)*vec2(3.2,4.7);
    float run=r-.89;
    float envelope=.0029*exp(-2.34*run*run);
    float height=envelope*sin(phase);
    return vec3(height,envelope*cos(phase)*change-4.68*run*height*gradient/r);
  }
`;

export function listeners(group,swimmers){
  const stations=swimmers.map(()=>new T.Vector4());
  const field=ripple+`
    uniform vec4 stations[${stations.length}];
    vec3 listeningWake(vec2 p,float clock){
      vec3 change=vec3(0.);
      for(int i=0;i<${stations.length};i++){
        change+=shoulderWave(p,stations[i],clock);
      }
      return change;
    }
  `;
  const wake={
    field,
    lift:field+'float localLift(vec2 p,float time){return listeningWake(p,time).x;}\n',
    // On a skin vertex only its own wake is appreciable. The actor
    // matrix already carries the position and heading of that wake.
    skinLift:ripple+`
      float localLift(vec2 p,float time){
        vec4 station=vec4(modelMatrix[3].xz,normalize(modelMatrix[2].xz));
        return shoulderWave(p,station,time).x;
      }`,
    slope:`
      vec3 packet=listeningWake(p+.035*a.xy+.029*c.xy,tideTime);
      slope-=packet.yz;
    `,
    scatter:`
      float foam=smoothstep(.0006,.003,packet.x)*smoothstep(.01,.33,b.b+c.b);
      blue+=vec3(.009,.124,.153)*foam;
    `
  };
  function update(){
    for(const [i,one] of swimmers.entries()){
      const {x,z}=one.root.position;
      const m=one.root.matrix.elements;
      const length=Math.hypot(m[8],m[10]);
      stations[i].set(x,z,m[8]/length,m[10]/length);
    }
  }
  return {root:group,group,skin:part=>part.name==='Swimmer',uniforms:{stations:{value:stations}},wake,update};
}

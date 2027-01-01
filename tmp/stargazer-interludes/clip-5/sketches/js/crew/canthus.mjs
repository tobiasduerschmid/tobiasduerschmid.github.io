// The fold beside the nose covers two different surfaces, the sclera
// and the inside of the eyelid. Sample it once in the posed orbital frame
// so it has the same pigment and shadow on both sides of that join.
import * as T from '/three/three.module.js';
import {lidSegments} from './lids.mjs';
import {sourceCount} from '../film-crew-shadow.mjs';

const span=lidSegments/2;

export function fitCanthi(base,eyes,margins,centres,resolved){
  const sockets=centres.map(()=>new T.Vector3());
  const edges=Array.from({length:2*(span+1)},()=>new T.Vector4());
  const depths=edges.map(()=>new T.Vector2());
  const pressure=new T.Vector2();
  base.uniforms.sockets={value:sockets};
  for(const finish of [base,...eyes]){
    finish.defines.SOPHIA_EYES=1;
    if(resolved)finish.defines.RESOLVED_MENISCUS=1;
    finish.uniforms.nasalPressure={value:pressure};
    finish.uniforms.nasalDepths={value:depths};
    finish.uniforms.nasalRims={value:edges};
  }
  return (head,action)=>{
    pressure.set(action?.lids[0]??0,action?.lids[1]??0);
    for(let side=0;side<2;side++){
      sockets[side].fromArray(centres[side]).applyMatrix4(head);
      const {upperEdge,lowerEdge}=margins[side].fields;
      const sign=side?-1:1;
      for(let i=0;i<=span;i++){
        const top=upperEdge[span+sign*i],bottom=lowerEdge[span+sign*i];
        depths[side*(span+1)+i].set(top.z,bottom.z);
        edges[side*(span+1)+i].set(sign*top.x,top.y,sign*bottom.x,bottom.y);
      }
    }
  };
}

export const canthus=`
#ifdef SOPHIA_EYES
  uniform vec2 nasalPressure;
  uniform vec2 nasalDepths[${2*(span+1)}];
  uniform vec4 nasalRims[${2*(span+1)}];
  // The master integrates jittered samples in linear light. On a
  // single sample the narrow reflected image and the meniscus lose
  // coverage to the pixel filter. The integrated film also
  // changes how much colour shows through near the limbus.
  #ifdef RESOLVED_MENISCUS
    const float emitterWidth=.063;
    const float lampReflectance=.032;
    const float shadowDepth=.55;
    const float rimWeight=.95;
    const float grazingReturn=.137;
    const float meniscusGlow=.061;
    const float meniscusSpots=1.97;
    const float rimLimit=1.004;
  #else
    const float emitterWidth=.052;
    const float lampReflectance=.0365;
    const float shadowDepth=.54;
    const float rimWeight=.825;
    const float grazingReturn=.215;
    const float meniscusGlow=.09;
    const float meniscusSpots=2.42;
    const float rimLimit=.966;
  #endif
  // Distance from the nasal end of the opening in the posed orbit.
  // Parameter values from the lash loop do not extend over its end.
  float fromNose(vec3 socket,bool right){
    vec4 tipRim=nasalRims[(right?${span+1}:0)+${span}];
    return .5*(tipRim.x+tipRim.z)-(right?-socket.x:socket.x);
  }
  vec3 innerCorner(vec3 value,vec3 socket,bool right,mat3 basis,float cover){
    float x=right?-socket.x:socket.x;
    int offset=right?${span+1}:0;
    vec4 tipRim=nasalRims[offset+${span}];
    float across=fromNose(socket,right);
    float blend=cover*(1.-smoothstep(6.21,9.19,across));
    // At the punctum the two rims meet and the skin continues
    // across the bridge. Soften only the very end of the fold.
    float tip=.5*(tipRim.y+tipRim.w);
    float drop=max(0.,tip-socket.y);
    blend*=smoothstep(-1.34,.29,across-.33*min(1.,drop*drop));
    if(blend<.001)return value;

    // Avoid interpolating between a crescent on one mesh and a triangle
    // on the other. The rims bound one moving surface in millimetres.
    vec4 left=nasalRims[offset];
    vec2 height=left.yw;
    vec2 depth=nasalDepths[offset];
    for(int i=1;i<=${span};i++){
      vec4 next=nasalRims[offset+i];
      vec2 t=clamp((x-left.xz)/max(vec2(.04),next.xz-left.xz),0.,1.);
      height=mix(height,next.yw,t);
      depth=mix(depth,nasalDepths[offset+i],t);
      left=next;
    }
    float above=max(0.,height.x-socket.y);
    float below=max(0.,socket.y-height.y);
    float textureGrain=grain(socket*vec3(.9,.65,.7));
    float d=across+.24*(textureGrain-.5)+.095*(above-below);
    float mound=1.-smoothstep(1.6,4.,d);
    float fold=exp(-3.*(d-3.8)*(d-3.8));
    float vessel=smoothstep(.55,.87,grain(vec3(x,.68*socket.z,3.7*socket.y)+1.75*textureGrain));
    vec3 body=mix(vec3(.398,.279,.252),vec3(.336,.066,.051),mound);
    body*=1.-vec3(.035,.17,.19)*(fold+.73*vessel);
    body*=.92+.15*textureGrain;
    // The frontal plane receives the same lamps for both materials.
    // The crease is tucked behind the lid, the caruncle sits forward.
    // As the cheek compresses the fold, parallax moves the shadow
    // across it. Follow the actual depth and let the exposed white
    // receive some light from the tissue on both sides of the fold.
    float pressure=right?nasalPressure.y:nasalPressure.x;
    vec2 lift=clamp(depth-vec2(socket.z)+vec2(1.9,1.51),vec2(.37),vec2(5.6));
    vec2 travel=mix(vec2(2.98,2.15),lift,.76*pressure);
    float blur=2.14*pressure*(1.-.73*mound);
    vec3 ahead=normalize(basis*vec3(0.,.1,1.));
    vec3 light=ambient*vec3(.416,.416,.405)*.672;
    vec3 diffuse=vec3(0.);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec3 gain=i==${sourceCount}?vec3(.941,1.374,1.563):vec3(1.);
      vec2 pass=emitterPath(i,P+.004*ahead,ahead,ray.direction,ray.span,false);
      float access=mix(mix(.146,.009,pass.y),1.,pass.x);
      // A lamp well off to the side cannot shine behind the bridge
      // of the nose. Let the raised lid cast the same shadow on both.
      vec3 toLamp=transpose(basis)*ray.direction;
      float slope=toLamp.y/max(.18,toLamp.z);
      float sideAngle=toLamp.x/max(.18,toLamp.z)*(right?-1.:1.);
      vec2 sampleX=x+.91*pressure*sideAngle*travel;
      vec4 rim0=nasalRims[offset];
      vec2 test=rim0.yw;
      for(int j=1;j<=${span};j++){
        vec4 rim1=nasalRims[offset+j];
        vec2 u=clamp((sampleX-rim0.xz)/max(vec2(.04),rim1.xz-rim0.xz),0.,1.);
        test=mix(test,rim1.yw,u);
        rim0=rim1;
      }
      float cone=.36+2.*ray.span;
      float softness=sqrt(cone*cone+blur*blur);
      vec2 clearance=max(vec2(0.),vec2(test.x-socket.y,socket.y-test.y));
      float open=smoothstep(-softness,softness,clearance.x-travel.x*slope)
                *smoothstep(-softness,softness,clearance.y+travel.y*slope);
      float lash=mix(.64,1.,smoothstep(-1.4,1.4,above-6.8*slope));
      float angle=dot(ray.direction,ahead);
      float coneWidth=.35+.38*ray.span;
      float front=smoothstep(-.5,-.05,angle)*(angle+sqrt(angle*angle+coneWidth*coneWidth))/(1.+sqrt(1.+coneWidth*coneWidth));
      float cold=smoothstep(.1,.6,(ray.energy.b-ray.energy.r)/max(.001,ray.energy.b));
      vec3 energy=mix(ray.energy,vec3(dot(ray.energy,vec3(.27,.59,.14)))*vec3(.95,1.,1.05),.75*cold);
      vec3 scatter=mix(vec3(.13,.07,.055),vec3(lash),open);
      light+=.548*energy*gain*front*access*scatter*1.23;
      // A grazing key reaches the pale conjunctiva through the
      // surrounding globe. Give that diffuse return its own width.
      float face=max(0.,dot(ahead,ray.direction));
      float nearAxis=smoothstep(.38,1.,face);
      float sky=smoothstep(.36,.76,toLamp.y);
      diffuse+=energy*gain*nearAxis*access*mix(.18,1.,open)*sky;
    }
    float cave=(1.-.82*exp(-above/1.8))*(1.-.34*exp(-below/.78));
    cave*=.54+.46*smoothstep(.15,4.2,across);
    cave=mix(cave,.43,mound);
    float drops=smoothstep(.68,.93,grain(socket*vec3(1.1,2.3,1.7)));
    float tendon=smoothstep(.23,2.21,across)*smoothstep(.00,.42,below);
    drops*=mix(1.,tendon,0.82);
    cave=mix(cave,.49,mound*.44);
    light*=mix(vec3(1.),vec3(1.02,.93,.92),.79);
    light*=.88;
    float bounce=dot(diffuse,vec3(.27,.59,.14));
    light+=.9*vec3(.90,1.,1.)*bounce;
    body*=mix(vec3(1.),vec3(1.,1.12,1.245),1.-mound);
    // Wet caruncle at the very nasal tip. It receives light returned
    // by both lids even when the near rim hides the key completely.
    vec3 bounced=ambient*.426*vec3(.83,.57,.54);
    vec3 wet=light*(body+3.2*drops*mound)*cave;
    wet+=mound*(bounced*body+.11*bounced*drops);
    wet+=(1.-mound)*.29*diffuse*vec3(.17,.185,.2)*cave;
    // The wet skin returns through the same fold on both surfaces.
    vec3 sight=normalize(cameraPosition-P);
    float off=1.-abs(dot(normalize(basis[2]),sight));
    float oblique=smoothstep(.022,.28,off);
    float plica=smoothstep(1.05,4.65,d)*(1.-smoothstep(5.22,9.72,d));
    float bow=smoothstep(2.5,6.6,x);
    float skyShare=smoothstep(.16,.64,ambient);
    float bridge=bow*plica*oblique*skyShare;
    float reach=smoothstep(-.1,1.38,across);
    vec3 wallLight=mix(vec3(1.),vec3(1.,.82,.73),0.75*reach*mix(0.04,1.,skyShare));
    wet*=wallLight*exp(-1.22*bridge*vec3(.86,1.,1.05));
    return mix(value,wet,blend);
  }
#endif
`;

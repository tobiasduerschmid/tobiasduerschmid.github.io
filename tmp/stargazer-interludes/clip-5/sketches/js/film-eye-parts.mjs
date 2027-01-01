// Two small parts of the MetaHuman's eye that move with her own rig (rig/face.mjs, head.parts): `cartilage`, the moist pink lining between lids
// and globe with crescent fold and caruncle, and `eyeEdge`, the line of tears along the lid.
// Colour: the caruncle and the conjunctiva of Epic's T_EyeSclera_D (linear .364 .084 .079, and the white at its pink rim).
import * as T from '/three/three.module.js';
import {sources,sourceCount} from './film-crew-light.mjs';

const vertexShader=`
  attribute vec3 rest;
  attribute float inward;
  varying vec3 P,N,local;
  varying float nasal;
  varying vec2 st;
  void main(){
    st=uv;
    vec4 p=modelMatrix*vec4(position,1.);
    P=p.xyz;
    N=mat3(modelMatrix)*normal;
    local=rest;
    nasal=inward;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;
const common=`
  varying vec3 P,N,local;
  varying vec2 st;
  varying float nasal; // mm from the corner beside the nose
  uniform vec3 lamp;
  uniform float warmth,reflectionMask;
  const vec3 warm=vec3(1.,.578,.326);
  ${sources}
  float hash(vec3 x){x=fract(.1031*x);x+=dot(x,x.yzx+31.32);return fract((x.x+x.y)*x.z);}
  float grain(vec3 v){
    vec3 f=fract(v),a=floor(v);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(a),hash(a+vec3(1,0,0)),f.x),mix(hash(a+vec3(0,1,0)),hash(a+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(a+vec3(0,0,1)),hash(a+vec3(1,0,1)),f.x),mix(hash(a+vec3(0,1,1)),hash(a+vec3(1,1,1)),f.x),f.y),f.z);
  }
`;
const lining=common+`
  void main(){
    // Along the lids the lining lies in the angle behind the rims, which the skin's own rim draws; seen is its part beside the nose.
    if(nasal>6.2)discard;
    vec3 n=normalize(N),V=normalize(cameraPosition-P);
    if(dot(n,V)<0.)n=-n;
    float fine=grain(local*2300.),vessel=grain(local*vec3(900.,3900.,1500.)+1.4*grain(local*700.));
    // Caruncle: a small rose body with fine bumps. Farther out the thin conjunctiva over white tissue, with threads of vessels.
    float body=1.-smoothstep(1.6,3.4,nasal+.8*(grain(local*800.)-.5));
    vec3 tissue=mix(vec3(.47,.31,.285),vec3(.364,.110,.098),body);
    tissue*=1.-vec3(.04,.20,.22)*smoothstep(.62,.9,vessel)*(1.-body);
    float bump=body*.00012*fine;
    vec3 dx=dFdx(P),dy=dFdy(P),s=cross(dy,n),t=cross(n,dx);
    float area=dot(dx,s);
    vec3 wet=normalize(n-clamp(sign(area)*(dFdx(bump)*s+dFdy(bump)*t)/max(1.e-12,abs(area)),vec3(-.4),vec3(.4)));
    vec3 light=ambient*vec3(.34,.32,.30),spec=vec3(0.);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      float open=mix(.12,1.,emitterPath(i,P,n,ray.direction,ray.span,false).x);
      vec3 gain=i==${sourceCount}?vec3(.941,1.374,1.563):vec3(1.);
      // Thin tissue over a bright globe: light spreads far through it.
      light+=.548*ray.energy*gain*open*throughSkin(.75*dot(n,ray.direction)+.18,ray.span+.35);
      vec3 h=normalize(ray.direction+V);
      float a=.018+.5*ray.span*ray.span,nh=clamp(dot(wet,h),0.,1.),d=nh*nh*(a*a-1.)+1.;
      spec+=ray.energy*open*(.03+.97*pow(1.-clamp(dot(V,h),0.,1.),5.))*a*a/(12.57*d*d)*smoothstep(0.,.2,dot(n,ray.direction))/max(.25,dot(n,V));
    }
    gl_FragColor=vec4(tissue*light+min(spec,vec3(.8)),reflectionMask);
  }`;

// Epic's lacrimal fluid (M_eye_lacrimal_fluid_unified, read from its node graph): a white metal of roughness .22 that is only .015 opaque, so it
// adds a sixty-sixth of the lamps and the room it mirrors and hides nothing; along the strip it comes and goes by its chart (FadeStart .2, FadeEnd .5).
const tears=common+`
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P);
    if(dot(n,V)<0.)n=-n;
    float swell=grain(local*vec3(420.,300.,300.))+.4*grain(local*1700.);
    vec3 dx=dFdx(P),dy=dFdy(P),s=cross(dy,n),t=cross(n,dx);
    float area=dot(dx,s),bump=.00005*swell;
    n=normalize(n-clamp(sign(area)*(dFdx(bump)*s+dFdy(bump)*t)/max(1.e-12,abs(area)),vec3(-.5),vec3(.5)));
    vec3 light=ambient*vec3(.40,.42,.45);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      float open=mix(.1,1.,emitterPath(i,P,n,ray.direction,ray.span,false).x);
      vec3 h=normalize(ray.direction+V);
      float a=.0484+.5*ray.span*ray.span,nh=clamp(dot(n,h),0.,1.),d=nh*nh*(a*a-1.)+1.;
      light+=ray.energy*open*a*a/(12.57*d*d)*smoothstep(0.,.15,dot(n,ray.direction))/max(.2,dot(n,V));
    }
    float fade=smoothstep(.2,.5,fract((1.-st.x-.06)*4.487));
    gl_FragColor=vec4(.015*fade*min(light,vec3(9.)),1.);
  }`;

/** Gives the parts of a head on its own rig their materials; null for a head on the shared shapes. SKIN: the uniforms of the face. */
export function eyeParts(head,meta,skin){
  const {cartilage,eyeEdge}=head.parts??{};
  if(!cartilage||!eyeEdge)return null;
  const rest=cartilage.mesh.geometry.attributes.rest,inward=new Float32Array(rest.count),source=head.mesh.geometry.attributes.rest;
  const place=new T.Vector3(),corner=new T.Vector3();
  for(let i=0;i<rest.count;i++){
    place.fromBufferAttribute(rest,i);
    const side=place.x>0?1:0,ring=meta.rings[side];
    inward[i]=1000*place.distanceTo(corner.fromBufferAttribute(source,ring[side?0:ring.length/2]));
  }
  cartilage.mesh.geometry.setAttribute('inward',new T.BufferAttribute(inward,1));
  // The bag of skin behind the lids lies a tenth of a millimetre away: the lining wins.
  cartilage.mesh.material=new T.ShaderMaterial({uniforms:skin,vertexShader,fragmentShader:lining,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  eyeEdge.mesh.material=new T.ShaderMaterial({uniforms:skin,vertexShader,fragmentShader:tears,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
  eyeEdge.mesh.renderOrder=1;
  // The lining cuts through the skin in patches as long as the parts are only carried along with a reshaped head; it waits for the rig of
  // her final shape. `&lining` in the address shows it.
  const parts=new URLSearchParams(globalThis.location?.search??'').has('lining')?[cartilage,eyeEdge]:[eyeEdge];
  return {meshes:parts.map(p=>p.mesh),follow(){for(const part of parts)part.pose();}};
}

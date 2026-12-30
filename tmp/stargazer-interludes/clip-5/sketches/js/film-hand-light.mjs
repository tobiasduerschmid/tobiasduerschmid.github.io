// The four actors keep their existing complexion. The extra surfaces are
// measured in each hand's bind frame and never affect a face material.
import * as T from '/three/three.module.js';
import {sourceCount} from './film-crew-light.mjs';

const handVaryings=`
  varying vec4 manicure,handTone;
`;

const vertices=original=>`
  ${handVaryings}
  attribute vec4 fingertip;
  attribute vec4 pad;
  #define main castPosition
  ${original}
  #undef main
  void main(){
    castPosition();
    manicure=2.*fingertip;
    handTone=pad;
  }`;

// Sample the neutral joint relief in both halves of body tile 1002.
// The normal is measured on the deformed surface, preserving the moving grip.
const anatomy=`
  #define HAND_FINISH
  uniform sampler2D handRelief;
  vec2 anatomySample;
  vec3 anatomyNormal;
  vec3 palmNormal(vec3 n,vec3 point,vec2 bodyUV){
    vec2 at=vec2(bodyUV.x-1.,2.*bodyUV.y-1.);
    vec3 tx=dFdx(point),ty=dFdy(point);
    vec3 rx=cross(ty,n),ry=cross(n,tx);
    float area=dot(tx,rx);
    vec2 ink=texture2D(handRelief,at).rg;
    float weight=handTone.w;
    // Height varies over four millimetres from the edge of a fold to
    // the crest of a knuckle. Keep colour separate from surface relief.
    float rise=.004*(ink.r-.30)*weight;
    vec3 slope=dFdx(rise)*rx+dFdy(rise)*ry;
    anatomySample=ink;
    anatomyNormal=normalize(n-sign(area)*slope/max(1.e-10,abs(area)));
    return anatomyNormal;
  }`;

// The UV islands occupy only part of the tile. Expand their occupied
// rectangles once per cast member and keep the contact positions unaltered.
function reliefMap(meta,bytes){
  const {width,height,size,index,data}=meta.relief??{width:1,height:1};
  const pixels=new Uint8Array(width*height*2);
  for(let i=0;i<pixels.length;i+=2){
    pixels[i]=77;
    pixels[i+1]=128;
  }
  if(meta.relief){
    const blocks=new Uint16Array(bytes,...index);
    const samples=new Uint8Array(bytes,...data);
    const stride=width/size;
    let p=0;
    for(const k of blocks){
      const x=(k%stride)*size,y=Math.floor(k/stride)*size;
      for(let row=0;row<size;row++){
        pixels.set(samples.subarray(p,p+2*size),2*((y+row)*width+x));
        p+=2*size;
      }
    }
  }
  const texture=new T.DataTexture(pixels,width,height,T.RGFormat,T.UnsignedByteType);
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Reflect actual fixtures, including the travelling bulb. The nail plate
// narrows the broad oily sheen that softens across the finger pad.
const glints=`
  uniform vec3 nearPosition;
  uniform vec4 nearFlux;
  vec3 surfaceLight(vec3 n,vec3 eye,float plate){
    vec3 gloss=vec3(0.);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      float shine=surfaceLobe(n,eye,ray,.09+.78*plate);
      if(shine>.0001){
        float lit=emitterPath(i,P,n,ray.direction,ray.span,true).x;
        gloss+=ray.energy*shine*lit;
      }
    }
    return gloss;
  }
  // A small local projection uses the same cutoff as the table's point light.
  vec3 projectedLight(vec3 n,vec3 eye,float plate){
    vec3 d=nearPosition-P;
    float d2=max(.000001,dot(d,d));
    float reach=d2*nearFlux.w;
    if(reach>=1.||dot(nearFlux.rgb,nearFlux.rgb)==0.)return vec3(0.);
    float edge=1.-reach*reach;
    vec3 energy=nearFlux.rgb*edge*edge/(d2+.0016);
    Ray ray=Ray(d*inversesqrt(d2),energy,.018*inversesqrt(d2+.0016));
    float facing=dot(n,ray.direction);
    vec3 scatter=throughSkin(facing,ray.span);
    float shine=surfaceLobe(n,eye,ray,.09+.78*plate);
    // Surface reflection preserves the hue of the projection. Diffuse
    // light returns through a short path of strongly absorbing pigment.
    float glancing=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    float film=(.023+.085*glancing)*max(.0,facing);
    return energy*(.47*dermal.rgb*scatter+film+.92*shine);
  }
`;

// Soft contact between the digits is baked in the relaxed and closed
// hands. Leave a narrow pale edge and a half-moon on each natural nail.
const surface=original=>`
  ${handVaryings}
  ${anatomy}
  uniform float grasp;
  #define main castSkin
  ${original}
  #undef main
  ${glints}
  void main(){
    castSkin();
    if(handTone.w<=.001)return;
    vec3 baseLight=gl_FragColor.rgb;
    vec3 n=anatomyNormal,eye=normalize(cameraPosition-P);
    Ray bulb=illuminate(${sourceCount},P);
    float occlusion=mix(handTone.x,handTone.y,grasp);
    float shine=smoothstep(.24,.935,occlusion);
    float fold=manicure.w,padTone=handTone.z;
    vec2 p=manicure.xy;
    float bed=pow(abs(p.x),3.86)+pow(abs(p.y),2.91);
    float edge=max(.062,min(.33,fwidth(bed)*.96));
    float cap=(1.-smoothstep(1.-edge,1.+edge,bed))*smoothstep(.30,.62,manicure.z);
    float crescent=1.-smoothstep(-.826,-.758,p.x+.328*p.y*p.y);
    float free=smoothstep(.764,.878,p.x-.118*p.y*p.y);
    float ridge=smoothstep(.78,.99,bed)*(1.-smoothstep(1.04,1.58,bed));
    ridge*=smoothstep(.35,.66,manicure.z);
    float melanin=grain(local*89.)-.5;
    float fleck=grain(local*427.)-.5;
    float fine=grain(local*1056.)-.5;
    float footprint=max(length(dFdx(local)),length(dFdy(local)));
    float pore=(1.-smoothstep(.00032,.00195,footprint))*fine;
    float vascular=2.*anatomySample.g-1.;
    float veins=smoothstep(.012,.88,-vascular);
    float crease=smoothstep(.08,.86,vascular);
    float relief=anatomySample.r-.30;
    vec3 skin=baseLight+projectedLight(n,eye,cap);
    skin*=1.+.146*melanin+.115*fleck+.082*pore-.17*crease+.31*relief;
    skin*=mix(vec3(1.),vec3(.73,.86,.99),veins);
    skin*=mix(vec3(1.),vec3(1.046,.818,.82),.62*padTone+.53*fold);
    float rim=pow(max(0.,1.-abs(dot(n,eye))),2.);
    float thin=max(0.,dot(-n,bulb.direction))*padTone;
    // Short red transmission survives farther round a narrow finger than
    // the blue return. Limit the effect to soft tissue close to the lamp.
    float halo=throughSkin(dot(n,bulb.direction),.83).r;
    skin+=bulb.energy*vec3(.054,.011,.006)*(thin*rim+.74*halo);
    vec3 nail=skin*vec3(1.065,.926,.98)+ambient*vec3(.032,.016,.018);
    nail*=1.+.192*crescent+.024*sin(96.*p.y);
    nail=mix(nail,skin*vec3(1.16,1.25,1.51)+ambient*vec3(.052,.051,.036),free);
    skin=mix(skin,nail,cap)*(1.-.18*ridge);
    float contact=mix(.23,1.03,pow(occlusion,2.26));
    float crown=smoothstep(.38,.84,manicure.z)*(1.-smoothstep(.8,1.62,abs(p.y)));
    skin*=mix(contact,.44+.59*occlusion,.74*crown);
    skin+=(.32+.56*cap)*shine*surfaceLight(n,eye,cap);
    gl_FragColor.rgb=mix(baseLight,skin,handTone.w);
  }`;

export function palm(clothes,meta,bytes){
  const mesh=clothes.getObjectByName('MetaHuman body');
  const original=mesh.material;
  const count=mesh.geometry.attributes.position.count;
  const nail=new Int16Array(count*4),tone=new Uint8Array(count*4);
  const ids=new Uint16Array(bytes,...meta.indices);
  const tips=new Int16Array(bytes,...meta.nail);
  const pads=new Uint8Array(bytes,...meta.tone);
  for(let i=0;i<ids.length;i++){
    for(let j=0;j<4;j++){
      nail[4*ids[i]+j]=tips[4*i+j];
      tone[4*ids[i]+j]=pads[4*i+j];
    }
  }
  mesh.geometry.setAttribute('fingertip',new T.BufferAttribute(nail,4,true));
  mesh.geometry.setAttribute('pad',new T.BufferAttribute(tone,4,true));
  const grasp={value:0};
  const relief=reliefMap(meta,bytes);
  const finish=new T.ShaderMaterial({
    vertexShader:vertices(original.vertexShader),
    fragmentShader:surface(original.fragmentShader),
    uniforms:{...original.uniforms,grasp,handRelief:{value:relief},
      nearPosition:{value:new T.Vector3()},nearFlux:{value:new T.Vector4(0,0,0,0)}}
  });
  Object.assign(finish.defaultAttributeValues,original.defaultAttributeValues);
  mesh.material=finish;
  return {
    hold(amount){
      grasp.value=T.MathUtils.clamp(amount,0,1);
    },
    dispose(){
      mesh.material=original;
      relief.dispose();
      finish.dispose();
    }
  };
}

// Share the world-space position and linear power across all seated hands.
// The point source is supplied by the scene, so other sets remain unlit by it.
export function handLight(actors){
  const position=new T.Vector3(),flux=new T.Vector4(0,0,0,0);
  for(const {clothes} of Object.values(actors)){
    const {uniforms}=clothes.getObjectByName('MetaHuman body').material;
    uniforms.nearPosition.value=position;
    uniforms.nearFlux.value=flux;
  }
  return lamp=>{
    const {color,intensity,distance}=lamp;
    lamp.getWorldPosition(position);
    const falloff=distance>0?1/(distance*distance):0;
    flux.set(color.r*intensity,color.g*intensity,color.b*intensity,falloff);
  };
}

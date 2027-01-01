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
  #ifdef HAND_SCAN
    // Epic's scanned hand: tilt along the chart and depth in the skin's lines. The picture holds the left half of the chart's top, the right is its mirror.
    uniform sampler2D handScan;
    uniform float scanDepth;
  #endif
  float scanned;
  vec2 anatomySample;
  vec3 anatomyNormal;
  vec3 palmNormal(vec3 n,vec3 point,vec2 bodyUV){
    vec2 at=vec2(bodyUV.x-1.,2.*bodyUV.y-1.);
    vec3 tx=dFdx(point),ty=dFdy(point);
    vec3 rx=cross(ty,n),ry=cross(n,tx);
    float area=dot(tx,rx);
    vec2 ink=texture2D(handRelief,at).rg;
    // Up to one half the finish covers a bare forearm; the joint relief belongs to the hand.
    float weight=smoothstep(.5,1.,handTone.w);
    // Height varies over four millimetres from the edge of a fold to
    // the crest of a knuckle. Keep colour separate from surface relief.
    float rise=.004*(ink.r-.30)*weight;
    vec3 slope=dFdx(rise)*rx+dFdy(rise)*ry;
    anatomySample=ink;
    anatomyNormal=normalize(n-sign(area)*slope/max(1.e-10,abs(area)));
    scanned=0.;
    #ifdef HAND_SCAN
      vec2 chart=vec2(bodyUV.x-1.,bodyUV.y),ax=dFdx(chart),ay=dFdy(chart);
      float mirror=chart.x>.5?-1.:1.;
      vec2 size=vec2(2.*mirror,1./.4375);
      vec3 scan=textureGrad(handScan,vec2(mirror<0.?2.-2.*chart.x:2.*chart.x,(chart.y-.5625)/.4375),ax*size,ay*size).rgb;
      float deep=scanDepth*smoothstep(0.,.25,handTone.w);
      scanned=deep*2.*(scan.b-.5);
      vec2 lean=deep*vec2(mirror,1.)*(scan.rg-.5);
      vec3 along=rx*ax.x+ry*ay.x,upwards=rx*ax.y+ry*ay.y;
      float unit=sign(area)*inversesqrt(max(1.e-24,max(dot(along,along),dot(upwards,upwards))));
      anatomyNormal=normalize(anatomyNormal+unit*(along*lean.x+upwards*lean.y));
    #endif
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

// Fine hair on the back of the hand and of the first finger bones, drawn in
// the hand's rest frame (flat on the table, back up) so it moves with the skin.
// Each cell of 7 mm by 1.1 mm holds at most one hair that lies outward and
// towards the fingertips. Three neighbours are written out: no loop.
const coat=`
  uniform vec4 handHair;
  float strand(vec2 cell,vec2 at,float footprint){
    vec3 h=fract(sin(vec3(dot(cell,vec2(127.1,311.7)),dot(cell,vec2(269.5,183.3)),
                          dot(cell,vec2(419.2,371.9))))*43758.5453);
    float start=.42*h.y,reach=.38+.5*h.z;
    float t=(at.x-start)/reach;
    if(h.x<.42||t<0.||t>1.)return 0.;
    float line=cell.y+.5+.8*(h.z-.5)+.3*(h.y-.5)*sin(2.6*t);
    float distance=abs(at.y-line)*.0011;
    float width=.00006*(1.-smoothstep(.55,1.,t));
    return clamp(2.*width/footprint,0.,1.)*(1.-smoothstep(.4*footprint,1.3*footprint+width,distance));
  }
  float hairCoat(vec3 rest,float footprint){
    float side=sign(rest.x);
    vec2 along=normalize(vec2(.75*side,.66));
    vec2 at=vec2(dot(rest.xz,along)/.007,dot(rest.xz,vec2(-along.y,along.x))/.0011);
    vec2 cell=floor(at);
    at.x-=cell.x;
    return max(strand(cell,at,footprint),
           max(strand(cell+vec2(0.,1.),at,footprint),strand(cell-vec2(0.,1.),at,footprint)));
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
  ${coat}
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
    // The half-moon reaches a fifth of the way up the plate, widest in the middle.
    float crescent=1.-smoothstep(-.60,-.46,p.x+.42*p.y*p.y);
    float free=smoothstep(.72,.80,p.x-.118*p.y*p.y);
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
    // A raised cord or knuckle is lit by its slope alone: height adds no light.
    // Young, light hands are even: mottling, creases and veins belong to the older and darker ones.
    float even=1.-.6*smoothstep(.3,.45,dermal.r);
    skin*=1.+even*(.146*melanin+.115*fleck-.17*crease)+.082*pore+.06*relief;
    skin*=mix(vec3(1.),vec3(.73,.86,.99),even*veins);
    skin*=mix(vec3(1.),vec3(1.01,.94,.935),.62*padTone+.53*even*fold);
    // Lines hold less light and more blood; ridges, knuckles and tendons are paler and drier.
    float line=clamp(-scanned,0.,1.),crest=clamp(scanned,0.,1.);
    skin*=mix(vec3(1.),vec3(.84,.74,.72),line)*mix(vec3(1.),vec3(1.03,1.04,1.04),crest);
    float rim=pow(max(0.,1.-abs(dot(n,eye))),2.);
    float thin=max(0.,dot(-n,bulb.direction))*padTone;
    // Short red transmission survives farther round a narrow finger than
    // the blue return. Limit the effect to soft tissue close to the lamp.
    float halo=throughSkin(dot(n,bulb.direction),.83).r;
    skin+=bulb.energy*vec3(.054,.011,.006)*(thin*rim+.08*halo);
    // Back of the hand: the rest surface looks up. Hair stops at the last
    // finger bone, on the nail, in the knuckle folds and on the palm.
    vec3 lie=cross(dFdx(local),dFdy(local));
    vec3 faced=cross(dFdx(P),dFdy(P));
    float dorsal=smoothstep(.2,.75,normalize(lie).y*sign(dot(faced,n)));
    float growth=dorsal*(1.-padTone)*(1.-.85*fold)*(.45+.9*grain(local*61.));
    float hair=handHair.a*growth*hairCoat(local,footprint);
    skin=mix(skin,baseLight*handHair.rgb/max(dermal.rgb,vec3(.01)),min(.85,hair));
    // Blood shows through the plate; the half-moon and the free edge do not have it.
    vec3 nail=skin*vec3(1.04,.955,.975)+ambient*vec3(.032,.016,.018);
    nail=mix(nail,skin*vec3(1.12,1.07,1.06)+ambient*vec3(.04,.036,.034),.7*crescent);
    nail*=1.+.024*sin(96.*p.y);
    nail=mix(nail,skin*vec3(1.24,1.22,1.2)+ambient*vec3(.052,.05,.046),free);
    skin=mix(skin,nail,cap)*(1.-.18*ridge);
    float contact=mix(.23,1.03,pow(occlusion,2.26));
    float crown=smoothstep(.38,.84,manicure.z)*(1.-smoothstep(.8,1.62,abs(p.y)));
    skin*=mix(contact,.44+.59*occlusion,.74*crown);
    skin+=(.1+.6*cap)*shine*smoothstep(.5,1.,handTone.w)*surfaceLight(n,eye,cap);
    #ifdef FLESH
      // The table's lamp on pads and nails: held to the person's own red, as the face is.
      skin=restrained(skin,1.04*fleshLimit,.5);
    #endif
    gl_FragColor.rgb=mix(baseLight,skin,min(1.,2.*handTone.w));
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
      handHair:{value:new T.Vector4(...(meta.hair?.colour??[0,0,0]),meta.hair?.amount??0)},
      nearPosition:{value:new T.Vector3()},nearFlux:{value:new T.Vector4(0,0,0,0)}}
  });
  Object.assign(finish.defaultAttributeValues,original.defaultAttributeValues);
  // The rules for living skin (hue of the sheen, red held to the person's own) hold for hands too; until round 6 they were lost here.
  // Only that switch: the face's chart and pictures would need more vertex attributes than a graphics card offers beside the nails' own.
  if(original.defines?.FLESH)finish.defines.FLESH=1;
  if(original.uniforms.handScan)finish.defines.HAND_SCAN=1;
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

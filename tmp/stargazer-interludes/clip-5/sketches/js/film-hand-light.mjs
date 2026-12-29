// The four actors keep their existing complexion. The extra surfaces are
// measured in each hand's bind frame and never affect a face material.
import * as T from '/three/three.module.js';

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

// Soft contact between the digits is baked in the relaxed and closed
// hands. Leave a narrow pale edge and a half-moon on each natural nail.
const surface=original=>`
  ${handVaryings}
  uniform float grasp;
  #define main castSkin
  ${original}
  #undef main
  void main(){
    castSkin();
    if(handTone.w<=.001)return;
    vec3 baseLight=gl_FragColor.rgb;
    vec3 n=normalize(N),eye=normalize(cameraPosition-P);
    vec3 beam=normalize(lamp-P);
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
    float lines=sin(34.*fold+4.*fleck+6.*melanin);
    float folds=smoothstep(.78,1.,lines)*smoothstep(.12,.75,fold);
    vec3 skin=baseLight*(1.+.132*melanin+.087*fleck+.058*pore-.19*folds);
    skin*=mix(vec3(1.),vec3(1.046,.818,.82),.62*padTone+.53*fold);
    float rim=pow(max(0.,1.-abs(dot(n,eye))),2.);
    float thin=max(0.,dot(-n,beam))*padTone;
    skin+=vec3(.081,.008,.003)*thin*rim;
    float warmCatch=pow(max(0.,dot(normalize(eye+beam),n)),54.);
    float blueCatch=pow(max(0.,dot(normalize(eye+normalize(vec3(-.81,.74,-.34))),n)),42.);
    vec3 nail=skin*vec3(1.065,.926,.98)+vec3(.032,.016,.018);
    nail*=1.+.137*crescent+.034*sin(96.*p.y);
    nail=mix(nail,skin*vec3(1.16,1.25,1.51)+vec3(.052,.051,.036),free);
    skin=mix(skin,nail,cap)*(1.-.18*ridge);
    skin*=mix(.23,.955,pow(occlusion,2.26));
    skin+=(.029+.087*cap)*shine*(vec3(1.,.58,.29)*warmCatch+vec3(.52,.73,1.)*blueCatch);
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
  const finish=new T.ShaderMaterial({
    vertexShader:vertices(original.vertexShader),
    fragmentShader:surface(original.fragmentShader),
    uniforms:{...original.uniforms,grasp}
  });
  finish.defaultAttributeValues.turning=[0,0,0];
  mesh.material=finish;
  return {
    hold(t){
      grasp.value=T.MathUtils.smoothstep(t,1.935,2.38)*(1-T.MathUtils.smoothstep(t,6.017,6.361));
    },
    dispose(){
      mesh.material=original;
      finish.dispose();
    }
  };
}

// Epic's animated maps on the skin: the rig's 82 map outputs (41 strengths, each for tilt and for colour) say how much of three wrinkle maps and
// three blood-flow maps shows in each of 37 painted regions. Files: tools/sets/rig/wrinkles.py. It replaces the four hand-made fades of film-crew-folds.mjs.
import * as T from '/three/three.module.js';

/** Fragment stage, after chartFragment. foldShares(): how much of map 1, 2 and 3 shows at this place of the chart. */
export const ownWrinkles=`
  #ifdef OWN_RIG
    uniform highp sampler2DArray foldRegions;   // ten layers of four regions
    uniform mediump sampler2DArray foldTilt,foldTone;
    uniform vec4 foldStrength[10],lipStrength;  // lipStrength: the lips' strengths for map 3; those for map 1 are in foldStrength[4]
    uniform float foldsAtAll,foldGain;
    vec3 sharesHere=vec3(-1.);   // the relief and the colour of a pixel ask for the same shares: read once
    vec3 foldShares(Chart c){
      if(sharesHere.x>=0.)return sharesHere;
      if(foldsAtAll<.002)return vec3(0.);
      vec4 share[10];
      for(int i=0;i<10;i++)share[i]=textureGrad(foldRegions,vec3(c.at,float(i)),c.dx,c.dy);
      float one=0.,two=0.,three=dot(share[4],lipStrength);
      for(int i=0;i<5;i++)one+=dot(share[i],foldStrength[i]);
      for(int i=5;i<8;i++)two+=dot(share[i],foldStrength[i]);
      for(int i=8;i<10;i++)three+=dot(share[i],foldStrength[i]);
      return sharesHere=clamp(vec3(one,two,three),0.,1.);
    }
    vec3 foldLayer(mediump sampler2DArray maps,Chart c,vec3 share){
      vec3 sum=vec3(0.);
      for(int i=0;i<3;i++)if(share[i]>.002)sum+=share[i]*(textureGrad(maps,vec3(c.at,float(i)),c.dx,c.dy).rgb-127./255.);
      return sum;
    }
    // The difference maps hold differences of stored (sRGB) colour, so they are added to the colour as stored.
    vec3 flushed(vec3 tone,vec3 change){
      vec3 stored=mix(tone*12.92,1.055*pow(max(tone,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,tone))+change;
      stored=clamp(stored,0.,1.);
      return mix(stored/12.92,pow((stored+.055)/1.055,vec3(2.4)),step(.04045,stored));
    }
  #endif
`;

async function stack(url){
  const bitmap=await createImageBitmap(await (await fetch(url)).blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const {width,height}=bitmap,canvas=new OffscreenCanvas(width,height),pen=canvas.getContext('2d',{willReadFrequently:true});
  pen.drawImage(bitmap,0,0);
  const texture=array(new Uint8Array(pen.getImageData(0,0,width,height).data.buffer),width,3);
  bitmap.close();
  return texture;
}
function array(data,size,layers){
  const texture=new T.DataArrayTexture(data,size,size,layers);
  texture.format=T.RGBAFormat;texture.type=T.UnsignedByteType;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=8;texture.needsUpdate=true;
  return texture;
}
let regions;
const everybody=assets=>regions??=Promise.all([fetch(assets.face('rig/wrinkle-masks.json')).then(a=>a.json()),
  fetch(assets.face('rig/wrinkle-masks.bin.gz')).then(a=>new Response(a.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())])
  .then(([about,data])=>({about,texture:array(new Uint8Array(data),about.size,about.layers.length)}));

/** Puts the maps on the skin FINISHES[0] and lets RIG's outputs drive them. Without the files the skin keeps its earlier folds. */
export async function wrinkled(finishes,rig,key,assets){
  const skin=finishes[0],asked=new URLSearchParams(globalThis.location?.search??'').get('folds');
  if(asked==='0'||!skin.defines?.SKIN_RELIEF)return;
  const [{about,texture},tilt,tone]=await Promise.all([everybody(assets),stack(assets.face(`rig/${key}-wrinkle.png`)),stack(assets.face(`rig/${key}-flow.png`))]);
  const strength=about.layers.map(()=>new T.Vector4()),lips=new T.Vector4(),out=new Map(rig.meta.maps.map((name,i)=>[name,i]));
  const map=name=>out.get(name)??-1,group=name=>name.match(/wm(\d)/)[1];
  const slots=about.layers.map((row,l)=>row.map(name=>!name?-1:map(l===4?'head_wm1_normal.'+name:`head_wm${group(name)}_normal.${name}`)));
  const third=about.layers[4].map(name=>map('head_wm3_normal.'+name));
  if([...slots.flat(),...third].filter(i=>i<0).length!==3)throw Error('The wrinkle regions do not fit the outputs of this rig');
  Object.assign(skin.uniforms,{foldRegions:{value:texture},foldTilt:{value:tilt},foldTone:{value:tone},foldStrength:{value:strength},lipStrength:{value:lips},
    foldsAtAll:{value:0},foldGain:{value:Number(asked??1)}});
  delete skin.defines.SKIN_LINES;
  skin.defines.OWN_RIG=1;
  skin.needsUpdate=true;
  const express=finishes.express,dispose=finishes.dispose;
  finishes.express=(pose,action)=>{
    express?.(pose,action);
    skin.uniforms.creaseL?.value.set(0,0,0,0);skin.uniforms.creaseR?.value.set(0,0,0,0);
    let most=0;
    const set=(v,row)=>{const n=row.map(i=>i<0?0:rig.maps[i]);most=Math.max(most,...n);v.fromArray(n);};
    slots.forEach((row,l)=>set(strength[l],row));set(lips,third);
    skin.uniforms.foldsAtAll.value=most;
  };
  finishes.dispose=()=>{tilt.dispose();tone.dispose();dispose?.();};
}

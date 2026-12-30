// One finished skin map per person, baked offline by tools/sets/complexion/skin_map/bake.py:
// the skin's own colour all round the head, with the paintings' light, hair and gear taken out.
// The map lies in the MetaHuman's own chart. A point on one of the chart's cuts has two places
// in it; both travel to the fragment, which takes the one its triangle is not stretched in.
import * as T from '/three/three.module.js';

/** `&skin=old` in the address keeps the earlier run-time projection of the two paintings, for comparison. */
export function wantsSkinMap(){
  return new URLSearchParams(globalThis.location?.search??'').get('skin')!=='old';
}

async function picture(url,colour){
  const map=await new T.TextureLoader().loadAsync(url);
  map.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace;
  map.anisotropy=16;
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  return map;
}

// MetaHuman's tiling pore relief (tools/sets/complexion/skin_map/micro.py), the same tile for everybody.
async function tile(url){
  // `&micro=0` lays a level tile instead, to see what the pore relief does.
  if(new URLSearchParams(globalThis.location?.search??'').get('micro')==='0'){
    const level=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);
    level.needsUpdate=true;
    return level;
  }
  const map=await picture(url,false);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

/** The map of one person, or null where none was baked (the old projection then stays in use). */
export async function skinMap(key,assets){
  if(!wantsSkinMap())return null;
  const listed=await fetch(assets.face(key+'-skin.json'));
  if(!listed.ok)return null;
  const files=await listed.json();
  // A layer is something a scene switches on over the clean base skin (Mara's soot): what it multiplies the colour by.
  const [chart,colour,fine,soot,micro,body]=await Promise.all([
    fetch(assets.face(files.chart)).then(answer=>answer.arrayBuffer()),
    picture(assets.face(files.colour),true),picture(assets.face(files.fine),false),
    files.layers.soot?picture(assets.face(files.layers.soot),false):null,
    tile(assets.face('skin-micro.png')),picture(assets.face('body-tone.png'),false)]);
  return {chart:new Float32Array(chart),colour,fine,soot,micro,body,dispose(){colour.dispose();fine.dispose();soot?.dispose();micro.dispose();body.dispose();}};
}

export const chartVertex=`
  #ifdef SKIN_MAP
    attribute vec4 chart;
    varying vec4 chartPlace;
  #endif
`;

export const chartFragment=`
  #ifdef SKIN_MAP
    uniform sampler2D skinColour,skinFine,skinMicro;
    #ifdef SKIN_SOOT
      uniform sampler2D skinSoot;
      uniform float sootAmount;
    #endif
    varying vec4 chartPlace;
    struct Chart{vec2 at,dx,dy;};
    // Across a cut one of the two sets jumps to the other side of the chart inside this triangle.
    Chart chartAt(){
      vec2 ax=dFdx(chartPlace.xy),ay=dFdy(chartPlace.xy),bx=dFdx(chartPlace.zw),by=dFdy(chartPlace.zw);
      bool first=dot(ax,ax)+dot(ay,ay)<=dot(bx,bx)+dot(by,by);
      if(first)return Chart(chartPlace.xy,ax,ay);
      return Chart(chartPlace.zw,bx,by);
    }
  #endif
`;

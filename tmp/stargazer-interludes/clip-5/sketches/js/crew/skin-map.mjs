// One finished skin map per person, baked offline by tools/sets/complexion/skin_map/bake.py:
// the skin's own colour all round the head, with the paintings' light, hair and gear taken out.
// The map lies in the MetaHuman's own chart. A point on one of the chart's cuts has two places
// in it; both travel to the fragment, which takes the one its triangle is not stretched in.
import * as T from '/three/three.module.js';
import {wantsLayers} from './skin-layers.mjs';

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

// MetaHuman's tiling pore relief (tools/sets/complexion/skin_map/micro.py), a common tile unless the portrait supplies one.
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

// The scanned relief of hands and forearms (tools/sets/complexion/skin_map/hands.py), one picture that everybody at the table shares.
let scan;
const handScan=url=>scan??=picture(url,false);

/** The map of one person, or null where none was baked (the old projection then stays in use). */
export async function skinMap(key,assets){
  if(!wantsSkinMap())return null;
  // `&skin=try` reads the maps a builder is still working on (faces/skin-try/), without touching the installed ones.
  const set=new URLSearchParams(globalThis.location?.search??'').get('skin');
  const folder=set?'skin-'+set.replace(/[^a-z0-9]/g,'')+'/':'';
  const listed=await fetch(assets.face(folder+key+'-skin.json'));
  if(!listed.ok)return null;
  const source=await listed.json();
  const layers=wantsLayers(source);
  // A detailed portrait may repack height channels as region weights.
  // The older shader still needs the original height and cavity maps.
  const files=layers&&source.layers.portrait?{...source,...source.layers.portrait}:source;
  for(const name of ['chart','colour','fine','relief','lines','surface','pores','detail','vermilion'])if(files[name])files[name]=folder+files[name];
  if(files.layers.soot)files.layers.soot=folder+files.layers.soot;
  // A layer is something a scene switches on over the clean base skin (Mara's soot): what it multiplies the colour by.
  // `&relief=0` leaves Epic's pore relief out, to see what it does.
  const wantsRelief=files.relief&&new URLSearchParams(globalThis.location?.search??'').get('relief')!=='0';
  // `&lines=0` leaves out the wrinkles that the acting fades in.
  const wantsLines=files.lines&&new URLSearchParams(globalThis.location?.search??'').get('lines')!=='0';
  const [chart,colour,fine,soot,micro,body,relief,lines,hands,surface,pores,vermilion,detail]=await Promise.all([
    fetch(assets.face(files.chart)).then(answer=>answer.arrayBuffer()),
    picture(assets.face(files.colour),true),picture(assets.face(files.fine),false),
    files.layers.soot?picture(assets.face(files.layers.soot),false):null,
    tile(assets.face('skin-micro.png')),picture(assets.face('body-tone.png'),false),
    wantsRelief?picture(assets.face(files.relief),false):null,
    wantsLines?picture(assets.face(files.lines),false):null,handScan(assets.face('hand-scan.png')),
    // Epic's roughness and specular level of every place (skin_map/surface.py), and Epic's tiling pores as slopes (skin_map/tile.py).
    files.surface?picture(assets.face(files.surface),false):null,layers?tile(assets.face(files.pores??'skin-pores.png')):null,
    files.vermilion&&layers?picture(assets.face(files.vermilion),true):null,
    files.detail&&layers&&wantsRelief?picture(assets.face(files.detail),false):null]);
  return {layers,flesh:files.flesh,sheen:files.sheen,tone:files.tone,tilt:files.tilt,chart:new Float32Array(chart),colour,fine,soot,micro,body,relief,lines,hands,surface,pores,vermilion,detail,variance:files.variance,
    dispose(){
      for(const map of [detail,vermilion,surface,pores,colour,fine,soot,micro,body,relief,lines])map?.dispose();
    }};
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
    #ifdef SKIN_RELIEF
      // Epic's scanned relief for this person (tools/sets/complexion/skin_map/relief.py): tilt along u and v, and cavity.
      uniform sampler2D skinPores;
    #endif
    #ifdef SKIN_LINES
      // Epic's wrinkle maps for this person (tools/sets/complexion/skin_map/expression.py): tilt where brows rise, frown, eyes squint, mouth smiles.
      uniform sampler2D skinLines;
    #endif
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

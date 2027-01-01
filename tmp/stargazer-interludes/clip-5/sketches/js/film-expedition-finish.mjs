// Small, shared material maps, baked once when the expedition is built.
// Filter the engraving down to the size of a swimmer in the distance.
import * as T from '/three/three.module.js';
import {bronze} from '/js/materials.mjs';
import {patched} from '/js/reef-surface.mjs';
import {lots} from './draft-kit.mjs';
import {tau} from './film-forms.mjs';

function texture(size,pixels,colour){
  const map=new T.DataTexture(pixels,size,size);
  if(colour)map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

// The same engraved grooves catch the light on one edge and go matte inside.
function surface(material,size,depth,paint){
  const pixels=new Uint8ClampedArray(4*size*size), relief=new Uint8ClampedArray(pixels.length);
  const random=lots(15923);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*(x+y*size);
    const [r,g,b,h,rough]=paint((x+.5)/size,(y+.5)/size,random()-.5);
    pixels.set([r,g,b,255],i);
    relief.set([255*h,255*rough,0,255],i);
  }
  material.map=texture(size,new Uint8Array(pixels.buffer),true);
  material.bumpMap=material.roughnessMap=texture(size,new Uint8Array(relief.buffer),false);
  material.bumpScale=depth;
  return material;
}

function hide(u,v,grain){
  // Rows of scalloped tooling above a cross weave on the lower shell.
  const row=12*v, flute=18*u+.5*Math.floor(row);
  const arc=(row%1)-.18-.42*Math.cos(Math.PI*flute)**2;
  const cut=Math.exp(-150*arc*arc), lip=Math.exp(-75*(arc-.14)**2);
  const warp=Math.sin(tau*(u*52+v*32))*Math.sin(tau*(u*52-v*32));
  const dye=.91+.16*warp+.12*grain+.33*lip-.51*cut;
  return [18*dye,58*dye,67*dye,.45+.15*warp+.09*grain+.23*lip-.28*cut,.81-.24*lip+.14*cut];
}

function binding(u,v,grain){
  const twist=Math.sin(tau*(v*26+u*6));
  const thread=1+.093*grain+.044*twist-.25*twist**18;
  return [82*thread,39*thread,24*thread,.54+.16*grain+.065*twist,.86+.12*grain];
}

function compass(u,v,grain){
  const x=2*u-1,z=2*v-1,r=Math.hypot(x,z);
  const a=Math.atan2(x,-z)/tau;
  // Six long vanes and six short ones. Two facets per vane under the crystal.
  const turns=12*a, vane=Math.round(turns), side=turns-vane;
  const tip=vane%2===0?.68:.44;
  const band=(radius,width)=>Math.abs(r-radius)<width;
  const ticks=Math.abs(6*turns-Math.round(6*turns));
  const gilded=band(.75,.012)||band(.27,.014)||band(.94,.012)||
    (r>.795&&r<.927&&Math.abs(side)<.097)||(r>.86&&r<.93&&ticks<.115);
  const intensity=.78+grain*.08+.22*Math.sin(Math.PI*r)+.1*Math.cos(tau*turns);
  if(gilded)return [252,207,120,.65,.8];
  if(r<tip-(tip-.18)*Math.abs(side)*2)
    return side<0?[132,239,248,.52,.7]:[28,141,173,.48,.61];
  const current=.5+.5*Math.sin(tau*(6*a+3*r));
  return [8,35*intensity+19*current,77*intensity+30*current,.39,.59];
}

function vial(u,v,grain){
  const lines=1-.68*Math.abs(Math.sin(3*tau*u+v*3))**12;
  const meniscus=.37+.63*Math.sin(Math.PI*v)**.48;
  const level=24*v;
  const mark=Math.abs(level-Math.round(level))<.10&&Math.cos(2*tau*u)>(Math.round(level)%4?.91:.48);
  if(mark)return [39,50,62,.23,.95];
  const glow=meniscus*lines+.03*grain;
  return [234*glow,252*glow,255*glow,.52,.63];
}

export function finishes(){
  function enamel(color,metalness,roughness,emissive,emissiveIntensity){
    return new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity});
  }
  // The brass comes from the pool makers. Exposed high spots are burnished,
  // recesses keep their darker oxide, and the instrument reflects the set.
  const metal=bronze({scale:.095,silt:.034,wear:.72,roughness:.78,metalness:.91});
  const dial=surface(new T.MeshPhysicalMaterial({
    metalness:.44,roughness:.31,clearcoat:.78,clearcoatRoughness:.115,
    emissive:0xa8deff,emissiveIntensity:.18
  }),384,.00041,compass);
  const core=surface(enamel(0x8fecff,.33,.28,0x32eaff,.56),128,.00019,vial);
  const resin=core.clone();
  resin.color.setHex(0xffcf73);
  resin.emissive.setHex(0xffa122);
  for(const mat of [dial,core,resin])mat.emissiveMap=mat.map;
  const stock={
    hide:surface(enamel(0xffffff,.12,.72,0x092637,.06),256,.0018,hide),
    binding:surface(enamel(0xffffff,.12,.63,0x401705,.03),192,.00055,binding),
    gold:metal,dial,
    lens:enamel(0x104262,.54,.17,0x063352,.6),
    pearl:enamel(0x5cd9ff,.42,.14,0x15d5ff,.71),
    warm:enamel(0xffac32,.40,.18,0xf59812,.45),
    blue:core,amber:resin
  };
  for(const material of Object.values(stock))recesses(material);
  return stock;
}

// Restrict the light reaching the seam under the lid. The instance matrix
// puts every fitting in the same case frame, independent of the stroke.
function recesses(material){
  patched(material,'Recessed instruments',{
    declare:'varying vec3 casePoint;\n',
    vertex:{project_vertex:'casePoint=(instanceMatrix*vec4(transformed,1.)).xyz;'},
    fragment:{opaque_fragment:`
      float sky=smoothstep(.054,.205,casePoint.y);
      float lip=1.-smoothstep(.002,.025,abs(casePoint.y-.119));
      float collar=abs(length(casePoint.xz-vec2(0.,-.044))-.14);
      float recess=(1.-smoothstep(.004,.037,collar))*smoothstep(.155,.2,casePoint.y);
      gl_FragColor.rgb*=mix(vec3(.19,.23,.29),vec3(.95,.97,1.),sky)*
        (1.-.39*lip)*(1.-.28*recess);
    `}
  });
}

// Anchor contact shading to the swimmer's back, before the stroke deforms it.
// The underside of a wing and an arm reaching past the case stay unaffected.
export function saddleShade(material,scale,ids=[]){
  const wearing=ids.length?ids.map(id=>'abs(vBody.w-'+id+'.)<.25').join('||'):'true';
  patched(material,'Saddle '+scale.toArray().join('/')+' '+ids.join('/'),{
    fragment:{opaque_fragment:`
      if((${wearing})&&vSkin.x<.634&&vUp>.0){
        float radius=length(vRest.xz/vec2(${.216*scale.x},${.305*scale.z}));
        float occlusion=(1.-smoothstep(.55,1.34,radius))*smoothstep(.0,.56,vUp);
        gl_FragColor.rgb*=1.-.84*occlusion;
      }
    `}
  });
}

// Portraits and distant schools share the same Blender mesh, rig and wing structures.
import * as T from '/three/three.module.js';
import { createBuilder, finest, palm, shape } from './pair-builder.mjs';
import { factions, lots, stands } from './draft-kit.mjs';
import { grow, put, vec } from './film-forms.mjs';

const spectra = { architects:[.56,.16,1.1], skeptics:[.055,1,.45], listeners:[1,.55,.07] };
const signs = new Map();

// In skin coordinates, so that the cups turn, stretch and vanish over the edge of the wing.
function organs(kind) {
  if(signs.has(kind)) return signs.get(kind);
  const random=lots(130), size=2048, canvas=new OffscreenCanvas(size,size), pen=canvas.getContext('2d');
  pen.fillStyle='black';
  pen.fillRect(0,0,size,size);
  pen.globalCompositeOperation='lighter';
  for(const [x,z,scale,lum] of factions[kind].lights) {
    const u=(1+x+.005*(random()-.5))*size/2, v=(1+z+.006*(random()-.5))*size/2;
    const r=scale*(6.6+4*random()), power=random()<.067 ? 0 : lum*(.6+.54*random());
    const lens=pen.createRadialGradient(u,v,0,u,v,4.4*r);
    for(const [d,core,rim,cup] of [[0,255,84,0],[.105,168,47,0],[.19,68,24,22],[.205,132,23,38],[.23,5,15,240],[.29,0,13,190],[.4,0,12,0],[1,0,0,0]]){
      lens.addColorStop(d,'rgb('+core*power+','+rim*power+','+cup+')');
    }
    pen.fillStyle=lens;
    pen.fillRect(u-4.4*r,v-4.4*r,8.8*r,8.8*r);
  }
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  map.anisotropy=8;
  signs.set(kind,map);
  return map;
}

export function mark(material,kind,strength,transmission=1) {
  material.userData.faction=kind;
  const skin=material.onBeforeCompile;
  material.customProgramCacheKey=()=>'held-faction-skin';
  material.onBeforeCompile=shader=>{
    skin(shader);
    shader.uniforms.organs={value:organs(kind)};
    shader.uniforms.thicknessTint={value:transmission};
    shader.uniforms.organTint={value:vec(...spectra[kind]).multiplyScalar(strength)};
    shader.fragmentShader='uniform sampler2D organs; uniform vec3 organTint; uniform float thicknessTint;\n'+shader.fragmentShader.replace(
      'totalEmissiveRadiance = skin.glow;',`
      vec3 spots=texture2D(organs,vRest.xz*.5+.5).rgb*step(vSkin.x,.634)*smoothstep(.04,.33,vUp);
      float membrane=smoothstep(.19,.62,abs(vRest.x))*step(vSkin.x,.634);
      diffuseColor.rgb*=1.-spots.b*.86;
      float glowLine=spots.r*2.75+spots.g*.72;
      // Let a little pressure travel from the nape along each row of
      // organs. Cup rims stay dark while their lenses catch the key.
      float pulseAt=2.16*vWake.x+.24*sin(.83*vWake.x)-5.9*length(vRest.xz-vec2(0.,-.61));
      float lens=smoothstep(.075,.61,glowLine);
      roughnessFactor=mix(roughnessFactor,.21,lens);
      skin.reflection+=vec3(.011,.019,.023)*lens;
      float signal=glowLine*(.974+.086*sin(pulseAt)+.026*sin(2.*pulseAt-.79));
      totalEmissiveRadiance=skin.glow+organTint*(signal+.044*membrane*membrane);
      vec3 tint=normalize(organTint);
      vec3 transmitted=skin.through;
      // Re-emission in the membrane lets the group's pigment show through a gold backlight.
      skin.through=mix(transmitted,tint*1.22*(.46*transmitted+.54*transmitted.r),.60*membrane)*mix(thicknessTint,sqrt(thicknessTint),membrane);
    `);
  };
}

function collar(root) {
  const crystal = new T.MeshPhysicalMaterial({color:0xb89def, metalness:.42, roughness:.22, emissive:0x533273, emissiveIntensity:.65});
  const frame=Array.from({length:6},(_,i)=>{
    const a=(i+.5)*Math.PI/3;
    return [.136*Math.cos(a),.028+.121*Math.sin(a),-.642+.034*Math.sin(a)];
  });
  for(let i=0;i<6;i++){
    grow(root,crystal,[frame[i],frame[(i+1)%6]],.006,{steps:3,sides:6});
    put(root,new T.Mesh(new T.IcosahedronGeometry(.011,0),crystal),frame[i]);
  }
}
function ribbon(root) {
  const silk=new T.MeshStandardMaterial({color:0x378555,roughness:.58,emissive:0x16412a});
  for(const sign of [-1,1]){
    grow(root,silk,[[.05*sign,-.014,-.7],[.096*sign,.067,-.64],[.17*sign,.18,-.32],[.26*sign,.23,.26],[.32*sign,.18,.57],[.21*sign,.25,1.05]],
      t=>.017*(1-.86*t*t));
  }
}
// A juvenile keeps its own scattered blue-green organs even in the
// amber light of the ship. Keep the scattered pattern independent of age.
export function youngSkin(material, youth = {value:1}) {
  const original=material.onBeforeCompile;
  material.customProgramCacheKey=()=>'young-skin';
  material.onBeforeCompile=shader=>{
    original(shader);
    shader.uniforms.juvenileCoat=youth;
    shader.fragmentShader='uniform float juvenileCoat;\n'+shader.fragmentShader.replace(
      'skin.through = exp(-mix(round_, sheet, wing));',`
      float edgeLight=smoothstep(.42,.83,u+.1*drift-.13*inside.r);
      skin.through=exp(-mix(round_,sheet,wing))*mix(1.,mix(.048,.84,edgeLight),juvenileCoat);
    `).replace('skin.colour += sheen*scales*(.10 + .45*grazing);',`
      skin.colour+=sheen*scales*(.10 + .45*grazing);
      float bands=pow(abs(sin(18.*leaf.x+6.*leaf.y+drift*1.31)),3.);
      float lightness=.38+wing*mix(.13,1.65,bands)*smoothstep(.14,.34,u);
      skin.colour+=juvenileCoat*vec3(.009,.080,.072)*lightness*(.4+inside.r+layers.g)*(.57+.6*cells.z)*(1.-limb)*smoothstep(.02,.28,vUp);
    `);
  };
}

export async function swimmer(parent, {
  number, child=0, kind, at, nose=[0,1,0], back=[0,0,1], size=1.25,
  level=2, build, strength=1, transmission=1, posture={}, phase=1, scattered=child ? 3.75 : .58
}) {
  const shapes=[shape.near1,shape.near2,level===2 ? await finest() : shape.near2];
  const one=createBuilder({number,young:child,shapes,braced:!!posture.held});
  if(build) one.self.build.set(...build);
  if(child) {
    one.self.body.set(1.04,.92,.8,number);
    one.coat={value:1};
    youngSkin(one.mesh.material,one.coat);
  }
  one.root.name=(kind??'Friends')+' · '+number+(child?' · young':'');
  one.mesh.name='Swimmer';
  one.draw(level);
  one.swim(phase,posture);
  one.shine({strength:scattered,screen:1080});
  const dots=one.root.children.find(part=>part.name==='lamps');
  dots.onBeforeRender=r=>{dots.material.uniforms.screen.value=r.getRenderTarget()?.height ?? 1080;};
  if(kind) mark(one.mesh.material,kind,strength,transmission);
  if(kind==='architects') collar(one.root);
  if(kind==='skeptics') ribbon(one.root);
  put(parent,one.root);
  stands(one,at,nose,back,size);
  one.root.updateMatrix();
  return one;
}
// One extended finger, three folded fingers and the opposing thumbs.
// The centre of the second long digit's pad, fitted to the skinned high
// resolution hand at this flexion. Its terminal cap has a 7 mm radius.
const contactFinger=[.23,-.062,.051,.115];
const contactPad=vec(-.0148,-.0106,.415);

/** Meet a control at the given pad centre. The palm frame is in the same
 * space as the swimmer. The arm solver mirrors a left arm after posing. */
export function touchControl(one,side,point,orientation,pressure) {
  const {root}=one;
  const inv=root.quaternion.clone().invert();
  const wrist=point.clone().sub(root.position).applyQuaternion(inv).divide(root.scale);
  const turn=inv.multiply(orientation);
  if(side<0){wrist.x*=-1;turn.y*=-1;turn.z*=-1;}
  wrist.sub(contactPad.clone().applyQuaternion(turn));
  const fold=1-pressure;
  // The fingertip leaves the glass before the remaining joints relax.
  const spread=.075*fold;
  const fingers=[
    [.76+spread,.5,.84,.55-.29*fold,.28],
    [.48-spread,.51-.24*fold,.76-.31*fold,.49-.27*fold],
    [contactFinger[0],contactFinger[1]+.28*fold,contactFinger[2]+.38*fold,contactFinger[3]+.19*fold],
    [-.14+spread,.56-.23*fold,.81-.29*fold,.52-.22*fold],
    [-.43+spread,.67-.26*fold,.9-.31*fold,.58-.26*fold],
    [.71+spread,.55,.87,.65-.25*fold,.31]
  ];
  return {wrist,turn,out:[.82,-1,.14],fingers};
}

/** Position of the middle of the cupped hand in the parent's coordinates. */
export function hand(one, side=1) {
  const p=palm.clone();
  p.x*=side;
  return p.applyMatrix4(one.limbs.matrices[side===1 ? 6 : 31]).applyMatrix4(one.root.matrix);
}

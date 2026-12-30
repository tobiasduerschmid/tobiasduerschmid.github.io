// Portraits and distant schools share the same Blender mesh, rig and wing structures.
import * as T from '/three/three.module.js';
import { createBuilder, finest, palm, shape } from './pair-builder.mjs';
import { stands } from './draft-kit.mjs';
import { signLights } from './film-sign-lights.mjs';
import { form, grow, put, skin as sheet, vec } from './film-forms.mjs';
import { rides } from './pair-worn.mjs';
import { crowdOfListeners, growEars } from './film-listener-sign.mjs';

const spectra = { architects:[.56,.16,1.1], skeptics:[.055,1,.45], listeners:[1,.55,.07] };
const signs = new Map();

// In skin coordinates, so that the cups turn, stretch and vanish over the edge of the wing.
function organs(kind) {
  if(signs.has(kind)) return signs.get(kind);
  const size=2048, canvas=new OffscreenCanvas(size,size), pen=canvas.getContext('2d');
  pen.fillStyle='black';
  pen.fillRect(0,0,size,size);
  pen.globalCompositeOperation='lighter';
  for(const {x,z,radius,power} of signLights(kind)) {
    const u=(1+x)*size/2, v=(1+z)*size/2, r=radius*size/2;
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
  if(kind==='listeners') crowdOfListeners(material);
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
      // The round head stretches the sign into blots, so there it fades and the eyes stay the brightest thing.
      spots*=1.-.85*min(1.,1.5*LOOK_)*smoothstep(-.60,-.76,vRest.z);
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
      // The sign of the group shows the mood, too: it wakes with joy, pales with sorrow.
      signal*=mix(1.,moodGlow(vWake.x),.72);
      totalEmissiveRadiance=skin.glow+organTint*(signal+.044*membrane*membrane);
      vec3 tint=normalize(organTint);
      vec3 transmitted=skin.through;
      // Re-emission in the membrane lets the group's pigment show through a gold backlight.
      skin.through=mix(transmitted,tint*1.22*(.46*transmitted+.54*transmitted.r),.60*membrane)*mix(thicknessTint,sqrt(thicknessTint),membrane);
    `);
  };
}

// Both signs lie on the resting body, just above its skin, and go with it in every stroke (js/pair-worn.mjs).
function collar(one) {
  const crystal = new T.MeshPhysicalMaterial({color:0xb89def, metalness:.42, roughness:.22, emissive:0x533273, emissiveIntensity:.65});
  const ring=put(one.root,new T.Group()), at=a=>{const y=Math.sin(a);return [.166*Math.cos(a),y*(y>0?.098:.086),-.612-.012*y];};
  for(let i=0;i<6;i++){
    grow(ring,crystal,[0,1,2,3,4].map(k=>at((i+.5+k/4)*Math.PI/3)),.0055,{steps:10,sides:6});
    put(ring,new T.Mesh(new T.IcosahedronGeometry(.0105,0),crystal),at((i+.5)*Math.PI/3));
  }
  rides(one,ring,{withHead:true});
}
/** Two flat blades of seagrass on each side from the nape, the inner one shorter. They lie along the back and turn over slowly where they trail free. */
function ribbon(one) {
  const blade=new T.MeshStandardMaterial({color:0x2f7a4c,roughness:.42,emissive:0x0a2616,vertexColors:true,side:T.DoubleSide}), sash=put(one.root,new T.Group());
  for(const side of [-1,1])for(const [ends,wide,off] of [[1,.024,0],[.74,.017,.042]]){
    const way=new T.CatmullRomCurve3([[.045,.106,-.565],[.080,.111,-.46],[.115,.121,-.32],[.150,.120,-.10],[.180,.125,.15],[.190,.135,.42],[.185,.160,.70],[.170,.185,.98]]
      .map(([x,y,z])=>new T.Vector3(side*(x-off*T.MathUtils.smoothstep(z,-.56,-.1)),y+.10*off,z)));
    const leaf=sheet(72,8,(u,v)=>{
      const t=u*ends, across=2*v-1, at=way.getPointAt(t), along=way.getTangentAt(t), flat=new T.Vector3(0,1,0).cross(along).normalize();
      // Flat on the back, and in slow turns behind it.
      flat.applyAxisAngle(along,side*(.10+.8*T.MathUtils.smoothstep(t,.55,1.1)));
      const lift=along.clone().cross(flat).multiplyScalar(-Math.sign(along.clone().cross(flat).y)||1);
      return at.addScaledVector(flat,across*wide*Math.sin(.30+2.80*u)**.7).addScaledVector(lift,.10*wide*across*across).toArray();
    });
    // A pale rib in the middle, darker flanks, and towards the end it gets lighter.
    const {uv}=leaf.attributes, tint=new Float32Array(3*uv.count);
    for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=Math.abs(2*uv.getY(i)-1),k=(v<.1?1.7:v>.9?1.15:.55+.25*Math.cos(9*v))*(.8+.5*u);tint.set([.8*k,k,.7*k],3*i);}
    leaf.setAttribute('color',new T.BufferAttribute(tint,3));
    form(sash,leaf,blade);
  }
  rides(one,sash);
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

/** The three friends keep their numbers through the whole film. By them one knows their golden eyes again, as children, grown up, and wherever they go. */
const friends={3:'architects',8:'listeners',14:'skeptics'};
const eyesOf=(number,kind)=>friends[number]&&(!kind||kind===friends[number])?'gold':undefined;

export async function swimmer(parent, {
  number, child=0, kind, at, nose=[0,1,0], back=[0,0,1], size=1.25,
  level=2, build, strength=1, transmission=1, posture={}, phase=1, scattered=child ? 3.75 : .58, iris=eyesOf(number,kind)
}) {
  const shapes=[shape.near1,shape.near2,level===2 ? await finest() : shape.near2];
  const one=createBuilder({number,iris,young:child,shapes,braced:!!posture.held});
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
  if(kind==='listeners') growEars(one,1);
  if(kind==='architects') collar(one);
  if(kind==='skeptics') ribbon(one);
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

// The door of the library of glass, in the technique of clip 4: a slab of glass as thick as a hand is long, in a bed of bronze, see archive-door-bronze.mjs. Seven layers of digits lie in it, and a mark of nacre in the fifth. A thread of light from
// Sophia's lamp goes in, bends, and meets the mark. Then the light goes out from the mark through all the digits in the glass, a gleam runs around the frame, twelve digits of nacre wake, the hooks turn away, and the slab sinks and slides aside. Where and
// when all this is says glass-door.mjs, with its camera and lamp.
//
// In the slab every ray of the eye is followed: bent where it enters, thrown back under the upper face, as glass does at a flat angle, and greener the longer it was inside. So the thread stands there twice, once as a mirror image.
// The numbers in the shader are those of glass-measures.mjs, where the third one counts ahead. For three.js it is turned round.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createBehind } from './archive-behind.mjs';
import { createLockGas } from './archive-door-gas.mjs';
import { createDoorBronze } from './archive-door-bronze.mjs';
import { createFallingDust } from './archive-dust-grains.mjs';
import { inFewerFolds } from './archive-floor-mirror.mjs';
import { doorAt, doorPlaces, doorSlab, doorTimes } from './glass-door.mjs';
import { begins } from './glass-scenes.mjs';
import { real, vector } from './glass-measures.mjs';

const { pane, thick, depthOf, layers } = doorSlab, { mark } = doorPlaces;

// --- The slab ---------------------------------------------------------------------------------------------------------------------
const vertex = `varying vec3 there; void main(){ vec4 p=modelMatrix*vec4(position,1.); there=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
/** So many seconds ago the light was where the digits still glow a little, and how much of their light is left then. */
const ago = [.30, .65, 1.05, 1.55, 2.15], left_ = ago.map(seconds => Math.exp(-seconds/.80));
/** How near place Q in layer N was to the light in the seconds before: behind it the digits go out slowly. */
const wokenBy = n => ago.map((_, i) => `{ vec2 o=(q-trail[${i}].xw-vec2(trail[${i}].y*${real(depthOf(n))},0.))*vec2(1.,.8); woken+=trail[${i}].z*${real(left_[i])}*exp(-dot(o,o)/.0028); }`).join(' ');
/** How high a line of numbers is on each layer, as in the plates. */
const lineOf = n => .0056+.0007*(n%3);
const layer = n => `
  { float t=(${real(-depthOf(n))}-p.y)/d.y;
    if (t>0. && t<far_) {
      vec2 q=p.xz+d.xz*t, c=enters.xz+vec2(goes*${real(depthOf(n))},0.); float foot=pixel*(gone+t), near_=length((q-c)*vec2(1.,.8)), woken=0.; ${wokenBy(n)}
      // Each layer is calm and nearly dark. Only where the thread crosses it its digits are lit. When the light has met the mark, the glass answers: a ring of light goes out from the mark through all layers, and behind it every digit stays lit.
      float from_=length((q-${vector([mark[0], mark[2]])})*vec2(1.,.8))+${real(.07*Math.abs(n-layers.marked))}, head=exp(-(from_-wave)*(from_-wave)/.0030)*step(.001,wave), lit=1.-smoothstep(wave-.22,wave,from_);
      // The numbers stand as in the plates: groups of four, the groups in columns, blocks of lines with gaps between them, and each layer has lines of its own height.
      vec2 cell=(q-vec2(${real(pane.from[0]+.012+.0007*(n*3%7))},${real(pane.from[2]+.010+.0009*(n*5%7))}))/vec2(${real(.62*lineOf(n))},${real(lineOf(n))}); float group=floor(cell.x/5.1), inGroup=cell.x-5.1*group; vec2 at_=vec2(floor(inGroup),floor(cell.y)); uint own=mixedUp(uvec2(uint(group*5.+at_.x+64.),uint(at_.y+8.)+${n*256}u)), block=mixedUp(uvec2(uint(group+640.),uint(floor(at_.y/9.)+${n*16+9}.)));
      vec2 wide_=vec2(foot,foot/max(.10,abs(d.y)))/${real(.44*lineOf(n))}; float small=min(1.,.55/max(wide_.x,.55))*min(1.,.8/max(wide_.y,.8));
      float digit=digitAt((vec2(inGroup,cell.y)-at_-.5)*vec2(${real(.62/.44)},${real(1/.44)}),int(own%12u),min(wide_,vec2(1.4)))*small*step(at_.x,3.5)*step(mod(at_.y,9.),7.5)*step(${real(.30)},float(block&255u)/255.)*step(${real(.28)},float(mixedUp(uvec2(uint(group+640.),${n*16+5}u))&255u)/255.)*(.45+.55*float((own>>16)&255u)/255.);
      light+=left*(digit*(${n === layers.marked ? '.030' : '.014'}*over+shines*(7.*exp(-near_*near_/.0016)+2.*exp(-near_*near_/.0095)+.14*exp(-near_/.060))+1.5*woken)*vec3(.80,.93,1.)+(digit*(lit*${n === layers.marked ? '1.7' : '.95'}+4.2*head)+.012*head)*mix(vec3(.36,.66,1.),vec3(.80,.92,1.),head)
        +shines*step(${real(depthOf(n))},mix(9.,${real(depthOf(layers.marked)+.001)},met))*(5.*exp(-near_*near_/.000014)+.14*exp(-near_/.008))*vec3(.90,.97,1.));
      ${n === layers.marked ? `vec2 m=q-${vector([mark[0], mark[2]])}; float r=length(m), disc=(1.-smoothstep(.0192,.0205,r)), ring=(1.-smoothstep(.0012,.0026,abs(r-.0232))), sheen=cloudy(m*vec2(150.,230.)+3.)+.55*cloudy(m*410.); vec3 pearl=mix(vec3(.42,.78,.80),vec3(1.,.70,.74),smoothstep(.45,1.05,sheen));
      light=mix(light,left*(pearl*(.05+.14*over+1.2*met+2.2*calls)),disc*.92)+left*(ring*vec3(.20,.105,.040)*(.4+over+6.*met+4.*calls)+calls*(1.7*exp(-r/.013)+.20*exp(-r/.050))*vec3(1.,.86,.70)+met*(14.*exp(-r*r/.000030)+.9*exp(-r/.011)+.10*exp(-r/.055))*vec3(1.,.94,.84)); left*=1.-.92*disc;` : ''}
    }
  }`;
const fragment = `
precision highp int;
varying vec3 there;
uniform sampler2D before; uniform mat4 toScreen; uniform vec3 enters,moved,lampAt; uniform float goes,shines,met,calls,wave,pixel; uniform vec4 trail[5];
uint mixedUp(uvec2 c) { uint h=c.x*1597334677u+c.y*3812015801u; h^=h>>16; h*=2246822519u; h^=h>>13; h*=3266489917u; return h^(h>>16); }
float cloudy(vec2 p) { vec2 i=floor(p), u=p-i; u*=u*(3.-2.*u); vec4 h=vec4(mixedUp(uvec2(ivec2(i)+4096)),mixedUp(uvec2(ivec2(i)+ivec2(4097,4096))),mixedUp(uvec2(ivec2(i)+ivec2(4096,4097))),mixedUp(uvec2(ivec2(i)+4097)))/4294967296.; return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y); }
float digitAt(vec2 p,int hour,vec2 wide) {
  float a=float(hour)*.5236; vec2 hand=vec2(sin(a),cos(a)); float t=clamp(dot(p,hand),0.,.40), one=length(p)-.115, two=length(p-hand*t)-.040; vec2 n=normalize((one<two?p:p-hand*t)+1e-5); float soft_=.55*length(n*wide)+.012;
  return smoothstep(soft_,-soft_,min(one,two));
}
const vec3 low=${vector(pane.from)}, high=${vector(pane.to)};
vec3 room(vec3 p,vec3 d,float blur) { vec3 q=p+moved+d*.8; vec4 s=toScreen*vec4(q.xy,-q.z,1.); vec2 at=s.xy/max(s.w,.01)*.5+.5; vec2 in_=smoothstep(vec2(0.),vec2(.05),min(at,1.-at)); return s.w>0.?textureLod(before,at,blur).rgb*in_.x*in_.y:vec3(0.); }
float mirrored(float c) { return .04+.96*pow(1.-clamp(c,0.,1.),5.); }
// How much of the thread the eye sees on the way from P along D, so far as FAR_.
float thread(vec3 p,vec3 d,float far_,float gone) {
  vec3 b=normalize(vec3(goes,-1.,0.)), w=p-enters; float long_=mix(${real(thick)},${real(depthOf(layers.marked))},met)*sqrt(1.+goes*goes), k=dot(d,b), e=dot(d,w), f=dot(b,w), s=clamp((f-k*e)/max(1e-4,1.-k*k),0.,long_), t=clamp(s*k-e,0.,far_);
  float off=length(w+d*t-b*s), fine=max(.0007,pixel*(gone+t)*.75);
  return 3.6*(.0007/fine)*(.75+.5*cloudy(vec2(s*160.,2.)))*exp(-off*off/(fine*fine))+.060*exp(-off/.0040)+.012*exp(-off/.028);
}
// One stretch of the way inside. P and D go on to the next wall, LEFT is what is still under way.
void stretch(inout vec3 p,inout vec3 d,inout vec3 left,inout vec3 light,inout float gone) {
  vec3 to=(mix(low,high,step(0.,d))-p)/(d+sign(d)*1e-6+1e-9); float far_=min(to.x,min(to.y,to.z)); vec3 n=to.x<=far_?vec3(sign(d.x),0.,0.):to.y<=far_?vec3(0.,sign(d.y),0.):vec3(0.,0.,sign(d.z));
  float over=exp(-abs(p.x+moved.x-lampAt.x+.10)*2.6);
  light+=left*shines*thread(p,d,far_,gone)*vec3(.88,.96,1.);
  ${Array.from({ length:layers.many }, (_, n) => layer(n)).join('')}
  left*=exp(-far_*vec3(1.55,.42,.66)); gone+=far_; p+=d*far_;
  // The spot where the light goes in: outside there is no gas, so one sees nothing of its way there.
  if (n.y>.5) { vec2 s=p.xz-enters.xz; light+=left*shines*(9.*exp(-dot(s,s)/.000050)+.5*exp(-length(s)/.010))*vec3(.94,.98,1.); }
  vec3 out_=refract(d,-n,1.5); float back=dot(out_,out_)<.5?1.:mirrored(dot(out_,n));
  if (back<.999) light+=left*(1.-back)*room(p,out_,.4);
  // The upper face carries the dust and the breath of all the time, so it is no perfect mirror. What lies on it shows through it, dim and soft, and so nothing ends all at once at its far edge.
  else if (n.y>.5 && left.g>.6) { float far2=high.z-p.z; light+=left*room(p,normalize(d+vec3(0.,.25,0.)),2.5+2.*smoothstep(0.,.35,far2))*mix(.62,.20,smoothstep(0.,.30,far2)); left*=mix(.45,.85,smoothstep(0.,.30,far2)); }
  // Its far upper edge is ground and leads light.
  if (n.z>.5||n.y>.5) { float edge=n.z>.5?high.y-p.y:high.z-p.z; vec2 l=(p+moved-lampAt).xy; light+=left*vec3(.16,.42,.33)*.030/(.05+dot(l,l))*(.4+.9*cloudy(vec2(p.x*37.,3.)))*exp(-edge/(.0016+pixel*gone)); }
  // The ground sides let some of the lamp's light out where they are rough.
  vec2 l=(p+moved-lampAt).xy; if (n.y<.5) light+=left*vec3(.10,.24,.19)*(.03+.05*cloudy(p.xy*vec2(140.,190.))+.04*cloudy(p.xz*9.+p.yy*17.))*over*.14/(.06+dot(l,l));
  left*=back; d=reflect(d,n); p-=n*1e-5;
}
void main(){
  vec3 eye=vec3(cameraPosition.xy,-cameraPosition.z)-moved, p=vec3(there.xy,-there.z)-moved, d=normalize(p-eye), light=vec3(0.); float gone=length(p-eye);
  vec3 e=min(abs(p-low),abs(high-p)), n=e.x<e.y&&e.x<e.z?vec3(sign(p.x-.5*(low.x+high.x)),0.,0.):e.y<e.z?vec3(0.,sign(p.y-.5*(low.y+high.y)),0.):vec3(0.,0.,sign(p.z-.5*(low.z+high.z)));
  // The polish was done by hand: its long waves bend everything behind it by a hair.
  vec3 waves=vec3(cloudy(p.xy*vec2(7.,11.)+p.z*5.)-.5,cloudy(p.yx*vec2(13.,6.)+7.)-.5,cloudy(p.xz*vec2(6.,9.)+3.)-.5)*.012; vec3 face_=normalize(n+waves*(1.-abs(n)));
  float c=-dot(d,face_), back=mirrored(c); vec3 left=vec3(1.-back), way=refract(d,face_,1./1.5), start=p; light+=back*room(p,reflect(d,face_),4.);
  p-=n*1e-5; stretch(p,way,left,light,gone); stretch(p,way,left,light,gone); if (left.g>.02) stretch(p,way,left,light,gone);
  // The edges are ground and a little chipped, and lead light from where the lamp stands.
  vec3 g=e+.0014*(cloudy(start.xy*vec2(95.,140.)+start.z*70.)-.5)+.0030*pow(cloudy(start.xz*37.+start.y*31.),6.)+9.*abs(n); float edge=min(g.x,min(g.y,g.z)), near2=length(start+moved-lampAt);
  float leads=.16/(.05+near2*near2)*(.25+.95*cloudy(start.xz*19.+start.y*23.)), wide_=.0012+.0014*cloudy(start.xy*41.);
  light+=vec3(.22,.52,.42)*leads*(.34*exp(-edge/wide_)+.020*exp(-edge/.011));
  // Fine dust and old smears lie on it, and show where the light grazes them.
  vec2 on=abs(n.y)>.5?start.xz:start.xy, s=on*330., cell=floor(s); uint h=mixedUp(uvec2(ivec2(cell)+4096)); vec2 off=fract(s)-.25-.5*vec2(float(h&255u),float((h>>8)&255u))/255.; float size=pixel*length(there-cameraPosition)*330., mote=step(.82,float((h>>16)&255u)/255.)*smoothstep(.16+.8*size,.02,length(off))*float((h>>24)&255u)/255./(1.+size);
  float smear=smoothstep(.55,.88,cloudy(vec2(on.x*5.+on.y*9.,on.y*31.-on.x*7.)))*cloudy(vec2(on.x*60.+on.y*140.,on.y*22.));
  light+=vec3(.80,.90,1.)*leads*(.11*mote+.014*smear+.0022);
  gl_FragColor=vec4(light,1.);
}`;

// --- The door ---------------------------------------------------------------------------------------------------------------------
/** So much of the light of the lock the pane keeps back, with its thick green glass and its seven layers of digits. */
const keepsBack = .72;
/**
 * What the lamps see of the pane. Glass throws no black shadow, but a weak one, and a picture of a shadow knows only yes and no. So in this one only a share of the points is filled, evenly spread, and the soft edge that every shadow here has makes an even half-dark of
 * them. It begins with the light of the lock: against her lamp nobody would miss it.
 */
function shadeOf(shape) {
  const share = { value:0 }, depth = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking }), shade = Object.assign(new T.Mesh(shape, new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false })), { castShadow:true, customDepthMaterial:depth });
  depth.onBeforeCompile = shader => {
    shader.uniforms.share = share;
    shader.fragmentShader = 'uniform float share;\n'+shader.fragmentShader.replace('void main() {', 'void main() {\n  { vec2 p=mod(floor(gl_FragCoord.xy),4.), h=floor(p/2.), l=p-2.*h; float order=4.*mod(2.*l.x+3.*l.y,4.)+mod(2.*h.x+3.*h.y,4.); if ((order+.5)/16. > share) discard; }');
  };
  return { shade, share };
}

/** The door as a part of the archive. KIT is that of archive-set.mjs. */
export async function createDoor(kit) {
  const { renderer, scene, lamps } = kit;
  const root = new T.Group(), behind = createBehind({ renderer, scene }, .45), size = [0, 1, 2].map(i => pane.to[i]-pane.from[i]), { sinks, slides, glares, to } = doorTimes();
  const uniforms = Object.fromEntries(Object.entries({ before:behind.texture, toScreen:behind.toScreen, enters:new T.Vector3(), moved:new T.Vector3(), lampAt:new T.Vector3(), goes:0, shines:0, met:0, calls:0, wave:0, pixel:.001, trail:ago.map(() => new T.Vector4()) }).map(([name, value]) => [name, { value }]));
  const slab = new T.Mesh(new T.BoxGeometry(...size), new T.ShaderMaterial({ vertexShader:vertex, fragmentShader:fragment, uniforms })), rest = [0, 1, 2].map(i => (pane.from[i]+pane.to[i])/2), bronze = createDoorBronze({ renderer }), { shade, share } = shadeOf(slab.geometry);
  const gas = createLockGas({ begins:glares+.28-begins, ends:to-begins, edgeAt:after => pane.to[0]+doorAt(begins+after).moved[0], right:pane.to[0], back:-pane.to[2], front:-pane.from[2] });
  const dust = createFallingDust({ from:pane.from[0], to:pane.to[0], front:-pane.from[2], ledge:pane.from[1]+.012, sinks:sinks-begins, slides:slides-begins });
  // What lies behind the pane is drawn first, without the door, and the pane bends it.
  root.add(slab, shade, bronze.root, dust, gas);
  await bronze.ready;
  return {
    root,
    live(seconds, frame, camera) {
      const now = doorAt(begins+seconds), [x, y, z] = now.moved, { light } = lamps[0], [, { light:below }] = lamps;
      slab.position.set(rest[0]+x, rest[1]+y, -rest[2]-z);
      shade.position.copy(slab.position);
      shade.visible = now.lock > 0;
      share.value = keepsBack*Math.min(1, now.lock*14);
      for (const name of ['enters', 'moved', 'lampAt']) uniforms[name].value.set(...now[name]);
      ago.forEach((past, i) => { const then = doorAt(begins+seconds-past); uniforms.trail.value[i].set(then.enters[0], then.goes, then.shines, then.enters[2]); });
      for (const name of ['goes', 'shines', 'met', 'calls', 'wave']) uniforms[name].value = now[name];
      bronze.live(now);
      gas.live(seconds, [light, below]);
      dust.live(seconds, renderer, [light, below]);
      // Before the two have taken their places for the first time there is nobody to be seen through the pane.
      if (kit.people?.poses.length > 0) inFewerFolds(kit.people.root, () => behind.take(camera, root));
      uniforms.pixel.value = 2/(camera.projectionMatrix.elements[5]*renderer.domElement.height);
    },
    dispose() { behind.dispose(); bronze.dispose(); root.traverse(one => { for (const thing of [one.geometry, one.material, one.customDepthMaterial]) thing?.dispose(); }); },
  };
}

// What the two carry up through the hall: six glass plates each, strapped flat on the back. They are of the same clear glass as those on the shelves: one sees them by what their faces mirror, and by the gleams that run along their ground edges with each stroke.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { glassFocus } from './archive-soft.mjs';
import { gleamLook } from './archive-hall-plates.mjs';
import { hallLight } from './archive-hall-light.mjs';
import { mirroredSky } from './archive-vault-sky.mjs';
import { writingLook } from './archive-pages.mjs';
import { stagedAt } from './archive-staging.mjs';
import { loadsAt } from './glass-half-hour.mjs';
import { carrier, record } from './glass-measures.mjs';
import { when } from './glass-scenes.mjs';
import { cargo, marked } from './glass-gather.mjs';
import { rimReflection, writePage, writingFor } from './archive-writing.mjs';
import { slotOffset } from './glass-way-up.mjs';

const wide = record.tall, thick = carrier.glass;
/** One stack: so many plates, side by side along x. ALONG is the way of the edge that a corner belongs to, or nothing on a face, and OWN tells the plate and the edge. */
function stack() {
  const places = [], looks = [], along = [], own = [], order = [];
  for (let i = 0; i < carrier.capacity; i++) {
    const plate = new T.BoxGeometry(thick, wide, wide).translate(slotOffset(i), 0, 0), from = places.length/3, look = plate.attributes.normal.array;
    places.push(...plate.attributes.position.array);
    looks.push(...look);
    for (let k = 0; k < look.length; k += 3) {
      const side = Math.round(look[k]), top = Math.round(look[k+1]);
      along.push(0, side || top ? 0 : 1, !side && top ? 1 : 0);
      own.push(8*i+(side ? 0 : top ? 1+(top > 0) : 3+(look[k+2] > 0)));
    }
    order.push(...Array.from(plate.index.array, corner => corner+from));
    plate.dispose();
  }
  const shape = new T.BufferGeometry();
  for (const [name, numbers, size] of [['position', places, 3], ['normal', looks, 3], ['along', along, 3], ['own', own, 1]]) shape.setAttribute(name, new T.Float32BufferAttribute(numbers, size));
  shape.setIndex(order);
  return shape;
}
const vertex = `
attribute vec3 along; attribute float own; varying vec3 vPlace, vLook, vAlong, vAt, vUp; flat varying int vOwn;
void main() { mat3 turned=mat3(modelMatrix); vUp=turned[1]; vAt=position; vPlace=(modelMatrix*vec4(position,1.)).xyz; vLook=turned*normal; vAlong=turned*along; vOwn=int(own+.5); gl_Position=projectionMatrix*viewMatrix*vec4(vPlace,1.); }`;
const fragment = `
varying vec3 vPlace, vLook, vAlong, vAt, vUp; flat varying int vOwn; uniform vec3 middles;
uniform float pixelWide, outshone;
uniform int markedSlot;
uniform sampler2D ink;
${rimReflection}
${hallLight}
${writingLook}
${mirroredSky}
${gleamLook}
// The gleam that an edge has of a light that comes from TO_.
float gleamOf(vec3 to_,vec3 toEye,float soft_) { vec3 h=to_+toEye, t=normalize(vAlong); float nods=dot(h,t); return gleamOn(uint(vOwn)+500u,dot(vAt,vec3(0.,1.,1.))/${wide.toFixed(2)}+.5,nods/max(length(h-t*nods),.05),soft_); }
void main() {
  // Expose for the gold as it returns. A little blue stays in the glass.
  float blue=1.-.95*outshone; vec3 toEye=normalize(cameraPosition-vPlace), n=normalize(vLook), window_=normalize(vec3(0.,-.4,0.)-vPlace), hall=(goldLight*middles.x*brightSide(vPlace)+(nightLight*middles.y+moonLight*middles.z)*blue)*.55, sky=(moonLight*.055+nightLight*.012)*blue; float gold=starAt(vPlace); vec4 seen;
  bool marked_=(vOwn>>3)==markedSlot;
  if ((vOwn&7) == 0) {
    // A face mirrors a few percent of the hall, and more the flatter one looks at it. The bright window stands in it only when the way back leads there, so with each stroke its image runs over the pane once. Everywhere else one sees through it.
    float mirrors=.04+.96*pow(max(1.-abs(dot(n,toEye)),0.),5.), much=min(2.*mirrors,.85); vec3 back=reflect(-toEye,n*sign(dot(n,toEye)));
    seen.rgb=(hall*.15*(.35+.65*smoothstep(-.7,.8,back.y))+sky*pow(max(dot(back,window_),0.),22.)*9.+starLight*gold*.0009*pow(max(dot(back,toStar),0.),60.))*much+vec3(.0004,.0012,.0010); seen.a=much+.06;
    float foot=max(length(dFdx(back)),length(dFdy(back)));
    seen.rgb+=skyInGlass(vPlace,back,foot)*much*.5;
    // Each column is a slot. vAt.z runs in the opposite direction to
    // the long edge in the close view of the carrier.
    vec2 on=vec2(-vAt.z,vAt.y)/${wide.toFixed(2)}+.5;
    float slot=float(vOwn>>3);
    vec2 cell=vec2(1./${carrier.capacity.toFixed(1)},1.);
    vec2 uv=(clamp(on,.004,.996)+vec2(slot,0.))*cell;
    float marks=textureGrad(ink,uv,dFdx(on)*cell,dFdy(on)*cell).a;
    vec3 tint=inked(hall*.95+sky*.20+starLight*gold*.0024);
    bool heading=marked_ && abs(on.x-.5)<.135 && abs(on.y-.815)<.100;
    seen.rgb+=(heading ? vec3(1.,.67,.32) : tint)*blue*marks;
  } else {
    vec3 light=hall*(.25+1.9*gleamOf(window_,toEye,.24))+sky*(.06+1.3*gleamOf(window_,toEye,.13))+starLight*gold*(.0016*max(dot(n,toStar),0.)+.010*gleamOf(toStar,toEye,.10)); seen=vec4(softened(light)*vec3(.92,1.,.97),.9);
  }
  if ((vOwn&7)==2) seen.rgb+=passesOver(-vAt.z);
  if (marked_ && (vOwn&7)!=0) seen.rgb+=blue*vec3(.46,.20,.034);
  gl_FragColor=vec4(inTheAir(seen.rgb,distance(vPlace,cameraPosition)),seen.a);
}`;

// A small copy of the six actual pages in this pack, in slot order.
// The case and the passage at the shelf draw the same records at full size.
function carriedPages(wearer) {
  const side = 448;
  const strip = Object.assign(document.createElement('canvas'), { width:side*carrier.capacity, height:side });
  const pen = strip.getContext('2d');
  for (const entry of cargo) {
    if (entry.wearer !== wearer) continue;
    pen.setTransform(1, 0, 0, 1, side*entry.slot, 0);
    writePage(pen, side, writingFor(entry.id, marked.id));
  }
  return new T.CanvasTexture(strip);
}

export function createLoads(uniforms) {
  const root = new T.Group(), outshone = { value:0 }, shape = stack();
  const acrossRims = { value:0 }, focus = glassFocus();
  const carried = Array.from({ length:2 }, (_, wearer) => {
    const ink = { value:carriedPages(wearer) };
    const markedSlot = { value:wearer === marked.wearer ? marked.slot : -1 };
    const glass = new T.ShaderMaterial({
      uniforms:{ ...uniforms, outshone, ink, markedSlot, acrossRims }, vertexShader:vertex, fragmentShader:fragment,
      transparent:true, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    });
    const body = new T.Mesh(shape, glass);
    focus.on(body);
    body.matrixAutoUpdate = false;
    root.add(body);
    return body;
  });
  const three = ([x, y, z]) => new T.Vector3(x, y, -z);
  root.name = 'loads';
  return {
    root,
    live(after) {
      // On the backs that one sees, not on those of the staging: the bodies move as their weight lets them.
      const { people, gold } = stagedAt(after);
      acrossRims.value = after-when.crosses;
      outshone.value = after < when.writes ? 0 : gold;
      loadsAt(after, people.map(({ pose }) => pose)).forEach(({ at, axes, there }, n) => {
        const [right, up, ahead] = axes.map(three);
        carried[n].visible = there > 0;
        // Its z looks back, as that of three.js does, so that the axes stay a right hand.
        carried[n].matrix.makeBasis(right, up, ahead.negate()).setPosition(three(at));
        carried[n].matrixWorldNeedsUpdate = true;
      });
    },
    dispose() {
      shape.dispose();
      focus.dispose();
      for (const { material } of carried) {
        material.uniforms.ink.value.dispose();
        material.dispose();
      }
    },
  };
}

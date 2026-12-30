// What the two carry up through the hall: six glass plates each, strapped flat on the back. They are of the same clear glass as those on the shelves: one sees them by what their faces mirror, and by the gleams that run along their ground edges with each stroke.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { gleamLook } from './archive-hall-plates.mjs';
import { hallLight } from './archive-hall-light.mjs';
import { writingLook } from './archive-pages.mjs';
import { stagedAt } from './archive-staging.mjs';
import { loadsAt } from './glass-half-hour.mjs';
import { when } from './glass-scenes.mjs';

const wide = .30, thick = .008;
/** One stack: so many plates, side by side along x. ALONG is the way of the edge that a corner belongs to, or nothing on a face, and OWN tells the plate and the edge. */
function stack(many, apart) {
  const places = [], looks = [], along = [], own = [], order = [];
  for (let i = 0; i < many; i++) {
    const plate = new T.BoxGeometry(thick, wide*(1-.06*((i*.618)%1)), wide).translate((i-(many-1)/2)*apart, 0, 0), from = places.length/3, look = plate.attributes.normal.array;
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
${hallLight}
${writingLook}
${gleamLook}
// The gleam that an edge has of a light that comes from TO_.
float gleamOf(vec3 to_,vec3 toEye,float soft_) { vec3 h=to_+toEye, t=normalize(vAlong); float nods=dot(h,t); return gleamOn(uint(vOwn)+500u,dot(vAt,vec3(0.,1.,1.))/${wide.toFixed(2)}+.5,nods/max(length(h-t*nods),.05),soft_); }
void main() {
  // While the word burns on the vault, the lens is set for its gold, and beside that the blue of the moon is nearly nothing: the two are dark before the light, and only an edge glints here and there.
  float blue=1.-.95*outshone; vec3 toEye=normalize(cameraPosition-vPlace), n=normalize(vLook), window_=normalize(vec3(0.,-.4,0.)-vPlace), hall=(goldLight*middles.x*brightSide(vPlace)+(nightLight*middles.y+moonLight*middles.z)*blue)*.55, sky=(moonLight*.055+nightLight*.012)*blue; float gold=starAt(vPlace); vec4 seen;
  if ((vOwn&7) == 0) {
    // A face mirrors a few percent of the hall, and more the flatter one looks at it. The bright window stands in it only when the way back leads there, so with each stroke its image runs over the pane once. Everywhere else one sees through it.
    float mirrors=.04+.96*pow(1.-abs(dot(n,toEye)),5.), much=min(2.*mirrors,.85); vec3 back=reflect(-toEye,n*sign(dot(n,toEye)));
    seen.rgb=(hall*.15*(.35+.65*smoothstep(-.7,.8,back.y))+sky*pow(max(dot(back,window_),0.),22.)*9.+starLight*gold*.0009*pow(max(dot(back,toStar),0.),60.))*much+vec3(.0004,.0012,.0010); seen.a=much+.06;
    // The writing, as in all plates. AWAY says how the look goes aside in the glass.
    float slants=max(abs(dot(n,toEye)),.08); vec3 away_=(n*dot(n,toEye)-toEye)/slants*${thick.toFixed(3)}; mat2x3 on_=mat2x3(normalize(cross(vUp,n)),normalize(vUp)); vec2 on=vec2(vAt.z,vAt.y)/${wide.toFixed(2)}+.5, foot=vec2(pixelWide*distance(vPlace,cameraPosition)/${wide.toFixed(2)})/vec2(slants,1.);
    seen.rgb+=inked(hall*.95+sky*.20+starLight*gold*.0024)*blue*writingIn(uint(vOwn >> 3)*37u+64u,on,(away_*on_)/${wide.toFixed(2)},foot);
  } else {
    vec3 light=hall*(.25+1.9*gleamOf(window_,toEye,.24))+sky*(.06+1.3*gleamOf(window_,toEye,.13))+starLight*gold*(.0016*max(dot(n,toStar),0.)+.010*gleamOf(toStar,toEye,.10)); seen=vec4(softened(light)*vec3(.92,1.,.97),.9);
  }
  gl_FragColor=vec4(inTheAir(seen.rgb,distance(vPlace,cameraPosition)),seen.a);
}`;

/** The loads as { root, live(after), dispose }, in the light of UNIFORMS, see archive-hall-light.mjs. */
export function createLoads(uniforms) {
  const root = new T.Group(), outshone = { value:0 }, glass = new T.ShaderMaterial({ uniforms:{ ...uniforms, outshone }, vertexShader:vertex, fragmentShader:fragment, transparent:true, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor });
  const carried = [6, 6].map(many => {
    const body = new T.Group(), plates = new T.Mesh(stack(many, .020), glass);
    // In the frame that `stackOf` gives, this place is the middle of the stack on the back.
    plates.position.set(.30, .16, .02);
    body.matrixAutoUpdate = false;
    body.add(plates);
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
      outshone.value = after < when.writes ? 0 : gold;
      loadsAt(after, people.map(({ pose }) => pose)).forEach(({ at, axes, there }, n) => {
        const [right, up, ahead] = axes.map(three);
        carried[n].visible = there > 0;
        // Its z looks back, as that of three.js does, so that the axes stay a right hand.
        carried[n].matrix.makeBasis(right, up, ahead.negate()).setPosition(three(at));
      });
    },
    dispose() {
      for (const { children:[{ geometry }] } of carried) geometry.dispose();
      glass.dispose();
    },
  };
}

// The shelves of the library near the two, as real things: from 424 s on, when they dive past them, until the great picture. The bronze has grown, as everything that the builders of clip 4 made: stems rise through the storeys, fork into round arches over
// the plates and carry boards that are a little bent. In it stand the plates, close together like books, in groups with gaps: each a piece of glass with ground edges, a chamfer, and the writing of clip 4 in it. It covers the first metres of both walls of her
// cleft, two storeys high. Everywhere else, and at all other times, archive-hall-walls.mjs works the shelves out for each pixel.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bodiesLook, setBodies } from './archive-bodies.mjs';
import { hallLight, inHall, lampLook } from './archive-hall-light.mjs';
import { gleamLook } from './archive-hall-plates.mjs';
import { nearby } from './archive-hall-walls.mjs';
import { readWriters, reflectedAt } from './archive-hall-writers.mjs';
import { writingLook } from './archive-pages.mjs';
import { readStuff, wearsStuff } from './archive-stuff.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { there } from './archive-staging.mjs';
import { herBay, inBay, when } from './glass-scenes.mjs';
import { taken } from './glass-shelf.mjs';
import { reserved, shelfPitch } from './glass-gather.mjs';
import { cleft, plates, real, well } from './hall-measures.mjs';
import { nacre } from '../other-astronomers/materials.mjs';
import { sequence } from '../other-astronomers/sea.mjs';

const { every, row, toPost, tall } = plates, section = every*toPost, slot = shelfPitch, inSection = Math.round(section/slot), thick = .0085, chamfer = .0011, deepest = .335;

/**
 * The rail to hold on to, on both walls of her cleft, as inBay of glass-scenes.mjs has it: how far from the middle of the aisle it is, how HIGH, from where to where ahead, and its radius. Every third stem behind it is thick enough for a hand, too: they stand `apart`
 * from each other, the first one at the mouth.
 */
export const holds = { aside:cleft.half-.082, high:-17.59, from:-(well.radius+.1), to:-(well.radius+.1)-nearby.sections*section, radius:.0165, apart:section, stem:{ aside:cleft.half+.012, radius:.016 } };

// --- Shapes ---------------------------------------------------------------------------------------------------------------------------
// One section of a shelf is told by how far along it something is, how high over its lower edge, and how deep behind its front.
/** Boxes with bevelled edges, joined to one shape. Each is [[from along, high, deep], [to along, high, deep], bevel, shade], where SHADE is how much light gets to it between all the others. */
function boxes(all) {
  const places = [], looks = [], order = [], shades = [];
  for (const [low, high, bevel, shade = 1] of all) {
    const middle = low.map((v, i) => (v+high[i])/2), half = low.map((v, i) => (high[i]-v)/2);
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      const [u, v] = [(axis+1)%3, (axis+2)%3], face = (a, b, out) => { const p = [...middle]; p[axis] += side*out; p[u] += a; p[v] += b; return p; }, inner = bevel, flat = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => face(a*(half[u]-inner), b*(half[v]-inner), half[axis]));
      const put = (corners, look) => { const from = places.length/3; corners.forEach(p => { places.push(...p); looks.push(...look); shades.push(shade, shade, shade); }); order.push(from, from+1, from+2, from, from+2, from+3); };
      const out = [0, 0, 0]; out[axis] = side;
      put(side > 0 ? flat : flat.toReversed(), out);
      // The bevels towards the two faces beside it, each made once.
      if (axis < 2 || !bevel) for (const [w, x] of [[u, v], [v, u]]) if (w > axis && bevel) for (const other of [-1, 1]) {
        const at = (a, near) => { const p = [...middle]; p[x] += a*(half[x]-bevel); p[axis] += side*(half[axis]-(near ? bevel : 0)); p[w] += other*(half[w]-(near ? 0 : bevel)); return p; }, look = [0, 0, 0]; look[axis] = side*Math.SQRT1_2; look[w] = other*Math.SQRT1_2;
        const corners = [at(-1, false), at(1, false), at(1, true), at(-1, true)], [a, b, c] = corners, ab = b.map((q, i) => q-a[i]), ac = c.map((q, i) => q-a[i]), turned = (ab[1]*ac[2]-ab[2]*ac[1])*look[0]+(ab[2]*ac[0]-ab[0]*ac[2])*look[1]+(ab[0]*ac[1]-ab[1]*ac[0])*look[2];
        put(turned > 0 ? corners : corners.toReversed(), look);
      }
    }
  }
  return shapeOf(places, looks, order, shades);
}
function shapeOf(places, looks, order, shades) {
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(looks, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  shape.setIndex(order);
  return shape;
}
/** A number between -1 and 1 that changes slowly with X, another one for each SEED. */
const drifts = (x, seed) => .6*Math.sin(x*1.9+seed*4.1)+.4*Math.sin(x*4.7+seed*2.3+1);
/** What grows, piece by piece, joined to one shape: `stem` adds a round stem to `places`, `looks`, `shades` and `order`, and whatever else is put there belongs to it, too. */
function growing() {
  const places = [], looks = [], shades = [], order = [];
  /** A round stem along PATH, as thick as WIDE says at each share of it, with so many SIDES. DEEP presses it flat into the shelf. */
  function stem(path, wide, { sides = 7, shade = 1, deep = 1 } = {}) {
    const from = places.length/3;
    path.forEach((p, i) => {
      const before = path[Math.max(0, i-1)], after = path[Math.min(path.length-1, i+1)], way = new T.Vector3(...after).sub(new T.Vector3(...before)).normalize(), aside = new T.Vector3(0, 0, 1).cross(way), radius = wide(i/(path.length-1));
      if (aside.lengthSq() < 1e-4) aside.set(1, 0, 0); aside.normalize();
      const out = way.clone().cross(aside);
      for (let k = 0; k < sides; k++) { const a = k/sides*2*Math.PI, look = aside.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a)); places.push(p[0]+look.x*radius, p[1]+look.y*radius, p[2]+look.z*radius*deep); looks.push(look.x, look.y, look.z); shades.push(shade, shade, shade); }
      if (i) for (let k = 0; k < sides; k++) { const [a, b, c, d] = [k, (k+1)%sides, k+sides, (k+1)%sides+sides].map(n => from+(i-1)*sides+n); order.push(a, b, c, c, b, d); }
    });
  }
  return { stem, places, looks, shades, order, shape:() => shapeOf(places, looks, order, shades) };
}
/** What has grown: stems, arches and boards of both storeys, for SECTIONS sections, joined to one shape. Along the shelf, up from the lower edge of the lowest row, and into the shelf. Two stems never stand quite alike, and no line is quite straight. */
function grown(sections, rows) {
  const { stem, places, looks, shades, order, shape } = growing(), long = sections*section, apart = section/3;
  /** Where the stem N stands at a height, and where the board of a ROW is at a place along it. */
  const stemAt = (n, y) => [n*apart+.020*drifts(y*.8, n), y, -.012+.006*drifts(y*1.3, n+9)], boardAt = (x, r) => r*row+.0045*drifts(x*1.3, r+3)-.003*Math.cos(x/apart*2*Math.PI);
  for (let n = 0; n <= sections*3; n++) {
    const steps = rows*5, path = Array.from({ length:steps+1 }, (_, i) => stemAt(n, i/steps*rows*row)), strong = n%3 ? .0058 : holds.stem.radius;
    // A stem is thicker where something leaves it.
    stem(path, share => { const inRow = (share*rows)%1; return strong*(1+(n%3 ? .16 : .06)*drifts(share*40, n)+(n%3 ? .55 : .20)*Math.exp(-((((inRow+.5)%1-.5)/.07)**2))+(n%3 ? .30 : .12)*Math.exp(-(((inRow-.60)/.08)**2))); }, { sides:n%3 ? 6 : 8 });
  }
  // The rail runs before the stems and hangs on every third of them by a short arm that has grown out of it.
  const railHigh = holds.high-(well.top-plates.rows*(nearby.storeys.at(-1)+1)*row), railOut = holds.aside-cleft.half, railSteps = sections*20;
  stem(Array.from({ length:railSteps+1 }, (_, i) => { const x = i/railSteps*long; return [x, railHigh+.004*drifts(x*1.1, 71), railOut+.003*drifts(x*1.6, 72)]; }), share => holds.radius*(1+.045*drifts(share*long*2.7, 73)+.22*Math.exp(-((((share*sections+.5)%1-.5)/.035)**2))), { sides:14 });
  for (let n = 0; n <= sections; n++) { const foot = stemAt(3*n, railHigh-.085); stem([foot, [foot[0], foot[1]+.022, foot[2]-.030], [n*section, railHigh-.026, railOut+.006], [n*section, railHigh+.002, railOut]], share => .0125-.003*share, { sides:9 }); }
  for (let r = 0; r < rows; r++) {
    const steps = sections*18, front = Array.from({ length:steps+1 }, (_, i) => { const x = i/steps*long; return [x, boardAt(x, r)-.002, -.004+.004*drifts(x*2.1, r+20)]; });
    stem(front, share => .0072*(1+.18*drifts(share*long*3.1, r+40)), { sides:6, shade:.8 });
    // The board itself lies in the shade of what stands on it.
    const from = places.length/3;
    for (let i = 0; i <= steps; i++) for (const [deep, up, shade] of [[0, .006, .30], [deepest, .006, .10], [0, -.006, .22], [deepest, -.006, .08]]) { const x = i/steps*long; places.push(x, boardAt(x, r)+up, deep); looks.push(0, Math.sign(up), 0); shades.push(shade, shade, shade); }
    for (let i = 0; i < steps; i++) for (const [k, turned] of [[0, 1], [2, 0]]) { const [a, b, c, d] = [k, k+1, k+4, k+5].map(n => from+4*i+n); order.push(...turned ? [a, b, c, c, b, d] : [a, c, b, c, d, b]); }
    for (let n = 0; n < sections*3; n++) {
      // An arch from stem to stem over the plates of this row; here and there a stem has let it fall, and a bud is left.
      const y = r*row+.205+.012*drifts(n*2.7, r), [a, b] = [stemAt(n, y), stemAt(n+1, y)], crown = .128+.010*drifts(n*3.1+r, 5), leans = .10*drifts(n*1.7, r+60);
      if ((n*7+r*5)%23 === 0) { stem([a, [a[0]+.03, a[1]+.05, a[2]-.004], [a[0]+.045, a[1]+.085, a[2]-.006]], share => .0052*(1-.35*share)+(share > .9 ? .004 : 0), { sides:6 }); continue; }
      stem(Array.from({ length:13 }, (_, i) => { const t = i/12, angle = Math.PI*(1-t)+leans*Math.sin(Math.PI*t); return [(a[0]+b[0])/2+(b[0]-a[0])/2*Math.cos(angle), a[1]+(b[1]-a[1])*t+crown*Math.sin(angle), (a[2]+b[2])/2-.004*Math.sin(Math.PI*t)]; }), share => .0050*(1+.55*(2*share-1)**4)*(1+.10*drifts(share*9, n+r)), { sides:6 });
      // Two leaves carry the board on each stem.
      for (const side of [-1, 1]) stem(Array.from({ length:6 }, (_, i) => { const t = i/5, s = stemAt(n, r*row-.075); return [s[0]+side*.062*t**1.6, r*row-.075+.070*Math.sin(t*Math.PI/2), s[2]+.004]; }), share => .0046*(1-.62*share)*(1+.5*Math.sin(Math.PI*share)), { sides:5, deep:1.5, shade:.8 });
    }
  }
  return shape();
}
/**
 * A place to read, told like the shelf from the foot of an upright (along, up, and below 0 out into the aisle): two arms carry a frame around a plate, turned to somebody who comes along the aisle. A lens hangs before it on an arm with a joint, a perch goes out below, and a bud of shell hangs above it,
 * which gave light and has been out for a very long time.
 */
const reading = {
  frame:new T.Matrix4().makeTranslation(.30, .36, -.30).multiply(new T.Matrix4().makeRotationY(-.95)).multiply(new T.Matrix4().makeRotationX(.30)),
  lens:[.055, -.035, -.150], bud:[.33, .80, -.31],
};
/** The points of a soft curve through POINTS. */
const softly = (points, many = 12) => new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))).getPoints(many).map(p => p.toArray());
/** The bronze of the place to read as one shape; `on` tells places in the frame: right, up, and towards the reader below 0. */
function readingPlace() {
  const { stem, shape } = growing(), on = (x, y, z = 0) => new T.Vector3(x, y, z).applyMatrix4(reading.frame).toArray(), circle = place => Array.from({ length:41 }, (_, i) => place(Math.cos(i/20*Math.PI), Math.sin(i/20*Math.PI)));
  const rounded = v => .178*Math.sign(v)*Math.abs(v)**.42, thickAt = (middle, wide) => share => Math.exp(-(((share-middle)/wide)**2));
  stem(circle((c, s) => on(rounded(c), rounded(s), .012)), share => .0095*(1+.12*drifts(share*7, 3)), { sides:9 });
  for (const [x, y] of [[-.09, -.178], [.09, -.178], [-.178, .05], [.178, .05]]) stem([on(x, y, .012), on(x*1.02, y*1.02, -.012), on(x*.88, y*.88, -.013)], share => .0060*(1-.35*share), { sides:6 });
  stem(softly([[0, -.02, -.01], [.05, .05, -.08], [.16, .16, -.17], on(-.03, -.10, .045), on(0, -.176, .014)]), share => .0185-.0085*share, { sides:9 });
  stem(softly([[0, .62, -.01], [.05, .60, -.09], [.15, .55, -.18], on(.02, .10, .040), on(0, .176, .014)]), share => .0140-.0050*share, { sides:8 });
  const [lx, ly, lz] = reading.lens, joint = thickAt(.45, .07);
  stem(circle((c, s) => on(lx+.078*c, ly+.078*s, lz)), () => .0070, { sides:8 });
  stem(softly([on(.180, -.10, .010), on(.225, -.08, -.05), on(.195, -.045, -.130), on(lx+.080, ly, lz)]), share => .0068+.0050*joint(share), { sides:8 });
  // The perch is rubbed thin where one held on to it with the feet.
  const rubbed = thickAt(.72, .14);
  stem(softly([[0, -.34, -.01], [.05, -.40, -.18], [.16, -.44, -.36], [.36, -.44, -.44], [.56, -.43, -.42]], 18), share => .0190*(1-.18*rubbed(share)), { sides:10 });
  const [bx, by, bz] = reading.bud;
  stem(softly([[0, .84, -.01], [.09, .98, -.10], [.24, 1.01, -.24], [bx, by+.12, bz], [bx, by+.035, bz]], 16), share => .0130-.0045*share, { sides:8 });
  return shape();
}
/** A tooth of the comb in which the plates stand: along, up from the board, and into the shelf. It is thicker at its foot, and rubbed round at its top. */
const tooth = () => { const [foot, top] = [.0032, .0016]; return shapeOf([[-foot, 0, 0], [foot, 0, 0], [top, .017, .004], [-top, .017, .004], [-foot, 0, .11], [foot, 0, .11], [top, .017, .106], [-top, .017, .106]].flat(), [[-.5, 0, -.86], [.5, 0, -.86], [.3, .85, -.4], [-.3, .85, -.4], [-1, 0, 0], [1, 0, 0], [.4, .9, 0], [-.4, .9, 0]].flat(), [0, 2, 1, 0, 3, 2, 3, 6, 2, 3, 7, 6, 0, 7, 3, 0, 4, 7, 1, 2, 6, 1, 6, 5], Array(24).fill(.55)); };
/** A plate, its middle at 0: along, up, and deep. */
const pane = () => boxes([[[-thick/2, -tall/2, -tall/2], [thick/2, tall/2, tall/2], chamfer]]);

// --- The glass ------------------------------------------------------------------------------------------------------------------------
const glassVertex = `
attribute float own; varying vec3 vAt, vLook, vPlace, vN, vCold, vWarm; varying float vFree; flat varying uint vOwn; flat varying vec3 vInto;
${hallLight}
${bodiesLook}
void main() {
  mat4 stands=modelMatrix*instanceMatrix; vAt=position; vLook=normal; vOwn=uint(own+.5); vPlace=(stands*vec4(position,1.)).xyz; vN=normalize(mat3(stands)*normal); vInto=normalize(stands[2].xyz);
  // What falls into the shelf from the aisle, looked up once for each corner.
  vec3 middle=(stands*vec4(0.,0.,0.,1.)).xyz, at=netAt(middle-vInto*.4); vec4 g=texture(goldNet,at), n=texture(nightNet,at), m=texture(moonNet,at);
  float in_=max(length(middle.xz)-wellRadius,0.), open_=.5*(1.-in_/sqrt(in_*in_+4.*cleftHalf*cleftHalf)), inMoon=max(open_,.62*sqrt(open_)+.17);
  vCold=moonLight*fallsFrom(m,-vInto)*inMoon+nightLight*fallsFrom(n,-vInto)*open_; vWarm=goldFalls_(g,-vInto,middle)*open_*.17*vec3(1.,1.18,1.30);
  // The two throw their shade on it.
  vec2 hid=hidesAt(vPlace,-vInto,normalize(patchAt-vPlace)); vCold*=hid.x; vWarm*=hid.y*mix(1.,hid.x,.6); vFree=hidesAt(vPlace,normalize(mat3(stands)*normal),toStar).y;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPlace,1.);
}`;
const glassFragment = `
varying vec3 vAt, vLook, vPlace, vN, vCold, vWarm; varying float vFree; flat varying uint vOwn; flat varying vec3 vInto; uniform float pixelWide, behindHer, glares;
${hallLight}
${lampLook}
${bodiesLook}
${gleamLook}
${writingLook}
float gleamOf(vec3 to_,vec3 toEye,float along,float soft_) { vec3 h=to_+toEye, t=abs(vLook.z)>.3?vec3(0.,1.,0.):vInto; float nods=dot(h,t); return gleamOn(vOwn,along,nods/max(length(h-t*nods),.05),soft_); }
// What a face throws back at a slant: the shelves on the other side of the aisle, with the ground edges of their plates, as the way BACK meets them.
float across(vec3 back) {
  float t=${(2*cleft.half).toFixed(2)}/max(-dot(back,vInto),.12); vec3 p=vPlace+back*t; vec2 q=vec2(dot(p,cross(vec3(0.,1.,0.),vInto))/${real(slot)},(p.y-(${real(well.top)}))/${real(row)}); float up=fract(q.y), wide=pixelWide*t/${real(slot)}*2.; vec4 r=fourOf(mixed(uvec3(uint(int(floor(q.x))+4096),uint(int(floor(q.y))+4096),7u)));
  float edge=(1.-smoothstep(.10,.10+max(wide,.001),abs(fract(q.x)-.5)))*r.x*r.x*2.2;
  // Once a pixel covers several slots, average the missing reflections
  // too. A binary mask on subpixel slots flickers as the camera turns.
  float slots=mix(edge*step(.15,r.y),.30*.85,smoothstep(.2,1.2,wide));
  return slots*smoothstep(.03,.07,up)*(1.-smoothstep(.80,.93,up));
}
// The prints of three fingers beside each other: 1 where one is, with its fine lines. AT is the way from the middle one, as shares of a plate.
float printOf(vec2 at) { float far=length(at/vec2(.030,.040)); return (1.-smoothstep(.75,1.,far))*(.72+.28*sin(far*30.+4.*sin(at.y*70.))); }
float fingers(vec2 at,float turned) { at.x+=at.y*(turned-.5)*.5; return max(printOf(at),max(printOf(at-vec2(.012,.088)),.8*printOf(at-vec2(-.008,-.092)))); }
void main() {
  vec3 toEye=normalize(cameraPosition-vPlace), n=normalize(vN), to0, to1; float far_=distance(vPlace,cameraPosition), deep=vAt.z+${(tall/2).toFixed(3)};
  vec3 lamp=lampLeft(lampOn(lampAt[0],lampAim[0],lampLight[0],lampCone[0],vPlace,to0),vPlace,lampAt[0])+lampLeft(lampOn(lampAt[1],lampAim[1],lampLight[1],lampCone[1],vPlace,to1),vPlace,lampAt[1]), falls=vCold+vWarm, seen; vec4 r=fourOf(vOwn*2654435761u);
  // The ground glass scatters some of the narrow work beams. Keep the passing
  // rows dimmer than the one plate she draws into the light.
  lamp*=.72;
  // Into the first metres of the cleft the star itself shines, along the shelves: the borders of the plates that look to the mouth catch it, and the writing in their faces.
  float burning=starAt(vPlace); vec3 struck=starLight*burning*max(dot(n,toStar),0.)*vFree*.020*mix(.55,1.,glares)*vec3(1.,.86,.62);
  float steps=1.-.72*behindHer;
  if (abs(vLook.x) > .9) {
    // One of its two faces. It is drawn as something solid, and what one sees through it is worked out: the writing in it, that of the next plate behind it, weaker and moved aside, and then the dark between them.
    float c=clamp(abs(dot(n,toEye)),.05,1.); vec2 aside=vec2(-dot(toEye,vInto),-toEye.y)/c, on=vec2(vAt.z,vAt.y)/${real(tall)}+.5, foot=vec2(pixelWide*far_/${real(tall)})/vec2(max(c,.10),1.), next=on+aside*${real(slot/tall)};
    vec3 light=falls*exp(-deep*2.4)+lamp*.9; float inside=step(0.,next.x)*step(next.x,1.)*step(0.,next.y)*step(next.y,1.);
    float ink=writingIn(vOwn,on,aside*${real(thick*.66/tall)},foot), second=inside > 0. ? writingIn(vOwn*7u+13u,next,vec2(0.),foot*1.3) : 0., mirrors=.05+.95*pow(1.-c,3.2);
    // Its upper and its rear edge, as one sees them through the glass.
    float rims=exp(-(1.-on.y)*${real(tall)}/.0022)*.5+exp(-(1.-on.x)*${real(tall)}/.0030)*.22;
    // Somebody has held it at its front edge, long ago: on a few plates the prints of three fingers are left, dull where the glass is clear, with fine lines in them.
    float held=step(.80,r.w)*fingers(on-vec2(.055,.38+.3*r.y),r.z), breath=.5+.5*sin(on.x*9.+r.x*20.+2.*sin(on.y*7.+r.y*9.)); mirrors*=1.-.7*held;
    seen=(inked(light)*(ink*2.1+second*.62)+light*(vec3(.020,.034,.040)+rims*vec3(.16,.24,.26)))*(1.-.6*mirrors)+(vCold*2.6+vWarm*4.5)*mirrors*(.10+across(reflect(-toEye,n*sign(dot(n,toEye)))))+light*(held*.030+.012*breath*r.x)+struck*(1.-mirrors)*(vec3(1.,.80,.45)*(.45*ink*ink+.35*rims+.05*second)+vec3(.30,.48,.32)*.035*exp(-on.x*12.));
    // Through the glass one sees the light that has gone through all of them lie at the back, drawn into thin lines by their edges.
    vec2 back=on+aside*${real(.12/tall)}; seen+=starLight*burning*vFree*vec3(.00022,.00020,.00012)*step(back.x,1.)*(.5+1.6*pow(.5+.5*cos(back.x*44.+2.*sin(back.y*3.+r.x*6.)),12.));
  } else {
    // A ground edge gives back what the glass has led there, and it is the brightest thing in a shelf. No two are alike in light and tone. Its chamfers are polished, and in them the lights of the aisle run along as one passes.
    bool polished=max(abs(vLook.x),max(abs(vLook.y),abs(vLook.z))) < .9; float along=abs(vLook.y) > .5 && !polished ? deep/${real(tall)} : vAt.y/${real(tall)}+.5, outside=exp(-deep*3.2), bright=.16+1.9*r.x*r.x*r.x+.35*r.y;
    float glint=gleamOf(-vInto,toEye,along,.16), run=gleamOf(normalize(patchAt-vPlace),toEye,along,.13), grain=.78+.22*fract(sin(floor(along*520.)*127.1+float(vOwn&1023u))*43758.5453), shade=smoothstep(.0,.16,along)*.55+.45;
    // Fade individual scratches to their average before they become
    // smaller than the pixel footprint. Retain the broader moving gleam.
    float footprint=pixelWide*far_/${real(tall)};
    grain=mix(grain,.89,smoothstep(.32,1.15,520.*footprint));
    seen=((vCold*2.1+vWarm*3.6)*bright*(polished ? .45+3.2*glint : (.85+1.1*glint)*grain)+vWarm*(polished ? 3. : 1.)*run+lamp*bright*(polished ? .9 : .55*grain))*outside*shade*mix(mix(vec3(.70,.93,1.),vec3(1.,.97,.88),r.z),vec3(.62,.95,.80),.7*step(.86,r.y));
    seen+=struck*burnsAs(vOwn,-toEye,glares)*(polished ? 1.6 : .8*grain);
    // Here and there a chip has broken out of its border. It is a small hollow mirror: dark, with one bright side.
    float at_=along*${(tall/.011).toFixed(1)}, side_=sign(vAt.x); vec4 q=fourOf(mixed(uvec3(vOwn,uint(int(floor(at_))+64),side_ > 0. ? 3u : 5u))); vec2 chip=vec2(fract(at_)-.5,(vAt.x*side_-${real(thick/2)})/.0036)/(.16+.34*q.y); float broken=step(.90,q.x)*(1.-smoothstep(.75,1.,length(chip)));
    seen*=1.-(1.-smoothstep(.001,.004,footprint*${real(tall)}))*broken*(.80-1.7*smoothstep(-.1,.7,chip.x*(q.z > .5 ? 1. : -1.)-.3*chip.y));
  }
  gl_FragColor=vec4(inTheAir(softened(seen*steps),far_),1.);
}`;

/** Bronze that has been wiped by many hands: even, dark in its joints, and with a silver line of moonlight wherever it turns away from us. While we look at the page in her hands it steps back. */
function shelfBronze(uniforms, stuff) {
  // What stands free has been touched, and what lies deep in the shelf is dark with age. A calm brown lies over the spots, as over all bronze of the hall that nobody has rubbed.
  const look = 'float rubbed=.15*vColor.r*vColor.r; s=calmBronze(bronze(p,n,rubbed,vColor.r),rubbed,vColor.r,1.);';
  const metal = inHall(wearsStuff(new T.MeshStandardMaterial({ vertexColors:true }), stuff, look), uniforms, { mirrors:1.3 }), before = metal.onBeforeCompile;
  metal.customProgramCacheKey = () => 'bronze of the shelves';
  metal.onBeforeCompile = (shader, renderer) => {
    before.call(metal, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('void main() {', () => 'varying vec2 vHid; uniform vec3 patchAt;\n'+bodiesLook+'\nvoid main() {').replace(/}\s*$/, () => '\n  vHid=hidesAt(vHallAt,normalize(mat3(modelMatrix)*normal),normalize(patchAt-vHallAt));\n}');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 vHid; uniform float behindHer;\nvoid main() {').replace('\noutgoingLight=inTheAir(', `
      // It is nearly black in the shelf. Only where hands have rubbed it, and where it turns away from us, there is a short glint.
      vec3 q_=vHallAt*vec3(9.3,7.1,8.7); float rubbed=smoothstep(.62,.95,.5+.5*sin(q_.x+1.7*sin(q_.y*.6+q_.z))*sin(q_.z*.83+1.3*sin(q_.x*.7+2.))), rim_=rubbed*pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.); outgoingLight+=(nightLight*hallNight.x*.8+moonLight*hallMoon.x*2.2)*vColor.r*(.012+.55*rim_); // On everything that looks up lies the dust of all that time, thinner where a hand has gone along, long before us.
      float up_=smoothstep(.55,.95,inverseTransformDirection(normalize(vNormal),viewMatrix).y), wiped=smoothstep(.25,.75,.5+.5*sin(dot(vHallAt.xz,vec2(5.3,4.1))+2.*sin(vHallAt.y*3.1)))*(.75+.25*sin(dot(vHallAt.xz,vec2(231.,187.)))); outgoingLight+=(nightLight*hallNight.x*.7+moonLight*hallMoon.x*1.5+goldLight*hallGold.x*.35)*vec3(.62,.70,.82)*vColor.r*up_*(.35+.65*wiped)*.30;
      outgoingLight*=min(vHid.x,mix(1.,vHid.y,.6))*vColor.r*(1.-.70*behindHer);
outgoingLight=inTheAir(`);
  };
  return metal;
}

/** The part of the archive. HALL has made its light and the walls that this stands before; see archive-set.mjs for the kit. */
export async function createShelf({ hall, renderer, rest, posesAt }) {
  const walls = hall.root.getObjectByName('walls'), flat = hall.root.getObjectByName('walls nearby'), { uniforms } = walls.material, root = new T.Group(), random = sequence(4242), things = [];
  const pearly = () => inHall(nacre({ roughness:.5, scale:.12 }), uniforms), metal = shelfBronze(uniforms, await readStuff(renderer)), pearl = pearly(), glass = new T.ShaderMaterial({ uniforms, vertexShader:glassVertex, fragmentShader:glassFragment });
  glass.userData.shelf = walls.material.userData.shelf = true;
  const writers = await readWriters();
  uniforms.writers.value.dispose();
  uniforms.writers.value = writers.picture;
  uniforms.wordAt.value.copy(writers.to);
  const dead = pearly(); dead.color.multiplyScalar(.30);
  const lensGlass = new T.MeshStandardMaterial({ color:0x9fc4e8, roughness:.05, metalness:0, transparent:true, opacity:.16, depthWrite:false });
  const paneShape = pane(), toothShape = tooth(), placeShape = readingPlace(), bud = new T.SphereGeometry(.038, 24, 16).scale(1, 1.35, 1), lens = new T.CylinderGeometry(.076, .076, .008, 40), button = new T.SphereGeometry(.0042, 14, 10).scale(1, 1, .5), hand = new T.CapsuleGeometry(.0014, .0085, 4, 8).translate(0, .0062, 0).scale(1, 1, .6);
  /** Many of one SHAPE, each at a matrix. */
  function many(shape, material, places) {
    const mesh = new T.InstancedMesh(shape, material, places.length);
    places.forEach((place, i) => mesh.setMatrixAt(i, place));
    mesh.receiveShadow = material !== glass; mesh.computeBoundingSphere();
    things.push(mesh); root.add(mesh);
    return mesh;
  }
  const rows = plates.rows*nearby.storeys.length, lowest = plates.rows*(nearby.storeys.at(-1)+1), bronzeShape = grown(nearby.sections, rows), backShape = boxes([[[0, 0, deepest], [nearby.sections*section, rows*row, deepest+.01], 0, .10]]);
  await rest();
  for (const side of [-1, 1]) {
    // Along the shelf as one stands before it, up, and into it. On both sides of the aisle these three ways are right-handed.
    const at = (along, high, deep) => there(inBay(herBay, [side*(cleft.half+deep), high, -(well.radius+.1+along)])), o = at(0, 0, 0), up = at(0, 1, 0).sub(o), into = at(0, 0, 1).sub(o), across = up.clone().cross(into), goes = Math.sign(across.dot(at(1, 0, 0).sub(o)));
    /** A matrix whose origin is a place on the shelf ROW, so far ALONG from the mouth of the cleft. */
    const place = (along, high, deep, turned = new T.Matrix4()) => new T.Matrix4().makeBasis(across, up, into).setPosition(at(along, high, deep)).multiply(turned), buttons = [], hands = [], panes = [], teeth = [], begins_ = goes > 0 ? 0 : nearby.sections*section;
    for (const shape of [bronzeShape, backShape]) many(shape, metal, [place(begins_, well.top-lowest*row, 0)]);
    for (let r = 0; r < rows; r++) {
      const number = lowest-1-r, high = well.top-(number+1)*row;
      // The number of each third shelf, in the twelve digits, as inlays of nacre on the front of its board.
      if (r%3 === 1) for (let s = 0; s < nearby.sections; s++) [Math.floor(number/2)%12, (s*5+r*7+(side+1)*2)%12, (s+3*r)%12].forEach((digit, i) => { const spot = place((s+.5)*section+(i-1)*.021*goes, high-.002, -.0115, new T.Matrix4().makeRotationZ(-digit*Math.PI/6)); buttons.push(spot); hands.push(spot); });
      // Between any two plates stands a tooth of the comb; some have broken off.
      for (let i = 0; i <= nearby.sections*inSection; i++) if ((i*7+r*13)%31) teeth.push(place(i*slot, high+.005, .006, new T.Matrix4().makeScale(1, .85+.15*drifts(i*.9, r), 1)));
      // They stand in groups like books, with gaps between them. In some groups all lean on each other.
      let left = 0, leans = 0, taller = 1;
      for (let i = 0; i < nearby.sections*inSection; i++) {
        const [chance, other, third] = [random(), random(), random()], along = (i+.5)*slot;
        if (left-- <= 0) { left = 3+Math.floor(7*chance); leans = other > .80 ? (third > .5 ? 1 : -1)*(.05+.12*chance) : 0; taller = .86+.14*third; if (other > .22 && i) i += other > .90 ? 3 : 1; continue; }
        // The movable panes are drawn separately, even before a hand reaches them.
        if (side < 0 && number === taken.row && reserved(along)) continue;
        const out = other > .985 ? .05+.09*third : .010*third, size = taller*(1-.04*chance), stands = new T.Matrix4().makeRotationZ((leans+(third-.5)*.012)*goes).multiply(new T.Matrix4().makeRotationY((other-.5)*.02)).multiply(new T.Matrix4().makeScale(.75+.6*chance*chance, size, 1));
        panes.push({ along:i, matrix:place(along, high+.007+tall/2*size, .012+tall/2-out, stands), own:Math.floor(chance*65000) });
      }
    }
    many(toothShape, metal, teeth); many(button, pearl, buttons); many(hand, pearl, hands);
    // One place to read, on the wall across from hers, where he swings around an upright. Somebody has left a plate in it.
    if (side > 0) {
      const stands = place(3*section, -18.93, 0), inFrame = matrix => stands.clone().multiply(reading.frame).multiply(matrix);
      many(placeShape, metal, [stands]); many(bud, dead, [stands.clone().multiply(new T.Matrix4().makeTranslation(...reading.bud))]);
      panes.push({ along:-1, matrix:inFrame(new T.Matrix4().makeRotationY(Math.PI/2)), own:777 });
      many(lens, lensGlass, [inFrame(new T.Matrix4().makeTranslation(...reading.lens).multiply(new T.Matrix4().makeRotationX(Math.PI/2)))]);
    }
    // Those at the mouth first: they hide what stands behind them.
    panes.sort((a, b) => a.along-b.along);
    const shape = paneShape.clone();
    shape.setAttribute('own', new T.InstancedBufferAttribute(new Float32Array(panes.map(({ own }) => own)), 1));
    many(shape, glass, panes.map(({ matrix }) => matrix)); things.push(shape);
    await rest();
  }
  root.visible = false;
  return {
    root,
    live(after) {
      // Over the clear floor again nobody throws a shade on these shelves.
      if (after < when.home) setBodies(uniforms, posesAt(after).map(({ pose }) => pose));
      // As long as the sign on a face is what counts, the edges beside the two glow, and hardly one of them glares. Then our lens comes to where they stand right for us, just as he sees that all of them burn. While the word is
      // written they step back again, and those that write it flare one after the other.
      uniforms.watched.value = after >= when.half ? 1 : 0;
      uniforms.glares.value = after < when.half ? 1 : after < when.gathers ? soft(after, when.answers+.25, when.answers+.47) : 0;
      uniforms.written.value = reflectedAt(after);
      root.visible = after >= when.leaves && after < when.crosses; flat.visible = !root.visible;
    },
    dispose() { for (const thing of [...things, bronzeShape, backShape, paneShape, toothShape, placeShape, bud, dead, lens, lensGlass, button, hand, metal, pearl, glass]) thing.dispose(); },
  };
}

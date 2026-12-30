// What hangs in the gas of the hall of glass, and how it moves. Nobody has stirred this gas for ages. So it lies in layers, colder and hazier the deeper it is, and whatever hangs in it has been drawn out into thin folded veils, which one only sees where light goes through them. Two people are the first who move it.
//
// There is one field for all of it, and fog and dust both ask it. It is a function of the second alone: no picture needs the one before it, so any second can be asked for.
//   - The veils are made beforehand, see tools/fog-field.mjs, and repeat themselves in the hall. The slow currents bend them, never faster than some centimetres in a second, and never twice in the same way.
//   - Around each of the two a small box of numbers says how far hands, boots and chests have taken the gas along in the last seconds, and how much thinner it is where they have been.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { soft } from '../cold-plates-cameras.mjs';
import { begins, when } from './glass-scenes.mjs';
import { createWakes, stirring, wayOf } from './archive-dust-wakes.mjs';
import { stagedAt } from './archive-staging.mjs';
import { real } from './hall-measures.mjs';

/** How many cells the two fields of the file have on each side, and how many metres of the hall each of them fills. */
const slow = { cells:32, wide:19 }, veils = { cells:128, wide:5.6 };
/** The way in which the folds are long, that of the first gold as it falls into the hall, and how much shorter the field is along it. */
const along = [-.62, -.72, .31], shorter = .27;
/** The currents carry the gas up to about so many metres to and fro. */
const carries = 1.5;
/**
 * All of it travels a little, too, in metres a second: where the gold stands in the gas it warms it, and what is warm rises and draws the cold after it. It goes across the shaft, so that the veils pass through the light. The seconds are counted from one at which the
 * veils lie well around the two, hand in hand in the moonlight.
 */
export const travels = [.120, -.026, -.024], travelsFrom = 396-begins;
/** The layers: a thin sheet of mist high in the well, through which one dives, and the calm sea far below, in metres. */
export const layers = { sheet:-15.4, sea:-21.2 };
/** The box around each of the two: how many cells it has on each side, how large one is, and how far the largest number in it takes the gas along. */
const box = { cells:32, cell:.17, most:.8 }, boxWide = box.cells*box.cell;
/** Of a way so much is asked: one place in every so many seconds, for so many seconds. */
const stirred = { every:.2, lasts:4.8 };

/** How much fog there is beside what was agreed on as right: 0 none, 1 right. */
export const amounts = { today:0, breath:.55, clear:1, rich:1.7 };
/**
 * How much there is AFTER so many seconds: a breath in the gold and in the great pictures, where the hall is what one looks at, and clear where we are near the two in the moonlight. It changes at cuts, or slowly while the light changes. For a comparison
 * a page may ask for one amount everywhere.
 */
export function fogNow(after) {
  const { breath, clear } = amounts, asked = amounts[globalThis.archiveFog];
  return asked ?? breath+(clear-breath)*Math.max(1-soft(after, when.light, when.full), soft(after, when.dims, when.moonlit)*(1-soft(after, when.again, when.drawsBack)), soft(after, when.leaves, when.dimsAgain+2)*(1-soft(after, when.half-.01, when.half)), soft(after, when.goes, when.goes+1.5));
}

/** While the two dive through the sheet of mist we look right down on it, and it gathers more light, 0 to 1. It lies in what is left of the gold until that goes. */
const divesAt = after => soft(after, when.leaves-.01, when.leaves)*(1-soft(after, when.plate-.01, when.plate));

const volume = (numbers, [x, y, z], format, more = {}) => Object.assign(new T.Data3DTexture(numbers, x, y, z), { format, type:T.UnsignedByteType, minFilter:T.LinearFilter, magFilter:T.LinearFilter, unpackAlignment:1, needsUpdate:true }, more);
const goesOn = { wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, wrapR:T.RepeatWrapping };

/** For shaders that ask for the field: `fogInputs` of createFog are its uniforms. */
export const fogLook = `
  uniform highp sampler3D fogVeils,fogSlow,fogStirred; uniform vec3 fogBoxes[2]; uniform float fogClock,fogMuch,fogDive;
  // The way that the currents have taken the gas at a place, in metres, and in w how high the layers lie there, about -1 to 1.
  vec4 fogDrift(vec3 p) { return (textureLod(fogSlow,p*${real(1/slow.wide)}+vec3(.0017,-.0006,.0012)*fogClock,0.)-.5)*vec4(vec3(${real(carries*2)})*vec3(1.,.6,1.),5.); }
  // How far all of it has travelled, in metres.
  vec3 fogTravelled() { return vec3(${travels.map(real).join()})*(fogClock-${real(travelsFrom)}); }
  // How far the two have taken it along, and in w how much of it is still there.
  vec4 fogTaken(vec3 p) {
    vec4 taken=vec4(0.,0.,0.,1.);
    for (int n=0;n<2;n++) { vec3 q=(p-fogBoxes[n])*${real(1/boxWide)}+.5; if (all(greaterThan(q,vec3(.02))) && all(lessThan(q,vec3(.98)))) {
      vec4 one=textureLod(fogStirred,vec3((q.x+float(n))*.5,q.yz),0.); taken.xyz+=(one.xyz-${real(128/255)})*${real(2*box.most)}; taken.w*=1.-one.w; } }
    return taken;
  }
  // Where a place of the gas lies in the made veils: they are drawn out along one way.
  vec3 fogPlace(vec3 q) { const vec3 along=vec3(${along.map(v => real(v/Math.hypot(...along))).join()}); return (q-along*dot(q,along)*${real(1-shorter)})*${real(1/veils.wide)}; }
  // How dense the gas is at a place beside its mean: 0 to about 4, and 1 everywhere without fog. FINE is how large a point of the picture is there, in metres.
  // CALM, 0 to 1, leaves only the largest forms, twice as large and weaker: a veil and no wisps.
  float fogAt(vec3 p,float fine,float calm) {
    vec4 drift=fogDrift(p), taken=fogTaken(p); vec3 q=p-drift.xyz-taken.xyz;
    float cells=log2(max(fine*${real(veils.cells/veils.wide)},1.)); vec3 on=fogPlace(q-fogTravelled())*(1.-.5*calm);
    // Great slow sheets, and fine threads that peel off them: the same veils once more, smaller, and only where a sheet is. Neither leaves a hole, for this gas is never clear.
    float sheet_=4.*textureLod(fogVeils,on,cells).r, thread=4.*textureLod(fogVeils,on.yzx*3.1+.035*sheet_+vec3(.011,-.007,.004)*fogClock,cells+1.6).r, veil=.36+.64*sheet_*mix(.50+.50*thread,1.,calm); veil=mix(veil,1.+.60*(veil-1.),calm);
    // A sheet of mist, thicker here and thinner there, with holes.
    float high=(q.y-(${real(layers.sheet)})-.55*drift.w)/.42, sheet=exp(-high*high)*mix(.25+1.1*veil,8.*smoothstep(.7,2.3,.5*(sheet_+thread)),fogDive);
    sheet*=1.-.67*calm; float deep=(1.-smoothstep(-24.,-6.,p.y));
    return max(0.,mix(1.,veil*(.85+.5*deep)+2.2*sheet,min(fogMuch,1.))+max(fogMuch-1.,0.)*(.35*(veil-1.)+1.4*sheet))*taken.w;
  }
  float fogAt(vec3 p,float fine) { return fogAt(p,fine,0.); }
  // The same on a look, so many METRES from us. Before whoever is near there are only gaps in the gas and no veils, so faces and hands stay clear.
  float fogOnWay(vec3 p,float metres,float cell,float calm) { float dense=fogAt(p,metres*cell,calm); return mix(min(dense,1.),dense,smoothstep(1.5-1.1*fogDive,5.5-3.5*fogDive,metres)); }`;

/** What of the way of a hand takes the gas along: the older, the wider and the weaker. Its strength goes from nothing at the hand up within half a second. */
const widthOf = (age, wide) => wide+.075*Math.sqrt(age), strengthOf = age => .42*(1-Math.exp(-2.2*age))*(1-age/stirred.lasts)**1.5;
/** How wide a wake each part of a body leaves, in metres. */
const widths = { leftGlove:.20, rightGlove:.20, leftBoot:.22, rightBoot:.22, chest:.40 };

/** The field for a hall. `update(after)` brings it to a second; `load` gets the veils, until then there are none. */
export function createFog() {
  const none = () => volume(new Uint8Array(4).fill(128), [1, 1, 1], T.RGBAFormat, goesOn), numbers = new Uint8Array(4*2*box.cells**3), sums = new Float32Array(4*box.cells**3), wakes = createWakes(stagedAt);
  const stir = volume(numbers, [2*box.cells, box.cells, box.cells], T.RGBAFormat), inputs = { fogVeils:none(), fogSlow:none(), fogStirred:stir, fogBoxes:[new T.Vector3(), new T.Vector3()], fogClock:0, fogMuch:0, fogDive:0 };
  let loading, drawn;

  /** Adds what one short piece of a way does: the gas goes along with it in the middle and comes back around it on all sides, so none is made and none is lost. */
  function push(corner, at, by, wide, thins) {
    const reach = 2.1*wide, from = at.map((v, i) => Math.max(0, Math.ceil((v-reach-corner[i])/box.cell-.5))), to = at.map((v, i) => Math.min(box.cells-1, Math.floor((v+reach-corner[i])/box.cell-.5))), w2 = wide*wide;
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0], n = 4*((k*box.cells+j)*box.cells+i); i <= to[0]; i++, n += 4) {
      const x = corner[0]+(i+.5)*box.cell-at[0], y = corner[1]+(j+.5)*box.cell-at[1], z = corner[2]+(k+.5)*box.cell-at[2], d2 = (x*x+y*y+z*z)/w2;
      if (d2 > 4.4) continue;
      const g = Math.exp(-d2), along = g*(1-d2), back = g*(x*by[0]+y*by[1]+z*by[2])/w2;
      sums[n] += by[0]*along+x*back; sums[n+1] += by[1]*along+y*back; sums[n+2] += by[2]*along+z*back; sums[n+3] += thins*g;
    }
  }
  function stirBy(who, after) {
    const middle = wakes.placeAt(wayOf(who, stirring.chest), after), corner = middle.map(v => (Math.round(v/box.cell)-box.cells/2)*box.cell);
    sums.fill(0);
    inputs.fogBoxes[who].set(...corner.map(v => v+boxWide/2));
    // At even moments, so that a piece of a way stays where it is while it gets older.
    for (const [part, wide_] of Object.entries(widths)) for (let n = Math.floor(after/stirred.every); n > (after-stirred.lasts)/stirred.every; n--) {
      const age = after-n*stirred.every, [a, b] = [n-1, n].map(m => wakes.placeAt(wayOf(who, stirring[part]), m*stirred.every)), by = b.map((v, i) => v-a[i]), far = Math.hypot(...by);
      // Whoever has been put to another place has stirred nothing, and nobody who hardly moves does.
      if (far > .5 || far < .02) continue;
      const wide = widthOf(age, wide_), strong = strengthOf(age)*Math.min(1, (far-.02)/.05);
      push(corner, b, by.map(v => v*strong/far*.62*Math.min(1, far/.16)), wide, .16*(1-age/stirred.lasts)*Math.min(1, age/.3)*Math.min(1, far/.1));
    }
    // Most of the box is at rest.
    const scale = 127/box.most;
    for (let k = 0, n = 0; k < box.cells; k++) for (let j = 0; j < box.cells; j++) for (let i = 0, to = 4*((k*box.cells+j)*2*box.cells+who*box.cells); i < box.cells; i++, n += 4, to += 4) {
      const thins = sums[n+3];
      if (thins === 0) { numbers[to] = numbers[to+1] = numbers[to+2] = 128; numbers[to+3] = 0; continue; }
      for (let c = 0; c < 3; c++) { const v = sums[n+c]*scale; numbers[to+c] = 128.5+(v > 127 ? 127 : v < -127 ? -127 : v); }
      numbers[to+3] = 255*thins/(1+thins);
    }
  }
  return {
    inputs, wakes,
    load:() => loading ??= (async () => {
      const answer = await fetch(new URL('../../../assets/voidbound/film/first-word-archive-fog.bin', import.meta.url));
      if (!answer.ok) throw Error(`The fog of the archive answered ${answer.status}`);
      const bytes = new Uint8Array(await answer.arrayBuffer()), first = 4*slow.cells**3, cube = ({ cells }) => [cells, cells, cells];
      for (const one of [inputs.fogSlow, inputs.fogVeils]) one.dispose();
      inputs.fogSlow = volume(bytes.slice(0, first), cube(slow), T.RGBAFormat, goesOn);
      inputs.fogVeils = volume(bytes.slice(first), cube(veils), T.RedFormat, { ...goesOn, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
    })(),
    update(after) {
      inputs.fogClock = after;
      inputs.fogMuch = fogNow(after);
      inputs.fogDive = divesAt(after);
      // Air and dust both ask for it.
      if (drawn === after) return;
      drawn = after;
      wakes.update(after);
      for (const who of [0, 1]) stirBy(who, after);
      stir.needsUpdate = true;
    },
    dispose() { for (const thing of [inputs.fogVeils, inputs.fogSlow, stir, wakes]) thing.dispose(); },
  };
}

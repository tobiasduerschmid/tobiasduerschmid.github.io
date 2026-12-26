import { driftFragment, driftVertex } from './drift.mjs';

// The wreckage of the jump in the window of clip 2: three heavy rocks and their dust, for debrisField of drift.mjs. The golden star
// stands to the right of them, so they are gold on that side and black on the other.
const heavy = [
  { origin:215, altitude:905, pitch:.43, speed:7, size:29 },
  { origin:395, altitude:1002, pitch:.45, speed:8.5, size:15 },
  { origin:80, altitude:1052, pitch:.44, speed:8, size:10 },
];
function dust() {
  let seed = 41;
  const random = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0)/4294967296;
  // Two of three grains keep close to a rock, the others lie in the wide belt.
  return Array.from({ length:230 }, (_, i) => {
    const near = i%3 && heavy[i%9 < 5 ? 0 : i%2 ? 1 : 2], spread = () => (random()+random()+random()-1.5);
    return { origin:near ? near.origin+190*spread() : 900*random(), altitude:near ? near.altitude+95*spread() : 975+260*spread(), pitch:.41+.08*random(),
      speed:(near ? near.speed : 7)+3*random(), size:.8+2.4*random()**3 };
  });
}
export const rubble = [...dust(), ...heavy].sort((a, b) => a.size-b.size);

const change = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('The rocks have changed: '+from.slice(0, 50)); return text.replace(from, () => to); };
/** Heavier shapes than the splinters of the game. */
export const rubbleVertex = [
  ['shape.y *= .50 + .34*hash(id+9.);', 'shape.y *= .78 + .22*hash(id+9.);'],
  ['shape.x *= 1. + .44*hash(id+17.);', 'shape.x *= 1. + .22*hash(id+17.);'],
  ['shape.z *= .61 + .45*hash(3.*id);', 'shape.z *= .80 + .25*hash(3.*id);'],
].reduce((text, [from, to]) => change(text, from, to), driftVertex);
export const rubbleShader = [
  // The star stands a little behind them, so about a third of what we see of a rock is lit.
  ['vec3(toSun,575.)', 'vec3(toSun,170.)'],
  ['sky*(.043 + .41*frost) + vec3(.043,.032,.046)', 'sky*(.004 + .035*frost) + vec3(.005,.004,.005)'],
  ['vec3(1.,.64,.34)*(lit*1.22 + .69*edge*contact + .28*wrap + glint*.54)*contact', 'vec3(1.,.70,.38)*(lit*1.35 + .55*edge*lit + glint*.45)*smoothstep(-.10,.25,dot(axis,key))'],
  ['vec3(.33,.18,.112)*glare*glare', 'vec3(.05,.025,.010)*glare*glare'],
  ['  radiance += vec3(.071,.061,.13)*smoothstep(5.,23.,eye.z);', '  radiance += vec3(.012,.006,.006)*smoothstep(5.,23.,eye.z);'],
].reduce((text, [from, to]) => change(text, from, to), driftFragment);

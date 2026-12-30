// The floor of the crater around the clear floor, as far as one can see it from there: dust in low swells, old hollows, and rubble that the monoliths' builders have pushed aside. So its horizon is no line, but what such ground makes of it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { stoneShape } from './archive-dust-grains.mjs';
import { untouched } from './archive-dust-traces.mjs';
import { regolith } from './archive-regolith.mjs';

const real = v => Number(v).toFixed(5);
/** Where it ends, in metres from the middle of the clear floor, and into how many rings and pieces its net is cut. The rings are narrow near by and wide far away. */
const far = 120, rings = 64, pieces = 288;
/** The same numbers in every showing, 0 to 1. */
const chance = n => { const x = Math.sin(n*63.1+5.7)*43758.5453; return x-Math.floor(x); };
/** Hollows that something has struck: [x, z, how wide from the middle to the rim], none of them near the clear floor. */
const hollows = Array.from({ length:14 }, (_, i) => { const away = 9+70*chance(i+.2)**1.3, turn = 6.2832*chance(i+.6); return [away*Math.cos(turn), away*Math.sin(turn), .9+away*.055*(.4+chance(i+.8))]; });
/** For shaders: how high the ground lies at P in metres. Around the clear floor somebody has made it level. */
const swells = `${untouched}
  float swell(vec2 p) {
    float away=length(p), h=smoothstep(3.6,16.,away)*(min(away,55.)*.030*(cloudy(p*.071+3.)-.5)+.34*(cloudy(p*.23+7.)-.5)+.10*(cloudy(p*.83)-.5));
    ${hollows.map(([x, z, wide]) => `{ float d=length(p-vec2(${real(x)},${real(z)}))/${real(wide)}; h+=${real(wide)}*(-.17*max(0.,1.-d*d)+.045*exp(-(d-1.08)*(d-1.08)*22.)); }`).join('\n    ')}
    return h;
  }`;
const relief = `${swells} vec4 reliefAt(vec2 p) { float e=.04+.012*length(p), h=swell(p); return vec4(h,(swell(p+vec2(e,0.))-h)/e,(swell(p+vec2(0.,e))-h)/e,0.); }`;

/** The net in rings, with a square hole for the clear floor, HALF as wide as it is. */
function netAround(half) {
  const places = [], index = [], wide = pieces+1;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= pieces; i++) {
    const turn = i/pieces*2*Math.PI, c = Math.cos(turn), s = Math.sin(turn), rim = half/Math.max(Math.abs(c), Math.abs(s)), away = rim*(far/rim)**(j/rings);
    places.push(c*away, 0, s*away);
    if (i < pieces && j < rings) { const a = j*wide+i, b = a+wide; index.push(a, a+1, b, a+1, b+1, b); }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(places.map((_, i) => +(i%3 === 1)), 3));
  shape.setIndex(index);
  return shape;
}
/** Rubble, from the size of a fist to that of a chest, in loose rows, and none on the way on which they have come. The same formula as in the shader says how high the ground is, so each lies in it and not over it: its foot goes deep enough. */
function rubble(material) {
  const root = new T.Group(), pose = new T.Object3D(), kinds = [2, 6, 13].map(own => stoneShape(own, 2)), poses = kinds.map(() => []);
  for (let i = 0; i < 420; i++) {
    const away = 5+75*chance(i+.13)**1.5, turn = 6.2832*(chance(i+.37)+.05*Math.sin(i)), x = away*Math.cos(turn), z = away*Math.sin(turn), size = (.035+.62*chance(i+.71)**6)*(.6+away*.022);
    if (Math.max(Math.abs(x), Math.abs(z)) < 4.2 || (z < 0 && Math.abs(x-1.2+.25*z) < 1.5)) continue;
    pose.position.set(x, size*.18, z);
    pose.rotation.set(.9*chance(i+.11), 6.2832*chance(i+.22), .9*chance(i+.44));
    pose.scale.set(size*(.8+.5*chance(i+.77)), size*(.75+.4*chance(i+.88)), size);
    pose.updateMatrix();
    poses[i%3].push(pose.matrix.clone());
  }
  kinds.forEach((shape, n) => { const stones = new T.InstancedMesh(shape, material, poses[n].length); poses[n].forEach((matrix, i) => stones.setMatrixAt(i, matrix)); root.add(Object.assign(stones, { receiveShadow:true, frustumCulled:false })); });
  return root;
}
/** The plain as { root, dark(share), dispose }. TILES are those of archive-regolith.mjs, HALF half the width of the clear floor. `dark` lets it go dark when the light of the monoliths dies: 0 as it is, 1 only what a lamp shows. */
export function createPlain({ tiles, half }) {
  const root = new T.Group(), ground = regolith({ tiles, relief, strong:.8 }), stone = regolith({ tiles, relief:`${swells} vec4 reliefAt(vec2 p) { return vec4(swell(p),0.,0.,0.); }`, strong:.5, tint:[1.05, 1.05, 1.04], stones:true });
  root.add(Object.assign(new T.Mesh(netAround(half), ground), { receiveShadow:true, frustumCulled:false }), rubble(stone));
  return {
    root,
    dark(share) { for (const material of [ground, stone]) material.color.setScalar(1-.86*share); },
    dispose() { root.traverse(({ geometry }) => geometry?.dispose()); for (const material of [ground, stone]) material.dispose(); },
  };
}

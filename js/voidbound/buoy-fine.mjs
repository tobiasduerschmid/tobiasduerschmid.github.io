import { cross, curve } from './antenna-mesh.mjs';
import { roundedRect } from './buoy-mesh.mjs';
import { finish, launchSet, nozzles } from './buoy-parts.mjs';
import { launchFragment } from './launch-shader.mjs';

// The survey buoy for clip 2, where she stands large before the star: the buoy of buoy-parts.mjs with more on her, and a light of her own. Only her parts are here, without deck and arm.
// Lengths are those of buoy-parts.mjs. What matters at her size on the screen is as large as 1 to 8 of them.

const { enamel, foil, metal, black, rubber, bright, orange, graphite, cells, reflector, titanium, sleeve, cloth, amberLens } = finish;
// Mirror tiles that give off heat, and silver film.
const tiles = 41, silver = 42;
const tau = 2*Math.PI, aft = [0,0,1], fore = [0,0,-1];
const screws = { head:bright, washer:metal, dark:black };
const around = (count, build, first = 0) => { for (let i=0; i<count; i++) { const a = first+i*tau/count; build(Math.cos(a), Math.sin(a), i, a); } };
/** A frame on the round side of the hub, in the direction A: right goes around it, up along it. */
const onSide = (a, r, z) => { const out = [Math.cos(a), Math.sin(a), 0]; return { at:[r*out[0], r*out[1], z], right:[-out[1], out[0], 0], up:aft, out }; };
const spot = ({ at, right, up, out }, x, y, h) => at.map((v, k) => v+right[k]*x+up[k]*y+out[k]*h);
const slab = (shop, f, x, y, w, h, deep, kind, bevel = .4, base = 0) => shop.block(spot(f, x, y, base+deep/2), [f.right.map(v => v*w/2), f.up.map(v => v*h/2), f.out.map(v => v*deep/2)], kind, bevel);
/** A lattice girder between two points: four rods, and diagonals in BAYS. */
function lattice(shop, a, b, up, wide, high, bays, thick, kind) {
  const along = b.map((v, i) => v-a[i]), long = Math.hypot(...along), side = cross(up, along).map(v => v/long);
  const at = (t, x, y) => a.map((v, i) => v+along[i]*t+side[i]*x*wide/2+up[i]*y*high/2), corners = [[-1,-1],[1,-1],[1,1],[-1,1]];
  for (const [x, y] of corners) shop.tube([at(0, x, y), at(1, x, y)], thick, kind, 8);
  for (let k=0; k<bays; k++) for (const [i, [x, y]] of corners.entries()) {
    const [u, v] = corners[(i+1)%4], [s, t] = [k/bays, (k+1)/bays];
    shop.tube(k%2 ? [at(s, x, y), at(t, u, v)] : [at(s, u, v), at(t, x, y)], thick*.55, bright, 6);
    shop.tube([at(s, x, y), at(s, u, v)], thick*.55, kind, 6);
  }
}

// One of the three leaves of a wing: six modules of cells in a light frame, carried by a girder along its middle.
function leaf(shop, side, i) {
  const { box, tube, lathe, detail, screw, rivet } = shop, x = side*(134+i*86), z = -32.5;
  box(x, 0, -35.4, 81, 133, 3.4, graphite, .5);
  // The frame, of bright channels.
  for (const y of [-66.6,66.6]) box(x, y, -34, 83.6, 2.2, 5.6, metal, .5);
  for (const off of [-40.8,40.8]) box(x+off, 0, -34, 2.2, 135, 5.6, metal, .5);
  for (const row of [-1,0,1]) for (const col of [-1,1]) {
    const cx = x+col*20, cy = row*44;
    box(cx, cy, z-.6, 38.4, 42, 1, cells, .12);
    // On the back too, for the light that comes from below.
    box(cx, cy, -37.6, 38.4, 42, 1, cells, .12);
    // The strip that gathers the current, and its box.
    box(cx, cy+21.4, z-.2, 38, .8, .8, bright, .1);
    box(cx+col*13, cy-20.6, z+.5, 6, 2, 1.6, black, .25);
    detail(() => { for (const u of [-18.4,18.4]) for (const v of [-20.2,20.2]) screw([cx+u, cy+v, z], aft, .55, screws, u); });
  }
  // The girder with its feet, and struts from it to the corners of the leaf.
  lattice(shop, [x-41, 0, -26], [x+41, 0, -26], [0,0,1], 7, 7, 10, .75, metal);
  for (const off of [-40,-20,0,20,40]) box(x+off, 0, -30.6, 2.4, 11, 3, titanium, .4);
  for (const end of [-1,1]) for (const up of [-1,1]) tube([[x+end*3,up*4,-28],[x+end*38,up*62,-31.4]], .55, bright, 6);
  // White discs where the folded leaves lay on each other.
  for (const u of [-28,28]) for (const v of [-45,45]) lathe([x+u,v,z], aft, [[-.4,0], [-.4,2.9,metal], [.8,2.9,metal], [.8,2.1,enamel], [1.6,1.5,enamel], [1.6,0,black]], { sides:24, round:.15, flat:[enamel] });
  // The hinges to the leaf before: two barrels with springs, and lugs on both sides.
  for (const y of [-52,52]) {
    const at = [x-side*43, y, -34];
    lathe(at, [0,1,0], [[-7,0], [-7,2.4,bright], [-6.4,3.6,metal], [-2.4,3.6,metal], [-2.4,3.1,orange], [2.4,3.1,orange], [2.4,3.6,metal], [6.4,3.6,metal], [7,2.4,bright], [7,0,bright]], { sides:28, round:.2 });
    for (const end of [-1,1]) box(at[0]+side*4.4, y+end*4.6, -33, 7, 2.6, 7, metal, .5);
    detail(() => { for (const end of [-1,1]) screw([at[0]+side*5.4, y+end*4.6, -29.5], aft, .9, screws, end); });
  }
  // The harness runs along the lower edge, in clips, with a loop at the hinge.
  const way = curve([[x-side*46,-60,-32],[x-side*43,-61.5,-28.6],[x-side*38,-62.4,-31.2],[x,-62.6,-31.2],[x+side*38,-62.4,-31.2]], 8);
  tube(way, .85, sleeve, 8); tube(way.map(([a, b, c]) => [a, b+1.7, c]), .6, cloth, 8);
  for (let u=-32; u<=32; u+=16) box(x+u, -61.8, -30.8, 1.4, 4.4, 1.7, bright, .2);
  detail(() => { for (const off of [-40.8,40.8]) for (let y=-60; y<=60; y+=7.5) rivet([x+off,y,-31.2], aft, .5, bright); for (const y of [-66.6,66.6]) for (let u=-36; u<=36; u+=8) rivet([x+u,y,-31.2], aft, .5, bright); });
  if (i === 2) {
    // At the tip: a sun sensor and a lamp.
    box(x+side*36, 62, -29.4, 6, 6, 3.4, black, .5); lathe([x+side*36,62,-27.8], aft, [[0,1.7], [1.4,1.6,metal], [1.4,1.1,black], [1.4,0,black]], { sides:20, round:.1 });
    lathe([x+side*42.6,0,-34], [side,0,0], [[0,2.2], [1.6,2.2,metal], [2,1.7,amberLens], [3.6,1.1,amberLens], [4.2,0,amberLens]], { sides:20, round:.15 });
  }
}

// What fills the eight free fields on the side of the hub, before the foil.
function boxes(shop) {
  const { tube, lathe, detail, screw, plate } = shop, turn = tau/24, fields = [1,5,7,11,13,17,19,23].map(k => k*turn);
  const radiator = (f, w, h) => { slab(shop, f, 0, 0, w+1.8, h+1.8, 1.4, metal, .3); slab(shop, f, 0, 0, w, h, .5, tiles, .1, 1.4); };
  fields.forEach((a, i) => {
    const f = onSide(a, 46.6, 7.4), kind = i%4;
    if (kind === 0) {
      radiator(f, 18, 24);
    } else if (kind === 1) {
      // Electronics: a black box with fins, plugs and cables.
      slab(shop, f, 0, 1, 17, 19, 5.5, graphite, .7); for (let k=-3; k<=3; k++) slab(shop, f, k*2.3, 3, .8, 13, 1.8, metal, .2, 5.5);
      for (const u of [-5,0,5]) { const p = spot(f, u, -10, 3); lathe(p, [0,0,-1], [[-1.4,0], [-1.4,1.5,metal], [1.6,1.5,metal], [1.6,1.1,black], [2.6,.9,black]], { sides:16, round:.15 }); tube(curve([p, spot(f, u, -13.5, 3.4), spot(f, u*.6, -16, 2.2), spot(f, u*.4-2, -23, 3.4)], 6), .7, u ? sleeve : cloth, 8); }
    } else if (kind === 2) {
      // A box in silver film with an orange strap, and a small dish-shaped antenna on it.
      shop.sheet(9, 9, (j, k) => { const u = j/4-1, v = k/4-1, bulge = 5.2*(1-u**6)*(1-v**6)+.35*Math.sin(5*u+3*v); return [spot(f, u*8.6, v*11, bulge), u*8.6, v*11]; }, silver);
      slab(shop, f, 0, 3, 17.6, 2, .7, orange, .2, 4.9); slab(shop, f, 0, -4, 17.6, 1.2, .6, metal, .2, 5);
      lathe(spot(f, 4, -.5, 5), f.out, [[0,1], [2.4,1,metal], [2.8,3.4,enamel], [3.6,3.4,enamel], [3.6,2.8,black], [3.6,0,black]], { sides:24, round:.15 });
    } else {
      // A star tracker: a white block, and a baffle that widens.
      slab(shop, f, 0, -4, 14, 13, 5, enamel, .8);
      const w = [f.out[0]*.86, f.out[1]*.86, .51];
      lathe(spot(f, 0, 0, 4), w, [[0,2.6], [2,2.6,metal], [2,3.2,black], [10,4.7,black], [10.6,4.7,bright], [10.4,4.1,black], [3,2.2,black], [3,0,black]], { sides:32, round:.15 });
      tube(curve([spot(f, 5, -10, 2), spot(f, 6.5, -13, 3.4), spot(f, 5, -19, 3), spot(f, 6, -25, 3)], 6), .75, sleeve, 8);
    }
    detail(() => { for (const u of [-8.6,8.6]) for (const v of [-11.4,11.4]) screw(spot(f, u, v, .4), f.out, .7, screws, u+v); });
  });
  // On the foil: four windows of mirror tiles, and buttons and tapes that hold it.
  for (const k of [3,9,15,21]) {
    const f = onSide(k*turn, 50.2, -42);
    slab(shop, f, 0, 0, 21, 39, 1.6, graphite, .5, -1); slab(shop, f, 0, 0, 18.4, 36, .6, tiles, .1, .6);
    detail(() => { for (const u of [-9.8,9.8]) for (let v=-17; v<=17; v+=8.5) screw(spot(f, u, v, .6), f.out, .6, screws, v); });
  }
  around(12, (c, s, i, a) => {
    if ([1,4,7,10].includes(i)) return;
    for (const z of [-55,-41.5,-28]) { const f = onSide(a, 48.6, z); lathe(f.at, f.out, [[-.4,0], [-.4,1.5,metal], [.6,1.4,enamel], [.9,0,enamel]], { sides:16, round:.15 }); }
  }, turn);
  // Handles for whoever built her.
  for (const a of [.5,2.6,3.7,5.7]) { const f = onSide(a, 50.5, -13); tube(curve([spot(f,-5,0,-.4),spot(f,-5,0,2),spot(f,-4,0,3.2),spot(f,4,0,3.2),spot(f,5,0,2),spot(f,5,0,-.4)], 5), .7, orange, 10); }
  // Pipes with the fuel run around her before the ring.
  for (const [r, z, kind] of [[47.9,24.9,bright],[48.3,-6.4,titanium]]) tube(Array.from({ length:97 }, (_, i) => { const a = i*tau/96; return [r*Math.cos(a), r*Math.sin(a), z+.25*Math.sin(9*a)]; }), .7, kind, 8);
}

// Between the hub and the dish: tanks, and the rods that carry it.
function neck(shop) {
  const { tube, lathe, detail, rivet } = shop;
  around(6, (c, s, i) => {
    const at = [31*c, 31*s, 36.4], ball = Array.from({ length:15 }, (_, k) => { const a = Math.PI*(k/14-.5); return [8.2*Math.sin(a), Math.max(.001, 8.2*Math.cos(a)), i%2 ? titanium : silver]; });
    lathe(at, aft, ball, { sides:36, smooth:true }); lathe(at, aft, [[-.9,8.1], [-.9,8.7,bright], [.9,8.7,bright], [.9,8.1,bright]], { sides:36, round:.2 });
    tube(curve([[at[0],at[1],28.4],[at[0]*1.18,at[1]*1.18,28.8],[at[0]*1.36,at[1]*1.36,27.8],[47.6*c,47.6*s,25]], 6), .6, bright, 8);
  }, tau/12);
  // The rods meet in pairs behind the dish.
  around(12, (c, s, i, a) => { for (const e of [-1,1]) tube([[45*Math.cos(a),45*Math.sin(a),27.6],[49*Math.cos(a+e*tau/24),49*Math.sin(a+e*tau/24),54.2]], .95, i%2 ? metal : graphite, 10); lathe([45*c,45*s,26.4], aft, [[0,2.2], [2.4,2,metal], [2.6,0,metal]], { sides:18, round:.2 }); });
  // Around the rim of the dish: clamps, and a lip.
  around(48, (c, s) => shop.beam([58.6*c,58.6*s,62.6], [61.8*c,61.8*s,62.6], 1.7, 2.8, metal, aft, .25));
  // In the dish: two rings where its panels meet, and rivets along them.
  for (const r of [28,44]) { const z = 45+(r/59)**2*19-.75; lathe([0,0,0], aft, [[z-.1,r-.55], [z+.2,r-.5,metal], [z+.5,r+.5,metal], [z+.2,r+.55,metal]], { sides:96, round:.1 }); detail(() => around(48, (c, s) => { for (const off of [-1.7,1.7]) rivet([(r+off)*c,(r+off)*s,45+((r+off)/59)**2*19-1], aft, .5, bright); }, tau/96)); }
  // The horn in its middle, with four smaller ones, and the pipe that leads the waves up one of the legs.
  lathe([0,0,0], aft, [[46,2.2], [46.6,3,titanium], [54,5.2,titanium], [54.6,5.2,bright], [54.4,4.6,black], [47,2,black], [47,0,black]], { sides:36, round:.15 });
  around(4, (c, s) => lathe([8.4*c,8.4*s,0], aft, [[45.6,1], [46.4,1.3,metal], [51,2.5,metal], [51.4,2.5,bright], [51.2,2,black], [46.8,1,black], [46.8,0,black]], { sides:20, round:.1 }), tau/8);
  tube(curve([[58.4,2.4,60],[56,2.4,63.6],[33,2.2,76],[9,1.8,90.4]], 8), .8, orange, 8);
  // Threads that steady the legs.
  around(3, (c, s, i, a) => { const p = (b, t) => [57*Math.cos(b)*(1-t)+8.4*Math.cos(b)*t, 57*Math.sin(b)*(1-t)+8.4*Math.sin(b)*t, 62.6+27.4*t]; tube([p(a, .55), p(a+tau/3, .55)], .35, bright, 6); });
  // The mirror at the end of the legs has ribs behind it.
  around(8, (c, s) => shop.beam([3.6*c,3.6*s,97.4], [8.8*c,8.8*s,91.4], .8, 1.4, metal, aft, .15));
}

// Beside the thrusters, small ones in fours, and the girders that carry the wings.
function reach(shop) {
  const { lathe, box, tube, detail, screw } = shop;
  for (const [x, y] of nozzles) {
    const at = [x*1.13, y*1.13, 6]; box(...at, 7, 7, 8, enamel, .8);
    for (const [u, v] of [[1,0],[0,1]]) { const way = [u*Math.sign(x), v*Math.sign(y), 0]; lathe(at.map((q, k) => q+way[k]*3.4), way, [[0,1.2], [1.4,1.2,metal], [1.8,1,titanium], [5,2.3,titanium], [5.3,2.2,bright], [5.1,1.9,black], [2.4,.7,black], [2.4,0,black]], { sides:24, round:.1 }); }
    detail(() => { for (const u of [-2.4,2.4]) for (const v of [-2.4,2.4]) screw([at[0]+u,at[1]+v,10], aft, .55, screws, u); });
  }
  for (const side of [-1,1]) {
    lattice(shop, [side*50,0,-24], [side*93,0,-26], [0,0,1], 8, 7, 6, .8, metal);
    for (const up of [-1,1]) { tube([[side*49,up*20,-34],[side*92,up*52,-34]], 1.25, graphite, 12); tube([[side*60,up*28.4,-34],[side*92,up*6,-34]], .8, bright, 10); for (const [p, q] of [[49,20],[92,52]]) box(side*p, up*q, -34, 5, 5, 5, titanium, .6); }
    // The motor that turns the wing to the star.
    lathe([side*51,0,-35], [side,0,0], [[-4,11], [0,11,metal], [0,9.6,graphite], [6,9.6,graphite], [6,8.6,orange], [7.4,8.6,orange], [7.4,7,metal], [9,7,metal]], { sides:40, round:.35 });
    detail(() => around(12, (c, s) => screw([side*51,10.2*c,-35+10.2*s], [side,0,0], .55, screws)));
  }
  // The mast: guys, a bracket with a whip, and a horn that looks back.
  for (const [x, z] of [[-9,-28],[9,-28],[-9,-10],[9,-10]]) tube([[x,64.5,z],[0,95,-19]], .35, bright, 6);
  lathe([0,84,-16.6], aft, [[0,1.4], [1.6,1.5,metal], [6.4,3.6,metal], [6.9,3.6,bright], [6.6,3,black], [2,1.2,black], [2,0,black]], { sides:28, round:.12 });
}

const wings = Object.fromEntries([['L', -1], ['R', 1]].flatMap(([name, side]) => [0,1,2].map(i => [`leaf${name}${i}`, shop => leaf(shop, side, i)])));
/** Her parts, as `launchSet` of buoy-parts.mjs gives them, in the order in which they are built. */
export const fineBuoy = () => [...launchSet().filter(([name]) => name === 'hub'), ...[boxes, neck, reach].map(build => ['hub', build]), ...launchSet().filter(([name]) => name === 'lid'), ...Object.entries(wings)];

// Her light: grafted onto that of launch-shader.mjs.
const grafted = (source, grafts) => grafts.reduce((text, [at, into]) => { if (text.split(at).length !== 2) throw new Error(`buoy-fine: "${at.slice(0, 40)}" is not once in the light of the launch`); return text.replace(at, () => into); }, source);
export const fineFragment = grafted(launchFragment, [
  ['uniform float decked;', 'uniform float decked;\nuniform float before, under; // the star behind her, and the open mirrors under her'],
  ['if (material == foil) {\n      // Foil over', `if (material == ${tiles}) {
      // Small mirrors of quartz over silver, in rows, each a hair aslant.
      vec2 tile = st.xy/vec2(4.4,4.4), wide = max(fwidth(tile),vec2(1e-4)), q = abs(fract(tile)-.5), inside = clamp((.455-q)/wide+.5,0.,1.);
      float own = fract(sin(dot(floor(tile),vec2(12.99,78.23)))*4375.85), share = mix(inside.x*inside.y,.83,smoothstep(.3,.9,max(wide.x,wide.y)));
      n = bent(n,.09*(vec2(own,fract(own*7.13))-.5));
      body = mix(vec3(.10,.095,.09),vec3(.60,.64,.70)*(.80+.34*own),share); tint = vec3(.92,.96,1.); mirror = .55*share; grazing = .4; shine = .5; rough = .16;
    } else if (material == ${silver}) {
      vec4 fold = texture(crinkle,st.xy/31.); vec2 crease = 2.*fold.rg-1.; n = bent(n,crease*.9);
      rough = sqrt(.03+.6*max(0.,fold.a-dot(crease,crease))); body = vec3(.30,.31,.34)*(.75+.4*fold.b); tint = vec3(.92,.94,1.); mirror = .80; grazing = .2; shine = .8;
    } else if (material == foil) {
      // Foil over`],
  // From where we stand the wires between the cells are what one sees of them.
  ['vec2 inside = clamp((.482-q)/width+.5,0.,1.);', 'vec2 inside = clamp((.452-q)/width+.5,0.,1.);'],
  ['body = mix(vec3(.16,.085,.03),vec3(.014,.036,.115)*(.75+.6*tone)+vec3(.20,.21,.23)*max(bars,.22*fingers),share);', 'body = mix(vec3(.50,.47,.42),vec3(.018,.048,.165)*(.80+.42*tone)+vec3(.20,.21,.24)*max(bars*.55,.22*fingers),share);'],
  ['  float ndl = max(0.,dot(n,sun))*visibility;', `  // The night over her is cool and comes from our side. The open mirrors under her throw warm light into her shade.
  vec3 toUs = normalize(view+vec3(0.,.55,0.)+.35*basis[0]); float ours = max(0.,dot(n,toUs));
  fill += (vec3(.19,.26,.45)*ours*ours+vec3(.04,.06,.11))*open*(1.-.12*before);
  fill += under*mix(vec3(1.05,.48,.13),vec3(.62,.26,.065),before)*pow(.5+.5*dot(n,normalize(sun-.5*view)),2.)*open;
  float ndl = max(0.,dot(n,sun))*visibility;`],
  ['  color = vec4(min(rgb', `  // The star behind her burns along every edge that bends away from us and lies free before it. So the line is as wide as the edge is round.
  float skims = pow(1.-facing,5.)*smoothstep(-.25,.25,dot(n,sun))*mix(.35,1.,visibility);
  rgb += before*vec3(14.,6.6,1.7)*skims*open;
  color = vec4(min(rgb`],
]);

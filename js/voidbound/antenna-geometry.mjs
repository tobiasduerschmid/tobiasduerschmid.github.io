import { between, chance, cross, curve, kinds, meshwork, mix, plus, unit } from './antenna-mesh.mjs';
import { axis, bitten, hole, onBowl, outOf, placed, right, sheet, up, wide } from './antenna-shape.mjs';

// The parts of the torn main antenna: the bowl, a sandwich of two sheets with a honeycomb
// between them, the fork that carries it, the receiver on its struts, and the cables.

const tau = 2*Math.PI;
// Smooth noise over the plane. It is asked for so often that its numbers come from a table.
const table = Float32Array.from({ length:1024 }, (_, k) => chance(k));
function rolling(x, y, seed) {
  const i = Math.floor(x), j = Math.floor(y), u = x-i, v = y-j, s = u*u*(3-2*u), t = v*v*(3-2*v), at = i*37+j*211+seed*97;
  const a = table[at&1023], b = table[at+37&1023], c = table[at+211&1023], d = table[at+248&1023], low = a+(b-a)*s;
  return low+(c+(d-c)*s-low)*t-.5;
}
const dented = (x, y) => .16*rolling(x*.8, y*.8, 5)+.07*rolling(x*2.3, y*2.3, 6);

const thick = .42; // the whole sandwich
const front = sheet({ root:5.15, petal:[.2,2.0], curl:[-1.5,.9], crack:1.0, seed:20, loose:1.5 });
const core = sheet({ root:4.6, petal:[.05,.75], curl:[.05,.2], crack:0, seed:220, recede:-.35 });
const back = sheet({ root:4.5, petal:[.8,2.7], curl:[.65,1.55], crack:1.1, seed:420, recede:-.25 });

// Rays from the hole to the rim. The rows between them lie closest at the tear, where the metal bends.
const near = [0,.004,.010,.018,.028,.040,.055,.073,.094,.119,.148,.182,.22,.265,.315], far = [.39,.48,.58,.69,.80,.90,.96,1];
function skin(shop, kind, edges, { lift, open = 1, whole = true }) {
  const rows = whole ? [...near, ...far] : near.filter((_, i) => i%2 === 0);
  // Farther out the metal is smooth, except where the rim is bitten.
  const columns = edges.map((_, j) => j).filter(j => j%5 === 0 || edges[j].lost > .001);
  shop.surface(rows.length, edges.length, kind, (i, j) => {
    const { cos, sin, ends, bend, curl, rim } = edges[j], r = ends+(rim-ends)*rows[i];
    // Past its bend the metal follows an arc, back and away from the blow.
    const past = Math.max(0, bend-r), turned = past*curl, across = past ? bend-Math.sin(turned)/curl : r, down = past ? (1-Math.cos(turned))/curl : 0;
    const x = hole[0]+cos*across, y = hole[1]+sin*across, lost = bitten(Math.atan2(y, x));
    const free = Math.max(0, 1-(rim-r)/2.4)*Math.min(1, 1.6*lost), torn = Math.min(r-ends, lost > .02 ? rim-r : 9);
    const dent = torn < 7 ? dented(x, y)*Math.exp(-torn/1.9) : 0;
    return { at:onBowl(x, y, lift-down+dent-1.15*free*free*(.6+.8*chance(Math.floor(j/37)))),
      s:hole[0]+cos*r, t:hole[1]+sin*r, tear:torn, open };
  }, { closed:true, thin:whole ? { row:near.length-1, columns } : undefined });
}

// The cut edge of a sheet: a thin bright line of bare metal.
function rimOf(shop, edges, lift, deep, kind, outer) {
  shop.surface(2, edges.length, kind, (i, j) => {
    const { cos, sin, ends, bend, curl, rim } = edges[j], r = outer ? rim : ends;
    const past = Math.max(0, bend-r), turned = past*curl, across = past ? bend-Math.sin(turned)/curl : r, down = past ? (1-Math.cos(turned))/curl : 0;
    const x = hole[0]+cos*across, y = hole[1]+sin*across, lost = bitten(Math.atan2(y, x)), free = outer ? Math.min(1, 1.6*lost) : 0;
    const dent = dented(x, y);
    return { at:onBowl(x, y, lift-down+dent-i*deep-1.15*free*free*(.6+.8*chance(Math.floor(j/37)))), s:j*.03, t:i*deep, tear:0, open:.8 };
  }, { closed:true, flip:outer });
}

function bowl(shop) {
  const around = (shape, rays) => Array.from({ length:rays }, (_, j) => shape(j*tau/rays));
  const face = around(front, 1260), comb = around(core, 720), rear = around(back, 840);
  skin(shop, kinds.painted, face, { lift:0 });
  rimOf(shop, face, 0, .055, kinds.torn, false);
  // The honeycomb shows where the front sheet is gone. It is crushed there, and never quite level.
  skin(shop, kinds.comb, comb, { lift:-.075, whole:false, open:.75 });
  rimOf(shop, comb, -.075, thick-.1, kinds.comb, false);
  skin(shop, kinds.primer, rear, { lift:-thick, open:.55 });
  rimOf(shop, rear, -thick, .05, kinds.torn, false);
  rimOf(shop, comb, -.05, thick, kinds.comb, true);
}

// The rolled rim. Where the rock took a piece of it, both ends stand open and bent.
function rim(shop) {
  const all = 420, whole = Array.from({ length:all }, (_, i) => -.40+(i+.5)*tau/all).filter(a => bitten(a) < .12);
  const start = whole[0], end = whole.at(-1);
  const way = Array.from({ length:260 }, (_, i) => {
    const share = i/259, a = mix(start-.02, end+.02, share), near = Math.max(0, 1-Math.min(share, 1-share)*18), out = wide+.12+.55*near*near*(share < .5 ? 1 : -.5);
    return onBowl(out*Math.cos(a), out*Math.sin(a), -.18-.9*near*near);
  });
  shop.tube(way, share => .36*(1-.25*Math.max(0, 1-Math.min(share, 1-share)*90)), kinds.enamel, { sides:22, ragged:.5, seed:3 });
  // Sleeves where its pieces were joined.
  for (let k=0; k<12; k++) {
    const i = Math.round(12+k*21.4), pair = way.slice(i, i+4);
    if (pair.length === 4) shop.tube(pair, .43, kinds.machined, { sides:22, cap:true });
  }
}

// Ribs and a ring behind the bowl. At the hole the ribs end in the air.
function ribs(shop) {
  for (let k=0; k<13; k++) {
    const a = k*tau/13+.1, c = Math.cos(a), s = Math.sin(a);
    const x = hole[0]+5.6*c, y = hole[1]+5.6*s, short = .9+1.5*chance(k+60), bend = 1.1*(chance(k+70)-.3);
    const far = Math.atan2(y, x), out = bitten(far) > .1 ? 9.6 : 12.9;
    const marks = [[x-c*short-.5*s*bend, y-s*short+.5*c*bend, -1.75-bend], [x-c*.2, y-s*.2, -1.15], [x+.5*(out*Math.cos(far)-x), y+.5*(out*Math.sin(far)-y), -1.0],
      [out*Math.cos(far), out*Math.sin(far), -.75]];
    shop.tube(curve(marks.map(([u, v, z]) => onBowl(u, v, z)), 8).reverse(), share => .17*(1+.25*Math.max(0, share*14-13)), kinds.enamel, { sides:12, ragged:.45, seed:k*9,
      open:.5 });
  }
  shop.tube(Array.from({ length:121 }, (_, i) => { const a = i*tau/120; return onBowl(9.7*Math.cos(a), 9.7*Math.sin(a), -1.3); }), .24, kinds.enamel, { sides:12, open:.4 });
}

const pins = 2.7, armOut = 15.55; // how far the pins lie before the middle of the bowl, and beside it

// One arm of the fork: two flanges with a web between them, stiffened by ribs.
function arm(shop, side) {
  // Straight beams with a round corner between them.
  const low = -18.2, round = 5.2, marks = [[0,low],[3,low],[6.5,low],[armOut-round,low]];
  for (let k=1; k<8; k++) { const a = k*tau/32; marks.push([armOut-round+round*Math.sin(a), low+round-round*Math.cos(a)]); }
  for (let y=low+round; y<=.01; y+=(-low-round)/5) marks.push([armOut,y]);
  const way = curve(marks.map(([x, y]) => placed(side*x, y, pins)), 3), { frames } = shop;
  const rows = frames(way).map((row, i) => { const out = unit(cross(row.along, axis)); return { ...row, out:out.map(v => v*(side < 0 ? 1 : 1)), share:i/(way.length-1) }; });
  const outline = share => { const w = mix(1.15, .70, share), h = mix(1.25, .68, share); return { w, h }; };
  // The section, around: across the plane of the fork, and along the axis of the bowl.
  const f = .16, b = .05, web = .10;
  const section = ({ w, h }) => [[w-b,-h],[w,-h+b],[w,-h+f-b],[w-b,-h+f],[web+.12,-h+f],[web,-h+f+.12],[web,h-f-.12],[web+.12,h-f],[w-b,h-f],[w,h-f+b],[w,h-b],[w-b,h]];
  const whole = size => { const half = section(size); return [...half, ...half.map(([u, v]) => [-u, -v])]; };
  const n = whole(outline(0)).length;
  // Each side of the section is a strip of its own, so that its edges stay crisp.
  for (let k=0; k<n; k++) shop.surface(rows.length, 2, kinds.machined, (i, j) => {
    const { at, out, share } = rows[i], [u, v] = whole(outline(share))[(k+j)%n];
    return { at:plus(plus(at, out, v), axis, u), s:j*.5+k, t:i*.62, tear:9, open:(k%12) > 3 && (k%12) < 8 ? .6 : 1 };
  }, { flip:true });
  for (let i=6; i<rows.length-5; i+=3) {
    const { at, along, out, share } = rows[i], { w, h } = outline(share);
    for (const face of [-1, 1]) shop.block(plus(at, axis, face*(w+web)/2), [along.map(v => v*.07), out.map(v => v*(h-f)), axis.map(v => v*(w-web)/2)], kinds.machined, .03, .7);
    for (const face of [-1, 1]) for (const edge of [-1, 1]) shop.bolt(plus(plus(plus(at, axis, face*.62*w), out, edge*(h-.005)), along, .55), out.map(v => v*edge), .13, i);
  }
  // The bearing: a turned housing with a ring of bolts, and the pin that the bowl turns on.
  const centre = placed(side*armOut, 0, pins), inward = right.map(v => -side*v), m = kinds.machined;
  for (const [origin, way] of [[centre, inward], [centre, inward.map(v => -v)]]) {
    shop.lathe(origin, way, [[-.2,2.05,m],[.95,2.05,m],[1.05,1.95,m],[1.05,1.32,m],[.9,1.25,kinds.dark],[.9,1.05,kinds.dark],[1.2,1.0,kinds.bolt],[1.25,.93,m],[1.25,.3,m],[1.1,.24,kinds.dark],[1.1,0,kinds.dark]], { sides:72 });
    for (let j=0; j<12; j++) { const a = (j+.5)*tau/12; shop.bolt(plus(plus(plus(origin, up, 1.64*Math.cos(a)), axis, 1.64*Math.sin(a)), way, 1.05), way, .15, a); }
  }
  // The housing faces the bowl's axis as well: a cover with its own bolts.
  shop.lathe(placed(side*armOut, 0, pins-.4), axis, [[0,1.5,m],[1.75,1.5,m],[1.83,1.42,m],[1.83,.95,m],[1.7,.9,kinds.dark],[1.7,.62,kinds.dark],[1.95,.56,m],[1.98,0,m]],
    { sides:60 });
  for (let j=0; j<8; j++) { const a = (j+.5)*tau/8; shop.bolt(placed(side*armOut+1.18*Math.cos(a), 1.18*Math.sin(a), pins+1.43), axis, .13, a); }
  // From the pin to the ring behind the bowl.
  for (const y of [-1.9, 1.9]) shop.tube([placed(side*(armOut-1.3), .4*y, pins), placed(side*11.6, y, 1.9), onBowl(side*9.7, 1.5*y, -1.3)], .3, kinds.enamel, { sides:14, open:.7 });
}

function base(shop) {
  const m = kinds.machined, foot = placed(0, -18.2, pins), down = up.map(v => -v);
  shop.lathe([0,0,0], [0,1,0], [[-.4,4.2,m],[.35,4.2,m],[.5,4.05,m],[.5,3.1,m],[.8,2.9,m],[1.5,2.6,m],[1.6,2.45,m],[1.6,0,m]], { sides:80 });
  for (let j=0; j<20; j++) { const a = j*tau/20; shop.bolt([3.55*Math.cos(a), .5, 3.55*Math.sin(a)], [0,1,0], .2, a); }
  shop.lathe(plus(foot, up, 1.5), down, [[0,0,m],[0,1.9,m],[.1,2.0,m],[2.9,2.0,m],[3.0,1.9,m],[3.0,1.75,m],[3.3,1.7,kinds.dark],[3.3,1.5,kinds.dark]], { sides:72 });
  for (let j=0; j<12; j++) { const a = j*tau/12; shop.bolt(plus(plus(plus(foot, up, 1.5), right, 1.55*Math.cos(a)), axis, 1.55*Math.sin(a)), up, .17, a); }
  shop.tube(curve([plus(foot, down, 1.4), plus(foot, down, 2.6), [1.2,1.9,-1.4], [0,.8,0]], 8), 1.45, kinds.enamel, { sides:40 });
}

// The receiver and its struts. The third strut broke, and the other two swung it aside.
const feet = [[-1.0,-11.5],[11.2,2.3]];
const swung = [9.9,-9.3,7.2];
const strutTop = 1.0;
function receiver(shop) {
  const m = kinds.machined, spot = placed(...swung);
  // It looked into the bowl. Now it looks past it, half towards the camera.
  const looks = unit(plus(plus(right.map(v => -.60*v), up, .52), axis, .60)), side = unit(cross(looks, up)), over = cross(side, looks);
  const at = (z, r = 0, a = 0) => plus(plus(plus(spot, looks, z), side, r*Math.cos(a)), over, r*Math.sin(a));
  shop.lathe(spot, looks, [[-2.5,0,m],[-2.5,.62,m],[-2.42,.7,m],[-2.2,.7,m],[-2.2,.92,kinds.foil],[-.55,.92,kinds.foil],[-.55,1.16,m],[-.48,1.22,m],[-.18,1.22,m],[-.1,1.16,m],[-.1,.62,m],[.35,.6,m],[.42,.72,m]], { sides:72 });
  // The horn: rings that step outwards, and the same steps inside.
  const steps = [];
  for (let k=0; k<8; k++) { const r = .62+.085*k, z = .42+.17*k; steps.push([z,r+.1,m],[z+.085,r+.1,m],[z+.085,r,m],[z+.17,r+.03,m]); }
  shop.lathe(spot, looks, [...steps, [1.80,1.36,m],[1.90,1.40,m],[1.97,1.36,m],[1.97,1.22,m]], { sides:72 });
  const inside = [];
  for (let k=0; k<9; k++) { const r = 1.2-.09*k, z = 1.95-.16*k; inside.push([z,r,m],[z-.10,r-.01,m],[z-.10,r-.07,kinds.dark],[z-.16,r-.075,kinds.dark]); }
  shop.lathe(spot, looks, [...inside, [.4,0,kinds.dark]], { sides:60, open:.4 });
  for (let j=0; j<16; j++) shop.bolt(at(-.1, 1.02, j*tau/16), looks, .062, j);
  // Straps around its blanket, and the plugs at its back.
  for (const z of [-1.95,-1.35,-.8]) shop.lathe(spot, looks, [[z,.925,m],[z,.955,m],[z+.09,.955,m],[z+.09,.925,m]], { sides:60 });
  for (let j=0; j<4; j++) { const a = .5+j*tau/4; shop.lathe(at(-2.5, .36, a), looks,
    [[-.42,0,kinds.dark],[-.42,.12,kinds.bolt],[-.12,.12,kinds.bolt],[-.12,.16,m],[0,.16,m]], { sides:18 }); }
  function strut(foot, joint) {
    const end = onBowl(...foot, .55), top = joint;
    const along = unit(plus(top, end, -1)), a = plus(end, along, .55), b = plus(top, along, -.45);
    shop.tube([a, plus(a, along, .01), ...[.25,.5,.75].map(t => plus(a, plus(b, a, -1), t)), b], .20, kinds.enamel, { sides:24 });
    for (const [p, turn] of [[a, 1], [b, -1]]) shop.lathe(p, along.map(v => v*turn),
      [[-.55,.0,m],[-.55,.15,m],[-.12,.15,m],[-.04,.26,m],[.42,.26,m],[.46,.22,m],[.46,.2,m]], { sides:24 });
    // The foot: a plate with four bolts, and a pin through two ears.
    const out = outOf(...foot), s = unit(cross(out, up)), t = cross(out, s), low = onBowl(...foot, .07);
    shop.block(low, [s.map(v => v*.62), t.map(v => v*.62), out.map(v => v*.09)], m, .04);
    for (const u of [-1, 1]) for (const v of [-1, 1]) shop.bolt(plus(plus(plus(low, s, .42*u), t, .42*v), out, .09), out, .09, u+v);
    const pin = unit(cross(along, out)), lift = plus(low, out, .42);
    for (const u of [-1, 1]) shop.block(plus(lift, pin, .24*u), [cross(pin, out).map(v => v*.25), out.map(v => v*.36), pin.map(v => v*.06)], m, .03);
    shop.lathe(plus(end, pin, -.42), pin, [[0,0,kinds.bolt],[0,.13,kinds.bolt],[.84,.13,kinds.bolt],[.84,0,kinds.bolt]], { sides:20 });
  }
  strut(feet[0], at(-.33, strutTop, 3.4));
  strut(feet[1], at(-.33, strutTop, 1.1));
  // What is left of the third: a stub on the bowl and one on the receiver, both split open.
  const stub = [-11.4,1.0], end = onBowl(...stub, .35), lean = unit(plus(plus(axis, right, .95), up, .15));
  shop.tube(curve([end, plus(end, lean, 1.1), plus(plus(end, lean, 2.0), up, .18), plus(plus(end, lean, 2.7), up, .75)], 7), share => .2*(1-.22*between(.6, .85,
    share)+.22*between(.88, 1, share)), kinds.enamel, { sides:44, ragged:.42, seed:5 });
  const out = outOf(...stub), s = unit(cross(out, up)), t = cross(out, s), low = onBowl(...stub, .07);
  shop.block(low, [s.map(v => v*.62), t.map(v => v*.62), out.map(v => v*.09)], m, .04);
  for (const u of [-1, 1]) for (const v of [-1, 1]) shop.bolt(plus(plus(plus(low, s, .42*u), t, .42*v), out, .09), out, .09, u+v);
  const joint = at(-.33, 1.1, 5.4), away = unit(plus(joint, at(-.33), -1));
  shop.tube(curve([joint, plus(joint, away, .9), plus(plus(joint, away, 1.7), axis, .3), plus(plus(joint, away, 2.2), axis, .95)], 7), share => .2*(1-.22*between(.6, .85,
    share)+.22*between(.88, 1, share)), kinds.enamel, { sides:44, ragged:.42, seed:8 });
  shop.lathe(joint, away, [[-.1,.27,m],[.4,.27,m],[.44,.22,m],[.44,.2,m]], { sides:24 });
}

const jackets = [kinds.white, kinds.red, kinds.rubber, kinds.blue, kinds.white, kinds.yellow, kinds.rubber, kinds.white];
// A torn harness: a bundle in clamps along a way, whose wires then part, each with a bare end.
// Nothing pulls on them out here, so each keeps the bend that the blow gave it.
function harness(shop, marks, { wires, spread, length, radius = .062, seed, clamps = 2 }) {
  const way = curve(marks, 7), rows = shop.frames(way), last = rows.at(-1), total = way.length-1;
  for (let k=0; k<clamps; k++) {
    const { at, along } = rows[Math.round((k+.6)*total/(clamps+.5))], w = radius*(1.25+Math.sqrt(wires));
    shop.lathe(at, along, [[-.13,w,kinds.machined],[-.13,w+.07,kinds.machined],[.13,w+.07,kinds.machined],[.13,w,kinds.machined]], { sides:28 });
  }
  for (let k=0; k<wires; k++) {
    // Sunflower order packs them round. They wind about each other a little.
    const r = radius*1.08*Math.sqrt(k+.2)*1.05, a = k*2.39996, own = seed+k*13.7;
    const bundled = rows.map(({ at, side, over }, i) => { const b = a+1.4*i/total; return plus(plus(at, side, r*Math.cos(b)), over, r*Math.sin(b)); });
    const out = plus(last.side.map(v => v*Math.cos(a+1.4)), last.over, Math.sin(a+1.4)), long = length*(.45+.75*chance(own));
    const lean = .25+.75*chance(own+1), twist = unit(plus(cross(last.along, out), out, .8*(chance(own+2)-.5)));
    const tip = bundled.at(-1), marksOut = [bundled.at(-1), ...[.25,.55,.8,1].map(t => plus(plus(plus(tip, last.along, long*t*(1-.35*t*lean)), out, spread*lean*t**1.5),
      twist, spread*.8*(chance(own+3)-.5)*Math.sin(3*t+chance(own+4))*t))];
    const loose = curve(marksOut, 5).slice(1), whole = [...bundled, ...loose], held = bundled.length/whole.length;
    const thin = radius*(.72+.4*chance(own+5)), free = share => Math.max(0, (share-held)/(1-held));
    shop.tube(whole, thin, jackets[(k+Math.floor(seed))%jackets.length], { sides:7, free, open:.85 });
    // The bare strands fan out of the jacket.
    const end = whole.at(-1), along = unit(plus(end, whole.at(-2), -1)), s = unit(cross(along, [.3,1,.2])), t = cross(along, s);
    for (let q=0; q<7; q++) {
      const b = q*tau/6, w = q ? thin*.55 : 0, fan = q ? .10+.16*chance(own+q) : .03, reach = .28+.3*chance(own+q+20);
      const from = plus(plus(end, s, w*Math.cos(b)), t, w*Math.sin(b)), out = plus(s.map(v => v*Math.cos(b)), t, Math.sin(b));
      shop.tube([plus(from, along, -.06), plus(plus(from, along, reach*.5), out, fan*.3), plus(plus(from, along, reach), out, fan)], thin*.24, kinds.copper, { sides:4,
        free:() => 1 });
    }
  }
}

function cables(shop) {
  // Behind the bowl it ran to the middle. It came out through the hole at its lower edge.
  const inHole = (a, r, z) => { const x = hole[0]+r*Math.cos(a), y = hole[1]+r*Math.sin(a); return onBowl(x, y, z); };
  harness(shop, [inHole(4.35,8,-1.6), inHole(4.4,6,-1.5), inHole(4.45,4.6,-1.2), inHole(4.4,3.9,-.2)], { wires:12, spread:1.5, length:2.6, seed:31, clamps:2 });
  // Along the right arm of the fork to the bite, and out into the open.
  harness(shop, [placed(1.2,-18.2,3.45), placed(9.6,-18.2,3.4), placed(12.34,-17.8,3.4), placed(14.03,-16.68,3.4), placed(15.15,-15.0,3.4), placed(15.55,-11.6,3.5),
    placed(15.1,-8.2,4.1), placed(13.9,-6.4,4.8), placed(12.7,-5.4,5.3)], { wires:12, spread:2.1, length:3.6, seed:52, clamps:7 });
  // Up the left arm, still whole.
  const left = [[-1.2,-18.2],[-9.6,-18.2],[-12.34,-17.8],[-14.03,-16.68],[-15.15,-15.0],[-15.55,-12.4],[-15.5,-6],[-15.4,-2.9],[-14.2,-1.9],[-12.4,-1.5]].map(([x, y],
    i) => placed(x, y, pins+[.75,.72,.70,.68,.66,.62,.58,.85,1.6,.6][i]));
  const way = curve(left, 10), rows = shop.frames(way);
  for (let k=0; k<5; k++) { const a = k*tau/5; shop.tube(rows.map(({ at, side, over }, i) => plus(plus(at, side, .13*Math.cos(a+.05*i)), over, .13*Math.sin(a+.05*i))),
    .09, [kinds.rubber,kinds.white,kinds.rubber,kinds.red,kinds.rubber][k], { sides:10, free:() => 0 }); }
  for (let i=6; i<rows.length-6; i+=9) shop.lathe(rows[i].at, rows[i].along,
    [[-.12,.22,kinds.machined],[-.12,.28,kinds.machined],[.12,.28,kinds.machined],[.12,.22,kinds.machined]], { sides:28 });
  // The receiver's own lead, torn off where the third strut broke.
  const spot = placed(...swung);
  harness(shop, [plus(plus(spot, right, 1.0), up, -.9), plus(plus(plus(spot, right, 1.9), up, -1.5), axis, .2), plus(plus(plus(spot, right, 2.6), up, -1.2), axis, .7)],
    { wires:7, spread:1.0, length:2.0, seed:77, clamps:1, radius:.055 });
}

// A torn piece of the skin that still carries its part of the painting. Its middle is its origin.
export const shardFrom = [2.0,-1.4]; // where in the painting it was
function shard(shop) {
  const rays = 360, broad = a => Math.min(3.3, 1/Math.max(...[[.35,1.75],[1.75,1.15],[2.75,2.1],[3.95,1.2],[5.05,1.55]].map(([b, far]) => Math.cos(a-b)/far)));
  const edge = Array.from({ length:rays }, (_, j) => broad(j*tau/rays)+.42*(table[Math.floor(j/23)+300]-.5)+.20*(table[Math.floor(j/7)+400]-.5)+.09*(table[j+500]-.5));
  const warp = (x, y) => .085*x*x-.05*x*y+.12*rolling(x*1.3+9, y*1.3+9, 8);
  const sheetAt = (lift, inset, seed) => (share, j) => {
    const a = j*tau/rays, r = Math.max(.05, edge[j]-inset*(.25+3.4*(.5+rolling(3*Math.cos(a)+9, 3*Math.sin(a)+9, seed))**3))*share, x = r*Math.cos(a), y = r*Math.sin(a);
    return { at:[x, y, lift+warp(x, y)], s:shardFrom[0]+x, t:shardFrom[1]+y, tear:Math.max(0, 2.2*(broad(a)-.1-r)) };
  };
  const face = sheetAt(0, .42, 1), comb = sheetAt(-.075, 0, 2), low = sheetAt(-thick, -.12, 3);
  // The frame of the bowl is a left-handed one, that of the shard as well.
  shop.surface(9, rays, kinds.painted, (i, j) => face((i/8)**.7, j), { closed:true });
  shop.surface(2, rays, kinds.torn, (i, j) => { const p = face(1, j); p.at[2] -= .055*(1-i); return p; }, { closed:true });
  shop.surface(5, rays, kinds.comb, (i, j) => comb(.6+.1*i, j), { closed:true });
  shop.surface(2, rays, kinds.comb, (i, j) => { const p = comb(1, j); p.at[2] -= i*(thick-.1); return p; }, { closed:true });
  shop.surface(4, rays, kinds.primer, (i, j) => low((i/3)**.7, j), { closed:true });
}

let built;
/** How far the hole reaches at an angle about its middle, where nothing but sky is left. */
export function clearTo(a) {
  const { ends, bend, curl } = back(a), past = Math.max(0, bend-ends);
  return bend-Math.sin(past*curl)/curl;
}

/** The corners and faces of all parts, and which of the faces belong to the bowl and to the shard. */
export function antennaParts() {
  if (built) return built;
  const shop = meshwork(), ranges = {};
  for (const [name, parts] of Object.entries({ bowl:[bowl, rim, ribs, shop => arm(shop, -1), shop => arm(shop, 1), base, receiver, cables], shard:[shard] })) {
    const from = shop.size();
    for (const part of parts) part(shop);
    ranges[name] = [from, shop.size()-from];
  }
  return built = { ...shop.finish(), ranges };
}

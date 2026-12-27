import { arch, arms, bell, box, cut, disc, dome, line, moved, oval, ring, stem, swimmer, train, wave, way } from './library-valley-pencil.mjs';

// The large pictures that go over a whole row of monoliths and over the gaps between them: the builders in their sea, their forests and towns, the sky as they saw it. Each is a list of shapes, in
// kilometres along the row and up. Left and right it goes on where it began, so a row can begin anywhere in it.

/** So far a scene goes along a row, and so far up, in kilometres; and how many points it has. */
export const sceneCovers = [9.36, 1.04], sceneSize = [1536, 168];
const [long] = sceneCovers, turn = 2*Math.PI, whole = times => turn*times/long;
const chance = (a, b) => { const x = Math.sin(a*127.1+b*311.7+7.3)*43758.5453; return x-Math.floor(x); };
const each = (many, make) => Array.from({ length:many }, (_, i) => make(i)).flat();
const rays = ([x, y], many, from, to, wide, begins = 0, share = 1) => each(many, i => { const a = begins+share*turn*i/many, c = Math.cos(a), s = Math.sin(a); return line([x+from*c, y+from*s], [x+to*c, y+to*s], wide); });

const sea = (gone, strong = 1, many = 6, wide = .0054) => each(many, i => cut(wave({ y:.235+.125*i, high:.020*strong, often:whole(5), from:1.9*i+.9*gone, more:.010*strong, moreOften:whole(11), moreFrom:-2.7*i-.8*gone, wide })));
/** Water weed: a stem that sways, with leaves to both sides. */
function plant(x, tall, seed, wide = 1) {
  const sways = .055, turned = 2*seed, soft = v => { const t = Math.min(1, Math.max(0, v)); return t*t*(3-2*t); }, at = y => x+sways*Math.sin(8*y+turned)*soft((y-.2)/.4), leaves = Math.floor((tall-.22)/(.100*wide));
  return [stem({ x, from:.03, to:tall, sways, often:8, turned, wide:.0085*wide, stiff:.2 }), ...each(leaves, i => { const y = .22+.100*wide*(i+.35), side = i%2 ? -1 : 1; return oval([at(y)+side*.058*wide, y+.034*wide], [.060*wide, .021*wide], side > 0 ? .55 : Math.PI-.55); })];
}
const stars = (many, seed, away) => each(many, i => { const x = long*chance(i, seed), y = .20+.76*chance(i, seed+1); return away?.(x, y) ? [] : disc([x, y], .006+.013*chance(i, seed+2)**2); });
/** A gate: three arches in each other, with stones set into the outer one. */
const gate = (x, r, y) => [...[1, .72, .45].map((part, i) => arch([x, y], r*part, i ? .0105 : .022, y-.170)), ...each(7, i => { const a = .30+.424*i; return cut(disc([x+r*Math.cos(a), y+r*Math.sin(a)], .0085)); })];
const hangs = (x, y, size, seed) => [...each(6, i => stem({ x:x+size*(-.72+.288*i), from:y-size*(1.1+.8*chance(i, seed)), to:y+.05*size, sways:.09*size, often:5/size, turned:1.7*i+seed, wide:.0080, stiff:-9 })), bell([x, y], size)];

/** The big one that swims through the five rows in the hall: where it is in a ROW, and how long. From row to row it goes on by the same step. */
export const bigInRows = row => ({ at:[1.95+.92*row, .55], size:.60, heading:.03, beat:1.3+.95*row });
const withBig = (name, row) => () => { const { at:[x, y], size, heading, beat } = bigInRows(row); return [...kinds[name](), swimmer(x, y, heading, size, beat, 0)]; };
const kinds = {
  twoSwim:k => [...sea(k), swimmer(1+.92*k, .57, .05, .60, .8+.75*k), swimmer(-.7+1.02*k, .40, .12, .25, 1.2*k)],
  manySwim:k => [...sea(k, .5), ...each(18, i => { const n = i%9, back = Math.floor(n/2+.5), side = n%2 ? -1 : 1, first = i < 9; return swimmer((first ? 9.0 : 4.3)-.6*k-.50*back, (first ? .57 : .52)+side*.078*back, Math.PI-(first ? 0 : .05), first ? .155 : .135, 1.7*n+1.1*k); })],
  sunAndSea:k => {
    const x = 1.2+1.25*k, y = .60;
    return [cut(wave({ y, high:.006, often:whole(10), from:k, wide:.0062 })), ...each(4, i => cut(line([x-.32+.07*i, y-.082-.085*i], [x+.32-.07*i, y-.082-.085*i], .0062))), dome([x, y+.013], [.205, .205]), ...each(7, i => { const a = .26+.436*i; return line([x+.255*Math.cos(a), y+.255*Math.sin(a)], [x+(i%2 ? .31 : .345)*Math.cos(a), y+(i%2 ? .31 : .345)*Math.sin(a)], .0090); }),
      swimmer(7.6-.55*k, .35, 3.45, .34, 1+.8*k), swimmer(5.7-.45*k, .30, 3.3, .15, 2+.8*k)];
  },
  ringedWorld:k => {
    const x = 3.5+1.17*k, a = .7+.8*k;
    return [cut(way([x, .57], [3.1, .33], 0, .0056)), ...stars(26, 40+k, (u, v) => Math.hypot(u-x, v-.57) < .34), disc([x, .57], .215), ...each(3, i => cut(line([x-.19+.02*i, .57+.045-.075*i-.055], [x+.19-.02*i, .57+.045-.075*i+.055], .0040))), way([x, .57], [.62, .125], .28, .0130, .222), disc([x+3.1*Math.cos(a), .57+.33*Math.sin(a)], .058)];
  },
  forest:k => [...each(11, i => plant(.35+.85*i+.25*chance(i, 9+k), .52+.40*chance(i, 19+k), i+k)), swimmer(.4+1.15*k, .52, .10, .25, 1.3*k), swimmer(8.8-.9*k, .70, 3.0, .17, 1+1.3*k)],
  storm:k => [...sea(2.3*k, 2.3), swimmer(.39+.78*((5*k+6)%12), .47, 1.25-.5*(k%3), .21, .9*k)],
  twoMeet:k => { const near = 3.3-.27*k, mid = 4.68+.5*Math.sin(2*k); return [...sea(k), swimmer(mid-near, .57, 0, .56, 1.6+.7*k), swimmer(mid+near, .57, Math.PI, .56, 1.9+.9*k)]; },
  // A town on the ground of the sea: domes, each with an arched door, and a bow of windows over it that follows the roof.
  town:k => [cut(line([0, .205], [long, .205], .0060)), ...each(13, i => {
    const [a, b, c, d] = [0, 1, 2, 3].map(n => chance(i, 5+13*k+n)), wide = .12+.17*a, x = .30+.72*i+.18*(b-.5), high = wide*(1+1.1*c), y = .212, many = wide > .2 ? 7 : 5;
    const windows = each(many, n => { const turn = Math.PI*(n+1)/(many+1); return cut(disc([x+.68*wide*Math.cos(turn), y+.68*high*Math.sin(turn)], .055*wide+.004)); });
    return [line([x, y+high-.01], [x, y+high+.05+.08*d], .0054), dome([x, y], [wide, high]), ...windows, cut(arch([x, y+.26*high], .17*wide, .0070, .26*high))];
  }), swimmer(2.6+3*k, .87, .08, .15, 1+k), swimmer(3.3+3*k, .80, .08, .11, 2+k)],
  starsJoined:k => {
    const at = i => [.28+.53*i, .26+.62*chance(i, 3+19*k)];
    return [...each(16, i => (i+1)%6 ? cut(line(at(i), at(i+1), .0056)) : []), ...stars(24, 140+k), ...each(17, i => { const big = .020+.045*chance(i, 7+19*k)**2; return [ring(at(i), big+.028, chance(i, 11+19*k) > .7 ? .0070 : 0), disc(at(i), big)]; })];
  },
  spiral:k => [...stars(34, 71+17*k, x => Math.abs(x-5.07) < 1.15), arms([5.07, .57], 1.0, 2.45), oval([5.07, .57], [.120, .060])],
  // A star, and around it one way after the other, with a world on each.
  waysOfWorlds:() => [...each(9, i => { const r = .86+.92*i, flat = .55+.5*Math.min(1, r/5); return cut(way([.39, .57], [r, r/flat], 0, .0058)); }), ...each(9, i => {
    const r = .86+.92*i, flat = .55+.5*Math.min(1, r/5), up = .60*(chance(i, 31)-.5), x = .39+Math.sqrt(r*r-(up*flat)**2), big = .030+.075*chance(i, 32)**2, y = .57+up;
    return [disc([x, y], big), ...i === 5 ? [way([x, y], [2.3*big, .55*big], -.3, .0085, big+.004)] : [], ...i === 2 || i === 6 ? [disc([x+big+.04, y+big*.6], .012)] : []];
  }), disc([.39, .57], .165), ...rays([.39, .57], 12, .205, .275, .0084)],
  // Two strands that wind around each other, with rungs of four kinds between them.
  strands:() => [...each(80, i => {
    const x = .117*(i+.5), high = .255*Math.abs(Math.sin(x*whole(6))), kind = Math.floor(4*chance(i, 631)), gap = kind < 2 ? .03 : -.03;
    return high < .06 ? [] : [line([x, .57-high], [x, .57+high], .0068), disc([x, .57+high*(kind%2 ? .45 : .62)], .016), disc([x, .57-high*(kind%2 ? .62 : .45)], .013), cut(line([x-.012, .57+gap], [x+.012, .57+gap], .0050))];
  }), ...[1, -1].map(side => wave({ y:.57, high:side*.255, often:whole(6), wide:.0165 }))],
  // A wave whose crests come closer and closer, over a line with marks.
  waveTrain:() => [cut(line([0, .57], [long, .57], .0050)), ...each(24, i => cut(line([.195+.39*i, .548], [.195+.39*i, .592], .0046))), train(.57, .26, long, .0140)],
  // The landscapes of the five rows in the hall, see library-rows.mjs. The big one that swims through all of them is not in them.
  underTheSun:() => [...each(4, i => cut(wave({ y:.24+.19*i, high:.022, often:whole(4), from:2.1*i, wide:.0060 }))), disc([6.72, .60], .225), ...rays([6.72, .60], 12, .285, .40, .0112), swimmer(4.55, .36, .2, .20, 1), swimmer(5.25, .74, .1, .16, 2.4)],
  tallForest:() => [...each(9, i => plant(4.55+.53*i+.12*Math.sin(2*i), .72+.27*((i*.618)%1), i, 1.35)), plant(.34, .92, 11, 1.4), plant(.86, .68, 12, 1.3), plant(1.42, .95, 13, 1.4), plant(1.95, .62, 14, 1.2)].flat(),
  bubbles:() => [...each(3, i => cut(wave({ y:.28+.26*i, high:.062, often:whole(6), from:1.3*i, wide:.0062 }))), ...each(20, i => { const r = .024+.040*((i*.618)%1), at = [(i < 9 ? .80 : 5.10)+.16*Math.sin(2.4*i), .20+.082*(i%10)]; return [disc(at, r), ...r > .04 ? [cut(ring([at[0]-.10*r, at[1]+.10*r], .58*r, .0036))] : []]; }), swimmer(7.45, .56, 3.02, .60, 3.9)],
  gates:() => [cut(line([0, .165], [long, .165], .0070)), ...gate(.55, .25, .50), ...gate(1.38, .20, .36), ...gate(6.10, .29, .55), ...gate(7.05, .35, .46), ...gate(8.05, .25, .62), ...gate(8.86, .24, .42)],
  bells:() => [...hangs(.62, .56, .29, 1), ...hangs(1.62, .72, .17, 2), ...hangs(6.95, .62, .25, 3), ...hangs(7.88, .54, .34, 4), ...hangs(8.85, .72, .18, 5), ...hangs(2.35, .42, .13, 6)],
};
const landscapes = ['underTheSun', 'tallForest', 'bubbles', 'gates', 'bells'];
landscapes.forEach((name, row) => { kinds[name+'WithBig'] = withBig(name, row); });
/** What stands on the layers: a kind of scene, and how far things have moved in it. */
const drawn = [
  ['twoSwim', 0], ['twoSwim', 3], ['twoSwim', 6], ['manySwim', 0], ['manySwim', 4], ['sunAndSea', 1], ['sunAndSea', 4], ['ringedWorld', 0], ['ringedWorld', 3], ['forest', 0], ['forest', 4], ['storm', 1], ['storm', 2], ['twoMeet', 0], ['twoMeet', 5],
  ['town', 0], ['town', 1], ['starsJoined', 0], ['starsJoined', 1], ['spiral', 0], ['waysOfWorlds', 0], ['strands', 0], ['waveTrain', 0], ['underTheSun', 0], ['tallForest', 0], ['bubbles', 0], ['gates', 0], ['bells', 0],
  ...landscapes.map(name => [name+'WithBig', 0]),
];
/** These stand only in the hall. */
export const onlyInHall = new Set(landscapes.flatMap(name => [name, name+'WithBig']));
export const sceneKinds = drawn.map(([kind]) => kind), sceneCount = drawn.length;
/** The layer of a scene by its name, or the one of several that shows it at another moment. */
export const sceneLayer = (kind, which = 0) => drawn.flatMap(([name], layer) => name === kind ? [layer] : [])[which];
/** The shapes on a LAYER. What goes over one end comes in again at the other. */
export function sceneShapes(layer) {
  const [kind, k] = drawn[layer], shapes = kinds[kind](k);
  return shapes.flatMap(one => {
    const [from, , to] = one.reach;
    if (from < -100) return [one];
    const again = [];
    for (let n = Math.ceil((-.05-to)/long); n*long+from < long+.05; n++) again.push(n ? moved(one, [n*long, 0]) : one);
    return again;
  });
}

/** For shaders that look at the finished stack. */
export const sceneLook = `
uniform sampler2DArray sceneStack;
const vec2 sceneCovers=vec2(${sceneCovers.map(v => v.toFixed(3))});`;

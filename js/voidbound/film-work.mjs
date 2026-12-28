// Work in a shot, independent of the device. The first two figures are
// thousands of primitives and draw calls, sampled across the edit (including
// secondary passes and portraits), the last two are relative shading weights
// for the full picture and for fixed-size targets. See render-forecast.mjs.
// A change of viewpoint can be more costly than a cut to a different shot.
const band = (at,primitives,draws,pixels,fixed = 0) => [at,...[0,1,2].map(() => [primitives,draws,pixels,fixed])];
const scene = (...counts) => [band(0,...counts)];

const backgrounds = {
  lost:[band(0,1090,35,2.6),band(5,100,11,1.6),band(16,45,11,1.5)],
  yard:[band(0,75,23,1.8),band(14,920,27,2.7)],
  departure:[band(0,310,23,2.5),band(28,450,16,2.1)],
  signal:scene(110,16,1.6),
  jump:[band(0,275,18,1.5),band(4,275,19,3.8),band(18,260,14,1.9)],
  bridge:scene(75,16,1.7),
  orders:scene(255,10,1.9),
  blackout:scene(110,20,2.7,.6),
  core:scene(225,9,1.4),
  fans:scene(255,11,1.7),
  hull:[band(0,265,16,2.1),band(6,1560,66,2.5)],
  console:[band(0,95,22,1.9),band(4,1390,71,2.4)],
  sweep:scene(620,30,2.7,.4),
  shell:[band(0,1560,66,3.3,.8),band(12,590,59,3.4,.8),band(20,1560,66,3.2,.8)],
  orbit:scene(310,23,2.7,.4),
  hangar:scene(770,65,3.1,.5),
  launch:[band(0,955,65,3.4,.6),band(6,625,49,2.8,.4)],
  rings:[band(0,525,40,2.1),band(3,1170,47,3.3),band(11,725,40,2.3)],
  'before-dawn':[band(0,1370,69,2.3),band(4,75,20,1.7)],
  pioneer:[band(0,230,11,1.8),band(8,45,11,1.5)],
  rescue:scene(460,19,2.3),
  reunion:scene(1,5,1.4),
};

// Cathedral selects coarser meshes at these lower levels. Keep accounting for
// the same reflection views and lights: their submissions still cost time.
function mirrors(at,primitives,draws) {
  return [at,...[.53,.76,1].map(detail => [primitives*detail,draws,3.8,1.3])];
}

export const coldPlatesWork = {
  'night watch':scene(300,13,2.3),
  'captain’s log':scene(70,13,1.9),
  'one console':scene(35,13,2.1),
  'Sophia looks up':scene(1370,69,1.4,.8),
  'the mirrors':[mirrors(0,3810,202),mirrors(8,2980,170),mirrors(19,2240,114),mirrors(26,1240,72)],
  'into the dark':[band(0,1420,61,3.5),mirrors(.7,3980,368)],
  'two skies':[mirrors(0,3960,287),mirrors(5,3630,572),mirrors(10,1950,77),mirrors(17,7390,699)],
  'the doubt':scene(120,25,1.4,.8),
  'light in the hall':scene(3260,65,3.5),
  'the telescope':[band(0,1200,20,2.4),band(5,335,14,2.2)],
  'the dark crater':scene(45,10,1.7),
  waiting:scene(42,11,1.8),
  'the next count':scene(75,23,2.2),
  'the first light':scene(40,16,1.6),
  'something is there':[band(0,1,8,1.6),band(20,225,15,1.8)],
  'father and daughter':[band(0,120,27,1.4,.8),band(11,1415,76,1.5,.9)],
  'the order':scene(75,19,2.3),
  'across the rings':scene(1840,19,2.8),
  architect:[band(0,515,41,2.6),band(20,1,3,1)],
};

// During live dissolves Vista draws both backgrounds. At minimum detail it
// holds a single outgoing exposure, so only charge the incoming shot then.
function overlap(previous, incoming, lasts) {
  const [first,...rest] = incoming;
  const layers = first.slice(1).map((cost,i) => i ? cost.map((value,j) => value+previous[i+1][j]) : cost);
  return [[0,...layers],[lasts,...first.slice(1)],...rest];
}

export function reelWork(reel, dissolve) {
  const {cuts,length,darkens} = reel;
  const bands = cuts.map(cut => backgrounds[cut.shot.id] ?? backgrounds[cut.scene]);
  const shots = cuts.map(({from},i) => ({name:i,from,duration:(cuts[i+1]?.from ?? length)-from}));
  const work = cuts.map(({shot,from,runsOn},i) => {
    const previous = bands[i-1], incoming = bands[i];
    if (!previous || !incoming || runsOn || Math.abs(from-darkens?.until)<.001) return incoming;
    const lasts = dissolve(shot.id);
    return lasts > 0 ? overlap(previous.at(-1),incoming,lasts) : incoming;
  });
  return {shots,work};
}

export function stageWork(list,length,work) {
  const shots = list.map(({name,from},i) => ({name,from,duration:(list[i+1]?.from ?? length)-from}));
  return {shots,work};
}

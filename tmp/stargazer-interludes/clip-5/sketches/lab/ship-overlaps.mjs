// Shot 34 with a check: at each second that is asked for it says how the pair before the window cuts through itself, and which of the crew comes into it.
//   curl … /still?page=/lab/ship-overlaps.html?script=…&at=404,405        the answers are in `said`. &hands=finest in the page's address reads the finest hands
globalThis.everybody = [];
await import('/lab/clip5-player.mjs');
const { reader } = await import('/js/pair-overlaps.mjs'), { shape } = await import('/js/pair-builder.mjs'), T = await import('/three/three.module.js');
while (!window.live) await new Promise(next => setTimeout(next, 50));
const finest = new URLSearchParams(location.search).get('hands') === 'finest';
const read = reader(finest ? {} : { coarse:shape.near1 }), draw = window.live.still, a = new T.Vector3(), b = new T.Vector3();
window.live.still = async seconds => {
  await draw(seconds);
  const pairs = everybody.filter(one => one.root.parent && [3, 5].includes(one.self.body.w) && one.root.matrixAutoUpdate === false);
  const big = pairs.find(one => one.self.body.w === 3), little = pairs.find(one => one.self.body.w === 5);
  if (!big || !little) return console.warn('GRIP ' + seconds + ' no pair among ' + everybody.map(one => one.self.body.w).join());
  const tell = list => list.map(({ parts, depth, at, count }) => `${parts} ${(1000*depth).toFixed(1)} mm x${count} at ${at.map(v => v.toFixed(2))}`).join('; ') || 'clear';
  let near = 99, who, touching = [];
  for (const one of everybody) if (!pairs.includes(one) && one.self.body.w >= 40) for (const mine of pairs) {
    const d = one.mesh.getWorldPosition(a).distanceTo(mine.root.getWorldPosition(b));
    if (d < near) { near = d; who = one.self.body.w; }
    if (d < 4) touching.push(...read.between(one, mine, .002).map(cut => `${one.self.body.w}: ${tell([cut])}`));
  }
  console.warn(`GRIP ${seconds} | pair ${tell(read.between(big, little, .001))} | self ${tell([...read.within(big, .004), ...read.within(little, .004)])} | crew ${near.toFixed(1)} m (${who}) ${touching.join('; ')}`);
};

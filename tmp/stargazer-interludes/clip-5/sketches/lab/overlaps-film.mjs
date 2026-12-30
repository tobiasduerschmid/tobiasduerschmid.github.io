// The film with a check: at each second that is asked for it says which builders cut through themselves or through each other (js/pair-overlaps.mjs). Schools in one draw are not looked at.
//   curl … /still?page=/lab/overlaps-film.html?script=…&at=90,91,92        the answers are in `said`: CUTS second, who (number and place), what, how deep
globalThis.everybody = [];
/** From how deep on a cut between two beings is reported, in millimetres: &least=3. */
const least = Number(new URLSearchParams(location.search).get('least') ?? 10)/1000;
await import('/lab/clip5-player.mjs');
const { reader } = await import('/js/pair-overlaps.mjs'), { shape } = await import('/js/pair-builder.mjs'), T = await import('/three/three.module.js');
const ready = async () => { while (!window.live) await new Promise(next => setTimeout(next, 50)); };
await ready();
const read = reader({ coarse:shape.near1 }), draw = window.live.still, a = new T.Vector3(), b = new T.Vector3();
const shown = one => { for (let part = one.root; part; part = part.parent) if (!part.visible) return false; return true; };
window.live.still = async seconds => {
  const before = new Map(everybody.map(one => [one, one.skin.moving.swim.value.x]));
  await draw(seconds + .021); await draw(seconds);
  const here = everybody.filter(one => shown(one) && before.has(one) ? before.get(one) !== one.skin.moving.swim.value.x : shown(one)), found = [];
  const say = (who, { parts, depth, at }) => found.push(`${who}: ${parts} ${(1000*depth).toFixed(0)} mm`);
  for (const [i, one] of here.entries()) {
    for (const cut of read.within(one, .006)) say(one.self.body.w, cut);
    for (const other of here.slice(i + 1)) if (one.root.getWorldPosition(a).distanceTo(other.root.getWorldPosition(b)) < 1.9*Math.max(one.root.scale.x, other.root.scale.x) + .4)
      for (const cut of read.between(one, other, least).slice(0, 2)) say(one.self.body.w + ' and ' + other.self.body.w, cut);
  }
  if (found.length) console.warn('CUTS ' + seconds + ' s (' + here.length + ' beings): ' + found.slice(0, 14).join('; '));
};

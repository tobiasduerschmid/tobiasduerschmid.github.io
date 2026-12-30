// The strokes of her glove over the dust, read off the way that it really goes in the film. Whoever changes that way changes the strokes with it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** From here on her palm is so high over the floor that the fingers no longer touch it. And `soon` is the moment in which one sees where a hand goes. */
export const touches = .0305;
const soon = 1/30;
/**
 * The strokes of a hand between two seconds: the moments that part them, wherever it sets down again or turns back; for each of them the moments of the edge that goes ahead, for the grains that fly; and that edge at any second, with the height of the heap that it shoves.
 */
export function strokesOf(handAt, from, to) {
  const middle = time => { const { w, p } = handAt(time); return [(w[0]+p[0])/2, (w[2]+p[2])/2]; }, wayAt = time => { const [a, b] = [middle(time-soon), middle(time+soon)]; return a.map((v, i) => (b[i]-v)/(2*soon)); }, down = time => handAt(time).p[1] < touches;
  const parts = [from]; let was = down(from), goes = wayAt(from);
  for (let time = from; time < to; time += 1/60) {
    const now = down(time), way = wayAt(time), moves = Math.hypot(...way) > .06, turns = now && moves && goes[0]*way[0]+goes[1]*way[1] < 0;
    if (((now && !was) || turns) && time-parts.at(-1) > .30 && parts.length < 6) parts.push(time);
    if (moves) goes = way;
    was = now;
  }
  parts.push(to);
  /** The edge of the hand that goes ahead, as [x, z, x, z], and the way and speed of the hand. */
  function edgeOf(time) {
    const { w, p } = handAt(time), way = wayAt(time), speed = Math.hypot(...way), unit = speed > 1e-4 ? way.map(v => v/speed) : [1, 0], long = Math.hypot(p[0]-w[0], p[2]-w[2]), ahead = [(p[0]-w[0])/long, (p[2]-w[2])/long], at = (far, out) => [w[0]+ahead[0]*far+unit[0]*out, w[2]+ahead[1]*far+unit[1]*out];
    return { time, edge:[...at(.045, .058), ...at(.198, .044)], way:unit, speed };
  }
  const moments = parts.slice(0, -1).map((start, n) => { const all = []; for (let time = start; time < parts[n+1]; time += 1/60) if (down(time)) all.push(edgeOf(time)); return all.filter(({ speed }) => speed > .12); });
  return {
    parts, moments,
    edgeAt(after) {
      const { edge, way, speed } = edgeOf(after), stroke = Math.max(0, parts.findLastIndex(part => after >= part)); let far = 0;
      for (let time = parts[stroke]; time < Math.min(after, to); time += 1/30) if (down(time)) far += Math.hypot(...wayAt(time))/30;
      const pushes = after > from && after < to && down(after) ? T.MathUtils.smoothstep(speed, .03, .20) : 0;
      return { edge:new T.Vector4(...edge), way:new T.Vector2(...way), heap:pushes*Math.min(19, 26*Math.sqrt(far)) };
    },
  };
}

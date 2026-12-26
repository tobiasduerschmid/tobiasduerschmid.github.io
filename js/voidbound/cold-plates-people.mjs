// The crew in clip 2: who is where in the picture, how large, and in what light. What they do is in the acting.
import { createLightWrap } from './light-wrap.mjs';
import { actingAt, hairLagAt } from './cold-plates-acting.mjs';
import { hasLooseHair } from './loose-hair.mjs';
import { lines } from './cold-plates-lines.mjs';
import { soft } from './cold-plates-cameras.mjs';
import { layout } from './film-stage.mjs';

export const crew = ['captain', 'hana', 'pilot', 'engineer'];
export const line = n => lines.find(one => one.n === n);
export const ends = n => line(n).begins+line(n).lasts;

/** The light on a large face: its source shapes the head from light to shade, and the hull throws a cool rest back on the far side. */
export const faceLight = (direction, key, fill) => ({ direction, key, fill, rim:[.20, .30, .42], modelled:1 });
export const lit = (x = .6, y = -.75, strong = 1, fill = [.62,.62,.66]) => ({ direction:[x, y], key:[1.08*strong, .75*strong, .43*strong], fill });

/** The same light with only a SHARE of its strength. */
const dimmed = (light, share) => Object.fromEntries(Object.entries(light).map(([name, value]) => [name, name === 'mirrors' ? { ...value, colour:value.colour.map(v => v*share), world:value.world.map((v, i) => i < 3 ? v*share : v) } :
  Array.isArray(value) && name !== 'direction' ? value.map(v => v*share) : value]));
/**
 * Somebody in the picture. N is the line that they say; before and after it they are there and look. SIZE is the height of the
 * whole portrait square on the layout, and FINE how many pixels one unit of the layout gets.
 */
const lightWrap = createLightWrap();
export function drawPerson(pen, faces, fine, time, n, { side = 'left', size = 480, x = 0, sink = 0, from, to, light, whole = false, into = .34, out = .30, behind } = {}) {
  const { begins, who } = line(n), a = from ?? begins-.42, b = to ?? ends(n)+.12;
  if (time < a || time >= b+out) return;
  // They come out of the dark and go back into it. A face that one can see through for long would be a ghost, and a black one a hole in the picture.
  const edge = .14, dark = .30, lamp = (into ? dark+(1-dark)*soft(time, a, a+into) : 1)*(out ? 1-(1-dark)*soft(time, b, b+out) : 1);
  const alpha = (into ? soft(time, a, a+edge) : 1)*(out ? 1-soft(time, b+out-edge, b+out) : 1);
  const visible = (whole ? .985 : .82)*size, share = visible/size, acting = actingAt(n, time), pose = hasLooseHair(who) ? { ...acting, hairLag:hairLagAt(n, time), clock:time } : acting;
  const face = faces.draw(who, pose, fine*size, lamp < 1 ? dimmed(light, lamp) : light, share);
  if (!face) return;
  pen.save();
  pen.globalAlpha = alpha;
  if (side === 'right') {
    pen.translate(layout.width, 0);
    pen.scale(-1, 1);
  }
  pen.translate(x, layout.height-visible+sink);
  pen.drawImage(face, 0, 0, face.width, face.height*share, 0, 0, size, visible);
  pen.restore();
  if (behind) {
    pen.save();
    pen.globalAlpha = alpha*lamp;
    lightWrap(pen, face, share, behind, layout.width, { left:side === 'right' ? layout.width-x-size : x, top:layout.height-visible+sink, size, mirrored:side === 'right', strong:.52 });
    pen.restore();
  }
}

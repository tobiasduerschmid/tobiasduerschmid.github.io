// What is sharp in the pictures of the archive, second by second. Our eye goes to what is sharp, so this tells the story as much as the way of the camera does, see archive-path.mjs.
import { headOf, inTheCleft, beforeTheWriting, inTheMoonlight, theTwo } from './archive-calm.mjs';
import { faceCamera, speaksCamera } from './archive-face-camera.mjs';
import { stagedAt } from './archive-staging.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { doorFocus } from './glass-door.mjs';
import { moments } from './glass-light-steps.mjs';
import { begins, when } from './glass-scenes.mjs';
import { dot, long, mixed, plus } from './glass-vectors.mjs';

const { found, door, lock, dark, herFace, flies, parts, drawsBack, speaks, leaves, dimsAgain, swims, atShelf, half, faces, writes, goes, home } = when, mix = (a, b, share) => a+(b-a)*share, far = (a, b) => long(plus(a, b, -1));
/** What is sharp in a VIEW of our camera: the distance to what one shall look at, and how wide the lens is open: 0 is sharp everywhere, 1 an ordinary cinema lens wide open, up to 3 for things close by. */
export function sharpAt(after, view) {
  const toHead = far(view.from, headOf(after));
  if (after < found) return [far(view.from, stagedAt(after).people[0].pose.palms.slice(6, 9)), .55];
  // From below the records and her face are both to be sharp.
  if (after < door) return [toHead-.10, .14];
  if (after < lock) return doorFocus(begins+after);
  if (after < dark) return [view.focus ?? toHead, view.aperture ?? .5];
  // In the dark each of the fine lines is to be a sharp point.
  if (after < herFace) return [5.2, .03];
  if (after < speaks) {
    // Near her face as bridge's lens has it, then on both of them, and in the great picture everything is sharp.
    // While she turns to him, one looks at the hall in her visor, so the lens is sharp on the glass, until the light of the window finds her face behind it.
    const near = faceCamera(after), visor = soft(after, flies+.25, flies+.6)*(1-soft(after, flies+1.55, flies+1.80)), face = mix(near.focus+toHead-far(near.from, headOf(after)), toHead-.17, visor), toBoth = soft(after, flies+1.7, flies+5), back = soft(after, drawsBack, drawsBack+5);
    // The second gold is his, so the lens is sharp on his eyes, and she is soft behind him. Then he finds her, and our eye goes over to her with his.
    const onHim = soft(after, parts-.3, parts+.3), onHer = soft(after, drawsBack+.6, drawsBack+1.8), both = mix(mix(far(view.from, theTwo(after)), far(view.from, headOf(after, 1))-.10, onHim), toHead-.10, onHer);
    const hand = soft(after, flies-.22, flies+.24)*(1-soft(after, flies+.41, flies+.87));
    if (hand > 0) {
      const { palms } = stagedAt(after).people[0].pose;
      const glove = mixed(palms.slice(6, 9), palms.slice(9), .60);
      const depth = dot(plus(glove, view.from, -1), view.look.slice(6));
      return [mix(face, depth-.025, hand), mix(mix(near.aperture, .22, visor), .18, hand)];
    }
    return [mix(face, both, toBoth), mix(mix(mix(mix(near.aperture, .22, visor), .34, toBoth), .22, onHim), .05, back)];
  }
  if (after < leaves) { const { focus, aperture } = speaksCamera(after); return [focus, aperture]; }
  // Over her shoulder the deep is sharp and her helmet soft. When she tips over and passes us, our eye goes with her and stays with her.
  if (after < swims) { const withHer = soft(after, leaves+1.7, leaves+2.7); return [mix(9, toHead, withHer), mix(.05, .16, withHer)]; }
  if (after < faces) {
    const { shifts, inHerPalm, moves, onHim, sees, turns, looksUp } = moments;
    const toShelf = soft(after, atShelf-1, atShelf+1);
    const nearShelf = mix(far(view.from, inTheCleft(Math.min(after, half))), toHead, toShelf);
    if (after <= when.glove-.8) return [nearShelf, .40];

    // Pull focus onto the actual surface as the fingers close. Measure
    // along the optical axis so the edge of the frame is as sharp as the
    // centre. Close down before the plate crosses the two sight lines.
    const { held, people } = stagedAt(after);
    const depth = p => dot(plus(p, view.from, -1), view.look.slice(6));
    const pane = depth(held.frame[3]);
    const reaches = soft(after, when.glove-.8, when.glove+.2);
    const lifts = soft(after, half-1.06, half);
    const edge = mix(nearShelf, pane, .92*reaches);
    const through = mix(edge, toHead-.13, lifts);

    // Hold the inscription and its projected image together in focus.
    // Let the marked palm guide the eye to Malik as the light moves.
    const shows = soft(after, shifts+.15, inHerPalm-.15);
    const palm = depth(people[0].pose.palms.slice(0, 3));
    const cheek = far(view.from, headOf(after, 1))-.10;
    const ray = mix(mix(pane, palm, .66), cheek, soft(after, moves+.10, onHim-.05));
    const subject = mix(through, ray, shows);
    const aperture = mix(mix(mix(.40, .26, reaches), .04, lifts), .08, shows);
    if (after <= sees-.1) return [subject, aperture];
    const opens = soft(after, sees+.2, looksUp);
    const wide = far(view.from, beforeTheWriting(after))*mix(1, 1.5, opens);
    return [mix(subject, wide, soft(after, sees-.1, turns+.3)), mix(aperture, .05, opens)];
  }
  if (after < writes) return [view.focus, view.aperture];
  if (after < home) { const with_ = soft(after, goes+.5, goes+4); return [mix(22, far(view.from, inTheMoonlight(after)), with_), mix(.05, .30, with_)]; }
  return [view.focus, view.aperture];
}

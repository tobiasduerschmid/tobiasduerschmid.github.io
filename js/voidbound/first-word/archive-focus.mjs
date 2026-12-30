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
  if (after < half) {
    // The plate comes between us and her face, and both are to be sharp when the light falls through it.
    const toThePlate = soft(after, half-1.1, half-.1);
    return [mix(far(view.from, inTheCleft(after)), toHead, soft(after, atShelf-1, atShelf+1))-.18*toThePlate, mix(.40, .04, toThePlate)];
  }
  if (after < faces) {
    // The plate is clear and leaves no depth. So the lens is nearly shut, and the sign in the glass and its light on her cheek are both sharp, as long as it lies there. Then it opens a little.
    // From there our eye goes with the sign: into her palm, over to his face, and at last, nearly shut again, to both of them and the walls that burn.
    const { shifts, inHerPalm, moves, onHim, sees, turns, looksUp } = moments, through = soft(after, shifts, inHerPalm), palm = far(view.from, stagedAt(after).people[0].pose.palms.slice(0, 3)), his = far(view.from, headOf(after, 1))-.10;
    const inThePalm = soft(after, shifts+.15, inHerPalm-.15), onHis = soft(after, moves+.3, onHim-.15), onBoth = soft(after, sees-.1, turns+.3), opens = soft(after, sees+.2, looksUp);
    return [mix(mix(mix(toHead-.13, palm, inThePalm), his, onHis), far(view.from, beforeTheWriting(after))*mix(1, 1.5, opens), onBoth), mix(mix(.04, .14, through), .05, opens)];
  }
  if (after < writes) return [view.focus, view.aperture];
  if (after < home) { const with_ = soft(after, goes+.5, goes+4); return [mix(22, far(view.from, inTheMoonlight(after)), with_), mix(.05, .30, with_)]; }
  return [view.focus, view.aperture];
}

// Take 3 of clip 3, "one line of reading": eleven shots and one camera. What stands on the wall comes from library-wall-shots.mjs and library-dark-side.mjs, and the camera from
// reading-path.mjs. All shots ask the same functions, so at the border between two of them there is nothing to see.
import { inPicture } from './library-cameras.mjs';
import { darkAt } from './library-dark-side.mjs';
import { wallAt, wallWords } from './library-wall-shots.mjs';
import { readingCamera, seesFront } from './reading-path.mjs';
import { drawLookedUp, photograph } from './reading-cards.mjs';
import { writeUnder } from './screen-writing.mjs';

const names = ['10-it-teaches-it-to-count', '10b-twelve-digits', '07b-what-changes', '07c-where-else', '07-the-first-word', '08-the-back-of-the-slab', '11-it-does-not-come-back', '13-what-the-stone-keeps', '13b-the-list', '13d-the-whole-crater', '13c-looked-up'];

/** Everything the painter of the library has to know about a second of the take. */
function moment(time) {
  const camera = readingCamera(time);
  return { ...(seesFront(camera) ? wallAt(time) : darkAt(time)), camera };
}
function draw(stage, time) {
  photograph(stage, time);
  const now = moment(time);
  if (!stage.paint('valley', time, now, { glow:false })) return false;
  if (seesFront(now.camera)) for (const { at, list } of wallWords()) writeUnder(stage.foreground(1), time, inPicture(now.camera, at), list);
  else drawLookedUp(stage, time, now.camera);
  return true;
}
const each = value => Object.fromEntries(names.map(name => [name, value]));
/** What whoever paints the library elsewhere needs, for instance behind the window of the bridge. */
export const readingViews = each(() => ({ moment }));
export const shots = each({ needs:{ painters:['valley'] }, draw });

// The intercom at the window of the bridge, which stands beside the Captain in takes 4 and 7. Its large lamp shines as long as the channel to the pods is open. When the radio is dead it is the only one that is out.
// live/tools/hangar/radio.py has calculated the box, each of its lights as a picture of its own.
import { focusPeople } from './first-word-faces-shown.mjs';
import { standsAt } from './first-word-people.mjs';

const address = light => new URL(`../../../assets/voidbound/film/first-word-radio-${light}.webp`, import.meta.url).href;
const lights = ['blue', 'small', 'open', 'key'], pictures = Object.fromEntries(lights.map(light => [light, address(light)]));
/** What a shot with the intercom has to load. */
export const radioDrawings = Object.values(pictures);
/** Where it stands beside the Captain, as in personAt, and how large the picture is there. */
const place = [-.033, .407, 1.03], size = [.432, .486], fine = [960, 1080];

let box, litFor;
/** The box in its light: SHINES is how bright the crater behind it is, and OPEN and KEY how bright the large lamp and the key are. */
function litBox(stage, { shines, open, key }) {
  box ??= Object.assign(document.createElement('canvas'), { width:fine[0], height:fine[1] }).getContext('2d');
  // Most of the time nothing about its light changes.
  const now = [shines, open, key].map(v => v.toFixed(3)).join();
  if (now === litFor) return box.canvas;
  litFor = now;
  const add = (light, share, how) => { if (share <= 0) return; box.globalCompositeOperation = how; box.globalAlpha = share; box.drawImage(stage.drawing(pictures[light]), 0, 0, ...fine); };
  box.globalAlpha = 1;
  box.globalCompositeOperation = 'source-over';
  box.clearRect(0, 0, ...fine);
  add('blue', 1, 'source-over');
  box.globalCompositeOperation = 'source-atop';
  box.fillStyle = `rgba(0,0,0,${1-shines})`;
  box.fillRect(0, 0, ...fine);
  for (const [light, share] of [['small', 1], ['open', open], ['key', key]]) add(light, share, 'lighter');
  return box.canvas;
}
/** Draws it on the sheet on which the Captain stands, who is just as far away and so just as sharp. BELOW is how much lower it stands, when the picture has to be free. */
export function drawRadio(stage, sheet, { camera, blur, shines = 1, open = 1, key = 0, below = 0 }) {
  const far = place[2]-camera[2], wider = blur > .6 ? 1+.004*blur : 1, { at, size:unit } = standsAt([place[0], place[1]+below, place[2]], camera), [w, h] = size.map(v => v*unit/wider), [x, y] = [800+(at[0]-800)/wider-w/2, 450+(at[1]-450)/wider-h/2];
  if (far < .2 || x > 1600 || x+w < 0 || y > 900) return;
  const pen = stage.foreground(sheet);
  // Where the Captain is not on this sheet himself, nobody else says how far out of focus it is.
  focusPeople(stage, sheet, blur > .6 ? blur : 0, 1, wider);
  pen.drawImage(litBox(stage, { shines, open, key }), x, y, w, h);
}

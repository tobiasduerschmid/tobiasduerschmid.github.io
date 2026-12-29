// The opening lounge performance. The held geometry in Blender and the film material
// both use this take. Time is the film clock, including the silence before each line.
import { takeFrom } from '/js/voidbound/cold-plates-acting.mjs';
import { withinReach } from '/js/voidbound/within-reach.mjs';
import { createFaces } from '/js/voidbound/film-faces.mjs';
import { rests } from '/js/light-prepare.mjs';

const sophia = 'hana';
export const heldTime = 13.8;

async function openingTake() {
  const [board, mouth] = await Promise.all(['board', 'mouths'].map(async part => {
    const reply = await fetch('/assets/clip5/draft-4e-' + part + '.json');
    if (!reply.ok) throw Error('The lounge ' + part + ' is missing');
    return reply.json();
  }));
  const moods = { 1:['longing', .4], 3:['joy', .45], 6:['joy', .5] };
  const lines = board.lines.filter(line => Object.hasOwn(moods, line.n)).map(({ n, start, length, text }) => ({
    who:sophia, words:text, begins:start, lasts:length, cue:mouth[n],
    act:{ to:'self', mood:moods[n], looks:['steady'], cues:[], end:'hold' }
  }));
  return takeFrom('clip-5 lounge hana 1', lines, {
    seen:[lines[0].begins-30, lines.at(-1).begins+lines.at(-1).lasts+40]
  });
}

// Between the two seats are 62 cm. Mara asked the question and has Sophia's attention.
function answeringMara(take) {
  const t = heldTime, pose = take.pose(t), gaze = .42 + (.12-.42)*.62/2;
  return withinReach({
    ...pose, gazeX:gaze + .03*Math.sin(t*.9), gazeY:.34 + .02*Math.sin(t*.7),
    turn:gaze*.30 + .06*(pose.turn ?? 0), nod:.02 + .5*((pose.nod ?? 0)-.05)
  }, sophia);
}

// The lamp reaches her from below on her right. The glass throws a blue fill
// and the window draws a cooler rim over the edge of her hair.
const light = {
  direction:[.57, .23], key:[4.13, 3.32, 2.68], fill:[.155, .189, .268],
  rim:[.26, .46, .72], modelled:1, eyes:[.11, .103, .118],
  mirrors:{ at:[.32, .16, .126, .153], look:[.36, .81, -.10, .05],
    colour:[1.05, .67, .28], world:[.04, .073, .136, .34] }
};

/** Return the game's portrait material with its vertex pose, for both renderers. */
export async function castSophia(pixels) {
  const faces = createFaces(), [take] = await Promise.all([openingTake(), faces.prepare([sophia], rests())]);
  const pose = answeringMara(take);
  const texture = faces.draw(sophia, pose, pixels/2, light, 1);
  if (!texture) throw Error('Sophia’s portrait was not available');
  return { texture, pose, dispose:faces.dispose };
}

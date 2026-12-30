// The library shots of clip 3 by the name of their picture: { name: { needs, fine, draw(stage, time) } }. Shots that are missing here show their sketch.
import { takeARow } from './first-word-crew-hall.mjs';
import { shot } from './first-word-times.mjs';
import { inPicture } from './library-cameras.mjs';
import { darkShots } from './library-dark-side.mjs';
import { wallShots } from './library-wall-shots.mjs';
import { wideShots } from './library-wide-shots.mjs';
import { drawSentPicture } from './reading-manual.mjs';
import { readingViews, shots as readingShots } from './reading-shots.mjs';
import { writeUnder } from './screen-writing.mjs';

export const painters = {
  // The machine in which they go down. It is only needed for one shot.
  pod:{ load:() => import('./library-valley-pods.mjs'), make:({ createPodModel }) => createPodModel },
  pods:{ load:() => import('./glass-pods.mjs'), make:({ createLandedPods }) => createLandedPods },
  valley:{ load:() => import('./library-valley.mjs'), make:({ createValley }) => createValley },
};

/** In take 6 the lamps of the pods are spots in the lens, which the glass archive draws in the same way, so that nobody sees where it takes over. */
const withLamps = new Set(['17-down', '18-the-last-burst']);
/** In the first take nobody is to be seen, only heard. So its first picture stands before the faces are there. */
const onlyHeard = new Set(['01-rim', '09-library-at-dawn', '09b-no-two-alike']);
const drawn = (name, view) => ({
  peopled:!onlyHeard.has(name),
  needs:{ painters:['valley', ...withLamps.has(name) ? ['lamps'] : [], ...name === '17-down' ? ['pod', 'pods'] : []] },
  draw(stage, time) {
    const { moment, words = [] } = view(), { lamps, landing, ...now } = moment(time);
    if (name === '09b-no-two-alike' && time > shot(name).from+1.5) takeARow(stage);
    if (!stage.paint('valley', time, now, { glow:false }) || landing && !stage.paint('pods', time, landing, { glow:false }) || lamps && !stage.paint('lamps', time, { lamps }, { glow:false })) return false;
    for (const { at, list } of words) writeUnder(stage.foreground(1), time, inPicture(now.camera, at), list);
    // Over the white crater the ship's screen shows what Sophia sends. At any other time this draws nothing.
    if (name === '18-the-last-burst') drawSentPicture(stage.foreground(1), time);
    return true;
  },
});
/** The same place as somebody sees it who is aboard the ship and looks out of her window: she herself is not in it. */
export const fromAboard = moment => ({ ...moment, ship:undefined, glints:[], shipsLamp:[0, 0, 0, 0] });
/** What every library shot shows at a second of the film. */
export const views = { ...wallShots, ...darkShots, ...wideShots, ...readingViews };
export const shots = { ...Object.fromEntries(Object.entries(views).map(([name, view]) => [name, drawn(name, view)])), ...readingShots };

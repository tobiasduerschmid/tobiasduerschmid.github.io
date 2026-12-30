// The glass shots of clip 3 by the name of their picture: { name: { needs, moments, draw(stage, time) } }. Only the landing is drawn here. What comes after it, from the glove on the dust to the last burst, lies over the film on a canvas of its own,
// see archive-in-film.mjs, and the shots under it draw nothing.
import { plan } from './first-word-times.mjs';
import { landingFrom } from './glass-landing.mjs';
import { archive } from './glass-scenes.mjs';
import { lampsAt } from './glass-visit.mjs';

export const painters = {
  // The library draws the same two lamps.
  lamps:{ load:() => import('./glass-lamps.mjs'), make:module => module.createLampSpots },
};

/** The two pods come down beside the place. */
function drawLanding(stage, time) {
  const { landing, lamps, ...now } = landingFrom(lampsAt(time), time);
  return stage.paint('valley', time, now, { glow:false }) && stage.paint('pods', time, landing, { glow:false }) && stage.paint('lamps', time, { lamps }, { glow:false });
}
/** The crater stays on the graphics card under the archive, because the shot after it goes on with it. Without that it would be thrown away and built anew while the archive plays, and the film would falter. */
const covered = { needs:{ painters:['valley', 'lamps'] }, peopled:false, draw:() => true }, [first, last] = ['17c-the-door', '18-the-last-burst'].map(name => plan.findIndex(one => one.name === name));
export const shots = {
  '17b-under-the-floor':{ needs:{ painters:['valley', 'pod', 'pods', 'lamps'] }, peopled:false, moments:[.4, 1.4, 2.1], draw:(stage, time) => time >= archive.from || drawLanding(stage, time) },
  ...Object.fromEntries(plan.slice(first, last).map(({ name }) => [name, covered])),
};

import { coreWakes } from './core-light.mjs';
import { dims } from './count.mjs';
import { memoryEnd } from './discovery.mjs';
import { timing } from './edit.mjs';
import { hullStrike, jumpStart } from './flight-clock.mjs';
import { aloft } from './launch.mjs';
import { prologue } from './narrative.mjs';
import { openingAudio } from './opening-cues.mjs';
import { boardEnd, study } from './reaction-cues.mjs';

// What only the picture tells, for people who cannot see it and for the silent
// reader. Each note has its moment on the clock of the voices. It says what is
// there, not what it means, and names nobody whom the film has not named yet.
const opens = id => -timing(id).lead/1000;
const line = (id, i) => openingAudio[id].starts[i];
const firstDim = id => dims(prologue.find(shot => shot.id === id))[0];

export const descriptions = {
  lost: [
    [opens('lost'), 'Night on a hill. A girl in a red jacket stands beside a telescope and looks up at the stars.'],
    [memoryEnd, 'Above the night side of Earth, the light of one star is drawn as a line. The line dips each time the star dims.'],
  ],
  shipyard: [
    [opens('shipyard'), 'Newspapers from all over the world. The headline: “A star that counts”.'],
    [study, 'On a pinboard: a photo of the girl, her notes, her graduation picture.'],
    [boardEnd, 'A shipyard on the Moon. Robot arms weld a long ship, and Earth hangs in the black sky.'],
    [aloft, 'The ship lifts off.'],
  ],
  preface: [
    [opens('preface'), 'The Stargazer flies over the night side of Earth, towards a golden sunrise.'],
    [line('preface',3), 'One after the other, Minho, Malik and Mara appear beside her.'],
  ],
  distress: [
    [opens('distress'), 'The captain sits at his console, a finger on his earpiece. Through the window, the sun stands over Earth.'],
  ],
  crossing: [
    // The picture cuts to the ship just before the captain's order.
    [line('crossing',1)+opens('crossing'), 'The Stargazer waits in still space. Two arches on her hull close into golden rings.'],
    [jumpStart, 'A beam from her bow opens a glowing tunnel. She flies in, and stars streak past.'],
    [hullStrike, 'The tunnel is gone. A rock glances off the hull and breaks apart. The antenna spins away. Her lights falter and go out, and she begins to turn slowly.'],
  ],
  'arrival-dark': [
    [opens('arrival-dark'), 'The bridge. In the window, a clouded planet lies below the ship. Beyond it hang a broken world with a ring and a huge star inside a round shell of dark girders.'],
    [firstDim('arrival-dark'), 'The shutters close and open again, and the light dims with them.'],
  ],
  charter: [
    [opens('charter'), 'A round fan in the wall runs down and stops.'],
  ],
  'air-loss': [
    [opens('air-loss'), 'Red light and smoke. Sparks fall from a torn cable. Mara leans on a desk beside two screens and speaks into her headset.'],
  ],
  kite: [
    [opens('kite'), 'A dark hall. In the middle, inside golden rings, hangs a sphere without light.'],
    [coreWakes.start, 'A light like an eye opens in the sphere, and the hall brightens around it.'],
  ],
  'your-watch': [
    [opens('your-watch'), 'The bridge again. The captain looks at you.'],
    [line('your-watch',1), 'Now Mara looks at you.'],
  ],
  // The clip after the first exercise.
  'still-turning': [
    [opens('still-turning'), 'The round fan in the wall is turning. It stumbles for a moment and runs on.'],
  ],
  'cabins-open': [
    [opens('cabins-open'), 'The ship from outside, golden in the light of the star. Below her the planet shines green. Along her side one row of windows after another lights up.'],
  ],
  'all-clear': [
    [opens('all-clear'), 'A console on the bridge. A hologram of the whole star system hangs over it, and one wave of light runs out through it.'],
    [line('all-clear',1), 'The hologram has faded. One golden point is left, and beside it a name: Stargazer.'],
  ],
  'far-from-home': [
    [opens('far-from-home'), 'Outside: the main antenna, torn open by the rock. Its dish is painted with greetings, “Come home safe”. The hole goes through a painted Earth.'],
    [line('far-from-home',1), 'Through the hole, far away, shines one small yellow star: the Sun.'],
    [line('far-from-home',2)+.5, 'The ship from very far away, tiny in the dark.'],
  ],
  plates: [
    [opens('plates'), 'The star inside its shell, a great ball of dark girders and round arches. Rows upon rows of small plates fill it. They all shut together and open again.'],
    [line('plates',1)+5.27, 'The same star through the telescope of the ship, so large that it fills the picture. Row upon row of small dark plates in frames of girders. They all swing shut over the star, and open again.'],
  ],
  theories: [
    [opens('theories'), 'A flight over the ship towards the star. Slowly the view draws back, until she is small above the green planet.'],
    [line('theories',3)+6.9, 'All plates of the star shut. For a breath it stays dark, and then they open slowly.'],
  ],
  'two-cameras': [
    [opens('two-cameras'), 'A flight deck outside the ship. An arm holds a probe with two lenses, labelled “Optical” and “Heat”.'],
    [line('two-cameras',2)+3.6, 'Inside the open lid somebody has written by hand: “say hello for us! – Mara”.'],
  ],
  'buoy-away': [
    [opens('buoy-away'), 'The lid falls over the lenses. An arm swings the probe out over the planet and lets it go. It spreads its solar wings, turns to the ringed world and lights its engines.'],
  ],
  'past-the-rings': [
    [opens('past-the-rings'), 'The dark side of the ringed world. Lava glows in its cracks, and the probe flies towards it.'],
    [line('past-the-rings',0)+3.1, 'The star comes out from behind the planet, and its light runs over a ring full of boulders.'],
    [line('past-the-rings',1)+2.6, 'The star dims, and a dark wave runs over the ring towards the probe.'],
  ],
  'before-dawn': [
    [opens('before-dawn'), 'The star through the window of the bridge. The window is a screen as well: it marks the probe beyond the ringed world and draws its course to the star. Slowly the view draws back, until one sees the whole bridge.'],
    [line('before-dawn',2), 'The captain looks at you.'],
  ],
};

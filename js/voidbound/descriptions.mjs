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
    [hullStrike, 'The tunnel is gone. A rock tears her bow open. Her lights falter and go out, and she begins to turn slowly.'],
  ],
  'arrival-dark': [
    [opens('arrival-dark'), 'The bridge. In the window, a clouded planet lies below the ship. Beyond it hang a broken world with a ring and a huge star behind a lattice of metal shutters.'],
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
};

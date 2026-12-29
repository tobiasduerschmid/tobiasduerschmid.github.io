import { narration, plan } from './other-astronomers/edit.mjs';
import { fileRoot } from './other-astronomers/file-root.mjs';
import { timeline } from './other-astronomers/times.mjs';
import { astrophysicist } from './voyage.mjs';

// The story clip after Last Light, for the player of the story films. other-astronomers/ draws it and loads only when it is about to play.
const scenes = plan(timeline).map(shot => ({ ...shot, at:shot.from, still:fileRoot+'stills/'+shot.name+'.jpg' }));

export const otherAstronomers = {
  title: 'The Other Astronomers',
  after: 'After the archive',
  about: 'Sophia follows one astronomer through the glass plates and finds three accounts of the same discovery.',
  length: timeline.length,
  cues: timeline.cues,
  scenes,
  poster: fileRoot + 'stills/suspended-sensor.jpg',
  coverShift: 'max(-30%, 50cqw - 50%)',
  ...narration(timeline.lines, astrophysicist),
  gentle: true,
  async live(host) {
    const { createLivePictures } = await import('./other-astronomers/live-pictures.mjs');
    return createLivePictures(host, this);
  },
};

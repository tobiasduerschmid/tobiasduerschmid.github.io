import { openingAudio } from './opening-cues.mjs';
import { prologue } from './narrative.mjs';
import { sceneTime, timing } from './edit.mjs';
import { dimming } from './count.mjs';
import { study, dissolve } from './reaction-cues.mjs';
import { develop } from './telescope-photo.mjs';

// The photograph in the newspapers is the last picture of the count over
// Earth. The film's own camera takes it, so it cannot differ from that
// picture, whatever the view of Earth becomes. The pen's marks are drawn over
// it at the size of the screen, as they are over the sky.

/** The key of the photograph among the film's textures. */
export const observationKey = 'observation';

const shot = prologue.find(({ id }) => id === 'lost');
const { lead, tail } = timing(shot.id);
const voiceTime = openingAudio[shot.id].duration + tail/1000;
/** The moment that it shows, on the clocks of its shot. */
export const observation = {
  scene: shot.scene,
  voiceTime,
  seconds: sceneTime(shot.id, lead/1000 + voiceTime),
  count: dimming(shot, voiceTime),
};

/** Whether the picture at this moment of the next shot can contain the newspapers. */
export const showsPapers = story => story < study+dissolve;

// Without the pictures of Earth a page still has a night sky under its trace.
function plainNight(gl) {
  gl.clearColor(.012,.022,.045,1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.clearColor(0,0,0,0);
}

/**
 * Takes the photograph and keeps it among the film's textures. `expose` draws
 * the moment over the whole buffer. Without it the page gets a plain sky.
 */
export function observationPhoto(gl) {
  let taken = {};
  const missing = textures => !taken.image || textures.get(observationKey) !== taken.image;
  function discard(textures) {
    if (textures.has(observationKey)) gl.deleteTexture(textures.get(observationKey));
    textures.delete(observationKey);
    taken = {};
  }
  return {
    missing,
    /** Too small for the film's present size. It can still be shown. */
    coarse: textures => missing(textures) || taken.width < gl.drawingBufferWidth,
    take(textures, expose = () => plainNight(gl)) {
      discard(textures);
      const width = gl.drawingBufferWidth;
      taken = { width, image: develop(gl, width, expose) };
      textures.set(observationKey, taken.image);
    },
    discard,
  };
}

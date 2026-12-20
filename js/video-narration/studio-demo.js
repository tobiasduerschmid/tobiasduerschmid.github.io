/* Cuts together recorded Studio screens, using the same clock as the captioned lesson. */
(function () {
  'use strict';

  const { SongKit, Timeline } = window;
  const script = new URL(document.currentScript.src);
  const assetRoot = new URL('../../assets/video-narration/studio-demo/', script);
  const story = JSON.parse(document.getElementById('narration-storyboard').textContent);

  // The recording fills the canvas. No illustrative backdrop or substitute interface is drawn.
  SongKit.themes['studio-demo'] = { build() {} };
  window.SongChoreographies ??= {};
  window.SongChoreographies.studio_queue = ({ song, kit, layers }) => {
    const shots = story.scenes.flatMap(scene => scene.cues.flatMap((cue, index) => {
      const line = song.line(`${scene.id}-${index + 1}`);
      if (!cue.footage?.length) throw Error(`Missing Studio footage for ${scene.id}/${cue.id}`);
      return cue.footage.map(({ image, word }) => ({
        image, start: word ? song.mark(line.id, word) : line.start,
      }));
    }));

    shots.forEach(({ image, start }, index) => {
      if (index && start <= shots[index - 1].start) throw Error(`Studio footage cuts must follow the voice: ${image}`);
      const frame = kit.el('div', 'studio-demo-shot', layers.content);
      const screenshot = kit.el('img', '', frame);
      screenshot.alt = '';
      // The script's version query follows the footage, so a recaptured screen never comes from a browser's cache.
      screenshot.src = new URL(`${image}.png${script.search}`, assetRoot).href;

      // Keep the last stable shot underneath until the following crop is opaque.
      if (index) {
        frame.classList.add('is-staged');
        Timeline.fx.fadeIn(frame, start, .12);
      }
      const next = shots[index + 1];
      if (next) Timeline.fx.fadeOut(frame, next.start + .12, .02);
    });
  };
})();

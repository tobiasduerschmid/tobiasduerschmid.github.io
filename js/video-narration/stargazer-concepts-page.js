/*
 * The stage page of Kite's concept pictures (games/stargazer/concepts.html).
 * It hands the pictures (_data/stargazer_concepts.yml, embedded as
 * #concept-pictures) to the narration stage as a narration: each picture a
 * scene, each step a cue that lasts until the next. It loads before the
 * stage (js/video-narration-stage.js), which reads #narration-storyboard and
 * #narration-timing, and afterwards offers the host one way to pose it:
 *
 *   window.StargazerConcepts = { ready, pictures, picture(id), pose(id, seconds), settle(id), posed() }
 *
 * `pose` shows a picture `seconds` after its start (clamped to the picture);
 * `settle` shows its settled still; `posed()` says what it shows now ({ id, seconds }, or null). The page itself never animates: the host
 * decides when time moves. Query parameters pose it on load:
 *   ?picture=<id>&t=<seconds>   a picture that far into it (its still without t)
 *   ?still=<id>                 its still, in the light palette; every other pose is in the dark one
 */
(function () {
  'use strict';

  const data = JSON.parse(document.getElementById('concept-pictures').textContent);
  const pictures = data.pictures;

  /** Each step lasts from its start to the next step's start, and the last to the picture's end. */
  const stepTimes = (picture) => picture.steps.map((step, i) => {
    const start = picture.start + step.at;
    const end = i + 1 < picture.steps.length ? picture.start + picture.steps[i + 1].at : picture.end;
    return { start, end, speech_end: end };
  });

  function embed(id, value) {
    const script = document.createElement('script');
    script.type = 'application/json';
    script.id = id;
    script.textContent = JSON.stringify(value);
    document.body.append(script);
  }
  embed('narration-storyboard', {
    scenes: pictures.map((picture) => ({ id: picture.id, cues: picture.steps.map((step) => ({ id: step.id, text: step.text })) })),
  });
  embed('narration-timing', {
    duration: pictures[pictures.length - 1].end + 2,
    scenes: pictures.map((picture) => ({ id: picture.id, cues: stepTimes(picture) })),
  });

  const params = new URLSearchParams(window.location.search);
  const stillId = params.get('still');
  // The game's console is dark in either site theme, so its pictures are too: the stage's own dark palette. A still
  // is for paper and for the notebook: always the light one. The stage mirrors its host's theme, so the class is held
  // here. While the page prints, the print controller (print-light-controller.html) keeps it off.
  const root = document.documentElement;
  root.classList.toggle('sgc-still', Boolean(stillId));
  const keepPalette = () => {
    const dark = !stillId && !root.classList.contains('print-light-mode');
    if (root.classList.contains('dark-mode') !== dark) root.classList.toggle('dark-mode', dark);
  };
  new MutationObserver(keepPalette).observe(root, { attributes: true, attributeFilter: ['class'] });
  keepPalette();

  function picture(id) {
    const found = pictures.find((each) => each.id === id);
    if (!found) throw new Error(`No concept picture "${id}"`);
    return found;
  }
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

  document.addEventListener('DOMContentLoaded', () => {
    const stage = window.VideoNarrationStage;
    let current = null;
    const pose = (id, seconds) => {
      const shown = picture(id);
      const at = clamp(Number(seconds) || 0, 0, shown.end - shown.start);
      stage.seek(shown.start + at);
      current = { id, seconds: at };
    };
    const settle = (id) => pose(id, picture(id).settle - picture(id).start);
    const ready = stage.ready.then(() => {
      const first = stillId || params.get('picture');
      if (first && params.has('t') && !stillId) pose(first, Number(params.get('t')));
      else if (first) settle(first);
      document.documentElement.classList.add('sgc-ready');
    });
    window.StargazerConcepts = { ready, pictures, picture, pose, settle, posed: () => current };
  });
})();

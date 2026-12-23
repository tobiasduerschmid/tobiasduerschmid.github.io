'use strict';
const { createHash } = require('node:crypto');

const SHARED_STYLES = ['/css/song-video-fonts.css', '/css/narration-control-bar.css', '/css/narrated-explainer.css', '/css/narration-study.css', '/css/narration-closer-look.css'];
const PRESENTATIONS = {
  video: {
    include: 'video-narration.html',
    styles: ['/css/narrated-pattern.css', '/css/narrated-pattern-document.css', '/css/video-narration.css'],
  },
  pattern: {
    include: 'narrated-pattern.html',
    styles: ['/css/narrated-pattern.css', '/css/narrated-pattern-document.css'],
  },
  explainer: { include: 'narrated-explainer.html', styles: ['/css/narrated-pattern-document.css'] },
  'case-study': { include: 'narrated-case-study.html', styles: ['/css/narrated-case-study.css'] },
};
const ROOT_FIELDS = ['version', 'id', 'kind', 'title', 'description', 'references', 'lesson', 'speech', 'media', 'scenes'];
const SCENE_FIELDS = ['id', 'label', 'title', 'part', 'outline', 'purpose', 'takeaway', 'evidence', 'sources', 'checkpoint', 'cues'];
const CUE_FIELDS = ['id', 'say', 'delivery', 'phrasing', 'pause_after', 'visual', 'step', 'note', 'source', 'prediction', 'closer_look'];
// What a directed phrase tells the voice about delivery; the same list as DIRECTIONS in scripts/narration_speech/transcript.py.
const DIRECTIONS = /\[[^\]\n]*\]|<\/?(?:whisper|emphasis|stress|soft|forceful|slow|fast)>/g;

/** Compile a versioned script and visual package without mutating either input.
 * Throws a source-addressed error for invalid author data or broken cue links.
 * Renderer-specific state is opaque; narration can never be overridden by it.
 */
function compileLesson(source, visuals) {
  validateScript(source);
  validateVisualPackage(source, visuals);
  const scenes = source.scenes.map(scene => compileScene(scene, visuals.scenes[scene.id], `${source.id}.${scene.id}`));
  const spoken = directedCues(source);
  const lesson = { ...source.lesson, ...visuals.presentation };
  lesson.notes_url = `${lesson.views || (lesson.chapter || `/SEBook/narrations/${source.id}`).replace(/\.html$/, '')}/notes/`;
  const story = { ...visuals.resources, title: source.title, ...source.media, ...source.speech, scenes };
  for (const key of ['description', 'references']) {
    if (source[key] !== undefined) story[key] = source[key];
  }
  validateReferences(story, lesson, source.kind);
  story.speech_sha256 = speechFingerprint(story, spoken);
  const presentation = PRESENTATIONS[source.kind];
  return {
    id: source.id, kind: source.kind, player_include: presentation.include,
    styles: [...SHARED_STYLES, ...presentation.styles, ...(lesson.styles || [])],
    lesson, story, spoken,
  };
}

/** How each directed cue is performed, by `scene/cue`: its words with the voice's directions.
 * Only the speech renderer reads this; captions, players, and reading views keep each cue's `say`.
 */
function directedCues(source) {
  const spoken = {};
  for (const scene of source.scenes) {
    for (const cue of scene.cues) {
      const directed = directedSpeech(cue, `${source.id}.${scene.id}.${cue.id}`);
      if (directed !== undefined) spoken[`${scene.id}/${cue.id}`] = directed;
    }
  }
  return spoken;
}

/** A cue's words as the voice is asked to perform them, or undefined for a cue without directions.
 * `delivery` is plain words for how the whole cue is said; it replaces the voice's usual direction.
 * `phrasing` maps a phrase that occurs once in `say` to the same words with directions around or
 * before them. Directions change how words are said, never which words: respell a word the voice
 * misreads in `speech.pronunciations` instead.
 */
function directedSpeech({ say, delivery, phrasing }, at) {
  if (delivery === undefined && phrasing === undefined) return undefined;
  if (delivery !== undefined) {
    assert(typeof delivery === 'string' && delivery.trim() && !/[[\]<>\n]/.test(delivery),
      `${at}.delivery`, 'expected plain words for the voice, such as "warm, unhurried"');
  }
  if (phrasing !== undefined) validateObject(phrasing, `${at}.phrasing`);
  const phrases = Object.keys(phrasing || {}).sort((a, b) => b.length - a.length);
  for (const phrase of phrases) {
    validateText(phrase, `${at}.phrasing`);
    validateText(phrasing[phrase], `${at}.phrasing.${phrase}`);
    assert(say.split(phrase).length === 2, `${at}.phrasing`, `needs “${phrase}” exactly once in say`);
    assert(letters(phrasing[phrase].replace(DIRECTIONS, '')) === letters(phrase),
      `${at}.phrasing.${phrase}`, 'must keep the words of its phrase and add only directions');
  }
  let placed = 0;
  const anyPhrase = new RegExp(phrases.map(phrase => phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const performed = phrases.length ? say.replace(anyPhrase, phrase => { placed += 1; return phrasing[phrase]; }) : say;
  assert(placed === phrases.length, `${at}.phrasing`, 'has phrases that overlap in say');
  return `${delivery === undefined ? '' : `[${delivery.trim()}] `}${performed}`;
}
// Spacing may differ where a direction meets punctuation ("<stress>state</stress>.").
const letters = text => text.replace(/\s+/g, '');

function compileScene(scene, visual, at) {
  validateFields(scene, SCENE_FIELDS, at);
  for (const key of ['label', 'title']) validateText(scene[key], `${at}.${key}`);
  validateFields(visual, ['state', 'cues'], `${at}.visuals`);
  validateVisualFields(visual.state, SCENE_FIELDS, `${at}.visuals.state`);
  validateMatchingKeys(visual.cues, uniqueIds(scene.cues, `${at}.cues`), `${at}.visuals.cues`);
  const cues = scene.cues.map(cue => compileCue(cue, visual.cues[cue.id], `${at}.${cue.id}`));
  return { ...visual.state, ...scene, cues };
}

function compileCue(cue, visual, at) {
  validateFields(cue, CUE_FIELDS, at);
  for (const key of ['say', 'visual']) validateText(cue[key], `${at}.${key}`);
  if (cue.pause_after !== undefined) {
    assert(Number.isFinite(cue.pause_after) && cue.pause_after >= 0, at, 'pause_after must be a nonnegative number');
  }
  validateVisualFields(visual, [...CUE_FIELDS, 'text'], `${at}.visuals`);
  // The voice's directions are for the speech renderer alone (directedCues).
  const { say, delivery, phrasing, ...description } = cue;
  return { ...visual, ...description, text: say };
}

function validateScript(source) {
  validateFields(source, ROOT_FIELDS, 'lesson');
  assert(source.version === 1, 'lesson.version', 'supported version is 1');
  validateId(source.id, 'lesson.id');
  validateText(source.title, `${source.id}.title`);
  assert(Object.hasOwn(PRESENTATIONS, source.kind), source.id, `unknown kind ${source.kind}`);
  validateSpeech(source.speech, `${source.id}.speech`);
  // A text-only case study omits media until its speech is rendered; other kinds need their audio clock.
  if (source.media !== undefined || source.kind !== 'case-study') validateMedia(source.media);
  validateObject(source.lesson, `${source.id}.lesson`);
  validateText(source.lesson.name, 'lesson.name');
}

function validateSpeech(speech, at) {
  validateFields(speech, ['voice', 'speed', 'pronunciations'], at);
  validateText(speech.voice, `${at}.voice`);
  assert(Number.isFinite(speech.speed) && speech.speed > 0, `${at}.speed`, 'must be positive');
  validateObject(speech.pronunciations, `${at}.pronunciations`);
  for (const [word, spoken] of Object.entries(speech.pronunciations)) {
    validateText(word, `${at}.pronunciations`);
    validateText(spoken, `${at}.pronunciations.${word}`);
  }
}

function validateMedia(media) {
  validateFields(media, ['audio', 'captions', 'script'], 'media');
  for (const key of ['audio', 'captions', 'script']) {
    const path = media[key];
    validateText(path, `media.${key}`);
    assert(/^\/assets\/[a-zA-Z0-9_./-]+$/.test(path) && !path.split('/').includes('..'),
      `media.${key}`, 'must be a local /assets/ path');
  }
}

function validateVisualPackage(source, visuals) {
  validateFields(visuals, ['version', 'presentation', 'resources', 'scenes'], `${source.id}.visuals`);
  assert(visuals.version === 1, 'visuals.version', 'supported version is 1');
  validateVisualFields(visuals.resources,
    [...ROOT_FIELDS, 'audio', 'captions', 'script', 'voice', 'speed', 'pronunciations', 'speech_sha256'],
    'visuals.resources');
  validateVisualFields(visuals.presentation, Object.keys(source.lesson), 'visuals.presentation');
  validateMatchingKeys(visuals.scenes, uniqueIds(source.scenes, 'scenes'), 'visuals.scenes');
}

function validateReferences(story, lesson, kind) {
  const parts = lesson.parts || (kind === 'pattern' ? ['Context', 'Problem', 'Solution', 'Consequences'] : []);
  for (const scene of story.scenes) {
    if (scene.part) assert(parts.includes(scene.part), scene.id, `unknown part ${scene.part}`);
    for (const cue of scene.cues) {
      for (const [field, collection] of [['diagram', 'diagrams'], ['slide', 'slides']]) {
        const reference = cue[field] || scene[field];
        if (reference) {
          assert(Object.hasOwn(story[collection] || {}, reference),
            `${scene.id}.${cue.id}.${field}`, `missing ${collection} entry ${reference}`);
        }
      }
    }
  }
}

/** Report whether generated speech matches a compiled story; throw when it must be rendered again.
 * A text-only story (no media) must not keep a timing file from an earlier rendering.
 */
function checkSpeech(id, story, timing) {
  const render = `render audio, captions, and timing with scripts/render-explainer-narration.py --topic ${id}`;
  if (!story.audio) {
    assert(!timing, id, 'generated timing exists without a media block; restore the media paths or delete the stale timing');
    return `${id}: valid script and visual references; text only, speech not yet rendered`;
  }
  assert(timing, id, `no generated timing; ${render}`);
  assert(timing.speech_sha256 === story.speech_sha256, id, `speech changed; ${render}`);
  return `${id}: valid script, visual references, and current speech`;
}

// Only speech inputs and ordering invalidate audio. Object key order, descriptions,
// navigation, code, drawings, and animation commands do not affect this digest.
// `spoken` holds the directed cues (directedCues); a cue without directions adds nothing,
// so lessons rendered before cues could be directed keep their digest.
function speechFingerprint(story, spoken = {}) {
  const pronunciations = Object.entries(story.pronunciations).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const scenes = story.scenes.map(scene => [
    scene.id, scene.cues.map((cue) => {
      const directed = spoken[`${scene.id}/${cue.id}`];
      return [cue.id, cue.text, cue.pause_after ?? 0.55, ...(directed === undefined ? [] : [directed])];
    }),
  ]);
  const speech = [story.voice, story.speed, pronunciations, scenes];
  return createHash('sha256').update(JSON.stringify(speech)).digest('hex');
}

function assert(ok, at, message) {
  if (!ok) throw new Error(`${at}: ${message}`);
}
function validateObject(value, at) {
  assert(value && typeof value === 'object' && !Array.isArray(value), at, 'expected an object');
}
function validateText(value, at) {
  assert(typeof value === 'string' && value.trim(), at, 'expected nonempty text');
}
function validateId(value, at) {
  assert(typeof value === 'string' && /^[a-z][a-z0-9_-]*$/.test(value), at, 'expected a stable lowercase ID');
}
function validateFields(value, allowed, at) {
  validateObject(value, at);
  for (const key of Object.keys(value)) assert(allowed.includes(key), `${at}.${key}`, 'unknown field');
}
function uniqueIds(items, at) {
  assert(Array.isArray(items) && items.length, at, 'expected a nonempty list');
  const seen = new Set();
  for (const item of items) {
    validateObject(item, at);
    validateId(item.id, `${at}.id`);
    assert(!seen.has(item.id), at, `duplicate ID ${item.id}`);
    seen.add(item.id);
  }
  return seen;
}
function validateVisualFields(value, reserved, at) {
  validateObject(value, at);
  for (const key of Object.keys(value)) {
    assert(!reserved.includes(key), `${at}.${key}`, 'belongs in the readable narration, not the visual package');
  }
}
function validateMatchingKeys(value, expected, at) {
  validateObject(value, at);
  for (const key of Object.keys(value)) assert(expected.has(key), at, `unknown reference ${key}`);
  for (const key of expected) assert(Object.hasOwn(value, key), at, `missing visual for ${key}`);
}

module.exports = { compileLesson, checkSpeech, speechFingerprint };

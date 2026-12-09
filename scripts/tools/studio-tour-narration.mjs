#!/usr/bin/env node
/**
 * A guided tour's speech, in the shape scripts/render-explainer-narration.py renders.
 *
 *   node scripts/tools/studio-tour-narration.mjs <tour-id>   prints the storyboard of _data/studio_tours/<tour-id>.yml
 *
 * The renderer runs this for `--tour <tour-id>`, so a tour never needs a copy under _data/narrations/ (which the
 * site's narration compiler would check as a lesson). A step is a scene; a cue keeps its id, `say` and `pause_after`;
 * the script's `speech` block gives voice, speed and pronunciations. The media paths come from the script's `media`
 * block, or default to the tour's id. The tests use `tourAudioProblem` to keep a rendered timing file in step with
 * the script.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTour } from '../../js/architecture-studio/tour-spec.mjs';

const require = createRequire(import.meta.url);
const { speechFingerprint } = require('../narration/compile.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Silence around each cue in a tour's recording, in seconds. The player seeks to a cue and stops it by position, so
 * the lead keeps a seek off the first word and the guard keeps a stop that comes late (a busy page, 1.5x speed) off the
 * next cue's words. The pauses the student hears between cues are the script's `pause_after`, kept by the player.
 */
export const tourAudioGaps = { cue_lead: 0.15, cue_guard: 2 };

export const renderCommand = id => `python3 scripts/render-explainer-narration.py --tour ${id}`;

/** Where a tour's rendered files go: the script's `media` paths, or the defaults named after its id. */
export function tourMedia(tour) {
  const name = `studio-tour-${tour.id}`;
  return {
    audio: `/assets/audio/${name}.mp3`,
    captions: `/assets/narration/${name}.vtt`,
    script: `/assets/narration/${name}.txt`,
    timing: `/assets/narration/${name}-timing.json`,
    ...tour.media,
  };
}

/** Changes whenever one cue's own speech changes, so a stale timing file can name the cue. */
const cueFingerprint = cue => createHash('sha256').update(JSON.stringify([cue.text, cue.pause_after])).digest('hex').slice(0, 16);

/**
 * The storyboard of a written tour script: `{ title, audio, captions, script, timing, voice, speed, pronunciations,
 * scenes: [{ id, cues: [{ id, text, pause_after, speech_sha256 }] }], speech_sha256 }`. Throws the script checker's
 * error, which names the place, for an invalid script (such as a cue id used twice in one step).
 */
export function tourStoryboard(written) {
  const tour = checkTour(written);
  if (!tour.speech) throw new Error(`${tour.id}: give the tour a speech block (voice, speed, pronunciations) before rendering it`);
  const scenes = tour.steps.map(step => ({
    id: step.id,
    cues: step.cues.map(cue => {
      const spoken = { id: cue.id, text: cue.say, pause_after: cue.pause_after };
      return { ...spoken, speech_sha256: cueFingerprint(spoken) };
    }),
  }));
  const { voice, speed = 1, pronunciations = {} } = tour.speech;
  // `word_marks` asks the renderer for each cue's word times, which place the tour's anchors and subtitles. Each cue's
  // stretch of the recording starts with `cue_lead` and ends with `cue_guard` seconds of silence (see tourAudioGaps).
  const story = {
    title: tour.title, ...tourMedia(tour), voice, speed, pronunciations, word_marks: true, ...tourAudioGaps, scenes,
  };
  return { ...story, speech_sha256: speechFingerprint(story) };
}

/**
 * Why `timing` (a rendered timing file) does not speak the script `written`, naming the first stale cue and the
 * command that renders it again; undefined when every cue has its rendered stretch and the speech is unchanged.
 */
export function tourAudioProblem(written, timing) {
  const story = tourStoryboard(written);
  const rerender = `re-render with: ${renderCommand(written.id)}`;
  const rendered = new Map((timing?.scenes ?? []).flatMap(scene => (scene.cues ?? []).map(cue => [`${scene.id}/${cue.id}`, cue])));
  for (const scene of story.scenes) {
    for (const cue of scene.cues) {
      const key = `${scene.id}/${cue.id}`;
      const entry = rendered.get(key);
      if (!entry) return `${written.id}: cue ${key} has no rendered audio; ${rerender}`;
      if (entry.speech_sha256 !== cue.speech_sha256) {
        return `${written.id}: cue ${key} changed its say or pause_after since the audio was rendered; ${rerender}`;
      }
    }
  }
  if (timing.speech_sha256 !== story.speech_sha256) {
    return `${written.id}: the voice, speed, pronunciations or order of cues changed since the audio was rendered; ${rerender}`;
  }
  return undefined;
}

/** The written script of a tour in _data/studio_tours/. */
export function readTourScript(id) {
  const yaml = require('js-yaml');
  return yaml.load(readFileSync(path.join(root, '_data/studio_tours', `${id}.yml`), 'utf8'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [id, ...extra] = process.argv.slice(2);
    if (!id || extra.length) throw new Error('Usage: node scripts/tools/studio-tour-narration.mjs <tour-id>');
    process.stdout.write(`${JSON.stringify(tourStoryboard(readTourScript(id)))}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

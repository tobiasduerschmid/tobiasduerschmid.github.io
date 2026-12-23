// Keep the questions, crew audio and facial curves on the same recording revision.
import { recordingRevision } from './opening-cues.mjs';
export { recordingRevision };

// The player opens a ship channel, asks a question or requests a repeat.
export const channelPrompts = { intro: 'Go ahead.', repeat: 'Could you say that again?' };
export const studentVoices = { female: 'drama3-female6', male: 'drama3-male-a' };

export function questions(scenario) {
  const prompts = new Map(Object.entries(channelPrompts));
  for (const person of scenario.stakeholders) {
    for (const turn of person.turns) prompts.set(turn.id, turn.label);
  }
  return prompts;
}

export function questionClip(voice, id) {
  return 'ask-' + voice + '-' + id;
}

/**
 * The recordings the crew interview plays at mission `index`, keyed as the interview player reads them. A person or a
 * turn marked `unrecorded` (new in an exercise) is shown as text until it is recorded, so it has no clip, nor has the
 * student's question for it; an unrecorded person's opening asks for no older recording made for that mission.
 */
export function crewRecordings(index, scenario, revision = recordingRevision) {
  const clips = {};
  const unrecorded = new Set(scenario.stakeholders
    .flatMap(person => person.turns.filter(turn => turn.unrecorded || person.unrecorded)).map(turn => turn.id));
  for (const [id] of questions(scenario)) {
    if (unrecorded.has(id)) continue;
    for (const [name, voice] of Object.entries(studentVoices)) {
      clips['student/' + voice + '/' + id] = questionClip(name, id) + '.mp3' + revision;
    }
  }
  for (const person of scenario.stakeholders) {
    if (!person.unrecorded) clips[person.id + '/intro'] = 'intro-' + index + '-' + person.id + '.mp3' + revision;
    for (const turn of person.turns) {
      if (!unrecorded.has(turn.id)) clips[person.id + '/' + turn.id] = turn.id + '.mp3' + revision;
    }
  }
  return clips;
}

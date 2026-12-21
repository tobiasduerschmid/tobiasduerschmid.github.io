// Keep the questions, crew audio and facial curves on the same recording revision.
export { recordingRevision } from './opening-cues.mjs';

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

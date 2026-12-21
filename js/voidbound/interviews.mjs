import { Interview } from '../stakeholder-interview/conversation.mjs';
import { crewScenario } from './crew-dialogue.mjs';

/**
 * Create one conversation per mission. The voyage owns its lifetime. An
 * exercise can pass its own scenario (the crew's with added turns) and a
 * saved snapshot to resume.
 */
export function createInterview(index, { scenario, saved } = {}) {
  return new Interview(scenario ?? crewScenario(index), saved);
}

export function interviewEvidence(session) {
  return [...session.pins].map(id => {
    const { person, turn } = session.entries.get(id);
    return person.name + ' — ' + (turn.evidence ?? turn.reply);
  });
}

// Facial controls shared by the drawn Opera Cast and the wearable Gym heads.
export const interviewEmotions = Object.freeze({
  neutral: { smile: .32, brow: .09, browBias: 0, frown: 0, wide: 0, happy: .15, misery: 0, round: 0 },
  warm: { smile: .94, happy: .78, brow: .16, browBias: .10 },
  concerned: { smile: -.15, misery: .46, wide: .09, brow: .20 },
  thoughtful: { smile: .10, frown: .15, brow: .16, browBias: .08, round: .06 },
  skeptical: { smile: -.09, frown: .27, brow: .14, browBias: .52 },
  surprised: { smile: .04, brow: .58, wide: .56, round: .38 },
});

function validateEmotion(value, owner) {
  if (value !== undefined && (typeof value !== 'string' || !Object.hasOwn(interviewEmotions, value))) {
    throw new Error(owner + ': unknown emotion ' + value);
  }
}

// Validate once at the author/player boundary. Runtime choices can then trust the graph.
export const interviewGestures = ['chest', 'shrug', 'reassure', 'finger', 'temple'];
export const turnKinds = ['Open', 'Probe', 'React', 'Confirm'];
// How the briefing camera travels over a painting before resting on its focal point.
export const openingMoves = ['pan-up', 'pan-down', 'zoom-in', 'zoom-out'];

function requireText(record, fields, location) {
  for (const field of fields) {
    if (typeof record?.[field] !== 'string' || !record[field].trim()) {
      throw new Error(location + ' needs nonempty ' + field);
    }
  }
}

function uniqueId(record, seen, location) {
  const id = record?.id;
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || seen.has(id)) {
    throw new Error(location + ': invalid, reserved, or duplicate id ' + id);
  }
  seen.add(id);
}

// Every requirement slot is necessary. A list within a slot names interchangeable sources.
export function evidenceAvailable(requirements, known) {
  return requirements.every(slot => [slot].flat().some(id => known.has(id)));
}

function checkReferences(refs, turns, owner) {
  if (!Array.isArray(refs)) throw new Error(owner + ': requires must be a list');
  for (const slot of refs) {
    const alternatives = [slot].flat();
    if (!alternatives.length) throw new Error(owner + ' has an empty evidence group');
    for (const id of alternatives) {
      if (!turns.has(id)) throw new Error(owner + ': unknown required turn ' + id);
    }
  }
}

// Work backwards from the required facts. The last question in a possible
// conversation satisfies every slot that accepts it. Its prerequisites must
// have been heard earlier, while all of its blockers must still be unheard.
// Only questions contributing to this particular outcome need to be explored.
function canReach(requirements, turns, forbidden = new Set()) {
  if (!requirements.length) return true;
  const slots = requirements.map(slot => [slot].flat().filter(id => !forbidden.has(id)));
  if (slots.some(slot => !slot.length)) return false;
  for (const id of new Set(slots.flat())) {
    const {turn} = turns.get(id);
    const earlier = slots.filter(slot => !slot.includes(id)).concat(turn.requires ?? [], turn.follows ? [turn.follows] : []);
    const unavailable = new Set([...forbidden, id, ...(turn.unless ?? [])]);
    if (canReach(earlier, turns, unavailable)) return true;
  }
  return false;
}

function checkFace({id, face}) {
  // Older scenes can use the song character's drawn portrait or a named variation.
  if (face == null || typeof face === 'string') return;
  if (typeof face !== 'object' || Array.isArray(face)) throw new Error(id + ': expected a face descriptor');
  for (const field of Object.keys(face)) {
    if (!['appearance', 'accessories'].includes(field)) throw new Error(id + ': unknown face field ' + field);
  }
  if (face.appearance !== undefined &&
      (!face.appearance || typeof face.appearance !== 'object' || Array.isArray(face.appearance))) {
    throw new Error(id + ': face.appearance must be a map of SE Gym traits');
  }
  if (face.accessories !== undefined &&
      (!Array.isArray(face.accessories) || face.accessories.some(item => typeof item !== 'string'))) {
    throw new Error(id + ': face.accessories must be a list of SE Gym accessories');
  }
}

export function indexScenario(scenario) {
  requireText(scenario, ['id', 'title', 'brief'], 'Scenario');
  if (!scenario.stakeholders?.length) throw new Error('Add at least one stakeholder');
  const people = new Set();
  const ids = new Set(['intro','repeat']);
  const turns = new Map();
  for (const person of scenario.stakeholders) {
    uniqueId(person, people, 'Stakeholder');
    checkFace(person);
    requireText(person, ['name', 'role', 'cast', 'voice', 'intro'], person.id);
    validateEmotion(person.introEmotion, person.id);
    if (!Array.isArray(person.turns) || !person.turns.length) throw new Error(person.id + ' needs turns');
    for (const turn of person.turns) {
      uniqueId(turn, ids, person.id);
      requireText(turn, ['label', 'kind', 'reply'], turn.id);
      validateEmotion(turn.emotion, turn.id);
      if (turn.gesture && !interviewGestures.includes(turn.gesture)) throw new Error(turn.id + ': unknown gesture ' + turn.gesture);
      if (!turnKinds.includes(turn.kind)) throw new Error(turn.id + ': unknown kind ' + turn.kind);
      if (turn.keywords && (!Array.isArray(turn.keywords) || turn.keywords.some(w => typeof w !== 'string' || !w.trim()))) {
        throw new Error(turn.id + ': keywords must contain search phrases');
      }
      if (turn.evidence && !turn.reply.includes(turn.evidence)) throw new Error(turn.id + ': evidence must quote the reply');
      turns.set(turn.id, {person, turn});
    }
  }
  for (const {turn} of turns.values()) {
    checkReferences(turn.requires ?? [], turns, turn.id);
    if (turn.follows !== undefined) {
      // Asked in the same breath as the answer, so it belongs to the person who gave it.
      const {person} = turns.get(turn.id);
      if (!Array.isArray(turn.follows) || !turn.follows.length ||
          turn.follows.some(answer => turns.get(answer)?.person !== person || answer === turn.id)) {
        throw new Error(turn.id + ': follows must list answers from the same stakeholder');
      }
    }
    if (turn.unless !== undefined) {
      if (!Array.isArray(turn.unless)) throw new Error(turn.id + ': unless must be a list of turn IDs');
      for (const blocker of turn.unless) {
        if (!turns.has(blocker)) throw new Error(turn.id + ': unknown turn in unless: ' + blocker);
      }
    }
  }
  for (const [id, requirements] of Object.entries(scenario.previousRequirements ?? {})) {
    if (!turns.has(id)) throw new Error('Unknown historical question: ' + id);
    checkReferences(requirements, turns, 'Previous requirements for ' + id);
  }
  for (const id of turns.keys()) {
    if (!canReach([id], turns)) throw new Error('Unreachable follow-up: ' + id);
  }
  for (const beat of scenario.opening?.beats ?? []) {
    // One pan, one zoom, or both, as in `pan-down zoom-in`.
    const moves = beat.move === undefined ? [] : String(beat.move).split(' ');
    if (moves.some(move => !openingMoves.includes(move)) || moves.filter(move => move.startsWith('pan')).length > 1 ||
        moves.filter(move => move.startsWith('zoom')).length > 1) throw new Error(beat.id + ': unknown camera move ' + beat.move);
  }
  const goals = new Set();
  for (const goal of scenario.goals ?? []) {
    uniqueId(goal, goals, 'Goal');
    requireText(goal, ['label', 'feedback'], goal.id);
    if (!Array.isArray(goal.requires) || !goal.requires.length) throw new Error(goal.id + ' needs evidence sources');
    checkReferences(goal.requires, turns, goal.id);
    if (!canReach(goal.requires, turns)) throw new Error('Unreachable evidence for goal: ' + goal.id);
  }
  const debrief = scenario.debrief ?? [];
  if (!Array.isArray(debrief)) throw new Error('debrief must be a list of questions');
  const questions = new Set();
  for (const item of debrief) {
    uniqueId(item, questions, 'Debrief question');
    requireText(item, 'probe' in item ? ['question', 'probe'] : ['question'], 'Debrief question ' + item.id);
  }
  return turns;
}

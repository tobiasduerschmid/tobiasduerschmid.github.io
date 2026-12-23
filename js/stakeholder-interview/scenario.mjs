import { directionProblems } from './expression-cues.mjs';
import { personaStyles, styleTraits } from './persona.mjs';
import { faceDescriptor } from './cast.mjs';

// Facial controls shared by the drawn Opera Cast and the wearable Gym heads, plus how the head sits:
// `nod` dips the chin (negative lifts it), `tilt` leans the head in degrees, `gaze` drops the eyes
// (negative lifts them), `glance` turns them aside, `open` parts the lips and `press` rolls them
// together. A feeling should read at a glance from across a room: a smile may pass 1 on the worn
// heads, and a laugh shows its teeth. Brows stay moderate, because they move with every sentence,
// and most feelings lean the head the same way, so a run of them does not rock it from side to side.
//
// Each face follows what people's faces do. Joy lifts the cheeks as well as the lip corners.
// Sadness raises the inner brows and lets the corners and the gaze fall. Surprise lifts the whole
// brow, shows more of the eye and drops the jaw, and passes quickly. Resolve lowers the brows and
// presses the lips. Doubt lifts one brow and tucks one corner.
// A turn's `emotion` names one of them, and so does each feeling in a spoken direction
// (see expression-cues.mjs).
export const interviewEmotions = Object.freeze({
  neutral: { smile: .32, cornerBias: 0, brow: .09, browBias: 0, frown: 0, wide: 0, happy: .15, misery: 0, round: 0, press: 0, nod: 0, tilt: 0, gaze: 0, glance: 0, open: 0 },
  warm: { smile: 1.14, happy: .85, brow: .14, browBias: .04, tilt: 1.6, nod: .35 },
  amused: { smile: 1.34, happy: 1, brow: .27, browBias: .28, cornerBias: .23, tilt: 2.1, glance: .09 },
  laughing: { smile: 1.5, happy: 1, brow: .36, nod: -1.2, tilt: 1.5, open: .5 },
  wry: { smile: .55, happy: .31, brow: .14, browBias: .5, cornerBias: .46, press: .22, tilt: 2.5, glance: .13 },
  confident: { smile: .65, happy: .48, brow: .07, browBias: .27, cornerBias: .26, wide: -.12, nod: -1.25, tilt: -.82 },
  excited: { smile: 1.45, happy: .89, brow: .54, wide: .68, nod: -.4, tilt: .78, gaze: -.06, open: .1 },
  relieved: { smile: .88, happy: .72, misery: .2, brow: .3, nod: .5 },
  tender: { smile: .66, happy: .49, misery: .34, brow: .24, tilt: 2.7, nod: .68, gaze: .12 },
  wistful: { smile: .28, cornerBias: .14, misery: .46, brow: .23, tilt: 2.7, gaze: .32, glance: .27 },
  sheepish: { smile: .52, happy: .25, misery: .3, brow: .3, browBias: .24, press: .5, nod: 1.2, tilt: -2.5, gaze: .4, glance: -.3 },
  thoughtful: { smile: .04, frown: .26, brow: .2, browBias: .26, round: .12, press: .32, tilt: 3, gaze: -.28, glance: .4 },
  earnest: { smile: .12, misery: .24, brow: .4, wide: .32, nod: .4 },
  concerned: { smile: -.39, misery: .58, wide: .32, brow: .22, browBias: .11, frown: .24, nod: .62, tilt: 1.2 },
  sad: { smile: -.66, misery: .7, brow: .18, nod: 1.7, gaze: .45 },
  hurt: { smile: -.8, misery: .8, brow: .24, wide: .12, press: .2, nod: 2, tilt: 2.5, gaze: .55 },
  weary: { smile: -.16, misery: .42, brow: -.04, nod: 1.4, gaze: .3 },
  sighing: { smile: -.18, misery: .66, brow: -.06, nod: 1.7, gaze: .5 },
  firm: { smile: -.28, frown: .62, brow: -.05, press: .75, nod: .7 },
  exasperated: { smile: -.42, frown: .46, brow: .38, wide: .38, press: .35, nod: -.8, tilt: -2, gaze: -.26 },
  skeptical: { smile: -.2, cornerBias: .3, frown: .34, brow: .2, browBias: .85, press: .3, tilt: 3.5, glance: .1 },
  surprised: { smile: .02, brow: .95, wide: 1, round: .4, open: .2, nod: -1 },
});

// A speaking style belongs to the performer, independently of the backdrop,
// costume or drawing technique (persona.mjs).
export const expressionStyles = Object.freeze(Object.fromEntries(personaStyles.map(name => [name, styleTraits(name)])));

function validateEmotion(value, owner) {
  if (value !== undefined && (typeof value !== 'string' || !Object.hasOwn(interviewEmotions, value))) {
    throw new Error(owner + ': unknown emotion ' + value);
  }
}

function validateExpressions(expressions, words, owner) {
  if (expressions === undefined) return;
  if (!expressions || typeof expressions !== 'object' || Array.isArray(expressions)) {
    throw new Error(owner + ': expressions must map spoken phrases to directions');
  }
  const spans = [];
  for (const [phrase, cue] of Object.entries(expressions)) {
    const label = owner + ': expression on “' + phrase + '”';
    const at = words.indexOf(phrase);
    if (!phrase.trim() || at < 0 || at !== words.lastIndexOf(phrase)) {
      throw new Error(label + ' needs the phrase exactly once');
    }
    const end = at + phrase.length;
    if (spans.some(span => at < span.end && end > span.at)) throw new Error(label + ' overlaps another expression');
    spans.push({at,end});
    if (!cue?.face || Object.keys(cue).some(key => !['face','also','strength','focus'].includes(key))) {
      throw new Error(label + ' expects face, strength and optional also and focus');
    }
    validateEmotion(cue.face, label);
    if (cue.also !== undefined) validateEmotion(cue.also, label);
    if (!Number.isFinite(cue.strength) || cue.strength < .3 || cue.strength > 1.5) {
      throw new Error(label + ' needs strength between 0.3 and 1.5');
    }
    if (cue.focus !== undefined && !['connect','recall'].includes(cue.focus)) {
      throw new Error(label + ' needs focus connect or recall');
    }
  }
}

// Validate once at the author/player boundary. Runtime choices can then trust the graph.
export const interviewGestures = ['chest', 'shrug', 'reassure', 'finger', 'temple'];

function validateGesture({id, gesture, reply, counts}, character) {
  if (gesture === undefined || interviewGestures.includes(gesture)) return;
  const cues = Array.isArray(gesture) ? gesture : [gesture];
  if (!cues.length) throw new Error(id + ': empty gesture list');
  let end = 0;
  for (const cue of cues) {
    const {name, phrase} = cue ?? {};
    if (!character || ![...interviewGestures, 'offer', 'bright', 'quiet'].includes(name)) {
      throw new Error(id + ': unknown gesture ' + (name ?? cue));
    }
    const start = typeof phrase === 'string' && phrase.trim() ? reply.indexOf(phrase) : -1;
    if (start < 0 || start !== reply.lastIndexOf(phrase)) {
      throw new Error(id + ': gesture phrase must appear exactly once in the reply');
    }
    if (start < end) throw new Error(id + ': gesture phrases must be separate and in spoken order');
    end = start + phrase.length;
  }
  if (counts) throw new Error(id + ': a gesture on a phrase reserves the hands for that gesture');
}
export const turnKinds = ['Open', 'Probe', 'React', 'Confirm'];
// How the briefing camera travels over a painting before resting on its focal point.
export const openingMoves = ['pan-up', 'pan-down', 'zoom-in', 'zoom-out', 'push-in'];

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

// A stakeholder is cast from a character sheet (`character`), or described here with a song
// costume (`cast`) and an optional face. cast.mjs reads both into the actor the portrait plays.
function checkCasting(person) {
  const sheet = person.character !== undefined;
  if (sheet && (typeof person.character !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(person.character))) {
    throw new Error(person.id + ': character must name a sheet in _data/stakeholder_cast');
  }
  for (const field of ['cast', 'face', 'expressionStyle']) {
    if (sheet && person[field] !== undefined) throw new Error(person.id + ': ' + field + ' belongs in the character sheet for ' + person.character);
  }
  if (!sheet) {
    requireText(person, ['cast'], person.id);
    faceDescriptor(person.id, person.face);
  }
  if (person.expressionStyle !== undefined && !Object.hasOwn(expressionStyles, person.expressionStyle)) {
    throw new Error(person.id + ': unknown expression style ' + person.expressionStyle);
  }
}

// The speeds every narration player offers (_includes/narration-playback-speeds.html).
export const playbackSpeeds = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2]);

export function indexScenario(scenario) {
  requireText(scenario, ['id', 'title', 'brief'], 'Scenario');
  if (scenario.dialogueSpeed !== undefined && !playbackSpeeds.includes(scenario.dialogueSpeed)) {
    throw new Error('Scenario dialogueSpeed must be one of ' + playbackSpeeds.join(', '));
  }
  if (!scenario.stakeholders?.length) throw new Error('Add at least one stakeholder');
  const people = new Set();
  const ids = new Set(['intro','repeat']);
  const turns = new Map();
  for (const person of scenario.stakeholders) {
    uniqueId(person, people, 'Stakeholder');
    checkCasting(person);
    requireText(person, ['name', 'role', 'voice', 'intro'], person.id);
    validateEmotion(person.introEmotion, person.id);
    validateExpressions(person.introExpressions, person.intro, person.id);
    validateGesture({id:person.id, gesture:person.introGesture, reply:person.intro}, person.character);
    for (const problem of directionProblems({delivery:person.introDelivery, phrasing:person.introPhrasing}, person.intro)) {
      throw new Error(person.id + ': ' + problem);
    }
    if (!Array.isArray(person.turns) || !person.turns.length) throw new Error(person.id + ' needs turns');
    for (const turn of person.turns) {
      uniqueId(turn, ids, person.id);
      requireText(turn, ['label', 'kind', 'reply'], turn.id);
      validateEmotion(turn.emotion, turn.id);
      validateExpressions(turn.expressions, turn.reply, turn.id);
      validateGesture(turn, person.character);
      if (turn.counts !== undefined) {
        if (!turn.counts || typeof turn.counts !== 'object' || Array.isArray(turn.counts)) {
          throw new Error(turn.id + ': counts must map spoken phrases to finger counts');
        }
        for (const [phrase,count] of Object.entries(turn.counts)) {
          if (!Number.isInteger(count) || count < 1 || count > 4) {
            throw new Error(turn.id + ': count on “' + phrase + '” must be between one and four fingers');
          }
          if (!phrase.trim() || turn.reply.split(phrase).length !== 2) {
            throw new Error(turn.id + ': counting phrase “' + phrase + '” must appear exactly once in the reply');
          }
        }
      }
      if (!turnKinds.includes(turn.kind)) throw new Error(turn.id + ': unknown kind ' + turn.kind);
      if (turn.keywords && (!Array.isArray(turn.keywords) || turn.keywords.some(w => typeof w !== 'string' || !w.trim()))) {
        throw new Error(turn.id + ': keywords must contain search phrases');
      }
      if (turn.evidence && !turn.reply.includes(turn.evidence)) throw new Error(turn.id + ': evidence must quote the reply');
      // The portrait wears what the voice is told to feel, so a direction it cannot show is an authoring slip.
      for (const problem of directionProblems(turn, turn.reply)) throw new Error(turn.id + ': ' + problem);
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
    // One pan, one zoom, or both, as in `pan-down zoom-in`. A `push-in` is a pan and a zoom of its own.
    const moves = beat.move === undefined ? [] : String(beat.move).split(' ');
    if (moves.some(move => !openingMoves.includes(move)) || moves.filter(move => move.startsWith('pan')).length > 1 ||
        moves.filter(move => move.startsWith('zoom')).length > 1 || moves.includes('push-in') && moves.length > 1) throw new Error(beat.id + ': unknown camera move ' + beat.move);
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

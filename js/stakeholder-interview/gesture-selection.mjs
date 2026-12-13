// Use the directed words, including the beginning of a multi-word stress
// whose loudest vowel may be on its last word. Keep context in this clause.
function spokenPoint({at, start = at, span}, text, marks) {
  const first = marks.findIndex(([, , end]) => end > start + .01);
  if (first < 0 || marks[first][1] > at + .08) return;
  let next = first + 1;
  while (next < marks.length && marks[next][1] < start + span - .02) next++;
  const from = marks[first][0], to = marks[next]?.[0] ?? text.length;
  const words = text.slice(from,to).split(/[.!?,;:—]/)[0].trim();
  const before = text.slice(0,from).split(/[.!?,;:—]/).at(-1);
  return {words, clause:(before + words).split(/\s+/).slice(-9).join(' ')};
}

const filler = /^(?:a|an|the|it|its|is|was|by|for|and|but|or|to|on|of|in|when|who|so|just|well|okay|that|this|there|really|do|should|yes|obviously|i|i'm|i'll|he|she|they|we|my|her|his)$/;
const number = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b/;
const measure = /\b(?:whole|once|twice|single|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/;
const contrast = /\b(?:second|last|next|either|other|after|both|every|more|less|different|separate|instead|rather|never|nothing|nobody|neither|not)\b/;
const feeling = /\b(?:alone|sorry|afraid|friend|hate|hated|hurt|worse|wrong|worry|bothering|owe|glad|proud|happy|happiest)\b/;
const personal = /\b(?:mine|myself|my own|(?:for|without) me|i(?:'d| (?:just|really|don't|didn't|would|can))? (?:want|need|hope|wish|feel|felt|care|prefer|regret|love|miss|wait|rather))\b/;
const subdued = /^(?:hurt|sad|weary|wistful|sheepish|concerned|tender)$/;
const lively = /^(?:excited|amused|surprised|relieved)$/;
const positive = /\b(?:glad|perfect|delighted|happy|happiest|surprise)\b/;
const negative = /\b(?:no|not|nothing|never|hate|hurt)\b|n't\b/;

function purpose(beat, text, marks) {
  const {face, strength} = beat;
  const emphatic = strength >= 1;
  if (!text || !marks.length) {
    // With no reliable transcript, reserve the arms for a directed stress.
    if (!emphatic || subdued.test(face)) return;
    return lively.test(face) ? 'delight' : 'explanation';
  }
  const point = spokenPoint(beat,text,marks);
  if (!point || !point.words || filler.test(point.words)) return;
  const {words,clause} = point;
  const privateThought = feeling.test(words) || personal.test(clause) || words === 'me';
  if (subdued.test(face)) return privateThought ? 'admission' : undefined;
  if ((lively.test(face) || face === 'warm') && positive.test(words) && !negative.test(clause)) return 'delight';
  const quantity = measure.test(words) || number.test(words);
  if (privateThought && !quantity) return 'commitment';
  if (contrast.test(words)) return 'contrast';
  if (quantity || /\b(?:first|before|between|same|only)\b/.test(words)
      || /\b(?:because|means|until|unless|example|if)\b/.test(clause)) return 'explanation';
  if (emphatic && lively.test(face) && !negative.test(clause)) return 'delight';
  if (emphatic && (face === 'firm' || face === 'confident' || words.includes(' '))) return 'explanation';
}

/** Only an explicit direction raises fingers. Resolve it on the recorded
 * first word, keeping the hand up through the rest of the named phrase. */
export function countSequences(counts, text, marks) {
  if (!counts || !text || !marks?.length) return [];
  const cues = [];
  for (const [phrase,count] of Object.entries(counts)) {
    const from = text.indexOf(phrase);
    if (from < 0 || from !== text.lastIndexOf(phrase) || !Number.isInteger(count) || count < 1 || count > 4) continue;
    const words = marks.filter(([offset]) => offset >= from && offset < from+phrase.length);
    if (words[0]?.[0] !== from) continue;
    cues.push({at:words[0][1], until:words.at(-1)[2], count});
  }
  const sequences = [];
  for (const cue of cues.sort((a,b) => a.at-b.at)) {
    const previous = sequences.at(-1);
    // A short comparison fits in a single reach. A longer interruption
    // gives the speaker time to lower the arm and start afresh.
    if (previous && cue.at-previous.at(-1).until < 2.6) previous.push(cue);
    else sequences.push([cue]);
  }
  return sequences;
}

/** A hand can make a comparison, share a reaction or own an admission.
 * Choose the clearest points first, then put them back in speaking order.
 * Most vocal stresses need only the head and brow. */
export function selectGestures(beats, {text = '', marks = [], duration, pace, gesture, after}) {
  const directed = beats.some(beat => beat.accent);
  const caption = text.toLowerCase().replace(/[’‘]/g,"'").replace(/[“”"]/g,' ');
  const choices = [];
  for (const beat of beats) {
    if (beat.at < after || beat.at > duration-1.12 || beat.occupied) continue;
    if (!beat.accent && (directed || gesture || beat.strength < .37)) continue;
    const intent = purpose(beat,caption,marks);
    if (!intent) continue;
    const priority = beat.strength + .18*(beat.dip ?? 1) + (intent === 'explanation' ? 0 : .12);
    choices.push({...beat,intent,priority});
  }
  choices.sort((a,b) => b.priority-a.priority);
  const selected = [];
  for (const point of choices) {
    const inward = point.intent === 'admission' || point.intent === 'commitment';
    if (inward && gesture?.name === 'chest') continue;
    if (selected.some(other => Math.abs(point.at-other.at) < 8.5/pace
        || (inward && (other.intent === 'admission' || other.intent === 'commitment'))
        || point.intent === other.intent)) continue;
    selected.push(point);
    if (!directed) break;
  }
  return selected.sort((a,b) => a.at-b.at);
}

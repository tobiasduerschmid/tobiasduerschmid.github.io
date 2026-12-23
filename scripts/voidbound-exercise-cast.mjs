/**
 * Directions for the lines the five exercises add: the crew's bridge lines, interview openings and answers, check-in
 * framings and payoffs. Each speaker talks from their own post. Sophia's lines take one direction per sentence, in
 * the curious, thinking-aloud register Tobias chose for her; nobody sounds amused at the student.
 */
export const exerciseDirections = {
  // Bridge scenes.
  'bridge-new-instrument': 'warm relief, then brisk, a father who knows his daughter is waiting',
  'bridge-keep-watching': 'focused and keen, a pilot plotting a course, steady about the pods',
  'bridge-builders-machine': 'calm and grateful, then purposeful, handing over the last task',

  // Exercise 2, The New Instrument.
  'intro-1-engineer': 'practical and ready, an engineer who can switch it on tonight',
  'intro-1-captain': 'measured, protective, wants a quiet night',
  'intro-1-sophia': ['wondering, warm, eager'],
  'heat-question': ['thinking aloud, curious', 'reasoning it through', 'determined, warm'],
  'replay-same': ['serious, careful', 'firm, precise'],
  'heat-connect': 'matter of fact, an engineer who has read the camera’s manual',
  'optical-wear': 'plain and practical, a heads-up about what comes next',
  'fewer-parts': 'calm and cautious, a captain who has to trust every change',

  // Exercise 3, Keep Watching the Star.
  'intro-2-pilot': 'keen and focused, a pilot who flies by that beam',
  'intro-2-engineer': 'dry and weary, fond of an old machine',
  'intro-2-sophia': ['intrigued, precise', 'earnest, a little worried'],
  'kw-light-need': 'precise about timing, a pilot who knows what flying blind means',
  'kw-froze': 'thoughtful, recalling, a little uneasy',
  'kw-every-reading': ['precise, earnest', 'thinking aloud, relaxed', 'concerned, careful'],
  'kw-archive-stops': 'matter of fact, an engineer who knows the drive’s habits',
  'kw-memory': 'brisk and practical, firm on the limit',

  // Exercise 4, Last Light.
  'intro-3-pilot': 'focused and steady, a pilot talking two pods home',
  'intro-3-sophia': ['hopeful, calling over the radio', 'warm, proud'],
  'last-light-docking': 'precise and firm, an engineer stating the docking rule',
  'last-light-budget': 'brisk and precise, counting the ticks, grave on the last sentence',
  'last-light-first': 'firm and quiet, a captain who has already decided',
  'last-light-less': 'steady, sober, choosing rather than hoping',
  'last-light-voice': 'focused, a pilot about what he needs to steer the teams in',
  'last-light-charts': ['earnest, explaining', 'precise, thinking aloud', 'serious, asking for honesty'],

  // Exercise 5, The Builders' Machine.
  'intro-4-hana': ['curious, intrigued'],
  'bm-probes': ['explaining, curious', 'precise, intent'],
  'bm-change': ['thinking aloud, a little uncertain', 'hopeful, curious'],
  'intro-4-pilot': 'thoughtful, a pilot measuring the distance',
  'bm-link': 'precise about timing, a pilot who knows the link, grave on the relay',
  'intro-4-engineer': 'tired but satisfied, quietly',
  'bm-clocks': 'matter of fact, an engineer who checked it herself',
  'intro-4-captain': 'measured, protective',
  'bm-worry': 'calm and grave, a captain naming the real danger',

  // Check-in framings, said before a question from an earlier exercise.
  'checkin-new-instrument-air': 'friendly and direct, an engineer passing on a colleague’s question',
  'checkin-new-instrument-tactics': 'friendly, brief',
  'checkin-keep-watching-change-cost': ['thinking aloud, curious'],
  'checkin-keep-watching-layer-bypass': ['curious, thoughtful'],
  'checkin-last-light-styles': 'thoughtful, a pilot with something on his mind',
  'checkin-last-light-retry': 'brief, thoughtful',
  'checkin-builders-machine-overload': 'friendly and direct, an engineer returning to the docking',
  'checkin-builders-machine-queue': 'friendly, brief',

  // Payoffs, said when the design first works.
  'payoff-new-instrument': ['realising, intrigued', 'delighted, thinking aloud', 'amazed, certain'],
  'payoff-keep-watching': 'relieved and keen, a pilot who can see his way',
};

/** Sophia's spoken form: the first sentence's direction opens the line, and each later sentence gets its own. */
export function sophiaSentences(words, tags, where) {
  const sentences = words.match(/[^.!?]+[.!?]+(?:\s|$)/g)?.map(sentence => sentence.trim()) ?? [words];
  if (sentences.join(' ') !== words.trim() || sentences.length !== tags.length) {
    throw new Error(`Give Sophia one direction per sentence in ${where}: ${sentences.length} sentences, ${tags.length} directions`);
  }
  const phrasing = Object.fromEntries(sentences.slice(1).map((sentence, i) => [sentence, `[${tags[i + 1]}] ${sentence}`]));
  return { direction: tags[0], phrasing };
}

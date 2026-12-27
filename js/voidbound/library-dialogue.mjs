import { lessons } from './library-lessons.mjs';
import { concepts } from './library-concepts.mjs';

// Keep this vocabulary local. The classroom edition needs no network or model download.
const normalize = text => text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const vocabulary = [];
function index(lesson, terms, concept) {
  for (const term of terms) vocabulary.push({ key: normalize(term), lesson, concept });
}

for (const lesson of lessons) {
  for (const concept of concepts.filter(entry => entry.lesson === lesson.id)) {
    index(lesson, [concept.term, ...concept.keywords], concept);
  }
  index(lesson, [lesson.title, lesson.question, ...lesson.keywords]);
}
const aliases = {
  air: ['air service', 'air supply', 'dead air', 'backups', 'both copies', 'rail', 'rails', 'power cut', 'power outage', 'controllers', 'crash', 'fault tolerance'],
  queue: ['the signal', 'coordinator', 'queue', 'queues', 'queued', 'deadlines', 'blocking', 'async', 'schedule', 'ticks', 'process faster'],
  retry: ['double echo', 'same order', 'retries', 'repeated', 'duplicates', 'reply gets lost', 'reply is lost', 'send twice', 'launch', 'pods'],
  overload: ['last light', 'degrade', 'overloaded', 'too much work', 'ten ticks', 'both air checks', 'prioritization'],
  tactics: ['tactics', 'architectural tactic', 'detect a failure', 'system qualities', 'reliability', 'health check'],
  styles: ['architectural pattern', 'architectural patterns', 'styles', 'architecture pattern', 'architecture patterns', 'pub sub', 'pubsub', 'layer', 'events'],
  tradeoffs: ['trade offs', 'tradeoffs', 'record decision', 'defend my decision', 'architecture', 'patch', 'kite'],
};
for (const lesson of lessons) index(lesson, aliases[lesson.id]);
vocabulary.sort((a, b) => b.key.length - a.key.length || Number(!!b.concept) - Number(!!a.concept));

const contrasts = [
  [/\bping\b/, /\bheartbeats?\b/, 'tactics',
    'With ping-echo I ask for a reply. With a heartbeat the other component sends a signal on its own schedule. Both can detect silence. If the outbound link breaks while the return link still works, heartbeats can reach me even though my pings can’t get through.'],
  [/\b(blocking|synchronous)\b/, /\b(queue|queued|asynchronous|async)\b/, 'queue',
    'In a blocking call, the coordinator waits until the archive replies or the call fails. With an asynchronous queue, it can release another job while the archive is still waiting. What determines which of those jobs actually runs first?'],
  [/\bstyles?\b/, /\btactics?\b/, 'styles',
    'A style sets rules for how parts fit together. A tactic targets a measurable quality. I can use a client-server style for chart requests, then add a spare server as an availability tactic. Which choice would you test by cutting the power?'],
  [/\bqueues?\b/, /\b(pub ?sub|publish subscribe|publish and subscribe|subscribers?)\b/, 'styles',
    'Imagine three workers sharing a queue. Each job goes to one worker. Now give each worker a separate subscription to a docking event. All three can react to the same event. Do you need one job done or several systems notified?'],
  [/\b(redundancy|replicas?|replication|backups?)\b/, /\b(failover|fail over)\b/, 'air',
    'Redundancy gives me another copy. Failover is how I switch to it. A spare radio in a locker gives the crew redundancy. If the operator cannot reach it in time, the spare alone won’t keep the conversation going.'],
  [/\b(load shedding|shed load)\b/, /\b(degrad\w+|reduced service)\b/, 'overload',
    'I can shed load by turning away some requests. I can also degrade service by sending a smaller chart to everyone. Shedding optional work is one way to degrade gracefully. Which parts of the guidance message must reach both pods?'],
];

function reply(lesson, kind, text = lesson[kind]) {
  return { lesson, kind, text };
}

// The flight recorder is optional context. Return to the same lesson.
export const flightQuestions = {
  jump: 'How did we survive the jump?',
  orbit: 'How did we get into orbit?',
  damage: 'What did the rock damage?',
};

function flightRecord(words, lesson) {
  if (/\b(orbit|orbital|400 km|four hundred kilometres|too close)\b/.test(words)) {
    return reply(lesson, 'orbit', 'Our planned exit a quarter of a light-year from the star never opened. As the bubble collapsed, backup guidance set our exit speed and direction. A short thruster burn put us in a temporary orbit 400 kilometres up. We’re falling, but moving sideways fast enough to keep missing the surface.');
  }
  if (/\b(rock damage|fragment damage|main antenna|short range antenna|antenna damage|lost the antenna|what broke)\b/.test(words)) {
    return reply(lesson, 'damage', 'The fragment knocked out our main antenna and damaged a power line. A breaker tripped to isolate the fault. Both oxygen controllers lost power. We can still talk to the survey probe through a separate short-range antenna, but that link is unreliable.');
  }
  if (/\b(warp|jump|emergency exit|superluminal|light speed|lightspeed|collision|survive the rock)\b/.test(words)) {
    return reply(lesson, 'jump', 'Our ship barely moved inside the bubble. The bubble carried us twelve light-years in twelve seconds. Debris disturbed its front edge, so the drive shut down automatically. That sudden slowdown was the corridor collapsing. Only then did a fragment hit us, at a much lower relative speed.');
  }
}

function explain({ lesson, concept }, kind) {
  return { lesson, concept, kind, text: (concept ?? lesson)[kind] };
}

function choose(lesson, words) {
  words = words.replace(/^(i think (its |it is )?|i choose |my answer is )/, '');
  const exact = lesson.check.choices.find(choice => normalize(choice.label) === words);
  if (exact) return exact;
  // A bare number might be a calculated answer. Never grade it as an option number.
  const option = words.match(/^(?:(?:option|answer|choice) (one|two|three|1|2|3|a|b|c)|(?:the )?(first|second|third)(?: one)?)$/);
  if (option) {
    const labels = [['one', '1', 'a', 'first'], ['two', '2', 'b', 'second'], ['three', '3', 'c', 'third']];
    return lesson.check.choices[labels.findIndex(values => values.includes(option[1] ?? option[2]))];
  }
}

/**
 * The library's topic for a typed question, by the same vocabulary `ask` uses: `{ lessonId, title, term }` (`term` is
 * the matched concept's, when a concept matched), or null when no word of the question is in the vocabulary.
 */
export function topicOf(question) {
  const phrase = ' ' + normalize(question) + ' ';
  const match = vocabulary.find(({ key }) => phrase.includes(' ' + key + ' '));
  return match ? { lessonId: match.lesson.id, title: match.lesson.title, term: match.concept?.term ?? null } : null;
}

export function ask(question, previous) {
  const words = normalize(question);
  const current = previous.lesson;
  const checking = previous.kind === 'check' || previous.kind === 'retry';
  if (checking) {
    const choice = choose(current, words);
    if (choice) return reply(current, choice.correct ? 'correct' : 'retry', choice.feedback);
  }

  const record = flightRecord(words, current);
  if (record) return record;

  if (/\b(apply (it |this |that )?(here|to)|this ship|aboard|on (the )?wanderer|which (style|tactic)|what (style|tactic))\b/.test(words)) {
    const subject = /\bstyles?\b/.test(words) ? lessons.find(item => item.id === 'styles')
      : /\btactics?\b/.test(words) ? lessons.find(item => item.id === 'tactics') : current;
    return reply(subject, 'apply', '');
  }
  if (/\b(mission hint|this mission|my (repair|design|test|mission)|what (do i|should i) do|what next|im stuck|help me|im lost)\b/.test(words)) {
    return reply(current, 'coach', '');
  }
  const phrase = ' ' + words + ' ';
  const match = vocabulary.find(({ key }) => phrase.includes(' ' + key + ' '));
  const lesson = match?.lesson ?? current;
  const context = match ?? previous;
  if (/\b(drill|practice|let me try)\b/.test(words)) return reply(lesson, 'drill', '');
  if (/\b(quiz|test me|check my understanding|prediction|challenge me)\b/.test(words)) {
    return reply(lesson, 'check', lesson.check.prompt);
  }
  if (/\b(hint|clue|nudge)\b/.test(words)) return reply(lesson, 'hint');
  for (const [one, two, id, comparison] of contrasts) {
    if (one.test(words) && two.test(words)) return reply(lessons.find(entry => entry.id === id), 'compare', comparison);
  }
  if (/\b(examples?|walk me through|show me how|simpler|explain differently)\b/.test(words)) return explain(context, 'example');
  if (/\b(costs?|downsides?|risks?|drawbacks?|disadvantages?|catch|what could go wrong)\b/.test(words)
    || /^(whats |what is |show me )(the |its |that )?trade ?off$/.test(words)
    || /\btrade ?offs? (of|with|for|in)\b/.test(words)) {
    const target = vocabulary.find(({ key, concept }) => concept && phrase.includes(' ' + key + ' '));
    return explain(target ?? (lesson.id === 'tradeoffs' ? previous : context), 'cost');
  }
  if (match?.concept) return explain(match, 'answer');
  if (match) return reply(lesson, 'answer');
  if (/^(why|how so|tell me more|more|how does (this|it|that) work|i dont understand|can you explain|go on)$/.test(words)) {
    return explain(previous, previous.kind === 'example' ? 'cost' : 'example');
  }
  if (checking) return reply(current, 'retry', 'I couldn’t match that answer. Choose a response below or say “the first one”, “the second one” or “the third one”.');
  if (/^(hello|hi|hey|help|who are you|what can you do)( lyra)?$/.test(words)) {
    return reply(current, 'help', 'I’m Lyra, the ship’s computer. I can explain our software, walk through an example or check your understanding. Ask about a topic or choose a question below.');
  }
  return reply(current, 'unknown', 'I don’t recognize that question in my ship library. Try a term like “failure domain” or “message queue”, or choose a topic. You can also ask me for a mission hint.');
}

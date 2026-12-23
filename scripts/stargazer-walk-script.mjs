#!/usr/bin/env node
// Prints one Stargazer exercise's walk in play order as Markdown, for the reader of design section 23: every moment
// with where it happens, who speaks, what it adds to what the student knows, and every line on screen.
//
//   LANG=en_US.UTF-8 node scripts/stargazer-walk-script.mjs dead-air > /path/to/walk.md
//
// The reader's brief: "You are a first-year student. You know only what this script has shown you so far. At every
// line, write what you think is going on, what you expect next, and how you would answer and why. Mark every line
// where you had to guess, felt told the answer, or met a word you did not know."
import { exercises, loadEntry } from '../js/voidbound/exercise-registry.mjs';

const id = process.argv[2];
if (!exercises.some(exercise => exercise.content.id === id)) {
  console.error('Usage: node scripts/stargazer-walk-script.mjs <exercise id>\nExercises: ' + exercises.map(item => item.content.id).join(', '));
  process.exit(1);
}

const entry = await loadEntry(id);
const ledger = await entry.loadLedger();
const src = await ledger.sources();
const arriving = (items, momentId) => items.filter(item => item.by === momentId);
const out = [`# ${entry.content.title}: the walk`, '', 'Every line the student reads, in the order they meet it.', ''];

for (const moment of ledger.moments) {
  const who = moment.speaker ? ` · ${moment.speaker}` : '';
  out.push(`## ${moment.where}${who}`, '');
  const terms = arriving(ledger.vocabulary, moment.id).map(item => item.id);
  const facts = arriving(ledger.facts, moment.id).map(item => item.text);
  if (terms.length) out.push(`*New words:* ${terms.join(', ')}.`, '');
  if (facts.length) out.push(`*The student now knows:* ${facts.join(' ')}`, '');
  if (moment.question) out.push('*A question to answer.*', '');
  for (const line of moment.text(src).filter(text => text.trim())) out.push('> ' + line.replace(/\n/g, ' '), '');
}

console.log(out.join('\n'));

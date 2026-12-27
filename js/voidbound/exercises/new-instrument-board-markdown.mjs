// Exercise 2 on one board: the readable script, docs/stargazer-exercise-2-script.md, generated from the script's data
// (new-instrument-board-script.mjs) so it never drifts; scripts/write-stargazer-exercise-2-script.mjs writes it and a
// test fails when the file and the data differ.
import { CONCEPTS, GIVEN, LINES, MODEL_SENTENCE, PALETTE, SCENARIOS, SCENARIO_MEASURES, SCRIPT_SECTIONS, TALKS, WINDOWS, DEFAULT_WINDOW } from './new-instrument-board-script.mjs';

const md = item => `- \`${item.id}\` **${item.speaker}**${item.mood ? ` (${item.mood})` : ''}: ${item.text}`;

/** The script as Markdown, part by part and heading by heading, then the data its choices rest on. */
export function scriptMarkdown() {
  const out = ['# Stargazer, exercise 2 (A New Instrument Before Dawn): the script', '',
    'Generated from `js/voidbound/exercises/new-instrument-board-script.mjs` by `node scripts/write-stargazer-exercise-2-script.mjs`. Edit the data, then run the script; a test fails when this file and the data differ.', '',
    'Each line: its key, the speaker, the feeling for voice and face, and the words. `{name}` is filled from the student’s own replays and Kite’s clock. Which line is said when is the logic’s (`new-instrument-board-understand.mjs`, `-requirements.mjs`, `-goals.mjs`, `-ending.mjs`); the ledger’s paths (`new-instrument-board-ledger.mjs`) play every line in order. All lines are on screen as text until they are recorded.', ''];
  let part = null;
  for (const section of SCRIPT_SECTIONS) {
    const lines = section.ids.map(id => LINES[id]);
    if (lines[0].part !== part) { part = lines[0].part; out.push(`## ${part}`, ''); }
    out.push(`### ${section.title}`, '', ...lines.map(md), '');
  }
  out.push('## The data the choices rest on', '');
  out.push('### The talks', '', ...Object.entries(TALKS).map(([who, talk]) => `- ${who}: ${talk.questions.map(q => `\`${q.ask}\` → ${q.answer.map(id => `\`${id}\``).join(', ')}`).join('; ')}`), '');
  out.push('### The scenarios', '', `*${SCENARIOS.changing.name}* (${SCENARIOS.changing.quality}): ${SCENARIOS.changing.sentence}`, '');
  for (const [id, part] of Object.entries(SCENARIOS.changing.parts)) {
    out.push(part.given ? `- ${part.name} (${id}), filled in: “${part.given}”` : `- ${part.name} (${id}): ${part.cards.map(card => `“${card.text}”${card.ok ? ' (right)' : ''} → \`${card.line}\``).join('; ')}`);
  }
  out.push('', `*${SCENARIOS.keeping.name}* (${SCENARIOS.keeping.quality}), two scenarios:`, '');
  for (const row of SCENARIOS.keeping.rows) {
    out.push(`- ${row.sentence}`, ...Object.entries(row.parts).map(([id, part]) => `  - ${part.name} (${id}): ${part.cards.map(card => `“${card.text}”${card.ok ? ' (right)' : ''} → \`${card.line}\``).join('; ')}`));
  }
  out.push('', `Measures: nine in ten dims (${SCENARIO_MEASURES.heatShare}); once heat is built, the next instrument within what is left of Kite’s ${SCENARIO_MEASURES.minutesToDawn} minutes.`, '');
  out.push('### The palette and Match’s dial', '', ...PALETTE.map(entry => `- from goal ${entry.from}: ${entry.words}`), '',
    `Match’s window: one of ${WINDOWS.join(', ')} ms; a new Match comes set to ${DEFAULT_WINDOW} ms.`, '');
  out.push('### Ask', '', ...Object.values(CONCEPTS).map(concept => `- ${concept.name} (from \`${concept.offeredBy}\`): ${concept.lines.map(id => `\`${id}\``).join(', ')}. Picture: ${concept.picture}`), '');
  out.push('### What a design gives up, and the model sentence', '', 'How heat joins:', '', ...Object.entries(GIVEN.join).map(([key, text]) => `- ${key}: ${text}`), '',
    'Who carries the laser:', '', ...Object.entries(GIVEN.laser).map(([key, text]) => `- ${key}: ${text}`), '',
    'The model sentence, by who carries the laser:', '', ...Object.entries(MODEL_SENTENCE).map(([key, text]) => `- ${key}: ${text}`), '');
  return out.join('\n');
}

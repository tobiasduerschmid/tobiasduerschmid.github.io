/**
 * Every line of exercise 2 to record, found by walking the game's own logic on the ledger's paths
 * (js/voidbound/exercises/new-instrument-board-ledger.mjs), in the forms exercise 1's recording scripts take:
 *
 *   kite     { spoken: [{ id, text, from, numbers }], templates: [{ id, text, pieces }] }   as stargazer-kite-board-lines.mjs
 *   crew     [{ clip, id, speaker, mood, text }]                                         as board-crew-wordings.mjs
 *   student  [{ id, text }]                                     the ids and words render_board_student.py records in both voices
 *
 *   node scripts/stargazer-exercise-2-lines.mjs            # JSON of all three
 *   node scripts/stargazer-exercise-2-lines.mjs --missing  # only Kite's spoken wordings without a recording yet
 *
 * Kite's lines with a number are recorded as pieces and joined at run time: `templates` gives each such line once,
 * with the words between its placeholders (`pieces`), and `spoken` the wordings the paths reached, each with
 * `numbers: true`. A templated line whose placeholder is not a number ({reason}, {filter}) is listed with its pieces
 * too. Each template carries `values`, the names it fills in order, and `domains` gives each name's kind and whole
 * domain (js/voidbound/exercises/new-instrument-board-spoken-values.mjs), so a piece can be recorded for every value a
 * student's design can produce; scripts/stargazer-exercise-2-sweep.mjs is the design space to test the joiner against.
 * No crew line carries a value: each is one recording with its own mouth timing and face track.
 */
import { fileURLToPath } from 'node:url';

const load = file => import(new URL('../js/voidbound/' + file, import.meta.url));
const CREW = new Set(['Sophia', 'Mara', 'Malik', 'Captain']);

export async function exercise2Lines() {
  const { PATHS, SKIPPING_PATHS, play } = await load('exercises/new-instrument-board-ledger.mjs');
  const { LINES } = await load('exercises/new-instrument-board-script.mjs');
  const { SPOKEN_TEMPLATES, SPOKEN_VALUES } = await load('exercises/new-instrument-board-spoken-values.mjs');
  const { wordsClip } = await load('kite-clips.mjs');
  const spoken = new Map(), crew = new Map();
  for (const pathId of Object.keys({ ...PATHS, ...SKIPPING_PATHS })) {
    for (const item of play(pathId).moments) {
      if (item.speaker === 'Kite' && !spoken.has(item.text)) spoken.set(item.text, { id: item.id, text: item.text, from: `${pathId}, ${item.where}`, numbers: /\d/.test(item.text) });
      if (CREW.has(item.speaker) && !crew.has(item.text)) crew.set(item.text, { clip: wordsClip('crew', item.text), id: item.id, speaker: item.speaker, mood: LINES[item.id]?.mood ?? null, text: item.text });
    }
  }
  const all = Object.values(LINES);
  const templates = all.filter(item => /\{\w+\}/.test(item.text) && (item.speaker === 'Kite' || CREW.has(item.speaker)))
    .map(item => ({ id: item.id, speaker: item.speaker, text: item.text, values: SPOKEN_TEMPLATES[item.id] ?? [], pieces: item.text.split(/\{\w+\}/).map(piece => piece.trim()).filter(Boolean) }));
  // Every Kite and crew line without a placeholder is recorded as it stands, whether or not a path reached it.
  for (const item of all) {
    if (/\{\w+\}/.test(item.text)) continue;
    if (item.speaker === 'Kite' && !spoken.has(item.text)) spoken.set(item.text, { id: item.id, text: item.text, from: 'unreached by the paths', numbers: /\d/.test(item.text) });
    if (CREW.has(item.speaker) && !crew.has(item.text)) crew.set(item.text, { clip: wordsClip('crew', item.text), id: item.id, speaker: item.speaker, mood: item.mood ?? null, text: item.text });
  }
  const student = all.filter(item => item.speaker === 'Student').map(item => ({ id: `new-instrument-${item.id}`, text: item.text }));
  return { kite: { spoken: [...spoken.values()], templates: templates.filter(item => item.speaker === 'Kite') },
    crew: [...crew.values()], crewTemplates: templates.filter(item => item.speaker !== 'Kite'), student, domains: SPOKEN_VALUES };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = await exercise2Lines();
  if (process.argv.includes('--missing')) {
    const { kiteVoiced } = await load('kite-clips.mjs');
    console.log(JSON.stringify(found.kite.spoken.filter(item => !kiteVoiced(item.text)), null, 1));
  } else console.log(JSON.stringify(found, null, 1));
}

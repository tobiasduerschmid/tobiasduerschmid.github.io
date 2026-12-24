/**
 * Kite's wordings that wait for a wording decision, as patterns (JSON: [regex source]): every line of the script whose
 * key is in UNSETTLED_KEYS, in any of its fillings, and the board's own texts named there (a stop's words, a beat's
 * "Why?"). Wordings with "criterion" or "criteria" wait too (render_kite_voice.py). Edit the list as decisions land.
 *
 *   node scripts/kite-unsettled.mjs
 */
const load = file => import(new URL('../js/voidbound/' + file, import.meta.url));

// Emptied by the wording pass of 23 December (wording file, sections 11 to 18): every wording is settled.
export const UNSETTLED_KEYS = [];
// The board's own texts that wait, as `beat/stop` and beat ids: none.
const BOARD_STOPS = [];
const BOARD_WHYS = [];
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function unsettledPatterns() {
  const { scriptLines } = await load('exercises/dead-air-board-phases.mjs');
  const { exercises } = await load('exercise-registry.mjs');
  const { sayOf } = await load('board-model.mjs');
  const board = exercises.find(item => item.content.id === 'dead-air').content.board;
  const texts = scriptLines().filter(line => UNSETTLED_KEYS.includes(line.id)).map(line => line.text);
  for (const beat of board.beats) {
    if (BOARD_WHYS.includes(beat.id) && beat.why) texts.push(beat.why);
    for (const stop of beat.stops) if (BOARD_STOPS.includes(`${beat.id}/${stop.id}`) && typeof stop.say === 'string') texts.push(sayOf(stop, {}));
  }
  return texts.map(text => '^' + text.split(/\{\w+\}/).map(escape).join('.+?') + '$');
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) console.log(JSON.stringify(await unsettledPatterns()));

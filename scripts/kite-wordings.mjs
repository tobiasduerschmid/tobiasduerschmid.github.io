/**
 * Every wording Kite speaks from a kite-<digest> recording, in the order a student meets them: Dead Air's board first
 * (scripts/stargazer-kite-board-lines.mjs, in its walk's order, the closing line last), then each exercise's Guard
 * lines and console reveals. `numbers` marks a wording with a number in it, `joined` one the game joins from recorded
 * pieces (scripts/kite-pieces-plan.mjs), which has no whole recording.
 *
 *   node scripts/kite-wordings.mjs > list.json
 *
 * Last come his patch proposals and verifications, under their recordings' own names (patch-N, verified-N). His line
 * in the opening film is mixed with the crew's and stays with scripts/render_voidbound.py.
 */
import { boardKiteWordings } from './stargazer-kite-board-lines.mjs';
import { piecesPlan } from './kite-pieces-plan.mjs';

const load = file => import(new URL('../js/voidbound/' + file, import.meta.url));

export async function kiteWordings() {
  const { kiteClip, guardLines } = await load('kite-clips.mjs');
  const { exercises } = await load('exercise-registry.mjs');
  const found = await boardKiteWordings();
  const board = found.spoken.filter(item => !item.from.endsWith('.holding'));
  const closing = found.spoken.filter(item => item.from.endsWith('.holding'));
  const list = [...board, ...closing].map(item => ({ ...item, from: 'dead-air board: ' + item.from }));
  for (const exercise of exercises) {
    const id = exercise.content.id;
    if (exercise.content.guard?.patchText) {
      const { entry } = await exercise.load();
      for (const { kind, words } of guardLines(entry)) list.push({ text: words, from: `${id}: Guard ${kind}` });
    }
    for (const reveal of exercise.content.console?.reveals ?? []) list.push({ text: reveal.kite, from: `${id}: console reveal` });
  }
  const patterns = (await piecesPlan()).variants.map(variant => new RegExp(variant.pattern));
  const seen = new Set();
  const named = list.filter(item => !seen.has(item.text) && seen.add(item.text))
    .map(item => ({ clip: kiteClip(item.text), text: item.text, from: item.from, numbers: /\d/.test(item.text),
      joined: item.from.startsWith('dead-air board') && patterns.some(pattern => pattern.test(item.text)) }));
  // His patch proposals and verifications keep their recordings' names (patch-N, verified-N), whose words may repeat.
  const { proposals, corrections } = await load('kite-lines.mjs');
  const kept = [...proposals.map((text, i) => ({ clip: 'patch-' + i, text, from: 'patch proposal' })),
    ...corrections.map((text, i) => ({ clip: 'verified-' + i, text, from: 'verification' }))]
    .map(item => ({ ...item, numbers: /\d/.test(item.text), joined: false }));
  return [...named, ...kept];
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) console.log(JSON.stringify(await kiteWordings(), null, 1));

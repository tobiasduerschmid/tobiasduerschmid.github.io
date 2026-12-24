/**
 * The crew's wordings on Dead Air's board, each with the script line it fills (scripts/stargazer-kite-board-lines.mjs
 * walks the phases; dead-air-board-script.mjs holds the lines), as JSON: [{ clip, id, speaker, text }].
 *
 *   node scripts/board-crew-wordings.mjs
 */
import { boardKiteWordings } from './stargazer-kite-board-lines.mjs';

const load = file => import(new URL('../js/voidbound/' + file, import.meta.url));
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function boardCrewWordings() {
  const { scriptLines } = await load('exercises/dead-air-board-phases.mjs');
  const { wordsClip } = await load('kite-clips.mjs');
  const found = await boardKiteWordings();
  const templates = scriptLines().filter(line => ['Captain', 'Mara', 'Malik'].includes(line.speaker))
    .map(line => ({ ...line, pattern: new RegExp('^' + line.text.split(/\{\w+\}/).map(escape).join('.+?') + '$') }));
  return found.crew.map(item => {
    const line = templates.find(template => template.speaker === item.speaker && template.pattern.test(item.text));
    if (!line) throw new Error('No script line for ' + item.text);
    return { clip: wordsClip('crew', item.text), id: line.id, speaker: item.speaker, text: item.text };
  });
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) console.log(JSON.stringify(await boardCrewWordings()));

/**
 * Kite's patch beside the student's decision record: Kite says what he changed (his voice when those words were
 * recorded), and each line of the record is shown with a button, named by the line's label, that marks it as the
 * line the patch breaks. The mark is saved
 * as `products.guard.brokenLine` with the record line's id, and the status line gives Guard's feedback for that line.
 *
 * `panel` is the exercise's table (exercises/dead-air-panels.mjs `patchPanel`); Kite's words and the feedback are the
 * exercise's `guard`. ctx: getState(), change(mutate), entry, exercise.
 */
import { recordLines } from '../decision-record.mjs';
import { kiteClip, kiteVoiced } from '../kite-clips.mjs';
import { btn, el, panelFrame } from './panel-parts.mjs';

export function mountPatchReview(container, ctx, panel) {
  const { entry, exercise } = ctx;
  const { guard } = exercise;
  const { root, body, status } = panelFrame(container, { title: panel.title, kind: 'patch-review' });
  const products = () => ctx.getState().products;
  const { model, controls } = products().design;
  const words = entry.guardWords(model, controls);
  const patchText = guard.patchText(words);

  const said = el('p', '', 'patch-kite');
  said.append(el('span', panel.kite, 'breaker-kite-who'), ' ', el('span', patchText, 'breaker-kite-text'));
  body.append(said);
  if (kiteVoiced(patchText)) {
    const voice = btn(panel.voice, () => {}, 'voice');
    body.append(voice);
    import('../sound.mjs').then(({ cueVoice }) => cueVoice(voice, kiteClip(patchText)));
  }

  const group = el('div', '', 'patch-lines');
  group.setAttribute('role', 'group');
  const promptId = root.getAttribute('aria-labelledby') + '-prompt';
  const prompt = el('p', guard.brokenLine.prompt, 'patch-prompt');
  prompt.id = promptId;
  group.setAttribute('aria-labelledby', promptId);
  // Each line is marked by its label, with the student's own words of that line beside it.
  const keys = recordLines(products().decide.record, exercise).map((line, index) => {
    const row = el('div', '', 'patch-row');
    const key = btn(line.label, () => mark(line.id), 'patch-line');
    key.dataset.line = line.id;
    key.setAttribute('aria-pressed', 'false');
    const words = el('p', line.text, 'patch-line-text');
    words.id = promptId + '-line-' + index;
    key.setAttribute('aria-describedby', words.id);
    row.append(key, words);
    group.append(row);
    return key;
  });
  body.append(prompt, group);

  function show(answer) {
    for (const key of keys) key.setAttribute('aria-pressed', String(key.dataset.line === answer?.choice));
    if (!answer) return;
    status.say(guard.brokenLine.feedback[answer.choice], answer.correct ? 'done' : 'refused');
  }
  function mark(lineId) {
    const previous = products().guard.brokenLine;
    if (previous?.choice === lineId) return show(previous);
    const answer = { choice: lineId, correct: lineId === guard.brokenLine.correct, tries: (previous?.tries ?? 0) + 1 };
    ctx.change(all => { all.guard.brokenLine = answer; });
    show(answer);
  }

  show(products().guard.brokenLine);
  return { update: () => {}, focus: () => keys[0]?.focus(), dispose: () => root.remove() };
}

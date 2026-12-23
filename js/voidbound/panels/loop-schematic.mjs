/**
 * The loop schematic: the parts of a process-control loop drawn as a loop with arrows, each part a button labelled
 * by its role and its thing. Pressing a part answers the Diagnose question the table names, saved in
 * `products.diagnose.questions[questionId]` with the question's own choice ids, and the status line gives that
 * choice's feedback. The labels and feedback are the question's (`content.diagnose.questions`); the table gives the
 * loop's order.
 *
 * `panel` is the exercise's schematic table (exercises/dead-air-panels.mjs `loopPanel`). ctx: getState(),
 * change(mutate), exercise.
 */
import { btn, drawing, el, panelFrame, svgEl } from './panel-parts.mjs';

// The loop's arrows, clockwise on a ring between the four stations (top, right, bottom, left), each kept clear of
// the stations it joins. A head is drawn pointing down and turned to the ring's tangent at the arc's end.
const RING = { cx: 50, cy: 50, r: 40 };
// The top and bottom stations are wide, so the ring leaves more of its arc to them.
const clearance = station => (station % 180 === 0 ? 24 : 44);
function arrows() {
  const at = degrees => {
    const turn = degrees * Math.PI / 180;
    return [RING.cx + RING.r * Math.cos(turn), RING.cy + RING.r * Math.sin(turn)].map(n => n.toFixed(2));
  };
  const parts = [-90, 0, 90, 180].flatMap(station => {
    const [from, to] = [station + clearance(station), station + 90 - clearance(station + 90)];
    const [x1, y1] = at(from);
    const [x2, y2] = at(to);
    return [svgEl('path', { d: `M${x1} ${y1}A${RING.r} ${RING.r} 0 0 1 ${x2} ${y2}` }, 'loop-arrow'),
      svgEl('path', { d: 'M-4-3L0 3L4-3', transform: `translate(${x2} ${y2}) rotate(${to})` }, 'loop-arrow-head')];
  });
  return drawing('0 0 100 100', 'loop-arrows', ...parts);
}

export function mountLoopSchematic(container, ctx, panel) {
  const question = ctx.exercise.diagnose.questions.find(item => item.id === panel.questionId);
  const { root, body, status } = panelFrame(container, { title: panel.title, kind: 'loop-schematic' });
  const saved = () => ctx.getState().products.diagnose.questions[question.id] ?? null;

  const list = el('ol', '', 'loop-parts');
  const parts = panel.order.map(choiceId => {
    const choice = question.choices.find(item => item.id === choiceId);
    const item = el('li', '', 'loop-part');
    item.dataset.part = choice.id;
    const key = btn(choice.label, () => answer(choice), 'loop-part-key');
    key.setAttribute('aria-pressed', 'false');
    item.append(key);
    list.append(item);
    return { choice, key };
  });
  const loop = el('div', '', 'loop-figure');
  loop.append(arrows(), list);
  body.append(loop);

  function show(answered) {
    for (const { choice, key } of parts) key.setAttribute('aria-pressed', String(choice.id === answered?.choice));
    const chosen = question.choices.find(choice => choice.id === answered?.choice);
    if (chosen) status.say(chosen.feedback, chosen.correct ? 'done' : 'refused');
  }

  function answer(choice) {
    if (saved()?.choice === choice.id) return show(saved());
    // The products' answer shape, as choice-question.mjs answerFor writes it.
    const next = { choice: choice.id, correct: choice.correct === true, tries: (saved()?.tries ?? 0) + 1 };
    ctx.change(all => { all.diagnose.questions = { ...all.diagnose.questions, [question.id]: next }; });
    show(next);
  }

  show(saved());
  return { update: () => {}, focus: () => parts[0].key.focus(), dispose: () => root.remove() };
}

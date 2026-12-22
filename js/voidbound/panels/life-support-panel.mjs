/**
 * The life-support alarm panel: the student sets what failure the test causes, what the alarm counts ticks from and
 * after how many ticks it rings, then arms it. Each arming is judged by alarm-setting.mjs and writes the scenario
 * card's stimulus and response measure (`products.card`) through `ctx.change`; the one status line says the armed
 * setting or why it was refused. A row whose crew answer is not heard yet shows who knows instead of its controls.
 * Once armed, a last row asks which quality the alarm protects, saved as the card's quality.
 *
 * `panel` is the exercise's alarm table (exercises/dead-air-panels.mjs `alarmPanel`); every word comes from it.
 * ctx: getState() → { products, view: { heard } }, change(mutate), exercise (its `card`).
 */
import { judgeAlarm } from '../alarm-setting.mjs';
import { btn, drawing, el, panelFrame, radioGroup, stepper, svgEl } from './panel-parts.mjs';

// The alarm lamp beside the Arm key: dark until armed.
const lamp = () => drawing('0 0 40 40', 'alarm-lamp',
  svgEl('circle', { cx: 20, cy: 20, r: 17 }, 'alarm-lamp-rim'),
  svgEl('circle', { cx: 20, cy: 20, r: 12 }, 'alarm-lamp-glass'),
  svgEl('path', { d: 'M13 16a8 8 0 0 1 8-6' }, 'alarm-lamp-glint'));

// The setting the saved answers stand for, so a reload shows what was armed.
function savedSetting(panel, card) {
  const [testRow, countRow] = panel.rows;
  const optionFor = (row, answer) => row.options.find(option => option.choice === answer?.choice)?.id ?? null;
  const count = optionFor(countRow, card.measure);
  return {
    test: optionFor(testRow, card.stimulus),
    count,
    ticks: card.measure?.correct ? panel.limitTicks : null,
  };
}

export function mountLifeSupportPanel(container, ctx, panel) {
  const { root, body, status, id } = panelFrame(container, { title: panel.title, kind: 'life-support' });
  const products = () => ctx.getState().products.card;
  const heard = turnId => ctx.getState().view?.heard?.has(turnId) ?? false;
  const saved = savedSetting(panel, products());
  let previousSetting = null;

  const ticks = stepper({
    id: id + '-ticks', label: panel.ticks.label, min: panel.ticks.min, max: panel.ticks.max,
    value: saved.ticks ?? panel.ticks.start, format: panel.ticks.value, less: panel.less, more: panel.more,
    className: 'alarm-ticks',
  });
  const groups = panel.rows.map(row => radioGroup({
    name: id + '-' + row.id, legend: row.legend, options: row.options, value: saved[row.id], className: 'alarm-row',
  }));

  // Each row has a slot that holds either its controls or its who-knows line, so nothing reorders when it opens.
  const slots = panel.rows.map((row, index) => {
    const slot = el('div', '', 'alarm-slot');
    slot.dataset.row = row.id;
    const whoKnows = el('p', row.whoKnows, 'ship-panel-who-knows');
    const controls = row.id === 'count' ? [groups[index].element, ticks.element] : [groups[index].element];
    return { row, slot, whoKnows, controls, open: null };
  });
  const arm = btn(panel.arm, armAlarm, 'action alarm-arm');
  const armRow = el('div', '', 'alarm-arm-row');
  armRow.append(lamp(), arm);
  const quality = radioGroup({
    name: id + '-quality', legend: panel.quality.legend, options: panel.quality.options,
    value: products().quality?.choice ?? null, className: 'alarm-quality', onChange: nameQuality,
  });
  body.append(...slots.map(slot => slot.slot), armRow, quality.element);

  const isArmed = () => products().stimulus?.correct === true && products().measure?.correct === true;
  function nameQuality(optionId) {
    const option = panel.quality.options.find(item => item.id === optionId);
    const previous = products().quality;
    const answer = { choice: option.id, correct: option.correct === true, tries: (previous?.tries ?? 0) + 1 };
    ctx.change(all => { all.card.quality = answer; });
    status.say(option.feedback, option.correct ? 'done' : 'refused');
  }

  const allHeard = () => slots.every(slot => heard(slot.row.heardFrom));
  function showRows() {
    for (const slot of slots) {
      const open = heard(slot.row.heardFrom);
      if (open === slot.open) continue;
      slot.open = open;
      slot.slot.replaceChildren(...(open ? slot.controls : [slot.whoKnows]));
    }
    armRow.hidden = !allHeard();
  }

  function setting() {
    return { test: groups[0].value(), count: groups[1].value(), ticks: ticks.value() };
  }

  function armAlarm() {
    const now = setting();
    const card = products();
    const judged = judgeAlarm(now, { panel, card: ctx.exercise.card },
      { setting: previousSetting, stimulus: card.stimulus, measure: card.measure });
    if (judged.stimulus) {
      ctx.change(all => { all.card.stimulus = judged.stimulus; all.card.measure = judged.measure; });
      previousSetting = now;
    }
    root.dataset.armed = String(Boolean(judged.armed));
    status.say(judged.armed ?? judged.refusal, judged.armed ? 'done' : 'refused');
    quality.element.hidden = !isArmed();
    // What the press answered comes into view, with the question it opens just above it; focus stays on Arm.
    status.element.scrollIntoView({ block: 'nearest' });
  }

  function restore() {
    const armed = isArmed();
    root.dataset.armed = String(armed);
    quality.element.hidden = !armed;
    const named = panel.quality.options.find(option => option.id === products().quality?.choice);
    if (named) status.say(named.feedback, named.correct ? 'done' : 'refused');
    else if (armed) status.say(panel.armed, 'done');
  }

  showRows();
  restore();
  return {
    update: showRows,
    focus() {
      const first = slots.find(slot => slot.open);
      // With no row open yet there is nothing to operate; the who-knows lines point to the crew.
      if (first) groups[slots.indexOf(first)].focus();
    },
    dispose: () => root.remove(),
  };
}

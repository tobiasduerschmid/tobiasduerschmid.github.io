/**
 * The two forms of The Builders' Machine that the shared steps do not build, as the contract's `entry.views`:
 * - card(container, ctx): the scenario card of mode 'write'. The student types every part, checks each part against
 *   its list, then compares with the crew's card and may change theirs. Saved in `products.card.written` as
 *   `{ parts: { [partId]: text }, marked: [itemId], compared: boolean }`. Nothing typed is graded.
 * - plan(container, ctx): the plan of kind 'free', one line in the student's words, committed as `{ text }` through
 *   `ctx.commitPlan`.
 * Both touch `document` only when called; the entry loads this module with the rest of the exercise.
 */
import { element, button } from '../probe-instrument.mjs';

let formCount = 0;
const wordCount = text => (text ?? '').trim().split(/\s+/).filter(Boolean).length;

function textArea(id, label, hint, value, rows = 2) {
  const caption = element('label', label, 'probe-card-label');
  caption.htmlFor = id;
  const area = element('textarea', '', 'probe-card-text');
  area.id = id;
  area.rows = rows;
  area.placeholder = hint;
  area.value = value ?? '';
  return { caption, area };
}

/** The scenario card the student writes, part by part, with a checklist under each part. */
export function writtenCard(container, ctx) {
  const { card } = ctx.exercise;
  const id = 'probe-card-' + ++formCount;
  const saved = () => ctx.getState().products.card.written ?? { parts: {}, marked: [], compared: false };
  const save = mutate => ctx.change(products => {
    const next = structuredClone(products.card.written ?? { parts: {}, marked: [], compared: false });
    mutate(next);
    products.card.written = next;
  });

  const section = element('section', '', 'probe-card');
  section.setAttribute('aria-labelledby', id + '-title');
  const title = element('h4', card.title);
  title.id = id + '-title';
  const given = element('dl', '', 'scenario-card');
  for (const part of card.given) given.append(element('dt', part.label), element('dd', part.text));

  const parts = card.parts.map(part => {
    const box = element('div', '', 'probe-card-part');
    const { caption, area } = textArea(`${id}-${part.id}`, part.label, part.hint, saved().parts?.[part.id], part.id === 'quality' ? 1 : 2);
    area.addEventListener('input', () => save(next => { next.parts = { ...next.parts, [part.id]: area.value }; }));
    const list = element('fieldset', '', 'probe-card-checks');
    list.append(element('legend', 'Check your ' + part.label.toLowerCase()));
    const items = part.checklist.map(item => {
      const label = element('label');
      const input = element('input');
      input.type = 'checkbox';
      input.value = item.id;
      const unsure = element('span', '', 'probe-card-unsure');
      input.addEventListener('change', () => save(next => {
        const marked = new Set(next.marked ?? []);
        if (input.checked) marked.add(item.id);
        else marked.delete(item.id);
        next.marked = [...marked];
      }));
      label.append(input, ' ', element('span', item.text));
      const row = element('div', '', 'probe-card-check');
      row.append(label, unsure);
      list.append(row);
      return { item, input, unsure };
    });
    box.append(caption, area, list);
    return { part, area, items };
  });

  const compare = button(card.compareLabel, () => save(next => { next.compared = true; }), 'action');
  const status = element('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  const model = element('section', '', 'probe-card-model');
  model.setAttribute('aria-labelledby', id + '-model');
  const modelTitle = element('h4', 'The crew’s card');
  modelTitle.id = id + '-model';
  const modelList = element('dl', '', 'scenario-card');
  for (const part of card.parts) modelList.append(element('dt', part.label), element('dd', part.model));
  model.append(modelTitle, element('p', card.compareIntro), modelList, element('p', card.statement, 'card-statement'));

  section.append(title, element('p', card.intro), given, ...parts.map(({ area }) => area.parentElement), compare, status, model);
  container.append(section);

  const written = part => wordCount(saved().parts?.[part.id]) >= 1;
  const checked = part => part.checklist.every(item => saved().marked?.includes(item.id));

  function update() {
    const state = saved();
    for (const { part, area, items } of parts) {
      // Never overwrite what the student is typing.
      if (document.activeElement !== area && area.value !== (state.parts?.[part.id] ?? '')) area.value = state.parts?.[part.id] ?? '';
      for (const { item, input, unsure } of items) {
        input.checked = Boolean(state.marked?.includes(item.id));
        // A mark the item's own check does not find in the text asks the student to read again; it does not refuse.
        unsure.textContent = input.checked && !item.holds(state.parts?.[part.id] ?? '') ? card.unsure : '';
      }
    }
    const ready = card.parts.every(part => written(part) && checked(part));
    compare.hidden = !ready || state.compared === true;
    model.hidden = !(ready && state.compared === true);
  }

  function missing() {
    const unwritten = parts.find(({ part }) => !written(part));
    if (unwritten) return { text: card.missing.write(unwritten.part.label), focus: unwritten.area };
    const unchecked = parts.find(({ part }) => !checked(part));
    if (unchecked) {
      const first = unchecked.items.find(({ input }) => !input.checked) ?? unchecked.items[0];
      return { text: card.missing.check(unchecked.part.label), focus: first.input };
    }
    return { text: card.missing.compare, focus: compare };
  }

  update();
  return { update, missing, dispose() { section.remove(); } };
}

/** The plan of kind 'free': one line in the student's own words, committed before anything in Design reacts. */
export function freePlan(container, ctx) {
  const plan = ctx.exercise.design.plan;
  const id = 'probe-plan-' + ++formCount;
  const form = element('form', '', 'design-plan');
  form.noValidate = true;
  const { caption, area } = textArea(id, plan.label, plan.hint, ctx.getState().products.design.plans?.at(-1)?.text ?? '');
  const submit = element('button', plan.commitLabel, 'action');
  submit.type = 'submit';
  const status = element('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  area.setAttribute('aria-describedby', status.id = id + '-status');
  form.append(element('p', plan.intro), caption, area, submit, status);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = area.value.trim().replace(/\s+/g, ' ');
    if (wordCount(text) < plan.minWords) {
      status.textContent = plan.missing;
      area.focus();
      return;
    }
    status.textContent = plan.committed;
    ctx.commitPlan({ text });
  });
  container.append(form);
  return {
    update() {},
    revise(latest) {
      area.value = latest?.text ?? area.value;
      status.textContent = '';
      area.focus();
    },
    dispose() { form.remove(); },
  };
}

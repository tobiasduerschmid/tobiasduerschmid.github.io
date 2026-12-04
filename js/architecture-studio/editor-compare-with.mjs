/**
 * Compare with, in Results: the quick comparison of the open version's run with another version while working.
 *
 * The other version's numbers come from a run under the open version's run settings, so the two are compared
 * fairly. When no such run is kept, the controls offer to make it. Each outcome card then shows its headline
 * numbers in both versions, under "Compared with {name}". The Compare versions view is the full comparison.
 *
 * context.compareWith = {
 *   choices,             // the names of the other versions
 *   chosen,              // the name compared with, or '' for none
 *   outcomesOf(name),    // that version's outcomes from a kept run under the open version's settings, or null
 *   choose(name),        // keep the choice ('' for none) for the open version
 *   run(name, onDone),   // run that version under the open version's settings; onDone(ran) once; → false if it did not start
 * }
 */
import { comparisonList, element } from './editor-result-format.mjs';
import { baselineDeltas } from './result-findings.mjs';

const NONE = 'No other version';

/** The select, the status and the offer to run, for `outcomes` shown in the cards of `outcomeNode`. */
export function compareWithControls(outcomes, { compareWith }, outcomeNode) {
  const controls = element('div', null, 'studio-compare-with');
  const select = element('select');
  select.id = 'architecture-studio-compare-with';
  select.append(new Option(NONE, ''), ...compareWith.choices.map(name => new Option(name, name)));
  select.value = compareWith.chosen;
  const label = element('label', 'Compare with');
  label.htmlFor = select.id;
  const field = element('div', null, 'studio-field');
  field.append(label, select);
  const status = element('p', '', 'studio-compare-with-status');
  status.setAttribute('role', 'status');
  const actions = element('div', null, 'studio-actions');

  function clearCards() {
    for (const slot of outcomeNode.querySelectorAll('.studio-compare-with-slot')) slot.replaceChildren();
  }

  /** "Compared with {name}" and the numbers in both versions, on every card of a workload both versions ran. */
  function fillCards(name, other) {
    for (const delta of baselineDeltas(outcomes, other)) {
      const card = outcomeNode.querySelector(`[data-studio-outcome="${CSS.escape(delta.id)}"]`);
      const slot = card?.querySelector('.studio-compare-with-slot');
      if (!slot) continue;
      const heading = element('p', `Compared with ${name}`, 'studio-delta-heading');
      heading.id = `${card.getAttribute('aria-labelledby')}-compared`;
      const block = element('div', null, 'studio-compare-with-block');
      block.append(heading, comparisonList(delta, heading.id, { before: `in ${name}`, after: 'in this version' }));
      slot.append(block);
    }
  }

  /** Offer to run `name` under these settings. */
  function offerRun(name) {
    status.textContent = `${name} has no run with this version’s settings yet.`;
    const run = element('button', `Run ${name} with these settings`);
    run.type = 'button';
    run.addEventListener('click', () => {
      const started = compareWith.run(name, () => {
        if (select.value === name && controls.isConnected) show(name);
      });
      if (!started) return;
      // The offer goes while the run is going; the choice keeps the focus.
      select.focus();
      actions.replaceChildren();
      status.textContent = `Running ${name}…`;
    });
    actions.append(run);
  }

  function show(name) {
    clearCards();
    actions.replaceChildren();
    status.textContent = '';
    if (!name) return;
    const other = compareWith.outcomesOf(name);
    if (!other) {
      offerRun(name);
      return;
    }
    fillCards(name, other);
    status.textContent = `Compared with ${name}, run with this version’s settings.`;
  }

  select.addEventListener('change', () => {
    compareWith.choose(select.value);
    show(select.value);
  });
  controls.append(field, status, actions);
  show(compareWith.chosen);
  return controls;
}

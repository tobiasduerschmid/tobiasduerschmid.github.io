import {element} from './controls.mjs';
import {downloadNotebook, printOutsideTopLayer} from './notebook.mjs';

// The closing step: the student's own evidence beside questions about how they learned it.
// Nothing can change behind an open debrief, so it is drawn when it opens and before printing.
export function bindDebrief(part, session, {save}) {
  const panel = part('debrief');
  if (!panel) return;
  printOutsideTopLayer(panel);

  function renderEvidence() {
    const quotes = [...session.pins].map(id => {
      const {turn, person} = session.entries.get(id);
      const row = element('li', '');
      row.append(element('strong', person.name + ' · ' + person.role), element('p', turn.label),
        element('p', '“' + (turn.evidence ?? turn.reply) + '”'));
      return row;
    });
    part('debrief-pins').replaceChildren(...quotes);
    part('debrief-no-pins').hidden = quotes.length > 0;
    part('debrief-notes').textContent = session.notes;
    part('debrief-no-notes').hidden = Boolean(session.notes.trim());
  }
  function render() {
    const waiting = session.uninterviewed().map(person => person.name);
    panel.toggleAttribute('data-locked', waiting.length > 0);
    part('debrief-questions').hidden = waiting.length > 0;
    const gate = part('debrief-gate');
    gate.hidden = !waiting.length;
    gate.textContent = waiting.length
      ? 'These questions look back on the whole case. They open once everyone has answered at least one question. Still to interview: ' + waiting.join(', ') + '.'
      : '';
    renderEvidence();
  }

  for (const field of panel.querySelectorAll('[data-debrief-answer]')) {
    const id = field.dataset.debriefAnswer;
    const printed = panel.querySelector('[data-debrief-print="' + id + '"]');
    field.value = printed.textContent = session.debriefAnswers[id] ?? '';
    field.addEventListener('input', () => {
      session.answerDebrief(id, field.value);
      printed.textContent = field.value;
      save();
    });
  }
  panel.addEventListener('beforetoggle', event => { if (event.newState === 'open') render(); });
  // The debrief takes the notebook's place, so one overlay is open at a time.
  part('open-debrief').addEventListener('click', () => {
    panel.showPopover();
    panel.querySelector('h2').focus();
  });
  // Its opener closed with the notebook. Return to the control that leads back to both.
  panel.addEventListener('toggle', event => {
    const stranded = panel.contains(document.activeElement) || document.activeElement === document.body;
    if (event.newState === 'closed' && stranded) part('notes-dock').querySelector('button').focus();
  });
  window.addEventListener('beforeprint', render);
  part('debrief-download').addEventListener('click', () => downloadNotebook(session));
  render();
}

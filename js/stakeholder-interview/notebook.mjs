import {element, button} from './controls.mjs';

// A popover in the browser's top layer can clip the first pages of a long
// notebook. The print stylesheet already lays out the closed panels in full.
export function printOutsideTopLayer(panel) {
  let resume;
  window.addEventListener('beforeprint', () => {
    if (!panel.matches(':popover-open')) return;
    const focus = document.activeElement;
    const scrollTop = panel.scrollTop;
    panel.hidePopover();
    resume = () => {
      if (!panel.isConnected) return;
      panel.showPopover();
      if (focus?.isConnected) focus.focus({ preventScroll: true });
      panel.scrollTop = scrollTop;
    };
  });
  window.addEventListener('afterprint', () => {
    resume?.();
    resume = undefined;
  });
}

// Change only the differing range so the other editor keeps its caret or selection.
function mirrorDraft(field, next) {
  const previous = field.value;
  let start = 0;
  let oldEnd = previous.length;
  let newEnd = next.length;
  while (start < oldEnd && start < newEnd && previous[start] === next[start]) start++;
  while (oldEnd > start && newEnd > start && previous[oldEnd - 1] === next[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  field.setRangeText(next.slice(start, newEnd), start, oldEnd, 'preserve');
}

// Some phone keyboards cover the layout viewport and shrink only its visible area.
function bindVisualKeyboard(field, dock) {
  const viewport = window.visualViewport;
  if (!field || !dock || !viewport) return;
  const inset = '--interview-keyboard-inset';
  function position() {
    const gap = viewport.scale === 1
      ? Math.round(document.documentElement.clientHeight - viewport.height - viewport.offsetTop) : 0;
    if (gap > 0) dock.style.setProperty(inset, gap + 'px');
    else dock.style.removeProperty(inset);
  }
  field.addEventListener('focus', () => {
    position();
    viewport.addEventListener('resize', position);
    viewport.addEventListener('scroll', position);
  });
  field.addEventListener('blur', () => {
    viewport.removeEventListener('resize', position);
    viewport.removeEventListener('scroll', position);
    dock.style.removeProperty(inset);
  });
}

export function downloadNotebook(session) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([session.notebookText()], {type:'text/plain;charset=utf-8'}));
  link.href = url;
  link.download = session.scenario.id + '-notebook.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bindNotebook(part, session, {save, updatePin}) {
  const notes = part('notes');
  printOutsideTopLayer(notes.closest('[popover]'));

  function renderGoals() {
    if (part('review-panel').hidden) return;
    part('goals').replaceChildren(...(session.scenario.goals ?? []).map(goal => {
      const item = element('li','');
      item.append(element('strong',goal.label), element('p', (session.covered(goal) ? 'Supporting sources pinned. ' : 'More evidence to gather. ') + goal.feedback));
      return item;
    }));
  }
  function renderNotebook() {
    const quotes = [...session.pins].map(id => {
      const {turn, person} = session.entries.get(id);
      const row = element('li','');
      const remove = button('Unpin', () => {
        session.unpin(id);
        renderNotebook();
        save('Quote removed.');
        (part('pins').querySelector('button') ?? notes).focus();
      });
      remove.setAttribute('aria-label', 'Unpin “' + (turn.evidence ?? turn.reply) + '”');
      row.append(element('strong', person.name + ' · ' + person.role), element('p', turn.label), element('p', '“' + (turn.evidence ?? turn.reply) + '”'), remove);
      return row;
    });
    part('pins').replaceChildren(...quotes);
    part('empty-pins').hidden = quotes.length > 0;
    const goals = session.scenario.goals ?? [];
    const supported = goals.filter(goal => session.covered(goal)).length;
    const progress = part('case-progress');
    progress.hidden = !goals.length;
    progress.textContent = supported === goals.length
      ? 'All findings have supporting sources.'
      : 'Evidence for ' + supported + ' of ' + goals.length + ' findings';
    updatePin();
    renderGoals();
  }

  part('review').hidden = !session.scenario.goals?.length;
  part('review').addEventListener('click', () => {
    const panel = part('review-panel');
    panel.hidden = !panel.hidden;
    part('review').setAttribute('aria-expanded', String(!panel.hidden));
    renderGoals();
  });
  const quick = part('quick-notes');
  bindVisualKeyboard(quick, part('notes-dock'));
  const editors = [notes, quick].filter(Boolean);
  const printed = part('print-notes');
  printed.textContent = session.notes;
  for (const editor of editors) {
    editor.value = session.notes;
    editor.addEventListener('input', () => {
      if (editor.value === session.notes) return;
      session.notes = editor.value;
      // Leave the active field under browser control, including IME composition.
      for (const other of editors) {
        if (other !== editor) mirrorDraft(other, session.notes);
      }
      printed.textContent = session.notes;
      save();
    });
  }
  part('download').addEventListener('click', () => downloadNotebook(session));
  return renderNotebook;
}

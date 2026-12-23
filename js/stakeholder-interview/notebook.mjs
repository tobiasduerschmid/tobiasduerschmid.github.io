import {element, button} from './controls.mjs';
import {describeControl} from './control-help.mjs';
import {closeOverlay, openOverlay, showOverlay} from './overlays.mjs';
import {notebookRtf} from './notebook-rtf.mjs';
import {formatUserStories} from './user-story-format.mjs';

const draftIdleMs = 180;

function selectionIn(field) {
  const selection = window.getSelection();
  if (selection?.rangeCount && field.contains(selection.anchorNode) && field.contains(selection.focusNode)) {
    return selection.getRangeAt(0).cloneRange();
  }
  return null;
}

function select(range) {
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

// A popover in the browser's top layer can clip the first pages of a long
// notebook. The print stylesheet already lays out the closed panels in full.
export function printOutsideTopLayer(panel) {
  let resume;
  window.addEventListener('beforeprint', () => {
    if (!panel.matches(openOverlay)) return;
    const focus = document.activeElement;
    const range = selectionIn(panel);
    const scrollTop = panel.scrollTop;
    closeOverlay(panel);
    resume = () => {
      if (!panel.isConnected) return;
      showOverlay(panel);
      if (focus?.isConnected) focus.focus({ preventScroll: true });
      if (range) select(range);
      panel.scrollTop = scrollTop;
    };
  });
  window.addEventListener('afterprint', () => {
    resume?.();
    resume = undefined;
  });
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

export function downloadNotebook(session, format = 'txt') {
  const rtf = format === 'rtf';
  const link = document.createElement('a');
  const content = rtf ? notebookRtf(session) : session.notebookText();
  const url = URL.createObjectURL(new Blob([content], {type:rtf ? 'application/rtf' : 'text/plain;charset=utf-8'}));
  link.href = url;
  link.download = session.scenario.id + '-notebook.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyDraft(editor, session) {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([session.notesHtml], {type:'text/html'}),
        'text/plain': new Blob([session.notes], {type:'text/plain'}),
      })]);
      return true;
    } catch {
      // Use native selection copy if clipboard permission was denied.
    }
  }
  const focus = document.activeElement;
  const original = selectionIn(editor);
  const all = document.createRange();
  all.selectNodeContents(editor);
  editor.focus({preventScroll:true});
  select(all);
  try {
    return document.execCommand('copy');
  } finally {
    if (original) select(original);
    else window.getSelection().removeAllRanges();
    focus?.focus({preventScroll:true});
  }
}

function bindDraft(part, session, save) {
  const richText = window.NarrationNoteRichText;
  const notes = part('notes');
  const quick = part('quick-notes');
  const printed = part('print-notes');
  const format = part('format');
  const buttons = [...format.querySelectorAll('[data-command]')];
  const status = part('format-status');
  const announce = message => { status.textContent = message; };
  let draftSelection;
  let pendingEditor;
  let draftTimer;
  let selectionFrame;

  const savedHtml = session.notesHtml && richText.clean(session.notesHtml);
  notes.innerHTML = savedHtml || richText.fromStored(session.notes, 1);
  formatUserStories(notes);
  session.notesHtml = richText.clean(notes.innerHTML);
  if (!savedHtml) session.notes = notes.textContent;
  quick.innerHTML = printed.innerHTML = session.notesHtml;

  function updateButtons() {
    const range = selectionIn(notes);
    if (!range) return;
    draftSelection = range;
    for (const control of buttons) {
      control.setAttribute('aria-pressed', String(document.queryCommandState(control.dataset.command)));
    }
  }
  function flushDraft() {
    clearTimeout(draftTimer);
    const editor = pendingEditor;
    pendingEditor = null;
    if (!editor) return;
    formatUserStories(editor);
    const next = richText.clean(editor.innerHTML);
    // A formatting command can create markup for future typing without
    // changing the current draft. Keep that editing state in the active field.
    const plain = next ? editor.innerText.replace(/\u00a0/g, ' ') : '';
    if (session.notesHtml === next && session.notes === plain) return;
    session.notesHtml = next;
    session.notes = plain;
    const other = editor === notes ? quick : notes;
    if (other.innerHTML !== next) other.innerHTML = next;
    printed.innerHTML = next;
    if (other === notes) {
      draftSelection = null;
      for (const control of buttons) control.setAttribute('aria-pressed', 'false');
    }
    save();
  }

  function scheduleDraft(editor, event) {
    pendingEditor = editor;
    clearTimeout(draftTimer);
    if (!event?.isComposing) draftTimer = setTimeout(flushDraft, draftIdleMs);
    if (!event && editor === notes) updateButtons();
  }

  const dock = part('notes-dock');
  // The interview captions and the editor share the visible edge above the keyboard.
  bindVisualKeyboard(quick, dock?.closest('.interview[data-source]') ?? dock);
  for (const editor of [notes, quick]) {
    richText.mount(editor, event => scheduleDraft(editor, event), announce);
    editor.addEventListener('compositionend', () => scheduleDraft(editor));
    editor.addEventListener('blur', flushDraft);
    editor.addEventListener('copy', flushDraft);
    editor.addEventListener('cut', flushDraft);
  }
  document.addEventListener('selectionchange', () => {
    if (selectionFrame || document.activeElement !== notes) return;
    selectionFrame = requestAnimationFrame(() => {
      selectionFrame = 0;
      updateButtons();
    });
  });
  // Commit pending edits before anything hides, exports, or reads the draft.
  notes.closest('.interview-overlay').addEventListener('beforetoggle', flushDraft);
  window.addEventListener('beforeprint', flushDraft);
  window.addEventListener('pagehide', flushDraft);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushDraft();
  });
  for (const control of buttons) {
    control.addEventListener('mousedown', event => event.preventDefault());
    control.addEventListener('click', () => {
      const range = selectionIn(notes) ?? draftSelection;
      notes.focus({preventScroll:true});
      if (range) select(range);
      richText.execute(control.dataset.command);
      scheduleDraft(notes);
    });
  }
  part('copy-draft').addEventListener('click', async () => {
    flushDraft();
    const copied = await copyDraft(notes, session);
    part('copy-status').textContent = copied ? 'Draft copied.' : 'Select your draft and use your system’s copy shortcut.';
  });
  return flushDraft;
}

export function bindNotebook(part, session, {save, updatePin, playExchange, removePin}) {
  const notes = part('notes');
  const flushDraft = bindDraft(part, session, save);
  printOutsideTopLayer(notes.closest('.interview-overlay'));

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
      const entry = session.entries.get(id);
      const {turn, person} = entry;
      const row = element('li', '');
      const play = button('Play', () => playExchange(entry));
      play.setAttribute('aria-label', 'Play exchange with ' + person.name + ' for “' + turn.label + '”');
      const icon = element('i', '');
      icon.className = 'fa-solid fa-play';
      icon.setAttribute('aria-hidden', 'true');
      play.prepend(icon, ' ');
      const remove = button('Unpin', () => {
        removePin(id);
        (part('pins').querySelector('[data-unpin-quote]') ?? notes).focus();
      });
      remove.dataset.unpinQuote = '';
      remove.setAttribute('aria-label', 'Unpin “' + (turn.evidence ?? turn.reply) + '”');
      const actions = element('div', '');
      actions.className = 'interview-evidence-actions';
      actions.append(describeControl(play, 'Play your original question and the stakeholder’s full reply.'),
        describeControl(remove, 'Remove this quote from your notebook.'));
      row.append(element('strong', person.name + ' · ' + person.role), element('p', turn.label),
        element('p', '“' + (turn.evidence ?? turn.reply) + '”'), actions);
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
  function download(format) {
    flushDraft();
    downloadNotebook(session, format);
  }
  part('download').addEventListener('click', () => download('txt'));
  part('download-rtf').addEventListener('click', () => download('rtf'));
  return renderNotebook;
}

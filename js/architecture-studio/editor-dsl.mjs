import { showStudioError } from './assistant-diagnostics.mjs';
import { applyArchitectureDsl, architectureDslUsesFullDocument, printArchitectureDsl } from './studio-dsl.mjs';
import { mountDslAssistance } from './editor-dsl-assist.mjs';

const scopeId = view => `${view.kind}:${view.assembly ?? view.typeId ?? ''}`;
const dirty = draft => draft.text !== draft.baseline;

/** Keep unapplied source by scope and only write the canonical model on a successful apply. */
export function mountStudioDsl(root, commit, beforeSelect) {
  const get = name => root.querySelector(`[data-studio-dsl-${name}]`);
  const diagramPane = root.querySelector('[data-studio-representation-pane="diagram"]');
  const textPane = root.querySelector('[data-studio-representation-pane="dsl"]');
  // The build bar's Text button is the one switch between the diagram and the text, which opens as a sheet over the
  // diagram: the diagram stays drawn beneath it, inert, so neither the keyboard nor a screen reader reaches it.
  const textToggle = root.querySelector('[data-studio-representation-toggle]');
  const source = get('source');
  const current = get('current');
  const reference = get('reference');
  const apply = get('apply');
  const discard = get('discard');
  const error = get('error');
  const status = get('status');
  const title = get('title');
  const assistant = mountDslAssistance({
    frame: get('editor'), source, mirror: get('mirror'), list: get('suggestions'), trigger: get('suggest'), status: get('suggest-status'),
  });
  const drafts = new Map();
  const representations = new Map();
  const win = root.ownerDocument.defaultView;
  const hasDraft = () => [...drafts.values()].some(dirty);
  let model, view, key, latest, latestDocument, draft;

  function completeText(architecture) {
    if (view.kind === 'topology' && !view.assembly) return printArchitectureDsl(architecture, { ...view, notation: 'document' });
    return undefined;
  }

  function keepUnsavedText(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function updateLeaveWarning() {
    if (hasDraft()) win.addEventListener('beforeunload', keepUnsavedText);
    else win.removeEventListener('beforeunload', keepUnsavedText);
  }

  function showDraft(event) {
    if (source.value !== draft.text) source.value = draft.text;
    const edited = dirty(draft);
    const fullConflict = edited && draft.documentBaseline !== latestDocument && architectureDslUsesFullDocument(view, draft.text);
    const conflict = fullConflict || (edited && draft.baseline !== latest);
    apply.disabled = !edited || conflict;
    discard.disabled = !edited;
    showStudioError(error, draft.error ?? '');
    if (draft.error) source.setAttribute('aria-invalid', 'true');
    else source.removeAttribute('aria-invalid');
    status.textContent = conflict ? 'This view changed while you were editing. Your draft is kept. Review the current design text before applying.' : draft.status ?? '';
    current.hidden = !conflict;
    if (conflict) reference.value = fullConflict ? latestDocument : latest;
    else current.open = false;
    assistant.refresh(model, view, event);
    updateLeaveWarning();
  }

  function show() {
    const active = representations.get(key) ?? 'diagram';
    textPane.hidden = active !== 'dsl';
    diagramPane.inert = active === 'dsl';
    textToggle.setAttribute('aria-pressed', String(active === 'dsl'));
    if (active === 'diagram') {
      assistant.hide();
      return;
    }
    latest = printArchitectureDsl(model, view);
    latestDocument = completeText(model);
    draft = drafts.get(key);
    if (!draft) {
      draft = { baseline: latest, documentBaseline: latestDocument, text: latest };
      drafts.set(key, draft);
    } else if (!dirty(draft) || draft.text === latest) {
      Object.assign(draft, { baseline: latest, documentBaseline: latestDocument, text: latest, error: '' });
    }
    showDraft();
  }

  function selectRepresentation(representation) {
    beforeSelect?.();
    representations.set(key, representation);
    show();
  }

  textToggle.addEventListener('click', () => {
    selectRepresentation(textToggle.getAttribute('aria-pressed') === 'true' ? 'diagram' : 'dsl');
  });

  // Back to the diagram leaves the text as Text does, and hands focus to Text, which leads back to it.
  textPane.querySelector('[data-studio-sheet-back]').addEventListener('click', () => {
    selectRepresentation('diagram');
    textToggle.focus();
  });

  source.addEventListener('input', event => {
    Object.assign(draft, { text: source.value, error: '', status: '' });
    showDraft(event);
  });

  discard.addEventListener('click', () => {
    Object.assign(draft, { baseline: latest, documentBaseline: latestDocument, text: latest, error: '', status: 'Source restored from the design.' });
    showDraft();
    source.focus();
  });

  get('rebase').addEventListener('click', () => {
    draft.baseline = latest;
    draft.documentBaseline = latestDocument;
    draft.status = 'Review the draft before applying it to the current design.';
    showDraft();
    source.focus();
  });

  get('form').addEventListener('submit', event => {
    event.preventDefault();
    if (apply.disabled) return;
    try {
      const next = applyArchitectureDsl(model, view, draft.text);
      const normalized = printArchitectureDsl(next, view);
      const previous = { ...draft };
      const submitted = draft;
      Object.assign(submitted, { baseline: normalized, documentBaseline: completeText(next), text: normalized, error: '', status: 'Text applied.' });
      if (!commit(next)) Object.assign(submitted, previous);
      show();
    } catch (problem) {
      draft.error = problem.message;
      draft.status = '';
      showDraft();
    }
  });

  return {
    update(architecture, nextView, { reset = false } = {}) {
      if (reset) {
        drafts.clear();
        representations.clear();
        updateLeaveWarning();
      }
      model = architecture;
      view = nextView;
      key = scopeId(view);
      // The Components view's text is the Library block of the text form.
      title.textContent = view.kind === 'library' ? 'Components as text' : 'Text';
      show();
    },
    hasDraft,
    isTextShown: () => !textPane.hidden,
    showText: () => selectRepresentation('dsl'),
    showDiagram() {
      representations.set(key, 'diagram');
      show();
    },
  };
}

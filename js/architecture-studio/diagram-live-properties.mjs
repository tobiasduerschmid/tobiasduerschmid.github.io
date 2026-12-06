import { showStudioError } from './assistant-diagnostics.mjs';

const typingDelay = 220;
const editableFields = 'input:not([type="button"]):not([type="submit"]), select, textarea';

function fieldName(control) {
  return control.labels?.[0]?.textContent.trim() ?? control.getAttribute('aria-label') ?? '';
}

function fieldIdentity(form, control) {
  if (!form.contains(control) || !control.matches(editableFields)) return null;
  const name = fieldName(control);
  const kind = control.tagName;
  const peers = [...form.elements].filter(item => item.tagName === kind && fieldName(item) === name);
  return { name, kind, index: peers.indexOf(control) };
}

function focusedField(form) {
  const control = form.ownerDocument.activeElement;
  const identity = fieldIdentity(form, control);
  return identity && { ...identity, start: control.selectionStart, end: control.selectionEnd, direction: control.selectionDirection };
}

function restoreField(form, focus) {
  if (!focus) return null;
  const peers = [...form.elements].filter(control => control.tagName === focus.kind && fieldName(control) === focus.name);
  const control = peers[focus.index];
  control?.focus({ preventScroll: true });
  if (control && Number.isInteger(focus.start)) control.setSelectionRange(focus.start, focus.end, focus.direction);
  return control;
}

function restoreSections(form, opened) {
  [...form.querySelectorAll('details')].forEach((details, index) => {
    if (opened[index]) details.open = true;
  });
}

function usesChangeEvent(control) {
  return control.tagName === 'SELECT' || ['checkbox', 'radio'].includes(control.type);
}

/**
 * A refused change to a choice marked `data-studio-revert` (such as a connector's type) shows the saved choice again,
 * since the draft is not a state the document can be in. The control hears `studio-revert` to update what it explains.
 */
function revertChoices(form) {
  const changed = [...form.querySelectorAll('select[data-studio-revert]')]
    .filter(control => !control.selectedOptions[0]?.defaultSelected);
  for (const control of changed) {
    control.value = [...control.options].find(option => option.defaultSelected)?.value ?? '';
    control.dispatchEvent(new Event('studio-revert'));
  }
  return changed.length > 0;
}

/** Translate a valid, settled form value into a normal diagram transaction. */
export function mountLiveDiagramProperties(root, host) {
  const win = root.ownerDocument.defaultView;
  let pending;
  let timer;
  let session;
  let applying = false;

  function takePending() {
    win.clearTimeout(timer);
    const edit = pending;
    pending = null;
    return edit;
  }

  function apply({ form, read, status, group }, save = false) {
    if (!root.contains(form)) return;
    const invalid = form.querySelector(':is(input, select, textarea):invalid');
    if (invalid) {
      showStudioError(status, `${fieldName(invalid)}. ${invalid.validationMessage}`);
      return;
    }
    status.textContent = '';
    const focus = focusedField(form);
    const opened = [...form.querySelectorAll('details')].map(details => details.open);
    applying = true;
    let committed;
    try {
      committed = host.update(read(), { historyGroup: group });
    } catch (error) {
      host.report(error instanceof Error ? error.message : 'Choose a valid property value.');
    } finally {
      applying = false;
    }
    if (!committed) {
      const reverted = revertChoices(form);
      showStudioError(status, reverted ? 'Edit refused. The field shows the saved value again.' : 'Edit rejected. The field still shows your draft.');
      return;
    }
    const fresh = root.querySelector('form');
    if (!fresh) return;
    restoreSections(fresh, opened);
    if (save) {
      session = null;
      fresh.querySelector('[data-studio-diagram-save]')?.focus();
      return;
    }
    // A valid rename can rebuild both the diagram and its form. Rejoin the same field's undo group.
    const control = restoreField(fresh, focus);
    if (session?.group === group && control) session.control = control;
  }

  function flush() {
    const edit = takePending();
    if (edit) apply(edit);
  }

  function bind(form, read, status) {
    takePending();
    if (!applying) session = null;
    if (!read) return;
    let staged = false;

    function onEdit(event) {
      const control = event.target;
      // A field marked data-studio-action-field is the input of a button beside it, not a property to save.
      if (staged || event.isComposing || !control.matches(editableFields) || control.matches('[data-studio-action-field]')) return;
      if ((event.type === 'change') !== usesChangeEvent(control)) return;
      if (control !== session?.control) session = { control, group: {} };
      takePending();
      pending = { form, read, status, group: session.group };
      if (usesChangeEvent(control)) flush();
      else timer = win.setTimeout(flush, typingDelay);
    }

    form.addEventListener('input', onEdit);
    form.addEventListener('change', onEdit);
    form.addEventListener('compositionend', onEdit);
    form.addEventListener('focusout', event => {
      if (!applying && event.target === session?.control && event.relatedTarget !== event.target) session = null;
    });
    form.addEventListener('click', event => {
      if (!event.target.closest('[data-studio-structural-edit]')) return;
      takePending();
      staged = true;
      status.textContent = 'Use Save properties to apply changes to this list.';
    }, true);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const edit = takePending();
      apply({ form, read, status, group: staged ? undefined : edit?.group ?? session?.group }, true);
    });
  }

  return { bind, flush };
}

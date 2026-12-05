/**
 * Rename an element in place: a text field laid over its label on the canvas. Enter or leaving the field saves the new
 * name (through the same update the Properties card's ID field uses); Esc, or an unchanged name, cancels. Focus then
 * returns to the element's label.
 */
export function startInlineRename({ control, value, name, commit, done, matchFont = false, maxLength }) {
  const document = control.ownerDocument;
  const field = document.createElement('input');
  field.type = 'text';
  field.className = 'studio-inline-rename';
  field.value = value;
  field.spellcheck = false;
  field.autocomplete = 'off';
  field.setAttribute('aria-label', name);
  if (maxLength > 0) field.maxLength = maxLength;
  // A heading (the design name) keeps its own size and weight while it is edited.
  if (matchFont) {
    const style = control.ownerDocument.defaultView.getComputedStyle(control);
    field.style.setProperty('--studio-rename-font-size', style.fontSize);
    field.style.setProperty('--studio-rename-font-weight', style.fontWeight);
  }
  const bounds = control.getBoundingClientRect();
  field.style.setProperty('--studio-rename-x', `${bounds.left}px`);
  field.style.setProperty('--studio-rename-y', `${bounds.top}px`);
  field.style.setProperty('--studio-rename-width', `${Math.max(bounds.width, 160)}px`);
  (control.closest('[data-architecture-studio]') ?? document.body).append(field);
  let finished = false;
  const finish = save => {
    if (finished) return;
    finished = true;
    const next = field.value.trim();
    field.remove();
    if (save && next && next !== value) commit(next);
    done();
  };
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); finish(true); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); }
  });
  field.addEventListener('blur', () => finish(true));
  field.focus();
  field.select();
  return field;
}

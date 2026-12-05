import { startInlineRename } from './diagram-inline-rename.mjs';

/**
 * Edit the design name in place: double-clicking the name in the top-left panel lays a text field over it. Enter or
 * leaving the field saves through the Menu's Design name form (the same check, status message and undo); Esc keeps the
 * old name. The form stays the keyboard path to the same edit.
 */
export function mountStudioTitleEdit(root) {
  const title = root.querySelector('[data-studio-title]');
  const form = root.querySelector('[data-studio-name-form]');
  const input = form?.querySelector('input');
  if (!title || !input) return;
  title.addEventListener('dblclick', event => {
    event.preventDefault();
    const current = input.value || title.textContent.trim();
    startInlineRename({
      control: title, value: current, name: 'Design name', matchFont: true, maxLength: input.maxLength,
      commit: next => {
        input.value = next;
        form.requestSubmit();
      },
      // Focus returns to the name, which takes it without joining the Tab order.
      done: () => {
        if (!title.hasAttribute('tabindex')) title.tabIndex = -1;
        title.focus({ preventScroll: true });
      },
    });
  });
}

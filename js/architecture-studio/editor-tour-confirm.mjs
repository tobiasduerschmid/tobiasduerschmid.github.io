/**
 * A question the guided tour's panel asks before a step that would lose something of the student's
 * (`_includes/architecture-studio-tour.html`, `[data-studio-tour-confirm]`): a short text and two buttons, inside the
 * panel, never a browser dialog. Asking moves focus to the button that keeps things as they are (the safe answer); the answer, Escape included (which
 * means no), gives focus back to the control that asked, or to `fallback()` when that control is gone or hidden.
 */

/** Mount the question of `panel`. Returns { ask({ text, yes, no }) → Promise<boolean>, open() }. */
export function createPanelConfirm(panel, { fallback }) {
  const find = name => panel.querySelector(`[data-studio-tour-${name}]`);
  const box = find('confirm');
  const text = find('confirm-text');
  const yes = find('confirm-yes');
  const no = find('confirm-no');
  let pending = null;

  function answer(agreed) {
    if (!pending) return;
    const { resolve, from } = pending;
    pending = null;
    box.hidden = true;
    const back = from?.isConnected && !from.closest('[hidden], [inert]') ? from : fallback();
    back?.focus({ preventScroll: true });
    resolve(agreed);
  }

  yes.addEventListener('click', () => answer(true));
  no.addEventListener('click', () => answer(false));
  box.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    answer(false);
  });

  return {
    /** Ask `text`, with `yes` and `no` as the buttons' names; a question still open is answered no first. */
    ask({ text: question, yes: yesName, no: noName }) {
      answer(false);
      const from = panel.ownerDocument.activeElement;
      text.textContent = question;
      yes.textContent = yesName;
      no.textContent = noName;
      box.hidden = false;
      no.focus({ preventScroll: true });
      return new Promise(resolve => { pending = { resolve, from }; });
    },
    open: () => pending !== null,
  };
}

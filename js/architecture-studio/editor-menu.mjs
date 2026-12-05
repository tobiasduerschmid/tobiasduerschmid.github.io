import { closesFirst, studioEscape } from './escape-order.mjs';

/**
 * The Studio's Menu: one button that opens a popover holding the project, the analysis views, the model forms, the
 * book's contents and display switches, and help.
 *
 * The Menu opens and closes on its button. It closes on Escape, returning focus to the button, wherever focus is in the
 * Studio (a clicked button does not take focus in Safari), unless something inside it, another open thing holding focus
 * (escape-order.mjs) or a dialog used that Escape first; on a
 * press outside its panel (a press inside an open dialog, such as a confirmation the Menu asked for, does not count);
 * when the editor calls `close()` because one of its items opened a view; and when a view control waiting in it (under
 * *This view*) is used. A Menu that closes with focus inside it
 * hands focus to its button, so focus never falls back to the page.
 *
 * Its Help items: *About this view* shows `describeView()`, the open view's description, or says it has none;
 * *Diagram notation* opens the notation key below the diagram, offered while the view has one.
 */
export function mountStudioMenu(root, { describeView = () => '' } = {}) {
  const document = root.ownerDocument;
  const panel = root.querySelector('[data-studio-float="menu"]');
  const toggle = panel.querySelector('[data-studio-menu-toggle]');
  const popover = panel.querySelector('[data-studio-menu]');
  const about = popover.querySelector('[data-studio-menu-about]');
  const aboutText = popover.querySelector('[data-studio-menu-about-text]');
  const notationItem = popover.querySelector('[data-studio-menu-notation]');
  const notation = root.querySelector('[data-studio-notation]');

  const isOpen = () => !popover.hidden;
  const notationShown = () => !notation.hidden && notation.getClientRects().length > 0;

  function showAbout(shown) {
    about.setAttribute('aria-expanded', String(shown));
    aboutText.hidden = !shown;
    if (shown) {
      aboutText.textContent = describeView() || 'This view has no description yet.';
    }
  }

  function open() {
    // The panel's other popover, the Version control, opens below it too: one at a time.
    for (const popover of panel.querySelectorAll(':scope > details[open]')) popover.open = false;
    showAbout(false);
    notationItem.hidden = !notationShown();
    popover.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
  }

  function close({ focus = false } = {}) {
    const hadFocus = popover.contains(document.activeElement);
    popover.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (focus || hadFocus) toggle.focus();
  }

  toggle.addEventListener('click', () => (isOpen() ? close() : open()));
  // On the document, so it runs after the handlers of anything open inside the Menu, which use Escape first.
  document.addEventListener('keydown', event => {
    if (!isOpen() || !studioEscape(root, event) || !closesFirst(root, popover)) return;
    event.preventDefault();
    close({ focus: true });
  });
  document.addEventListener('pointerdown', event => {
    const target = event.target;
    if (!isOpen() || !(target instanceof Node) || panel.contains(target)) return;
    if (target instanceof Element && target.closest('dialog[open]')) return;
    close();
  });

  // A view's control waiting in the Menu acts on the view beneath: the Menu steps aside (focus stays where the control
  // put it, or comes back to the Menu button).
  popover.querySelector('[data-studio-menu-scope-controls]').addEventListener('click', event => {
    if (event.target.closest('button')) close();
  });
  about.addEventListener('click', () => showAbout(about.getAttribute('aria-expanded') !== 'true'));
  notationItem.addEventListener('click', () => {
    close();
    notation.open = true;
    const summary = notation.querySelector('summary');
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'nearest' });
  });

  return { open, close, isOpen };
}

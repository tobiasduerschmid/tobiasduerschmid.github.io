// Concept help: a "?" button beside a label, heading, group or table opens a short explanation of the concept it
// names (concepts.mjs). The explanation is a small non-modal popover, not a hover tooltip, because it holds a few
// sentences and a link: the button toggles it (aria-expanded), Escape or a press outside closes it, focus returns to
// the button, and only one is open at a time. It opens in the top layer, so a scrolling Properties panel, the phone
// sheet and the Studio's full screen do not clip it.
import { chapters, conceptAt, concepts, tacticChapter } from './concepts.mjs';
import { tacticCatalog } from './tactic-catalog.mjs';

const anchorTags = 'label, legend, h2, h3, h4, summary, caption';
const controls = 'input, select, textarea, button';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** An anchor's own words: its text without the text of the controls or the help it holds. */
function ownText(anchor) {
  let text = '';
  for (const child of anchor.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) text += child.textContent;
    else if (child.nodeType === Node.ELEMENT_NODE && !child.matches(`${controls}, .studio-hint-button, [popover]`)) text += child.textContent;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** A "?" button for concept `id`. Its name says what it explains; it never sits inside a label. */
export function studioHint(id) {
  const button = element('button', '?', 'studio-hint-button');
  button.type = 'button';
  button.dataset.studioConcept = id;
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', `Explain ${concepts[id].name}`);
  return button;
}

/** Put `button` beside `anchor` without changing the anchor's text or its accessible name. */
function placeBeside(anchor, button) {
  if (anchor.tagName === 'CAPTION') anchor.closest('table').before(button);
  else if (anchor.matches('legend, summary') || anchor.querySelector(controls)) anchor.after(button);
  else if (anchor.parentElement.classList.contains('studio-hint-label')) anchor.parentElement.append(button);
  else {
    const row = element('div', null, 'studio-hint-label');
    anchor.replaceWith(row);
    row.append(anchor, button);
  }
}

/** Keep the hint adjacent to its label without making it activate the input. */
export function addFieldHint(field, id) {
  placeBeside(field.wrapper.querySelector('label'), studioHint(id));
}

/** The choice that refines the explanation: the option chosen in the select the anchor labels, or the text of the
 * element the concept's `choiceFrom` selects. */
function chosenOption(button) {
  const from = concepts[button.dataset.studioConcept].choiceFrom;
  if (from) {
    const chosen = button.ownerDocument.querySelector(from);
    return chosen && { text: chosen.textContent, value: '' };
  }
  const anchor = button.closest('.studio-hint-label')?.querySelector('label') ?? button.previousElementSibling;
  const control = anchor?.tagName === 'LABEL' ? anchor.control : null;
  return control?.tagName === 'SELECT' ? control.selectedOptions[0] ?? null : null;
}

/** The concept of the chosen option: by its text, or by the base type a Library connector type names in parentheses. */
function choiceConcept(choices, option) {
  const text = option.text.trim();
  return choices[text] ?? choices[/\(([^)]+)\)$/.exec(text)?.[1]] ?? null;
}

/** Terms and their explanations, as a description list. */
function definitionList(entries) {
  const list = element('dl', null, 'studio-concept-parts');
  for (const [name, text] of entries) list.append(element('dt', name), element('dd', text));
  return list;
}

/** The explanation of concept `id`, refined by the option chosen in the select it explains. */
function explanation(id, option, titleId) {
  const concept = concepts[id];
  const title = element('p', concept.name, 'studio-concept-title');
  title.id = titleId;
  const body = [title, element('p', concept.text)];
  let detail = concept;
  let tactic = null;
  if (concept.choices === 'tactics' && option?.value) {
    const entries = tacticCatalog.filter(entry => entry.studio.kind === 'rewrite' && entry.studio.tactic === option.value);
    if (entries.length) body.push(definitionList(entries.map(entry => [entry.name, `${entry.approach} Promotes: ${entry.promotes} Inhibits: ${entry.inhibits}`])));
    // One tactic chosen: its own section of the chapter says when to reach for it and what it costs.
    if (entries.length === 1) tactic = tacticChapter(entries[0].id, entries[0].name);
  } else if (concept.choices && option) {
    const chosen = choiceConcept(concept.choices, option);
    if (chosen) {
      detail = concepts[chosen];
      body.push(element('p', detail.name, 'studio-concept-choice'), element('p', detail.text));
    }
  }
  if (detail.parts) body.push(definitionList(detail.parts.map(part => [concepts[part].name, concepts[part].text])));
  const read = tactic ?? chapters[detail.read ?? concept.read];
  if (read) {
    const link = element('a', `Read more in the SE Book: ${read.title} (opens in a new tab)`);
    link.href = read.href;
    link.target = '_blank';
    link.rel = 'noopener';
    const line = element('p', null, 'studio-concept-read');
    line.append(link);
    body.push(line);
  }
  return body;
}

let openCount = 0;

/** Show, place and dismiss the one open explanation of `root`. */
function conceptPopovers(root) {
  let open = null;
  let frame = 0;

  function place() {
    frame = 0;
    if (!open) return;
    const { button, panel } = open;
    if (!button.isConnected || !button.checkVisibility()) return close(false);
    const viewport = window.visualViewport;
    const width = viewport?.width ?? document.documentElement.clientWidth;
    const height = viewport?.height ?? window.innerHeight;
    const inset = 8;
    const gap = 4;
    const target = button.getBoundingClientRect();
    // A button scrolled out of sight takes its explanation with it.
    if (target.bottom < 0 || target.top > height) return close(false);
    panel.style.setProperty('--studio-help-max-width', `${width - 2 * inset}px`);
    // The height the whole explanation would take, read without resizing the panel: letting it grow for a moment
    // would pull back how far it is scrolled, at every placing, so its end could never be reached.
    const natural = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
    // Below the button, or above it when that has more room; never over the button, so a second press can close it.
    const below = height - inset - gap - target.bottom;
    const above = target.top - inset - gap;
    const placeAbove = natural > below && above > below;
    panel.style.setProperty('--studio-help-max-height', `${Math.max(placeAbove ? above : below, 0)}px`);
    const box = panel.getBoundingClientRect();
    const x = Math.max(inset, Math.min(target.left + (target.width - box.width) / 2, width - box.width - inset));
    const y = placeAbove ? target.top - gap - box.height : target.bottom + gap;
    panel.style.setProperty('--studio-help-x', `${x}px`);
    panel.style.setProperty('--studio-help-y', `${y}px`);
    // A scrolling explanation takes keyboard focus, so it can be scrolled without a pointer.
    if (panel.scrollHeight > panel.clientHeight) panel.tabIndex = 0;
    else panel.removeAttribute('tabindex');
  }
  const schedule = () => { if (open && !frame) frame = requestAnimationFrame(place); };

  function close(returnFocus) {
    if (!open) return;
    const { button, panel } = open;
    open = null;
    if (panel.matches(':popover-open')) panel.hidePopover();
    panel.remove();
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-controls');
    if (returnFocus && button.isConnected) button.focus();
  }

  function show(button) {
    close(false);
    const id = `architecture-studio-concept-${++openCount}`;
    const panel = element('div', null, 'studio-concept-popover');
    panel.id = id;
    panel.popover = 'manual';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-labelledby', `${id}-title`);
    panel.append(...explanation(button.dataset.studioConcept, chosenOption(button), `${id}-title`));
    // Right after its button, so that Tab moves from the button into the explanation and on.
    button.after(panel);
    panel.showPopover();
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', id);
    open = { button, panel };
    place();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest?.('.studio-hint-button');
    if (!button || !root.contains(button)) return;
    if (open?.button === button) close(false);
    else show(button);
  });
  const inside = target => open && (open.button.contains(target) || open.panel.contains(target));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !open) return;
    // Escape closes the explanation only: not the sheet, the Menu or the full screen around it.
    event.preventDefault();
    event.stopPropagation();
    close(inside(document.activeElement) || document.activeElement === document.body);
  }, true);
  document.addEventListener('pointerdown', event => { if (open && !inside(event.target)) close(false); }, true);
  document.addEventListener('focusin', event => { if (open && !inside(event.target)) close(false); }, true);
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('scroll', schedule, { capture: true, passive: true });
  window.visualViewport?.addEventListener('resize', schedule, { passive: true });
  window.visualViewport?.addEventListener('scroll', schedule, { passive: true });
}

/** The help already beside `anchor`, if any. */
function helpBeside(anchor) {
  if (anchor.tagName === 'CAPTION') {
    let before = anchor.closest('table')?.previousElementSibling;
    // An open explanation sits between its button and the table.
    if (before?.matches('[popover]')) before = before.previousElementSibling;
    return before?.matches('.studio-hint-button') ? before : null;
  }
  const next = anchor.nextElementSibling;
  return next?.matches('.studio-hint-button') ? next : null;
}

/**
 * Put a "?" beside every anchor of a concept inside `root`, and keep it right as the forms render and re-render: a
 * label whose text changes to another concept's gets that concept, and one that no longer names a concept loses it.
 */
function attachConceptHelp(root) {
  // The text each anchor had at the last scan: an anchor whose text and help are unchanged needs no new lookup.
  const seen = new WeakMap();
  function scan() {
    for (const anchor of root.querySelectorAll(anchorTags)) {
      const text = ownText(anchor);
      const help = helpBeside(anchor);
      if (seen.get(anchor)?.text === text && seen.get(anchor).help === help) continue;
      seen.set(anchor, { text, help });
      if (anchor.closest('svg, [popover]')) continue;
      const id = conceptAt(anchor, text);
      if (help && help.dataset.studioConcept === id) continue;
      // A button made by a data-studio-hint slot or addFieldHint is kept as it is.
      if (help && !('studioConceptAt' in help.dataset)) continue;
      help?.remove();
      if (!id) continue;
      const button = studioHint(id);
      button.dataset.studioConceptAt = '';
      placeBeside(anchor, button);
      seen.set(anchor, { text, help: button });
    }
  }
  let frame = 0;
  const relevant = record => !(record.target.closest?.('svg') || record.target.parentElement?.closest('svg'));
  new MutationObserver(records => {
    if (!frame && records.some(relevant)) frame = requestAnimationFrame(() => { frame = 0; scan(); });
  }).observe(root, { childList: true, subtree: true, characterData: true });
  scan();
}

export function mountStudioHints(root) {
  for (const slot of root.querySelectorAll('[data-studio-hint]')) {
    slot.replaceChildren(studioHint(slot.dataset.studioHint));
  }
  conceptPopovers(root);
  attachConceptHelp(root);
}

import { readArchitectureDslDraft } from './studio-dsl-assist.mjs';

const maximumVisibleChoices = 40;

function paint(mirror, source, tokens) {
  const document = mirror.ownerDocument;
  const fragment = document.createDocumentFragment();
  let offset = 0;
  for (const { kind, start, end } of tokens) {
    if (offset < start) fragment.append(source.slice(offset, start));
    const token = document.createElement('span');
    token.className = `studio-dsl-token-${kind}`;
    token.textContent = source.slice(start, end);
    fragment.append(token);
    offset = end;
  }
  // A trailing line occupies the same row as in the native editing surface.
  fragment.append(source.slice(offset), '\u200b');
  mirror.replaceChildren(fragment);
}

function caretBounds(mirror, offset) {
  const document = mirror.ownerDocument;
  const text = document.createTreeWalker(mirror, 4); // SHOW_TEXT
  for (let leaf = text.nextNode(); leaf; leaf = text.nextNode()) {
    if (offset > leaf.length) {
      offset -= leaf.length;
      continue;
    }
    const range = document.createRange();
    range.setStart(leaf, offset);
    range.collapse(true);
    return range.getBoundingClientRect();
  }
}

export function mountDslAssistance({ frame, source, mirror, list, trigger, status }) {
  const document = source.ownerDocument;
  let context, model, view, suggestion;
  let active = -1;
  let composing = false;
  let inserting = false;

  function hide(message = '') {
    suggestion = undefined;
    active = -1;
    list.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    source.removeAttribute('aria-activedescendant');
    status.textContent = message;
  }

  function positionList() {
    if (list.hidden) return;
    const caret = caretBounds(mirror, source.selectionStart);
    if (!caret) return;
    const box = frame.getBoundingClientRect();
    const x = Math.max(2, Math.min(caret.left - box.left, source.clientWidth - list.offsetWidth - 2));
    const below = Math.min(box.height, caret.bottom - box.top + 3);
    const above = caret.top - box.top - list.offsetHeight - 3;
    const y = below + list.offsetHeight <= box.height ? below : above;
    list.style.setProperty('--completion-x', `${x}px`);
    list.style.setProperty('--completion-y', `${Math.max(2, Math.min(y, box.height - list.offsetHeight - 2))}px`);
  }

  function syncScroll() {
    mirror.style.setProperty('--source-scroll-x', `${-source.scrollLeft}px`);
    mirror.style.setProperty('--source-scroll-y', `${-source.scrollTop}px`);
    frame.style.setProperty('--source-width', `${source.clientWidth}px`);
    frame.style.setProperty('--source-height', `${source.clientHeight}px`);
    positionList();
  }

  function select(index) {
    const previous = list.children[active];
    const current = list.children[index];
    if (!current) return;
    previous?.setAttribute('aria-selected', 'false');
    active = index;
    current.setAttribute('aria-selected', 'true');
    source.setAttribute('aria-activedescendant', current.id);
    if (current.offsetTop < list.scrollTop) list.scrollTop = current.offsetTop;
    if (current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = current.offsetTop + current.offsetHeight - list.clientHeight;
    }
  }

  function show(explicit = false) {
    if (!context || composing) return;
    const start = source.selectionStart;
    const end = source.selectionEnd;
    const next = context.suggest(model, start, end);
    if (!next) {
      hide(explicit ? 'No suggestions at the cursor.' : '');
      return;
    }
    const total = next.options.length;
    suggestion = { ...next, start, end, options: next.options.slice(0, maximumVisibleChoices) };
    active = -1;
    source.removeAttribute('aria-activedescendant');
    const options = suggestion.options.map(({ label, detail }, index) => {
      const item = document.createElement('li');
      item.id = `${list.id}-${index}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      item.dataset.index = index;
      const title = document.createElement('span');
      title.textContent = label;
      const description = document.createElement('span');
      description.textContent = detail;
      item.append(title, description);
      return item;
    });
    list.replaceChildren(...options);
    list.hidden = false;
    list.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
    status.textContent = total > options.length ? `Showing ${options.length} of ${total} suggestions. Type to narrow the list.` :
      `${total} ${total === 1 ? 'suggestion' : 'suggestions'} available. Arrow Down selects a suggestion.`;
    if (explicit) select(0);
    positionList();
  }

  function insert(index) {
    const selected = suggestion?.options[index];
    if (!selected) return;
    const { from, to, start, end } = suggestion;
    if (source.selectionStart !== start || source.selectionEnd !== end) {
      hide();
      return;
    }
    hide();
    inserting = true;
    source.focus({ preventScroll: true });
    source.setSelectionRange(from, to);
    // The browser editor's insert command records completion on its normal text undo stack.
    if (!document.execCommand('insertText', false, selected.insert)) {
      source.setRangeText(selected.insert, from, to, 'end');
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
    inserting = false;
    status.textContent = `Inserted ${selected.label}.`;
  }

  source.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented || composing) return;
    if (event.code === 'Space' && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      show(true);
      return;
    }
    if (!suggestion || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const count = suggestion.options.length;
        const next = event.key === 'ArrowDown' ? (active + 1) % count : active < 1 ? count - 1 : active - 1;
        select(next);
        break;
      }
      case 'Enter':
        if (active < 0) break;
        event.preventDefault();
        insert(active);
        break;
      case 'Escape':
        event.preventDefault();
        hide();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'Home':
      case 'End':
      case 'PageUp':
      case 'PageDown':
      case 'Tab':
        hide();
        break;
    }
  });

  source.addEventListener('pointerdown', () => hide());
  source.addEventListener('blur', event => {
    if (event.relatedTarget !== trigger) hide();
  });
  source.addEventListener('compositionstart', () => { composing = true; frame.classList.add('is-composing'); hide(); });
  source.addEventListener('compositionend', () => { composing = false; frame.classList.remove('is-composing'); });
  source.addEventListener('scroll', syncScroll);
  new ResizeObserver(syncScroll).observe(source);

  // Prevent desktop and synthesized touch clicks from moving the source selection.
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const option = event.target.closest('[role="option"]');
    if (option) insert(Number(option.dataset.index));
  });
  trigger.addEventListener('click', () => {
    const open = !list.hidden;
    source.focus({ preventScroll: true });
    if (open) hide();
    else show(true);
  });

  return {
    refresh(architecture, nextView, event) {
      model = architecture;
      view = nextView;
      context = readArchitectureDslDraft(source.value, view);
      paint(mirror, source.value, context.highlights);
      frame.classList.add('is-highlighted');
      syncScroll();
      if (!composing && !inserting && (event?.inputType === 'insertText' && /[\w.@"\/-]$/u.test(event.data ?? '') ||
          suggestion && event?.inputType?.startsWith('delete'))) show();
      else hide();
    },
    hide,
  };
}

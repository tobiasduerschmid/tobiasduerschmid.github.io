import { showStudioError } from './assistant-diagnostics.mjs';
import { actions, button, node, wrapField } from './editor-forms.mjs';
import { fieldDefinitions } from './field-definitions.mjs';
import { formattedText } from './formatted-text.mjs';

export function requirementText(markdown) {
  const body = node('div', null, 'studio-requirement-text');
  const fragment = formattedText(markdown ?? '');
  // Headings live under the selected requirement's h3. Keep the source level for round trips.
  let previous = 3;
  for (const original of fragment.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const depth = Number(original.tagName.slice(1));
    previous = Math.min(6, depth + 3, previous + 1);
    const heading = node('h' + previous);
    heading.dataset.level = depth;
    heading.append(...original.childNodes);
    original.replaceWith(heading);
  }
  body.append(fragment);
  return body;
}

const quoted = text => text.replaceAll('\u00a0', ' ').replace(/([\\*_~\x60\[\]<>|])/g, '\\$1')
  .replace(/^(\s*)(#{1,6}|[-+]|[0-9]+[.)])(?=\s)/gm, (_, space, marker) => space + marker.slice(0, -1) + '\\' + marker.slice(-1));
const children = element => [...element.childNodes].map(asMarkdown).join('');
const block = text => '\n\n' + text.trim() + '\n\n';
const marked = (text, mark) => text.trim() ? text.replace(/^(\s*)(.*?)(\s*)$/s, '$1' + mark + '$2' + mark + '$3') : text;

function listText(list) {
  return [...list.children].map((item, index) => {
    const marker = list.tagName === 'OL' ? (list.start + index) + '. ' : '- ';
    const lines = children(item).trim().replace(/\n{2,}/g, '\n');
    return marker + lines.replaceAll('\n', '\n' + ' '.repeat(marker.length));
  }).join('\n');
}

// Serialize only supported text semantics. Browser-generated styles, attributes and pasted HTML never enter the model.
function asMarkdown(item) {
  if (item.nodeType === Node.TEXT_NODE) return quoted(item.data);
  switch (item.tagName) {
    case 'BR': return '  \n';
    case 'B': case 'STRONG': return marked(children(item), '**');
    case 'I': case 'EM': return marked(children(item), '*');
    case 'U': return '<u>' + children(item) + '</u>';
    case 'DEL': case 'S': case 'STRIKE': return marked(children(item), '~~');
    case 'CODE': {
      const ticks = '\x60'.repeat(1 + Math.max(0, ...(item.textContent.match(/\x60+/g) ?? []).map(value => value.length)));
      return ticks + ' ' + item.textContent + ' ' + ticks;
    }
    case 'PRE': return block('~~~\n' + item.textContent.trimEnd() + '\n~~~');
    case 'A': return ['http:', 'https:'].includes(item.protocol) ?
      '[' + children(item) + '](<' + item.href + '>)' : children(item);
    case 'BLOCKQUOTE': return block(children(item).trim().replace(/^/gm, '> '));
    case 'H1': case 'H2': case 'H3': case 'H4': case 'H5': case 'H6':
      return block('#'.repeat(Number(item.dataset.level) || Math.max(1, Number(item.tagName[1]) - 3)) + ' ' + children(item));
    case 'UL': case 'OL': return block(listText(item));
    case 'HR': return block('---');
    case 'TABLE': {
      const lines = [...item.rows].map(row => '| ' + [...row.cells].map(cell => children(cell).trim()).join(' | ') + ' |');
      lines.splice(1, 0, '|' + ' --- |'.repeat(item.rows[0]?.cells.length ?? 1));
      return block(lines.join('\n'));
    }
    case 'DIV': case 'P': return block(children(item));
    default: return children(item);
  }
}

export function richDescription(markdown, label = 'Description') {
  const body = requirementText(markdown);
  body.contentEditable = 'true';
  body.setAttribute('role', 'textbox');
  body.setAttribute('aria-multiline', 'true');
  body.setAttribute('aria-label', label);
  const tools = actions();
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', label + ' formatting');
  const address = node('input');
  address.type = 'url';
  address.disabled = true;
  address.placeholder = fieldDefinitions.link.address;
  const link = wrapField('Link address', address);
  const linkTools = actions(link.wrapper, button('Apply link', applyLink), button('Cancel link', restoreSelection));
  linkTools.hidden = true;
  const notice = node('p', '', 'studio-notice');
  notice.setAttribute('role', 'status');
  let range;
  let changed = false;
  function remember() {
    const selection = window.getSelection();
    if (selection.rangeCount && body.contains(selection.anchorNode) && body.contains(selection.focusNode)) {
      range = selection.getRangeAt(0).cloneRange();
    }
  }
  function restoreSelection() {
    linkTools.hidden = address.disabled = true;
    notice.textContent = '';
    // Resetting a live caret would clear the browser's pending typing styles.
    if (body.ownerDocument.activeElement === body) return;
    body.focus();
    if (range && body.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
  // As in the site's rich notes, use browser editing commands so formatting participates in native undo.
  function format(command, value) {
    restoreSelection();
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(command, false, value);
    remember();
  }
  function applyLink() {
    if (!URL.canParse(address.value) || !['https:', 'http:'].includes(new URL(address.value).protocol)) {
      showStudioError(notice, 'Enter a web address starting with https:// or http://.');
      address.focus();
      return;
    }
    format('createLink', address.value);
    address.value = '';
  }
  function openLink() {
    if (!range || range.collapsed) {
      notice.textContent = 'Select the words you want to link first.';
      body.focus();
      return;
    }
    linkTools.hidden = address.disabled = false;
    address.focus();
  }
  const shortcuts = new Map();
  for (const [name, apply, shortcut] of [
    ['Paragraph', () => format('formatBlock', 'p')],
    ['Heading', () => format('formatBlock', 'h4')],
    ['Bold', () => format('bold'), 'B'],
    ['Italic', () => format('italic'), 'I'],
    ['Underline', () => format('underline'), 'U'],
    ['Bullets', () => format('insertUnorderedList'), 'Shift+8'],
    ['Numbered list', () => format('insertOrderedList'), 'Shift+7'],
    ['Link', openLink, 'K'],
    ['Remove link', () => format('unlink')],
  ]) {
    const control = button(name, apply);
    if (shortcut) {
      shortcuts.set(shortcut, apply);
      control.setAttribute('aria-keyshortcuts', 'Control+' + shortcut + ' Meta+' + shortcut);
      control.title = name + ' (Ctrl+' + shortcut + ' / Cmd+' + shortcut + ')';
    }
    tools.append(control);
  }
  body.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey === event.metaKey) return;
    // Shift+number produces punctuation on many layouts.
    const key = event.shiftKey ? 'Shift+' + event.code.replace(/^Digit/, '') : event.key.toUpperCase();
    const apply = shortcuts.get(key);
    if (!apply) return;
    event.preventDefault();
    if (event.repeat) return;
    remember();
    apply();
  });
  tools.addEventListener('mousedown', event => {
    remember();
    event.preventDefault();
  });
  for (const event of ['keyup', 'pointerup', 'focusout', 'input']) body.addEventListener(event, remember);
  body.addEventListener('input', () => { changed = true; });
  body.addEventListener('paste', event => {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  });
  body.addEventListener('drop', event => event.preventDefault());
  const wrapper = node('div', null, 'studio-description');
  wrapper.append(node('strong', label), tools, linkTools, notice, body);
  return { wrapper, control: body, read: () => changed ? children(body).replace(/\n{3,}/g, '\n\n').trim() : markdown };
}

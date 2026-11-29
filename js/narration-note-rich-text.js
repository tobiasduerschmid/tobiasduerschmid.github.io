/* Formatting, clipboard and serialization boundary for student-authored notes.
   Only semantic text markup crosses into storage or the printable document. */
(function () {
  'use strict';
  const allowedTags = ['p', 'div', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'ul', 'ol', 'li', 'span'];

  // Rich clipboard sources can put formatting in inline styles. Retain just
  // the supported meaning and discard every attribute before using the HTML.
  function keepFormatting(node) {
    const style = node.style;
    const decoration = style.textDecorationLine || style.textDecoration;
    const tags = [];
    if (style.fontWeight === 'bold' || Number(style.fontWeight) >= 600) tags.push('strong');
    if (/^(italic|oblique)/.test(style.fontStyle)) tags.push('em');
    if (decoration.includes('underline')) tags.push('u');
    if (decoration.includes('line-through')) tags.push('s');
    node.removeAttribute('style');
    for (const tag of tags) {
      const mark = document.createElement(tag);
      mark.append(...node.childNodes);
      node.append(mark);
    }
  }

  function clean(html) {
    const fragment = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: allowedTags, ALLOWED_ATTR: ['style'],
      ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, RETURN_DOM_FRAGMENT: true,
    });
    const container = document.createElement('div');
    container.append(fragment);
    container.querySelectorAll('[style]').forEach(keepFormatting);
    container.querySelectorAll('span').forEach(node => node.replaceWith(...node.childNodes));
    for (const [source, target] of [['b', 'strong'], ['i', 'em'], ['strike', 's']]) {
      container.querySelectorAll(source).forEach(node => {
        const replacement = document.createElement(target);
        replacement.append(...node.childNodes);
        node.replaceWith(replacement);
      });
    }
    return container.textContent.trim() ? container.innerHTML : '';
  }

  function plainText(text) {
    const container = document.createElement('div');
    container.textContent = text;
    return container.innerHTML;
  }

  function fromStored(entry, version) {
    if (version === 1 && typeof entry === 'string') return plainText(entry);
    if (version === 2 && entry && typeof entry.html === 'string') return clean(entry.html);
    throw new Error('Unsupported saved note');
  }

  function commandFor(event) {
    if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.isComposing) return null;
    if (event.shiftKey) {
      if (event.code === 'Digit7') return ['insertOrderedList', 'Numbered list'];
      if (event.code === 'Digit8') return ['insertUnorderedList', 'Bulleted list'];
      return null;
    }
    return { b: ['bold', 'Bold'], i: ['italic', 'Italic'], u: ['underline', 'Underline'] }[event.key.toLowerCase()];
  }

  // Native editing commands preserve selection and browser undo/redo history.
  // Keep this deprecated API isolated until an undo-preserving replacement exists.
  function execute(command, value = null) {
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(command, false, value);
  }

  function mount(field, onChange, announce) {
    field.contentEditable = 'true';
    field.closest('[data-notes-input]')?.removeAttribute('hidden');
    field.addEventListener('input', onChange);
    field.addEventListener('keydown', event => {
      const command = commandFor(event);
      if (!command) return;
      const selection = window.getSelection();
      if (!selection || !field.contains(selection.anchorNode) || !field.contains(selection.focusNode)) return;
      event.preventDefault();
      execute(command[0]);
      onChange();
      announce(`${command[1]} ${document.queryCommandState(command[0]) ? 'on' : 'off'}.`);
    });
    field.addEventListener('paste', event => {
      event.preventDefault();
      const html = event.clipboardData.getData('text/html');
      if (html) execute('insertHTML', clean(html));
      else execute('insertText', event.clipboardData.getData('text/plain'));
      onChange();
    });
    // Dropping arbitrary document fragments bypasses the controlled paste path.
    field.addEventListener('drop', event => event.preventDefault());
  }

  window.NarrationNoteRichText = { clean, execute, fromStored, mount };
})();

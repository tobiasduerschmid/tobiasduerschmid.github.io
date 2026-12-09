import { Marked } from '../vendor/marked/18.4.0/marked.esm.mjs';
import '../vendor/dompurify/3.4.17/purify.min.js';

const escaped = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const markdown = new Marked({ renderer: {
  // Markdown has no underline syntax, so accept only the exact tags the editor writes.
  html: ({ text }) => text === '<u>' || text === '</u>' ? text : escaped(text),
  image: ({ text }) => escaped(text),
} });
const allowed = ['a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
  'li', 'ol', 'p', 'pre', 'strong', 'table', 'thead', 'tbody', 'th', 'td', 'tr', 'u', 'ul'];

export function formattedText(text) {
  const fragment = window.DOMPurify.sanitize(markdown.parse(text), {
    ALLOWED_TAGS: allowed, ALLOWED_ATTR: ['href', 'start'], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  for (const link of fragment.querySelectorAll('a')) {
    if (!link.hasAttribute('href') || !['http:', 'https:'].includes(link.protocol)) link.replaceWith(...link.childNodes);
    else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }
  for (const cell of fragment.querySelectorAll('thead th')) cell.scope = 'col';
  return fragment;
}

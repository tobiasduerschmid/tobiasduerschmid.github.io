import { chatReplyParts, drawAssistantDiagram } from './assistant-diagrams.mjs';
import { formattedText } from './formatted-text.mjs';

function appendProse(body, text, headings) {
  const fragment = formattedText(text);
  for (const original of fragment.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const depth = Number(original.tagName.slice(1));
    headings.base ??= depth;
    headings.last = Math.max(3, Math.min(6, headings.last + 1, 3 + depth - headings.base));
    const heading = document.createElement('h' + headings.last);
    heading.append(...original.childNodes);
    original.replaceWith(heading);
  }
  for (const table of fragment.querySelectorAll('table')) {
    const scroll = document.createElement('div');
    scroll.className = 'studio-chat-table';
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', 'Table from the assistant reply');
    table.replaceWith(scroll);
    scroll.append(table);
  }
  body.append(fragment);
}

const proseText = node => node.textContent.replace(/\s+/g, ' ').trim();
// Roughly half a minute of speech. Also bound languages without word spaces.
const brief = text => text && text.length <= 600 && text.split(/\s+/).length <= 90;

/** Only short prose is ready to speak verbatim. A lead paragraph can miss the actual finding. */
export async function renderAssistantReply(body, source, signal) {
  const headings = { last: 2 };
  const descriptions = [];
  for (const part of chatReplyParts(source)) {
    signal.throwIfAborted();
    if ('text' in part) appendProse(body, part.text, headings);
    else {
      descriptions.push(await drawAssistantDiagram(body, part, signal, descriptions.length));
    }
  }
  signal.throwIfAborted();
  const blocks = [...body.children];
  const paragraphs = blocks.filter(block => block.matches('p')).map(proseText);
  const prose = paragraphs.join('\n\n');
  const structured = paragraphs.length !== blocks.length || /^\s*[\[{][\s\S]*[\]}]\s*$/.test(source);
  if (!structured && brief(prose)) return { spoken: prose, source };
  // If summarization fails, avoid reading a whole long reply or a diagram transcript.
  const opening = paragraphs[0];
  const fallback = brief(opening) && !/^[\[{]|:$/.test(opening) ? opening : descriptions.find(brief);
  return { source, fallback };
}

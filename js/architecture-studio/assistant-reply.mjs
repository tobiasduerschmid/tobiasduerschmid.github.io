import { tutorReplyParts } from '../browser-llm/tutor-diagrams.mjs';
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

/** Present the written answer first. For speech, prefer its conversational takeaway to reciting the supporting detail. */
export async function renderAssistantReply(body, source, signal) {
  const headings = { last: 2 };
  const descriptions = [];
  for (const part of tutorReplyParts(source)) {
    signal.throwIfAborted();
    if ('text' in part) appendProse(body, part.text, headings);
    else {
      const { drawAssistantDiagram } = await import('./assistant-diagrams.mjs');
      descriptions.push(await drawAssistantDiagram(body, part, signal, descriptions.length));
    }
  }
  signal.throwIfAborted();
  const blocks = [...body.children];
  const structured = blocks.some(block => !block.matches('p')) || /^[\s]*[\[{][\s\S]*[\]}]\s*$/.test(source);
  if (!structured) return { spoken: blocks.map(proseText).join('\n\n') || source, source };

  const first = body.firstElementChild;
  const lead = first?.matches('p') ? proseText(first) : '';
  // A short introduction such as "Here are the results:" needs a summary of the results themselves.
  const takeaway = lead.length >= 24 && lead.length <= 560 && !/^[\[{]|:$/.test(lead) ? lead : '';
  return { spoken: takeaway, source, fallback: descriptions.find(Boolean) };
}

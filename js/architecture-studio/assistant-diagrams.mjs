import { diagramSVG, normalizeDiagramSource, sanitizedDiagram } from '../browser-llm/tutor-diagrams.mjs';
import { loadAssistantDiagramAssets } from './studio-uml-assets.mjs';

const componentLifeline = /^(\s*)component(\s+\w+\s*:\s*\S.*)$/i;
const sequenceMessage = /^\w+\s*(->>|-->|->)\s*\w+\s*:\s*\S/;
const layoutMode = /^\s*layout\s+(?:compact(?:\s+\S+)?|landscape|portrait|square|tight|auto|default|none)\s*$/i;

// Prefer unambiguous lifeline/message syntax over a mistaken fence. A component
// can also have a --> relationship, so only convert components with a ->> send.
function isFlatSequence(lines) {
  const statements = lines.map(line => line.trim()).filter(line => line && !/^layout\s+/i.test(line));
  if (!statements.every(line => sequenceMessage.test(line) || componentLifeline.test(line) ||
    /^(?:actor|participant)\s+\w+\s*:\s*\S/i.test(line))) return false;
  if (statements.some(line => line.match(sequenceMessage)?.[1] === '->>')) return true;
  return statements.some(line => /^participant\s+/i.test(line)) && statements.some(line => sequenceMessage.test(line))
    && !statements.some(line => componentLifeline.test(line));
}

// The shared tokenizer flags only the first diagram as valid for tutorials.
// Studio checks each block independently and bounds automatic work per reply.
function prepareChatDiagram({ source, type }, width, height) {
  const lines = source.split(/\r?\n/);
  if (source.length > 8000 || lines.length > 120) {
    return { problem: 'This diagram exceeds 8,000 characters or 120 lines. Ask for a smaller view.' };
  }
  if (lines.shift()?.trim() !== '@startuml' || lines.pop()?.trim() !== '@enduml') {
    return { problem: 'A diagram needs @startuml and @enduml on separate lines.' };
  }
  const first = lines.findIndex(line => !/^\s*(?:layout\s+.*)?\s*$/i.test(line));
  const caption = lines[first]?.trim().match(/^(?:(?:\/\/|#|'|%%)\s*)?caption\s*:\s*(.+)$/i)?.[1]?.trim();
  if (caption) lines.splice(first, 1);

  let body = lines.filter(line => !layoutMode.test(line));
  if (isFlatSequence(body)) {
    type = 'sequence';
    body = body.map(line => line.replace(componentLifeline, '$1participant$2'));
  }
  const size = width && height ? ' ' + width + 'x' + height : '';
  const layout = ['layout compact' + size];
  if (type === 'sequence' && !body.some(line => /^\s*layout\s+wrap\s+\d+\s*$/i.test(line))) {
    layout.push('layout wrap 110');
  }
  const renderSource = normalizeDiagramSource(['@startuml', ...layout, ...body, '@enduml'].join('\n'));
  return { type, caption, renderSource };
}

/** Draw a single reply figure. Its caption and structural description also serve readers listening to the reply. */
export async function drawAssistantDiagram(host, part, signal = new AbortController().signal, index = 0) {
  signal.throwIfAborted();
  const doc = host.ownerDocument;
  const figure = doc.createElement('figure');
  figure.className = 'studio-chat-diagram';
  const canvas = doc.createElement('div');
  canvas.className = 'studio-chat-diagram-canvas';
  canvas.dataset.umlFit = 'readable';
  canvas.setAttribute('role', 'img');
  const caption = doc.createElement('figcaption');
  const source = doc.createElement('details');
  const summary = doc.createElement('summary');
  summary.textContent = 'Diagram source (ArchUML)';
  const code = doc.createElement('pre');
  code.tabIndex = 0;
  code.setAttribute('role', 'region');
  code.setAttribute('aria-label', 'ArchUML diagram source');
  code.textContent = part.source;
  source.append(summary, code);
  figure.append(caption, canvas, source);
  host.append(figure);
  const { type, caption: authored, renderSource, problem } = prepareChatDiagram(
    part, canvas.clientWidth, host.closest('[data-chat-transcript]')?.clientHeight,
  );
  if (problem) {
    canvas.remove();
    source.open = true;
    caption.textContent = problem;
    return problem;
  }

  // Show the effective source, including any corrected notation, for reuse.
  code.textContent = authored ? renderSource.replace('@startuml', () => '@startuml\ncaption: ' + authored) : renderSource;
  async function draw(renderSignal) {
    caption.textContent = 'Drawing diagram…';
    try {
      const [svg] = await Promise.all([diagramSVG(type, renderSource, renderSignal), loadAssistantDiagramAssets()]);
      renderSignal.throwIfAborted();
      const fragment = sanitizedDiagram(svg, window.DOMPurify);
      if (!fragment.querySelector('svg')) throw new Error('Empty diagram.');
      canvas.replaceChildren(fragment);
      window.UMLShared.prepareDiagramContainer(canvas, type);
      window.UMLShared.fitSVGToContent(canvas, 10);
      window.UMLShared.applySvgAccessibility(canvas, type, renderSource);
      const description = canvas.getAttribute('aria-label');
      caption.textContent = authored || description;
      return [authored, description].filter(Boolean).join(' ');
    } catch (error) {
      if (renderSignal.aborted) {
        figure.remove();
        throw error;
      }
      canvas.remove();
      source.open = true;
      caption.textContent = 'The ' + type + ' diagram could not be drawn. Its ArchUML source is available below.';
      return caption.textContent;
    }
  }

  if (index < 4) return draw(signal);
  // Keep an unusually long reply from creating an unbounded queue of workers.
  canvas.hidden = true;
  caption.textContent = authored || 'ArchUML ' + type + ' diagram';
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = 'Draw diagram';
  button.addEventListener('click', async () => {
    button.setAttribute('aria-disabled', 'true');
    canvas.hidden = false;
    // The conversation closes its request signal once the reply is complete.
    await draw(new AbortController().signal);
    if (button.ownerDocument.activeElement === button) summary.focus();
    button.remove();
  }, { once: true });
  canvas.before(button);
  return caption.textContent;
}

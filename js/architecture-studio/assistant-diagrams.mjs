import { diagramSVG, normalizeDiagramSource, sanitizedDiagram } from '../browser-llm/tutor-diagrams.mjs';
import { loadAssistantDiagramAssets } from './studio-uml-assets.mjs';

/** Draw a single reply figure. Its caption and structural description also serve readers listening to the reply. */
export async function drawAssistantDiagram(host, part, signal = new AbortController().signal) {
  signal.throwIfAborted();
  const doc = host.ownerDocument;
  const figure = doc.createElement('figure');
  figure.className = 'studio-chat-diagram';
  const canvas = doc.createElement('div');
  canvas.className = 'studio-chat-diagram-canvas';
  canvas.dataset.umlFit = 'readable';
  canvas.setAttribute('role', 'img');
  const caption = doc.createElement('figcaption');
  caption.textContent = 'Drawing diagram…';
  const source = doc.createElement('details');
  const summary = doc.createElement('summary');
  summary.textContent = 'Diagram source (ArchUML)';
  const code = doc.createElement('pre');
  code.textContent = part.source;
  source.append(summary, code);
  figure.append(caption, canvas, source);
  host.append(figure);
  try {
    if (!part.valid) throw new Error('Incomplete diagram.');
    // Captions belong to the figure, outside the syntax the worker parses.
    const lines = part.source.split('\n');
    const first = lines.findIndex(line => !/^\s*(?:@startuml|layout\s+.*)?\s*$/i.test(line));
    const authored = lines[first]?.trim().match(/^(?:(?:\/\/|#|'|%%)\s*)?caption\s*:\s*(.+)$/i)?.[1]?.trim();
    if (authored) lines.splice(first, 1);
    const renderSource = normalizeDiagramSource(lines.join('\n'));
    const [svg] = await Promise.all([diagramSVG(part.type, renderSource, signal), loadAssistantDiagramAssets()]);
    signal.throwIfAborted();
    const fragment = sanitizedDiagram(svg, window.DOMPurify);
    if (!fragment.querySelector('svg')) throw new Error('Empty diagram.');
    canvas.replaceChildren(fragment);
    window.UMLShared.prepareDiagramContainer(canvas, part.type);
    window.UMLShared.fitSVGToContent(canvas);
    window.UMLShared.applySvgAccessibility(canvas, part.type, renderSource);
    const description = canvas.getAttribute('aria-label');
    caption.textContent = authored || description;
    return [authored, description].filter(Boolean).join(' ');
  } catch (error) {
    if (signal.aborted || error.name === 'AbortError') {
      figure.remove();
      throw error;
    }
    canvas.remove();
    source.open = true;
    caption.textContent = 'The diagram could not be drawn. Its ArchUML source is available below.';
    return caption.textContent;
  }
}

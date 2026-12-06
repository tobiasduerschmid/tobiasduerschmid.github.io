import { diagramSVG, normalizeDiagramSource, sanitizedDiagram } from '../browser-llm/tutor-diagrams.mjs';
import { loadAssistantDiagramAssets } from './studio-uml-assets.mjs';

const componentLifeline = /^(\s*)component(\s+\w+\s*:\s*\S.*)$/i;
const sequenceMessage = /^\w+\s*(->>|-->|->)\s*\w+\s*:\s*\S/;

// Replies sometimes call lifelines "component". Convert only the flat message
// diagrams with asynchronous arrows, which have no meaning in component views.
function repairSequence(type, lines) {
  if (type !== 'component' && type !== 'sequence') return null;
  const statements = lines.map(line => line.trim()).filter(line => line && !/^@(?:start|end)uml$/i.test(line));
  const mixed = statements.some(line => componentLifeline.test(line)) &&
    statements.some(line => line.match(sequenceMessage)?.[1] === '->>') &&
    statements.every(line => componentLifeline.test(line) || sequenceMessage.test(line) || /^participant\s+\w+\s*:\s*\S/.test(line));
  return mixed ? lines.map(line => line.replace(componentLifeline, '$1participant$2')).join('\n') : null;
}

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
    const repaired = repairSequence(part.type, lines);
    const type = repaired ? 'sequence' : part.type;
    const renderSource = normalizeDiagramSource(repaired ?? lines.join('\n'));
    const [svg] = await Promise.all([diagramSVG(type, renderSource, signal), loadAssistantDiagramAssets()]);
    signal.throwIfAborted();
    const fragment = sanitizedDiagram(svg, window.DOMPurify);
    if (!fragment.querySelector('svg')) throw new Error('Empty diagram.');
    canvas.replaceChildren(fragment);
    window.UMLShared.prepareDiagramContainer(canvas, type);
    window.UMLShared.fitSVGToContent(canvas);
    window.UMLShared.applySvgAccessibility(canvas, type, renderSource);
    if (repaired) code.textContent = renderSource;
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

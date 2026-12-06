// These sources belong to Studio and ArchUML. Use the same definitions as
// the editor so changing a rule doesn't leave a second manual to maintain.
import { styleProfiles } from './analysis.mjs';
import { studioDslDetails } from './studio-dsl-reference.mjs';

async function styleCatalog() {
  const { styleRequirements, styleQualities } = await import('./style-guidance.mjs');
  return Object.entries(styleProfiles).map(([id, profile]) => {
    const qualities = styleQualities[id];
    const lines = [`### ${id} (v${profile.version})`, profile.description, ...styleRequirements(profile)];
    if (qualities) lines.push(qualities.promotes, qualities.costs, qualities.source);
    return lines.join('\n');
  }).join('\n\n');
}

async function tacticGuide() {
  const { tacticCatalog } = await import('./tactic-catalog.mjs');
  return tacticCatalog.map(({ quality, category, name, approach, promotes, inhibits, inStudio, studio }) => [
    `### ${quality} / ${category} / ${name}`, approach, 'Benefit — ' + promotes, 'Cost — ' + inhibits,
    studio.kind === 'none' ? 'Unmodeled — ' + studio.reason : inStudio,
  ].join('\n')).join('\n\n');
}

export const archumlReference = '../../ArchUML/REFERENCE.md';

const diagramSections = new Map([
  ['sequence', 'Sequence Diagrams'], ['component', 'Component Diagrams'], ['class', 'Class Diagrams'],
  ['deployment', 'Deployment Diagrams'], ['activity', 'Activity Diagrams'], ['state', 'State Machine Diagrams'],
  ['use case', 'Use Case Diagrams'],
]);

/** Select whole sections, keeping all examples, global directives and annotation rules verbatim.
 * Ambiguity, an explicit manual request or a renamed section falls back to the complete reference. */
export function diagramReference(manual, request) {
  if (/(?:^|\s)[$/]archuml\b|\b(?:manual|reference)\b/i.test(request)) return manual;
  const types = [...diagramSections].filter(([name]) => new RegExp('\\b' + name.replace(' ', '[ -]?') + '\\b', 'i').test(request));
  if (!types.length) return manual;
  const headings = new Set(['Global Directives', 'Element Highlighting', 'Teaching Callouts', 'Notes & Annotations',
    ...types.map(([, heading]) => heading)]);
  const sections = manual.split(/(?=^## )/m);
  const selected = sections.filter(section => headings.delete(section.split('\n', 1)[0].slice(3).trim()));
  if (headings.size) return manual;
  return '# ArchUML Syntax Reference (selected sections)\nUse load_skills with archuml for the full manual.\n' + selected.join('');
}

export const knowledge = new Map([
  ['archuml', read => read(archumlReference)],
  ['dsl', studioDslDetails],
  ['styles', styleCatalog],
  ['styles/coordination', async () => {
    const { connectorElementsTable, connectorSemanticsTable } = await import('./connector-contracts.mjs');
    return connectorElementsTable() + '\n\n' + connectorSemanticsTable();
  }],
  ['tactics', tacticGuide],
]);

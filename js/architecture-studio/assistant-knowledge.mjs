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

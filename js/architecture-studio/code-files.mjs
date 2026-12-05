// The Code view's files: a way to find any class of a design's code and of the framework without following links.
// The design's code is one file per class (component, assembly, customized connector type, inline routing policy) and
// one for the system's wiring, each listing its members; the framework is one folder per layer, after the layers of
// docs/architecture-studio.md, with one file per class. Files are named after each language's convention. Every entry
// leads to a code target, so opening one is the same as following a link. A style claim's reading and an applied
// tactic are views of the design, not files, and are reached from Styles and tactics.
import { codeTargetKey, codeTargetLabel } from './code-targets.mjs';
import { frameworkClassNames, frameworkConcepts } from './code-framework.mjs';
import { codeFileName } from './code-printers/index.mjs';

/**
 * @typedef {import('./code-targets.mjs').CodeTarget} CodeTarget
 * @typedef {{ name: string, detail: string, target: CodeTarget }} FileMember One member of a class: its name in the
 *   code (or the element's label where the code gives it none) and what kind of member it is.
 * @typedef {{ kind: 'file', name: string, target: CodeTarget, members: FileMember[] }} CodeFile
 * @typedef {{ kind: 'folder', name: string, children: (CodeFolder|CodeFile)[] }} CodeFolder
 */

/** The layers of the framework, in the order of the framework table, and which concepts each holds. */
const frameworkLayers = [
  { name: 'Components and ports', holds: concept => ['input-port', 'component', 'output-port'].includes(concept) },
  { name: 'Connector elements', holds: concept => concept.startsWith('element:') },
  { name: 'Connectors', holds: concept => ['connector-role', 'connector'].includes(concept)
    || /^(line|connector):/.test(concept) },
  { name: 'Routing', holds: concept => concept === 'policy-interface' || concept.startsWith('policy:') },
  { name: 'Styles', holds: concept => concept === 'restriction' || concept.startsWith('role:') },
  { name: 'Tactics', holds: concept => concept.startsWith('watchdog:') },
  { name: 'Platform', holds: concept => concept === 'platform' || concept === 'host' || concept.startsWith('platform:') },
];

/** What a member is, in the words the Studio uses for it. */
const memberDetails = {
  input: 'input', handler: 'handler', output: 'output', state: 'state', watch: 'Watch', periodic: 'Heartbeat routine',
  creation: 'creation', binding: 'binding', compose: 'element', role: 'role', comment: 'comment',
};

/** The members of a unit that stand for an element of their own, each element once. */
function fileMembers(unit, { naming, model }) {
  const seen = new Set([codeTargetKey(unit.target)]);
  return unit.members.filter(member => {
    const key = codeTargetKey(member.target);
    return !seen.has(key) && seen.add(key);
  }).map(member => ({
    name: naming.targetName(member.target) ?? codeTargetLabel(member.target, model),
    detail: memberDetails[member.kind] ?? member.kind,
    target: member.target,
  }));
}

function designFiles(codeModel, context) {
  return codeModel.units.filter(unit => unit.kind !== 'comment-block').map(unit => ({
    kind: 'file',
    name: codeFileName(context.language, context.naming.targetName(unit.target) ?? unit.name),
    target: unit.target,
    members: fileMembers(unit, context),
  }));
}

function frameworkFolders({ language, shows }) {
  const concepts = frameworkConcepts().filter(concept => shows({ kind: 'concept', id: concept }));
  return frameworkLayers.map(({ name, holds }) => ({
    kind: 'folder',
    name,
    children: concepts.filter(holds).map(concept => ({
      kind: 'file',
      name: codeFileName(language, frameworkClassNames[concept]),
      target: { kind: 'concept', id: concept },
      members: [],
    })),
  })).filter(folder => folder.children.length);
}

/**
 * The files of a design's code and of the framework, in one language.
 * @param {import('./code-model.mjs').CodeModel} codeModel
 * @param {{ language: string, naming: ReturnType<typeof import('./code-printers/index.mjs').codeNames>, model: object,
 *   shows: (target: CodeTarget) => boolean }} context `naming` is the design's naming table in `language`; `shows`
 *   says whether the Code view can show a target, so that a framework class it cannot show is left out.
 * @returns {CodeFolder[]}
 */
export function codeFiles(codeModel, context) {
  return [
    { kind: 'folder', name: 'Your design', children: designFiles(codeModel, context) },
    { kind: 'folder', name: 'Framework', children: frameworkFolders(context) },
  ];
}

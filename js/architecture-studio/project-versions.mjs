/**
 * The project of versions: several named designs of one architecture, one of them open.
 *
 * A project is `{ project: 1, open, versions: [{ name, from?, note?, design }] }`.
 * This module reads and writes both file forms (a plain design, or the project wrapper),
 * checks names and notes, and performs the version operations. It is pure: no DOM, no
 * storage, and no function changes its argument. Operations a student can be refused
 * return `{ project }` or `{ issue }`, `issue` being a sentence to show; asking for a
 * version the project does not list is a programming error and throws.
 */
import { ArchitectureModelError, printDesignDsl, validateArchitecture } from './analysis.mjs';
import { designStatement, readDesignStatement } from './studio-dsl-codec.mjs';
import { alternatives, keyword, property, record, slot, text as dslText } from './studio-dsl-schema.mjs';
import { ArchitectureDslError, byteLength, DslLocations, formatDsl, maximumDesignBytes, maximumFileLength, parseDslSyntax } from './studio-dsl-syntax.mjs';

export const MAXIMUM_VERSIONS = 12;
const MAXIMUM_PROJECT_BYTES = 2 * 1024 * 1024;
const MAXIMUM_NAME_CHARACTERS = 40;
const MAXIMUM_NOTE_CHARACTERS = 200;
const FIRST_VERSION = 'main';
const NAME_CHARACTERS = /^[\p{L}\p{N} _.-]+$/u;

const sentences = {
  nameLength: 'Enter a version name of 1 to 40 characters.',
  nameCharacters: 'Use only letters, digits, spaces, hyphens, underscores and periods in a version name.',
  nameTaken: name => `A version named “${name}” already exists.`,
  full: 'A project holds at most 12 versions. Delete one to make another.',
  note: 'Enter a note of one line and at most 200 characters.',
  lastVersion: 'The last version cannot be deleted.',
  notJson: 'This file is not valid JSON.',
  projectTooLarge: 'Choose a design smaller than 2 MB.',
  designTooLarge: 'Choose a design smaller than 512 KB.',
  format: 'This project file has a format this Studio cannot open.',
  versionCount: 'A project file lists 1 to 12 versions.',
  repeated: name => `Version names in a project must be unique: “${name}” appears twice.`,
  unlistedOpen: name => `The project opens version “${name}”, which it does not list.`,
  unlistedFrom: (name, from) => `Version “${name}” is made from “${from}”, which the project does not list.`,
  versionTooLarge: name => `Version “${name}” is larger than 512 KB.`,
  inVersion: (name, sentence) => `Version “${name}”: ${sentence}`,
};

const characterCount = text => [...text].length;
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

/** A project of one version, `main`, holding `design`. */
export function projectOf(design) {
  return { project: 1, open: FIRST_VERSION, versions: [{ name: FIRST_VERSION, design }] };
}

/** The version that is open. */
export function openEntry(project) {
  return versionNamed(project, project.open);
}

function versionNamed(project, name) {
  const version = project.versions.find(candidate => candidate.name === name);
  if (!version) throw new Error(`The project has no version “${name}”.`);
  return version;
}

/** Why `name` cannot name a version, or null. `except` is the name of the version being renamed. */
export function nameIssue(project, name, except) {
  const trimmed = String(name ?? '').trim();
  const formatIssue = nameFormatIssue(trimmed);
  if (formatIssue) return formatIssue;
  const taken = project.versions.some(version => version.name !== except && sameName(version.name, trimmed));
  return taken ? sentences.nameTaken(trimmed) : null;
}

function nameFormatIssue(name) {
  const length = characterCount(name);
  if (length < 1 || length > MAXIMUM_NAME_CHARACTERS) return sentences.nameLength;
  return NAME_CHARACTERS.test(name) ? null : sentences.nameCharacters;
}

/** Why `note` cannot be a version's note, or null. An empty note means no note. */
export function noteIssue(note) {
  const trimmed = String(note ?? '').trim();
  if (/[\r\n]/.test(trimmed) || characterCount(trimmed) > MAXIMUM_NOTE_CHARACTERS) return sentences.note;
  return null;
}

/** `base` if it is free, else the first free `base 2`, `base 3`, …, shortened to fit 40 characters. */
export function suggestName(project, base) {
  const stem = String(base ?? '').trim() || FIRST_VERSION;
  if (!nameIssue(project, stem)) return stem;
  for (let number = 2; ; number += 1) {
    const suffix = ` ${number}`;
    const room = MAXIMUM_NAME_CHARACTERS - suffix.length;
    const candidate = `${[...stem].slice(0, room).join('').trimEnd()}${suffix}`;
    if (!nameIssue(project, candidate)) return candidate;
  }
}

/** The project with the open version's design replaced by `design`. */
export function withOpenDesign(project, design) {
  return replaceVersion(project, project.open, version => ({ ...version, design }));
}

/** The project with version `name` open. Throws for a name the project does not list. */
export function switchVersion(project, name) {
  versionNamed(project, name);
  return { ...project, open: name };
}

/** A copy of the open version, made from it, named `name`, and opened. */
export function branchVersion(project, { name, note = '' }) {
  const issue = additionIssue(project, name) ?? noteIssue(note);
  if (issue) return { issue };
  const origin = openEntry(project);
  const version = withNote({ name: name.trim(), from: origin.name, design: structuredClone(origin.design) }, note);
  return { project: appendOpened(project, version) };
}

/** `design` added as a new version `name`, made from no other version, and opened. */
export function addVersion(project, { name, design }) {
  const issue = additionIssue(project, name);
  if (issue) return { issue };
  return { project: appendOpened(project, { name: name.trim(), design: structuredClone(design) }) };
}

function additionIssue(project, name) {
  if (project.versions.length >= MAXIMUM_VERSIONS) return sentences.full;
  return nameIssue(project, name);
}

function appendOpened(project, version) {
  return { ...project, open: version.name, versions: [...project.versions, version] };
}

/** Version `oldName` renamed to `newName`; the open name and every `from` follow. */
export function renameVersion(project, oldName, newName) {
  versionNamed(project, oldName);
  const issue = nameIssue(project, newName, oldName);
  if (issue) return { issue };
  const name = newName.trim();
  const versions = project.versions.map(version => {
    const renamed = version.name === oldName ? { ...version, name } : version;
    return renamed.from === oldName ? { ...renamed, from: name } : renamed;
  });
  return { project: { ...project, open: project.open === oldName ? name : project.open, versions } };
}

/** Version `name` with `note`; an empty note removes it. */
export function setNote(project, name, note) {
  versionNamed(project, name);
  const issue = noteIssue(note);
  if (issue) return { issue };
  return { project: replaceVersion(project, name, version => withNote(version, note)) };
}

/**
 * The project without version `name`. Versions made from it lose their `from`. When it was
 * open, the version it was made from opens, else the first remaining one.
 */
export function deleteVersion(project, name) {
  const deleted = versionNamed(project, name);
  if (project.versions.length === 1) return { issue: sentences.lastVersion };
  const versions = project.versions
    .filter(version => version !== deleted)
    .map(version => (version.from === name ? withoutFrom(version) : version));
  const open = project.open !== name ? project.open : (deleted.from ?? versions[0].name);
  return { project: { ...project, open, versions } };
}

function replaceVersion(project, name, change) {
  versionNamed(project, name);
  return { ...project, versions: project.versions.map(version => (version.name === name ? change(version) : version)) };
}

function withNote({ note: _previous, ...version }, note) {
  const trimmed = String(note ?? '').trim();
  return trimmed ? { ...version, note: trimmed } : version;
}

function withoutFrom({ from: _origin, ...version }) {
  return version;
}

const completeSystem = {
  read: note => readDesignStatement(note, validateArchitecture),
  write: (_name, model) => designStatement(model),
};
const versionGrammar = record([['name', dslText]], [
  property('From', 'from', dslText), property('Note', 'note', dslText),
  slot('System', 'design', completeSystem, { required: true }),
]);
const projectGrammar = record([], [
  property('Open', 'open', dslText, { required: true }),
  property('Assistant', 'assistantEnabled', alternatives(true, false)),
  slot('Version', 'versions', {
    ...versionGrammar,
    read(note, context, path) {
      try {
        return versionGrammar.read(note, context, path);
      } catch (error) {
        throw new Error(sentences.inVersion(note.args[0]?.value ?? '', error.message));
      }
    },
  }, { repeat: true, required: true }),
]);

/** A sole unannotated main can travel as a standalone System. Project settings travel in a Project. */
export function printProjectDsl(project) {
  // Check the same limits at output so a failed autosave cannot replace the last readable draft.
  const encoded = JSON.stringify(project);
  if (byteLength(encoded) > MAXIMUM_PROJECT_BYTES) {
    throw new RangeError('This project exceeds 2 MB. Download individual versions or remove a version to save the project.');
  }
  for (const { name, design } of project.versions) {
    if (byteLength(JSON.stringify(design)) > maximumDesignBytes) throw new RangeError(sentences.versionTooLarge(name));
  }
  const [only] = project.versions;
  if (project.versions.length === 1 && only.name === FIRST_VERSION && only.from === undefined && !only.note && project.assistantEnabled === undefined) {
    return printDesignDsl(only.design);
  }
  const source = formatDsl(projectGrammar.write('Project', project));
  if (byteLength(source) > maximumFileLength) throw new RangeError('The formatted project exceeds 8 MB. Download individual versions.');
  return source;
}

/** Read a standalone System or versioned Project. Previously saved JSON opens through the same validation. */
export function parseProject(text) {
  if (typeof text !== 'string' || byteLength(text) > maximumFileLength) throw new Error('Choose a file smaller than 8 MB.');
  if (text.trimStart().startsWith('{')) {
    if (byteLength(text) > MAXIMUM_PROJECT_BYTES) throw new Error(sentences.projectTooLarge);
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      throw new Error(sentences.notJson);
    }
    return isProjectWrapper(value) ? readProject(value) : projectOf(readPlainDesign(value, text));
  }
  const [root, extra] = parseDslSyntax(text, maximumFileLength);
  if (extra) throw new ArchitectureDslError('Keep one System or Project in a file.', extra.at);
  if (keyword(root?.name, 'System')) {
    return projectOf(readDesignStatement(root, validateArchitecture));
  }
  if (!keyword(root?.name, 'Project')) throw new ArchitectureDslError('Start the file with System or Project.', root?.at);
  const project = { project: 1, ...projectGrammar.read(root, { locations: new DslLocations() }, '') };
  if (byteLength(JSON.stringify(project)) > MAXIMUM_PROJECT_BYTES) throw new Error(sentences.projectTooLarge);
  return readProject(project);
}

function isProjectWrapper(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && 'project' in value;
}

function readPlainDesign(design, text) {
  if (byteLength(text) > maximumDesignBytes) throw new Error(sentences.designTooLarge);
  const issues = validateArchitecture(design);
  if (issues.length) throw new ArchitectureModelError(issues);
  return design;
}

function readProject(file) {
  const issue = projectFileIssue(file);
  if (issue) throw new Error(issue);
  return {
    project: 1,
    open: file.open,
    ...(file.assistantEnabled !== undefined && { assistantEnabled: file.assistantEnabled }),
    versions: file.versions.map(({ name, from, note, design }) => withNote({ name, ...(from ? { from } : {}), design }, note)),
  };
}

/** The first problem of a project wrapper, or null; cheap checks of the whole come before each design. */
function projectFileIssue(file) {
  if (file.assistantEnabled !== undefined && typeof file.assistantEnabled !== 'boolean') return 'Assistant must be true or false.';
  if (file.project !== 1) return sentences.format;
  const { versions } = file;
  if (!Array.isArray(versions) || versions.length < 1 || versions.length > MAXIMUM_VERSIONS) return sentences.versionCount;
  if (versions.some(version => version === null || typeof version !== 'object')) return sentences.format;
  const names = versions.map(version => String(version.name ?? ''));
  for (const name of names) {
    const issue = nameFormatIssue(name);
    if (issue) return sentences.inVersion(name, issue);
  }
  const repeated = names.find((name, index) => names.findIndex(other => sameName(other, name)) !== index);
  if (repeated !== undefined) return sentences.repeated(repeated);
  if (!names.includes(file.open)) return sentences.unlistedOpen(String(file.open ?? ''));
  for (const version of versions) {
    if (version.from !== undefined && !names.includes(version.from)) return sentences.unlistedFrom(version.name, String(version.from));
  }
  for (const version of versions) {
    const issue = versionContentIssue(version);
    if (issue) return issue;
  }
  return null;
}

function versionContentIssue({ name, note, design }) {
  if (note !== undefined && (typeof note !== 'string' || noteIssue(note))) return sentences.inVersion(name, sentences.note);
  if (byteLength(JSON.stringify(design) ?? '') > maximumDesignBytes) return sentences.versionTooLarge(name);
  const [first] = validateArchitecture(design);
  return first ? sentences.inVersion(name, `${first.path}: ${first.message}`) : null;
}

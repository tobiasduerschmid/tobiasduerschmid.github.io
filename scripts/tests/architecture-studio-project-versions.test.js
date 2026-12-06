const assert = require('node:assert/strict');
const test = require('node:test');

const versions = import('../../js/architecture-studio/project-versions.mjs')
  .catch(error => ({ loadError: error.message }));
const dsl = import('../../js/architecture-studio/studio-dsl.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const model = import('../../js/architecture-studio/model.mjs');

async function load() {
  const api = await versions;
  assert.equal(api.loadError, undefined, 'Load the project of versions');
  return api;
}

async function design(title) {
  const { blankModel } = await model;
  return { ...blankModel(), title };
}

/** A project of three versions, written by hand in the file form. */
async function threeVersions() {
  return {
    project: 1,
    open: 'replicated',
    versions: [
      { name: 'main', design: await design('Checkout') },
      { name: 'replicated', from: 'main', note: 'three workers behind a balancer', design: await design('Replicated') },
      { name: 'watched', from: 'replicated', design: await design('Watched') },
    ],
  };
}

function names(project) {
  return project.versions.map(version => version.name);
}

function entry(project, name) {
  return project.versions.find(version => version.name === name);
}

/** Build a project of `count` versions through the public operations. */
async function projectWith(count) {
  const { projectOf, branchVersion } = await load();
  let project = projectOf(await design('Checkout'));
  for (let index = 2; index <= count; index += 1) {
    ({ project } = branchVersion(project, { name: `v${index}` }));
  }
  return project;
}

test('a plain design opens as the version main', async () => {
  const { parseProject, openEntry } = await load();
  const plain = await design('Checkout');
  const project = parseProject(JSON.stringify(plain));
  assert.equal(project.project, 1);
  assert.equal(project.open, 'main');
  assert.deepEqual(names(project), ['main']);
  assert.deepEqual(openEntry(project).design, plain);
  assert.equal('from' in project.versions[0], false);
  assert.equal('note' in project.versions[0], false);
});

test('a design without version metadata downloads as a standalone DSL system', async () => {
  const { projectOf, printProjectDsl } = await load();
  const { parseDesignDsl } = await dsl;
  const plain = await design('Checkout');
  const saved = printProjectDsl(projectOf(plain));
  assert.match(saved, /^System "Checkout"/);
  assert.deepEqual(parseDesignDsl(saved), plain);
});

test('version ancestry, notes, open selection and the project assistant setting survive DSL exchange', async () => {
  const { parseProject, printProjectDsl, projectOf, renameVersion, setNote, branchVersion } = await load();
  const file = await threeVersions();
  for (const setting of [true, false, undefined]) {
    const project = { ...file, ...(setting !== undefined && { assistantEnabled: setting }) };
    const text = printProjectDsl(project);
    assert.match(text, /^Project/);
    assert.deepEqual(parseProject(text), project);
    const sole = { ...projectOf(await design('One')), ...(setting !== undefined && { assistantEnabled: setting }) };
    if (setting !== undefined) {
      assert.equal(parseProject(printProjectDsl(sole)).assistantEnabled, setting);
      assert.equal(branchVersion(sole, { name: 'trial' }).project.assistantEnabled, setting);
    }
    const renamed = setNote(renameVersion(sole, 'main', 'first').project, 'first', 'the starting point').project;
    assert.deepEqual(parseProject(printProjectDsl(renamed)), renamed);
  }
});

test('an invalid DSL version identifies the failing version and an invalid project flag is rejected', async () => {
  const { parseProject, printProjectDsl } = await load();
  const source = printProjectDsl({ ...await threeVersions(), assistantEnabled: true });
  assert.throws(() => parseProject(source.replace('Assistant true;', 'Assistant enabled;')), /true or false/);
  assert.throws(() => parseProject(source.replace('System "Watched" {', 'System "Watched" { Unrecognized;')), /Version “watched”.*Line .*Unrecognized/);
  assert.throws(() => parseProject(source.replace('Open "replicated";', 'Open "missing";')), /opens version “missing”/);
  assert.throws(() => parseProject(JSON.stringify({ project: 1, assistantEnabled: 'yes' })), /Assistant must be true or false/);
});

test('every file problem names its version', async t => {
  const { parseProject } = await load();
  const { validateArchitecture } = await analysis;
  const big = 'x'.repeat(512 * 1024);
  const broken = { ...(await design('Broken')), instances: [{ id: 3 }] };
  const firstIssue = validateArchitecture(broken)[0];
  const cases = [
    ['not JSON', async () => '{ "project": 1,', 'This file is not valid JSON.'],
    ['too large', async () => '{' + ' '.repeat(2 * 1024 * 1024), 'Choose a design smaller than 2 MB.'],
    ['another format', async () => ({ ...(await threeVersions()), project: 2 }), 'This project file has a format this Studio cannot open.'],
    ['no versions', async () => ({ ...(await threeVersions()), versions: [] }), 'A project file lists 1 to 12 versions.'],
    ['versions not a list', async () => ({ ...(await threeVersions()), versions: {} }), 'A project file lists 1 to 12 versions.'],
    ['thirteen versions', async () => {
      const file = await threeVersions();
      const versions = Array.from({ length: 13 }, (_, index) => ({ name: `v${index}`, design: file.versions[0].design }));
      return { project: 1, open: 'v0', versions };
    }, 'A project file lists 1 to 12 versions.'],
    ['repeated name', async () => {
      const file = await threeVersions();
      file.versions[2].name = 'Replicated';
      return file;
    }, 'Version names in a project must be unique: “Replicated” appears twice.'],
    ['unlisted open', async () => ({ ...(await threeVersions()), open: 'gone' }), 'The project opens version “gone”, which it does not list.'],
    ['unlisted from', async () => {
      const file = await threeVersions();
      file.versions[2].from = 'gone';
      return file;
    }, 'Version “watched” is made from “gone”, which the project does not list.'],
    ['design over 512 KB', async () => {
      const file = await threeVersions();
      file.versions[1].design = { ...file.versions[1].design, title: big };
      return file;
    }, 'Version “replicated” is larger than 512 KB.'],
    ['invalid name', async () => {
      const file = await threeVersions();
      file.versions[2].name = 'a/b';
      file.versions[2].from = 'main';
      return file;
    }, 'Version “a/b”: Use only letters, digits, spaces, hyphens, underscores and periods in a version name.'],
    ['invalid note', async () => {
      const file = await threeVersions();
      file.versions[2].note = 'two\nlines';
      return file;
    }, 'Version “watched”: Enter a note of one line and at most 200 characters.'],
    ['invalid design', async () => {
      const file = await threeVersions();
      file.versions[2].design = broken;
      return file;
    }, `Version “watched”: ${firstIssue.path}: ${firstIssue.message}`],
  ];
  for (const [label, file, message] of cases) {
    await t.test(label, async () => {
      const value = await file();
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      assert.throws(() => parseProject(text), { message });
    });
  }
});

test('names are checked', async () => {
  const { projectOf, nameIssue } = await load();
  const project = projectOf(await design('Checkout'));
  assert.equal(nameIssue(project, ''), 'Enter a version name of 1 to 40 characters.');
  assert.equal(nameIssue(project, '   '), 'Enter a version name of 1 to 40 characters.');
  assert.equal(nameIssue(project, 'a'.repeat(41)), 'Enter a version name of 1 to 40 characters.');
  assert.equal(nameIssue(project, 'a/b'), 'Use only letters, digits, spaces, hyphens, underscores and periods in a version name.');
  assert.equal(nameIssue(project, 'Main'), 'A version named “Main” already exists.');
  assert.equal(nameIssue(project, 'a'.repeat(40)), null);
  assert.equal(nameIssue(project, 'v1.2 fast_path-b'), null);
  assert.equal(nameIssue(project, 'Ärger'), null);
  assert.equal(nameIssue(project, 'Main', 'main'), null, 'a version may be renamed to another case of its own name');
});

test('notes are one line of at most 200 characters', async () => {
  const { noteIssue } = await load();
  const sentence = 'Enter a note of one line and at most 200 characters.';
  assert.equal(noteIssue(''), null);
  assert.equal(noteIssue('n'.repeat(200)), null);
  assert.equal(noteIssue('n'.repeat(201)), sentence);
  assert.equal(noteIssue('first\nsecond'), sentence);
});

test('branching copies the open design and opens the copy', async () => {
  const { projectOf, branchVersion, withOpenDesign, openEntry, switchVersion } = await load();
  const original = await design('Checkout');
  const before = projectOf(original);
  const { project } = branchVersion(before, { name: ' faster ', note: ' two workers ' });
  assert.deepEqual(names(project), ['main', 'faster']);
  assert.equal(project.open, 'faster');
  assert.deepEqual(entry(project, 'faster'), { name: 'faster', from: 'main', note: 'two workers', design: original });
  assert.notEqual(entry(project, 'faster').design, entry(project, 'main').design);
  assert.deepEqual(names(before), ['main'], 'the original project is unchanged');

  const edited = withOpenDesign(project, { ...original, title: 'Faster checkout' });
  assert.equal(openEntry(edited).design.title, 'Faster checkout');
  assert.equal(entry(edited, 'main').design.title, 'Checkout');
  assert.equal(openEntry(switchVersion(edited, 'main')).design.title, 'Checkout');
  assert.equal(original.title, 'Checkout');
});

test('a refused branch names its reason', async () => {
  const { projectOf, branchVersion } = await load();
  const project = projectOf(await design('Checkout'));
  assert.deepEqual(branchVersion(project, { name: 'MAIN' }), { issue: 'A version named “MAIN” already exists.' });
  assert.deepEqual(branchVersion(project, { name: 'next', note: 'a\nb' }), { issue: 'Enter a note of one line and at most 200 characters.' });
});

test('switching to an unknown version throws', async () => {
  const { projectOf, switchVersion } = await load();
  const project = projectOf(await design('Checkout'));
  assert.throws(() => switchVersion(project, 'gone'));
});

test('the twelfth version is the last one', async () => {
  const { MAXIMUM_VERSIONS, branchVersion, addVersion } = await load();
  assert.equal(MAXIMUM_VERSIONS, 12);
  const eleven = await projectWith(11);
  const { project: twelve } = branchVersion(eleven, { name: 'v12' });
  assert.equal(twelve.versions.length, 12);
  const full = 'A project holds at most 12 versions. Delete one to make another.';
  assert.deepEqual(branchVersion(twelve, { name: 'v13' }), { issue: full });
  assert.deepEqual(addVersion(twelve, { name: 'example', design: await design('Example') }), { issue: full });
});

test('an added version has no origin and is opened', async () => {
  const { projectOf, addVersion, openEntry } = await load();
  const example = await design('Relay');
  const { project } = addVersion(projectOf(await design('Checkout')), { name: 'relay', design: example });
  assert.equal(project.open, 'relay');
  assert.deepEqual(openEntry(project), { name: 'relay', design: example });
  assert.notEqual(openEntry(project).design, example);
});

test('renaming follows every from', async () => {
  const { parseProject, renameVersion } = await load();
  const before = parseProject(JSON.stringify(await threeVersions()));
  const { project } = renameVersion(before, 'replicated', 'balanced');
  assert.deepEqual(names(project), ['main', 'balanced', 'watched']);
  assert.equal(project.open, 'balanced');
  assert.equal(entry(project, 'watched').from, 'balanced');
  assert.equal(entry(project, 'balanced').from, 'main');
  assert.equal(entry(before, 'watched').from, 'replicated', 'the original project is unchanged');
  assert.deepEqual(renameVersion(before, 'replicated', 'Main'), { issue: 'A version named “Main” already exists.' });
});

test('a note is set and removed', async () => {
  const { projectOf, setNote } = await load();
  const { project } = setNote(projectOf(await design('Checkout')), 'main', ' first try ');
  assert.equal(entry(project, 'main').note, 'first try');
  const { project: cleared } = setNote(project, 'main', '  ');
  assert.equal('note' in entry(cleared, 'main'), false);
  assert.deepEqual(setNote(project, 'main', 'n'.repeat(201)), { issue: 'Enter a note of one line and at most 200 characters.' });
});

test('deleting clears from and picks the open version', async () => {
  const { parseProject, deleteVersion, projectOf } = await load();
  const file = await threeVersions();
  const before = parseProject(JSON.stringify(file));

  const { project: withoutOpen } = deleteVersion(before, 'replicated');
  assert.deepEqual(names(withoutOpen), ['main', 'watched']);
  assert.equal(withoutOpen.open, 'main', 'the deleted open version was made from main');
  assert.equal('from' in entry(withoutOpen, 'watched'), false);
  assert.deepEqual(names(before), ['main', 'replicated', 'watched'], 'the original project is unchanged');

  const { project: withoutOrigin } = deleteVersion({ ...before, open: 'main' }, 'main');
  assert.equal(withoutOrigin.open, 'replicated', 'the first remaining version opens');
  assert.equal('from' in entry(withoutOrigin, 'replicated'), false);

  const { project: keptOpen } = deleteVersion(before, 'watched');
  assert.equal(keptOpen.open, 'replicated');

  assert.deepEqual(deleteVersion(projectOf(await design('Checkout')), 'main'), { issue: 'The last version cannot be deleted.' });
});

test('suggestions are free names', async () => {
  const { projectOf, suggestName, branchVersion } = await load();
  const project = projectOf(await design('Checkout'));
  assert.equal(suggestName(project, 'faster'), 'faster');
  assert.equal(suggestName(project, 'main'), 'main 2');
  const { project: two } = branchVersion(project, { name: suggestName(project, 'main') });
  assert.equal(suggestName(two, 'main'), 'main 3');

  const long = 'l'.repeat(40);
  const { project: withLong } = branchVersion(project, { name: long });
  const suggestion = suggestName(withLong, long);
  assert.ok([...suggestion].length <= 40, `“${suggestion}” has at most 40 characters`);
  assert.ok(suggestion.endsWith(' 2'));
  assert.equal(entry(withLong, suggestion), undefined);
});

test('DSL layout formatting overhead does not make an existing design too large to reopen', async () => {
  const { parseProject, printProjectDsl } = await load();
  const large = await design('Large layout');
  large.diagramLayout = { topology: Object.fromEntries(Array.from({ length: 14000 }, (_, i) => [
    `id${i}`, { x: i, y: 2 * i },
  ])) };
  const project = parseProject(JSON.stringify(large));
  const source = printProjectDsl(project);
  assert.ok(Buffer.byteLength(source) > 512 * 1024);
  assert.deepEqual(parseProject(source), project);
  assert.deepEqual((await analysis).parseArchitecture(source), large);
  const oversized = { ...project, versions: Array.from({ length: 6 }, (_, i) => ({ name: `v${i}`, design: large })) };
  assert.throws(() => printProjectDsl(oversized), /exceeds 2 MB/);
});

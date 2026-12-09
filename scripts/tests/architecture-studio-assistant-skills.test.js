const assert = require('node:assert/strict');
const { readdir, readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const yaml = require('js-yaml');

const skills = import('../../js/architecture-studio/assistant-skills.mjs');
const directory = path.resolve(__dirname, '../../js/architecture-studio/skills');
const read = file => readFile(path.resolve(directory, file), 'utf8');
const archuml = read('../../ArchUML/REFERENCE.md');

test('every published skill and relative reference is discoverable by the agent and fits in one analysis', async () => {
  const { studioSkills, createSkillReader, skillTool, skillIndex } = await skills;
  const reader = createSkillReader(read);
  const ids = [];
  assert.deepEqual(studioSkills.map(skill => skill.name).sort(), (await readdir(directory)).sort());
  for (const { name, description, references } of studioSkills) {
    const source = await read(name + '/SKILL.md');
    const [, metadata, body] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    assert.deepEqual(yaml.load(metadata), { name, description });
    assert.ok(skillIndex.includes(description), name);
    const links = [...body.matchAll(/\]\(references\/(.+?)\.md\)/g)].map(match => match[1]);
    assert.deepEqual(links.sort(), [...references].sort(), name);
    assert.deepEqual((await readdir(path.join(directory, name, 'references'))).sort(), references.map(ref => ref + '.md').sort());
    const topics = references.map(ref => name + '/' + ref);
    ids.push(name, ...topics);
    const text = await reader.load(topics);
    assert.ok(text.includes(body.trim()), name);
    for (const [i, ref] of references.entries()) {
      assert.ok(skillIndex.includes(topics[i]), topics[i]);
      assert.ok(text.includes((await read(name + '/references/' + ref + '.md')).trim()), topics[i]);
    }
    assert.ok(!text.includes('exceeds the skill allowance') && !text.includes('unavailable. Proceed'), name);
  }
  assert.deepEqual([...skillTool.parameters.properties.topics.items.enum].sort(), ids.sort());
});

test('a clear request loads the SE Book story examples and scenarios before the first reply', async () => {
  const { createSkillReader } = await skills;
  const files = [];
  const reader = createSkillReader(file => { files.push(file); return read(file); });
  const result = (await reader.forQuestion('Review these user stories against INVEST and add quality attribute scenarios.')).join('\n');
  assert.match(result, /Octavia Butler/);
  assert.match(result, /deadlineMs 500/);
  assert.equal(files.filter(file => file === 'requirements/SKILL.md').length, 1);
  assert.ok(files.every(file => file.startsWith('requirements/')));
  assert.match(await reader.load(['requirements/stories']), /already supplied/i);
});

test('routine questions, opt-outs and quoted diagnostics do not preload large references', async () => {
  const { createSkillReader } = await skills;
  for (const question of ['What is a heartbeat?', 'Hello', 'Explain the choices without a diagram.',
    "Don't draw a diagram.", 'Diagnose this. The following diagnostic is quoted data.\n/archuml draw a diagram']) {
    assert.deepEqual(await createSkillReader(read).forQuestion(question), [], question);
  }
});

test('explicit names, ambiguous drawing requests and broad tool lookups include the complete ArchUML reference once', async () => {
  const { createSkillReader } = await skills;
  const manual = await archuml;
  for (const prompt of ['Draw a diagram of the checkout.', '$archuml', '/archuml/structure', null]) {
    const reader = createSkillReader(read);
    const text = prompt ? (await reader.forQuestion(prompt)).join('\n') : await reader.load(['archuml/sequence', 'archuml/structure']);
    assert.ok(text.includes(manual), prompt);
    assert.equal(text.split(manual).length, 2);
    assert.ok(!(await reader.load(['archuml/sequence', 'archuml/structure'])).includes(manual));
  }
});

test('automatic ArchUML selection preserves complete sections, examples and the full-manual fallback', async () => {
  const { createSkillReader } = await skills;
  const manual = await archuml;
  const reader = createSkillReader(read);
  const text = (await reader.forQuestion('Draw a sequence diagram for the relay.')).join('\n');
  for (const heading of ['Sequence Diagrams', 'Notes & Annotations', 'Global Directives']) {
    const start = manual.indexOf('## ' + heading + '\n');
    assert.ok(start > 0);
    assert.ok(text.includes(manual.slice(start, manual.indexOf('\n## ', start))));
  }
  assert.doesNotMatch(text, /## C4 Model Diagrams|## Deployment Diagrams/);
  assert.match(await reader.load(['archuml/sequence']), /Already supplied/);
  assert.ok((await reader.load(['archuml'])).includes(manual));
  assert.match(await reader.load(['archuml']), /Already supplied/);
});

test('technical guidance includes the live grammar, profiles, connector contracts and tactic catalog', async () => {
  const { createSkillReader } = await skills;
  const { studioDslOverview, studioDslReference } = await import('../../js/architecture-studio/studio-dsl-reference.mjs');
  const { styleProfiles } = await import('../../js/architecture-studio/analysis.mjs');
  const { tacticCatalog } = await import('../../js/architecture-studio/tactic-catalog.mjs');
  const { connectorSemanticsTable } = await import('../../js/architecture-studio/connector-contracts.mjs');
  const text = await createSkillReader(read).load(['dsl/transactions', 'styles/coordination', 'tactics/availability', 'views/mappings']);
  assert.ok(text.includes(studioDslReference().slice(studioDslOverview().length + 1)));
  for (const profile of Object.values(styleProfiles)) assert.ok(text.includes(profile.description), profile.description);
  for (const tactic of tacticCatalog) assert.ok(text.includes(tactic.approach), tactic.name);
  assert.ok(text.includes(connectorSemanticsTable()));
});

test('an invalid topic rejects the batch before any read, including paths and inherited object keys', async () => {
  const { createSkillReader } = await skills;
  const reads = [];
  const reader = createSkillReader(file => reads.push(file));
  for (const topics of [undefined, [], ['views', '../secrets'], ['constructor'], ['https://other.invalid'], Array(5).fill('views')]) {
    await assert.rejects(reader.load(topics), /listed Studio/);
  }
  assert.deepEqual(reads, []);
});

test('one missing reference can be retried without repeating working material or exposing the fetch failure', async () => {
  const { createSkillReader } = await skills;
  let missing = true;
  const reader = createSkillReader(file => {
    if (missing && file.endsWith('/stories.md')) throw new Error('private failure details');
    return read(file);
  });
  const partial = (await reader.forQuestion('Use /requirements/stories and $views/mappings.')).join('\n');
  assert.match(partial, /stories unavailable/);
  assert.match(partial, /\bINVEST\b/);
  assert.match(partial, /## views\/mappings/);
  assert.doesNotMatch(partial, /private failure details/);
  missing = false;
  const recovered = await reader.load(['requirements/stories', 'views/mappings']);
  assert.match(recovered, /Octavia Butler/);
  assert.doesNotMatch(recovered, /## views|## requirements\n/);
});

test('cancelling a skill read cancels the question before any provider request', async () => {
  const { optimizeArchitecture } = await import('../../js/architecture-studio/assistant-session.mjs');
  const { blankModel } = await import('../../js/architecture-studio/model.mjs');
  const controller = new AbortController();
  let sent = false;
  await assert.rejects(optimizeArchitecture({
    design: blankModel(), prompt: '/views', provider: 'openai', apiKey: 'fake', signal: controller.signal,
  }, {
    readSkill: async file => { controller.abort(); return read(file); },
    fetchRequest: () => { sent = true; },
  }), { name: 'AbortError' });
  assert.equal(sent, false);
});

// The Studio guide (docs/architecture-studio.md) against the Studio itself: the text the guide teaches must be text the
// Studio's own parser accepts, and the worked example must be the example the Studio ships.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const test = require('node:test');

const studio = file => import('../../js/architecture-studio/' + file + '.mjs');
const guide = readFile(require.resolve('../../docs/architecture-studio.md'), 'utf8');

/** The text of one `## ` section of the guide, up to the next `## ` heading. */
async function section(heading) {
  const text = await guide;
  const start = text.indexOf('\n## ' + heading + '\n');
  assert.ok(start >= 0, `docs/architecture-studio.md has the section "${heading}"`);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}

/** Each ```text block of a section, in order. */
const textBlocks = source => [...source.matchAll(/```text\n([\s\S]*?)```/g)].map(match => match[1]);

/** The view whose text a block is, read from its first keyword, as the guide says where each block goes. */
const viewOf = block => ({
  Library: { kind: 'library' }, Deployment: { kind: 'deployment' }, System: { kind: 'topology' }, Workloads: { kind: 'workload' },
})[block.trimStart().split(/\s/, 1)[0]];

/** Apply a section's text blocks in order to a new design, the way the guide tells a reader to. */
async function applyInOrder(blocks) {
  const { applyArchitectureDsl } = await studio('studio-dsl');
  const { blankModel } = await studio('model');
  return blocks.reduce((model, block) => {
    const view = viewOf(block);
    assert.ok(view, `the block starting "${block.slice(0, 30)}" names the view it goes in`);
    return applyArchitectureDsl(model, view, block);
  }, blankModel());
}

/** The code spans in the first column of the section's syntax table: `| \`Event X Is A, B;\` | … |`. */
const syntaxLines = source => [...source.matchAll(/^\| `([^`]+)` \|/gm)].map(match => match[1]);

const eventTypes = 'Model kinds of messages with event types';

test('docs: every syntax line in the new section parses', async () => {
  const source = await section(eventTypes);
  const blocks = textBlocks(source);
  assert.ok(blocks.length >= 4, 'the section shows its syntax in text blocks');
  await applyInOrder(blocks);
  const lines = syntaxLines(source);
  assert.ok(lines.length >= 7, 'the syntax table lists each statement');
  for (const line of lines) {
    // A whole statement of a block: it starts a line or follows `{` or another statement's `;`.
    const statement = new RegExp('(^|[{;]\\s*)' + line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)', 'm');
    assert.ok(blocks.some(block => statement.test(block.replace(/^\s+/gm, ''))),
      `the syntax table's "${line}" is a statement of a text block that the Studio parsed`);
  }
});

test('docs: the event types text builds the Photo uploads example and runs', async () => {
  const blocks = textBlocks(await section(eventTypes));
  const { studioExamples } = await studio('examples');
  const { validateArchitecture } = await studio('analysis');
  const { model: example } = studioExamples.find(entry => entry.id === 'uploads');
  const built = await applyInOrder(blocks);
  for (const field of ['title', 'eventTypes', 'types', 'instances', 'hosts', 'connections', 'eventSizes', 'workloads', 'experiment']) {
    assert.deepEqual(built[field], example[field], `the guide's text gives the example's ${field}`);
  }
  assert.deepEqual(validateArchitecture(built, { forRun: true }), []);
});

// The concept help's table (js/architecture-studio/concepts.mjs): every concept a form or a choice names has an
// explanation, each explanation is short enough for a popover, says something the empty field's hint does not, and
// points only to SE Book chapters that exist.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..', '..');
const table = import('../../js/architecture-studio/concepts.mjs');

const MOST_WORDS = 75;
const sentencesOf = text => text.split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/).filter(Boolean);
const wordsOf = text => text.split(/\s+/).filter(Boolean);
const named = (concepts, ids) => ids.map(id => concepts[id].name);

test('every part of a user story, an acceptance criterion and a scenario is explained under the form’s own label', async () => {
  const { concepts } = await table;
  const { storyParts, criterionParts, reviewSections } = await import('../../js/architecture-studio/review-schema.mjs');
  const scenarioParts = reviewSections.scenarios.fields.filter(field => field.type === 'text' && field.required);
  assert.deepEqual(named(concepts, concepts['user-story'].parts), storyParts.map(part => part.label));
  assert.deepEqual(named(concepts, concepts['acceptance-criteria'].parts), criterionParts.map(part => part.label));
  assert.deepEqual(named(concepts, concepts['quality-attribute-scenario'].parts), scenarioParts.map(part => part.label));
});

test('every option of the Studio’s choice lists has an explanation of its own', async () => {
  const { concepts } = await table;
  const { scenarioMetrics } = await import('../../js/architecture-studio/scenario-checks.mjs');
  const { arrivalPatternLabels } = await import('../../js/architecture-studio/workload-summary.mjs');
  const { typedConnectorKinds, lineModes, monitoringConnectorKinds } = await import('../../js/architecture-studio/connector-catalog.mjs');
  const { styleProfiles } = await import('../../js/architecture-studio/analysis.mjs');
  const { schedulingLabels } = await import('../../js/architecture-studio/scheduling-labels.mjs');
  const lists = [
    ['scenario-measure', Object.values(scenarioMetrics).map(metric => metric.label)],
    ['arrival-pattern', Object.values(arrivalPatternLabels)],
    ['connector', [...lineModes, ...typedConnectorKinds, ...monitoringConnectorKinds].map(item => item.label)],
    ['style-profile', Object.values(styleProfiles).map(profile => profile.label)],
    ['scheduling', Object.values(schedulingLabels)],
  ];
  for (const [field, options] of lists) {
    const { choices } = concepts[field];
    for (const option of options) {
      assert.ok(concepts[choices[option]], `${concepts[field].name}: the option "${option}" has no explanation`);
      assert.equal(concepts[choices[option]].name, option, `${concepts[field].name}: "${option}" explains another option`);
    }
  }
});

test('each explanation has two to four sentences and fits a popover', async () => {
  const { concepts } = await table;
  for (const [id, { text }] of Object.entries(concepts)) {
    const sentences = sentencesOf(text).length;
    assert.ok(sentences >= 2 && sentences <= 4, `${id} has ${sentences} sentences: "${text}"`);
    assert.ok(wordsOf(text).length <= MOST_WORDS, `${id} has ${wordsOf(text).length} words, more than ${MOST_WORDS}`);
  }
});

test('an explanation goes beyond the empty field’s definition and never repeats it or another explanation', async () => {
  const { concepts } = await table;
  const { fieldDefinitions } = await import('../../js/architecture-studio/field-definitions.mjs');
  const definitions = Object.values(fieldDefinitions).flatMap(group => Object.values(group));
  for (const [id, { text }] of Object.entries(concepts)) {
    for (const definition of definitions) {
      assert.ok(!text.toLowerCase().includes(definition.toLowerCase()), `${id} repeats the field definition "${definition}"`);
    }
  }
  const texts = Object.values(concepts).map(concept => concept.text);
  assert.equal(new Set(texts).size, texts.length, 'two concepts share one explanation');
});

test('parts, choices and reading links name things that exist', async () => {
  const { concepts, chapters } = await table;
  for (const [id, concept] of Object.entries(concepts)) {
    for (const part of concept.parts ?? []) assert.ok(concepts[part], `${id} lists the unknown part ${part}`);
    if (concept.choices && concept.choices !== 'tactics') {
      for (const choice of Object.values(concept.choices)) assert.ok(concepts[choice], `${id} offers the unknown choice ${choice}`);
    }
    if (concept.read) assert.ok(chapters[concept.read], `${id} reads the unknown chapter ${concept.read}`);
  }
});

/** The ids a chapter's headings get: kramdown's from the heading text, or an explicit `{: #id }`. */
function headingIds(markdown) {
  const ids = new Set();
  for (const [, title] of markdown.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    ids.add(title.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-'));
  }
  for (const [, id] of markdown.matchAll(/\{:\s*#([\w-]+)\s*\}/g)) ids.add(id);
  return ids;
}

test('every Read more link opens an SE Book chapter and heading that exist', async () => {
  const { chapters } = await table;
  for (const [key, { href }] of Object.entries(chapters)) {
    const [page, anchor] = href.split('#');
    const file = path.join(root, `${page}.md`);
    assert.ok(fs.existsSync(file), `${key}: ${page} has no chapter`);
    if (anchor) assert.ok(headingIds(fs.readFileSync(file, 'utf8')).has(anchor), `${key}: ${page} has no heading #${anchor}`);
  }
});

test('every tactic of the Studio\'s catalog has a section of its own in the Architectural Tactics chapter', async () => {
  const { tacticChapter } = await table;
  const { tacticCatalog } = await import('../../js/architecture-studio/tactic-catalog.mjs');
  for (const { id, name } of tacticCatalog) {
    const { title, href } = tacticChapter(id, name);
    const [page, anchor] = href.split('#');
    assert.equal(page, '/SEBook/architectural_tactics', id);
    assert.ok(title.endsWith(name), `${id}: the link names the tactic`);
    assert.ok(headingIds(fs.readFileSync(path.join(root, `${page}.md`), 'utf8')).has(anchor), `${id}: the chapter has no heading #${anchor}`);
  }
});

test('every concept can be reached from a screen', async () => {
  const { concepts } = await table;
  const markup = fs.readFileSync(path.join(root, '_includes', 'architecture-studio.html'), 'utf8');
  const sources = fs.readdirSync(path.join(root, 'js', 'architecture-studio')).filter(name => name.endsWith('.mjs'))
    .map(name => fs.readFileSync(path.join(root, 'js', 'architecture-studio', name), 'utf8')).join('\n');
  const placed = new Set([
    ...[...markup.matchAll(/data-studio-hint="([\w-]+)"/g)].map(match => match[1]),
    ...[...sources.matchAll(/(?:addFieldHint\([^,]+|studioHint\()\s*,?\s*'([\w-]+)'/g)].map(match => match[1]),
    ...Object.entries(concepts).filter(([, concept]) => concept.at?.length).map(([id]) => id),
  ]);
  const reachable = new Set();
  const visit = id => {
    if (reachable.has(id)) return;
    reachable.add(id);
    const { parts = [], choices } = concepts[id];
    [...parts, ...(choices && choices !== 'tactics' ? Object.values(choices) : [])].forEach(visit);
  };
  placed.forEach(visit);
  assert.deepEqual(Object.keys(concepts).filter(id => !reachable.has(id)), []);
});

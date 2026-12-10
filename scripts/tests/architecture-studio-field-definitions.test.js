// The hints of the Studio's free-text fields (js/architecture-studio/field-definitions.mjs): every part a form asks
// for has a definition, and a definition is not an example of a value.
const assert = require('node:assert/strict');
const test = require('node:test');

const definitions = import('../../js/architecture-studio/field-definitions.mjs');
const schema = import('../../js/architecture-studio/review-schema.mjs');

test('every part of a user story, an acceptance criterion and a scenario has a definition', async () => {
  const { fieldDefinitions } = await definitions;
  const { storyParts, criterionParts, reviewSections } = await schema;
  // The six parts of a scenario are its required text fields; the form asks for each in a field of its own.
  const scenarioText = reviewSections.scenarios.fields.filter(field => field.type === 'text' && field.required).map(field => field.key);
  for (const [group, keys] of [
    ['story', storyParts.map(part => part.key)],
    ['criterion', criterionParts.map(part => part.key)],
    ['scenario', scenarioText],
  ]) {
    for (const key of keys) {
      assert.equal(typeof fieldDefinitions[group][key], 'string', `${group}.${key} has no definition`);
      assert.ok(fieldDefinitions[group][key].trim().length > 0, `${group}.${key} is empty`);
    }
  }
});

test('a definition says what belongs in the field, in the form\'s own terms, not a sample value', async () => {
  const { fieldDefinitions } = await definitions;
  const all = Object.entries(fieldDefinitions).flatMap(([group, fields]) =>
    Object.entries(fields).map(([key, text]) => [`${group}.${key}`, text]));
  for (const [name, text] of all) {
    assert.doesNotMatch(text, /\b(e\.g\.|for example|such as|for instance)\b/i, `${name} gives an example: "${text}"`);
    // A sample value of a story or criterion is a clause in the first person ("I search for its identifier") or
    // starts with an indefinite article ("a frame has been archived"); a definition names the part.
    assert.doesNotMatch(text, /^(I |a |an |to )/, `${name} reads as a sample value: "${text}"`);
  }
  assert.equal(new Set(all.map(([, text]) => text)).size, all.length, 'two fields share one definition');
});

import { criterionParts, reviewSections, storyParts } from './review-schema.mjs';
import { id, listOf, number, property, record, reference, slot, text } from './studio-dsl-schema.mjs';

const codecs = { integer: number, number, list: listOf(reference), text, markdown: text };
const capitalized = key => key[0].toUpperCase() + key.slice(1);

function reviewField({ key, type, required }) {
  if (type === 'story') return slot('Story', key, record([], storyParts.map(reviewField)));
  if (type === 'criteria') {
    const fields = [...criterionParts.map(reviewField), property('Markdown', 'markdown', text)];
    return slot('Criterion', key, record([id()], fields), { repeat: true, empty: 'Criteria' });
  }
  return property(capitalized(key), key, codecs[type] ?? reference, { required });
}

export const reviewGrammar = record([], Object.entries(reviewSections).map(([key, { noun, fields, extensions = [] }]) =>
  slot(noun, key, record([id()], [...fields, ...extensions].map(reviewField)), { repeat: true, empty: capitalized(key) })));

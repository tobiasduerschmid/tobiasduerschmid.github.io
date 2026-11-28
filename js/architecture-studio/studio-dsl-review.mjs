import { reviewSections } from './review-schema.mjs';
import { id, listOf, number, property, record, reference, slot, text } from './studio-dsl-schema.mjs';

const codecs = { integer: number, list: listOf(reference), text };
const capitalized = key => key[0].toUpperCase() + key.slice(1);
export const reviewGrammar = record([], Object.entries(reviewSections).map(([key, { noun, fields }]) =>
  slot(noun, key, record([id()], fields.map(field =>
    property(capitalized(field.key), field.key, codecs[field.type] ?? reference, { required: field.required }))),
  { repeat: true, empty: capitalized(key) })));

// Editing what a component type says about itself in the sense of Responsibility-Driven Design: its purpose and its
// responsibilities, each an obligation to know, do or decide. Each function is one action of the student: it takes the
// design, returns a new valid design, and never changes its argument. A refused edit throws an Error whose message the
// Studio shows. Text is kept as the student wrote it, without the spaces around it; an empty purpose, or the last
// responsibility removed, leaves the member out, so the type saves as it did before it had one.
import { validateArchitecture } from './analysis.mjs';
import { responsibilityLimits } from './responsibility-limits.mjs';

/** The design, when it is valid; otherwise the first issue, as the Studio states it. */
function checked(model) {
  const [issue] = validateArchitecture(model);
  if (issue) throw new Error(issue.message);
  return model;
}

/** A copy of the design and its type `typeId` in it, to change. */
function editable(model, typeId) {
  const next = structuredClone(model);
  const type = next.types.find(item => item.id === typeId);
  if (!type) throw new Error('Choose a component type.');
  return { next, type };
}

/** The type's responsibilities, refusing an index it does not have. */
function responsibilitiesOf(type, index) {
  const list = type.responsibilities ?? [];
  if (!list[index]) throw new Error(`Choose a responsibility of ${type.id}.`);
  return list;
}

const trimmed = text => (typeof text === 'string' ? text.trim() : text);

/** The type's purpose: one sentence. Empty text removes it. */
export function setTypePurpose(model, typeId, purpose) {
  const { next, type } = editable(model, typeId);
  const written = trimmed(purpose);
  if (written) type.purpose = written;
  else delete type.purpose;
  return checked(next);
}

/** One more responsibility `{ kind, text }`, after the others. */
export function addTypeResponsibility(model, typeId, { kind, text }) {
  const { next, type } = editable(model, typeId);
  const list = type.responsibilities ?? [];
  if (list.length >= responsibilityLimits.count) throw new Error(`List at most ${responsibilityLimits.count} responsibilities.`);
  type.responsibilities = [...list, { kind, text: trimmed(text) }];
  return checked(next);
}

/** The kind, the text or both of the responsibility at `index`: `{ kind?, text? }`. */
export function setTypeResponsibility(model, typeId, index, { kind, text }) {
  const { next, type } = editable(model, typeId);
  const item = responsibilitiesOf(type, index)[index];
  if (kind !== undefined) item.kind = kind;
  if (text !== undefined) item.text = trimmed(text);
  return checked(next);
}

/** Remove the responsibility at `index`; with the last one, the type has none again. */
export function removeTypeResponsibility(model, typeId, index) {
  const { next, type } = editable(model, typeId);
  const rest = responsibilitiesOf(type, index).filter((_, position) => position !== index);
  if (rest.length) type.responsibilities = rest;
  else delete type.responsibilities;
  return checked(next);
}

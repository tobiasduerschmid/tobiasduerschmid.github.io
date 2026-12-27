/**
 * Decisions called in (design section 11): at the start of a later exercise, an earlier design meets a stimulus its
 * tests never ran. Each finished exercise declares what it calls in, as `content.calledIn`:
 *
 *   [{ at, stimulusId, label, measure?(products, entry) → { measurement, design },
 *      sentence(measurement, design, products) → text, entry(measurement, design, products) → sheet entry }]
 *
 * `at` is the number of the exercise where it is called in. Without `measure`, the student's saved design (or a
 * labelled reference option) is measured against `stimulusId` by the exercise's own measuring. A called-in item never changes
 * products, step states or which designs pass: marking it seen records it at the exercise that called it in and
 * appends its "comes due" entry to the quality sheet once. Pure: voyages in, copies out.
 */
import { appendEntries } from './quality-sheet.mjs';

const itemId = (exerciseId, index) => exerciseId + ':' + index;

// A board saves the finished wiring in its own history. Earlier voyages instead saved a Studio model.
// With neither, run a named working example and keep the distinction on the quality sheet, too.
function consequence(item, products, entry) {
  const board = entry.board?.consequence?.(products);
  if (board) return board;
  const saved = products.design?.model;
  const reference = !saved && !item.measure;
  const optionId = reference ? item.referenceOptionId : products.design?.optionId ?? entry.design.recognise(saved).optionId;
  const option = entry.content.options.find(candidate => candidate.id === optionId);
  const design = reference ? entry.design.options.find(candidate => candidate.id === optionId).build(entry.design.startingDesign()) : saved;
  const result = item.measure ? item.measure(products, entry)
    : { design, measurement: entry.measuring.measure(design, { stimulusId: item.stimulusId }) };
  const description = entry.describeOption?.(option, result.design) ?? option;
  const source = reference ? { design: { optionId, model: design } } : products;
  const args = [result.measurement, result.design, source];
  const sentence = reference && item.referenceSentence ? item.referenceSentence : item.sentence(...args);
  return {
    ...result,
    sentence: reference ? 'Reference design. This save lacks the original wiring. ' + sentence : sentence,
    entry: {
      exercise: entry.content.title, optionId, ...item.entry(...args),
      decision: (reference ? 'Reference design · ' : '') + description.label,
    },
    readout: entry.instrument.readout(result.measurement, result.design),
    instrument: entry.instrument,
  };
}

/**
 * What the finished exercises among the loaded `entries` call in at the exercise numbered `number`:
 * `[{ id, from, title, label, sentence, entry, readout, instrument, measurement, design }]`, where `readout` is the
 * earlier exercise's own instrument reading and `instrument` that instrument, for the replay.
 */
export function calledInAt(voyage, number, entries) {
  return entries.flatMap(exerciseEntry => {
    const { content } = exerciseEntry;
    if (!voyage.finished.includes(content.id)) return [];
    const products = voyage.products[content.id] ?? {};
    return (content.calledIn ?? []).flatMap((item, index) => {
      if (item.at !== number) return [];
      return [{
        id: itemId(content.id, index), from: content.id, title: content.title, label: item.label,
        ...consequence(item, products, exerciseEntry),
      }];
    });
  });
}

/**
 * A pre-board sheet may attribute a replay to the starting design. On restore, refresh only generated rows
 * the student has already seen. Preserve the order of the sheet, their answers and all unseen predictions.
 */
export function refreshedSheet(voyage, entry) {
  const { content } = entry;
  let sheet = voyage.sheet;
  const model = voyage.products[content.id]?.design?.model;
  if (model && entry.describeOption) {
    const { optionId } = entry.design.recognise(model);
    const option = content.options.find(item => item.id === optionId);
    const description = option && entry.describeOption(option, model);
    if (description?.legacyLabel) {
      sheet = sheet.map(row => row.exercise === content.title && row.optionId === optionId
        && row.decision === description.legacyLabel && row.evidence !== 'comes due'
        ? { ...row, decision: description.label } : row);
    }
  }
  const seen = Object.values(voyage.calledIn).flatMap(place => place.seen);
  for (const [index, item] of (content.calledIn ?? []).entries()) {
    if (!seen.includes(itemId(content.id, index))) continue;
    const current = consequence(item, voyage.products[content.id] ?? {}, entry).entry;
    sheet = sheet.map(row =>
      row.evidence === 'comes due' && row.exercise === current.exercise && row.scenario === current.scenario ? current : row);
  }
  return sheet;
}

/** A copy of `voyage` with `item` seen at the exercise `place`, and its sheet entry written once. */
export function markSeen(voyage, place, item) {
  const seen = voyage.calledIn[place]?.seen ?? [];
  return {
    ...voyage,
    calledIn: { ...voyage.calledIn, [place]: { seen: seen.includes(item.id) ? seen : [...seen, item.id] } },
    sheet: appendEntries(voyage.sheet, [item.entry]),
  };
}

/**
 * What decisions called in add to Listen's preface at the exercise `place`, numbered `number`: one item per earlier
 * finished exercise with something not yet seen. Reads only the content, so the bridge needs no measuring.
 */
export function pendingCalledIn(voyage, place, number, contents) {
  const seen = voyage.calledIn[place]?.seen ?? [];
  return contents.flatMap(content => {
    if (!voyage.finished.includes(content.id)) return [];
    const unseen = (content.calledIn ?? []).some((item, index) => item.at === number && !seen.includes(itemId(content.id, index)));
    return unseen ? [{ kind: 'called-in', text: 'read what came due from ' + content.title, where: 'Listen' }] : [];
  });
}

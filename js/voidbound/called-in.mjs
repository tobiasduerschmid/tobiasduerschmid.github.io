/**
 * Decisions called in (design section 11): at the start of a later exercise, an earlier design meets a stimulus its
 * tests never ran. Each finished exercise declares what it calls in, as `content.calledIn`:
 *
 *   [{ at, stimulusId, label, measure?(products, entry) → { measurement, design },
 *      sentence(measurement, design, products) → text, entry(measurement, design, products) → sheet entry }]
 *
 * `at` is the number of the exercise where it is called in. Without `measure`, the student's saved design (or the
 * starting design) is measured against `stimulusId` by the exercise's own measuring. A called-in item never changes
 * products, step states or which designs pass: marking it seen records it at the exercise that called it in and
 * appends its "comes due" entry to the quality sheet once. Pure: voyages in, copies out.
 */
import { appendEntries } from './quality-sheet.mjs';

const itemId = (exerciseId, index) => exerciseId + ':' + index;

function measured(item, products, entry) {
  if (item.measure) return item.measure(products, entry);
  const design = products.design.model ?? entry.design.startingDesign();
  return { design, measurement: entry.measuring.measure(design, { stimulusId: item.stimulusId }) };
}

/**
 * What the finished exercises among the loaded `entries` call in at the exercise numbered `number`:
 * `[{ id, from, title, label, sentence, entry, readout, instrument, measurement, design }]`, where `readout` is the
 * earlier exercise's own instrument reading and `instrument` that instrument, for the replay.
 */
export function calledInAt(voyage, number, entries) {
  return entries.flatMap(exerciseEntry => {
    const { content } = exerciseEntry;
    const products = voyage.products[content.id];
    if (!voyage.finished.includes(content.id) || !products) return [];
    return (content.calledIn ?? []).flatMap((item, index) => {
      if (item.at !== number) return [];
      const { measurement, design } = measured(item, products, exerciseEntry);
      return [{
        id: itemId(content.id, index), from: content.id, title: content.title, label: item.label,
        sentence: item.sentence(measurement, design, products),
        // The sheet names the exercise and the decision it came from, unless the exercise words them itself.
        entry: {
          exercise: content.title, optionId: products.design.optionId,
          decision: content.options.find(option => option.id === products.design.optionId)?.label ?? '',
          ...item.entry(measurement, design, products),
        },
        readout: exerciseEntry.instrument.readout(measurement, design),
        instrument: exerciseEntry.instrument, measurement, design,
      }];
    });
  });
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

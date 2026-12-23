/**
 * The student's notebook (design section 24, rule 9): a projection of what the student has heard, run, set and
 * decided, which writes itself as they play. Pure: it reads the products, the view, the voyage and the exercise, and
 * keeps nothing of its own. Its pages, in order:
 * - clues: every reply with evidence the student heard, in the order heard, then the sentence of each run, in the
 *   order run (Diagnose's run of the design as found first, then Design's);
 * - alarm: the scenario card with the student's own choices, a part not yet chosen left out;
 * - designs: the quality impact table of the student's design and the quality sheet, once a design is chosen;
 * - record: the decision record's lines, once saved;
 * - concepts: each background the student opened with Kite, in the order opened, with its picture's id.
 * The dialog is notebook-view.mjs.
 *
 * notebookPages(content, entry, products, view, voyage) → [{ id, title, items }]
 */
import { crewScenario } from './crew-dialogue.mjs';
import { recordLines } from './decision-record.mjs';
import { qualityTable } from './quality-table.mjs';
import { sheetRows } from './quality-sheet.mjs';

function clues(content, entry, products, view) {
  const scenario = entry.scenario(crewScenario(content.missionIndex));
  const said = new Map(scenario.stakeholders.flatMap(person => person.turns.filter(turn => turn.evidence)
    .map(turn => [turn.id, { from: turn.id, speaker: person.name, text: turn.evidence }])));
  const heard = [...(view.heard ?? [])].filter(id => said.has(id)).map(id => said.get(id));

  const { run } = content.diagnose;
  const ran = [...(products.diagnose.ranBroken ? [{ optionId: run.optionId, stimulusId: run.stimulusId }] : []), ...(products.design.runs ?? [])];
  const seen = new Set();
  const runs = ran.flatMap(({ optionId, stimulusId }) => {
    const from = 'run:' + optionId + ':' + stimulusId;
    const builder = entry.design.options.find(option => option.id === optionId);
    if (seen.has(from) || !builder) return [];
    seen.add(from);
    const design = builder.build(entry.design.startingDesign());
    const { sentence } = entry.instrument.readout(entry.measuring.measure(design, { stimulusId }), design);
    return [{ from, speaker: entry.instrument.label, text: sentence }];
  });
  return [...heard, ...runs];
}

const chosenLabel = (question, answer) => question?.choices.find(choice => choice.id === answer?.choice)?.label ?? null;

function alarm(content, products) {
  const { card } = content;
  const parts = [...card.given, ...(card.parts ?? [])];
  const part = id => parts.find(item => item.id === id);
  const written = id => part(id)?.text ?? part(id)?.model ?? null;
  const rows = [
    ['source', part('source')?.label ?? 'Source', written('source')],
    ['stimulus', part('stimulus')?.label ?? 'Stimulus', chosenLabel(card.stimulus, products.card.stimulus) ?? (part('stimulus')?.chosenBy ? null : written('stimulus'))],
    ['environment', part('environment')?.label ?? 'Environment', written('environment')],
    ['artifact', part('artifact')?.label ?? 'Artifact', written('artifact')],
    ['response', part('response')?.label ?? 'Response', written('response')],
    ['measure', part('measure')?.label ?? 'Response measure', chosenLabel(card.measure, products.card.measure) ?? (part('measure')?.chosenBy ? null : written('measure'))],
    ['quality', 'Quality', chosenLabel(card.quality, products.card.quality)],
  ];
  return rows.filter(([, , text]) => text).map(([id, label, text]) => ({ id, label, text }));
}

function designs(entry, products, voyage) {
  const { optionId } = products.design;
  if (!optionId) return [];
  return [{ kind: 'table', table: qualityTable(entry, optionId, products) }, { kind: 'sheet', rows: sheetRows(voyage.sheet) }];
}

function concepts(content, voyage) {
  const known = content.guide?.concepts ?? {};
  return (voyage.guide?.opened ?? []).filter(id => known[id]).map(id => ({
    id, name: known[id].name, text: known[id].text,
    picture: known[id].picture ? { id: known[id].picture.id, description: known[id].picture.description } : null,
  }));
}

export function notebookPages(content, entry, products, view, voyage) {
  return [
    { id: 'clues', title: 'Clues', items: clues(content, entry, products, view) },
    { id: 'alarm', title: 'Alarm', items: alarm(content, products) },
    { id: 'designs', title: 'Designs', items: designs(entry, products, voyage) },
    { id: 'record', title: 'Decision record', items: products.decide.record ? recordLines(products.decide.record, content) : [] },
    { id: 'concepts', title: 'Concepts', items: concepts(content, voyage) },
  ];
}

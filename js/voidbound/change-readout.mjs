// The change count's readout: what one change request touches in a design, as one sentence, the module list in its
// three layers with a mark and a word for every module, and the module rules the design breaks. Pure; the change
// instrument (change-instrument.mjs) draws it. A measurement comes from measure-change.mjs.

/** Each change request: what the sentence calls it, and how an edited module's row changed. */
const REQUESTS = {
  'add-heat': { what: 'Adding the heat stream', whatAsFound: 'Adding the heat stream to today’s pipeline' },
  'widen-window': { what: 'Widening the match window from 100 to 200 ms' },
  'replace-optical': { what: 'Replacing the optical camera' },
};

/** What each layer of the crew's module list holds. */
export const LAYERS = Object.freeze([
  { layer: 1, label: 'Layer 1: the cameras’ drivers' },
  { layer: 2, label: 'Layer 2: what the analysis takes its data from' },
  { layer: 3, label: 'Layer 3: the analysis' },
]);

/** The word beside each mark, so that no mark depends on colour. */
export const MARK_WORDS = Object.freeze({
  added: 'added', edited: 'edited', contract: 'public contract changed', reader: 'reads a changed format', same: 'unchanged',
});

const plural = (count, one, many = one + 's') => `${count} ${count === 1 ? one : many}`;
const listed = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1));

/** Why an existing module counts, in words: what changed in its row. */
function why(before, after, id, readsChanged) {
  const old = before.modules.find(row => row.id === id);
  const now = after.modules.find(row => row.id === id);
  if (old.contract !== now.contract) return 'its public contract changed';
  if (JSON.stringify(old.uses) !== JSON.stringify(now.uses)) {
    const gained = now.uses.filter(use => !old.uses.includes(use));
    return gained.length ? 'its input now comes from ' + listed(gained) : 'it no longer uses ' + listed(old.uses.filter(use => !now.uses.includes(use)));
  }
  const changed = Object.keys(now.params).find(key => now.params[key] !== old.params[key]);
  if (changed === 'windowMs') return `its window changed from ${old.params.windowMs} to ${now.params.windowMs} ms`;
  if (changed) return 'its setting ' + changed + ' changed';
  if (readsChanged) return 'it reads the optical camera’s raw format, which changed';
  return 'its row changed';
}

/** The mark of every module after the change, layer by layer, in the module list's order. */
function rowsOf(measurement) {
  const { after, before, added, edited, contracts, schemaReaders } = measurement;
  const mark = id => {
    if (added.includes(id)) return 'added';
    if (contracts.includes(id)) return 'contract';
    if (edited.includes(id)) return 'edited';
    return schemaReaders.includes(id) ? 'reader' : 'same';
  };
  return LAYERS.flatMap(({ layer }) => after.modules.filter(row => row.layer === layer).map(row => {
    const marked = mark(row.id);
    const counted = !['added', 'same'].includes(marked);
    return { module: row.id, layer, mark: marked, word: MARK_WORDS[marked], why: counted ? why(before, after, row.id, marked === 'reader') : '' };
  }));
}

// What the heat camera saw once a passing design ran live tonight: the story's data, not a count or a Studio run.
export const LIVE_MATCHES = 'Running live tonight, the match log pairs each dim of the star with the heat camera’s readings: no plate warms as it closes.';

const passes = ({ heatJoined, contracts, rulesBroken, replayLines, replayFrames }) =>
  heatJoined && !contracts.length && !rulesBroken && replayLines === replayFrames;

/** What the instrument shows for one measurement: `{ title, sentence, counted, rows, rules, replay, live }`. */
export function changeReadout(measurement) {
  const request = REQUESTS[measurement.stimulusId];
  const rows = rowsOf(measurement);
  const counted = rows.filter(row => row.why);
  const parts = [];
  if (measurement.added.length) parts.push(plural(measurement.added.length, 'module') + ' added');
  parts.push(counted.length
    ? plural(counted.length, 'existing module') + ' edited (' + counted.map(row => row.module + ': ' + row.why).join('; ') + ')'
    : 'no existing module edited');
  parts.push(measurement.contracts.length ? plural(measurement.contracts.length, 'public contract') + ' changed' : 'no public contract changed');
  // The Studio's message names the use that skips a layer; its second sentence states the rule, which the list says.
  const uses = measurement.rules.map(message => message.split('. ')[0].replace(/\.$/, ''));
  parts.push(measurement.rulesBroken ? plural(measurement.rulesBroken, 'module rule') + ' broken (' + uses.join('; ') + ')' : 'module rules hold');
  const what = !measurement.heatJoined && request.whatAsFound ? request.whatAsFound : request.what;
  const replay = `The replay gives ${measurement.replayLines} report lines of ${measurement.replayFrames}.`;
  return {
    title: what,
    sentence: `${what}: ${listed(parts)}. ${replay}`,
    counted: measurement.counted,
    rows,
    rules: uses,
    replay,
    live: measurement.stimulusId === 'add-heat' && passes(measurement) ? LIVE_MATCHES : '',
  };
}

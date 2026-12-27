// Optional, ungraded trials before Kite builds heat. Each changes one variable on a named example.
// They use the same recordings, processor model and clock as the student's free replays.
import { boardDesign } from './new-instrument-board-design.mjs';
import { clockFor, judge } from './new-instrument-board-judge.mjs';
import { fixedChain } from './new-instrument-board-understand.mjs';

const fullBranch = (window, general = false) => boardDesign({
  heat: general ? 'general' : 'copy', optical: general ? 'general' : 'legacy', window,
});
const late = n => `${n} late ${n === 1 ? 'line' : 'lines'}`;
const reading = ({ share, onTime }) => `${share.measured} of ${share.of} dims with heat on the probe’s recording, ${late(onTime.lateLines)} on the whole count`;

/** Only a usable replay can be compared. No trials in goal three, where the student works independently. */
export function comparisonsFor(state) {
  if (![1, 2].includes(state.goal) || state.changedSince || !state.last?.deck.table) return [];
  const options = [];
  if (state.design.nodes.some(node => node.filter === 'match' && node.params?.name === 'heat')) {
    options.push({ label: 'Compare waits', current: `Your replay had ${reading(state.last.deck.table)}.`, open: waitComparison });
  }
  const { designMinutes, nextEstimate } = state.clock;
  if (state.goal === 2 && state.buildOffered && nextEstimate !== undefined) {
    options.unshift({ label: 'Compare forecasts', current: `Your design costs ${designMinutes} minutes now and about ${nextEstimate} more for one more instrument.`, open: costComparison });
  }
  return options;
}

function waitTrial(window) {
  const { share, onTime } = judge(fullBranch(window)).deck.table;
  return { window, share, onTime, correct: share.holds && onTime.holds };
}

/** Keep the trials out of the prediction until the student commits to an outcome. */
export function waitComparison() {
  const trials = [400, 600, 2000].map(waitTrial);
  const { share, window: best } = trials.find(trial => trial.correct);
  const required = Math.ceil(share.of * share.limit);
  const choices = trials.map(trial => {
    const { window, correct, onTime, share: seen } = trial;
    const label = `${window} ms · ${seen.measured} with heat · ${late(onTime.lateLines)}`;
    const feedback = correct
      ? `Yes. ${seen.measured} reaches ${required}, and every line is on time. Other waits may work too. Try another in your design and replay both recordings.`
      : !seen.holds
        ? `Every line arrived on time. Sophia still needs ${required - seen.measured} more dims with heat. Try another wait.`
        : `What did Sophia lose for those ${seen.measured - share.measured} extra readings over ${best} ms? A line arrived after the next burst ended. Try a shorter wait.`;
    return { label, correct, feedback };
  });
  return {
    title: 'How long should Match wait?',
    setup: 'Try a separate example with all three heat filters copied. Match waits for heat before Count bursts. The probe recorded late heat. On the whole count no heat comes.',
    questions: [
      { id: 'wait-prediction', prompt: 'If Match waits longer, what can happen on the two recordings?', choices: [
        { label: 'More dims get heat and the reports arrive sooner', correct: false, feedback: 'More heat readings can arrive. On the whole count each extra wait holds up a dim that Count bursts needs.' },
        { label: 'More dims get heat and a report can arrive late', correct: true, feedback: 'Yes. A longer wait can catch a late reading. When none comes, Count bursts has to wait too.' },
        { label: 'Heat coverage stays the same and a report can arrive late', correct: false, feedback: 'You spotted the delay. A reading that arrived just after the old limit can now reach its dim in time.' },
      ] },
      { id: 'wait-choice', prompt: `Choose a wait that meets both targets. Sophia needs at least ${required} of ${share.of} dims with heat and zero late lines.`, choices },
    ],
  };
}

/** Both forecasts end at the same point, before changing processors or reviewing Report. */
export function costComparison() {
  const estimate = general => clockFor(fullBranch(600, general), { built: fixedChain() });
  const copies = estimate(false), general = estimate(true);
  const total = cost => cost.designMinutes + cost.nextEstimate;
  const row = (name, cost) => `${name} cost ${cost.designMinutes} minutes now and about ${cost.nextEstimate} for the next instrument.`;
  return {
    title: 'Which design fits before dawn?',
    setup: `Compare two examples with all three heat filters and the same 600 ms wait. Copies read one format each. With general filters, Unpack converts each format into the same kind of frame. ${row('Copies', copies)} ${row('General filters', general)}`,
    questions: [
      { id: 'cost-choice', prompt: `Mara brings one more instrument in a new format. Which plan fits Kite’s ${copies.minutesLeft} minutes tonight, and what can he reuse?`, choices: [
        { label: 'Copies, because the heat filters can read the new format', correct: false,
          feedback: `Copies save ${general.designMinutes - copies.designMinutes} minutes now. Each filter reads one format, so Kite writes all three again. That brings the forecast to ${total(copies)} minutes. Try again.` },
        { label: 'General filters, because the same Unpack handles every format', correct: false,
          feedback: 'The total fits. Which part reads the raw file, and which parts get the same kind of frame every time?' },
        { label: 'General filters, because a new Unpack lets Kite reuse those filters', correct: true,
          feedback: `Yes. A new Unpack and wiring bring that forecast to ${total(general)} minutes, compared with ${total(copies)} for copies. Both are estimates before any processor move or later changes.` },
      ] },
    ],
  };
}

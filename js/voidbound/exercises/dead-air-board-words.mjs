/**
 * The names of Dead Air's three phases and the words on the controls and status notes for moving between them: one
 * table, so that a rename is one edit. Text on screen only; Kite's and the crew's lines are dead-air-board-script.mjs. Pure
 * data, no imports.
 *
 * On screen the table the student builds in Requirements is "your scenarios" (wording file, section 13); in code and in
 * saved games it is still a criterion (the phase id `criteria`, `crit.criterion`, the run purpose `criterion`), so a
 * saved game needs no migration.
 */
export const PHASE_NAMES = Object.freeze({ understand: 'Understand', criteria: 'Requirements', design: 'Design' });
const { understand, criteria: requirements, design } = PHASE_NAMES;

/** Whose scenarios Design runs, as the table's title says it. */
export const SCENARIO_NAMES = Object.freeze({ student: 'Your scenarios', crew: 'The crew’s scenarios' });

export const CONTROLS = Object.freeze({
  replayJump: 'Replay the jump',
  changeScenarios: 'Change my scenarios',
  keepScenarios: 'Keep my scenarios as they were',
  useScenarios: `Use them in ${design}`,
  notYet: 'Not yet',
});

const seeUnderstand = `Open ${understand} to see how the air system works and what failed in the jump.`;
// The first place a student who skipped Requirements meets the word, so it says what a scenario is (sections 13, 17).
const crewScenarios = 'I’m using the crew’s scenarios, each one fault on a calm ship and what the ship shall still do, in a form a run can fail: rail A, rail B and the primary’s program, at most 16 ticks each.';
export const NOTES = Object.freeze({
  skippedUnderstand: `You skipped ${understand}. ${seeUnderstand}`,
  skippedRequirements: `You skipped ${requirements}. ${crewScenarios} Open ${requirements} to build your own.`,
  skippedBoth: `You skipped ${understand} and ${requirements}. ${crewScenarios} You can open both at any time.`,
  scenariosChanged: 'Your scenarios changed. Their needles read “not run yet” until you run them on your design.',
  changeAtLastStop: `Your scenarios are in the table. You can change them at the last stop of ${requirements}.`,
});

/** What signing off other scenarios costs, before it is applied: `owner` as in SCENARIO_NAMES, `cost` 'needles' or 'recommendation'. */
export const changeCost = (cost, owner) => `${owner === 'crew' ? 'Using your own scenarios' : 'Changing your scenarios'} clears the needles in ${design}${
  cost === 'recommendation' ? ' and your recommendation' : ''}. Your design stays.`;

/** “Where are we?”: the part the student is in, and what is known to a student who moved ahead by themself. */
export const WHERE = Object.freeze({
  understand: `We are in ${understand}, the first of three parts: ${requirements} and ${design} follow.`,
  requirements: `${understand} is done. We are in ${requirements}, with the crew; ${design} follows.`,
  requirementsFirst: `We are in ${requirements}, with the crew; ${design} follows.`,
  design: `We are in ${design}, the last of three parts.`,
  jumpStillOpen: `Still open for you: what failed in the jump, which ${understand} shows. Next: what the crew needs from a fix.`,
  crewScenariosKnown: `Known: the crew’s own scenarios for a fix, which you use until you build yours in ${requirements}. Next: change the design until it passes them.`,
});

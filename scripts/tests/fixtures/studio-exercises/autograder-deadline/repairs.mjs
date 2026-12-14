/**
 * What the simulator must say about designs for *Deadline Night at the Autograder*
 * (`_data/studio_exercises/autograder-deadline.yml`), replayed by `scripts/tests/architecture-studio-exercises.test.js`.
 *
 * Each `build(design, tools)` makes from the given design the design a student would have made (`tools`: `designTools`
 * of the test helper; a tactic is recorded as the editor records it). The comments give what the run of the hour
 * measured under the exercise's seed, for whoever changes the rates: status checks in time / receipts in time /
 * submissions graded in time, and what was lost. "Rush" is the further workload set of the last minute.
 *
 * Every design here was replayed under 20 seeds when the rates were tuned (2026-12-14). `unsettled` names the tests
 * whose verdict differed between seeds; the replay test judges those under the exercise's own seed only.
 */

// The six scenarios of the stakeholders. Step 3 has a seventh test, `still-graded`, which only a design that grades
// next to nothing fails: it keeps a design from passing that step by cutting the grader off.
const all = ['status-page', 'receipt', 'graded', 'rush-graded', 'rush-receipt', 'rush-status'];
const gradingBox = count => Array(count).fill('GradeBox');

/** The grader on the grading box: the repair of step 3. Status 100%, receipts 100%, graded 58% (263 of 626 turned away). */
const moved = (design, tools) => tools.move(design, 'grader', 'GradeBox');

/** `count` graders on the grading box with `places` waiting places each: property first, then Replicate and distribute. */
const graders = (count, places) => (design, tools) => tools.replicate(
  tools.places(moved(design, tools), 'grader', places), 'grader', 'run-tests', gradingBox(count - 1));

/** `count` graders placed by hand, each on the grading box with `places` waiting places, behind lines of one `mode`. */
const gradersByHand = (count, places, mode) => (design, tools) => tools.edit(tools.places(moved(design, tools), 'grader', places), copy => {
  const grader = copy.instances.find(instance => instance.id === 'grader');
  const toGrader = copy.connections.find(connection => connection.id === 'run-tests');
  const fromGrader = copy.connections.find(connection => connection.id === 'save-grade');
  toGrader.mode = mode;
  for (let number = 2; number <= count; number += 1) {
    const id = `grader${number}`;
    copy.instances.push({ ...grader, id });
    copy.connections.push({ ...toGrader, id: `run-tests-${number}`, to: `${id}.job` });
    copy.connections.push({ ...fromGrader, id: `save-grade-${number}`, from: `${id}.result` });
  }
});

/** The design without the line `id`. */
const withoutLine = (design, tools, id) => tools.edit(design, copy => {
  copy.connections = copy.connections.filter(connection => connection.id !== id);
});

/** The given design: 3% / 5% / 52%, 292 submissions and 1,706 status checks turned away at the portal. */
export const given = { fails: all };

/** Every one passes every test, for every seed that was tried unless `unsettled` says otherwise. */
export const repairs = [
  { name: 'four graders on the grading box, 32 waiting places each (the solution)', build: graders(4, 32) },
  { name: 'four graders, 64 waiting places each', build: graders(4, 64) },
  { name: 'three graders, 48 waiting places each', build: graders(3, 48) },
  { name: 'three graders, 64 waiting places each', build: graders(3, 64) },
  { name: 'eight graders on the four lanes, 32 waiting places each', build: graders(8, 32) },
  {
    name: 'four graders, Increase waiting capacity applied to the grader before it is replicated',
    build: (design, tools) => tools.replicate(tools.capacity(moved(design, tools), 'grader', 32), 'grader', 'run-tests', gradingBox(3)),
  },
  {
    name: 'four graders, Increase waiting capacity applied to every one of them',
    build: (design, tools) => ['grader', 'grader2', 'grader3', 'grader4']
      .reduce((made, id) => tools.capacity(made, id, 32), graders(4, 8)(design, tools)),
  },
  { name: 'four graders placed by hand behind dispatch lines, 32 waiting places each', build: gradersByHand(4, 32, 'dispatch') },
  {
    // With the gradebook on the grading box a grade waits for a lane the graders use; one seed in twenty lost a grade.
    name: 'four graders with 32 waiting places each, and the gradebook moved to the grading box as well',
    build: (design, tools) => tools.move(graders(4, 32)(design, tools), 'gradebook', 'GradeBox'),
    unsettled: ['rush-graded'],
  },
];

/** Each fails exactly `fails` under the exercise's seed. */
export const mistakes = [
  {
    // A remedy Results offers for the given design. 3% / 4% / 28%: more requests wait, and wait longer.
    name: 'more waiting places at the portal',
    build: (design, tools) => tools.places(design, 'portal', 256),
    fails: all,
  },
  {
    // The original grader still has the web VM's lane for seconds at a time. 11% / 51% / 95%.
    name: 'three replicas of the grader on the grading box, the original left on the web VM',
    build: (design, tools) => tools.replicate(design, 'grader', 'run-tests', gradingBox(3)),
    fails: all,
  },
  {
    // The component that has the lane for seconds is still on the web VM. 3% / 6% / 52%.
    name: 'the gradebook moved to the grading box instead of the grader',
    build: (design, tools) => tools.move(design, 'gradebook', 'GradeBox'),
    fails: all,
  },
  { name: 'the grader moved to the grading box, nothing else', build: moved, fails: ['graded', 'rush-graded'] },
  {
    // A remedy Results offers after the move. Nothing is turned away, and about half of the grades come after 60 s.
    name: 'the grader moved, with 256 waiting places',
    build: (design, tools) => tools.places(moved(design, tools), 'grader', 256),
    fails: ['graded', 'rush-graded'],
  },
  {
    // Two graders finish 37.5 a minute against 40 arriving: one seed in twenty lost nothing in the hour.
    name: 'two graders, 8 waiting places each', build: graders(2, 8), fails: ['graded', 'rush-graded'], unsettled: ['graded'],
  },
  {
    // Nothing is lost; the hour is carried by the waiting places, and the last minute's backlog is graded too late.
    name: 'two graders, 128 waiting places each', build: graders(2, 128), fails: ['rush-graded'], unsettled: ['graded'],
  },
  { name: 'three graders, 8 waiting places each', build: graders(3, 8), fails: ['rush-graded'] },
  { name: 'three graders, 32 waiting places each', build: graders(3, 32), fails: ['rush-graded'] },
  { name: 'four graders, 8 waiting places each (the repair of step 4)', build: graders(4, 8), fails: ['rush-graded'] },
  { name: 'four graders, 16 waiting places each', build: graders(4, 16), fails: ['rush-graded'] },
  { name: 'four graders, 24 waiting places each', build: graders(4, 24), fails: ['rush-graded'] },
  {
    // The tactic raises the places of the grader it names; the three replicas keep 8.
    name: 'four graders, Increase waiting capacity applied to the first one only',
    build: (design, tools) => tools.capacity(graders(4, 8)(design, tools), 'grader', 32),
    fails: ['rush-graded'],
  },
  {
    // Every grader gets every submission, so each is graded four times and the graders are overloaded.
    name: 'four graders placed by hand behind queued lines', build: gradersByHand(4, 32, 'queue'), fails: ['graded', 'rush-graded'],
  },
  {
    // A grader on the web VM takes its lane again. Receipts and the hour's grading were in time for one or two seeds in twenty.
    name: 'four graders on the grading box and a fifth on the web VM',
    build: (design, tools) => tools.replicate(tools.places(moved(design, tools), 'grader', 32), 'grader', 'run-tests', [...gradingBox(3), 'WebVM']),
    fails: all, unsettled: ['receipt', 'graded'],
  },
  {
    // Eight graders share four lanes with the gradebook, which waits for a lane until its own waiting places overflow.
    name: 'eight graders with 32 waiting places each, and the gradebook on the grading box',
    build: (design, tools) => tools.move(graders(8, 32)(design, tools), 'gradebook', 'GradeBox'),
    fails: ['rush-graded'],
  },
  {
    // Nothing reaches the grader, so nothing holds the web VM's lane: status checks and receipts are in time, and no
    // submission is graded. Only the test "Submissions are still graded" keeps this design from passing step 3.
    name: 'the line from the portal to the grader removed',
    build: (design, tools) => withoutLine(design, tools, 'run-tests'),
    fails: ['graded', 'rush-graded', 'still-graded'],
  },
  {
    // The grader works on the grading box, and its grades reach nobody.
    name: 'the grader moved, and the line from the grader to the gradebook removed',
    build: (design, tools) => withoutLine(moved(design, tools), tools, 'save-grade'),
    fails: ['graded', 'rush-graded', 'still-graded'],
  },
];

/** Designs no test may run: each changes something that is given, or brings in something that is off. */
export const refused = [
  {
    // The third remedy Results offers for the given design.
    name: 'more processing lanes on the web VM',
    build: (design, tools) => tools.edit(design, copy => { copy.hosts.find(host => host.id === 'WebVM').slots = 4; }),
    reason: 'Given by the exercise: the hosts and their processing lanes cannot be changed here.',
  },
  {
    name: 'a third host for the graders',
    build: (design, tools) => tools.edit(design, copy => { copy.hosts.push({ ...copy.hosts[1], id: 'GradeBox2' }); }),
    reason: 'Given by the exercise: the hosts and their processing lanes cannot be changed here.',
  },
  {
    name: 'a grader that takes 200 ms',
    build: (design, tools) => tools.edit(design, copy => {
      for (const outcome of copy.types.find(type => type.id === 'Grader').handlers[0].outcomes) outcome.durationMs = 200;
    }),
    reason: 'Given by the exercise: the type Grader and its behavior cannot be changed here.',
  },
  {
    name: 'a new component type that grades faster',
    build: (design, tools) => tools.edit(design, copy => {
      const fast = structuredClone(copy.types.find(type => type.id === 'Grader'));
      copy.types.push({ ...fast, id: 'FastGrader' });
    }),
    reason: 'Given by the exercise: the set of component types cannot be changed here.',
  },
  {
    name: 'the portal moved to the grading box',
    build: (design, tools) => tools.move(design, 'portal', 'GradeBox'),
    reason: 'Given by the exercise: the host of the portal cannot be changed here.',
  },
  {
    name: 'fewer submissions',
    build: (design, tools) => tools.edit(design, copy => { copy.workloads.find(workload => workload.id === 'submissions').intervalMs = 60000; }),
    reason: 'Given by the exercise: the workload submissions cannot be changed here.',
  },
  {
    name: 'a scenario that asks for less',
    build: (design, tools) => tools.edit(design, copy => { copy.review.scenarios.find(scenario => scenario.id === 'graded').threshold = 50; }),
    reason: 'Given by the exercise: the scenario graded cannot be changed here.',
  },
  {
    name: 'a blocking call from the portal to the grader',
    build: (design, tools) => tools.edit(moved(design, tools), copy => { copy.connections.find(connection => connection.id === 'run-tests').mode = 'call'; }),
    reason: 'Not part of this exercise: Blocking call.',
  },
];

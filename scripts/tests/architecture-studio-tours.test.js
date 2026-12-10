// Replays every guided-tour script in `_data/studio_tours/` against the real Studio functions and the real engine:
// the script is valid, every change applies, the design can run wherever the tour runs it, every expectation holds on
// fresh results, and every number the narration states is checked. A second tour file is covered without a change.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { sceneContexts, tourStudio } = require('./helpers/architecture-studio-tour-studio');

const toursDir = path.join(__dirname, '../../_data/studio_tours');
const tourFiles = fs.existsSync(toursDir)
  ? fs.readdirSync(toursDir).filter(name => name.endsWith('.yml')).sort()
  : [];

const tourSpec = () => import('../../js/architecture-studio/tour-spec.mjs');
const analysis = () => import('../../js/architecture-studio/analysis.mjs');
const versions = () => import('../../js/architecture-studio/project-versions.mjs');

const readTour = file => yaml.load(fs.readFileSync(path.join(toursDir, file), 'utf8'));

/** The tour's id for test names, read without letting a broken file stop the other files' tests. */
function tourName(file) {
  try {
    return readTour(file)?.id ?? path.basename(file, '.yml');
  } catch {
    return path.basename(file, '.yml');
  }
}

/** A written script checked, with its scenes: `{ tour, studio, scenes }`. */
async function replayScript(written) {
  const { checkTour, tourScenes } = await tourSpec();
  const studio = await tourStudio();
  const tour = checkTour(written);
  return { tour, studio, scenes: tourScenes(tour, studio) };
}

/** The replay of a file, computed once and shared by its tests; a fault fails each test that needs it. */
const replays = new Map();
function replay(file) {
  if (!replays.has(file)) replays.set(file, Promise.resolve().then(() => replayScript(readTour(file))));
  return replays.get(file);
}

/**
 * The scene just after the action at `actionIndex` of a cue (or after the cue's last action when it is omitted):
 * the tour cut off there, replayed. Scenes are computed only at cue starts, so this is how the state in the middle
 * of a cue is reached through the public rules.
 */
async function sceneAfter({ tour, studio }, stepIndex, cueIndex, actionIndex) {
  const { tourScenes } = await tourSpec();
  const steps = tour.steps.slice(0, stepIndex + 1).map((step, index) => {
    if (index < stepIndex) return step;
    const cues = step.cues.slice(0, cueIndex + 1).map((cue, cueAt) => (cueAt < cueIndex
      ? cue
      : { ...cue, do: actionIndex === undefined ? cue.do : cue.do.slice(0, actionIndex + 1) }));
    return { ...step, cues };
  });
  return tourScenes({ ...tour, steps }, studio).at(-1).end;
}

async function openDesign(scene) {
  const { openEntry } = await versions();
  return openEntry(scene.project).design;
}

/**
 * Evaluate an `expect` list on a scene: its open version, a version an entry names, its run state and its comparison,
 * running the engine only where an entry reads results the scene has.
 */
async function failedExpectations(expect, scene) {
  const { checkExpectations } = await tourSpec();
  const { readsOpenResults } = await import('../../js/architecture-studio/tour-expect.mjs');
  if (expect.some(readsOpenResults) && !scene.fresh) {
    return ['the expectations read results, but no run, comparison or awaited result came after the last change'];
  }
  const rows = checkExpectations(expect, (await sceneContexts())(scene));
  return rows.filter(row => !row.ok).map(row => row.message);
}

/** Every failed expectation of a replayed script, as `step / cue: message`. */
async function expectationFailures(played) {
  const failures = [];
  for (const [stepIndex, step] of played.tour.steps.entries()) {
    for (const [cueIndex, cue] of step.cues.entries()) {
      if (!cue.expect) continue;
      const scene = await sceneAfter(played, stepIndex, cueIndex);
      for (const message of await failedExpectations(cue.expect, scene)) failures.push(`${step.id} / ${cue.id}: ${message}`);
    }
    if (!step.expect) continue;
    for (const message of await failedExpectations(step.expect, played.scenes[stepIndex].end)) failures.push(`${step.id}: ${message}`);
  }
  return failures;
}

if (tourFiles.length === 0) {
  test('there is at least one tour script in _data/studio_tours', () => {
    assert.fail(`No *.yml file in ${path.relative(process.cwd(), toursDir)}.`);
  });
}

for (const file of tourFiles) {
  const id = tourName(file);

  test(`${id}: the script is valid`, async () => {
    const { checkTour } = await tourSpec();
    const tour = checkTour(readTour(file));
    assert.equal(tour.id, path.basename(file, '.yml'), 'the tour id is its file name, which the tour page names');
  });

  // A tour without `media` plays with silent timing; one with `media` must have audio for exactly its current speech.
  // Editing a `say` after rendering fails this test on purpose: it is the signal to render the audio again.
  test(`${id}: the rendered audio speaks the script as it is`, async t => {
    const written = readTour(file);
    if (!written.media) return t.skip('no media block: the tour plays with silent timing');
    const { tourMedia, tourAudioProblem } = await import('../tools/studio-tour-narration.mjs');
    const media = tourMedia(written);
    const local = url => path.join(__dirname, '../..', url);
    for (const key of ['audio', 'timing']) {
      assert.match(media[key], /^\/assets\//, `media.${key} is served from /assets/`);
      assert.ok(fs.existsSync(local(media[key])), `media.${key} ${media[key]} exists`);
    }
    const problem = tourAudioProblem(written, JSON.parse(fs.readFileSync(local(media.timing), 'utf8')));
    assert.equal(problem, undefined, problem);
  });

  // The page says how long the tour takes ("about 16 minutes") from its silent timeline, before the recording has
  // arrived; the bar then counts the recording's. The two must differ by less than a minute, so the minutes the
  // page states are never more than one away from the bar's. (Equal rounded minutes would fail at every rounding boundary.)
  test(`${id}: the length the page states agrees with the recording's`, async t => {
    const written = readTour(file);
    if (!written.media) return t.skip('no media block: the tour plays with silent timing');
    const { checkTour, narrationSeconds, tourTimeline } = await tourSpec();
    const { audioSpeaker } = await import('../../js/architecture-studio/tour-speech.mjs');
    const tour = checkTour(written);
    const timing = JSON.parse(fs.readFileSync(path.join(__dirname, '../..', written.media.timing), 'utf8'));
    const speechSpeed = tour.speech?.speed ?? 1;
    const measuredBy = measure => cue => {
      const { duration, words } = measure(cue);
      return { narration: duration * 1000 / speechSpeed, marks: words.map(([offset, start]) => [offset, start * 1000 / speechSpeed]) };
    };
    const silent = tourTimeline(tour, measuredBy(cue => ({ duration: narrationSeconds(cue.say), words: [] })));
    const speaker = audioSpeaker({ tour, timing, audio: { error: null, addEventListener() {} }, clock: { now: () => 0, after: () => () => {} } });
    const recorded = tourTimeline(tour, measuredBy(cue => speaker.measure(cue)));
    assert.ok(Math.abs(silent.total - recorded.total) < 60_000,
      `silent ${Math.round(silent.total / 1000)} s, recorded ${Math.round(recorded.total / 1000)} s`);
  });

  test(`${id}: every change applies and every design is valid`, async () => {
    const { validateArchitecture } = await analysis();
    const { scenes } = await replay(file);
    const problems = [];
    for (const step of scenes) {
      const named = [...step.scenes.map((scene, index) => [`cue ${index + 1}`, scene]), ['end', step.end], ['after the turn', step.after]];
      for (const [where, scene] of named) {
        for (const version of scene.project.versions) {
          const issues = validateArchitecture(version.design);
          if (issues.length) problems.push(`${step.id}, ${where}, version ${version.name}: ${JSON.stringify(issues)}`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  test(`${id}: the design can run wherever the script runs`, async () => {
    const { validateArchitecture } = await analysis();
    const played = await replay(file);
    const problems = [];
    for (const [stepIndex, step] of played.tour.steps.entries()) {
      for (const [cueIndex, cue] of step.cues.entries()) {
        for (const [actionIndex, entry] of cue.do.entries()) {
          const runs = entry.run === 'simulation' || entry.wait === 'results' || entry.compare === 'versions';
          if (!runs) continue;
          const scene = await sceneAfter(played, stepIndex, cueIndex, actionIndex);
          for (const version of entry.compare ? scene.project.versions : [{ design: await openDesign(scene), name: 'open' }]) {
            const issues = validateArchitecture(version.design, { forRun: true });
            if (issues.length) problems.push(`${step.id} / ${cue.id}, action ${actionIndex + 1}, version ${version.name}: ${JSON.stringify(issues)}`);
          }
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  test(`${id}: every step's and cue's expectations hold, on fresh results`, async () => {
    assert.deepEqual(await expectationFailures(await replay(file)), []);
  });

  // A turn's checks tell the task done from undone, and its `complete` does the task: every check holds on the scene
  // after the step, and at least one fails on the scene before it. Its questions' rules (one best answer, feedback on
  // every option, `resolved` on every option of a prediction) are checkTour's, so a valid script keeps them.
  test(`${id}: every turn's checks hold after its complete, and fail before it`, async () => {
    const { turnRuleFaults } = await import('../../js/architecture-studio/tour-turns.mjs');
    const { tour, scenes } = await replay(file);
    assert.deepEqual(turnRuleFaults(tour, scenes, await sceneContexts()), []);
  });

  test(`${id}: every number the narration states is expected`, async () => {
    const { narrationNumberFaults } = await tourSpec();
    const { tour } = await replay(file);
    assert.deepEqual(narrationNumberFaults(tour), [],
      'each of these numbers needs an expect entry in its cue (or its step) or a place under given with its unit');
  });

  test(`${id}: a script with rules: teaching keeps them`, async () => {
    const { teachingRuleFaults } = await tourSpec();
    const { tour } = await replay(file);
    assert.deepEqual(teachingRuleFaults(tour), [],
      'every action after a cue\'s first starts on words, the narration names what is ringed or pressed, and the editing keeps pace');
  });
}

// A small runnable design for the checks of the replay itself: ten requests, every 100 ms, each 10 ms of work.
const worker = `System "Worker" {
  Component worker : Worker { WaitingCapacity 8; }
  Library { ComponentType Worker { Port receive Input Job; Port done Output Job;
    On receive { Outcome { Probability 1; Duration 10 ms; Emit done; } } } }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate worker To Server; }
  Workloads {
    Workload jobs { Target worker.receive; Completion worker.done; Schedule periodic; Start 0 ms; Interval 100 ms;
      Until 1000 ms; Deadline 1000 ms; }
    Experiment { Horizon 2000 ms; Replications 1; Seed 1; }
  }
}`;

function workerTour(actions) {
  return {
    version: 1, id: 'worker', title: 'A worker', summary: 'Run a worker.', start: { design: worker },
    steps: [{
      id: 'run', title: 'Run', try: 'Run it again.',
      cues: [{ id: 'press-run', say: 'All 10 of 10 jobs are on time.', do: actions }],
      expect: [{ value: 'run.workloads.jobs.onTime', equals: 10 }, { value: 'run.workloads.jobs.eligible', equals: 10 }],
    }],
  };
}

test('an expectation on the run holds only after the script runs it', async () => {
  assert.deepEqual(await expectationFailures(await replayScript(workerTour([{ run: 'simulation' }]))), []);
  assert.deepEqual(await expectationFailures(await replayScript(workerTour([{ view: 'results' }]))), [
    'run: the expectations read results, but no run, comparison or awaited result came after the last change',
  ]);
});

test('a change after the run makes the run\'s figures stale', async () => {
  const failures = await expectationFailures(await replayScript(workerTour([
    { run: 'simulation' }, { change: { set: 'Interval 200 ms;', in: 'Workload jobs' } },
  ])));
  assert.deepEqual(failures, [
    'run: the expectations read results, but no run, comparison or awaited result came after the last change',
  ]);
});

const firstDesign = 'first-design.yml';

// The teaching narration explains every operation and reads every turn aloud: about twenty minutes.
test('first-design: the narration takes five to twenty-two minutes', async () => {
  const { narrationSeconds } = await tourSpec();
  const { tour } = await replay(firstDesign);
  const seconds = tour.steps.flatMap(step => step.cues)
    .reduce((total, cue) => total + narrationSeconds(cue.say, tour.speech?.speed ?? 1) + cue.pause_after, 0);
  assert.ok(seconds >= 300 && seconds <= 1320, `The narration takes ${Math.round(seconds)} s.`);
});

test('first-design: nine steps in the order of the design', async () => {
  const { tour } = await replay(firstDesign);
  assert.deepEqual(tour.steps.map(step => step.id), [
    'requirements', 'types', 'architecture', 'deployment', 'workload', 'run', 'improve', 'judge', 'next',
  ]);
});

const planForFailure = 'plan-for-failure.yml';

// The second tour continues the first: its start is the design the first tour's version queued ends with, so a change
// to either tour that breaks the continuation fails here. Canvas positions are left out of both.
test('plan-for-failure: starts from the design the first tour ends with in its version queued', async () => {
  const [{ tour, studio }, first] = await Promise.all([replay(planForFailure), replay(firstDesign)]);
  const queued = first.scenes.at(-1).after.project.versions.find(version => version.name === 'queued');
  assert.ok(queued, 'the first tour ends with a version queued');
  const print = design => studio.printDesign({ ...design, layout: undefined });
  assert.equal(print(studio.parseDesign(tour.start.design)), print(queued.design));
});

test('plan-for-failure: eight steps, from the measured email to a place for it to wait', async () => {
  const { tour } = await replay(planForFailure);
  assert.deepEqual(tour.steps.map(step => step.id),
    ['measure', 'scenario', 'failure', 'cost', 'watchdog', 'judge', 'still-lost', 'place-to-wait']);
});

// The second tour is meant to take eight to twelve minutes of narration and pauses, the learner's turns aside.
test('plan-for-failure: the narration takes eight to twelve minutes', async () => {
  const { narrationSeconds } = await tourSpec();
  const { tour } = await replay(planForFailure);
  const seconds = tour.steps.flatMap(step => step.cues)
    .reduce((total, cue) => total + narrationSeconds(cue.say, tour.speech?.speed ?? 1) + cue.pause_after, 0);
  assert.ok(seconds >= 480 && seconds <= 720, `The narration takes ${Math.round(seconds)} s.`);
});

// Every tour script is played on a page whose front matter names it, and every tour page names a script that exists,
// so a new script cannot ship without a page and a renamed one cannot leave a page without its tour.
test('every tour script has a tour page, and every tour page names a tour script', () => {
  const toolsDir = path.join(__dirname, '../../SEBook/tools');
  const named = fs.readdirSync(toolsDir).filter(name => name.endsWith('.md')).flatMap(name => {
    const text = fs.readFileSync(path.join(toolsDir, name), 'utf8');
    const frontMatter = /^---\n([\s\S]*?)\n---/.exec(text);
    const id = frontMatter && yaml.load(frontMatter[1])?.studio_tour;
    return id ? [id] : [];
  });
  assert.deepEqual([...named].sort(), tourFiles.map(file => path.basename(file, '.yml')));
});

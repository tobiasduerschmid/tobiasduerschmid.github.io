const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const { tourStudio } = require('./helpers/architecture-studio-tour-studio');

const spec = () => import('../../js/architecture-studio/tour-spec.mjs');
const playerModule = () => import('../../js/architecture-studio/tour-player.mjs');
const speechModule = () => import('../../js/architecture-studio/tour-speech.mjs');

/** Let every pending promise callback run. */
const settle = () => new Promise(resolve => setImmediate(resolve));

/** A clock that moves only when the test advances it; due timers fire in time order, then in the order they were set. */
function fakeClock() {
  let time = 0;
  let order = 0;
  let timers = [];
  return {
    now: () => time,
    after(ms, fn) {
      const timer = { at: time + ms, order: order++, fn };
      timers.push(timer);
      return () => { timers = timers.filter(other => other !== timer); };
    },
    pending: () => timers.length,
    async advance(ms) {
      const end = time + ms;
      await settle();
      for (;;) {
        const [due] = timers.filter(timer => timer.at <= end).sort((a, b) => a.at - b.at || a.order - b.order);
        if (!due) break;
        timers = timers.filter(timer => timer !== due);
        time = due.at;
        due.fn();
        await settle();
      }
      time = end;
      await settle();
    },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

/** A host that records every call; `run()`, `compare()` and `results()` return promises the test settles. */
function fakeHost(design) {
  const host = { calls: [], runs: [], compares: [], waits: [], shows: [], holdShow: false, accepts: true, current: design };
  const record = (name, result) => (...args) => { host.calls.push([name, ...args]); return result(...args); };
  // The project on screen, as the Studio holds it: what the tour shows, with the tour's and the student's changes.
  host.live = null;
  host.project = () => host.live && {
    ...host.live, versions: host.live.versions.map(entry => (entry.name === host.live.open ? { ...entry, design: host.current } : entry)),
  };
  /** The student changes the design on screen, as the Studio would tell the tour. */
  host.studentEdits = change => {
    host.current = change(structuredClone(host.current));
  };
  Object.assign(host, {
    show: record('show', scene => {
      host.live = structuredClone(scene.project);
      host.current = host.live.versions.find(entry => entry.name === host.live.open).design;
      if (!host.holdShow) return Promise.resolve();
      const show = deferred();
      host.shows.push(show);
      return show.promise;
    }),
    apply: record('apply', next => { if (host.accepts) host.current = next; return host.accepts; }),
    design: record('design', () => host.current),
    openView: record('openView', () => {}),
    openScope: record('openScope', () => {}),
    select: record('select', () => {}),
    setOverlay: record('setOverlay', () => {}),
    run: record('run', () => { const run = deferred(); host.runs.push(run); return run.promise; }),
    compare: record('compare', () => { const compare = deferred(); host.compares.push(compare); return compare.promise; }),
    results: record('results', () => { const wait = deferred(); host.waits.push(wait); return wait.promise; }),
    newVersion: record('newVersion', () => {}),
    openVersion: record('openVersion', () => {}),
    highlight: record('highlight', () => {}),
    pulse: record('pulse', () => {}),
  });
  host.named = (...names) => host.calls.filter(([name]) => names.includes(name));
  host.since = mark => host.calls.slice(mark).filter(([name]) => name !== 'design');
  return host;
}

/** Thirteen words: 5 s of narration at speed 1. */
const fiveSeconds = 'one two three four five six seven eight nine ten eleven twelve thirteen.';

/** A script of two steps; each test changes the part it is about. */
function script() {
  return {
    version: 1,
    id: 'shop',
    title: 'A shop',
    summary: 'Look at a shop.',
    steps: [
      { id: 'look', title: 'Look', try: 'Look around.', cues: [
        { id: 'first', say: `First sentence. ${fiveSeconds}`, pause_after: 0, do: [{ view: 'components' }] },
        { id: 'second', say: fiveSeconds, pause_after: 0, do: [{ view: 'workloads' }] },
      ] },
      { id: 'run', title: 'Run', try: 'Run it again.', cues: [
        { id: 'third', say: fiveSeconds, pause_after: 0, do: [{ view: 'results' }] },
      ] },
    ],
  };
}

async function setup(change = () => {}, makeSpeaker = null, options = {}) {
  const { checkTour, tourScenes } = await spec();
  const { createTourPlayer } = await playerModule();
  const { silentSpeaker } = await speechModule();
  const written = script();
  change(written);
  const tour = checkTour(written);
  const studio = await tourStudio();
  const scenes = tourScenes(tour, studio);
  const clock = fakeClock();
  const host = fakeHost(scenes[0].scenes[0].project.versions[0].design);
  const changes = [];
  const player = createTourPlayer({
    tour, scenes, studio, host, speaker: (makeSpeaker ?? silentSpeaker)(clock), clock, onChange: state => changes.push(state),
    ...options,
  });
  return { tour, scenes, clock, host, player, changes };
}

/** Milliseconds a narration lasts at `speed`. */
async function narrationMs(say, speed = 1) {
  const { narrationSeconds } = await spec();
  return narrationSeconds(say) * 1000 / speed;
}

test('the silent speaker keeps the narration\'s time and can be paused and stopped', async () => {
  const { silentSpeaker } = await speechModule();
  const { narrationSeconds } = await spec();
  const clock = fakeClock();
  const speaker = silentSpeaker(clock);
  let done = false;
  const speech = speaker.speak({ say: fiveSeconds }, { speed: 1.25 });
  speech.done.then(() => { done = true; });
  assert.equal(speech.duration, narrationSeconds(fiveSeconds), 'the duration is at speed 1');

  await clock.advance(1000);
  speech.pause();
  await clock.advance(60000);
  assert.equal(done, false, 'paused narration does not end');
  speech.resume();
  await clock.advance(2999);
  assert.equal(done, false);
  await clock.advance(1);
  assert.equal(done, true, '5 s at 1.25 is 4 s of clock');

  const stopped = speaker.speak({ say: fiveSeconds }, { speed: 1 });
  let stoppedDone = false;
  stopped.done.then(() => { stoppedDone = true; });
  stopped.stop();
  await clock.advance(60000);
  assert.equal(stoppedDone, false);
  assert.equal(clock.pending(), 0);
});

test('nothing happens before the first play', async () => {
  const { player, host, clock } = await setup();
  await clock.advance(60000);
  assert.equal(player.state().status, 'ready');
  assert.equal(player.state().subtitle, '');
  assert.deepEqual(host.calls, []);
});

test('play shows the first scene and speaks the first cue', async () => {
  const { player, host, scenes, clock } = await setup();
  player.play();
  await clock.advance(0);
  assert.deepEqual(host.calls[0], ['show', scenes[0].scenes[0]]);
  assert.equal(player.state().status, 'playing');
  assert.equal(player.state().subtitle, 'First sentence.');
  assert.deepEqual(host.calls.slice(1), [['openView', 'components']]);
});

test('actions run in order and an anchored action waits for its words', async () => {
  const say = 'aaaa bbbb cccc dddd';
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0] = { id: 'first', say, do: [{ view: 'components' }, { highlight: { panel: 'properties' }, at: 'cccc', label: 'Here' }] };
  });
  const half = await narrationMs(say) / 2;
  player.play();
  await clock.advance(half - 1);
  assert.deepEqual(host.since(1), [['openView', 'components']]);
  await clock.advance(1);
  assert.deepEqual(host.since(1), [['openView', 'components'], ['highlight', { panel: 'properties' }, 'Here']]);
});

test('the other actions map one to one onto the host, in order', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [
      { open: { behavior: 'Orders' } }, { open: { connector: 'Call' } }, { select: { component: 'orders' } }, { select: 'none' },
      { overlay: { results: 'on' } }, { overlay: { allocation: false } }, { version: { new: 'queued' } },
      { version: { open: 'main' } }, { wait: 2 }, { view: 'architecture' },
    ];
  });
  player.play();
  await clock.advance(1999);
  const before = [
    ['openView', 'components'], ['openScope', { behavior: 'Orders' }], ['openScope', { connector: 'Call' }],
    ['select', { component: 'orders' }], ['select', null], ['setOverlay', 'results', true], ['setOverlay', 'allocation', false],
    ['newVersion', 'queued'], ['openVersion', 'main'],
  ];
  assert.deepEqual(host.since(1), before, 'open switches to Types only when it is not open; wait holds the next action');
  await clock.advance(1);
  assert.deepEqual(host.since(1), [...before, ['openView', 'architecture']]);
});

test('a change is applied through the host, and pulses only a highlight that is set', async () => {
  const add = name => ({ change: { add: `ComponentType ${name} { Port place Input Order; }`, to: 'Library' } });
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [add('Orders'), { highlight: { panel: 'canvas' } }, add('Mailer'), { highlight: 'none' }, add('Payment')];
  });
  player.play();
  await clock.advance(0);
  const applied = host.named('apply').map(([, design]) => design.types.map(type => type.id).sort());
  assert.deepEqual(applied, [['Orders'], ['Mailer', 'Orders'], ['Mailer', 'Orders', 'Payment']]);
  assert.deepEqual(host.since(1).map(([name]) => name), ['apply', 'highlight', 'apply', 'pulse', 'highlight', 'apply']);
});

test('a cue ends after its narration, its actions and its pause', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].pause_after = 1; });
  const narration = await narrationMs(`First sentence. ${fiveSeconds}`);
  player.play();
  await clock.advance(narration + 1000 - 1);
  assert.deepEqual(host.named('openView'), [['openView', 'components']]);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'components'], ['openView', 'workloads']]);
  assert.equal(player.state().cueIndex, 1);
});

test('a cue that runs the simulation waits for the results', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [{ run: 'simulation' }, { wait: 'results' }]; });
  player.play();
  await clock.advance(600000);
  assert.equal(host.named('run').length, 1);
  assert.equal(host.named('results').length, 0, 'the next action waits for the run');
  host.runs[0].resolve();
  await clock.advance(0);
  assert.equal(host.named('results').length, 1);
  await clock.advance(600000);
  assert.deepEqual(host.named('openView'), [], 'the next cue waits for the results');
  host.waits[0].resolve();
  await clock.advance(0);
  assert.deepEqual(host.named('openView'), [['openView', 'workloads']]);
});

test('the end of a step is the student\'s turn, and the highlight ends with it', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[1].do = [{ highlight: { panel: 'run' } }]; });
  player.play();
  await clock.advance(60000);
  assert.equal(player.state().status, 'your-turn');
  assert.equal(player.state().message, 'Your turn. Look around.');
  assert.equal(player.state().subtitle, '');
  assert.equal(player.position(), player.timeline().steps[0].end, 'the turn is at the step\'s end on the timeline');
  assert.deepEqual(host.named('highlight'), [['highlight', { panel: 'run' }, null], ['highlight', null]]);
  assert.equal(clock.pending(), 0);
});

test('play at the end of a step continues with the next step\'s scene', async () => {
  const { player, host, scenes, clock } = await setup();
  player.play();
  await clock.advance(60000);
  const mark = host.calls.length;
  player.play();
  await clock.advance(0);
  assert.deepEqual(host.since(mark), [['show', scenes[1].scenes[0]], ['openView', 'results']]);
  assert.equal(player.state().status, 'playing');
  assert.equal(player.state().stepIndex, 1);
  assert.equal(player.state().message, '');
});

test('the last step ends the tour, and play starts it again', async () => {
  const { player, host, scenes, clock } = await setup();
  player.play();
  await clock.advance(60000);
  player.play();
  await clock.advance(60000);
  assert.equal(player.state().status, 'finished');
  assert.equal(player.state().message, 'Your turn. Run it again.');
  const mark = host.calls.length;
  player.play();
  await clock.advance(0);
  assert.deepEqual(host.since(mark)[0], ['show', scenes[0].scenes[0]]);
  assert.equal(player.state().stepIndex, 0);
  assert.equal(player.state().status, 'playing');
});

test('pause holds the narration and play resumes it', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ view: 'components' }, { view: 'results', at: 'seven' }];
  });
  player.play();
  await clock.advance(1000);
  player.pause();
  assert.equal(player.state().status, 'paused');
  const mark = host.calls.length;
  await clock.advance(60000);
  assert.deepEqual(host.calls.slice(mark), []);
  player.play();
  assert.equal(player.state().status, 'playing');
  await clock.advance(60000);
  assert.deepEqual(host.named('openView', 'show').map(([name, value]) => (name === 'show' ? 'show' : value)),
    ['show', 'components', 'results', 'workloads'], 'the same cue continues; its remaining action runs once');
});

test('pause while a scene is being shown holds the cue until play', async () => {
  const { player, host, clock } = await setup();
  host.holdShow = true;
  player.play();
  await clock.advance(0);
  player.pause();
  assert.equal(player.state().status, 'paused');
  const mark = host.calls.length;
  host.shows[0].resolve();
  await clock.advance(60000);
  assert.deepEqual(host.calls.slice(mark), []);
  assert.equal(player.state().subtitle, '');
  assert.equal(player.state().status, 'paused');

  player.play();
  await clock.advance(0);
  assert.equal(player.state().subtitle, 'First sentence.');
  assert.deepEqual(host.calls.slice(mark), [['openView', 'components']], 'the cue plays from its start');
});

test('the script\'s speech speed times the narration and its anchors', async () => {
  const say = 'aaaa bbbb cccc dddd';
  const { player, host, clock } = await setup(tour => {
    tour.speech = { speed: 1.25 };
    tour.steps[0].cues[0] = { id: 'first', say, pause_after: 0, do: [{ view: 'results', at: 'cccc' }] };
  });
  player.play();
  const narration = await narrationMs(say, 1.25);
  await clock.advance(narration / 2 - 1);
  assert.deepEqual(host.named('openView'), []);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']]);
  await clock.advance(narration / 2 - 1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']]);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results'], ['openView', 'workloads']], 'the narration ends at the scaled time');
});

test('pause keeps an anchored action at its words', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ view: 'results', at: 'seven' }];
  });
  const { anchorTime } = await spec();
  const say = `First sentence. ${fiveSeconds}`;
  const anchor = anchorTime(say, 'seven', await narrationMs(say)).time;
  player.play();
  await clock.advance(1000);
  player.pause();
  await clock.advance(10000);
  player.play();
  await clock.advance(anchor - 1000 - 1);
  assert.deepEqual(host.named('openView'), []);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']]);
});

test('a student change pauses the tour, and Continue plays the cue again from its scene with the change kept', async () => {
  const { player, host, scenes, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ view: 'components' }, { highlight: { panel: 'canvas' } }];
  });
  player.play();
  await clock.advance(await narrationMs(`First sentence. ${fiveSeconds}`) + 1000);
  assert.equal(player.state().cueIndex, 1);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  assert.equal(player.state().status, 'took-over');
  assert.equal(player.state().message, 'Paused, because you changed something. Your change is kept; Continue plays on.');
  const mark = host.calls.length;
  await clock.advance(60000);
  assert.deepEqual(host.calls.slice(mark), [], 'the tour holds');

  player.play();
  await clock.advance(0);
  assert.equal(player.state().status, 'playing');
  assert.equal(player.state().message, '');
  const [show, ...rest] = host.since(mark);
  assert.equal(show[0], 'show');
  assert.equal(show[1].project.versions[0].design.title, 'My shop', 'the student\'s change is kept');
  assert.equal(show[1].view, scenes[0].scenes[1].view);
  assert.deepEqual(rest, [['highlight', { panel: 'canvas' }, null], ['openView', 'workloads']],
    'the scene comes back with its highlight, then the cue plays again from its first action');
});
test('a student change while a run is awaited does not advance the tour later', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [{ run: 'simulation' }, { view: 'results' }]; });
  player.play();
  await clock.advance(60000);
  player.studentChanged();
  const mark = host.calls.length;
  host.runs[0].resolve();
  await clock.advance(60000);
  assert.deepEqual(host.calls.slice(mark), [], 'the stale run does not continue the cue');
  assert.equal(player.state().status, 'took-over');

  player.play();
  await clock.advance(0);
  assert.deepEqual(host.since(mark).map(([name]) => name), ['show', 'run']);
  host.runs[1].resolve();
  await clock.advance(0);
  assert.deepEqual(host.since(mark).map(([name, value]) => (name === 'openView' ? `openView ${value}` : name)),
    ['show', 'run', 'openView results'], 'the new run continues the cue once');
});

test('a stale run that ends after the cue started again does not act in the new cue', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [{ run: 'simulation' }, { view: 'results' }]; });
  player.play();
  await clock.advance(0);
  player.studentChanged();
  player.play();
  await clock.advance(0);
  const mark = host.calls.length;
  host.runs[0].resolve();
  await clock.advance(0);
  assert.deepEqual(host.calls.slice(mark), []);
  host.runs[1].resolve();
  await clock.advance(0);
  assert.deepEqual(host.since(mark), [['openView', 'results']]);
});

test('a stale run that fails after a student change does not fail the tour', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [{ run: 'simulation' }]; });
  player.play();
  await clock.advance(0);
  player.studentChanged();
  host.runs[0].reject(new Error('cancelled by the edit'));
  await clock.advance(0);
  assert.equal(player.state().status, 'took-over');
});

test('a student change during the student\'s turn is kept by Continue, in the next step\'s scene', async () => {
  const { player, host, clock } = await setup();
  player.play();
  await clock.advance(60000);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  assert.equal(player.state().status, 'your-turn');
  assert.equal(player.state().message, 'Your turn. Look around.');
  assert.equal(player.state().kept, true);
  const mark = host.calls.length;
  player.play();
  await clock.advance(0);
  const [[name, scene]] = host.since(mark);
  assert.equal(name, 'show');
  assert.equal(scene.project.versions[0].design.title, 'My shop');
  assert.equal(player.state().message, '');
  assert.equal(player.state().kept, true);
});
/** The title of the design in the scene shown last. */
const shownTitle = host => host.named('show').at(-1)[1].project.versions[0].design.title;

test('the student\'s work is kept over seeking back and forward, Replay step and a step chosen', async () => {
  const { player, host, clock } = await setup();
  player.play();
  await clock.advance(60000);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  player.play();
  await clock.advance(2000);
  player.seek(1000);
  await clock.advance(0);
  assert.equal(shownTitle(host), 'My shop', 'seeking back into the step before');
  player.seek(12000);
  await clock.advance(0);
  assert.equal(shownTitle(host), 'My shop', 'and forward again');
  player.replayStep();
  await clock.advance(0);
  assert.equal(shownTitle(host), 'My shop', 'Replay step');
  player.goToStep('look');
  await clock.advance(0);
  assert.equal(shownTitle(host), 'My shop', 'a step chosen');
});

test('Put the tour\'s design back forgets the student\'s work; so does Start again', async () => {
  const { player, host, clock } = await setup();
  const tourTitle = host.current.title;
  player.play();
  await clock.advance(60000);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  player.restoreTourDesign();
  await clock.advance(0);
  assert.equal(shownTitle(host), tourTitle);
  assert.equal(player.state().status, 'your-turn', 'the turn stays the turn');
  assert.equal(player.state().kept, false);
  player.play();
  await clock.advance(0);
  assert.equal(shownTitle(host), tourTitle, 'nothing comes back at Continue');

  await clock.advance(60000);
  assert.equal(player.state().status, 'finished');
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  player.play();
  await clock.advance(0);
  assert.equal(player.state().stepIndex, 0);
  assert.equal(shownTitle(host), tourTitle, 'Start again starts from the tour\'s own design');
});

test('a student edit while the tour plays joins the kept work, and a later turn keeps it', async () => {
  const { player, host, clock } = await setup();
  player.play();
  await clock.advance(2000);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  player.play();
  await clock.advance(0);
  assert.equal(shownTitle(host), 'My shop');
  await clock.advance(60000);
  player.play();
  await clock.advance(0);
  assert.equal(player.state().stepIndex, 1);
  assert.equal(shownTitle(host), 'My shop', 'still there in the next step');
});

test('where the student\'s work is in the way of a scripted change, the tour\'s design wins for that scene, with a warning', async () => {
  const warnings = [];
  const { player, host, clock } = await setup(tour => {
    tour.start = { design: 'System "Shop" { Library { } Deployment { } Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } }' };
    tour.steps[1].cues[0].do = [{ change: { replace: 'System "Shop"', with: 'System "Store"' } }];
  }, null, { warn: (...args) => warnings.push(args) });
  player.play();
  await clock.advance(60000);
  host.studentEdits(design => ({ ...design, title: 'Mine' }));
  player.studentChanged();
  player.play();
  await clock.advance(10000);
  assert.equal(player.state().status, 'finished', 'the step is shown, not failed');
  assert.equal(host.current.title, 'Store', 'the scripted change is made on the tour\'s design');
  assert.equal(warnings.length, 1);
});
test('replayStep, previousStep and goToStep show a step\'s first scene and play it', async () => {
  const { player, host, scenes, clock } = await setup();
  const shown = () => host.named('show').map(([, scene]) => scene);

  player.goToStep('run');
  await clock.advance(1000);
  assert.deepEqual(shown(), [scenes[1].scenes[0]]);
  assert.equal(player.state().stepIndex, 1);
  assert.equal(player.state().status, 'playing');

  player.replayStep();
  await clock.advance(1000);
  player.previousStep();
  await clock.advance(1000);
  assert.deepEqual(shown(), [scenes[1].scenes[0], scenes[1].scenes[0], scenes[0].scenes[0]]);
  assert.equal(player.state().stepIndex, 0);
  assert.equal(player.state().cueIndex, 0);

  const mark = host.calls.length;
  const before = player.state();
  player.goToStep('nope');
  assert.deepEqual(player.state(), before);
  assert.deepEqual(host.calls.slice(mark), []);

  await clock.advance(60000);
  assert.deepEqual(host.named('openView').map(([, view]) => view), ['results', 'results', 'components', 'workloads'],
    'a replaced step does not go on playing');
});

test('an anchor keeps to its words at another speed', async () => {
  const say = 'aaaa bbbb cccc dddd';
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0] = { id: 'first', say, do: [{ view: 'results', at: 'cccc' }] };
  });
  player.setSpeed(1.25);
  player.play();
  const half = await narrationMs(say, 1.25) / 2;
  await clock.advance(half - 1);
  assert.deepEqual(host.named('openView'), []);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']]);
});

test('with a recording, an anchor and a subtitle wait for the word as it is spoken', async () => {
  const { silentSpeaker } = await speechModule();
  const say = 'aaaa bbbb. cccc dddd';
  // A recorded cue of 4 s whose second sentence starts at 3 s.
  const recorded = clock => ({
    speak(cue, options) {
      const speech = silentSpeaker(clock).speak({ say: fiveSeconds }, options);
      return { ...speech, duration: 5, words: [[0, 0], [5, 0.5], [11, 3], [16, 3.5]] };
    },
  });
  const { player, host, clock, changes } = await setup(tour => {
    tour.steps[0].cues[0] = { id: 'first', say, do: [{ view: 'results', at: 'cccc' }] };
  }, recorded);
  player.setSpeed(1.5);
  player.play();
  await clock.advance(1999);
  assert.deepEqual(host.named('openView'), []);
  assert.equal(changes.at(-1).subtitle, 'aaaa bbbb.');
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']], '3 s into the recording, at 1.5x');
  assert.equal(changes.at(-1).subtitle, 'cccc dddd');
});

test('setSpeed shortens narration but not a simulation run', async () => {
  const thirtyNine = `${fiveSeconds} ${fiveSeconds} ${fiveSeconds}`;
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0] = { id: 'first', say: thirtyNine, pause_after: 0, do: [] };
    tour.steps[0].cues[1].do = [{ run: 'simulation' }, { view: 'workloads' }];
  });
  player.setSpeed(3);
  assert.equal(player.state().speed, 1, 'an unknown speed is ignored');
  player.setSpeed(1.5);
  assert.equal(player.state().speed, 1.5);
  player.play();
  const fast = await narrationMs(thirtyNine, 1.5);
  await clock.advance(fast - 1);
  assert.equal(host.named('run').length, 0);
  await clock.advance(1);
  assert.equal(host.named('run').length, 1);
  await clock.advance(600000);
  assert.deepEqual(host.named('openView'), [], 'the run is still awaited');
  host.runs[0].resolve();
  await clock.advance(0);
  assert.deepEqual(host.named('openView'), [['openView', 'workloads']]);
});

test('a cue that compares versions waits for the comparison', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ version: { new: 'other' } }, { compare: 'versions' }, { view: 'results' }];
  });
  player.play();
  await clock.advance(600000);
  assert.equal(host.named('compare').length, 1);
  assert.deepEqual(host.named('openView'), [], 'the next action waits for the comparison');
  host.compares[0].resolve();
  await clock.advance(0);
  assert.deepEqual(host.named('openView')[0], ['openView', 'results'], 'the cue goes on once the comparison is shown');
});

const twoVersions = tour => { tour.steps[0].cues[0].do = [{ version: { new: 'other' } }, { compare: 'versions' }]; };

for (const failure of [
  { name: 'a failed comparison', change: twoVersions, act: host => host.compares[0].reject(new Error('x')) },
  { name: 'a failed run', change: tour => { tour.steps[0].cues[0].do = [{ run: 'simulation' }]; }, act: host => host.runs[0].reject(new Error('x')) },
  { name: 'a refused change', change: tour => {
    tour.steps[0].cues[0].do = [{ change: { add: 'ComponentType Orders { Port place Input Order; }', to: 'Library' } }];
  }, before: host => { host.accepts = false; }, act: () => {} },
]) {
  test(`${failure.name} fails the step, and play goes to the next step`, async () => {
    const { player, host, scenes, clock } = await setup(failure.change);
    failure.before?.(host);
    player.play();
    await clock.advance(0);
    failure.act(host);
    await clock.advance(0);
    assert.equal(player.state().status, 'failed');
    assert.equal(player.state().message, 'This step of the tour could not be shown.');
    const mark = host.calls.length;
    await clock.advance(60000);
    assert.deepEqual(host.calls.slice(mark), [], 'the failed step stops');
    assert.equal(clock.pending(), 0);
    player.play();
    await clock.advance(0);
    assert.deepEqual(host.since(mark)[0], ['show', scenes[1].scenes[0]]);
    assert.equal(player.state().status, 'playing');
  });
}

test('onChange is called whenever the state changes, with the new state', async () => {
  const { player, changes, clock } = await setup();
  player.play();
  await clock.advance(0);
  player.pause();
  player.setSpeed(1.25);
  assert.deepEqual(changes.at(-1), player.state());
  assert.deepEqual(changes.map(state => state.status).filter((status, index, all) => status !== all[index - 1]),
    ['playing', 'paused']);
  assert.equal(changes.at(-2).speed, 1);
  assert.equal(changes.at(-1).speed, 1.25);
  assert.ok(changes.some(state => state.subtitle === 'First sentence.'));
  for (let index = 1; index < changes.length; index++) {
    assert.notDeepEqual(changes[index], changes[index - 1], 'only a change is reported');
  }
});

test('dispose stops timers and narration', async () => {
  const { player, host, clock, changes } = await setup();
  player.play();
  await clock.advance(1000);
  player.dispose();
  const mark = host.calls.length;
  const reported = changes.length;
  await clock.advance(600000);
  player.play();
  await clock.advance(600000);
  assert.deepEqual(host.calls.slice(mark), []);
  assert.equal(changes.length, reported);
  assert.equal(clock.pending(), 0);
});

test('a change shown through a form is saved when the narration reaches its submit_at words', async () => {
  const { anchorTime } = await spec();
  const by = { open: { control: 'Add' }, fill: [{ field: 'Title', text: 'X' }], submit: { control: 'Save' }, submit_at: 'ten' };
  const { clock, host, player } = await setup(tour => {
    tour.steps[0].cues[0] = { id: 'first', say: fiveSeconds, pause_after: 0, do: [
      { change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' }, by },
    ] };
  });
  const saved = [];
  host.changeBy = async (written, next, showing) => {
    await showing.untilSubmit();
    saved.push(clock.now());
    host.current = next;
    return true;
  };
  player.play();
  await clock.advance(6000);
  assert.deepEqual(saved, [anchorTime(fiveSeconds, 'ten', 5000).time]);
  assert.equal(host.current.review.requirements[0].id, 'FR-1');
});

// Seeking along the tour's timeline (ms at speed 1): back and forward a few seconds, and the position slider.

/** The first step's cues: `First sentence. …` (15 words) then five seconds; the second step: five seconds. */
async function timesOf() {
  const firstCue = await narrationMs(`First sentence. ${fiveSeconds}`);
  return { firstCue, firstStep: firstCue + 5000, total: firstCue + 10000 };
}

test('the timeline\'s length is every cue\'s narration and pause, and the position follows the playing cue', async () => {
  const { player, clock } = await setup();
  const { firstCue, total } = await timesOf();
  assert.equal(player.timeline().total, total);
  assert.equal(player.position(), 0, 'before Start');
  player.play();
  await clock.advance(firstCue + 1000);
  assert.equal(player.state().cueIndex, 1);
  assert.ok(Math.abs(player.position() - (firstCue + 1000)) < 1e-6);
});

test('a seek while playing shows the scene of that moment, plays on from there and keeps the timeline', async () => {
  const { player, host, scenes, clock } = await setup();
  const { firstCue, firstStep } = await timesOf();
  player.play();
  await clock.advance(1000);
  const mark = host.calls.length;
  // 1.5 s into the second cue: its first action, pressing the view's button (a look and a press, 1.4 s), has ended.
  player.seek(firstCue + 1500);
  await clock.advance(0);
  const state = player.state();
  assert.deepEqual([state.status, state.stepIndex, state.cueIndex], ['playing', 0, 1]);
  assert.equal(state.subtitle, fiveSeconds, 'the sentence being said there shows at once');
  const [[name, scene]] = host.since(mark).filter(([call]) => call === 'show');
  assert.equal(name, 'show');
  assert.equal(scene.view, 'workloads', 'the cue\'s first action, done by then, is in the scene shown');
  assert.notDeepEqual(scene, scenes[0].scenes[1]);
  assert.deepEqual(host.since(mark).filter(([call]) => call === 'openView'), [], 'an action already done is not played');
  assert.ok(Math.abs(player.position() - (firstCue + 1500)) < 1e-6);
  await clock.advance(firstStep - firstCue - 1500 - 1);
  assert.equal(player.state().status, 'playing');
  await clock.advance(1);
  assert.equal(player.state().status, 'your-turn', 'the step ends when what is left of it has played');
});

test('a seek while paused stays paused, at the new place, until Play', async () => {
  const { player, clock } = await setup();
  const { firstStep } = await timesOf();
  player.play();
  await clock.advance(3000);
  player.pause();
  player.seek(1000);
  await clock.advance(60000);
  assert.equal(player.state().status, 'paused');
  assert.equal(player.position(), 1000);
  assert.equal(player.state().subtitle, 'First sentence.');
  player.play();
  await clock.advance(firstStep - 1000 - 1);
  assert.equal(player.state().status, 'playing');
  await clock.advance(1);
  assert.equal(player.state().status, 'your-turn');
});

test('a seek clamps to the tour: before its start is its start, past its end is the last step\'s turn', async () => {
  const { player, clock } = await setup();
  player.play();
  await clock.advance(2000);
  player.seek(-5000);
  await clock.advance(0);
  assert.equal(player.position(), 0);
  assert.deepEqual([player.state().stepIndex, player.state().cueIndex], [0, 0]);
  player.seek(10 ** 9);
  await clock.advance(0);
  assert.equal(player.state().status, 'finished');
  assert.equal(player.state().stepIndex, 1);
  assert.equal(player.position(), player.timeline().total);
});

test('before Start the seek and skip do nothing', async () => {
  const { player, host, clock } = await setup();
  player.seek(3000);
  player.skip(5000);
  await clock.advance(0);
  assert.equal(player.state().status, 'ready');
  assert.deepEqual(host.calls, []);
});

test('forward past a step\'s end lands on its turn, with the step\'s end scene, never on the next step', async () => {
  const { player, host, scenes, clock } = await setup();
  const { firstStep } = await timesOf();
  player.play();
  await clock.advance(firstStep - 2000);
  const mark = host.calls.length;
  player.skip(5000);
  await clock.advance(0);
  assert.equal(player.state().status, 'your-turn');
  assert.equal(player.state().stepIndex, 0);
  assert.deepEqual(host.since(mark).filter(([call]) => call === 'show'), [['show', scenes[0].end]]);
  assert.equal(player.position(), firstStep);
  await clock.advance(60000);
  assert.equal(player.state().status, 'your-turn', 'the turn waits for the student');
});

test('forward in a turn moves into the next step, and from a paused place it stays paused', async () => {
  const { player, clock } = await setup();
  const { firstStep } = await timesOf();
  player.play();
  await clock.advance(firstStep);
  assert.equal(player.state().status, 'your-turn');
  player.skip(2000);
  await clock.advance(0);
  assert.deepEqual([player.state().status, player.state().stepIndex], ['playing', 1]);
  assert.ok(Math.abs(player.position() - (firstStep + 2000)) < 1e-6);
  player.pause();
  player.skip(1000);
  await clock.advance(0);
  assert.equal(player.state().status, 'paused');
  assert.ok(Math.abs(player.position() - (firstStep + 3000)) < 1e-6);
});

test('back from near a step\'s start goes into the narration of the step before', async () => {
  const { player, clock } = await setup();
  const { firstStep } = await timesOf();
  player.play();
  player.goToStep('run');
  await clock.advance(1000);
  player.skip(-5000);
  await clock.advance(0);
  assert.deepEqual([player.state().status, player.state().stepIndex, player.state().cueIndex], ['playing', 0, 1]);
  assert.ok(Math.abs(player.position() - (firstStep - 4000)) < 1e-6);
});

test('back in a turn replays the step\'s last seconds, keeping the student\'s change', async () => {
  const { player, host, clock } = await setup();
  const { firstStep } = await timesOf();
  player.play();
  await clock.advance(firstStep);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  const mark = host.calls.length;
  player.skip(-3000);
  await clock.advance(0);
  assert.deepEqual([player.state().status, player.state().stepIndex], ['playing', 0]);
  assert.equal(player.state().message, '');
  assert.equal(host.since(mark)[0][0], 'show', 'the design of that moment is shown');
  assert.equal(shownTitle(host), 'My shop');
  assert.ok(Math.abs(player.position() - (firstStep - 3000)) < 1e-6);
  await clock.advance(3000);
  assert.equal(player.state().status, 'your-turn');
});
test('a seek during the tour\'s run abandons it: the cue it waited in never goes on', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ run: 'simulation' }, { view: 'results' }];
  });
  player.play();
  await clock.advance(1000);
  assert.equal(host.named('run').length, 1);
  // Past the press of Run simulation and of the view's button (1.4 s each): both are done by then.
  player.seek(3000);
  await clock.advance(0);
  const mark = host.calls.length;
  host.runs[0].resolve();
  await clock.advance(0);
  assert.deepEqual(host.since(mark).filter(([call]) => call === 'openView'), [], 'the abandoned cue does not go on');
  assert.equal(host.named('run').length, 1, 'the run already done by then is not run again');
});

test('a seek into a cue\'s pause waits only what is left of the pause', async () => {
  const { player, clock } = await setup(tour => {
    tour.steps[0].cues = [tour.steps[0].cues[1]];
    tour.steps[0].cues[0].pause_after = 2;
  });
  player.play();
  player.seek(6500);
  await clock.advance(499);
  assert.equal(player.state().status, 'playing');
  await clock.advance(1);
  assert.equal(player.state().status, 'your-turn');
});

test('the timeline is measured at speed 1 whatever the student\'s speed, and a seek plays on at that speed', async () => {
  const { player, clock } = await setup();
  const { firstStep } = await timesOf();
  player.setSpeed(1.25);
  player.play();
  await clock.advance(800);
  assert.ok(Math.abs(player.position() - 1000) < 1e-6, '0.8 s at 1.25 is 1 s of the tour');
  player.seek(firstStep - 2500);
  await clock.advance(2000 - 1);
  assert.equal(player.state().status, 'playing');
  await clock.advance(1);
  assert.equal(player.state().status, 'your-turn', '2.5 s of the tour at 1.25 take 2 s');
});

// The cue's time: waits scale with speed, a seek waits only the rest of a wait, a stopped cue leaves nothing waiting,
// and a form the tour fills in stops taking focus when the tour pauses or moves on.

test('a numeric wait scales with the student\'s speed, like the rest of the cue', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ wait: 3 }, { view: 'results' }];
  });
  player.setSpeed(1.5);
  player.play();
  await clock.advance(2000 - 1);
  assert.deepEqual(host.named('openView'), []);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']], '3 s of the tour at 1.5x take 2 s');
});

test('a seek into a wait waits only the rest of it', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0].do = [{ wait: 3 }, { view: 'results' }];
  });
  player.play();
  await clock.advance(100);
  player.seek(2000);
  await clock.advance(1000 - 1);
  assert.deepEqual(host.named('openView'), []);
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']]);
});

/** A host that shows a change through a form: it waits `waits` times on the tour's time and records how it ended. */
function formHost(host, waits) {
  host.forms = [];
  host.changeBy = async (by, next, showing) => {
    const form = { signal: showing.focusSignal(), showing, ended: 'pending' };
    host.forms.push(form);
    try {
      for (let index = 0; index < waits; index += 1) await showing.wait(1000);
      form.ended = 'done';
      return host.apply(next);
    } catch (error) {
      form.ended = 'rejected';
      throw error;
    }
  };
}

const addOrders = { change: { add: 'ComponentType Orders { Port place Input Order; }', to: 'Library' },
  by: { open: { control: 'Add' }, fill: [{ field: 'Name', text: 'Orders' }] } };

test('a seek while the tour fills in a form ends that form\'s waits and its focus taking, with nothing left pending', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [addOrders]; });
  formHost(host, 3);
  player.play();
  await clock.advance(1500);
  const [form] = host.forms;
  assert.equal(form.signal.aborted, false);
  player.seek(9000);
  await clock.advance(0);
  assert.equal(form.ended, 'rejected', 'its wait is let go, not left pending for ever');
  assert.equal(form.signal.aborted, true, 'it takes no more focus');
});

test('pausing while the tour fills in a form stops it taking focus; the form goes on after Play', async () => {
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [addOrders]; });
  formHost(host, 2);
  player.play();
  await clock.advance(500);
  player.pause();
  const [form] = host.forms;
  assert.equal(form.signal.aborted, true);
  assert.equal(form.ended, 'pending');
  player.play();
  assert.equal(form.showing.focusSignal().aborted, false, 'after Play the form guards focus again');
  await clock.advance(2000);
  assert.equal(form.ended, 'done');
});

test('a recording that holds the cue\'s time holds its subtitles and anchors with it', async () => {
  const say = 'aaaa bbbb. cccc dddd.';
  const holdingSpeaker = clock => {
    const silent = silentSpeakerOf(clock);
    return {
      measure: cue => silent.measure(cue),
      speak(cue, options) {
        options.follow.hold();
        holdingSpeaker.follow = options.follow;
        return silent.speak(cue, options);
      },
    };
  };
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues[0] = { id: 'first', say, pause_after: 0, do: [{ view: 'results', at: 'cccc' }] };
  }, holdingSpeaker);
  player.play();
  await clock.advance(10000);
  assert.equal(player.state().subtitle, '', 'the cue\'s time stands still while the recording has not started');
  assert.deepEqual(host.named('openView'), []);
  holdingSpeaker.follow.release();
  holdingSpeaker.follow.at(await narrationMs(say) / 2000 + 0.01);
  await clock.advance(0);
  assert.equal(player.state().subtitle, 'cccc dddd.', 'set to the recording\'s position, the next sentence shows');
  assert.deepEqual(host.named('openView'), [['openView', 'results']]);
});

/** The silent speaker, loaded once for the speaker stand-ins above. */
let silentSpeakerOf;
before(async () => { ({ silentSpeaker: silentSpeakerOf } = await speechModule()); });

test('a seek into a form being filled in goes on from its words: the scene is from before it, and the entries passed are done at once', async () => {
  const { formSchedule } = await import('../../js/architecture-studio/tour-form-timing.mjs');
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [addOrders, { view: 'results' }]; });
  formHost(host, 10);
  player.play();
  await clock.advance(1000);
  const mark = host.calls.length;
  // The form's opener takes its look and press; its one field starts after them.
  const [fieldStart] = formSchedule(addOrders.by).entries;
  player.seek(fieldStart + 100);
  await clock.advance(0);
  const [[, scene]] = host.since(mark).filter(([call]) => call === 'show');
  assert.ok(!scene.project.versions[0].design.types.some(type => type.id === 'Orders'), 'the change is not in the scene: the form makes it');
  const form = host.forms.at(-1);
  assert.equal(form.showing.resume, 0, 'no entry has ended: the opener is pressed at once');
  assert.equal(form.showing.into, 100, 'the field goes on from 100 ms into its look');
  assert.deepEqual(player.changeInFlight(), { stepIndex: 0, cueIndex: 0, actionIndex: 0, path: addOrders.by, entriesDone: 0 },
    'the change in flight counts no entry done yet');
});

test('a seek past the end of a field sets it, and one into the next field goes on from its place in it', async () => {
  const { formSchedule } = await import('../../js/architecture-studio/tour-form-timing.mjs');
  const twoFields = { change: addOrders.change, by: { ...addOrders.by, fill: [...addOrders.by.fill, { field: 'Note', text: 'abc' }] } };
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [twoFields]; });
  formHost(host, 10);
  player.play();
  await clock.advance(500);
  const placed = formSchedule(twoFields.by);
  player.seek(placed.entries[1] + 900);
  await clock.advance(0);
  const form = host.forms.at(-1);
  assert.equal(form.showing.resume, 1, 'the name has ended: it is set at once');
  assert.ok(Math.abs(form.showing.into - 900) < 1e-6, 'the note goes on 900 ms into its entry');
});

test('a seek before a form starts plays it from its beginning; one after it ends shows its change', async () => {
  const { formFillMs } = await import('../../js/architecture-studio/tour-form-timing.mjs');
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues[0].do = [{ wait: 1 }, addOrders]; });
  formHost(host, 0);
  player.play();
  await clock.advance(100);
  player.seek(500);
  await clock.advance(600);
  assert.equal(host.forms.at(-1).showing.resume, undefined, 'a form not reached yet is played whole');
  const mark = host.calls.length;
  player.seek(1000 + formFillMs(addOrders.by) + 100);
  await clock.advance(0);
  const [[, scene]] = host.since(mark).filter(([call]) => call === 'show');
  assert.ok(scene.project.versions[0].design.types.some(type => type.id === 'Orders'), 'a form that has ended is in the scene');
});

// The review of 2026-12-08: the tour's own half-made change is not the student's work, and a scene that cannot take the
// student's work says so instead of failing.

/** A first cue that adds FR-1 through a form whose fields save themselves; the form writes the change at once. */
const formCue = by => ({ id: 'first', say: fiveSeconds, pause_after: 0, do: [
  { change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' }, by },
] });
const selfSaving = { open: { control: 'Add' }, fill: [{ field: 'Title', text: 'X' }] };

test('while the tour is making a change, what it has written so far is not kept as the student\'s work', async () => {
  const { clock, host, player } = await setup(tour => { tour.steps[0].cues[0] = formCue(selfSaving); });
  const typing = deferred();
  host.changeBy = async (_by, next) => {
    host.current = next;
    await typing.promise;
    return true;
  };
  player.play();
  await clock.advance(1000);
  const { stepIndex, cueIndex, actionIndex } = player.changeInFlight() ?? {};
  assert.deepEqual({ stepIndex, cueIndex, actionIndex }, { stepIndex: 0, cueIndex: 0, actionIndex: 0 }, 'the player says which change is in flight');
  player.seek(0);
  await clock.advance(0);
  assert.equal(player.state().kept, false, 'nothing of the student\'s is kept');
  assert.equal(host.named('show').at(-1)[1].project.versions[0].design.review?.requirements?.length ?? 0, 0,
    'back at the start, the tour\'s future requirement is not shown early');
});

test('a student\'s change to another spot while the tour makes its change is kept', async () => {
  const { clock, host, player } = await setup(tour => { tour.steps[0].cues[0] = formCue(selfSaving); });
  host.changeBy = async (_by, next) => {
    host.current = { ...next, title: 'My shop' };
    await new Promise(() => {});
  };
  player.play();
  await clock.advance(1000);
  player.studentChanged();
  player.play();
  await clock.advance(0);
  const shown = host.named('show').at(-1)[1].project.versions[0].design;
  assert.equal(shown.title, 'My shop');
  assert.equal(shown.review?.requirements?.length ?? 0, 0, 'the cue starts again without the tour\'s half-made requirement');
});

test('where the tour\'s change cannot be made on the student\'s design, the panel is told, not only the console', async () => {
  const { player, host, clock } = await setup(tour => {
    tour.start = { design: 'System "Shop" { Library { } Deployment { } Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } }' };
    tour.steps[1].cues[0].do = [{ change: { replace: 'System "Shop"', with: 'System "Store"' } }];
  });
  player.play();
  await clock.advance(60000);
  host.studentEdits(design => ({ ...design, title: 'Mine' }));
  player.studentChanged();
  player.play();
  await clock.advance(10000);
  assert.match(player.state().notCombined, /could not be combined with the tour's change/);
});

test('a scene the Studio refuses with the student\'s work shows alone, says so, and the step goes on', async () => {
  const { player, host, clock } = await setup();
  player.play();
  await clock.advance(60000);
  host.studentEdits(design => ({ ...design, title: 'My shop' }));
  player.studentChanged();
  const show = host.show;
  host.show = scene => (scene.project.versions[0].design.title === 'My shop' ? Promise.reject(new Error('refused')) : show(scene));
  player.play();
  await clock.advance(0);
  assert.equal(player.state().status, 'playing', 'not "could not be shown"');
  assert.notEqual(shownTitle(host), 'My shop');
  assert.match(player.state().notCombined, /could not be combined with this step/);
  assert.equal(player.state().kept, true, 'the work stays kept for the scenes that can take it');
});

// Fields on their own words (package B of the teaching redesign): the player waits for each fill entry's `at`, and the
// real form code types at the student's speed on the cue's clock.

/** A form on a fake page whose two fields record, on `clock`, each value typed; Save closes it. */
function recordingForm(clock) {
  const typed = [];
  const formElement = { isConnected: true, querySelectorAll: () => [], contains: () => false, getClientRects: () => [{}], closest: () => null };
  const field = name => {
    let value = '';
    return { isConnected: true, form: formElement, matches: () => false, getAttribute: () => null, dispatchEvent: () => true,
      get value() { return value; }, set value(next) { value = next; typed.push([clock.now(), name, next]); } };
  };
  const controls = { Name: field('Name'), Note: field('Note'),
    Save: { isConnected: true, matches: () => false, getAttribute: () => null, click() { formElement.isConnected = false; } } };
  const options = {
    document: { activeElement: null, addEventListener() {}, removeEventListener() {} },
    find: target => controls[target.field ?? target.control] ?? null,
    act: action => action(), ring: () => {}, refocus: () => {},
  };
  return { typed, options };
}

for (const { speed, second } of [{ speed: 1, second: 'ten' }, { speed: 1.5, second: 'ten' }, { speed: 1, second: 'five' }]) {
  test(`each field is typed on its own words at ${speed}x${second === 'five' ? ', or after a slow field before it' : ''}`, async () => {
    const { fillTourForm, lookBeforeMs, afterFieldMs, charactersPerSecond } = await import('../../js/architecture-studio/tour-form.mjs');
    const { anchorTime } = await spec();
    const by = { fill: [{ field: 'Name', text: 'ab', at: 'four' }, { field: 'Note', text: 'cd', at: second }], submit: { control: 'Save' } };
    const { player, host, clock } = await setup(tour => {
      tour.steps[0].cues = [{ id: 'first', say: fiveSeconds, pause_after: 0,
        do: [{ change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' }, by, at: 'two' }] }];
    });
    const { typed, options } = recordingForm(clock);
    host.changeBy = async (written, next, showing) => {
      assert.equal(await fillTourForm(written, { ...options, ...showing }), null);
      return host.apply(next);
    };
    player.setSpeed(speed);
    player.play();
    await clock.advance(20000);
    const narration = await narrationMs(fiveSeconds);
    const char = 1000 / charactersPerSecond;
    const four = anchorTime(fiveSeconds, 'four', narration).time;
    const nameEnds = four + lookBeforeMs + 2 * char + afterFieldMs;
    const noteStarts = Math.max(nameEnds, anchorTime(fiveSeconds, second, narration).time);
    const firstOf = name => typed.find(([, field]) => field === name)[0];
    assert.ok(Math.abs(firstOf('Name') - (four + lookBeforeMs + char) / speed) < 1e-6, 'Name starts on its words');
    assert.ok(Math.abs(firstOf('Note') - (noteStarts + lookBeforeMs + char) / speed) < 1e-6,
      second === 'five' ? 'Note waits for Name to end' : 'Note starts on its words');
  });
}

test('a cue is not spoken before the narration is ready, so its first words are never played silently', async () => {
  const { silentSpeaker } = await speechModule();
  const ready = deferred();
  const spoken = [];
  const { player } = await setup(() => {}, clock => {
    const silent = silentSpeaker(clock);
    return { ready: ready.promise, measure: cue => silent.measure(cue), speak: (cue, options) => { spoken.push(cue.id); return silent.speak(cue, options); } };
  });
  player.play();
  await settle();
  assert.deepEqual(spoken, [], 'the recording has not arrived: nothing is spoken yet');
  assert.equal(player.state().subtitle, '');
  ready.resolve();
  await settle();
  assert.deepEqual(spoken, ['first']);
  assert.equal(player.state().subtitle, 'First sentence.');
});

// Speed changes take effect at once, in the cue that plays (the owner's report of 2026-12-09).

test('the speeds go from 0.75x to 2.5x', async () => {
  const { tourSpeeds } = await playerModule();
  assert.deepEqual(tourSpeeds, [0.75, 1, 1.25, 1.5, 2, 2.5]);
  const { player } = await setup();
  player.setSpeed(2.5);
  assert.equal(player.state().speed, 2.5);
});

test('a change of speed in the middle of a cue speeds up the rest of that cue: its narration, anchors and pause', async () => {
  const say = 'aaaa bbbb cccc dddd';
  const { player, host, clock } = await setup(tour => {
    tour.steps[0].cues = [{ id: 'first', say, pause_after: 1, do: [{ view: 'results', at: 'dddd' }] }];
  });
  player.play();
  const whole = await narrationMs(say);
  await clock.advance(whole / 2);
  player.setSpeed(2);
  // 'dddd' starts three quarters in: the quarter left before it takes half as long now.
  await clock.advance(whole / 8 - 1);
  assert.deepEqual(host.named('openView'), [], 'the anchor is not reached early');
  await clock.advance(1);
  assert.deepEqual(host.named('openView'), [['openView', 'results']], 'the anchor comes at the new speed');
  // The narration's last quarter and the pause (1 s) take half as long too (this host opens the view at once).
  await clock.advance(whole / 8 + 1000 / 2 - 2);
  assert.equal(player.state().status, 'playing');
  await clock.advance(4);
  assert.equal(player.state().status, 'your-turn', 'the cue ended at the new speed');
});

test('a change of speed while paused stays paused, and the cue goes on at the new speed after Play', async () => {
  const { player, clock } = await setup(tour => {
    tour.steps[0].cues = [{ id: 'first', say: fiveSeconds, pause_after: 0 }];
  });
  player.play();
  await clock.advance(2500);
  player.pause();
  player.setSpeed(2.5);
  await clock.advance(10000);
  assert.equal(player.state().status, 'paused');
  player.play();
  await clock.advance(1000 - 1);
  assert.equal(player.state().status, 'playing');
  await clock.advance(2);
  assert.equal(player.state().status, 'your-turn', 'the 2.5 s left took 1 s at 2.5x');
});

test('a change of speed reaches a form being typed: what is left of its typing and holds goes at the new speed', async () => {
  const { formFillMs } = await import('../../js/architecture-studio/tour-form-timing.mjs');
  const { player, host, clock } = await setup(tour => { tour.steps[0].cues = [{ id: 'first', say: 'a b', pause_after: 0, do: [addOrders] }]; });
  formHost(host, 4);
  player.play();
  await clock.advance(1000);
  player.setSpeed(2);
  // 4 waits of 1 s at 1x: 1 s has passed, 3 are left, now 1.5 s.
  await clock.advance(1500 - 1);
  assert.equal(host.forms[0].ended, 'pending');
  await clock.advance(2);
  assert.equal(host.forms[0].ended, 'done', 'the form finished at the new speed, typed once');
  assert.equal(host.forms.length, 1);
  assert.ok(formFillMs(addOrders.by) > 0);
});

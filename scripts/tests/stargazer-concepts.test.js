// Kite's concept pictures in Stargazer (_data/stargazer_concepts.yml): the data the stage page
// (games/stargazer/concepts.html) poses and Kite's panel plays. Each picture is a short animation on one
// shared track; these tests pin what the panel and the student rely on: timing, a description, a lesson
// link that exists, and numbers that are the game's own.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const yaml = require('js-yaml');

const ROOT = path.resolve(__dirname, '../..');
const { pictures } = yaml.load(fs.readFileSync(path.join(ROOT, '_data/stargazer_concepts.yml'), 'utf8'));
// A picture's `id` is Kite's name for it and may be renamed; its `art` names its drawing and stays.
const byId = Object.fromEntries(pictures.map(picture => [picture.art, picture]));

const design = import('../../js/voidbound/exercises/dead-air-design.mjs');
const measuring = import('../../js/voidbound/measure.mjs');
const exercise = import('../../js/voidbound/exercises/dead-air.mjs');

// The nine pictures of exercise 1, then the five of exercise 2, each in the order the student meets their concepts.
const ORDER = ['scenario', 'views', 'process-control', 'shared-cause', 'redundancy', 'heartbeat', 'trade-off', 'decision-record', 'as-built',
  'filter-pipe', 'filter-order', 'match-wait', 'copies-general', 'runs-on'];
// The gap between two pictures on the track, in seconds.
const GAP = 2;

test('exercise 1 has its nine pictures and exercise 2 its five, in the order the student meets them, each id once', () => {
  assert.deepEqual(pictures.map(picture => picture.art), ORDER);
  assert.equal(new Set(pictures.map(picture => picture.id)).size, pictures.length);
  for (const { id } of pictures) assert.match(id, /^[a-z][a-z0-9-]*$/, `${id} is safe in a URL`);
});

test('every picture runs 5 to 12 seconds', () => {
  for (const { id, start, end } of pictures) {
    const duration = end - start;
    assert.ok(duration >= 5 && duration <= 12, `${id} runs ${duration} s`);
  }
});

test('the pictures share one track, in order, two seconds apart', () => {
  pictures.slice(1).forEach((picture, i) => {
    assert.equal(picture.start, pictures[i].end + GAP, `${picture.id} starts ${GAP} s after ${pictures[i].id} ends`);
  });
  assert.ok(pictures[0].start >= 0);
});

test('each picture settles inside itself, before it starts to fade', () => {
  // The stage fades a picture out over its last 0.3 s.
  for (const { id, start, end, settle } of pictures) {
    assert.ok(settle > start && settle <= end - 0.4, `${id} settles at ${settle}, inside ${start} to ${end - 0.4}`);
  }
});

test('each picture has named steps from its start, in time order, inside the picture', () => {
  for (const { id, start, end, steps } of pictures) {
    assert.ok(steps.length >= 2, `${id} has steps to step through`);
    assert.equal(steps[0].at, 0, `${id}'s first step starts the picture`);
    steps.slice(1).forEach((step, i) => assert.ok(step.at > steps[i].at, `${id}: ${step.id} after ${steps[i].id}`));
    assert.ok(steps.at(-1).at < end - start, `${id}'s last step starts before it ends`);
    assert.equal(new Set(steps.map(step => step.id)).size, steps.length, `${id}'s step ids are unique`);
    for (const step of steps) {
      // An unquoted comma in a YAML flow mapping silently splits a step's text into a stray key.
      assert.deepEqual(Object.keys(step).sort(), ['at', 'id', 'text'], `${id}/${step.id} has only id, at and text`);
      assert.match(step.text, /\S.*[.!?]$/, `${id}/${step.id} says what moves in a sentence`);
    }
  }
});

test('every picture has a description of one to three sentences', () => {
  for (const { id, description } of pictures) {
    const sentences = description.trim().split(/(?<=[.!?])\s+(?=[A-Z“"])/);
    assert.ok(sentences.length >= 1 && sentences.length <= 3, `${id}: ${sentences.length} sentences`);
    assert.match(description.trim(), /[.!?]$/, `${id}'s description ends a sentence`);
  }
});

test('every picture names the beat after which it may open and its heading', () => {
  for (const { id, opensAfter, heading } of pictures) {
    assert.match(opensAfter, /\S/, `${id} names its beat`);
    assert.match(heading.kind, /\S/);
    assert.match(heading.name, /\S/);
    assert.match(heading.icon, /^[a-zA-Z]+$/);
  }
});

// ------------------------------------------------------------------ the lesson links

/** kramdown's automatic heading id: letters, digits, spaces and hyphens kept, spaces to hyphens, lowercase. */
function headingId(text) {
  return text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
}

/** Every anchor a Markdown page defines: its headings' automatic ids and the ids set by `{: #id }` lines. */
function anchorsOf(markdown) {
  const anchors = new Set();
  for (const line of markdown.split('\n')) {
    // A heading that sets its own id (`## Name {#id}`) has that id instead of the automatic one.
    const own = line.match(/^#{1,6}\s+.*\{#([\w-]+)\}\s*$/);
    const heading = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
    if (own) anchors.add(own[1]);
    else if (heading) anchors.add(headingId(heading[1]));
    for (const [, id] of line.matchAll(/\{:\s*[^}]*#([\w-]+)[^}]*\}/g)) anchors.add(id);
  }
  return anchors;
}

function pageSource(href) {
  const page = href.split('#')[0].replace(/^\//, '').replace(/\.html$/, '');
  return [`${page}.md`, `${page}/index.md`, `${page}.html`].map(file => path.join(ROOT, file)).find(file => fs.existsSync(file));
}

test('every lesson link points at an SE Book page and a heading that exist', () => {
  for (const { id, watch } of pictures) {
    assert.match(watch.href, /^\/SEBook\/[\w/-]+\.html#[\w-]+$/, `${id} links into the SE Book`);
    assert.match(watch.label, /\S/);
    const source = pageSource(watch.href);
    assert.ok(source, `${id}: no page for ${watch.href}`);
    const anchor = watch.href.split('#')[1];
    assert.ok(anchorsOf(fs.readFileSync(source, 'utf8')).has(anchor), `${id}: ${path.relative(ROOT, source)} has no #${anchor}`);
  }
});

test('the anchor reader finds automatic ids and set ids, and nothing else', () => {
  const anchors = anchorsOf('# Trade-offs and Synergies\n### Process Control\n{: #process-control }\n## Elements {#set-here}\ntext #not-an-anchor');
  assert.deepEqual([...anchors].sort(), ['process-control', 'set-here', 'trade-offs-and-synergies']);
});

// ------------------------------------------------------------------ the game's own numbers

test('the scenario picture fills its six parts with the alarm card’s own words', async () => {
  const { deadAir } = await exercise;
  const { card } = deadAir;
  const words = {
    ...Object.fromEntries(card.given.map(part => [part.id, part.text])),
    ...Object.fromEntries(card.parts.filter(part => part.text).map(part => [part.id, part.text])),
    stimulus: card.stimulus.choices.find(choice => choice.correct).label,
  };
  const trim = text => text.replace(/\.$/, '');
  const { parts } = byId.scenario.facts;
  assert.deepEqual(Object.keys(parts).sort(), ['artifact', 'environment', 'measure', 'response', 'source', 'stimulus']);
  for (const [key, text] of Object.entries(parts)) assert.equal(trim(text), trim(words[key]), `${key}`);
});

test('the scenario picture’s limit is the one a run is judged against', async () => {
  const { meetsMeasure } = await measuring;
  const { limitTicks } = byId.scenario.facts;
  assert.equal(meetsMeasure({ longestSilenceTicks: limitTicks }), true);
  assert.equal(meetsMeasure({ longestSilenceTicks: limitTicks + 1 }), false);
});

test('the heartbeat picture uses the game’s heartbeat, timeout and startup, and the run’s own ticks', async () => {
  const { HEARTBEAT, passiveDesign } = await design;
  const { measure } = await measuring;
  const facts = byId.heartbeat.facts;
  assert.equal(facts.heartbeatEvery, HEARTBEAT.intervalMs);
  assert.equal(facts.timeout, HEARTBEAT.timeoutMs);
  assert.equal(facts.startup, HEARTBEAT.startupMs);
  const run = measure(passiveDesign('RailA', 'RailB'), { stimulusId: 'rail-a' });
  const commanded = run.timeline.filter(entry => entry.commanded).map(entry => entry.tick);
  assert.equal(commanded.filter(tick => tick < facts.faultTick).at(-1), facts.lastCommand, 'last command before the cut');
  assert.equal(commanded.find(tick => tick >= facts.faultTick), facts.firstCommand, 'first command after the cut');
  assert.equal(facts.firstCommand - facts.lastCommand, run.longestSilenceTicks, 'the wait the instrument measures');
  // The spare starts a timeout after the last heartbeat and serves a startup later, before the first command.
  const lastBeat = facts.faultTick - facts.heartbeatEvery;
  assert.ok(lastBeat + facts.timeout + facts.startup <= facts.firstCommand);
});

test('the redundancy picture’s waits are the ones the instrument measures for a rail A cut', async () => {
  const { activeDesign, passiveDesign } = await design;
  const { measure } = await measuring;
  const { activeWait, passiveWait, faultTick } = byId.redundancy.facts;
  assert.equal(measure(activeDesign('RailA', 'RailB'), { stimulusId: 'rail-a' }).longestSilenceTicks, activeWait);
  assert.equal(measure(passiveDesign('RailA', 'RailB'), { stimulusId: 'rail-a' }).longestSilenceTicks, passiveWait);
  assert.equal(faultTick, byId.heartbeat.facts.faultTick);
});

test('the trade-off picture’s watts are the measured ones', async () => {
  const { activeDesign, passiveDesign } = await design;
  const { controllerPowerW } = await measuring;
  const facts = byId['trade-off'].facts;
  for (const [name, build] of [['active', activeDesign], ['passive', passiveDesign]]) {
    assert.equal(facts[name].powerW, Math.round(controllerPowerW(build('RailA', 'RailB')) * 10) / 10, `${name} power`);
  }
});

test('the process-control picture’s fans coast as long as the board’s', async () => {
  const { COAST_TICKS } = await import('../../js/voidbound/exercises/dead-air-board-measure.mjs');
  assert.equal(byId['process-control'].facts.coastTicks, COAST_TICKS);
  assert.match(byId['process-control'].description, new RegExp(`coast for\\s+${COAST_TICKS} ticks`));
});

test('the pictures the debrief shows give no warm spare’s wait: the student measured their own, over many moments', () => {
  const choreography = fs.readFileSync(path.join(ROOT, 'js/video-narration/stargazer-concepts.js'), 'utf8');
  assert.doesNotMatch(choreography, /passiveWait\} ticks|waitTicks\}-tick/);
  for (const art of ['redundancy', 'trade-off', 'heartbeat']) {
    const { description, steps } = byId[art];
    for (const text of [description, ...steps.map(step => step.text)]) assert.doesNotMatch(text, /\b(8|10|12|16) ticks\b|-tick wait/, `${art}: ${text}`);
  }
});

// ------------------------------------------------------------------ the drawing reuses the kits

/** The names a kit exports on window (`window.ArchKit = { card, token, ... }`). */
function kitExports(file, global) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const block = source.match(new RegExp(`window\\.${global} = \\{([\\s\\S]*?)\\};`))[1];
  return block.split(',').map(entry => entry.split(':')[0].trim()).filter(name => /^\w+$/.test(name));
}

test('the drawing defines none of the kits’ own pieces again', () => {
  const choreography = fs.readFileSync(path.join(ROOT, 'js/video-narration/stargazer-concepts.js'), 'utf8');
  const kits = [
    ['js/video-narration/wall-kit.js', 'WallKit'], ['js/video-narration/uml-kit.js', 'UmlKit'],
    ['js/video-narration/arch-kit.js', 'ArchKit'], ['js/video-narration/quality-scenarios-kit.js', 'ScenarioKit'],
  ];
  const names = kits.flatMap(([file, global]) => kitExports(file, global));
  assert.ok(names.includes('card') && names.includes('token') && names.includes('figure'), 'the kits’ exports were read');
  for (const name of names) {
    assert.doesNotMatch(choreography, new RegExp(`function ${name}\\s*\\(|(?:const|let) ${name}\\s*=\\s*(?:\\(|function)`), `redefines ${name}`);
  }
});

test('the drawing registers one choreography and draws every picture of the data', () => {
  const choreography = fs.readFileSync(path.join(ROOT, 'js/video-narration/stargazer-concepts.js'), 'utf8');
  assert.match(choreography, /SongChoreographies\['stargazer-concepts'\]\s*=/);
  for (const art of ORDER) assert.match(choreography, new RegExp(`^\\s+(?:'${art}'|${art}): draw`, 'm'), `draws ${art}`);
});

test('the shared cause reaches every part Kite’s line names: both controllers and the watchdog', () => {
  const choreography = fs.readFileSync(path.join(ROOT, 'js/video-narration/stargazer-concepts.js'), 'utf8');
  const drawing = choreography.slice(choreography.indexOf('function drawSharedCause'), choreography.indexOf('function drawRedundancy'));
  for (const part of ['Primary controller', 'Spare controller', 'Watchdog']) assert.ok(drawing.includes(`'${part}'`), part);
});

// ------------------------------------------------------------------ exercise 2's numbers are the game's own

const ex2 = file => import(`../../js/voidbound/exercises/new-instrument-board-${file}.mjs`);

/** The design a student builds for goal 1 by copies: Calibrate B and Measure B on the heat camera, joined by Match. */
async function heatByCopies() {
  const { applyEdit } = await ex2('edits');
  const { boardDesign } = await ex2('design');
  let design = boardDesign({ optical: 'legacy' });
  for (const edit of [{ op: 'add', filter: 'measureB', after: 'heat' }, { op: 'add', filter: 'calibrateB', after: 'heat' }, { op: 'add', filter: 'match', after: 'detect' }]) design = applyEdit(design, edit).design;
  const node = filter => design.nodes.find(item => item.filter === filter).id;
  // A new Match waits for nothing; the student sets the wait (here the third hint's, which holds).
  const { HINT_WINDOW } = await ex2('script');
  const joined = applyEdit(design, { op: 'connect', from: node('measureB'), to: node('match') }).design;
  return applyEdit(joined, { op: 'window', node: node('match'), ms: HINT_WINDOW }).design;
}

test('the order picture counts the burst the chain as found miscounts, as the chain counts it', async () => {
  const { wholeCountReport } = await ex2('understand');
  const { asFound } = await ex2('design');
  const { PRIMES } = await ex2('recordings');
  const counts = wholeCountReport(asFound());
  const wrong = counts.findIndex((count, i) => count !== PRIMES[i]);
  assert.deepEqual({ burst: PRIMES[wrong], counted: counts[wrong] }, byId['filter-order'].facts);
});

test('the Match picture waits as the game’s Match does: a wait that works (the one the third hint sets), the heat camera as late as it is', async () => {
  const { HINT_WINDOW } = await ex2('script');
  const { INSTRUMENTS } = await ex2('recordings');
  assert.deepEqual(byId['match-wait'].facts, { windowMs: HINT_WINDOW, lateMs: INSTRUMENTS.heatLateMs });
});

test('the copies picture costs the laser in Kite’s minutes as the game’s clock does, by copies and with general filters', async () => {
  const { applyEdit, nameOf } = await ex2('edits');
  const { clockFor } = await ex2('judge');
  const copies = await heatByCopies();
  const general = applyEdit(copies, { op: 'general' }).design;
  const cost = design => {
    const clock = clockFor(design, { built: design });
    return { written: clock.nextWritten.map(filter => nameOf(design, filter) ?? filter), minutes: clock.nextEstimate };
  };
  const { facts } = byId['copies-general'];
  assert.equal(cost(copies).minutes, facts.copies.minutes);
  assert.equal(cost(general).minutes, facts.general.minutes);
  assert.equal(cost(copies).written.length, facts.copies.written.length);
  assert.equal(cost(general).written.length, facts.general.written.length);
});

test('the processors picture is the game’s own load: the laser added in general filters, then moved to the spare', async () => {
  const { applyEdit, branchSources } = await ex2('edits');
  const { judge } = await ex2('judge');
  let design = applyEdit(await heatByCopies(), { op: 'general' }).design;
  let previous = 'laser';
  const added = (before, after) => after.nodes.find(node => !before.nodes.some(item => item.id === node.id)).id;
  for (const filter of ['unpackC', 'drop', 'calibrate']) {
    const next = applyEdit(design, { op: 'add', filter, after: previous }).design;
    previous = added(design, next);
    design = next;
  }
  const heatMatch = design.nodes.find(node => node.filter === 'match').id;
  const withMatch = applyEdit(design, { op: 'add', filter: 'match', after: heatMatch }).design;
  const laserMatch = added(design, withMatch);
  design = applyEdit(applyEdit(withMatch, { op: 'window', node: laserMatch, ms: 0 }).design, { op: 'connect', from: previous, to: laserMatch }).design;
  const sources = ['camera', 'heat', 'laser'];
  const before = judge(design, { sources });
  let moved = design;
  for (const [id, branch] of Object.entries(branchSources(design))) {
    if (branch === 'laser' && moved.nodes.some(node => node.id === id && node.filter !== 'match')) moved = applyEdit(moved, { op: 'runs-on', node: id, processor: 2 }).design;
  }
  const after = judge(moved, { sources });
  assert.equal(before.kind, 'not-keeping-up');
  assert.equal(after.kind, 'holds');
  assert.deepEqual(byId['runs-on'].facts, { before: { p1: before.values.load1 }, after: { p1: after.values.load1, p2: after.values.load2 } });
});

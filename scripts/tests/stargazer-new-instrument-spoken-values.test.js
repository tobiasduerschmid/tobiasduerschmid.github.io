// Exercise 2's spoken values (js/voidbound/exercises/new-instrument-board-spoken-values.mjs): every value a spoken line
// names lies in its declared domain, for every design the sweep builds (scripts/stargazer-exercise-2-sweep.mjs), so the
// recordings can hold a piece for each and Kite always says the student's own number. A line names at most two values,
// none of them a list, and every template with a value is reached by some design.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => Promise.all([
  import('../../js/voidbound/exercises/new-instrument-board-spoken-values.mjs'),
  import('../stargazer-exercise-2-sweep.mjs'),
]).then(([table, sweep]) => ({ ...table, ...sweep }));

test('every spoken template names at most two values, each declared with its kind and domain', async () => {
  const { SPOKEN_TEMPLATES, SPOKEN_VALUES } = await load();
  assert.ok(Object.keys(SPOKEN_TEMPLATES).length > 40);
  for (const [id, names] of Object.entries(SPOKEN_TEMPLATES)) {
    assert.ok(names.length <= 2, `${id} names ${names.join(', ')}`);
    for (const name of names) assert.ok(SPOKEN_VALUES[name], `${id}: {${name}} has no domain`);
  }
  for (const [name, domain] of Object.entries(SPOKEN_VALUES)) {
    assert.ok(['integer', 'decimal', 'set'].includes(domain.kind), name);
    if (domain.kind === 'set') assert.ok(domain.values.length > 0, name);
    else assert.ok(Number.isFinite(domain.min) && domain.max >= domain.min, name);
  }
});

test('no crew line carries a value, and every value in a line Kite says or the screen shows is declared', async () => {
  const { SPOKEN_VALUES } = await load();
  const { LINES } = await import('../../js/voidbound/exercises/new-instrument-board-script.mjs');
  const { CREW } = await import('../../js/voidbound/board-crew.mjs');
  for (const line of Object.values(LINES)) {
    const names = [...`${line.text} ${line.more ?? ''}`.matchAll(/\{(\w+)\}/g)].map(match => match[1]);
    if (!names.length) continue;
    // A crew line is one recording with its own mouth timing and face track: it cannot be joined around a value.
    assert.ok(!CREW[line.speaker], `${line.id} (${line.speaker}) carries {${names.join('}, {')}}`);
    if (line.speaker === 'Kite') for (const name of names) assert.ok(SPOKEN_VALUES[name], `${line.id}: {${name}} has no domain`);
  }
});

test('the domain check tells a value in it from one outside it', async () => {
  const { inDomain } = await load();
  assert.equal(inDomain('window', 600), true);
  assert.equal(inDomain('window', 650), false);
  assert.equal(inDomain('minutesLeft', -3), false);
  assert.equal(inDomain('behind', '7.3'), true);
  assert.equal(inDomain('behind', '7.35'), false);
  assert.equal(inDomain('wrongCount', '12, 19 and 23'), false, 'a list is no value');
  assert.equal(inDomain('nothing', 1), false);
});

test('swept over the design space, every spoken line names values in their domains, and every template is reached', { timeout: 300000 }, async () => {
  const { SPOKEN_TEMPLATES, inDomain, sweepSpoken } = await load();
  const heard = sweepSpoken();
  const outside = heard.flatMap(({ id, values, text }) => Object.entries(values).filter(([name, value]) => !inDomain(name, value)).map(([name, value]) => `${id}: {${name}} = “${value}” in “${text}”`));
  assert.deepEqual(outside, []);
  const reached = new Set(heard.map(line => line.id));
  assert.deepEqual(Object.keys(SPOKEN_TEMPLATES).filter(id => !reached.has(id)), [], 'templates no design reaches: remove them or make them reachable');
});

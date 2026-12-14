// The tests of an Architecture Studio exercise step in its print view (_includes/studio-exercise-print.html), as a
// student's copy prints them: a scenario of the given design by its title, a further scenario by its description, and
// the hidden ones only counted. Rendered with Jekyll's Liquid from the first exercise, changed where a case needs it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const root = path.resolve(__dirname, '../..');
const shipped = () => yaml.load(fs.readFileSync(path.join(root, '_data', 'studio_exercises', 'autograder-deadline.yml'), 'utf8'));

/** The print view of `exercise`, as the layout includes it. */
function renderPrint(exercise) {
  return execFileSync('bundle', ['exec', 'ruby', '-e', `
    require 'jekyll'
    require 'json'
    site = Jekyll::Site.new(Jekyll.configuration('quiet' => true, 'disable_disk_cache' => true))
    exercise = JSON.parse(STDIN.read)
    template = Liquid::Template.parse("{% include studio-exercise-print.html exercise=exercise %}")
    puts template.render!({ 'exercise' => exercise }, registers: { site: site })
  `], { cwd: root, input: JSON.stringify(exercise), encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' } });
}

/** What a student's copy prints under Tests in the step titled `title`, as text (the instructor's part left out). */
function printedTests(html, title) {
  const step = html.split('<div class="step">').find(part => part.includes(`<h2 class="step-title">${title}</h2>`));
  assert.ok(step, `a printed step titled ${title}`);
  const tests = step.split('<h3>Tests</h3>')[1]?.split('data-instructor-only')[0];
  assert.ok(tests !== undefined, `step ${title} prints its tests`);
  // Tags go without a trace, as a reader sees the text; the markup's own line breaks separate the items.
  return { html: tests, text: tests.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() };
}

test('a scenario of the given design prints by its title, and a further scenario by its description', () => {
  const { text } = printedTests(renderPrint(shipped()), 'The Last Minute');

  for (const title of ['Status page', 'Receipt', 'Grading']) assert.match(text, new RegExp(`${title} \\(a scenario in Requirements\\)`));
  assert.doesNotMatch(text, /status-page|Scenario receipt/, 'no scenario id');
  assert.match(text, /The last minute: every submission that arrives is graded in time/);
});

test('a step whose tests are all hidden prints no list, and says how many scenarios are checked', () => {
  const exercise = shipped();
  const machine = exercise.steps.find(step => step.key === 'machine');
  machine.tests = machine.tests.map(entry => (entry.scenario ? entry : { ...entry, show: 'hidden' }))
    .filter(entry => !entry.scenario);
  machine.tests.push({ ...machine.tests[0], id: 'still-graded-twice' });

  const { html, text } = printedTests(renderPrint(exercise), 'The Wrong Machine');

  assert.doesNotMatch(html, /<ul/, 'no empty list');
  assert.match(text, /Test my work checks 2 scenarios on your design without listing them\./);
});

test('a step with listed and hidden tests counts the hidden ones after the list', () => {
  const exercise = shipped();
  const last = exercise.steps.find(step => step.key === 'last-minute');
  last.tests.find(entry => entry.id === 'rush-receipt').show = 'hidden';

  const { text } = printedTests(renderPrint(exercise), 'The Last Minute');

  assert.match(text, /1 more scenario is checked without being listed\./);
  assert.doesNotMatch(text, /receipts stay quick/, 'the hidden test is not named');
});

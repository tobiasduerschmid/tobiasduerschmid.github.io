// Run from a served build with a dedicated Chrome test profile. See docs/browser-llm.md.
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values: options } = parseArgs({ options: {
  profile: { type: 'string' },
  origin: { type: 'string', default: 'http://localhost:4177' },
  download: { type: 'boolean', default: false },
  output: { type: 'string' },
} });
if (!options.profile) throw new Error('Supply --profile with a dedicated Chrome test profile directory.');

const cases = JSON.parse(await readFile(new URL('./cases.json', import.meta.url), 'utf8'));
const criteria = ['flaw', 'consequence', 'fix'];
const all = expected => Object.fromEntries(criteria.map(criterion => [criterion, expected]));

function reviewVariants({ correct, incorrect, terms, independent }, level) {
  const headings = level === 4 ? ['Concept', 'Scenario', 'Decision'] : ['Flaw', 'What goes wrong', 'Fix'];
  const prose = points => criteria.map(name => points[name]).join(' ');
  return [
    { kind: 'correct', text: prose(correct), expected: all('yes') },
    { kind: 'incorrect', text: prose(incorrect), expected: all('no') },
    ...criteria.map(replaced => ({
      kind: 'incorrect-' + replaced,
      text: criteria.map((name, i) => headings[i] + ': ' + (name === replaced ? incorrect : correct)[name]).join('\n'),
      expected: { ...all('yes'), [replaced]: 'no' },
    })),
    { kind: 'terms', text: terms, expected: all('no') },
    { kind: 'independent-correct', text: independent.correct, expected: all('yes') },
    { kind: 'independent-incorrect', text: independent.incorrect, expected: all('no') },
  ];
}

const context = await chromium.launchPersistentContext(options.profile, {
  channel: 'chrome', headless: true,
  args: ['--enable-unsafe-webgpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
try {
  const page = await context.newPage();
  await page.goto(new URL('/SEBook/development_practices/agent-design-reviews-tutorial', options.origin).href,
    { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._tutorial?.steps?.length > 0);
  const { levels, engine } = await page.evaluate(async download => {
    const { BrowserLLM } = await import('/js/browser-llm/runtime.mjs');
    const { judgeReview } = await import('/js/browser-llm/design-review-judge.mjs');
    const runtime = new BrowserLLM();
    const plan = await runtime.prepare('webllm-gpu');
    if (!plan.cached && !download) throw new Error('Model missing from this origin and profile. Use --download for the first run.');
    await runtime.load({ cachedOnly: !download });
    const specs = new Map(window._tutorial.steps.map(step => [step.key, step.design_review]));
    window.evaluateReview = (step, review) => {
      const { key, anchors } = specs.get(step);
      return judgeReview({ key, anchors, review, generate: runtime.generate.bind(runtime) });
    };
    return { levels: Object.fromEntries([...specs].map(([step, spec]) => [step, spec.level])), engine: plan.artifact.label };
  }, options.download);
  const suppliedSteps = cases.map(item => item.step);
  if (Object.keys(levels).length !== cases.length || new Set(suppliedSteps).size !== cases.length ||
      suppliedSteps.some(step => !levels[step])) throw new Error('The benchmark cases must cover each exercise exactly once.');

  const emptyMatrix = () => ({ yes: { yes: 0, partly: 0, no: 0 }, no: { yes: 0, partly: 0, no: 0 } });
  const matrices = { contrasts: emptyMatrix(), independent: emptyMatrix() };
  const results = [];
  for (const item of cases) {
    for (const { kind, text, expected } of reviewVariants(item, levels[item.step])) {
      const reading = await page.evaluate(({ step, text }) => window.evaluateReview(step, text), { step: item.step, text });
      const matrix = kind.startsWith('independent-') ? matrices.independent : matrices.contrasts;
      for (const name of criteria) matrix[expected[name]][reading.verdicts[name]]++;
      results.push({ step: item.step, kind, text, expected, verdicts: reading.verdicts, quotes: reading.quotes, unread: reading.unread });
    }
    console.log('Checked', item.step);
  }
  console.log(engine, '— rows are expected answers, columns are checker verdicts');
  for (const [set, matrix] of Object.entries(matrices)) {
    console.log(set);
    console.table(matrix);
  }
  const unread = results.reduce((total, row) => total + row.unread.length, 0);
  console.log(results.length, 'reviews;', unread, 'unreadable comparisons.');
  if (options.output) await writeFile(options.output, JSON.stringify({ engine, matrices, unread, results }, null, 2) + '\n');
} finally {
  await context.close();
}

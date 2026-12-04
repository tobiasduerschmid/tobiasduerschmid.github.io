const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');
const cases = require('../tools/design-review/cases.json');

const tutorial = YAML.parse(fs.readFileSync(path.join(__dirname, '../../_data/tutorials/agent-design-reviews.yml'), 'utf8'));
const specs = new Map(tutorial.steps.map(step => [step.key, step.design_review]));
const judge = () => import('../../js/browser-llm/design-review-judge.mjs');
const criteria = ['flaw', 'consequence', 'fix'];
const passage = (text, labeled = true) => ({ text, quote: text, labeled });

test('decisive authored readings agree with independent correct and incorrect claims across every exercise', async () => {
  const { readReviewEvidence } = await import('../../js/browser-llm/design-review-evidence.mjs');
  assert.deepEqual(cases.map(item => item.step).sort(), [...specs.keys()].sort());
  for (const item of cases) {
    const { key } = specs.get(item.step);
    for (const [claims, expected] of [[item.correct, 'yes'], [item.incorrect, 'no']]) {
      const matched = [];
      for (const name of criteria) {
        const reading = readReviewEvidence(key.evidence[name], name, [passage(claims[name])]);
        if (reading) {
          assert.equal(reading.verdict, expected, item.step + ' ' + name + ': ' + claims[name]);
          assert.equal(reading.quote, claims[name]);
          matched.push(name);
        }
      }
      assert.ok(matched.length, item.step + ' recognizes at least one ' + expected + ' point directly');
    }
    const terms = await (await judge()).judgeReview({
      key, review: item.terms, generate: () => assert.fail('A list states no claims'),
    });
    assert.deepEqual(terms.verdicts, { flaw: 'no', consequence: 'no', fix: 'no' }, item.step);
  }
});

test('a refusal, a reported claim, and a question leave a possible diagnosis open to comparison', async () => {
  const { readReviewEvidence } = await import('../../js/browser-llm/design-review-evidence.mjs');
  const rule = specs.get('food-truck-payments').key.evidence.flaw;
  for (const text of ['Does the interface expose Stripe?', 'PaymentGateway does not expose Stripe.',
    'The agent claims the interface exposes Stripe.', 'It is false that the public contract exposes a vendor.']) {
    assert.equal(readReviewEvidence(rule, 'flaw', [passage(text)]), null, text);
  }
});

test('a particular counterclaim overrides a surface match, while two opposing assertions remain partial', async () => {
  const { readReviewEvidence } = await import('../../js/browser-llm/design-review-evidence.mjs');
  const rule = specs.get('study-room-booking').key.evidence.consequence;
  const denied = 'The two students cannot both receive a booking confirmation.';
  const asserted = 'Both requests can book the same room at noon.';
  assert.equal(readReviewEvidence(rule, 'consequence', [passage(denied)]).verdict, 'no');
  assert.deepEqual(readReviewEvidence(rule, 'consequence', [passage(asserted), passage(denied)]),
    { verdict: 'partly', quote: asserted + ' ' + denied });
});

test('a fix needs its own evidence, including each distinct observation in a compound rubric', async () => {
  const { readReviewEvidence } = await import('../../js/browser-llm/design-review-evidence.mjs');
  const rule = specs.get('bruin-monopoly-views').key.evidence.fix;
  const suggestion = 'Have the views subscribe to balance-change events.';
  const observation = 'The reviewers measured latency on the last visible screen.';
  const timing = 'Measure latency from the tap to the last visible screen.';
  assert.equal(readReviewEvidence(rule, 'fix', [passage(observation, false), passage(suggestion, false)]), null);
  assert.deepEqual(readReviewEvidence(rule, 'fix', [passage(suggestion, false), passage(timing, false)]),
    { verdict: 'yes', quote: suggestion + ' ' + timing });
});

test('an unfamiliar claim reaches semantic comparison and retains the learner’s original words', async () => {
  const { judgeReview } = await judge();
  const { key } = specs.get('food-truck-payments');
  const claim = 'Our next processor would send the team back to the drawing board.';
  const review = 'Flaw: PaymentGateway leaks Stripe types.\nWhat goes wrong: ' + claim + '\nFix:';
  const generate = async messages => {
    assert.ok(messages.at(-1).content.includes(claim));
    assert.ok(messages.at(-1).content.endsWith('about what goes wrong?'));
    return { text: 'PARTLY' };
  };
  const result = await judgeReview({ key, review, generate });
  assert.deepEqual(result.verdicts, { flaw: 'yes', consequence: 'partly', fix: 'no' });
  assert.equal(result.quotes.consequence, 'What goes wrong: ' + claim);
});

test('a misplaced proposal is compared as a fix even when the learner writes it first', async () => {
  const { judgeReview } = await judge();
  const { key } = specs.get('study-room-booking');
  const proposal = 'I would add a more prominent confirmation badge.';
  const context = 'A desk clerk and a student visit the same room listing at noon.';
  const outcome = 'They each leave expecting exclusive use of it.';
  const review = [proposal, context, outcome].join(' ');
  const generate = async messages => {
    const prompt = messages.at(-1).content;
    if (prompt.startsWith('Student comment:')) return { text: 'FLAW: 2\nOUTCOME: 1\nFIX: 2' };
    return { text: 'NO' };
  };
  const result = await judgeReview({ key, review, generate });
  assert.equal(result.quotes.fix, proposal);
  assert.equal(result.verdicts.fix, 'no');
  assert.ok(result.quotes.consequence.includes(outcome));
  assert.ok(!result.quotes.consequence.includes(proposal));
});

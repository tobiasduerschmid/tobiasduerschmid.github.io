// Content checks for the design reviews in _data/tutorials/agent-design-reviews.yml.
// They pin what the review widget and the local model's prompts rely on:
// every field the code reads exists, the key fits the prompt limits, every
// pattern compiles, and the anchors name elements that the diagrams draw and
// that the key itself names.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const tutorial = YAML.parse(fs.readFileSync(path.join(__dirname, '../../_data/tutorials/agent-design-reviews.yml'), 'utf8'));
const reviews = tutorial.steps.map((step, index) => ({ step, index, review: step.design_review })).filter(entry => entry.review);
const judge = () => import('../../js/browser-llm/design-review-judge.mjs');
const DIAGRAM_TYPES = new Set(['class', 'sequence', 'component', 'state']);
const label = entry => 'step ' + (entry.index + 1) + ' (' + entry.step.key + ')';

function patterns(list) {
  return (list || []).map(source => new RegExp(source, 'i'));
}

// The difficulty ladder (design_review.level). Each level removes support:
// 1 names the concept and gives its review question, 2 gives only the
// scenario, 3 and 4 have the learner write the scenario, and 4 shows two
// diagrams to decide between.
const MIN_WORDS = { 1: 3, 2: 35, 3: 40, 4: 45 };
const WRITES_SCENARIO = /\*\*You write (it\.|the scenario:)\*\*/;

test('every step is a design review with a stable key, a level, and a knowledge check', () => {
  assert.equal(tutorial.backend, 'none');
  assert.equal(reviews.length, tutorial.steps.length);
  assert.ok(fs.existsSync(path.join(__dirname, '../../_includes', tutorial.instructions_footer_include)), 'the review-question reference exists');
  const keys = new Set();
  tutorial.steps.forEach((step, index) => {
    assert.match(step.title, new RegExp('^Review ' + (index + 1) + ': [A-Z]'), 'title is numbered');
    assert.ok(step.key && !keys.has(step.key), 'unique step key');
    keys.add(step.key);
    assert.match(step.instructions, /^### Why this matters\n/);
    assert.match(step.instructions, /### 🎯 You will learn to\n/);
    const level = step.design_review.level;
    assert.ok(Object.hasOwn(MIN_WORDS, level), 'step ' + (index + 1) + ' has a level from 1 to 4');
    assert.match(step.instructions, new RegExp('\\*\\*Level ' + level + ' of 4:\\*\\*'), 'step ' + (index + 1) + ' tells the learner its level');
    assert.equal(step.quiz.title, 'Step ' + (index + 1) + ' — Knowledge Check');
    assert.equal(step.quiz.min_score, 0.8);
    assert.ok(step.quiz.questions.length >= 3, 'at least three knowledge-check questions');
  });
});

test('the reviews get harder: levels never go down, and each level removes support', () => {
  let previous = 1;
  for (const entry of reviews) {
    const { step, review } = entry;
    const level = review.level;
    assert.ok(level >= previous, label(entry) + ' is not easier than the review before it');
    previous = level;
    const asksReviewQuestion = /\*\*Review question:\*\* [^\n]+\?/.test(step.instructions);
    if (level === 1) {
      assert.match(step.title, /^Review \d+: [A-Z][^—]+ — [A-Z]/, label(entry) + ' names its concept, then the system');
      assert.ok(asksReviewQuestion, label(entry) + ' gives its concept\'s review question');
    } else {
      // From level 2 on, finding the concept is the exercise.
      assert.match(step.title, /^Review \d+: Your Agent's [A-Z]/, label(entry) + ' names only the system');
      assert.ok(!asksReviewQuestion, label(entry) + ' does not give a review question');
    }
    assert.equal(WRITES_SCENARIO.test(review.given), level >= 3, label(entry) + (level >= 3 ? ' has the learner write the scenario' : ' gives the scenario'));
    if (level === 4) {
      assert.ok(review.diagrams.length >= 2, label(entry) + ' has multiple views or proposals to evaluate');
      for (const criterion of ['flaw', 'consequence', 'fix']) {
        assert.ok(review.self_check?.[criterion]?.trim(), label(entry) + ' has a case-specific self-check for ' + criterion);
      }
    }
    assert.ok(review.min_words >= MIN_WORDS[level], label(entry) + ' asks for at least ' + MIN_WORDS[level] + ' words');
    // Every comment box starts with the headings of its parts: the local
    // model's check sorts a comment by them. Only level 1 may prefill prose.
    const prefilled = String(review.scaffold || '').split('\n').filter(line => line.trim());
    assert.ok(prefilled.length >= 3, label(entry) + ' prefills the headings of its parts');
    if (level > 1) {
      for (const line of prefilled) assert.match(line, /^[A-Z][A-Za-z ]*:$/, label(entry) + ' prefills headings only, not "' + line + '"');
    }
  }
  assert.deepEqual([...new Set(reviews.map(entry => entry.review.level))], [1, 2, 3, 4], 'every level is used');
});

test('every review has the case, the diagrams, the key, and the lesson the widget shows', () => {
  for (const entry of reviews) {
    const r = entry.review;
    for (const field of ['request', 'story', 'reply', 'given']) assert.ok(String(r[field] || '').trim(), label(entry) + ' has ' + field);
    assert.ok(Array.isArray(r.acceptance_criteria) && r.acceptance_criteria.length, label(entry) + ' has acceptance criteria');
    assert.ok(Array.isArray(r.diagrams) && r.diagrams.length >= 1, label(entry) + ' has diagrams');
    for (const diagram of [...r.diagrams, r.annotated, r.fixed].filter(Boolean)) {
      assert.ok(DIAGRAM_TYPES.has(diagram.type), label(entry) + ' uses a taught diagram type, not ' + diagram.type);
      assert.match(diagram.source, /^@startuml\n[\s\S]*@enduml\s*$/, label(entry) + ' diagram source is complete');
      assert.ok(diagram.label, label(entry) + ' diagram has a tab label');
    }
    for (const field of ['principle', 'definition', 'ask', 'flaw', 'fix']) assert.ok(r.lesson && r.lesson[field], label(entry) + ' lesson has ' + field);
    assert.match(r.lesson.ask, /^\*\*Ask:\*\*/, label(entry) + ' lesson question uses the lecture format');
    for (const criterion of ['flaw', 'consequence', 'fix']) {
      assert.ok(Array.isArray(r.coach[criterion]) && r.coach[criterion].length >= 2, label(entry) + ' coaches ' + criterion);
    }
  }
});

test('every case stays short enough to read before writing', () => {
  // Words a student reads before writing: the request, the story and its
  // criteria, the agent's reply, and the Given (code blocks excluded).
  const words = text => String(text || '').replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(word => /[A-Za-z0-9]/.test(word)).length;
  for (const entry of reviews) {
    const r = entry.review;
    const read = [r.request, r.story, ...r.acceptance_criteria, r.reply, r.given].map(words).reduce((sum, count) => sum + count, 0);
    assert.ok(read <= 190, label(entry) + ' case has ' + read + ' words; keep it at most 190');
  }
});

test('every key fits the model prompt limits for all three comparisons', async () => {
  const { comparisonMessages, REVIEW_CRITERIA } = await judge();
  for (const entry of reviews) {
    const claim = [entry.review.key.flaw, entry.review.key.consequence].join(' ').slice(0, 880);
    for (const criterion of REVIEW_CRITERIA) {
      assert.doesNotThrow(() => comparisonMessages({ criterion, key: entry.review.key, claim }), label(entry) + ' ' + criterion);
    }
  }
});

test('every pattern compiles, and the anchors name elements the diagrams draw', () => {
  for (const entry of reviews) {
    const r = entry.review;
    const drawn = r.diagrams.map(diagram => diagram.source).join('\n');
    for (const claim of r.wrong_claims || []) {
      assert.ok(claim.note, label(entry) + ' wrong claim has a note');
      patterns(claim.patterns);
    }
    assert.ok(r.anchors.length >= 1, label(entry) + ' has anchors');
    for (const anchor of r.anchors) {
      assert.ok(anchor.label, label(entry) + ' anchor has a label');
      assert.match(drawn, new RegExp(anchor.pattern, 'i'), label(entry) + ' anchor ' + anchor.label + ' appears in a diagram');
    }
  }
});

test('every evidence rule has nonempty alternatives for each required observation', () => {
  for (const entry of reviews) {
    const evidence = entry.review.key.evidence;
    assert.deepEqual(Object.keys(evidence).sort(), ['consequence', 'fix', 'flaw'], label(entry));
    for (const [name, rule] of Object.entries(evidence)) {
      const context = label(entry) + ' ' + name;
      assert.ok(Array.isArray(rule.required) && rule.required.length, context);
      for (const group of [...rule.required, rule.contrary]) {
        assert.ok(Array.isArray(group) && group.length, context);
        for (const pattern of group) {
          assert.equal(typeof pattern, 'string', context);
          assert.doesNotMatch('', new RegExp(pattern), context + ' cannot match empty text');
        }
      }
    }
  }
});

test('the key names a diagram element, and no review carries the retired signal patterns', () => {
  for (const entry of reviews) {
    const r = entry.review;
    // A comment is "Convincing" only if it names an anchored element, so the key must be able to.
    assert.ok(r.anchors.some(anchor => new RegExp(anchor.pattern, 'i').test(r.key.flaw)), label(entry) + ' key names an anchored element');
    // The retired signal count used to veto a correct paraphrase missing those terms.
    assert.equal(r.signals, undefined, label(entry) + ' has no signals');
  }
});

test('a scaffold leaves the learner\'s minimum word count to write', () => {
  const Core = require('../../js/tutorial-design-review-core.js');
  for (const entry of reviews.filter(item => item.review.scaffold)) {
    assert.equal(Core.ownWordCount(entry.review, entry.review.scaffold), 0, label(entry));
    assert.equal(Core.canCompare(entry.review, entry.review.scaffold), false, label(entry));
  }
});

test('a one-sentence diagnosis opens the first comparison, with or without the scaffold', () => {
  const Core = require('../../js/tutorial-design-review-core.js');
  const first = reviews[0].review;
  for (const answer of first.key.accept_flaws) {
    assert.ok(Core.canCompare(first, answer), answer);
    assert.ok(Core.canCompare(first, first.scaffold.replace('Flaw:', 'Flaw: ' + answer)), answer);
  }
  assert.equal(Core.canCompare(first, first.previous_scaffold), false);
});

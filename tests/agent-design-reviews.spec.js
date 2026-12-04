// @ts-check
// The design-review exercise (design_review steps) in the agent design
// reviews tutorial. The local model is replaced only at its inference
// boundary (runtime.generate), so prompts, parsing, the sorting of the comment
// into its parts, ratings, and the separate coaching turn all run as in
// production.
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const { test, expect } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');

const URL = '/SEBook/development_practices/agent-design-reviews-tutorial';
const STEPS = YAML.parse(fs.readFileSync(path.join(__dirname, '../_data/tutorials/agent-design-reviews.yml'), 'utf8')).steps;
const WHAT_GOES_WRONG = 'Adding BruinPay changes the PaymentGateway interface plus OrderService, RewardsService and Order, ' +
  'because each names StripeCard or StripeCharge.';
const FIX = 'declare charge with our own PaymentMethod and Receipt types and translate inside StripeGateway.';
const OWN_WORDS = WHAT_GOES_WRONG + ' Fix: ' + FIX;
const COACHING = 'Which classes need editing before BruinPay works?';
// A comment without the part labels (Flaw:, What goes wrong:, Fix:) that the
// prefilled comment has, so the assistant has to sort its sentences itself.
const UNLABELED = 'PaymentGateway takes a StripeCard and returns a StripeCharge, so Stripe leaks into the classes that use it. ' +
  'Nothing much goes wrong. No change is needed.';

async function open(page, step = STEPS[0]) {
  await page.goto(step === STEPS[0] ? URL : URL + '#' + step.key);
  await expect(page.getByRole('heading', { name: step.title, exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('textbox', { name: 'Review comment' })).toBeVisible();
}

function comment(page) {
  return page.getByRole('textbox', { name: 'Review comment' });
}

async function appendToComment(page, text) {
  const box = comment(page);
  await box.fill((await box.inputValue()).trimEnd() + ' ' + text);
}

/**
 * Pretend the model is downloaded and answer from a script:
 * replies[criterion] is the model's raw text when it compares that part of
 * the comment with the key, and replies.sorting when it is asked to sort the
 * numbered sentences of a comment without part labels.
 */
async function stubModel(page, replies) {
  await page.waitForFunction(() => window._tutorial && window._tutorial.llmAddon);
  await page.evaluate(async scripted => {
    const addon = window._tutorial.llmAddon;
    const questions = { 'about the design flaw?': 'flaw', 'about what goes wrong?': 'consequence', 'about the fix?': 'fix' };
    window.__reviewPrompts = [];
    addon.runtime.generate = async (messages, {signal}) => {
      const user = messages.at(-1).content;
      window.__reviewPrompts.push(user);
      if (user.startsWith('Student comment:\n[1] ')) return { text: scripted.sorting, finishReason: 'stop' };
      const question = Object.entries(questions).find(([text]) => user.endsWith(text));
      if (question) return { text: scripted[question[1]], finishReason: 'stop' };
      if (scripted.coachingPending) return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), {once: true});
      });
      if (scripted.coachingError) throw new Error('Coaching engine unavailable');
      return { text: scripted.coaching, finishReason: scripted.coachingFinishReason || 'stop' };
    };
    // prepare() runs again after a check; keep the stub's "downloaded" state,
    // and let no device check still in flight overwrite it.
    addon.prepareRequest = (addon.prepareRequest || 0) + 1;
    addon.prepare = async () => { addon.plan = { cached: true, canLoad: true }; addon.unavailable = ''; addon.refresh(); };
    await addon.prepare();
  }, {coaching: COACHING, ...replies});
}

test.describe('design review steps', () => {
  test('a review step shows only the agent\'s diagram, and Next waits for the comparison', async ({ page }) => {
    await open(page);
    const pane = page.getByRole('region', { name: 'Diagram', exact: true });
    await expect(pane.getByRole('region', { name: /UML class diagram/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Editor/ })).toBeHidden();
    await expect(page.getByRole('button', { name: /Code beside diagram/ })).toBeHidden();
    await expect(comment(page)).toHaveValue(/^Flaw: PaymentGateway is meant to hide/);
    await expect(page.getByRole('button', { name: 'Compare with the expert review' })).toBeDisabled();
    await expect(page.getByText('Write your review and compare it with the expert review to continue')).toBeVisible();
  });

  test('comparing needs the minimum number of the learner\'s own words, then reveals the lesson and unlocks Next', async ({ page }) => {
    await open(page);
    const compare = page.getByRole('button', { name: 'Compare with the expert review' });
    const words = OWN_WORDS.split(' ');
    // The scaffold's words do not count; 24 of the learner's own words are one short.
    await appendToComment(page, words.slice(0, 24).join(' '));
    await expect(compare).toBeDisabled();
    await expect(page.getByText('24 of 25 words of your own written', { exact: false })).toBeVisible();
    await appendToComment(page, words.slice(24).join(' '));
    await expect(compare).toBeEnabled();
    await compare.click();
    await expect(page.getByRole('heading', { name: 'Lesson learned: Hide What Is Likely to Change' })).toBeFocused();
    await expect(page.getByRole('region', { name: 'Lesson learned: Hide What Is Likely to Change', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'The flaw, annotated' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'The fixed design' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Next/ })).toBeEnabled();
  });

  test('a model check shows the passages it compared and offers coaching before the expert review', async ({ page }) => {
    await open(page);
    await appendToComment(page, 'What goes wrong: it will be bad for students. Fix: maybe refactor it.');
    await stubModel(page, { flaw: 'YES', consequence: 'NO', fix: 'PARTLY' });
    const check = page.getByRole('button', { name: 'Check my review' });
    await expect(check).toBeEnabled();
    await check.click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByRole('heading', { name: 'The review assistant’s reading' })).toBeFocused();
    for (const match of ['Possible match', 'Possible partial match', 'No match identified']) {
      await expect(reading.getByText(match, { exact: true })).toBeVisible();
    }
    await expect(reading.getByText(/What goes wrong: it will be bad for students\./)).toBeVisible();
    await expect(reading.getByText(/Fix: maybe refactor it\./)).toBeVisible();
    await expect(reading).toContainText(STEPS[0].design_review.coach.consequence[0]);
    await expect(reading).toContainText('Propose a change to the interface itself');
    await expect(reading).toContainText(COACHING);
    await expect(page.getByRole('region', {name: 'Review assistant', exact: true}))
      .toContainText('Review check finished. Read the feedback above.');
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
    await auditInteractiveState(page, 'design review with Socratic feedback', { include: '.tutorial-design-review' });

    // A second check supplies the coach with the next authored hint.
    await check.click();
    await expect(check).toBeEnabled();

    // The comment labels its parts, so each check asks three comparisons and one coaching question.
    const prompts = await page.evaluate(() => window.__reviewPrompts);
    expect(prompts).toHaveLength(8);
    const [flaw, consequence, fix, coaching] = prompts;
    for (const prompt of [consequence, coaching]) expect(prompt).toContain('What goes wrong: it will be bad for students.');
    // A comparison carries the key's point and only the learner's sentences for that part.
    expect(flaw).toContain(STEPS[0].design_review.key.flaw);
    expect(flaw).toContain('its operations take a StripeCard and return a StripeCharge');
    expect(flaw).not.toContain('maybe refactor it');
    expect(fix).toContain('maybe refactor it');
    expect(prompts.some(prompt => prompt.includes('Lesson learned'))).toBe(false);
    expect(coaching).toContain(STEPS[0].design_review.coach.consequence[0]);
    expect(prompts[7]).toContain(STEPS[0].design_review.coach.consequence[1]);
    expect(coaching).not.toContain(STEPS[0].design_review.key.fix);
  });

  test('a check that matches all three parts shows the learner’s evidence without a follow-up model call', async ({ page }) => {
    await open(page);
    // Each part goes under its own heading, after the prefilled flaw sentence.
    const flaw = (await comment(page).inputValue()).split('\n')[0];
    await comment(page).fill(flaw + '\nWhat goes wrong: ' + WHAT_GOES_WRONG + '\nFix: ' + FIX);
    await stubModel(page, { flaw: 'YES', consequence: 'YES', fix: 'YES' });
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByText('Possible match', { exact: true })).toHaveCount(3);
    await expect(reading.getByText(/Fix: declare charge with our own PaymentMethod/)).toBeVisible();
    await expect(reading).not.toContainText('Feedback for your next revision');
    // Three comparisons; no sorting question for a labeled comment, and no coaching question.
    expect(await page.evaluate(() => window.__reviewPrompts.length)).toBe(3);
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
  });

  for (const failure of ['coachingError', 'coachingFinishReason', 'coaching']) {
    test(`an incomplete check keeps its evidence and course hints when coaching fails (${failure})`, async ({ page }) => {
      await open(page);
      await appendToComment(page, 'What goes wrong: bad for students. Fix: refactor it.');
      await stubModel(page, {
        flaw: 'YES',
        consequence: 'NO',
        fix: 'NO',
        [failure]: failure === 'coachingError' ? true : failure === 'coachingFinishReason' ? 'length' :
          'Consequence: If the BruinPayGateway does not return a BruinPayCharge, it will not be compatible with the classes that expect a StripeCharge.',
      });
      await page.getByRole('button', { name: 'Check my review' }).click();
      const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
      await expect(reading.getByText('Possible match', { exact: true })).toBeVisible();
      await expect(reading.getByText(/Fix: refactor it\./)).toBeVisible();
      const explanation = {coachingError: 'The follow-up feedback is unavailable',
        coachingFinishReason: 'The follow-up feedback stopped before it finished',
        coaching: 'The assistant’s follow-up was not usable'};
      await expect(reading).toContainText(explanation[failure]);
      await expect(reading).not.toContainText('BruinPayCharge');
      await expect(reading).toContainText(STEPS[0].design_review.coach.consequence[0]);
      await expect(reading).not.toContainText(COACHING);
      await expect(page.getByRole('button', { name: 'Check my review' })).toBeEnabled();
    });
  }

  test('editing during coaching cancels the response and keeps the revised comment', async ({ page }) => {
    await open(page);
    await stubModel(page, {flaw: 'NO', consequence: 'NO', fix: 'NO', coachingPending: true});
    await page.getByRole('button', { name: 'Check my review' }).click();
    await expect(page.getByRole('region', { name: 'Design review', exact: true }).getByRole('status'))
      .toHaveText('Preparing a question for your next revision…');
    await comment(page).fill(OWN_WORDS);
    await expect(page.getByRole('region', { name: 'Design review', exact: true }).getByRole('status'))
      .toHaveText('Check cancelled. Your comment is unchanged.');
    await expect(comment(page)).toHaveValue(OWN_WORDS);
    await expect(page.getByRole('region', { name: 'The review assistant’s reading' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Check my review' })).toBeEnabled();
  });

  test('model feedback is displayed as text, including literal markup', async ({ page }) => {
    await open(page);
    const feedback = 'How does <img src=x onerror=alert(1)> affect the result?';
    await stubModel(page, {flaw: 'NO', consequence: 'NO', fix: 'NO', coaching: feedback});
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading).toContainText(feedback);
    await expect(reading.getByRole('img')).toHaveCount(0);
  });

  test('an unlabeled comment shows which parts have no matching passage', async ({ page }) => {
    await open(page);
    await comment(page).fill(UNLABELED);
    // Only the flaw is found; a model that would answer YES to anything is not asked about the rest.
    await stubModel(page, { sorting: 'FLAW: 1\nOUTCOME: NONE\nFIX: NONE', flaw: 'YES', consequence: 'YES', fix: 'YES' });
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByText('No match identified', { exact: true })).toHaveCount(2);
    await expect(reading.getByText('Possible match', { exact: true })).toBeVisible();
    // One sorting question, one comparison (the flaw), and one coaching question.
    const prompts = await page.evaluate(() => window.__reviewPrompts);
    expect(prompts).toHaveLength(3);
    expect(prompts[0]).toContain('[3] No change is needed.');
    expect(prompts[1]).not.toContain('No change is needed.');
  });

  test('an unreadable model reply leaves its attempted comparison open to the learner', async ({ page }) => {
    await open(page);
    const flaw = (await comment(page).inputValue()).split('\n')[0];
    const draft = flaw + '\nWhat goes wrong: ' + WHAT_GOES_WRONG + '\nFix: ' + FIX;
    await comment(page).fill(draft);
    await stubModel(page, { flaw: 'YES', consequence: 'I cannot tell.', fix: 'YES' });
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByText('Unable to compare', { exact: true })).toBeVisible();
    await expect(reading.getByText(/What goes wrong: Adding BruinPay changes/)).toBeVisible();
    await expect(reading.getByText('No match identified', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Compare with the expert review' }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await page.getByRole('button', { name: 'Revisit my comment' }).click();
    await expect(comment(page)).toBeFocused();
    await expect(comment(page)).toHaveValue(draft);
  });

  test('without a downloaded model, a learner can take one hint at a time before opening the expert review', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('button', { name: 'Check my review' })).toBeDisabled();
    const [firstHint, secondHint] = STEPS[0].design_review.coach.flaw;
    await page.getByText('Hints for this review', { exact: true }).click();
    await page.getByText('The flaw', { exact: true }).click();
    await expect(page.getByText(firstHint, { exact: true })).toBeVisible();
    await expect(page.getByText(secondHint, { exact: true })).toBeHidden();
    await page.getByText('Next hint', { exact: true }).filter({ visible: true }).click();
    await expect(page.getByText(secondHint, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Compare with the expert review' })).toBeDisabled();
    await appendToComment(page, OWN_WORDS);
    await page.getByRole('button', { name: 'Compare with the expert review' }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
  });

  test('the Monopoly review separates evidence about screen dependencies from evidence about elapsed time', async ({ page }) => {
    const step = STEPS.find(step => step.key === 'bruin-monopoly-views');
    await open(page, step);
    await comment(page).fill(
      'The sequence shows each redraw, but it cannot tell us when the last phone actually displays the balance. ' +
      'Measure from the tap to the last visible update. The class diagram shows that Game names its screens. ' +
      'Adding a spectator view would change Game. Let each screen subscribe so the rules can stay independent.'
    );
    await page.getByRole('button', { name: 'Compare with the expert review' }).click();
    const lesson = page.getByRole('region', { name: /Lesson learned/ });
    await expect(lesson).toContainText(/deadline is unverified/i);
    const checks = step.design_review.self_check;
    for (const label of Object.values(checks)) {
      await expect(lesson.getByRole('checkbox', { name: label, exact: true })).toBeVisible();
    }
    const timingCheck = lesson.getByRole('checkbox', { name: checks.flaw, exact: true });
    await timingCheck.check();
    await page.reload();
    await expect(timingCheck).toBeChecked({ timeout: 60000 });
  });

  test('the chat reviewer can approve the proposal and revisit it when delivery must be confirmed', async ({ page }) => {
    const step = STEPS.find(step => step.key === 'study-group-chat');
    await open(page, step);
    await expect(comment(page)).not.toHaveValue(/^Flaw:/m);
    await expect(page.getByRole('region', { name: "The agent's reply" })).toContainText('I recommend Design B');
    await comment(page).fill(
      'I would approve Design B for the study group. Both first loads (0.5 and 4 seconds) fit the five-second limit. ' +
      'Design A waits 0.5 seconds for a response on each send. Design B calls showMessage locally and takes only 0.05 seconds. ' +
      'If a pending message stopped counting, I would ask for measured confirmation times.'
    );
    await page.getByRole('button', { name: 'Compare with the expert review' }).click();
    const lesson = page.getByRole('region', { name: /Lesson learned/ });
    await expect(lesson).toContainText(/approve the recommendation/i);
    for (const label of Object.values(step.design_review.self_check)) {
      await expect(lesson.getByRole('checkbox', { name: label, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: /^Next →$/ }).click();
    await expect(page.getByRole('heading', { name: step.quiz.title })).toBeVisible();
    const answer = page.getByRole('radio', { name: /Neither design meets the confirmed-send deadline/i });
    // Other questions can precede the changed requirement in the shuffled quiz.
    for (let question = 1; question < step.quiz.questions.length; question++) {
      if (await answer.isVisible()) break;
      await page.getByRole('radio').first().click();
      await page.getByRole('button', { name: 'Next Question', exact: true }).click();
    }
    const answerLetter = await answer.getByText(/^[A-Z]$/).innerText();
    await answer.click();
    await expect(page.getByText('Correct Answer: ' + answerLetter, { exact: true }).filter({ visible: true })).toBeVisible();
  });

  test('the comment and the comparison survive a reload, and Reset Step clears them after confirming', async ({ page }) => {
    await open(page);
    await appendToComment(page, OWN_WORDS);
    await page.getByRole('button', { name: 'Compare with the expert review' }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();

    await page.reload();
    await expect(comment(page)).toHaveValue(new RegExp(OWN_WORDS.slice(-40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), { timeout: 60000 });
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Next/ })).toBeEnabled();

    await page.getByRole('link', { name: /Reset Current Step/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Reset the current step?' });
    await expect(dialog).toContainText('your review comment');
    await dialog.getByRole('button', { name: 'Reset step' }).click();
    await expect(comment(page)).toHaveValue(/^Flaw: PaymentGateway is meant to hide/);
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
    await expect(page.getByText('Write your review and compare it with the expert review to continue')).toBeVisible();
  });

  test('older reviews keep their work and only retain self-checks for statements the learner saw', async ({ page }) => {
    const storageKey = 'tutorial-progress-agent-design-reviews';
    const chat = STEPS.find(step => step.key === 'study-group-chat');
    const saved = {
      v: 1,
      passed: true,
      draft: 'My revised review of the original proposals.',
      revealedDraft: 'The comment I originally compared with the expert.',
      selfCheck: { flaw: true, consequence: true, fix: true },
      checks: [{
        verdicts: { flaw: 'yes', consequence: 'partly', fix: 'no' },
        ratings: { correctness: 'close', convincingness: 'partly' },
        anchors: ['showMessage(text)'],
      }],
    };
    // Seed the previous published save format, with one ordinary case and one revised capstone.
    const progress = {
      progressVersion: 1, stepKeys: STEPS.map(step => step.key), step: STEPS.indexOf(chat),
      files: {}, designReviews: { ['key:' + chat.key]: saved, ['key:' + STEPS[0].key]: saved },
    };
    await page.goto('/');
    await page.evaluate(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: storageKey, value: progress});
    await open(page, chat);
    await expect(comment(page)).toHaveValue(saved.draft);
    const lesson = page.getByRole('region', { name: /Lesson learned/ });
    await expect(lesson).toBeVisible();
    const checks = Object.values(chat.design_review.self_check);
    for (const label of checks) {
      await expect(lesson.getByRole('checkbox', { name: label, exact: true })).not.toBeChecked();
    }
    const decision = lesson.getByRole('checkbox', { name: chat.design_review.self_check.fix, exact: true });
    await decision.check();
    await page.reload();
    await expect(decision).toBeChecked({ timeout: 60000 });
    await expect(lesson.getByRole('checkbox', { checked: true })).toHaveCount(1);
    const persisted = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
    expect(persisted.designReviews['key:' + chat.key]).toMatchObject({
      passed: true, draft: saved.draft, revealedDraft: saved.revealedDraft, checks: saved.checks,
    });

    await page.goto('about:blank');
    await page.goto(URL + '#' + STEPS[0].key);
    await expect(page.getByRole('heading', { name: STEPS[0].title, exact: true })).toBeVisible();
    await expect(lesson.getByRole('checkbox', { checked: true })).toHaveCount(3);
  });

  test('the review meets WCAG 2.2 AA in light and dark mode, before and after the comparison', async ({ page }) => {
    await open(page);
    await auditInteractiveState(page, 'design review before comparing', { include: '.tutorial-design-review' });
    await appendToComment(page, OWN_WORDS);
    await page.getByRole('button', { name: 'Compare with the expert review' }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await auditInteractiveState(page, 'design review after comparing', { include: '.tutorial-design-review' });
  });

  test('every review opens with its case and the agent\'s diagrams, not the fixed design, and meets WCAG 2.2 AA', async ({ page }) => {
    test.setTimeout(300000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const step of STEPS) {
      // A hash names the step; it only takes effect on a fresh page load.
      await page.goto('about:blank');
      await page.goto(URL + '#' + step.key);
      await expect(page.getByRole('heading', { name: step.title, exact: true })).toBeVisible({ timeout: 60000 });
      for (const card of ['You asked the agent', 'User story', 'The agent\'s reply', 'Given']) {
        await expect(page.getByRole('heading', { name: card, exact: true })).toBeVisible();
      }
      await expect(comment(page)).toBeVisible();
      const pane = page.getByRole('region', { name: 'Diagram', exact: true });
      const diagrams = step.design_review.diagrams;
      // One diagram is titled; several are tabs.
      for (const diagram of diagrams) {
        const name = diagrams.length > 1 ? pane.getByRole('tab', { name: diagram.label }) : pane.getByText(diagram.label, { exact: true });
        await expect(name).toBeVisible();
      }
      const first = diagrams[0];
      // The describer names a state diagram "UML state machine diagram".
      const kind = first.type === 'state' ? 'state machine' : first.type;
      await expect(pane.getByRole('region', { name: new RegExp('UML ' + kind + ' diagram') })).toBeVisible();
      await expect(pane.getByText(step.design_review.fixed.label, { exact: true })).toHaveCount(0);
      await auditInteractiveState(page, step.title, { include: '.tutorial-design-review' });
    }
    expect(errors).toEqual([]);
  });

  test('the print view shows the case, the diagram, and a writing area, and hides the expert review', async ({ page }) => {
    await page.goto(URL + '/print');
    const review = page.getByRole('region', { name: 'Design review' }).first();
    await expect(review).toContainText('BruinCard');
    await expect(review.locator('.tutorial-design-review-print__writing')).toBeVisible();
    await expect(review.getByRole('img').first()).toBeVisible({ timeout: 30000 });
    await expect(review.getByText('Lesson learned: Hide What Is Likely to Change')).toBeHidden();

    await page.goto(URL + '/print?instructor-mode=true');
    await expect(page.getByText('Lesson learned: Hide What Is Likely to Change')).toBeVisible();
  });
});

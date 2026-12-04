// @ts-check
// The design-review exercise (design_review steps) in the agent design
// reviews tutorial. While llm is false, the student view is the word count
// and Show the expert answer: no download and no model reading. The cases
// that call the local model skip until llm is true. Those cases replace the
// model only at its inference boundary (runtime.generate), so prompts,
// parsing, the sorting of the comment into its parts, ratings, and the
// separate coaching turn all run as in production.
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const { test, expect } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { openInstructionsPopout } = require('./tutorial-helpers');

const URL = '/SEBook/development_practices/agent-design-reviews-tutorial';
const TUTORIAL = YAML.parse(fs.readFileSync(path.join(__dirname, '../_data/tutorials/agent-design-reviews.yml'), 'utf8'));
const STEPS = TUTORIAL.steps;
// Flip llm: true in the tutorial YAML to mount the assistant and run its cases.
const ASSISTANT_ENABLED = TUTORIAL.llm === true;
const REVEAL_BUTTON = ASSISTANT_ENABLED ? 'Compare with the expert review' : 'Show the expert answer';
const LOCKED_NEXT = ASSISTANT_ENABLED
  ? 'Write your review and compare it with the expert review to continue'
  : 'Write your review and show the expert answer to continue';

function skipUnlessAssistant() {
  test.skip(!ASSISTANT_ENABLED, 'Set llm: true in _data/tutorials/agent-design-reviews.yml to mount the review assistant.');
}
const FIRST_REVIEW_HEADINGS = /^Flaw:\s*What goes wrong:\s*Fix:\s*$/;
const SHORT_DIAGNOSIS = 'The PaymentGateway interface still has Stripe in the interface, even though that should be abstracted away in the StripeGateway';
const FLAW = 'PaymentGateway exposes StripeCard and StripeCharge to clients of the interface.';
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

async function expectCoachingHintsHidden(page, step = STEPS[0]) {
  const review = page.getByRole('region', { name: 'Design review', exact: true });
  await expect(review.getByText('Hints for this review', { exact: true })).toBeHidden();
  for (const hint of Object.values(step.design_review.coach).flat()) {
    await expect(review).not.toContainText(hint, { useInnerText: true });
  }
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
    await expect(comment(page)).toHaveValue(FIRST_REVIEW_HEADINGS);
    await expect(page.getByRole('button', { name: REVEAL_BUTTON })).toBeDisabled();
    await expect(page.getByText(LOCKED_NEXT)).toBeVisible();
  });

  test('comparing needs the minimum number of the learner\'s own words, then reveals the lesson and unlocks Next', async ({ page }) => {
    await open(page);
    const compare = page.getByRole('button', { name: REVEAL_BUTTON });
    // The three headings are supplied; count only the learner's two words.
    await comment(page).fill('Flaw: PaymentGateway leaks\nWhat goes wrong:\nFix:');
    await expect(compare).toBeDisabled();
    await expect(page.getByText('2 of 3 words of your own written', { exact: false })).toBeVisible();
    await comment(page).fill('Flaw: PaymentGateway leaks Stripe.\nWhat goes wrong:\nFix:');
    await expect(compare).toBeEnabled();
    await compare.click();
    await expect(page.getByRole('heading', { name: 'Lesson learned: Hide What Is Likely to Change' })).toBeFocused();
    await expect(page.getByRole('region', { name: 'Lesson learned: Hide What Is Likely to Change', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'The flaw, annotated' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'The fixed design' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Next/ })).toBeEnabled();
  });

  test('a model check shows the passages it compared and offers coaching before the expert review', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    await comment(page).fill('Flaw: ' + FLAW + '\nWhat goes wrong: it will be bad for students.\nFix: maybe refactor it.');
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
    await expect(reading).toContainText(COACHING);
    await expectCoachingHintsHidden(page);
    await expect(page.getByRole('region', {name: 'Review assistant', exact: true}))
      .toContainText('Review check finished. Read the feedback above.');
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
    await auditInteractiveState(page, 'design review with Socratic feedback', { include: '.tutorial-design-review' });

    // A second check supplies the coach with the next authored hint.
    await check.click();
    await expect(check).toBeEnabled();

    const prompts = await page.evaluate(() => window.__reviewPrompts);
    const consequence = prompts.find(prompt => prompt.endsWith('about what goes wrong?'));
    expect(consequence).toContain('What goes wrong: it will be bad for students.');
    expect(consequence).toContain(STEPS[0].design_review.key.consequence);
    expect(consequence).not.toContain('maybe refactor it');
    const hints = STEPS[0].design_review.coach.consequence;
    for (const hint of hints.slice(0, 2)) {
      const coaching = prompts.find(prompt => prompt.includes(hint));
      expect(coaching).toContain('What goes wrong: it will be bad for students.');
      expect(coaching).not.toContain(STEPS[0].design_review.key.fix);
    }
    expect(prompts.some(prompt => prompt.includes('Lesson learned'))).toBe(false);
    await expectCoachingHintsHidden(page);
  });

  test('a check that matches all three parts shows the learner’s evidence without a follow-up model call', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    await comment(page).fill('Flaw: ' + FLAW + '\nWhat goes wrong: ' + WHAT_GOES_WRONG + '\nFix: ' + FIX);
    await stubModel(page, {});
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByText('Possible match', { exact: true })).toHaveCount(3);
    await expect(reading.getByText(/Fix: declare charge with our own PaymentMethod/)).toBeVisible();
    await expect(reading).not.toContainText('Feedback for your next revision');
    expect(await page.evaluate(() => window.__reviewPrompts)).toEqual([]);
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
  });

  for (const failure of ['coachingError', 'coachingFinishReason', 'coaching']) {
    test(`an incomplete check keeps its evidence and the hints stay private when coaching fails (${failure})`, async ({ page }) => {
      skipUnlessAssistant();
      await open(page);
      await comment(page).fill('Flaw: ' + FLAW + '\nWhat goes wrong: bad for students.\nFix: refactor it.');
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
      await expect(reading).toContainText('Trace one action in your scenario');
      await expect(reading).not.toContainText('BruinPayCharge');
      await expectCoachingHintsHidden(page);
      await expect(reading).not.toContainText(COACHING);
      await expect(page.getByRole('button', { name: 'Check my review' })).toBeEnabled();
    });
  }

  test('editing during coaching cancels the response and keeps the revised comment', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    await comment(page).fill('Flaw: All of the classes seem too complex.\nWhat goes wrong:\nFix:');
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
    skipUnlessAssistant();
    await open(page);
    await comment(page).fill('Flaw: All of the classes seem too complex.\nWhat goes wrong:\nFix:');
    const feedback = 'How does <img src=x onerror=alert(1)> affect the result?';
    await stubModel(page, {flaw: 'NO', consequence: 'NO', fix: 'NO', coaching: feedback});
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading).toContainText(feedback);
    await expect(reading.getByRole('img')).toHaveCount(0);
  });

  test('an unlabeled comment shows which parts have no matching passage', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    await comment(page).fill(UNLABELED);
    // Only the flaw is found; a model that would answer YES to anything is not asked about the rest.
    await stubModel(page, { sorting: 'FLAW: 1\nOUTCOME: NONE\nFIX: NONE', flaw: 'YES', consequence: 'YES', fix: 'YES' });
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByText('No match identified', { exact: true })).toHaveCount(2);
    await expect(reading.getByText('Possible match', { exact: true })).toBeVisible();
    const prompts = await page.evaluate(() => window.__reviewPrompts);
    expect(prompts.some(prompt => prompt.includes('[3] No change is needed.'))).toBe(true);
    expect(prompts.some(prompt => prompt.endsWith('about what goes wrong?') || prompt.endsWith('about the fix?'))).toBe(false);
  });

  test('an unreadable model reply leaves its attempted comparison open to the learner', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    const draft = 'Flaw: ' + FLAW + '\nWhat goes wrong: Our next processor would send the team back to the drawing board.\nFix: ' + FIX;
    await comment(page).fill(draft);
    await stubModel(page, { flaw: 'YES', consequence: 'I cannot tell.', fix: 'YES' });
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    await expect(reading.getByText('Unable to compare', { exact: true })).toBeVisible();
    await expect(reading.getByText(/Our next processor would send the team back to the drawing board/)).toBeVisible();
    await expect(reading.getByText('No match identified', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: REVEAL_BUTTON }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await page.getByRole('button', { name: 'Revisit my comment' }).click();
    await expect(comment(page)).toBeFocused();
    await expect(comment(page)).toHaveValue(draft);
  });

  test('the student view has no review assistant or model download, and a written comment shows the expert answer', async ({ page }) => {
    test.skip(ASSISTANT_ENABLED, 'The review assistant is mounted; its download and check flow is covered separately.');
    await open(page);
    const review = page.getByRole('region', { name: 'Design review', exact: true });
    await expect(review.getByRole('button', { name: 'Check my review' })).toHaveCount(0);
    await expect(review.getByRole('button', { name: 'Download model' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Review assistant', exact: true })).toHaveCount(0);
    await expect(review.getByRole('heading', { name: 'The review assistant’s reading' })).toHaveCount(0);
    expect(await page.evaluate(() => !!document.getElementById('tutorial-llm-template') || !!(window._tutorial && window._tutorial.llmAddon))).toBe(false);
    await expect(page.getByRole('button', { name: 'Show the expert answer' })).toBeDisabled();
    await expect(page.getByText('Write at least 3 to show the expert answer.')).toBeVisible();
    await expectCoachingHintsHidden(page);
    await comment(page).fill(SHORT_DIAGNOSIS);
    await page.getByRole('button', { name: 'Show the expert answer' }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await expect(review.getByRole('heading', { name: 'The review assistant’s reading' })).toHaveCount(0);
    await expectCoachingHintsHidden(page);
  });

  test('without a downloaded model the learner can compare a one-sentence diagnosis while the coaching hints stay private', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    await expect(page.getByRole('button', { name: 'Check my review' })).toBeDisabled();
    await expectCoachingHintsHidden(page);
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Compare with the expert review' })).toBeDisabled();
    await comment(page).fill(SHORT_DIAGNOSIS);
    await page.getByRole('button', { name: REVEAL_BUTTON }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await expectCoachingHintsHidden(page);
  });

  test('detaching the instructions keeps the coaching hints out of the read-only exercise', async ({ page }) => {
    await open(page);
    const popout = await openInstructionsPopout(page);
    await expect(comment(popout)).toBeVisible();
    await expect(popout.getByText('Write your review in the main tutorial window.')).toBeVisible();
    await expect(popout.getByRole('button', { name: 'Check my review' })).toHaveCount(0);
    await expect(popout.getByRole('button', { name: 'Download model' })).toHaveCount(0);
    await expectCoachingHintsHidden(popout);
  });

  test('the assistant credits the one-sentence Stripe diagnosis specifically for identifying the flaw', async ({ page }) => {
    skipUnlessAssistant();
    await open(page);
    await comment(page).fill(SHORT_DIAGNOSIS);
    await stubModel(page, { flaw: 'NO', consequence: 'NO', fix: 'NO' });
    await page.getByRole('button', { name: 'Check my review' }).click();
    const reading = page.getByRole('region', { name: 'The review assistant’s reading' });
    const flaw = reading.getByRole('definition').filter({ hasText: SHORT_DIAGNOSIS });
    await expect(flaw.getByText('Flaw identified', { exact: true })).toBeVisible();
    await expect(reading.getByText('No match identified', { exact: true })).toHaveCount(2);
    await expect(reading).toContainText(COACHING);
  });

  test('the Monopoly review separates evidence about screen dependencies from evidence about elapsed time', async ({ page }) => {
    const step = STEPS.find(step => step.key === 'bruin-monopoly-views');
    await open(page, step);
    await comment(page).fill(
      'The sequence shows each redraw, but it cannot tell us when the last phone actually displays the balance. ' +
      'Measure from the tap to the last visible update. The class diagram shows that Game names its screens. ' +
      'Adding a spectator view would change Game. Let each screen subscribe so the rules can stay independent.'
    );
    await page.getByRole('button', { name: REVEAL_BUTTON }).click();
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
    await page.getByRole('button', { name: REVEAL_BUTTON }).click();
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
    await page.getByRole('button', { name: REVEAL_BUTTON }).click();
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();

    await page.reload();
    await expect(comment(page)).toHaveValue(new RegExp(OWN_WORDS.slice(-40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), { timeout: 60000 });
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Next/ })).toBeEnabled();

    await page.getByRole('link', { name: /Reset Current Step/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Reset the current step?' });
    await expect(dialog).toContainText('your review comment');
    await dialog.getByRole('button', { name: 'Reset step' }).click();
    await expect(comment(page)).toHaveValue(FIRST_REVIEW_HEADINGS);
    await expect(page.getByRole('heading', { name: /Lesson learned/ })).toBeHidden();
    await expect(page.getByText(LOCKED_NEXT)).toBeVisible();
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
    await page.getByRole('button', { name: REVEAL_BUTTON }).click();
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
      await expectCoachingHintsHidden(page, step);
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

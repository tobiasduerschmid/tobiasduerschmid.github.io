// What a student has to see on Dead Air's board is in view (design section 44): after every press, Kite's newest words
// and the key he asks for; the instrument the next press belongs on; and nothing that is over. Walked at the two window
// sizes the exercise is made for. Only the column's own scroll may bring them there, never the student.
const { test, expect } = require('@playwright/test');
const { button, kite, crew, said, strip, press, move, dial, readiness, prediction, sortCards, toWish } = require('./stargazer-board-walk');

const BOARD = '/games/stargazer/?mission=dead-air&view=deployment&phase=';
const SIZES = [[1280, 720], [1360, 860]];

/** What keeps `locator` from being seen whole: cut off by the window or a box that scrolls or clips, or covered. */
const hiddenParts = locator => locator.evaluate(node => {
  const box = node.getBoundingClientRect();
  const view = { top: 0, bottom: innerHeight };
  for (let around = node.parentElement; around; around = around.parentElement) {
    if (getComputedStyle(around).overflowY === 'visible') continue;
    const frame = around.getBoundingClientRect();
    view.top = Math.max(view.top, frame.top);
    view.bottom = Math.min(view.bottom, frame.bottom);
  }
  const problems = [];
  if (box.top < view.top - 1) problems.push(`${Math.round(view.top - box.top)} px over the top`);
  if (box.bottom > view.bottom + 1) problems.push(`${Math.round(box.bottom - view.bottom)} px under the bottom`);
  for (const y of [box.top + 4, (box.top + box.bottom) / 2, box.bottom - 4]) {
    const over = document.elementFromPoint((box.left + box.right) / 2, y);
    if (!problems.length && over && !node.contains(over) && !over.contains(node)) problems.push(`covered by ${over.className || over.tagName}`);
  }
  return problems;
});
async function expectShown(locator, what) {
  await expect(locator, what).toBeVisible({ timeout: 30000 });
  await expect.poll(() => hiddenParts(locator), { message: what }).toEqual([]);
}
/** Kite's newest words, and the key he asks for with them. */
async function expectAsked(page, words, key, what) {
  await expect(said(page).filter({ hasText: words }), what).toBeVisible({ timeout: 30000 });
  await expectShown(said(page).locator('.board-play-line', { hasText: words }), `${what}: his words`);
  await expectShown(key, `${what}: the key he asks for`);
}

async function openAt(page, [width, height], phase) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(BOARD + phase);
}

for (const size of SIZES) {
  const at = size.join(' by ');

  test(`in Design at ${at}, Kite’s newest words, the key he asks for and what they are about are in view after every press`, async ({ page }) => {
    test.setTimeout(180000);
    await openAt(page, size, 'design');
    const run = button(kite(page), 'Run my scenarios');
    await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]')).toBeVisible({ timeout: 30000 });
    await expectShown(run, 'on opening');
    await move(page, 'Warm spare', 'Rail B computer');

    // The question before a step's first run stands alone: its answers are all there is to press.
    await press(page, run);
    await expectShown(said(page).filter({ hasText: 'Before you run' }), 'the question');
    for (const answer of await prediction(page).getByRole('button').all()) await expectShown(answer, 'an answer');
    await expect(run, 'the controls wait for the answer').toBeHidden();
    // "None", and a needle over the limit: the reply fits that choice too.
    await press(page, button(prediction(page), 'None'));
    await expectAsked(page, 'Not what you expected. Look at what that drill took down.', button(kite(page), 'Go on').or(run).first(), 'after a prediction that failed');
    await expectShown(run, 'after the first run');

    await move(page, 'Watchdog', 'Rail B computer');
    await press(page, run);
    await expectAsked(page, 'Every needle is inside your limit', button(kite(page), 'Go on'), 'after a run that passes');
    await press(page, button(kite(page), 'Go on'));
    await press(page, button(kite(page), 'Show me the log'));
    await expectAsked(page, 'Add “just after a jump” to your conditions.', button(kite(page), 'Add “just after a jump”'), 'the log');
    await expectShown(kite(page).locator('.board-kite-act .board-log'), 'the log itself');
    await expect(run, 'adding the condition stands alone').toBeHidden();
    await press(page, button(kite(page), 'Add “just after a jump”'));
    await press(page, run);
    await press(page, button(prediction(page), 'None'));
    await expect(said(page)).toContainText('Same design, new condition.', { timeout: 30000 });
    while (!await said(page).filter({ hasText: 'The duty row has the answer' }).count()) await press(page, button(kite(page), 'Go on'));
    for (const row of await page.locator('.board-air-row--duty').all()) await expectShown(row, 'who was on duty, as Kite asks for it');

    await dial(page, 5);
    await press(page, run);
    await expectAsked(page, 'Every needle passes', button(kite(page), 'Go on'), 'after the pass with the jump');
    await toWish(page);
    await expectShown(run, 'the captain’s new need');
    for (const cell of await page.getByRole('table', { name: 'Your scenarios' }).getByRole('cell').all()) await expectShown(cell, 'a needle, with the captain’s mark');

    await readiness(page, 'Both deciding').focus();
    await page.keyboard.press('Space');
    await press(page, run);
    for (const answer of await prediction(page).getByRole('button').all()) await expectShown(answer, 'an answer in the last step');
    await press(page, button(prediction(page), 'None'));
    await expectAsked(page, 'The price: 6 watts', button(kite(page), 'Go on'), 'both deciding');
    while (!await button(kite(page), 'Recommend both deciding').count()) await press(page, button(kite(page), 'Go on'));
    await expectShown(button(kite(page), 'Recommend both deciding'), 'the recommendation');
    // Back to the warm spare: the run key was pressed at the foot of the column, his reply and its keys are over it.
    await readiness(page, 'Warm spare').focus();
    await page.keyboard.press('Space');
    await press(page, run);
    await expectAsked(page, 'This warm spare waits up to 16 ticks', button(kite(page), 'Recommend the warm spare'), 'back to the warm spare');
    await expectShown(button(kite(page), 'Recommend both deciding'), 'the other recommendation');
  });

  test(`at ${at} a background opens in view, and an answer to its question shows with Kite’s reply and the way out`, async ({ page }) => {
    await openAt(page, size, 'understand');
    const offer = kite(page).getByRole('button', { name: /^Background: / });
    await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
    const words = kite(page).locator('.board-kite-say');
    for (let stop = 0; stop < 20 && !await offer.count(); stop++) {
      const now = await words.innerText();
      await press(page, kite(page).locator('.board-kite-next:visible, .board-kite-act .action:visible').first());
      await expect(words).not.toHaveText(now, { timeout: 30000 });
    }
    await press(page, offer);
    const background = kite(page).getByRole('region', { name: /^Background: / });
    await expectShown(background.getByRole('heading'), 'the title');
    // It opens as far as the column has room: whole, or from its title at the column's top.
    await expect.poll(async () => {
      const cut = await hiddenParts(background);
      const over = await background.evaluate(node => node.getBoundingClientRect().top - node.closest('.board-kite').getBoundingClientRect().top);
      return cut.length === 0 || over < 24;
    }, { message: 'the background uses the column’s room' }).toBe(true);
    await background.getByRole('radio').first().focus();
    await page.keyboard.press('Space');
    await expectShown(background.getByRole('status'), 'his reply');
    await expectShown(button(background, 'Close background'), 'the way out');
  });

  test(`in Requirements at ${at}, a reply shows beside what it answers, the strip shows when a square is asked for, and nothing over stays`, async ({ page }) => {
    test.setTimeout(180000);
    await openAt(page, size, 'criteria');
    await expect(button(kite(page), 'Talk to the captain')).toBeVisible({ timeout: 30000 });

    // A card under the wrong group: his reply stands with the card.
    await press(page, button(kite(page), 'Talk to the captain'));
    await press(page, button(crew(page), 'Go on'));
    await press(page, button(crew(page), 'That’s all for now'));
    await press(page, button(crew(page), 'Go on'));
    await press(page, button(kite(page), 'Talk to Mara'));
    for (const reply of ['Go on', 'And the second?', 'That’s all for now', 'Go on']) await press(page, button(crew(page), reply));
    for (const words of ['The air must never stop again.', 'Both controllers deciding.']) {
      const card = kite(page).getByRole('group', { name: words });
      const wrong = button(card, 'Technical constraint');
      await press(page, wrong);
      const reply = kite(page).locator('.board-sort-reply', { hasText: /\S/ });
      await expect(reply).toHaveCount(1);
      await expectShown(reply, `the reply to “${words}”`);
      await expectShown(wrong, `the keys of “${words}”`);
      const gap = await reply.evaluate((node, keys) => node.getBoundingClientRect().top - keys.getBoundingClientRect().bottom, await card.elementHandle());
      expect(gap, 'the reply stands right under the card’s keys').toBeLessThan(24);
    }
    await sortCards(page);

    // The conditions' row comes with the line that explains it.
    const table = page.getByRole('table', { name: 'Your scenarios' });
    await expect(table).toBeVisible();
    await expect(table.getByRole('rowheader', { name: 'A calm ship' })).toHaveCount(0);
    await press(page, button(kite(page), 'Next'));
    const what = kite(page).getByRole('group', { name: 'What can fail' });
    for (const name of ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']) await press(page, button(what, name));
    await press(page, button(kite(page), 'Done'));
    await expect(kite(page)).toContainText('Second, the conditions');
    await expect(table.getByRole('rowheader', { name: 'A calm ship' })).toBeVisible();
    await press(page, button(kite(page), 'Next'));

    // Marking: the numbers under the squares are whole, apart, and clear of the strip's key.
    await strip(page).nth(15).click();
    await expect(kite(page)).toContainText('Press the square where the limit runs out.');
    const numbers = page.locator('.board-air-number');
    await expect(numbers.first()).toBeVisible();
    const crowded = await numbers.evaluateAll(nodes => {
      const words = nodes.map(node => { const range = document.createRange(); range.selectNodeContents(node); return { text: node.textContent, box: range.getBoundingClientRect(), lines: range.getClientRects().length }; });
      const key = [...document.querySelectorAll('.board-air-legend, .board-air-cursor')].map(node => node.getBoundingClientRect()).filter(box => box.width);
      return words.flatMap(({ text, box, lines }, index) => [
        ...(lines > 1 ? [`${text} wraps`] : []),
        ...(words[index + 1] && words[index + 1].box.left < box.right + 1 ? [`${text} touches ${words[index + 1].text}`] : []),
        ...(key.some(other => other.top < box.bottom - 1 && other.bottom > box.top + 1 && other.left < box.right && other.right > box.left) ? [`${text} is on the key`] : [])]);
    });
    expect(crowded).toEqual([]);
    await strip(page).nth(15).click();
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expect(said(page)).toContainText(/\S/, { timeout: 30000 });
    await expectShown(button(kite(page), 'Go on'), 'the rest of his reply');
    await press(page, button(kite(page), 'Go on'));
    await expect(page.locator('.board-scenarios')).toContainText('over 6');

    // The limit again: the strip is there to press, and no needle stands on the old limit.
    await press(page, button(kite(page), 'Mark the limit again'));
    await expectShown(kite(page).getByText('Press the square where the limit runs out.'), 'the task');
    await expectShown(strip(page).nth(25), 'the square to press');
    await strip(page).nth(25).click();
    await expect(page.locator('.board-scenarios-sentence')).toContainText('more than 16 ticks');
    await expect(page.locator('.board-scenarios')).not.toContainText('over 6');
    if (size[1] < 840) await press(page, page.getByRole('group', { name: 'Instruments' }).getByRole('button', { name: /^Scenarios/ }));
    for (const cell of await table.getByRole('cell').all()) await expect(cell).toHaveText('not run yet');

    // Signed off: the instruction that was followed is gone.
    const followed = kite(page).locator('.board-kite-say', { hasText: 'Now try your scenarios on the ship as it was.' });
    await expect(followed).toBeVisible();
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expectAsked(page, 'So these scenarios would have caught it', button(kite(page), 'Show the captain'), 'the try');
    await expect(followed).toBeHidden();
    await press(page, button(kite(page), 'Show the captain'));
    await press(page, button(crew(page), 'Go on'));
    await expectAsked(page, 'He signed it off.', button(kite(page), 'On to the design'), 'signed off');
    await expect(followed).toBeHidden();
  });
}

// Exercise 2 of Stargazer, A New Instrument Before Dawn, on one board (js/voidbound/exercises/new-instrument-board*.mjs),
// in the browser: the pipeline as the stage, Kite's column beside it, the deck under it. A student plays it from the
// bridge to the record by the board's own controls, at 1360 by 860 and at 1280 by 720; the board keeps its place
// across a reload; a phone held either way can play it. The phases' logic and lines are tested in Node
// (scripts/tests/stargazer-new-instrument-board-*.test.js); here, what the student sees and presses.
const { test, expect } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { finishedDeadAirVoyage } = require('./helpers/stargazer-voyages');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

// Kite's and the crew's voices play in the board: the browser is muted. The crew's faces are drawn live with WebGL, as on
// the student's computer, so a fault in their drawing shows here (graphicsLaunchOptions mutes too).
test.use({ launchOptions: { ...graphicsLaunchOptions(), args: [...graphicsLaunchOptions().args, '--ignore-gpu-blocklist', '--enable-webgl'] } });

/**
 * Every error the page throws or writes to its console, from the first moment on: a test that plays the board ends by
 * asserting there were none, so a fault that repeats every frame (a face that cannot be drawn) fails it.
 */
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push('page: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
  // A console's "Failed to load resource" does not say which: the response does.
  page.on('response', response => { if (response.status() >= 400) errors.push(`missing: ${response.status()} ${new URL(response.url()).pathname}`); });
  // A request that never got a response (ERR_FILE_NOT_FOUND, a blocked scheme) names itself here.
  // A load cancelled because its frame was replaced (ERR_ABORTED) is not a fault.
  page.on('requestfailed', request => { if (!/ERR_ABORTED/.test(request.failure()?.errorText)) errors.push(`failed: ${request.failure()?.errorText} ${request.url().slice(0, 160)}`); });
  return errors;
}
const expectNoErrors = errors => expect([...new Set(errors)]).toEqual([]);

/**
 * Words the student must never meet, collected as they appear anywhere on the board (text and accessible names, the
 * Studio's frame too): an internal id ("optical1-calibrateA", "unpackC-1--"; play-through 3, item 10), and, until
 * Mara has named the formats, a format letter on a filter ("Drop damaged A", "read only A"; items 5 and 19).
 */
async function watchWords(page) {
  await page.addInitScript(() => {
    const seen = window.__words = { ids: [], letters: [], named: false };
    const ID = /\b(?:optical|heat|laser)\d-[a-zA-Z]+\b|\b[a-zA-Z]+-\d+--|\bWorkload [a-z]+-[a-z]+/;
    const LETTER = /\b(?:Drop damaged|Calibrate|Measure) A\b|\bonly A\b/;
    const look = text => {
      if (!text) return;
      const words = text.slice(0, 160);
      if (ID.test(text) && !seen.ids.includes(words)) seen.ids.push(words);
      if (!seen.named && LETTER.test(text) && !seen.letters.includes(words)) seen.letters.push(words);
    };
    const scan = root => {
      if (!root?.querySelectorAll) return;
      for (const el of root.querySelectorAll('*')) {
        if (el.children.length === 0 && el.checkVisibility?.()) look(el.textContent);
        look(el.getAttribute('aria-label'));
      }
    };
    // Looked at a fifth of a second after each change, not at every one: the board changes many times a second.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      setTimeout(() => { queued = false; scan(document.body); }, 200);
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] });
  });
}
/** What the word watcher found; `named` marks the moment the formats have been named, after which letters are fine. */
const wordsSeen = page => page.evaluate(() => window.__words);
const formatsNamed = page => page.evaluate(() => { window.__words.named = true; });

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const kite = page => page.locator('.board-kite');
const crew = page => page.locator('.board-crew');
const said = page => kite(page).locator('.board-play-lines');
/** The stage: Architecture Studio in its frame. */
const stage = page => page.frameLocator('.ni-studio-frame iframe');
/** A box on the stage, pressed. */
// A name, or a pattern for a card whose name says more (the store: "Shared store, a data store").
const pressBox = (page, name) => stage(page).getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).click();
/** A pipe on the stage, by keyboard (its line is short, and the ports beside it take a pointer's press). */
async function pressPipe(page, name) {
  await stage(page).getByRole('button', { name }).focus();
  await page.keyboard.press('Enter');
}
/** A stage wider than its frame (a phone), slid sideways with a pointer until the box `name` stands inside the frame. */
async function slideIntoView(page, name) {
  const frame = await page.locator('.ni-studio-frame iframe').boundingBox();
  const card = stage(page).getByRole('button', { name, exact: true });
  for (let tries = 0; tries < 8; tries++) {
    const box = await card.boundingBox();
    if (box.x >= frame.x && box.x + box.width <= frame.x + frame.width) return;
    const step = Math.sign(frame.x + frame.width / 2 - (box.x + box.width / 2)) * Math.min(frame.width / 3, 150);
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
    await page.mouse.wheel(-step, 0);
  }
  throw new Error(`${name} could not be slid into view`);
}
/** A filter moved on the stage: pressed, Move, then the pipe it goes into. */
async function moveOnStage(page, box, pipe) {
  await pressBox(page, box);
  await stage(page).getByRole('button', { name: `Move ${box}`, exact: true }).click();
  await pressPipe(page, pipe);
}
/** A filter from the stage's palette, after a box (`target` a name) or into a pipe (`target` a RegExp). */
async function addOnStage(page, filter, target) {
  // An entry's name, then what it does and costs, read as one: the entry is found by its name alone.
  const add = stage(page).getByRole('button').filter({ has: stage(page).locator('.studio-stage-palette-name').getByText(filter, { exact: true }) });
  if (!await add.isVisible()) await stage(page).getByRole('button', { name: /^Filters/ }).click();
  await add.click();
  if (target instanceof RegExp) await pressPipe(page, target);
  else await pressBox(page, target);
  // A changed palette replaces the Studio. Its frame stays hidden until the new diagram is drawn.
  await expect(stage(page).owner()).toBeVisible({ timeout: 30000 });
}
/**
 * The diagram is the most readable thing on the board: every card's name, as rendered inside the Studio's frame, is at
 * least the floor the test sets for the page (`floors`), and the stage takes at least 58 % of the height under the
 * phases' tabs. The floor is the larger of a fixed size and exercise 1's card names at the same window.
 */
const floors = new WeakMap();
const studioFrame = page => page.frames().find(frame => /architecture-studio/.test(frame.url()));
// The board can refit after 250 ms and the Studio fits in two animation frames. A card must keep its name and
// rendered size through both. Sample from the board so Sophia's report can still cover the loaded Studio.
async function settledCardNamesPx(frame, label) {
  let names;
  await expect.poll(async () => {
    names = await frame.owner().evaluate(async iframe => {
      const studio = iframe.contentDocument;
      const loaded = () => iframe.isConnected && iframe.contentDocument === studio && !iframe.classList.contains('is-loading');
      if (!studio || !loaded()) return [];
      const measure = () => [...studio.querySelectorAll('[data-diagram-select-node^="instance:"], [data-diagram-select-node^="fold:"]')]
        .map(label => {
          const card = label.closest('.studio-diagram-node') ?? label;
          return { name: label.textContent.trim(), px: parseFloat(getComputedStyle(label).fontSize) * card.getBoundingClientRect().height / (card.offsetHeight || 1) };
        }).filter(item => item.px);
      const cards = measure();
      if (!cards.length) return [];
      const signature = JSON.stringify(cards);
      const refitAt = performance.now() + 250;
      let framesAfterRefit = 0;
      while (framesAfterRefit < 2) {
        await new Promise(requestAnimationFrame);
        if (!loaded() || JSON.stringify(measure()) !== signature) return [];
        if (performance.now() >= refitAt) framesAfterRefit++;
      }
      return cards;
    });
    return names.length;
  }, { message: `${label}: loaded Studio with stable card names and sizes` }).toBeGreaterThan(0);
  return names;
}
async function expectStageReadable(page, label) {
  const names = await settledCardNamesPx(stage(page), label);
  const floor = floors.get(page);
  // A picture of each checked state, for a review by eye, when a folder is named.
  if (process.env.STARGAZER_PICTURES) {
    const { width, height } = page.viewportSize();
    await page.screenshot({ path: `${process.env.STARGAZER_PICTURES}/r5-${width}x${height}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png` });
  }
  expect(names.length, label).toBeGreaterThan(0);
  for (const { name, px } of names) expect(px, `${label}: ${name}`).toBeGreaterThanOrEqual(floor);
  const share = await page.evaluate(() => {
    const tabs = document.querySelector('[aria-label="Parts of this exercise"]').getBoundingClientRect();
    return document.querySelector('.board-stage').getBoundingClientRect().height / (innerHeight - tabs.bottom);
  });
  expect(share, `${label}: the stage's share of the height`).toBeGreaterThanOrEqual(0.58);
}
/**
 * The stage's card names stay readable by exercise 1's measure, within a margin nobody sees: at least 95 % of exercise
 * 1's names at the same window. Three branches at exercise 1's full size would make the stage pan on the played path
 * (goal three showed 14.0 px against 14.34 at 1360 by 860), and panning costs the student more than 2 % of a name.
 */
const EXERCISE_ONE_SHARE = 0.95;
/** Exercise 1's card names at this window, as its board first shows them. */
async function exerciseOneNamesPx(browser, viewport) {
  const page = await browser.newPage({ viewport, baseURL: `http://127.0.0.1:${process.env.JEKYLL_PORT || 4000}` });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  const frame = page.frameLocator('.board-studio iframe');
  await frame.locator('[data-diagram-select-node="instance:sensor"]').waitFor({ timeout: 30000 });
  const names = await settledCardNamesPx(frame, 'Exercise 1');
  await page.close();
  return Math.min(...names.map(item => item.px));
}

/** A pipe from a box to the next free input of another (Match's second port): the box, Connect, then the box it feeds. */
async function connectOnStage(page, from, to) {
  await pressBox(page, from);
  await stage(page).getByRole('button', { name: `Connect ${from}`, exact: true }).click();
  await pressBox(page, to);
}
// The Studio's frame is audited by the Studio's own specs, as for exercise 1 (stargazer-board.spec.js).
const audit = (page, label) => auditInteractiveState(page, label, { darkMode: false, exclude: '.ni-studio-frame iframe' });

async function openBoard(page, { motion = 'reduce' } = {}) {
  const voyage = structuredClone(await finishedDeadAirVoyage());
  voyage.current = 'new-instrument';
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
  await page.emulateMedia({ reducedMotion: motion });
  // A phase key that passes over an unfinished phase asks first (play-through 5, item 6): these tests go ahead.
  page.on('dialog', dialog => { if (/^Skip the rest of /.test(dialog.message())) dialog.accept(); });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(page.getByRole('navigation', { name: 'Parts of this exercise' })).toContainText('1. Understand');
  await expect(stage(page).getByRole('button', { name: 'Report', exact: true })).toBeVisible({ timeout: 30000 });
}

/** A key of the conversation, "Go on" pressed until it shows. */
/**
 * The next thing to press is in view: in a conversation every reply, else the first control of Kite's column, or
 * the record's own sentence field while the record is open.
 */
/** The rail of signals and the deck's tabs each stand on one row. */
async function expectOneRow(page) {
  const rows = await page.locator('.board-deck-keys .board-deck-key:visible').evaluateAll(tabs => tabs.map(tab => Math.round(tab.getBoundingClientRect().top)));
  expect(new Set(rows).size, 'the deck’s tabs on one row').toBeLessThanOrEqual(1);
  // The top rail: every lit signal, Handbook, Quality sheet and Music on one row (each overlaps the others' row).
  const rail = await page.locator('.mission-bar').evaluate(bar => [
    ...[...bar.querySelectorAll('.ship-signal:not([hidden])')].map(item => ({ name: item.textContent.trim(), box: item.getBoundingClientRect().toJSON() })),
    ...['Handbook', 'Quality sheet', 'Music'].map(name => ({ name, box: [...bar.querySelectorAll('button')].find(item => item.textContent.trim() === name)?.getBoundingClientRect().toJSON() })),
  ]);
  const first = rail[0].box;
  for (const { name, box } of rail) {
    expect(box, name).toBeTruthy();
    expect(box.top < first.bottom && box.bottom > first.top, `${name} on the rail’s row`).toBe(true);
  }
}
/**
 * The title shares the rail's row with the lamps and Handbook, as in exercise 1, while they fit beside it (usability
 * review, 10): through Understand, Requirements and Design's first two goals.
 */
async function expectTitleRow(page) {
  const [title, handbook] = await Promise.all([page.locator('.mission-bar h2').boundingBox(), page.locator('.mission-bar').getByRole('button', { name: 'Handbook', exact: true }).boundingBox()]);
  expect(handbook.y < title.y + title.height && handbook.y + handbook.height > title.y, 'the title on the rail’s row').toBe(true);
}
/** The rail's height and each signal's row, by its label: the same before and after a reading arrives. */
const railLayout = page => page.getByRole('list', { name: 'Ship signals' }).evaluate(list => ({
  height: Math.round(list.getBoundingClientRect().height),
  items: [...list.querySelectorAll('.ship-signal:not([hidden]) .ship-signal-label')].map(label => label.textContent),
  rows: [...list.querySelectorAll('.ship-signal:not([hidden])')].map(item => Math.round(item.getBoundingClientRect().top)),
}));

async function expectNextInView(page, label) {
  const replies = crew(page).locator('.board-crew-reply');
  if (await replies.count()) {
    // Every question is in view at once, none behind a scroll, and the panel begins under the chin, at 0.66 of the
    // picture (play-through 4, items 16 and 6: the third and fourth questions under "More below", the box over a mouth;
    // play-through 5, item 33: Mara's chin lies at 0.63 of her picture, so a rule at 0.62 let the panel reach her lips).
    await expect.poll(() => crew(page).locator('.board-crew-replies').evaluate(list => list.scrollHeight - list.clientHeight), { message: `${label}: no question scrolled away` }).toBeLessThanOrEqual(1);
    // (0.98: a key's last fraction of a pixel may fall under its list's edge, which the line above has measured.)
    for (const key of await replies.all()) await expect(key, `${label}: ${await key.innerText()}`).toBeInViewport({ ratio: 0.98 });
    await expect.poll(async () => {
      const [panel, face] = await Promise.all([crew(page).locator('.board-crew-words').boundingBox(), crew(page).locator('.board-crew-face').boundingBox()]);
      return panel.y - (face.y + face.height * 0.66);
    }, { message: `${label}: the panel starts under the chin` }).toBeGreaterThanOrEqual(0);
    return;
  }
  const record = page.locator('.board-cover').getByLabel('Your last sentence');
  if (await record.isVisible()) return expect(record, label).toBeInViewport({ ratio: 1 });
  await expect(kite(page).locator('.board-kite-act').locator('button, select, textarea').first(), label).toBeInViewport({ ratio: 1 });
}

async function talkPress(page, name) {
  // The student's question is said in their voice before the answer: a turn can take some seconds.
  for (let turn = 0; turn < 60; turn++) {
    if (await button(crew(page), name).count()) return button(crew(page), name).click();
    const goOn = button(crew(page), 'Go on');
    if (await goOn.count()) await goOn.click();
    else await page.waitForTimeout(300);
  }
  throw new Error(`No key ${name} in the conversation`);
}

/** Kite's words `text` in his column, after "Go on" past a crew member's word before them. */
async function kiteSays(page, text) {
  for (let turn = 0; turn < 40 && !(await said(page).filter({ hasText: text }).count()); turn++) {
    const goOn = page.locator('.board-crew, .board-kite').getByRole('button', { name: 'Go on', exact: true });
    if (await goOn.count()) await goOn.first().click(); else await page.waitForTimeout(300);
  }
  await expect(said(page)).toContainText(text);
}
/** Kite's key `name`, pressed once a crew member's word before it has been gone on from. */
async function press(page, name) {
  await goOnTo(page, name);
  await keyNamed(page, name).click();
}
/**
 * The key `name`: in Kite's column, or, where it is the one key after a crew member's last line, in the conversation
 * beside that line (play-through 4, item 17).
 */
const keyNamed = (page, name) => page.locator('.board-kite, .board-crew').getByRole('button', { name, exact: true }).first();
/** Kite's "Go on" until a key named `name` shows in his column or the conversation. */
async function goOnTo(page, name) {
  // A crew member's line between Kite's is said in COMMS: "Go on" there, or in Kite's column.
  for (let turn = 0; turn < 40; turn++) {
    if (await keyNamed(page, name).count()) return;
    const goOn = page.locator('.board-crew, .board-kite').getByRole('button', { name: 'Go on', exact: true });
    if (await goOn.count()) await goOn.first().click(); else await page.waitForTimeout(300);
  }
}

/**
 * Goal three's rail (every lamp, Handbook, Quality sheet, Music) on one row, the deck's tabs on one, and Kite's own keys
 * and those of his act whole inside the window.
 */
async function expectLaserFits(page, label) {
  await expect(page.getByRole('list', { name: 'Ship signals' }).getByRole('listitem').filter({ hasText: /^Laser/ })).toBeVisible();
  await expectOneRow(page);
  expect(new Set((await railLayout(page)).rows).size, `${label}: the rail on one row`).toBe(1);
  for (const name of ['Why?', 'Ask a follow-up', 'Where are we?']) await expect(button(kite(page), name), `${label}: ${name}`).toBeInViewport({ ratio: 1 });
  // "How much I say" too (play-through 5, item 12: under the window's foot at 1280 by 720).
  await expect(kite(page).getByLabel('How much I say'), `${label}: How much I say`).toBeInViewport({ ratio: 1 });
  await expectInView(page);
}

/** Every box and the key of every act lie inside the window; the stage is not under Kite's column. */
async function expectInView(page) {
  const viewport = page.viewportSize();
  for (const part of await kite(page).locator('.ni-act button, .ni-act select').all()) {
    if (!await part.isVisible()) continue;
    const box = await part.boundingBox();
    expect(box.y + box.height, await part.innerText()).toBeLessThanOrEqual(viewport.height + 1);
  }
  const stage = await page.locator('.board-studio').boundingBox();
  const column = await kite(page).boundingBox();
  expect(stage.x + stage.width).toBeLessThanOrEqual(column.x + 1);
}

/** Text the student reads is at paragraph size: no box, key or line under 14 px. */
async function expectReadable(page) {
  const small = await page.locator('.ni-act button, .board-play-line, .ni-report-key, .ni-field select').evaluateAll(nodes => nodes
    .filter(node => node.getClientRects().length).map(node => [node.textContent.trim().slice(0, 40), parseFloat(getComputedStyle(node).fontSize)])
    .filter(([, size]) => size < 14));
  expect(small).toEqual([]);
}

/**
 * Every word of the instruments stands on one line: none is broken inside, as "(estimate" and "d)" once were. Each word
 * of each text is measured as a range; a word over two lines has two boxes.
 */
async function expectWordsWhole(page) {
  const broken = await page.locator('.board-gauge').evaluateAll(gauges => gauges.flatMap(gauge => {
    const found = [];
    const walker = document.createTreeWalker(gauge, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement.getClientRects().length) continue;
      for (const match of node.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const lines = new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top)));
        if (lines.size > 1) found.push(match[0]);
      }
    }
    return found;
  }));
  expect(broken).toEqual([]);
}

/**
 * Words that run past the lower edge of what scrolls them say so there ("More below"), visibly, inside the part of the
 * board on screen: a gauge that scrolls by itself at its own edge, the bench of instruments at the bench's. Where all is
 * in view, nothing says so.
 */
async function expectCutSaysSo(page) {
  const found = await page.locator('.board').evaluate(board => {
    const scrolls = node => /auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1;
    const visibleWithin = (cue, view) => {
      if (!cue?.getClientRects().length) return false;
      const rect = cue.getBoundingClientRect();
      return rect.height > 0 && rect.bottom <= view.bottom + 1 && rect.top >= view.top;
    };
    const result = [];
    const bench = board.querySelector('.board-bench');
    const benchCut = scrolls(bench) && bench.scrollHeight - bench.clientHeight - bench.scrollTop > 4;
    result.push({ where: 'bench', cut: benchCut, says: visibleWithin(board.querySelector(':scope > .ni-more-bench'), bench.getBoundingClientRect()) });
    for (const gauge of bench.querySelectorAll('.board-gauge')) {
      if (!gauge.getClientRects().length || !scrolls(gauge)) continue;
      const cue = gauge.querySelector(':scope > .ni-more');
      const words = [...gauge.children].filter(child => child !== cue && child.getClientRects().length);
      const view = gauge.getBoundingClientRect();
      result.push({ where: gauge.dataset.gauge, cut: Math.max(...words.map(child => child.getBoundingClientRect().bottom)) > view.bottom + 4, says: visibleWithin(cue, view) });
    }
    return result;
  });
  expect(found.filter(({ cut, says }) => cut !== says)).toEqual([]);
}

/**
 * A crew member's questions that run past the panel's foot say so there ("More below"), and once scrolled to the end
 * they no longer do (usability review, 6). Where all is in view, nothing says so.
 */
async function expectCrewCutSaysSo(page, label) {
  // The questions scroll by themselves under the words (the panel never rises past the chin).
  const list = crew(page).locator('.board-crew-replies');
  const cut = () => list.evaluate(box => box.scrollHeight - box.clientHeight - box.scrollTop > 4);
  const cue = crew(page).locator('.board-crew-words').getByText('More below', { exact: false });
  if (await cut()) {
    await expect(cue, label).toBeVisible();
    const [panel, shown] = await Promise.all([list.boundingBox(), cue.boundingBox()]);
    expect(shown.y + shown.height, `${label}: the cue at the list’s foot`).toBeLessThanOrEqual(panel.y + panel.height + 1);
    expect(shown.y, `${label}: the cue over the list`).toBeGreaterThanOrEqual(panel.y);
    await list.evaluate(box => box.scrollTo({ top: box.scrollHeight, behavior: 'instant' }));
    await expect(cue, `${label}, scrolled to the end`).toBeHidden();
    await list.evaluate(box => box.scrollTo({ top: 0, behavior: 'instant' }));
  } else await expect(cue, label).toBeHidden();
}

/**
 * After a press the student's focus stays on the board: on the next control, or on what Kite or the crew just said,
 * never fallen to the page (usability review, 8). `where` narrows it to a part of the board.
 */
async function expectFocusKept(page, label, where = '.board') {
  await expect.poll(() => page.evaluate(selector => {
    const at = document.activeElement;
    return Boolean(at && at !== document.body && at.isConnected && at.closest(selector) && at.getClientRects().length);
  }, where), { message: `${label}: focus on the board`, timeout: 3000 }).toBe(true);
}

/** Go on in a conversation until `name` is offered there. */
async function talkUntil(page, name) {
  for (let turn = 0; turn < 8 && !(await button(crew(page), name).count()); turn++) {
    const goOn = button(crew(page), 'Go on');
    if (await goOn.count()) await goOn.click(); else await page.waitForTimeout(200);
  }
  await expect(button(crew(page), name)).toBeVisible();
}
/** The rail's lamp called `label`, shown or not. */
const lamp = (page, label) => page.getByRole('list', { name: 'Ship signals' }).locator('.ship-signal:not([hidden])').filter({ hasText: label });

async function playOpening(page) {
  // Sophia stands as a hologram in COMMS; the report is large on the stage, with no diagram and no lamp.
  await expect(crew(page).locator('.board-crew-name')).toHaveText('Sophia Ko');
  await expect(page.locator('.ni-opening-report')).toBeVisible();
  await expect(page.locator('.ni-studio-frame')).toHaveClass(/is-behind/);
  await expect(page.getByRole('list', { name: 'Ship signals' }).locator('.ship-signal:not([hidden])')).toHaveCount(0);
  for (let line = 1; line <= 37; line++) await expect(page.getByRole('button', { name: new RegExp(`^Line ${line}: \\d+$`) })).toBeInViewport({ ratio: 1 });
  for (let turn = 0; turn < 5 && !(await crew(page).getByText('Press the first line that can’t be right.').count()); turn++) await button(crew(page), 'Go on').click();
  // Line seven first, then five: each answered for what it is.
  await page.getByRole('button', { name: 'Line 7: 19', exact: true }).click();
  await expect(crew(page).locator('.board-crew-said')).toContainText('You read further than I did');
  await page.getByRole('button', { name: 'Line 5: 12', exact: true }).click();
  await expect(crew(page).locator('.board-crew-said')).toContainText('Yes, that one. Twelve.');
  // Each line found says so in words, not by an outline alone (play-through 4, item 29).
  for (const name of ['Line 7: 19 · found', 'Line 5: 12 · found']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await talkUntil(page, 'Has it ever miscounted before?');
  await button(crew(page), 'Has it ever miscounted before?').click();
  await expect(crew(page).locator('.board-crew-said')).toContainText('Never. Years of counts');
  await talkUntil(page, 'Go on');
  await button(crew(page), 'Go on').click();
  await expect(crew(page).locator('.board-crew-said')).toContainText('He’ll show you the inside.');
  await button(crew(page), 'Go on').click();
  await expectFocusKept(page, 'after the opening’s last Go on', '.board-kite');
  // The hand-over: the report on the deck, the found line carrying what Sophia said; seven boxes, the ends named.
  await expect(page.locator('.ni-report')).toContainText('Line 5: 12 · Sophia counted 11');
  await expect(stage(page).getByRole('button', { name: 'Optical camera', exact: true })).toBeVisible({ timeout: 30000 });
  await expect(stage(page).getByRole('button', { name: 'Report', exact: true })).toBeVisible();
  await expect(stage(page).getByRole('button', { name: /not named yet/ })).toHaveCount(5);
  await expect(kite(page)).toContainText('Burst five has one dim too many. Find where it comes from.');
  await expectOneRow(page);
}

async function playWalk(page) {
  // Names come as Kite reaches each box, and captions stay; "I know this" goes to the next part with all its names.
  await press(page, 'Next');
  await press(page, 'Next');
  await press(page, 'Next');
  await expect(stage(page).getByRole('button', { name: 'Calibrate', exact: true })).toBeVisible();
  await expect(stage(page).getByRole('button', { name: /not named yet/ })).toHaveCount(4);
  await press(page, 'I know this');
  for (const name of ['Drop damaged', 'Measure', 'Detect dims', 'Count bursts']) await expect(stage(page).getByRole('button', { name, exact: true })).toBeVisible();
  await expect(stage(page).getByText('subtracts the camera’s own glow')).toBeVisible();
  await expect(kite(page)).toContainText('Engineers call each step a filter');
  await press(page, 'Next');
  await expect(kite(page)).toContainText('Somewhere along this chain an eleven became a twelve.');
}

/** Through Sophia's opening (line five, her closing lines) and Kite's walk ("I know this" each part) to the search. */
async function toSearch(page) {
  await page.getByRole('button', { name: /^Line 5: 12( · found)?$/ }).click({ timeout: 30000 });
  for (let turn = 0; turn < 10 && (await page.locator('.ni-opening-report:not([hidden])').count()); turn++) {
    const goOn = button(crew(page), 'Go on');
    if (await goOn.count()) await goOn.click(); else await page.waitForTimeout(200);
  }
  await expect(stage(page).getByRole('button', { name: 'Report', exact: true })).toBeVisible({ timeout: 30000 });
  for (let part = 0; part < 3; part++) await press(page, 'I know this');
  await expect(kite(page)).toContainText('Somewhere along this chain an eleven became a twelve.');
}

async function playUnderstand(page) {
  await playOpening(page);
  await playWalk(page);
  await press(page, 'Where would you start?');
  await expect(said(page)).toContainText('From Report backwards');
  await expectFocusKept(page, 'after “Where would you start?”', '.board-kite');
  // Any pipe first: one from the middle; the deck shows burst five.
  await pressPipe(page, /^Pipe from Measure to Detect dims/);
  // Kite names the pipe; the deck shows what went through it (pedagogy review, finding 8).
  await expect(said(page)).toContainText('Out of Measure: one number for each frame.');
  await expect(said(page)).not.toContainText('Twelve dips');
  await expect(page.locator('.ni-stream')).toContainText('186 numbers, one for each frame');
  await pressPipe(page, /^Pipe from Calibrate to Drop damaged/);
  await expect(page.locator('.ni-stream')).toContainText('186 frames. All fit their checksum. 1 is black.');
  await pressPipe(page, /^Pipe from Optical camera to Calibrate/);
  await expect(said(page)).toContainText('What did Calibrate do?');
  // A pipe pressed again keeps Kite's question with its answers (usability review, blocking 2).
  await pressPipe(page, /^Pipe from Measure to Detect dims/);
  await expect(kite(page)).toContainText('What did Calibrate do?');
  // A wrong answer: its feedback, and the other two answers stay, under the question (pedagogy review, finding 2).
  await press(page, 'It repaired the frame.');
  await expect(said(page)).toContainText('nothing was mended');
  await expect(kite(page)).toContainText('What did Calibrate do?');
  await expect(button(kite(page), 'It repaired the frame.')).toHaveCount(0);
  await press(page, 'It gave every frame a new checksum.');
  // Then Kite asks what Measure makes of a black frame (it was his statement before).
  await goOnTo(page, 'It adds a dip: no light reads as zero.');
  await expect(kite(page)).toContainText('what does a black frame do to the count?');
  await press(page, 'It adds a dip: no light reads as zero.');
  await goOnTo(page, 'Move a filter.');
  // The deck shows a pipe the move will take away (pressed again, nothing new is said).
  await pressPipe(page, /^Pipe from Calibrate to Drop damaged/);
  await expect(page.locator('.ni-stream-pipe')).toHaveText('Calibrate → Drop damaged');
  await press(page, 'Move a filter.');
  await expect(said(page)).toContainText('press Move beside it, then press the pipe it should sit in');
  // No ports until the first move: refused, they come on and Kite says what they are before the refusal.
  await moveOnStage(page, 'Measure', /^Pipe from Optical camera to Calibrate/);
  await expect(said(page)).toContainText('The small squares on a box are its ports');
  await expect(said(page)).toContainText('That doesn’t fit: Calibrate can’t read one number per item');
  await moveOnStage(page, 'Drop damaged', /^Pipe from Optical camera to Calibrate/);
  await expect(said(page)).toContainText('Neither filter changed.');
  // That pipe is gone: the deck no longer names it (usability review, 22).
  await expect(page.locator('.ni-stream')).not.toContainText('Calibrate → Drop damaged');
  for (const line of [5, 7]) await page.getByRole('button', { name: new RegExp(`^Line ${line}:`) }).click();
  await press(page, 'Done');
  await expect(lamp(page, 'Count')).toHaveCount(0);
  await press(page, 'Replay the whole count');
  await expect(said(page)).toContainText('Both, as you expected.');
  await expect(lamp(page, 'Count')).toHaveCount(1);
  await expect(said(page)).toContainText('That lamp is Count.');
  await expect(page.locator('.ni-report-line[data-wrong]')).toHaveCount(0);
  await goOnTo(page, 'Show Sophia');
  await press(page, 'Show Sophia');
  // Sophia reads the primes in her talk; then Kite asks why the order mattered, with three answers.
  const why = button(kite(page), 'Drop damaged needs the camera’s own checksum, and Calibrate replaces it.');
  for (let turn = 0; turn < 10 && !(await why.count()); turn++) {
    const goOn = page.locator('.board-crew, .board-kite').getByRole('button', { name: 'Go on', exact: true });
    if (await goOn.count()) await goOn.first().click(); else await page.waitForTimeout(300);
  }
  await expect(kite(page)).toContainText('Why did the order matter?');
  await why.click();
  // The student's answer is the find; Kite confirms it and offers Requirements.
  await expect(button(kite(page), 'On to Requirements')).toBeVisible();
}

async function playRequirements(page) {
  await press(page, 'On to Requirements');
  await expect(said(page)).toContainText('ask Sophia and Mara what they need.');
  // Nothing is pinned before the first interview: the student's questions fill the Facts page (play-through 4, item 2).
  await expect(page.locator('.board-gauge[data-gauge="ni-facts"] li')).toHaveCount(0);
  await press(page, 'Talk to Sophia');
  await expect(crew(page).locator('.board-crew-reply').first()).toBeVisible();
  await expectNextInView(page, 'Sophia’s questions');
  await expectCrewCutSaysSo(page, 'Sophia’s questions');
  await talkPress(page, 'The heat camera is new out there. Do you need a heat reading for every single dim?');
  // Her answer is pinned at once: the Facts page is offered in this phase (pedagogy review, finding 4).
  await expect(page.locator('.board-gauge[data-gauge="ni-facts"]')).toContainText('Nine in ten dims with a heat reading are enough.');
  await talkPress(page, 'Thank you');
  // Sophia's goodbye stays until the student goes on.
  await goOnTo(page, 'Talk to Mara');
  await press(page, 'Talk to Mara');
  await expect(crew(page).locator('.board-crew-reply').first()).toBeVisible();
  await goOnTo(page, 'Is the heat camera the same kind as the optical one?');
  await expectNextInView(page, 'Mara’s five questions');
  await expectCrewCutSaysSo(page, 'Mara’s questions');
  // No "A" on the stage before Mara has said the heat camera writes its own format.
  await expect(stage(page).getByRole('button', { name: 'Calibrate', exact: true })).toBeVisible();
  await talkPress(page, 'Is the heat camera the same kind as the optical one?');
  await goOnTo(page, 'Thank you');
  await expectNextInView(page, 'Mara’s answer and the questions left');
  // The student's own words stood while said; her answer took their place (play-through 4, item 27).
  await expect(crew(page).locator('.board-crew-asked')).toBeHidden();
  await talkPress(page, 'Thank you');
  // As her talk ends (her goodbye, then "Go on") Kite names the formats, and the three filters carry their letter.
  await button(crew(page), 'Go on').click();
  await expect(kite(page)).toContainText('I’ll call the optical camera’s format A and the heat camera’s B.');
  for (const name of ['Calibrate A', 'Drop damaged A', 'Measure A']) await expect(stage(page).getByRole('button', { name, exact: true })).toBeVisible();
  await expectOneRow(page);
  await goOnTo(page, 'Take Malik’s call');
  await press(page, 'Take Malik’s call');
  await talkPress(page, 'Thank you');
  await goOnTo(page, 'Read the scenarios');
  await press(page, 'Read the scenarios');
  // Mara was asked only about the format: no card rests on what she never said; Kite sends the student back to her
  // by name, and she greets in her own words (play-through 5, item 1).
  await expect(said(page)).toContainText('The first scenario needs two things from Mara: what else is coming, and how much of my time is left.');
  await expect(keyNamed(page, 'Mara gets one more instrument working, in its own format')).toHaveCount(0);
  await press(page, 'Talk to Mara');
  await expect(crew(page)).toContainText('Sure. What do you need?');
  await talkPress(page, 'Once the heat camera works, what else is coming for this chain?');
  await goOnTo(page, 'Kite has to write whatever we design. How much of his time is there before dawn?');
  await talkPress(page, 'Kite has to write whatever we design. How much of his time is there before dawn?');
  await goOnTo(page, 'Thank you');
  await talkPress(page, 'Thank you');
  await goOnTo(page, 'Mara gets one more instrument working, in its own format');
  // One empty part at a time, its cards in Kite's column, all of them in view.
  await press(page, 'Mara gets one more instrument working, in its own format');
  await expectInView(page);
  await press(page, 'within what Kite has left of his 70 minutes before dawn');
  // The no-heat measure needs Sophia's answer about when, which was not asked: Kite sends the student back to her.
  await goOnTo(page, 'Talk to Sophia');
  await expect(said(page)).toContainText('you haven’t asked her yet. Ask her.');
  await press(page, 'Talk to Sophia');
  await talkPress(page, 'At dawn you’ll be watching the star yourself. When do you need each burst’s line?');
  await talkPress(page, 'Thank you');
  await goOnTo(page, 'a replay of the probe’s recording, the count’s last four bursts');
  await press(page, 'a replay of the probe’s recording, the count’s last four bursts');
  // Both performance measures are the student's to fill: a wrong card first, then the right ones.
  await press(page, 'give every dim a heat reading');
  await expect(crew(page)).toContainText('nine in ten is enough');
  await goOnTo(page, 'give at least nine in ten of the dims a heat reading');
  await press(page, 'give at least nine in ten of the dims a heat reading');
  await goOnTo(page, 'put every line in the report before the next burst ends');
  await press(page, 'put every line in the report before the next burst ends');
  await goOnTo(page, 'Show Sophia and Mara');
  await press(page, 'Show Sophia and Mara');
  // Mara's last line is said in COMMS; then Kite's column offers Design.
  await goOnTo(page, 'On to the design');
  await expect(keyNamed(page, 'On to the design')).toBeVisible();
}

async function playDesign(page) {
  await press(page, 'On to the design');
  await expect(said(page)).toContainText('New in the diagram: the heat camera. Press it.');
  // No «source» or «sink» and no Heat or Dawn lamp until Kite names them.
  await expect(stage(page).getByText(/«(data )?(source|sink)»/)).toHaveCount(0);
  expect((await railLayout(page)).items).not.toContain('Dawn');
  await pressBox(page, 'Heat camera');
  await expect(kite(page)).toContainText('this is the second');
  await expect(stage(page).getByText(/«(data )?source»/)).toHaveCount(2);
  await expect(stage(page).getByText(/«(data )?sink»/)).toHaveCount(1);
  // The Report page has the heat column Sophia asked for, empty.
  await expect(page.locator('.ni-report')).toContainText('heat: none yet');
  await kiteSays(page, 'at least nine in ten dims');
  await goOnTo(page, 'Replay both recordings');
  await expect(said(page)).toContainText('Press Filters on the diagram’s bar.');
  // Heat by two copies, on the stage: Measure B after the heat camera, Calibrate B before it, Match into the counted
  // stream, and Measure B into Match's second port. Each edit is answered with what changed.
  // The list opens with the two ways to give heat what optical has; nothing joins two cameras yet (pedagogy 6).
  await stage(page).getByRole('button', { name: /^Filters/ }).click();
  for (const heading of ['For the heat camera only', 'For any camera', 'In the chain already']) await expect(stage(page).getByText(heading, { exact: true })).toHaveCount(1);
  await expect(stage(page).getByText('To bring two cameras’ data together', { exact: true })).toHaveCount(0);
  await addOnStage(page, 'Measure B', 'Heat camera');
  // Measure B hands on to nothing: the group that brings two cameras' data together comes; the first filter taken brings
  // Kite's two ways and the replay's cost.
  await expect(said(page)).toContainText('There are two ways to give the heat camera');
  await stage(page).getByRole('button', { name: /^Filters/ }).click();
  for (const heading of ['For the heat camera only', 'For any camera', 'To bring two cameras’ data together', 'In the chain already']) await expect(stage(page).getByText(heading, { exact: true })).toHaveCount(1);
  await stage(page).getByRole('button', { name: /^Filters/ }).click();
  // After the first filter: replays are free, Kite spends minutes only on "Build it".
  await goOnTo(page, 'Replay both recordings');
  await expect(said(page)).toContainText('I only spend my minutes when you say “Build it”.');
  await addOnStage(page, 'Calibrate B', /^Pipe from Heat camera to Measure B/);
  await expect(said(page)).toContainText('Calibrate B added.');
  await addOnStage(page, 'Match', /^Pipe from Detect dims to Count bursts/);
  await expect(said(page)).toContainText('Match holds each dim until its heat numbers come');
  // Match shows its two inputs as two named ports (drawn, not controls: the stage keeps ports from screen readers).
  for (const port of ['dims', 'readings']) await expect(stage(page).getByText(port, { exact: true })).toBeVisible();
  await connectOnStage(page, 'Measure B', 'Match');
  await expect(said(page)).toContainText('Measure B now feeds Match');
  await press(page, 'Replay both recordings');
  // Match starts with no wait: no dim gets heat. The student sets the wait from Mara's numbers and replays.
  await expect(said(page)).toContainText('So every dim was gone before its heat arrived: 0 of 596.', { timeout: 30000 });
  // The first replay: Kite names the Scenarios page and the two lamps it lights, then the page that adds up his
  // minutes, each when it first has something to show (pedagogy 5); the rail stays on one row.
  await goOnTo(page, 'Replay both recordings');
  await expect(said(page)).toContainText('Load and minutes, below, adds up my minutes for this design.');
  await compareWaits(page);
  const lit = await railLayout(page);
  expect(lit.items).toEqual(expect.arrayContaining(['Count', 'Heat', 'Dawn']));
  expect(new Set(lit.rows).size, 'the rail on one row').toBe(1);
  await expectOneRow(page);
  await expectTitleRow(page);
  await kite(page).getByLabel('Match (heat) waits up to').selectOption('600');
  await press(page, 'Replay both recordings');
  await expect(said(page)).toContainText('Goal one.', { timeout: 30000 });
  if (floors.has(page)) await expectStageReadable(page, 'goal one built');
  // The table's reaction follows at once (no "Read the table"); the table, the processors and the clock in view.
  await goOnTo(page, 'Build it');
  await compareForecasts(page);
  // No Drop damaged on heat: Kite warns before "Build it", and the Scenarios page counts what got in (pedagogy 3).
  await expect(said(page)).toContainText('the heat branch has no Drop damaged. 8 damaged frames reached the report on the probe’s recording.');
  await expect(page.locator('.ni-scenario-table')).toContainText('30 for this design + about 23 for one more instrument');
  await expect(page.locator('.ni-scenario-table tr').filter({ hasText: 'Damaged frames in the report' })).toContainText(/8\s*got in/);
  // The scenarios are a page of the deck; Kite's minutes and each processor's load stand on the rail, in words.
  await page.getByRole('group', { name: 'Instruments' }).getByRole('button', { name: /^Scenarios/ }).click();
  await expect(page.locator('.board-gauge[data-gauge="ni-table"]')).toBeInViewport({ ratio: 0.9 });
  // Every verdict of the table reads without scrolling the page.
  await expect(page.locator('.ni-scenario-table tr').last()).toBeInViewport({ ratio: 1 });
  const rail = page.getByRole('list', { name: 'Ship signals' });
  await expect(rail.getByRole('listitem').filter({ hasText: /^Dawn: \d+ min$/ })).toBeInViewport();
  // The processors' bars wait until Kite speaks of processors (goal three's Runs on).
  await expect(rail.getByRole('listitem').filter({ hasText: /^Processor 1/ })).toHaveCount(0);
  await expectWordsWhole(page);
  await expectCutSaysSo(page);
  await press(page, 'Build it');
  if (floors.has(page)) await expectStageReadable(page, 'goal two, heat built');
  await press(page, 'Show Sophia the probe’s lines');
  await press(page, 'Take Mara’s call');
  await talkPress(page, 'Sophia, what would the laser tell you about the plates?');
  // Sophia answers in COMMS once the student's question has been said (3.3 s of their voice, after it loads); after
  // "Go on", Kite's column.
  await expect(crew(page).locator('.board-crew-said')).not.toBeEmpty({ timeout: 15000 });
  await kiteSays(page, 'Runs on');
  // The laser arrives: its lamp and the processors' join the rail, and nothing wraps or is cut (play-through 4, item 6:
  // the bar went to two rows and Kite's Why? / Ask a follow-up / Where are we? row was cut at 1280 by 720).
  await expectLaserFits(page, 'the laser arrives');
  await addOnStage(page, 'Measure C', 'Ranging laser');
  await addOnStage(page, 'Drop damaged C', /^Pipe from Ranging laser to Measure C/);
  await addOnStage(page, 'Match', /^Pipe from Match \(heat\) to Count bursts/);
  await connectOnStage(page, 'Measure C', 'Match');
  if (floors.has(page)) await expectStageReadable(page, 'goal three, building the laser’s branch');
  // Match's window has no control on its card: it is set in Kite's column.
  await kite(page).getByLabel('Match (laser) waits up to').selectOption('0');
  // Runs on, from Kite's column: the whole laser branch to the spare, and back.
  for (const signal of [/Processor 1: (\d+ %(, late)?|no reading)$/, /Processor 2: (\d+ %(, late)?|no reading)$/]) await expect(page.getByRole('list', { name: 'Ship signals' }).getByRole('listitem').filter({ hasText: signal })).toBeInViewport();
  await expectOneRow(page);
  expect(new Set((await railLayout(page)).rows).size, 'the rail on one row, processors in').toBe(1);
  await kite(page).getByLabel('Runs on, for').selectOption({ label: 'The whole laser branch' });
  await press(page, 'Processor 2, the spare');
  await expect(said(page)).toContainText(/processor (2|two) now/i);
  // The spare is Malik's: he calls at once, and the student answers him.
  await talkPress(page, 'It doesn’t need it. I’ll put it back on processor one.');
  await goOnTo(page, 'Replay both recordings');
  await kite(page).getByLabel('Runs on, for').selectOption({ label: 'The whole laser branch' });
  await press(page, 'Processor 1');
  await expect(said(page)).toContainText(/processor (1|one) now/i);
  await expectNextInView(page, 'the laser round');
  await press(page, 'Replay both recordings');
  await expect(said(page)).toContainText('It holds on one processor', { timeout: 30000 });
  await press(page, 'Build it');
  await press(page, 'Show Sophia the laser’s lines');
  if (floors.has(page)) await expectStageReadable(page, 'goal three built, the laser’s row');
  // Sophia reads the laser's lines in COMMS; then Kite's column offers the review.
  await goOnTo(page, 'On to the review');
  await expect(keyNamed(page, 'On to the review')).toBeVisible();
}

/** Two optional checks on the same board, operated with the keyboard before committing a build. */
async function compareWaits(page) {
  const open = button(page, 'Compare waits');
  await open.press('Enter');
  const example = page.getByRole('region', { name: 'How long should Match wait?' });
  await expect(example.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(example).toContainText('Your replay had 0 of 596');
  const longest = example.getByRole('button', { name: /^2000 ms/ });
  await expect(longest).toBeHidden();
  await example.getByRole('button', { name: /^More dims get heat and a report can arrive late/ }).press('Space');
  await expect(example).toContainText('537 of 596');
  await longest.press('Enter');
  await expect(example.getByRole('status').filter({ hasText: /8 extra readings/ })).toContainText('after the next burst');
  await example.getByRole('button', { name: /^600 ms/ }).press('Enter');
  await expect(example.getByRole('status').filter({ hasText: /567 reaches 537/ })).toContainText('every line is on time');
  await audit(page, 'exercise 2, compare waits after replay');
  await button(example, 'Back to the diagram').press('Enter');
  await expect(open).toBeFocused();
  await expect(page.getByLabel('Match (heat) waits up to')).toHaveValue('0');
}

async function compareForecasts(page) {
  const open = button(page, 'Compare forecasts');
  await open.press('Enter');
  const example = page.getByRole('region', { name: 'Which design fits before dawn?' });
  await expect(example).toContainText('Your design costs 30 minutes now and about 23');
  await example.getByRole('button', { name: /same Unpack handles/ }).press('Enter');
  await expect(example.getByRole('status')).toContainText('Which part reads the raw file');
  await example.getByRole('button', { name: /new Unpack lets Kite reuse/ }).press('Enter');
  await expect(example.getByRole('status')).toContainText('62 minutes, compared with 75');
  await audit(page, 'exercise 2, compare forecasts before building');
  await button(example, 'Back to the diagram').press('Enter');
  await expect(open).toBeFocused();
  await expect(button(page, 'Build it')).toBeEnabled();
}

async function playReview(page) {
  await press(page, 'On to the review');
  await press(page, 'Show me the patch');
  if (floors.has(page)) await expectStageReadable(page, 'the review');
  // The student looks for the problem; the newer camera comes only as Kite's confirmation (play-through 5, item 9).
  await expect(kite(page)).toContainText('Do you see a problem with this change?');
  await expect(kite(page)).not.toContainText('newer');
  await press(page, 'Report reads the camera’s raw file itself. A camera with a new format would break it.');
  // Kite names the hidden dependency, then the student decides; the report shows Mara's new camera replayed with the
  // patch kept.
  await goOnTo(page, 'Keep the patch');
  await expect(kite(page)).toContainText('Your call. Kept, Sophia has the exposure tonight');
  await press(page, 'Keep the patch');
  await expect(page.locator('.ni-report')).toContainText('exposure unreadable');
  if (floors.has(page)) await expectStageReadable(page, 'the review, the patch kept');
  await expect(stage(page).getByText('Kite’s patch: reads the raw file')).toBeVisible();
  await press(page, 'Answer Mara');
  await expectNextInView(page, 'Mara’s question');
  await talkPress(page, 'Up to three seconds late, whenever the panels’ reading is late.');
  // Mara asks where the alarm should read: the student presses a pipe of her power log, drawn as three boxes.
  const log = page.getByRole('group', { name: 'Mara’s power log' });
  // It stands under her words once the student's own line has been said.
  await expect(log).toBeVisible({ timeout: 30000 });
  await log.getByRole('button', { name: /^Pipe from Pairing/ }).click();
  await expect(page.locator('.board-crew')).toContainText('That’s where it reads now');
  await expect(log.getByRole('button', { name: /^Pipe from Pairing/ })).toHaveCount(0);
  await log.getByRole('button', { name: 'Pipe from Battery to Pairing' }).click();
  await expect(page.locator('.board-crew')).toContainText('straight from the battery');
  await expectNextInView(page, 'after Mara’s answer');
  // Mara's reply, then Kite's: "Go on" wherever it stands, until the record opens over the stage.
  for (let turn = 0; turn < 60 && !(await page.locator('.board-cover').isVisible()); turn++) {
    const goOn = page.getByRole('button', { name: 'Go on', exact: true });
    if (await goOn.count()) await goOn.first().click(); else await page.waitForTimeout(300);
  }
  // The record stands over the stage, with the student's own last sentence to write.
  const record = page.locator('.board-cover');
  await expect(record.getByRole('heading', { name: 'Decision record' })).toBeVisible();
  await audit(page, 'exercise 2, the decision record');
  // What the design gave up and its risks wait for the student's own sentence: the draft does not say it for them.
  await expect(record).not.toContainText('Given up:');
  await expect(record).not.toContainText('Risk');
  // An empty response gets a reminder.
  await expectNextInView(page, 'the record’s sentence');
  await expectFocusKept(page, 'the record open', '.board-cover');
  await record.getByLabel('Your last sentence').fill('  ');
  await button(record, 'Save the record').click();
  await expect(page.locator('.board-cover')).toContainText('Write it as a whole sentence');
  // The student can answer briefly and expand after comparing.
  await expect(record.getByLabel('Your last sentence')).toBeFocused();
  await page.locator('.board-cover').getByLabel('Your last sentence').fill('Skipping calibration frees Malik’s spare.');
  await button(page.locator('.board-cover'), 'Save the record').click();
  // Saved: Kite's sentence and the three checks under the student's, then the draft's trade-off lines. Nothing is graded.
  await expect(record.locator('.ni-record-model')).toBeVisible();
  await expect(record.locator('.ni-record-checks li')).toHaveText(['Does yours name what was given up?', 'Does it give a number?', 'Does it give a reason the crew can accept?']);
  await expect(record).toContainText('Given up:');
  await expectFocusKept(page, 'the record saved');
  // Saved, it can still be changed until Finish.
  await page.locator('.board-cover').getByLabel('Your last sentence').fill('We left the laser uncalibrated, because Sophia needs how far a plate moves, and Malik keeps his spare.');
  await button(page.locator('.board-cover'), 'Save your change').click();
  await expect(page.locator('.board-cover').getByLabel('Your last sentence')).toHaveValue(/because Sophia needs/);
  await expectFocusKept(page, 'the change saved');
  // The key that opens the record shows only while it is closed.
  await expect(button(kite(page), 'Open the decision record')).toBeHidden();
  // The Captain's closing word, then Finish, which leads into story clip 2.
  await expect(crew(page).locator('.board-crew-said')).toContainText('Thank you, architect.');
  // Kite names the style and what the student did with it, on his card beside Finish (play-through 5, items 14, 35).
  await goOnTo(page, 'Finish');
  await expect(kite(page)).toContainText('You built in the pipe-and-filter style');
  await press(page, 'Finish');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')).finished)).toContain('new-instrument');
}

for (const [width, height] of [[1360, 860], [1280, 720]]) {
  test(`a student plays the exercise from the burst of twelve to the record, at ${width} by ${height}`, async ({ page, browser }) => {
    test.setTimeout(300000);
    floors.set(page, Math.max(width >= 1360 ? 13 : 12, EXERCISE_ONE_SHARE * await exerciseOneNamesPx(browser, { width, height })));
    const errors = watchErrors(page);
    await watchWords(page);
    await page.setViewportSize({ width, height });
    await openBoard(page);
    await expectStageReadable(page, 'Understand, as found');
    await audit(page, `exercise 2, Understand, ${width}`);
    await expectInView(page);
    await expectReadable(page);
    await expectTitleRow(page);
    await playUnderstand(page);
    await expectTitleRow(page);
    expect((await wordsSeen(page)).letters, 'no format letter in Understand').toEqual([]);
    await formatsNamed(page);
    await audit(page, `exercise 2, Understand done, ${width}`);
    await playRequirements(page);
    await audit(page, `exercise 2, Requirements done, ${width}`);
    await playDesign(page);
    await expectInView(page);
    await expectReadable(page);
    await audit(page, `exercise 2, Design done, ${width}`);
    await playReview(page);
    expect((await wordsSeen(page)).ids, 'no internal id on the board').toEqual([]);
    expectNoErrors(errors);
  });
}

test('a shared store built on the stage is the game’s design: it takes Count bursts’ place, heat joins it, and the replay measures it', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await button(page, /^3\. Design/).click();
  await pressBox(page, 'Heat camera');
  await addOnStage(page, 'Measure B', 'Heat camera');
  await addOnStage(page, 'Calibrate B', /^Pipe from Heat camera to Measure B/);
  await addOnStage(page, 'Shared store', /^Pipe from Detect dims to Count bursts/);
  await expect(said(page)).toContainText('The store takes Count bursts’ place');
  await expect(said(page)).not.toContainText('no such box');
  await expect(stage(page).getByRole('button', { name: 'Count bursts', exact: true })).toHaveCount(0);
  await connectOnStage(page, 'Measure B', /^Shared store, a data store$/);
  await expect(said(page)).toContainText('Measure B now feeds Shared store');
  await press(page, 'Replay both recordings');
  // The replay measured the design on the stage: the store's, with heat on the probe's recording.
  await expect(page.locator('.ni-scenario-table')).not.toContainText('not replayed', { timeout: 30000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')).products['new-instrument'].board.ni.design);
  expect(saved.some(event => event.kind === 'edit' && (event.edits ?? [event.edit]).some(edit => edit.filter === 'store'))).toBe(true);
  expectNoErrors(errors);
});

test('the phase, the design and the stage’s view come back after a reload; Undo takes back an edit', async ({ page }) => {
  test.setTimeout(180000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await playUnderstand(page);
  await playRequirements(page);
  await press(page, 'On to the design');
  await pressBox(page, 'Heat camera');
  await addOnStage(page, 'Measure B', 'Heat camera');
  await addOnStage(page, 'Drop damaged B', /^Pipe from Heat camera to Measure B/);
  await expect(stage(page).getByRole('button', { name: 'Drop damaged B', exact: true })).toBeVisible();
  await press(page, 'Undo');
  await expect(said(page)).toContainText('Taken back.');
  await expect(stage(page).getByRole('button', { name: 'Drop damaged B', exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/phase=design/);
  await page.reload();
  await button(page, 'Skip intro').click().catch(() => {});
  await button(page, 'Continue').click().catch(() => {});
  await expect(page.getByRole('navigation', { name: 'Parts of this exercise' })).toContainText('3. Design');
  await expect(stage(page).getByRole('button', { name: 'Measure B', exact: true })).toBeVisible({ timeout: 30000 });
  await expect(kite(page).getByRole('button', { name: 'Replay both recordings' })).toBeVisible();
  expectNoErrors(errors);
});

for (const [name, viewport] of [['upright', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]]) {
  test(`a phone held ${name} reads the chain and acts on it`, async ({ page }) => {
    test.setTimeout(120000);
    const errors = watchErrors(page);
    await page.setViewportSize(viewport);
    await openBoard(page);
    // Sophia's report is taller than the phone: a line pressed far from her is answered where the student is, her words
    // and the key that goes on in view, and nothing of them over the line pressed (usability review, blocking 3).
    for (let turn = 0; turn < 5 && !(await crew(page).getByText('Press the first line that can’t be right.').count()); turn++) await button(crew(page), 'Go on').click();
    // Once found it reads "Line 7: 19 · found" (play-through 4, item 29).
    const seven = page.getByRole('button', { name: /^Line 7: 19( · found)?$/ });
    await seven.click();
    await expect(crew(page).locator('.board-crew-said')).toContainText('You read further than I did');
    await expect(crew(page).locator('.board-crew-said')).toBeInViewport({ ratio: 1 });
    if (await crew(page).locator('.board-crew-reply').count()) await expect(crew(page).locator('.board-crew-reply').first()).toBeInViewport({ ratio: 1 });
    const [pressed, words] = await Promise.all([seven.boundingBox(), crew(page).locator('.board-crew-words').boundingBox()]);
    expect(pressed.y + pressed.height <= words.y || pressed.y >= words.y + words.height, 'the line pressed is not under Sophia’s words').toBe(true);
    // Line five then; her closing lines, each with "Go on" in view.
    await page.getByRole('button', { name: 'Line 5: 12', exact: true }).click();
    await expect(crew(page).locator('.board-crew-said')).toContainText('Yes, that one. Twelve.');
    await expect(crew(page).locator('.board-crew-said')).toBeInViewport({ ratio: 1 });
    await expect(crew(page).locator('.board-crew-reply').first()).toBeInViewport({ ratio: 1 });
    await toSearch(page);
    // The row is wider than the phone: the student slides it until the box is in view, then presses it.
    await slideIntoView(page, 'Drop damaged');
    await pressBox(page, 'Drop damaged');
    await expect(said(page)).toContainText('It works out each frame’s checksum again and compares.');
    // Nothing of the page is wider than the window: the stage scrolls sideways inside itself.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
    await expectReadable(page);
    // In Design, Kite comes right after the stage, and every deck page fits the screen's width.
    await button(page, /^3\. Design/).click();
    // Without Mara's answer about the format, Kite names the formats before Design's first step.
    await expect(said(page)).toContainText('I’ll call the optical camera’s format A and the heat camera’s B.');
    const top = async locator => (await locator.boundingBox()).y;
    expect(await top(kite(page))).toBeLessThan(await top(page.locator('.board-gauge[data-gauge="ni-table"]')));
    for (const id of ['ni-table', 'ni-load', 'ni-facts']) {
      const box = await page.locator(`.board-gauge[data-gauge="${id}"]`).boundingBox();
      expect(box.x + box.width, id).toBeLessThanOrEqual(viewport.width + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
    expectNoErrors(errors);
  });
}

test('Sophia is cast on the board like the rest of the crew: her live face draws every frame without an error', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  // With motion, as most students play: her face acts each frame (board-crew-acting.mjs), which reduced motion skips.
  await openBoard(page, { motion: 'no-preference' });
  const face = page.locator('.board-crew-face').first();
  await expect(face).toHaveAttribute('data-live', '', { timeout: 20000 });
  await page.waitForTimeout(3000);
  expectNoErrors(errors);
});

test('Kite’s follow-ups offer only terms said by now, open exercise 2’s pictures on the stage, and hold back one that would give away what is still to find', async ({ page }) => {
  test.setTimeout(90000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  const ask = async question => {
    const list = kite(page).locator('.board-kite-follow');
    if (!await list.isVisible()) await press(page, 'Ask a follow-up');
    await button(list, question).click();
  };
  await toSearch(page);
  const picture = page.locator('.board-stage-picture');
  // The list holds only terms already said (play-through 4, item 5): filter and checksum, not a port (said at the first
  // move) nor Match (met in Design).
  const scrolled = () => kite(page).evaluate(column => column.scrollTop);
  const before = await scrolled();
  await press(page, 'Ask a follow-up');
  const list = kite(page).locator('.board-kite-follow');
  for (const question of ['What is a filter?', 'What is a checksum?', 'What is the camera’s own glow?']) await expect(button(list, question)).toBeVisible();
  for (const question of ['What is a port?', 'What is a stream?', 'Why does Match wait?']) await expect(button(list, question)).toHaveCount(0);
  // What a filter is: the answer, but not the picture of the whole chain, which names what the search is about.
  await ask('What is a filter?');
  await expect(kite(page)).toContainText('A filter takes items in, does one job with them, and sends results on.');
  await expect(picture).toHaveCount(0);
  await press(page, 'Back to where we were');
  // Back where the student was: the list closed, the column scrolled as before, focus on the key that opened it.
  await expect(button(kite(page), 'Ask a follow-up')).toBeFocused();
  await expect.poll(scrolled).toBe(before);
  await expect(kite(page)).toContainText('Somewhere along this chain an eleven became a twelve.');
  // A typed question no follow-up answers: a plain sentence, with no word the student has not met, and Kite's header
  // and goal stay in view (play-through 5, item 10).
  await press(page, 'Ask a follow-up');
  await kite(page).getByRole('textbox').fill('Why does line 7 say 19 when it should be 17?');
  await kite(page).getByRole('textbox').press('Enter');
  await expect(kite(page)).toContainText('I can’t answer that one from here.');
  await expect(kite(page)).not.toContainText('a background');
  await expect(kite(page).getByRole('heading', { name: 'Kite · Your guide' })).toBeInViewport();
  await expect(kite(page).getByText('Burst five has one dim too many.', { exact: false }).first()).toBeInViewport();
  await press(page, 'Back to where we were');
  // In Design, once a Match is on the stage: why it waits, with its picture, described in words and gone with the answer.
  await button(page, /^3\. Design/).click();
  await pressBox(page, 'Heat camera');
  await addOnStage(page, 'Measure B', 'Heat camera');
  await addOnStage(page, 'Match', /^Pipe from Detect dims to Count bursts/);
  await ask('Why does Match wait?');
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute('aria-label', /pairs them by time/);
  await expect(page.frameLocator('iframe.sgc-frame').locator('html')).toHaveClass(/sgc-ready/);
  await audit(page, 'exercise 2, a concept picture');
  await press(page, 'Back to where we were');
  await expect(picture).toHaveCount(0);
  expectNoErrors(errors);
});

/**
 * Every turn of a conversation, with the voices playing as a student hears them: after each of the student's presses
 * a control shows within the time limit, in the conversation or, once it has ended, in Kite's column.
 */
async function nextControl(page, limitMs = 25000) {
  const shown = page.locator('.board-crew button:visible, .board-kite .ni-act button:visible');
  // "Skip" stands alone while the student's question and the answer are said: the control comes after them.
  await expect(shown.filter({ hasNotText: /^Skip$/ }).first(), 'a control after the line').toBeVisible({ timeout: limitMs });
  return shown;
}
/** Asks every question the open conversation offers, one after the other, then thanks; "Go on" whenever it is offered. */
async function askEverything(page) {
  for (let turn = 0; turn < 40; turn++) {
    const shown = await nextControl(page);
    const labels = await shown.allTextContents();
    const next = labels.find(label => label === 'Go on') ?? labels.find(label => !['Thank you', 'Skip'].includes(label)) ?? labels.find(label => label === 'Thank you');
    if (!next) return;
    const inTalk = await page.locator('.board-crew').isVisible();
    await page.locator('.board-crew button:visible, .board-kite .ni-act button:visible').filter({ hasText: next }).first().click();
    if (next === 'Thank you' || !inTalk) return;
  }
}

test('every line of every conversation leads to a control, with the voices playing', async ({ page }) => {
  test.setTimeout(400000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, { motion: 'no-preference' });
  await page.getByRole('button', { name: /^2\. Requirements/ }).click();
  for (const who of ['Mara', 'Sophia']) {
    // After Mara's talk Kite names the formats first.
    await goOnTo(page, `Talk to ${who}`);
    await press(page, `Talk to ${who}`);
    await askEverything(page);
  }
  // Malik's call, and what follows it, to the sorting.
  await press(page, 'Take Malik’s call');
  await askEverything(page);
  await nextControl(page);
  expectNoErrors(errors);
});

test('the console prints light: dark ink on paper, and the Studio’s frame left out as for exercise 1', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await expect(stage(page).getByRole('button', { name: 'Report', exact: true })).toBeVisible({ timeout: 30000 });
  await page.emulateMedia({ media: 'print', reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  const printed = await page.evaluate(() => ({
    ink: getComputedStyle(document.querySelector('h1')).color,
    frame: document.querySelector('.ni-studio-frame iframe').getClientRects().length,
  }));
  const [r, g, b] = printed.ink.match(/\d+/g).map(Number);
  expect(r + g + b, printed.ink).toBeLessThan(120);
  expect(printed.frame).toBe(0);
});


test('the stage moves, and holds still with the game’s still pictures: counts a second instead of moving items', async ({ page }) => {
  test.setTimeout(90000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, { motion: 'no-preference' });
  // Items move in Design, where they show what an edit or a replay does.
  await button(page, /^3\. Design/).click();
  await expect(stage(page).getByText(/^10 times slower than real time\./)).toBeVisible({ timeout: 30000 });
  await page.evaluate(() => document.documentElement.classList.add('still'));
  await expect(stage(page).getByText(/^Still: items a second/)).toBeVisible();
  await page.evaluate(() => document.documentElement.classList.remove('still'));
  await expect(stage(page).getByText(/^10 times slower than real time\./)).toBeVisible();
  expectNoErrors(errors);
});

test('in Understand the chain stands still: no moving items, and nothing on the stage changes while the student does nothing', async ({ page }) => {
  test.setTimeout(90000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, { motion: 'no-preference' });
  await toSearch(page);
  await expect(stage(page).getByText('times slower than real time')).toHaveCount(0);
  await page.waitForTimeout(1500);
  // The ring that marks a part Kite names pulses twice when he names it, then stands still: that is the stage answering
  // the student, not moving by itself. The pictures are taken once every animation on the stage has run out; one that
  // never does (a stage that moves by itself) fails here.
  await expect.poll(() => studioFrame(page).evaluate(() => document.getAnimations().filter(item => item.playState === 'running').map(item => item.animationName ?? item.constructor.name)), { timeout: 5000 }).toEqual([]);
  const frames = [];
  for (let shot = 0; shot < 3; shot++) {
    frames.push(await stagePicture(page));
    await page.waitForTimeout(400);
  }
  for (const frame of frames.slice(1)) expect(await changedPixels(page, frames[0], frame), 'pixels of the stage changed between two frames').toBe(0);
  expectNoErrors(errors);
});

/** The stage's frame as a picture, cut to the whole pixels inside it (a half pixel at its edge shows the board behind). */
async function stagePicture(page) {
  const box = await page.locator('.ni-studio-frame').boundingBox();
  const x = Math.ceil(box.x), y = Math.ceil(box.y);
  return page.screenshot({ animations: 'allow', clip: { x, y, width: Math.floor(box.x + box.width) - x, height: Math.floor(box.y + box.height) - y } });
}
/**
 * How many pixels differ between two pictures by more than the graphics card's own rounding: a still gradient is drawn
 * again a level or two off now and then (measured: at most 2 of 255 per channel), an item that moves changes far more.
 */
const changedPixels = (page, before, after) => page.evaluate(async ([a, b]) => {
  const load = src => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = `data:image/png;base64,${src}`; });
  const [first, second] = await Promise.all([load(a), load(b)]);
  const canvas = Object.assign(document.createElement('canvas'), { width: first.width, height: first.height });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const pixels = image => { context.clearRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0); return context.getImageData(0, 0, canvas.width, canvas.height).data; };
  const one = pixels(first), two = pixels(second);
  let changed = 0;
  for (let at = 0; at < one.length; at += 4) if (Math.max(Math.abs(one[at] - two[at]), Math.abs(one[at + 1] - two[at + 1]), Math.abs(one[at + 2] - two[at + 2])) > 8) changed++;
  return changed + Math.abs(first.width * first.height - second.width * second.height);
}, [before.toString('base64'), after.toString('base64')]);

for (const [width, height] of [[1360, 860], [1280, 720]]) test(`a student who skips to Design sees every name, mark and lamp at once, at ${width} by ${height}`, async ({ page }) => {
  test.setTimeout(90000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width, height });
  await openBoard(page);
  await button(page, /^3\. Design/).click();
  await expect(stage(page).getByRole('button', { name: 'Heat camera', exact: true })).toBeVisible({ timeout: 30000 });
  await expect(stage(page).getByText(/«(data )?source»/)).toHaveCount(2);
  await expect(stage(page).getByText(/«(data )?sink»/)).toHaveCount(1);
  const rail = await railLayout(page);
  // The processors' lamps read "Proc. 1" and "Proc. 2" so the title and every lamp share one row; a screen reader
  // hears the full words (usability review, 10).
  expect(rail.items).toEqual(expect.arrayContaining(['Dawn', 'Proc. 1', 'Proc. 2']));
  for (const name of ['Processor 1', 'Processor 2']) await expect(page.getByRole('list', { name: 'Ship signals' }).getByText(name, { exact: true })).toHaveCount(1);
  expect(new Set(rail.rows).size, 'the rail on one row').toBe(1);
  await expectOneRow(page);
  expectNoErrors(errors);
});

test('Escape in Kite’s column never leaves the board without asking, however often it is pressed', async ({ page }) => {
  test.setTimeout(90000);
  const errors = watchErrors(page);
  await openBoard(page);
  // The student says no each time; the room asks again at every press (play-through 4, item 4: the second press left).
  const asked = [];
  page.on('dialog', dialog => { if (/^Skip the rest of /.test(dialog.message())) return; asked.push(dialog.message()); dialog.dismiss(); });
  await button(page, /^3\. Design/).click();
  // One of Kite's own keys, there whatever his column says.
  await button(kite(page), 'Why?').focus();
  for (let press = 0; press < 3; press++) await page.keyboard.press('Escape');
  await expect.poll(() => asked.length).toBe(3);
  await expect(page.getByRole('navigation', { name: 'Parts of this exercise' })).toBeVisible();
  expectNoErrors(errors);
});

test('a student whose heat branch ends open finds the join: the refused pipe says what it needs, and Filters shows it first', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await button(page, /^3\. Design/).click();
  await expect(stage(page).getByRole('button', { name: 'Heat camera', exact: true })).toBeVisible({ timeout: 30000 });
  // Kite's copies, one after another; Measure B then hands on to nothing (play-through 4, item 1).
  await addOnStage(page, 'Drop damaged B', 'Heat camera');
  await addOnStage(page, 'Calibrate B', 'Drop damaged B');
  await addOnStage(page, 'Measure B', 'Calibrate B');
  // Connect on Measure B: no box can take its pipe, the stage says so in its bar, and Kite says what a second stream
  // needs instead (the stage's refusal `no-port` with only `from`).
  await pressBox(page, 'Measure B');
  await stage(page).getByRole('button', { name: 'Connect Measure B', exact: true }).click();
  await expect(said(page)).toContainText('A second stream needs a filter with two input ports');
  await press(page, 'Where to look');
  await expect(said(page)).toContainText('Which filter in Filters has two input ports?');
  // The list opens on the group that joins two cameras' data, in view without scrolling the list.
  await stage(page).getByRole('button', { name: /^Filters/ }).click();
  const heading = stage(page).getByText('To bring two cameras’ data together', { exact: true });
  await expect(heading).toBeInViewport({ ratio: 1 });
  const match = stage(page).getByRole('button').filter({ has: stage(page).locator('.studio-stage-palette-name').getByText('Match', { exact: true }) });
  await expect(match).toBeInViewport({ ratio: 1 });
  // The student places Match and joins Measure B to it, without Kite's third hint.
  await match.click();
  await pressPipe(page, /^Pipe from Detect dims to Count bursts/);
  await connectOnStage(page, 'Measure B', 'Match');
  await expect(said(page)).toContainText('Measure B now feeds Match');
  expectNoErrors(errors);
});

test('a reload in the middle of Kite’s walk and of the search comes back where the student was', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await page.getByRole('button', { name: 'Line 5: 12', exact: true }).click({ timeout: 30000 });
  for (let turn = 0; turn < 10 && (await page.locator('.ni-opening-report:not([hidden])').count()); turn++) {
    const goOn = button(crew(page), 'Go on');
    if (await goOn.count()) await goOn.click(); else await page.waitForTimeout(200);
  }
  // In the walk: at Calibrate, its name and caption on the stage.
  for (let step = 0; step < 3; step++) await press(page, 'Next');
  await expect(kite(page)).toContainText('Calibrate corrects the camera’s reading.');
  const back = async () => {
    await page.reload();
    await button(page, 'Skip intro').click().catch(() => {});
    await button(page, 'Continue').click().catch(() => {});
  };
  await back();
  await expect(kite(page)).toContainText('Calibrate corrects the camera’s reading.', { timeout: 30000 });
  await expect(stage(page).getByRole('button', { name: 'Calibrate', exact: true })).toBeVisible();
  await expect(stage(page).getByText('subtracts the camera’s own glow')).toBeVisible();
  // In the search: one pipe pressed, then a reload; the next pipe beside Calibrate brings Kite's question.
  for (let part = 0; part < 2; part++) await press(page, 'I know this');
  await pressPipe(page, /^Pipe from Calibrate to Drop damaged/);
  await expect(said(page)).toContainText('Out of Calibrate, on the way into Drop damaged.');
  await back();
  await expect(stage(page).getByRole('button', { name: 'Drop damaged', exact: true })).toBeVisible({ timeout: 30000 });
  await pressPipe(page, /^Pipe from Optical camera to Calibrate/);
  await expect(said(page)).toContainText('What did Calibrate do?');
  expectNoErrors(errors);
});

/**
 * Every line that appears with a speaker is spoken, and nothing spoken is cut off by the next line. The page records
 * every speech clip's request, start, pause and end, every press, and every line as it appears; each press waits until
 * nobody speaks, so a clip paused with no press since it started was cut off by the board itself.
 */
test('every line on screen with a speaker is spoken, whole, through the whole exercise', async ({ page }) => {
  test.setTimeout(2400000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.addInitScript(() => {
    const log = window.__voice = { speech: [], presses: [], lines: [], pausedBy: [] };
    const now = () => performance.now();
    const speech = el => /\/speech\/|^blob:/.test(el.currentSrc || el.src || '');
    const tracked = new WeakSet();
    window.__playing = new Set();
    const track = el => {
      if (tracked.has(el)) return;
      tracked.add(el);
      for (const kind of ['playing', 'pause', 'ended']) el.addEventListener(kind, () => {
        if (!speech(el)) return;
        log.speech.push({ kind, src: el.currentSrc || el.src, t: now(), at: el.currentTime, duration: el.duration });
        if (kind === 'playing') window.__playing.add(el); else window.__playing.delete(el);
      });
    };
    // Who paused a clip, so a cut-off line names the code that cut it.
    const pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause = function (...args) {
      if (speech(this) && !this.paused) log.pausedBy.push({ src: this.currentSrc || this.src, t: now(), stack: new Error().stack.split('\n').slice(2, 16).map(line => line.trim().replace(/https?:\/\/[^/]+/, '')).join(' < ') });
      return pause.apply(this, args);
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      track(this);
      if (speech(this)) log.speech.push({ kind: 'request', src: this.currentSrc || this.src, t: now() });
      return play.apply(this, args);
    };
    window.__speaking = () => [...window.__playing].some(el => !el.paused && !el.ended);
    document.addEventListener('click', () => log.presses.push(now()), true);
    document.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') log.presses.push(now()); }, true);
    const seen = new WeakMap();
    const kinds = [['.board-play-lines .board-play-line:not(.ni-screen-line):not(.board-student-said)', 'Kite'], ['.board-kite-say:not([hidden])', 'Kite'],
      ['.board-crew-said', 'crew'], ['.board-remark-text', 'crew'], ['.board-crew-asked', 'student'], ['.board-student-said', 'student']];
    new MutationObserver(() => {
      for (const [selector, speaker] of kinds) for (const el of document.querySelectorAll(selector)) {
        const text = el.textContent.replace(/^You: /, '').trim();
        if (!text || seen.get(el) === text || !el.checkVisibility?.()) continue;
        seen.set(el, text);
        log.lines.push({ speaker, text, t: now() });
      }
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  // Each press waits until nobody speaks: the student hears every line out.
  // A crew member whose face is still connecting has not spoken yet: the student waits for them too.
  const quiet = () => page.waitForFunction(() => !window.__speaking?.() && !document.querySelector('.board-crew[data-speaking]:not([hidden]), .board-kite[data-saying]'), null, { timeout: 90000, polling: 200 });
  const proto = Object.getPrototypeOf(page.locator('body'));
  const actions = { click: proto.click, focus: proto.focus, press: proto.press };
  for (const [name, action] of Object.entries(actions)) {
    proto[name] = async function (...args) { await quiet(); return action.apply(this, args); };
  }
  try {
    await openBoard(page, { motion: 'no-preference' });
    await playUnderstand(page);
    await playRequirements(page);
    await playDesign(page);
    await playReview(page);
    await quiet();
  } finally {
    Object.assign(proto, actions);
  }
  const log = await page.evaluate(() => window.__voice);
  const { kiteClip, kiteVoiced } = await import('../js/voidbound/kite-clips.mjs');
  const { kitePlan } = await import('../js/voidbound/kite-join.mjs');
  const { crewClip } = await import('../js/voidbound/crew-clips.mjs');
  const { LINES } = await import('../js/voidbound/exercises/new-instrument-board-script.mjs');
  const kiteTexts = Object.values(LINES).filter(line => line.speaker === 'Kite').map(line => line.text);
  // A stop's text is its recorded lines joined: split it back into them.
  const partsOf = text => {
    if (kiteVoiced(text) || kitePlan(text)) return [text];
    const first = kiteTexts.find(line => text.startsWith(line + ' ') && partsOf(text.slice(line.length + 1)));
    return first ? [first, ...partsOf(text.slice(first.length + 1))] : null;
  };
  // Spoken: its clip starts as the line appears or after it, or is playing already (the line drawn again while said).
  const playingAt = (match, t) => log.speech.filter(event => event.t <= t && match(event.src)).at(-1)?.kind === 'playing';
  const started = (match, after) => playingAt(match, after) || log.speech.some(event => event.kind === 'playing' && event.t >= after - 1500 && match(event.src));
  const silent = [];
  // A line said whole and then drawn again unchanged (the board redrawn) is not a new line: it is not said twice.
  const saidWhole = new Set();
  const heardOut = (match, after) => log.speech.some(event => event.kind === 'ended' && event.t >= after && match(event.src));
  for (const line of log.lines) {
    if (saidWhole.has(`${line.speaker}: ${line.text}`)) continue;
    if (line.speaker === 'student') { if (!started(src => /\/ask-/.test(src), line.t)) silent.push(`student: ${line.text}`); continue; }
    if (line.speaker === 'crew') {
      const clip = src => src.includes(crewClip(line.text));
      if (!started(clip, line.t)) silent.push(`crew: ${line.text}`);
      else if (heardOut(clip, line.t)) saidWhole.add(`${line.speaker}: ${line.text}`);
      continue;
    }
    const parts = partsOf(line.text);
    if (!parts) { silent.push(`Kite, no clip: ${line.text}`); continue; }
    let whole = true;
    for (const part of parts) {
      const clip = kiteVoiced(part) ? src => src.includes(kiteClip(part)) : src => /^blob:|kitep-/.test(src);
      if (!started(clip, line.t)) { silent.push(`Kite: ${part}`); whole = false; }
      else if (!kiteVoiced(part) || !heardOut(clip, line.t)) whole = false;
    }
    if (whole) saidWhole.add(`${line.speaker}: ${line.text}`);
  }
  // Cut off: paused before its end with no press of the student's since it started.
  // Started again from the beginning at once (the same lines handed to the voice twice) is a stutter, not a cut.
  const cut = [], restarted = [];
  for (const [index, event] of log.speech.entries()) {
    if (event.kind !== 'pause' || !(event.duration > 0) || event.at >= event.duration - 0.15) continue;
    const start = log.speech.slice(0, index).findLast(item => item.kind === 'playing' && item.src === event.src);
    if (!start || log.presses.some(t => t >= start.t && t <= event.t)) continue;
    const by = log.pausedBy.findLast(item => item.src === event.src && item.t <= event.t + 50);
    const words = `${event.src.split('/').pop().split('?')[0]} at ${event.at.toFixed(1)} of ${event.duration.toFixed(1)} s${by ? `, paused by ${by.stack}` : ''}`;
    const again = log.speech.slice(index + 1).some(item => item.kind === 'playing' && item.src === event.src && item.t - event.t < 1500);
    (again ? restarted : cut).push(words);
  }
  expect({ silent, cut, restarted }).toEqual({ silent: [], cut: [], restarted: [] });
  expectNoErrors(errors);
});

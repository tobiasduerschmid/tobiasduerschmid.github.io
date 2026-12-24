// @ts-check
/**
 * Kite's concept pictures in Stargazer: the shared stage page
 * (games/stargazer/concepts.html) that draws them with the SE Book's
 * narration kits, and the host in Kite's panel (js/voidbound/concept-picture.mjs).
 *
 * The page is a picture, hidden from assistive technology: the oracles here
 * are what a viewer sees in it (which picture shows, where its labels sit,
 * whether anything overlaps or loses contrast) and what the host promises
 * (it plays only when opened, by keyboard, and as one still under reduced motion).
 */
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
// Parked (design section 25): Dead Air plays on one board now, not as five places. The tests marked test.skip in this
// file play the places, their software bay or their guide (dead-air-places.mjs), which stay in the repository unused;
// tests/stargazer-board.spec.js plays the board.
const yaml = require('js-yaml');
const {
  WALL_SKIPPED, stageTextProblems, crowdedBoxes, stageContrastProblems, textSpillProblems, attachmentPortProblems, lineContrastProblems,
} = require('./helpers/video-narration-stage');

const PAGE = '/games/stargazer/concepts.html';
const { pictures } = yaml.load(fs.readFileSync(path.join(__dirname, '../_data/stargazer_concepts.yml'), 'utf8'));
// Pieces that sit over or against artwork on purpose: the kits' lines, tokens, marks and frames, the tick
// strips' markers, a balance's hanging pans, and a part on its way from one node to another (.sgc-moving),
// which crosses the nodes' outlines while it moves. Text overlap is still checked for all of them.
const SKIPPED = `${WALL_SKIPPED}, .ak-wire, .ak-token, .ak-cross, .uk-connector, .uk-label, .uk-frame, .sgc-marker, .sk-balance-pan, .sgc-moving`;

async function openStage(page, query = '') {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${PAGE}${query}`);
  await page.evaluate(() => window.StargazerConcepts.ready);
  return errors;
}
// The page is dark whatever the site's theme; its light palette is that of the stills and of paper.
const LIGHT = `?still=${pictures[0].id}`;
const setDark = (page, dark) => page.evaluate((isDark) => document.documentElement.classList.toggle('dark-mode', isDark), dark);
const pose = (page, id, seconds) => page.evaluate(([pictureId, t]) => window.StargazerConcepts.pose(pictureId, t), [id, seconds]);

/** The text the stage shows now, from the pieces a viewer can see. */
function shownText() {
  const stage = document.getElementById('stage');
  const parts = [];
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    let visible = Boolean(node.textContent.trim());
    for (let n = node.parentElement; visible && n && n !== stage; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.35) visible = false;
    }
    if (visible) parts.push(node.textContent.trim());
  }
  return parts.join(' ').replace(/\s+/g, ' ');
}

/** Each label tied to an object (data-label-of) that does not sit on or beside it, at most 16 stage px away. */
function labelsOffTheirObjects() {
  const stage = document.getElementById('stage');
  const scale = stage.getBoundingClientRect().width / 960;
  const shown = (node) => {
    for (let n = node; n && n !== stage; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.35) return false;
    }
    return true;
  };
  const scene = [...stage.querySelectorAll('.scene')].find(shown);
  if (!scene) return ['no picture shows'];
  const problems = [];
  const labels = [...scene.querySelectorAll('[data-label-of]')].filter(shown);
  if (!labels.length) problems.push('the picture ties no label to an object');
  for (const label of labels) {
    const object = scene.querySelector(`[data-object="${label.dataset.labelOf}"]`);
    if (!object || !shown(object)) { problems.push(`${label.textContent.trim()}: its object ${label.dataset.labelOf} is not shown`); continue; }
    const a = label.getBoundingClientRect();
    const b = object.getBoundingClientRect();
    const gap = Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0) / scale;
    if (gap > 16) problems.push(`${label.textContent.trim()} is ${Math.round(gap)} px from ${label.dataset.labelOf}`);
  }
  return problems;
}

/**
 * Words over a tick strip's cells: the kits' checks compare whole pieces, and a strip is one piece whose
 * cells carry marks without words, so a label laid over a cell's mark would pass them.
 */
function labelsOverCells() {
  const stage = document.getElementById('stage');
  const shown = (node) => {
    for (let n = node; n && n !== stage; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.35) return false;
    }
    return true;
  };
  const cells = [...stage.querySelectorAll('.sgc-cell')].filter(shown).map((cell) => cell.getBoundingClientRect());
  const problems = [];
  for (const label of [...stage.querySelectorAll('.ak-label, .uk-label, .sk-bracket span, .sgc-tick, .ak-readout, .ak-card')].filter(shown)) {
    const a = label.getBoundingClientRect();
    if (cells.some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)) {
      problems.push(`over a tick cell: ${label.textContent.trim().slice(0, 30)}`);
    }
  }
  return problems;
}

/** Diagram frames that do not name their view (Deployment view, or Component-and-connector) or have no key. */
function unnamedViews() {
  const stage = document.getElementById('stage');
  return [...stage.querySelectorAll('.uk-frame')].filter((frame) => getComputedStyle(frame).opacity > 0.35).flatMap((frame) => {
    const name = frame.querySelector('.uk-frame-name')?.textContent.trim() || '';
    const found = [];
    if (!/^(Deployment view|Component-and-connector \(C&C\) view)\b/.test(name)) found.push(`tab names no view: ${name}`);
    if (!frame.querySelector('.uk-key .uk-key-item')) found.push(`no key: ${name}`);
    return found;
  });
}

test.describe('the concept pictures stage page', () => {
  test('loads the kits without errors and gives the game the same pictures as JSON', async ({ page, request }) => {
    const errors = await openStage(page);
    expect(errors).toEqual([]);
    const json = await (await request.get('/games/stargazer/concepts.json')).json();
    expect(json.pictures.map((p) => p.id)).toEqual(pictures.map((p) => p.id));
    expect(await page.evaluate(() => window.StargazerConcepts.pictures.map((p) => p.id))).toEqual(pictures.map((p) => p.id));
  });

  test('a picture opened inside a page with the Dark Reader lock carries the lock itself', async ({ page }) => {
    await openStage(page);
    await expect(page.locator('head > meta[name="darkreader-lock"]')).toHaveCount(1);
  });

  test('declares the AI training opt-out and loads the light print styles last', async ({ request }) => {
    const html = await (await request.get(PAGE)).text();
    expect(html).toContain('<meta name="tdm-reservation" content="1">');
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map((m) => m[1]);
    expect(sheets.at(-1)).toBe('/css/print-light.css');
  });

  test('the frame offers nothing to focus', async ({ page }) => {
    await openStage(page);
    for (const { id, settle, start } of pictures) {
      await pose(page, id, settle - start);
      expect(await page.evaluate(() => [...document.querySelectorAll('#stage a, #stage button, #stage input, #stage [tabindex]')].length), id).toBe(0);
    }
    await expect(page.locator('#stage')).toHaveAttribute('aria-hidden', 'true');
  });

  for (const picture of pictures) {
    test(`${picture.id} settles alone, with each label on its object, and draws no sentence`, async ({ page }) => {
      await openStage(page);
      await pose(page, picture.id, picture.settle - picture.start);
      const shownPictures = await page.evaluate(() => [...document.querySelectorAll('#stage .scene')]
        .filter((scene) => Number(getComputedStyle(scene).opacity) > 0.05).length);
      expect(shownPictures, 'one picture on the stage').toBe(1);
      expect(await page.evaluate(labelsOffTheirObjects)).toEqual([]);
      expect(await page.evaluate(unnamedViews)).toEqual([]);
      const text = await page.evaluate(shownText);
      expect(text, 'the heading names the picture').toContain(picture.heading.name);
      const sentences = [picture.description, ...picture.steps.map((step) => step.text)]
        .flatMap((words) => words.split(/(?<=[.!?:;])\s+/)).map((s) => s.replace(/[.!?:;]$/, '').trim()).filter((s) => s.split(' ').length >= 5);
      for (const sentence of sentences) expect(text, 'no sentence of the description or steps is drawn').not.toContain(sentence);
    });
  }

  for (const theme of ['light', 'dark']) {
    test(`every picture keeps its placement and contrast at every 0.1 s in ${theme} mode`, async ({ page }) => {
      test.setTimeout(600_000);
      await openStage(page, theme === 'light' ? LIGHT : '');
      const found = {};
      for (const { id, start, end } of pictures) {
        for (let t = 0; t <= end - start - 0.3 + 1e-9; t += 0.1) {
          const time = Math.round(t * 10) / 10;
          await pose(page, id, time);
          const problems = [
            ...await page.evaluate(stageTextProblems),
            ...(await page.evaluate(crowdedBoxes, SKIPPED)).map((p) => `crowded: ${p}`),
            ...await page.evaluate(textSpillProblems),
            ...(await page.evaluate(stageContrastProblems)).map((p) => `contrast: ${p}`),
            ...(await page.evaluate(lineContrastProblems)).map((p) => `line contrast: ${p}`),
            ...await page.evaluate(attachmentPortProblems),
            ...await page.evaluate(labelsOverCells),
          ];
          if (problems.length) found[`${id} ${time}`] = problems;
        }
      }
      expect(found).toEqual({});
    });
  }

  for (const theme of ['light', 'dark']) {
    test(`every heading’s icon stands out from its disc in the ${theme} palette`, async ({ page }) => {
      await openStage(page, theme === 'light' ? LIGHT : '');
      const ratios = {};
      for (const { id, start, settle } of pictures) {
        await pose(page, id, settle - start);
        ratios[id] = await page.evaluate(() => {
          const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
            .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
          const disc = [...document.querySelectorAll('.sk-topic-icon')].find((each) => each.checkVisibility({ opacityProperty: true }));
          const { color, backgroundColor } = getComputedStyle(disc);
          const [light, dark] = [luminance(color), luminance(backgroundColor)].sort((a, b) => b - a);
          return (light + 0.05) / (dark + 0.05);
        });
      }
      expect(Object.keys(ratios)).toHaveLength(pictures.length);
      expect(Object.entries(ratios).filter(([, ratio]) => ratio < 3)).toEqual([]);
    });

    test(`in the game a picture is dark while the site is in ${theme} mode, and light on paper`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/games/stargazer/');
      await setDark(page, theme === 'dark');
      // Kite's own way of showing a picture, over the game's first screen.
      await page.evaluate(async (id) => {
        const { loadConceptPictures, mountConceptPicture } = await import('/js/voidbound/concept-picture.mjs');
        const box = document.createElement('div');
        document.body.append(box);
        mountConceptPicture(box, { picture: (await loadConceptPictures()).find((each) => each.id === id), reducedMotion: true });
      }, pictures[0].id);
      const shown = page.frameLocator('iframe.sgc-frame');
      await expect(shown.locator('html')).toHaveClass(/sgc-ready/);
      // Brightness of the sheet, 0 (black) to 255, once it has its colour.
      const sheet = () => shown.locator('#stage').evaluate((stage) => {
        const [r, g, b] = getComputedStyle(stage).backgroundColor.match(/[\d.]+/g).map(Number);
        return Math.round((r + g + b) / 3);
      });
      await expect.poll(sheet).toBeLessThan(80);
      await setDark(page, theme !== 'dark');
      await expect.poll(sheet, 'after the site’s theme changes').toBeLessThan(80);
      await page.emulateMedia({ media: 'print', reducedMotion: 'reduce' });
      await expect.poll(sheet, 'on paper').toBeGreaterThan(200);
      await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
      await expect.poll(sheet, 'back on the screen').toBeLessThan(80);
    });
  }

  test('no picture lays a light sheet, card or box on its dark ground at any half second', async ({ page }) => {
    await openStage(page);
    const light = {};
    for (const { id, start, end } of pictures) {
      for (let t = 0; t < end - start; t += 0.5) {
        await pose(page, id, t);
        for (const piece of await page.evaluate(() => {
          const stage = document.getElementById('stage').getBoundingClientRect();
          const brightness = (color) => {
            const [r, g, b, alpha = 1] = (color.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
            return alpha > 0.3 ? 0.3 * r + 0.59 * g + 0.11 * b : 0;
          };
          // Surfaces, not marks: at least 0.3 % of the picture (about 57 by 28 px of the stage). A balance's beam is a
          // thin bar; aslant, its box is as large as a card's.
          return [...document.querySelectorAll('#stage .scene :not(.sk-balance-beam)')].filter((node) => {
            const box = node.getBoundingClientRect();
            if (box.width * box.height < 0.003 * stage.width * stage.height || !node.checkVisibility({ opacityProperty: true })) return false;
            const { backgroundColor, fill } = getComputedStyle(node);
            return brightness(node instanceof SVGGeometryElement ? fill : backgroundColor) > 128;
          }).map((node) => node.getAttribute('class') ?? node.tagName);
        })) (light[id] ??= new Set()).add(piece);
      }
    }
    expect(Object.fromEntries(Object.entries(light).map(([id, pieces]) => [id, [...pieces]]))).toEqual({});
  });

  test('a still is the settled picture in the light palette, even under a dark host, and prints', async ({ page }) => {
    const { id, settle, start } = pictures[0];
    await openStage(page);
    // The page itself is the dark host, with the still in a frame inside it.
    await page.evaluate((stillId) => {
      const frame = document.createElement('iframe');
      frame.title = 'still';
      frame.src = `/games/stargazer/concepts.html?still=${stillId}`;
      frame.width = '960';
      frame.height = '540';
      document.body.append(frame);
    }, id);
    const still = page.frameLocator('iframe[title="still"]');
    await expect(still.locator('html')).toHaveClass(/sgc-ready/);
    await expect(still.locator('html')).not.toHaveClass(/dark-mode/);
    const frame = page.frames().find((f) => f.url().includes('still='));
    const posed = await frame.evaluate(() => document.getAnimations().map((a) => a.currentTime).find((t) => t !== null) / 1000);
    expect(posed).toBeCloseTo(settle, 5);
    expect(start).toBeLessThan(settle);

    await page.emulateMedia({ media: 'print' });
    await page.goto(`${PAGE}?still=${id}`);
    await page.evaluate(() => window.StargazerConcepts.ready);
    await expect(page.locator('#stage')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark-mode'))).toBe(false);
  });
});

// ------------------------------------------------------------------ the host in Kite's panel

const kiteButton = (scope, name) => scope.getByRole('button', { name, exact: true });
const room = (page) => page.getByRole('dialog', { name: /Dead Air/ });
const kite = (page) => room(page).getByRole('region', { name: 'Kite · Your guide' });
async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

/**
 * Opens Dead Air's first background with a concept picture on it. The game registers the pictures with Kite's panel
 * itself (exercise-workspace.mjs); the first background, on the crew, has none of its own, so the test gives it one.
 * The bridge's crew are asked, which unlocks it.
 */
async function openBackgroundWithPicture(page, picture) {
  await page.goto('/games/stargazer/');
  await page.evaluate(async (pictureId) => {
    const [{ deadAirGuide }, host] = await Promise.all([
      import('/js/voidbound/exercises/dead-air-guide.mjs'), import('/js/voidbound/concept-picture.mjs'),
    ]);
    const shown = (await host.loadConceptPictures()).find((each) => each.id === pictureId);
    deadAirGuide.concepts.stakeholder.picture = { id: shown.id };
  }, picture.id);
  await press(page, kiteButton(page, 'Skip intro'));
  await press(page, kiteButton(page, 'Continue'));
  await expect(page.locator('iframe.sgc-frame'), 'no picture frame before a background opens').toHaveCount(0);
  const things = room(page).getByRole('navigation', { name: 'Things here' });
  // A talk with a crew member is the crew interview's frame, docked on the place's picture.
  const talk = room(page).locator('.place-talk-dock iframe').contentFrame();
  await press(page, kiteButton(things, 'Captain Minho Ko'));
  await press(page, kiteButton(talk, 'If one rail fails again, what must still work?'));
  await press(page, kiteButton(things, 'Intercom: Mara Chawla'));
  await press(page, kiteButton(talk, 'What went dark during the jump?'));
  await press(page, kiteButton(talk, 'How long do the fans keep the air moving without a command?'));
  await press(page, kiteButton(kite(page), 'Background: Stakeholders and concerns'));
  return kite(page).getByRole('region', { name: 'Background: Stakeholders and concerns' });
}

/** How far into `picture` the frame is posed, as its stage page reports it; NaN before it has posed that picture. */
async function posedAt(page, picture) {
  const frame = page.frames().find((each) => each.url().includes('/games/stargazer/concepts.html'));
  const posed = frame && await frame.evaluate(() => window.StargazerConcepts?.posed() ?? null).catch(() => null);
  return posed && posed.id === picture.id ? posed.seconds : Number.NaN;
}
/** When a moment of a picture is complete: just before the next moment starts, the last at the settled still. */
const momentDone = (picture, i) => (i + 1 < picture.steps.length ? picture.steps[i + 1].at - 0.1 : picture.settle - picture.start);

test.describe('the concept picture in Kite’s panel', () => {
  const picture = pictures.find((each) => each.art === 'heartbeat');

  test.skip('starts only when its background opens, plays to its still, and the region is named by its description', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const background = await openBackgroundWithPicture(page, picture);
    const figure = background.getByRole('figure', { name: picture.description });
    await expect(figure).toBeVisible();
    const frame = figure.locator('iframe.sgc-frame');
    await expect(frame).toHaveAttribute('aria-hidden', 'true');
    expect(await frame.evaluate((node) => node.inert && node.tabIndex === -1)).toBe(true);
    await expect.poll(() => posedAt(page, picture), { timeout: 20_000 }).toBeGreaterThan(1);
    await expect.poll(() => posedAt(page, picture), { timeout: 20_000 }).toBeCloseTo(picture.settle - picture.start, 1);
    await expect(kiteButton(figure, 'Play picture'), 'at its end it offers to play again').toBeVisible();
  });

  test.skip('pauses, steps and replays by keyboard', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const background = await openBackgroundWithPicture(page, picture);
    const figure = background.getByRole('figure', { name: picture.description });
    await expect.poll(() => posedAt(page, picture)).toBeGreaterThan(0.5);
    await press(page, kiteButton(figure, 'Pause picture'));
    const paused = await posedAt(page, picture);
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
    expect(await posedAt(page, picture), 'a paused picture holds still').toBeCloseTo(paused, 5);
    await press(page, kiteButton(figure, 'Next moment'));
    expect(await posedAt(page, picture), 'the second moment, complete').toBeCloseTo(momentDone(picture, 1), 5);
    await press(page, kiteButton(figure, 'Previous moment'));
    expect(await posedAt(page, picture), 'the first moment, complete').toBeCloseTo(momentDone(picture, 0), 5);
    await press(page, kiteButton(figure, 'Play picture'));
    await expect.poll(() => posedAt(page, picture)).toBeGreaterThan(0.3);
    await press(page, kiteButton(figure, 'Replay picture'));
    await expect(kiteButton(figure, 'Pause picture')).toBeVisible();
  });

  for (const [setting, prepare] of [
    ['the system asks for reduced motion', (page) => page.emulateMedia({ reducedMotion: 'reduce' })],
    ['the game is set to still pictures', (page) => page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.classList.add('still')))],
  ]) {
    test.skip(`when ${setting}, the picture is one settled still and runs no frame loop`, async ({ page }) => {
      await prepare(page);
      // Counts the animation frames the host asks for.
      await page.addInitScript(() => {
        const request = window.requestAnimationFrame.bind(window);
        window.hostFrames = 0;
        window.requestAnimationFrame = (callback) => {
          if (/concept-picture\.mjs/.test(new Error().stack)) window.hostFrames += 1;
          return request(callback);
        };
      });
      const background = await openBackgroundWithPicture(page, picture);
      const figure = background.getByRole('figure', { name: picture.description });
      await expect.poll(() => posedAt(page, picture)).toBeCloseTo(picture.settle - picture.start, 5);
      await expect(kiteButton(figure, 'Pause picture')).toBeHidden();
      await expect(kiteButton(figure, 'Play picture')).toBeHidden();
      await press(page, kiteButton(figure, 'Replay picture'));
      expect(await posedAt(page, picture)).toBeCloseTo(picture.settle - picture.start, 5);
      expect(await page.evaluate(() => window.hostFrames)).toBe(0);
    });
  }
});

test.describe('the concept pictures stage page and accessibility', () => {
  const AxeBuilder = require('@axe-core/playwright').default;
  for (const dark of [false, true]) {
    test(`passes axe at a settled still ${dark ? 'in dark mode' : 'in light mode'}`, async ({ page }) => {
      await openStage(page, dark ? '' : LIGHT);
      const picture = pictures[0];
      await pose(page, picture.id, picture.settle);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(violation => violation.id)).toEqual([]);
    });
  }
});

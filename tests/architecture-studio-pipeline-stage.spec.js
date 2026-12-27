// The Studio as a pipeline stage (a mission with `pipeline`; js/architecture-studio/editor-pipeline.mjs): the chain
// drawn in rows and readable at a game board's stage size, edited on the stage by pointer and by keyboard within the
// page's guard, every edit, refusal and fold heard by the page, and the simulator's run moving on the stage at once.
const { expect, test } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { canvas, connected, embed } = require('./helpers/architecture-studio-embed');
const { asFound, asFoundPipeline, fullDesign, fullPipeline, twoRowDesign, twoRowPipeline } = require('../scripts/tests/helpers/architecture-studio-pipeline-models.js');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] } });

// The stage of Stargazer's board (games/stargazer): the frame the Studio gets at 1280×720 and at 1360×860, measured
// from the board's pictures. Exercise 1's diagram shows at 75 % there; the stage's text must not be smaller.
const STAGE_1280 = { width: 884, height: 460 };
const STAGE_1360 = { width: 956, height: 450 };
const LEAST_ZOOM = 75;

/** A stage's mission: the Architecture moving with the simulator's run, the palette, and the page speaking. */
const stageMission = (pipeline, show = {}) => ({
  show: {
    views: ['topology', 'deployment-diagram'], results: [], menu: false, run: false, palette: true, properties: false,
    notation: false, guide: false, assistant: false, canvas: false, zoom: 'fit', banner: false, history: true, overlays: false,
    more: false, help: false, toasts: false, fill: true, cards: 'pipeline', layout: 'rows', flow: 'simulator', announce: false, ...show,
  },
  pipeline,
});
const guard = `(edit, model) => window.guardAnswer ?? true`;
/** The full design with Measure B's output open: Connect then has a box to go to (Match heat's partner). */
function openOutputDesign() {
  const design = fullDesign();
  design.connections = design.connections.filter(link => link.id !== 'heatMeasure--matchHeat');
  return design;
}
const studioFrame = page => page.frameLocator('iframe[title="Architecture Studio"]');
const frameOf = page => page.frames().find(frame => frame.url().includes('architecture-studio'));
const events = (page, kind) => page.evaluate(wanted => window.calls.events.filter(event => event.kind === wanted), kind);
const flowState = page => page.evaluate(() => window.handle.flowState());

/** The stage as a game board shows it: its own view keys, no save status (board-studio-fallbacks.mjs). */
async function asOnTheBoard(page) {
  await frameOf(page).addStyleTag({ content: '.studio-views-panel, .studio-status-line { display: none !important; }' });
}

/** The Studio's zoom after its own Fit, in percent. */
async function fittedZoom(page) {
  const frame = frameOf(page);
  await frame.locator('[data-studio-diagram-fit]').evaluate(fit => fit.click());
  await page.waitForTimeout(300);
  return frame.evaluate(() => Number(document.querySelector('[data-studio-diagram-zoom-out]').parentElement.textContent.match(/(\d+)%/)[1]));
}

async function openStage(page, { design = asFound(), pipeline = asFoundPipeline(), frame = STAGE_1280, show, viewport, dark } = {}) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const studio = await embed(page, { design, mission: stageMission(pipeline, show), frame, guard, viewport, dark });
  await connected(page);
  await asOnTheBoard(page);
  await expect.poll(() => flowState(page).then(state => state.motion), { message: 'the stage moves at once', timeout: 20000 }).toBe('moving');
  return studio;
}

test.describe('reading the stage', () => {
  for (const [name, design, pipeline] of [['the chain as found', asFound, asFoundPipeline], ['the full design, branches folded', fullDesign, () => fullPipeline(null)]]) {
    for (const [size, frame] of [['1280×720', STAGE_1280], ['1360×860', STAGE_1360]]) {
      test(`${name} reads at least at exercise 1's size in the board's stage at ${size}`, async ({ page }) => {
        await openStage(page, { design: design(), pipeline: pipeline(), frame });
        const zoom = await fittedZoom(page);
        test.info().annotations.push({ type: 'zoom', description: `${name} at ${size}: ${zoom} %` });
        expect(zoom).toBeGreaterThanOrEqual(LEAST_ZOOM);
        // Every card is wholly in the stage, none under another panel.
        const outside = await frameOf(page).evaluate(() => {
          const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
          return [...document.querySelectorAll('.studio-diagram-node')].filter(card => {
            const box = card.getBoundingClientRect();
            return box.left < viewport.left - 1 || box.right > viewport.right + 1 || box.top < viewport.top - 1 || box.bottom > viewport.bottom + 1;
          }).map(card => card.dataset.diagramNode);
        });
        expect(outside).toEqual([]);
      });
    }
  }

  test('a row per branch, pipes left to right without a caption, a card with its stage name and a source’s or sink’s stereotype', async ({ page }) => {
    const studio = await openStage(page, { design: fullDesign(), pipeline: fullPipeline(null) });
    const card = id => canvas(studio).locator(`[data-diagram-node="${id}"]`);
    await expect(card('instance:camera')).toContainText('«source»');
    await expect(card('instance:camera')).toContainText('Optical camera');
    await expect(card('instance:report')).toContainText('«sink»');
    await expect(card('fold:heat')).toContainText('Heat branch');
    await expect(card('instance:detect')).not.toContainText('«');
    const boxes = await frameOf(page).evaluate(() => Object.fromEntries([...document.querySelectorAll('.studio-diagram-node')]
      .map(node => [node.dataset.diagramNode, node.getBoundingClientRect().top + node.getBoundingClientRect().height / 2])));
    expect(Math.abs(boxes['instance:camera'] - boxes['instance:report'])).toBeLessThan(2);
    expect(boxes['fold:heat']).toBeGreaterThan(boxes['instance:camera'] + 20);
    expect(boxes['fold:laser']).toBeGreaterThan(boxes['fold:heat'] + 20);
    // A pipe is a line with no words on it; its control is named by its two ends.
    const pipe = canvas(studio).getByRole('button', { name: 'Pipe from Optical camera to Optical branch', exact: true });
    await expect(pipe).toHaveCount(1);
    await expect(canvas(studio).locator('.studio-diagram-edge-caption:visible')).toHaveCount(0);
  });
});

/**
 * Every pair of readable things on the stage that overlap now: card names, details, stereotypes, notes and port names
 * (their text's own boxes), the open and fold icons, the stage's words under the cards, and the legend.
 */
const overlaps = page => frameOf(page).evaluate(() => {
  const readables = [];
  const visible = box => box.width > 0.5 && box.height > 0.5;
  const textBoxes = element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].filter(visible);
  };
  const selectors = ['.studio-diagram-node-label', '.studio-diagram-node-detail', '.studio-uml-stereotype', '.studio-pipeline-note',
    '.studio-diagram-port-name', '.studio-flow-legend p', '.studio-stage-prompt', '[data-studio-diagram-status]',
    '.studio-stage-action', '.studio-stage-palette-button'];
  for (const element of document.querySelectorAll(selectors.join(', '))) {
    if (!element.checkVisibility?.({ checkVisibilityCSS: true }) || getComputedStyle(element).clipPath.includes('inset(50%')) continue;
    for (const box of textBoxes(element)) readables.push({ what: `${element.className}: ${element.textContent.trim()}`, box, owner: element });
  }
  for (const icon of document.querySelectorAll('.studio-diagram-open svg, .studio-diagram-open-indicator')) {
    if (icon.checkVisibility?.()) readables.push({ what: 'icon', box: icon.getBoundingClientRect(), owner: icon.closest('button') });
  }
  for (const text of document.querySelectorAll('.studio-diagram-flow text')) readables.push({ what: `flow: ${text.textContent}`, box: text.getBoundingClientRect(), owner: text });
  const found = [];
  for (let i = 0; i < readables.length; i += 1) {
    for (let j = i + 1; j < readables.length; j += 1) {
      const [a, b] = [readables[i], readables[j]];
      if (a.owner === b.owner || a.owner.contains(b.owner) || b.owner.contains(a.owner)) continue;
      const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (width > 1 && height > 1) found.push(`${a.what} ⟷ ${b.what}`);
    }
  }
  return found;
});

/**
 * The pointer targets of the stage now: each visible control a pointer can press, with its hit area (a pipeline card's
 * name answers for the whole card), those under 24 × 24 CSS px, those whose hit areas overlap, and each drawn pipe's
 * points along its line that a press does not reach.
 */
const targets = page => frameOf(page).evaluate(() => {
  const shown = element => element.checkVisibility?.({ checkVisibilityCSS: true }) && getComputedStyle(element).pointerEvents !== 'none'
    && !getComputedStyle(element).clipPath.includes('inset(50%');
  const hitArea = element => (element.matches('.studio-pipeline-card .studio-diagram-node-label')
    ? element.closest('.studio-diagram-node') : element).getBoundingClientRect();
  const list = [...document.querySelectorAll('.architecture-studio :is(button, a[href], input, select, summary)')]
    .filter(shown).map(element => ({ name: element.getAttribute('aria-label') || element.textContent.trim().slice(0, 40), element, box: hitArea(element) }))
    .filter(item => item.box.width * item.box.height > 1);
  const small = list.filter(item => item.box.width < 23.5 || item.box.height < 23.5).map(item => `${item.name} ${Math.round(item.box.width)}×${Math.round(item.box.height)}`);
  const overlapping = [];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const [a, b] = [list[i], list[j]];
      if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
      const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (width > 0.5 && height > 0.5) overlapping.push(`${a.name} ⟷ ${b.name}`);
    }
  }
  const unreachable = [];
  for (const path of document.querySelectorAll('path.studio-diagram-route-hit[data-diagram-edge^="connection:"]')) {
    const length = path.getTotalLength();
    const matrix = path.getScreenCTM();
    for (const at of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const point = path.getPointAtLength(length * at).matrixTransform(matrix);
      const hit = document.elementFromPoint(point.x, point.y);
      if (hit?.closest?.('[data-diagram-edge]')?.dataset.diagramEdge !== path.dataset.diagramEdge) {
        unreachable.push(`${path.dataset.diagramEdge} at ${at}: ${hit?.className?.baseVal ?? hit?.className}`);
      }
    }
  }
  return { count: list.length, small, overlapping, unreachable };
});

test.describe('every pointer target keeps 24 px', () => {
  for (const [size, frame] of [['850×330', { width: 850, height: 330 }], ['950×420', { width: 950, height: 420 }]]) {
    for (const [name, design, pipeline] of [['two rows', twoRowDesign, () => twoRowPipeline(null)], ['three rows', fullDesign, () => fullPipeline(null)]]) {
      test(`${name} in a ${size} frame: hit areas of 24 px that do not overlap, every pipe pressable along its line, and axe passes`, async ({ page }) => {
        await openStage(page, { design: design(), pipeline: pipeline(), frame });
        await expect.poll(() => fittedZoom(page)).toBeGreaterThan(0);
        const found = await targets(page);
        expect(found.count).toBeGreaterThan(5);
        expect(found.small).toEqual([]);
        expect(found.overlapping).toEqual([]);
        expect(found.unreachable).toEqual([]);
        await auditInteractiveState(page, `pipeline stage, ${name}, ${size}`, { darkMode: false });
      });
    }
  }
});

test.describe('the stage in its frame', () => {
  test('the tallest card of the top row keeps the fit’s margin, at both sizes', async ({ page }) => {
    for (const frame of [STAGE_1280, STAGE_1360]) {
      const pipeline = fullPipeline(null);
      pipeline.notes = { matchHeat: 'waits up to 600 ms', matchLaser: 'waits up to 600 ms' };
      await openStage(page, { design: fullDesign(), pipeline, frame });
      await expect.poll(() => frameOf(page).evaluate(() => {
        const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
        return Math.min(...[...document.querySelectorAll('.studio-diagram-node')].map(card => card.getBoundingClientRect().top - viewport.top));
      }), { message: 'no card above the margin' }).toBeGreaterThanOrEqual(8);
    }
  });

  test('three rows with Kite’s patch above them keep the margin and 12 px names in the board’s 884 × 416 frame, still and moving', async ({ page }) => {
    const pipeline = { ...fullPipeline(null), notes: { matchHeat: 'waits up to 600 ms', matchLaser: 'waits up to 0 ms' },
      bypass: [{ id: 'patch', from: 'camera', to: 'report', label: 'Kite’s patch: reads the raw file' }] };
    // The review: no edit is open, so the bar holds only the legend.
    await openStage(page, { design: fullDesign(), pipeline, frame: { width: 884, height: 416 }, show: { edits: [] } });
    for (const motion of ['moving', 'still']) {
      await page.evaluate(next => window.handle.flowMotion(next), motion);
      await page.waitForTimeout(600);
      const measured = await frameOf(page).evaluate(() => {
        const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
        const readables = [...document.querySelectorAll('.studio-diagram-node, .studio-diagram-flow text')]
          .map(element => element.getBoundingClientRect()).filter(box => box.width && box.height);
        const names = [...document.querySelectorAll('[data-diagram-select-node]')].map(label => {
          const card = label.closest('.studio-diagram-node');
          return parseFloat(getComputedStyle(label).fontSize) * card.getBoundingClientRect().height / card.offsetHeight;
        });
        const legend = document.querySelector('.studio-flow-legend p:not(.studio-stage-prompt)');
        return {
          // One line: no taller than one line of its own text.
          legendLines: Math.ceil(legend.getBoundingClientRect().height / (1.25 * parseFloat(getComputedStyle(legend).fontSize))),
          top: Math.min(...readables.map(box => box.top)) - viewport.top,
          bottom: viewport.bottom - Math.max(...readables.map(box => box.bottom)),
          left: Math.min(...readables.map(box => box.left)) - viewport.left,
          right: viewport.right - Math.max(...readables.map(box => box.right)),
          smallest: Math.min(...names),
        };
      });
      for (const side of ['top', 'bottom', 'left', 'right']) expect(measured[side], `${motion}: ${side} margin`).toBeGreaterThanOrEqual(8);
      expect(measured.smallest, `${motion}: card names`).toBeGreaterThanOrEqual(12);
      expect(measured.legendLines, `${motion}: the legend on one line`).toBe(1);
    }
  });

  test('on an upright phone the stage keeps the zoom asked for, starts at the working branch and pans, said and by keyboard', async ({ page }) => {
    const pipeline = fullPipeline('heat');
    await openStage(page, { design: fullDesign(), pipeline, show: { zoom: 0.9 }, viewport: { width: 390, height: 844 },
      frame: { width: 358, height: 300 } });
    const frame = frameOf(page);
    await expect.poll(() => frame.evaluate(() => Number(getComputedStyle(document.querySelector('[data-studio-viewport]')).getPropertyValue('--diagram-scale'))))
      .toBeCloseTo(0.9, 2);
    const name = await frame.evaluate(() => {
      const label = document.querySelector('[data-diagram-select-node="instance:heatUnpack"]');
      const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
      const box = label.getBoundingClientRect();
      return { px: parseFloat(getComputedStyle(label).fontSize) * 0.9, left: box.left - viewport.left, inside: box.right <= viewport.right };
    });
    expect(name.px).toBeGreaterThanOrEqual(12);
    expect(name.inside).toBe(true);
    await expect(studioFrame(page).locator('.studio-stage-prompt')).toContainText('Wider than the stage');
    // Tab, or focus, on a box out of view brings it into view.
    await studioFrame(page).locator('[data-diagram-select-node="instance:report"]').focus();
    await expect.poll(() => frame.evaluate(() => {
      const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
      const box = document.querySelector('[data-diagram-select-node="instance:report"]').getBoundingClientRect();
      return box.left >= viewport.left && box.right <= viewport.right;
    })).toBe(true);
  });

  test('a prompt stands in the bar while its step is open, over no card, and goes when the step is done or stopped', async ({ page }) => {
    const studio = await openStage(page);
    const prompt = studio.locator('.studio-stage-prompt');
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="Calibrate"]').click();
    await expect(prompt).toContainText('Choose where Calibrate goes');
    expect(await overlaps(page)).toEqual([]);
    await canvas(studio).getByRole('button', { name: 'Pipe from Measure A to Detect dims', exact: true }).focus();
    await page.keyboard.press('Enter');
    // The step's words go; the line may then say what the pipe with focus carries.
    await expect(prompt).not.toContainText('Choose where');
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="Drop"]').click();
    await expect(prompt).toContainText('Choose where Drop goes');
    await page.evaluate(() => window.handle.endPlacement());
    await expect(prompt).not.toContainText('Choose where');
  });
});

test.describe('the prompt goes with its step, whatever ends it', () => {
  test('a connect made by keys (C, then Enter on the box it feeds) leaves no prompt', async ({ page }) => {
    const studio = await openStage(page, { design: openOutputDesign(), pipeline: fullPipeline('heat') });
    const prompt = studio.locator('.studio-stage-prompt');
    await canvas(studio).locator('[data-diagram-select-node="instance:heatMeasure"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('c');
    await expect(prompt).toContainText('Choose the box Measure feeds');
    await canvas(studio).locator('[data-diagram-select-node="instance:report"]').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'refused').then(list => list.length)).toBe(1);
    expect((await events(page, 'refused'))[0].sentence).toBe('Every input port of Report has a pipe already.');
    await expect(prompt).not.toContainText('Choose');
  });

  test('a design or pipeline the page puts in place ends a step in progress, without a word of its own', async ({ page }) => {
    const studio = await openStage(page, { design: openOutputDesign(), pipeline: fullPipeline('heat') });
    const prompt = studio.locator('.studio-stage-prompt');
    await canvas(studio).locator('[data-diagram-select-node="instance:heatMeasure"]').click();
    await studio.locator('.studio-stage-action[data-stage-action="connect"]').click();
    await expect(prompt).toContainText('Choose the box');
    await page.evaluate(design => window.handle.replaceDesign(design), openOutputDesign());
    await expect(prompt).toHaveText('');
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="Drop"]').click();
    await expect(prompt).toContainText('Choose where Drop goes');
    await page.evaluate(() => window.handle.setPipeline({ notes: {} }));
    await expect(prompt).not.toContainText('Choose where');
    // Nothing was waiting any more: a pipe chosen now is only chosen.
    await canvas(studio).locator('.studio-diagram-edge[data-diagram-edge="connection:heat--heatUnpack"]').focus();
    await page.keyboard.press('Enter');
    expect(await events(page, 'edit')).toEqual([]);
  });
});

test.describe('nothing readable overlaps', () => {
  for (const [size, frame] of [['1280×720', STAGE_1280], ['1360×860', STAGE_1360]]) {
    test(`at ${size}, the moving stage with queues, marks, holds and labels, sampled over three seconds`, async ({ page }) => {
      await openStage(page, { design: fullDesign({ laserHost: 'Processor1' }), pipeline: fullPipeline('laser'), frame });
      await fittedZoom(page);
      await page.evaluate(() => window.handle.showFlow({
        marks: [{ connection: 'camera--opticalUnpack', fromMs: 0, toMs: 10000, mark: 'damaged' }],
        holds: [{ instance: 'matchHeat', port: 'partner', fromMs: 0, toMs: 10000 }],
        labels: { count: 'counts twice', matchLaser: 'late' },
      }));
      const seen = new Set();
      for (let sample = 0; sample < 12; sample += 1) {
        for (const pair of await overlaps(page)) seen.add(pair);
        await page.waitForTimeout(250);
      }
      await page.evaluate(() => window.handle.flowMotion('still'));
      for (const pair of await overlaps(page)) seen.add(`still: ${pair}`);
      expect([...seen]).toEqual([]);
    });
  }
});

test.describe('editing on the stage', () => {
  test('by keyboard: Move, then Enter on a pipe, puts Drop before Calibrate in one edit the page hears', async ({ page }) => {
    const studio = await openStage(page);
    await canvas(studio).locator('[data-diagram-select-node="instance:dropA"]').focus();
    await page.keyboard.press('Enter');
    await studio.locator('.studio-stage-action[data-stage-action="move"]').click();
    await expect(studio.locator('[data-studio-diagram-status]')).toContainText('Choose where Drop damaged A goes');
    await canvas(studio).getByRole('button', { name: 'Pipe from Optical camera to Calibrate A', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'edit')).toHaveLength(1);
    const [edit] = await events(page, 'edit');
    expect(edit.edit).toMatchObject({ op: 'move', instance: 'dropA', connection: 'camera--calibrateA' });
    expect(edit.sentence).toBe('Drop damaged A moved between Optical camera and Calibrate A.');
    expect(edit.model.connections.map(link => link.id).sort()).toEqual(
      ['calibrateA--measureA', 'camera--dropA', 'count--report', 'detect--count', 'dropA--calibrateA', 'measureA--detect']);
  });

  test('a filter chosen in the palette goes into the pipe chosen next; Escape stops without a change', async ({ page }) => {
    const studio = await openStage(page);
    const palette = () => studio.getByRole('button', { name: 'Filters', exact: true });
    await palette().click();
    await studio.locator('[data-stage-entry="Calibrate"]').click();
    await page.keyboard.press('Escape');
    await expect(studio.locator('[data-studio-diagram-status]')).toHaveText('Stopped: nothing was changed.');
    expect(await events(page, 'edit')).toEqual([]);
    await palette().click();
    await studio.locator('[data-stage-entry="Calibrate"]').click();
    await canvas(studio).getByRole('button', { name: 'Pipe from Measure A to Detect dims', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'edit')).toHaveLength(1);
    const [edit] = await events(page, 'edit');
    expect(edit.edit).toMatchObject({ op: 'insert', type: 'Calibrate', instance: 'calibrate-1', connection: 'measureA--detect' });
    await expect(canvas(studio).locator('[data-diagram-node="instance:calibrate-1"]')).toContainText('Calibrate');
  });

  test('a filter dragged from the palette onto a pipe goes into it', async ({ page }) => {
    const studio = await openStage(page);
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    const row = studio.locator('[data-stage-entry="Drop"]');
    const pipe = canvas(studio).locator('path.studio-diagram-route-hit[data-diagram-edge="connection:camera--calibrateA"]');
    const from = await row.boundingBox();
    const box = await pipe.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2 - 20, { steps: 8 });
    await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2 - 15, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => events(page, 'edit').then(list => list.map(event => event.edit.op))).toEqual(['insert']);
  });

  test('Delete takes a box out and joins the chain behind it; the guard can refuse with its sentence, and Undo is heard', async ({ page }) => {
    const studio = await openStage(page);
    await page.evaluate(() => { window.guardAnswer = 'Detect dims stays: Count needs dims.'; });
    await canvas(studio).locator('[data-diagram-select-node="instance:detect"]').click();
    await studio.locator('.studio-stage-action[data-stage-action="remove"]').click();
    await expect.poll(() => events(page, 'refused')).toHaveLength(1);
    expect((await events(page, 'refused'))[0]).toMatchObject({ edit: { op: 'remove', instance: 'detect' }, sentence: 'Detect dims stays: Count needs dims.' });
    await expect(studio.locator('[data-studio-diagnostics]')).toContainText('Detect dims stays');
    await expect(canvas(studio).locator('[data-diagram-node="instance:detect"]')).toBeVisible();
    await page.evaluate(() => { window.guardAnswer = undefined; });
    await canvas(studio).locator('[data-diagram-select-node="instance:calibrateA"]').click();
    await studio.locator('.studio-stage-action[data-stage-action="remove"]').click();
    await expect.poll(() => events(page, 'edit')).toHaveLength(1);
    expect((await events(page, 'edit'))[0].edit).toEqual({ op: 'remove', instance: 'calibrateA' });
    await expect(canvas(studio).getByRole('button', { name: 'Pipe from Optical camera to Drop damaged A', exact: true })).toHaveCount(1);
    await page.evaluate(() => window.handle.undo());
    await expect.poll(() => events(page, 'edit').then(list => list.map(event => event.edit.op))).toEqual(['remove', 'undo']);
  });

  test('Connect on a box, then the box it feeds, draws a pipe by keyboard; the guard is asked and the page hears connect', async ({ page }) => {
    const studio = await openStage(page);
    await page.evaluate(() => window.handle.edit({ op: 'disconnect', connection: 'count--report' }));
    await canvas(studio).locator('[data-diagram-select-node="instance:count"]').focus();
    await page.keyboard.press('Enter');
    await studio.locator('.studio-stage-action[data-stage-action="connect"]').click();
    await expect(studio.locator('[data-studio-diagram-status]')).toContainText('Choose the box Count bursts feeds');
    await canvas(studio).locator('[data-diagram-select-node="instance:report"]').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'edit').then(list => list.map(event => event.edit.op))).toEqual(['disconnect', 'connect']);
    expect((await events(page, 'edit'))[1].edit).toMatchObject({ connection: 'count--report', from: 'count.out', to: 'report.in' });
  });

  test('a filter chosen in the palette, then a source with no pipe yet, follows the source on its open output', async ({ page }) => {
    const design = fullDesign();
    design.connections = design.connections.filter(link => !link.from.startsWith('heat.'));
    const studio = await openStage(page, { design, pipeline: fullPipeline(null) });
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="UnpackB"]').click();
    await canvas(studio).locator('[data-diagram-select-node="instance:heat"]').click();
    await expect.poll(() => events(page, 'edit')).toHaveLength(1);
    expect((await events(page, 'edit'))[0].edit).toMatchObject({ op: 'insert', type: 'UnpackB', instance: 'unpackB-1', after: 'heat' });
  });

  test('the guard may add its own edits to the student’s, made and undone as one step', async ({ page }) => {
    const studio = await openStage(page);
    await page.evaluate(() => {
      window.guardAnswer = undefined;
      window.guardThen = [{ op: 'remove', instance: 'count' }];
    });
    await page.evaluate(() => { window.handle.edit({ op: 'insert', type: 'Calibrate', connection: 'detect--count' }); });
    // The fixture's guard answers window.guardAnswer; this test's guard is set on the frame's host.
    expect(await events(page, 'edit')).toHaveLength(1);
    await page.evaluate(() => {
      const host = document.querySelector('iframe').studioExercise;
      host.guard = edit => (edit.op === 'insert' ? { then: window.guardThen } : true);
    });
    await page.evaluate(() => window.handle.undo());
    await page.evaluate(() => window.handle.edit({ op: 'insert', type: 'Calibrate', connection: 'detect--count' }));
    const last = (await events(page, 'edit')).at(-1);
    expect(last.edit).toMatchObject({ op: 'batch', edits: [{ op: 'insert' }, { op: 'remove', instance: 'count' }] });
    await expect(canvas(studio).locator('[data-diagram-node="instance:count"]')).toHaveCount(0);
    await page.evaluate(() => window.handle.undo());
    await expect(canvas(studio).locator('[data-diagram-node="instance:count"]')).toHaveCount(1);
    await expect(canvas(studio).locator('[data-diagram-node="instance:calibrate-1"]')).toHaveCount(0);
  });

  test('where only Move is open the stage offers only Move', async ({ page }) => {
    const studio = await openStage(page, { show: { edits: ['move'] } });
    await expect(studio.getByRole('button', { name: 'Filters', exact: true })).toBeHidden();
    await canvas(studio).locator('[data-diagram-select-node="instance:dropA"]').click();
    await expect(studio.locator('.studio-stage-action[data-stage-action="move"]')).toBeVisible();
    await expect(studio.locator('.studio-stage-action[data-stage-action="remove"]')).toBeHidden();
    await expect(studio.locator('.studio-stage-action[data-stage-action="connect"]')).toBeHidden();
  });

  test('a page puts measured service times in place without a step of history, and selecting a pipe keeps the camera', async ({ page }) => {
    const studio = await openStage(page);
    const zoom = await fittedZoom(page);
    // A pointer selects a pipe on its line.
    await canvas(studio).locator('path.studio-diagram-route-hit[data-diagram-edge="connection:camera--calibrateA"]').dispatchEvent('click');
    await expect.poll(async () => (await events(page, 'select')).at(-1)?.target).toEqual({ kind: 'connection', id: 'camera--calibrateA' });
    expect((await events(page, 'select')).at(-1).target).toEqual({ kind: 'connection', id: 'camera--calibrateA' });
    await expect(canvas(studio).locator('.studio-diagram-rewire-grip:visible')).toHaveCount(0);
    expect(await frameOf(page).evaluate(() => Number(document.querySelector('[data-studio-diagram-zoom-out]').parentElement.textContent.match(/(\d+)%/)[1]))).toBe(zoom);
    await page.evaluate(() => {
      const design = structuredClone(window.handle.snapshot().model);
      design.types.find(type => type.id === 'MeasureA').handlers[0].outcomes[0].durationMs = 40;
      return window.handle.replaceDesign(design);
    });
    expect(await page.evaluate(() => window.handle.snapshot().model.types.find(type => type.id === 'MeasureA').handlers[0].outcomes[0].durationMs)).toBe(40);
    expect(await events(page, 'edit')).toEqual([]);
    expect(await page.evaluate(() => window.handle.undo())).toBe(false);
  });

  test('the page points at a box and at a pipe without moving the camera', async ({ page }) => {
    await openStage(page);
    const zoom = await fittedZoom(page);
    const ring = studioFrame(page).locator('[data-studio-tour-ring]');
    await page.evaluate(() => window.handle.highlight({ component: 'dropA' }));
    await expect(ring).toBeVisible();
    await page.evaluate(() => window.handle.highlight({ connector: 'camera--calibrateA' }));
    await expect(ring).toBeVisible();
    expect(await frameOf(page).evaluate(() => Number(document.querySelector('[data-studio-diagram-zoom-out]').parentElement.textContent.match(/(\d+)%/)[1]))).toBe(zoom);
  });

  test('a folded branch opens when chosen and folds again from its box, by keyboard, and the page hears it', async ({ page }) => {
    const studio = await openStage(page, { design: fullDesign(), pipeline: { ...fullPipeline(null), foldable: true } });
    await canvas(studio).locator('[data-diagram-select-node="fold:heat"]').focus();
    await page.keyboard.press('Enter');
    await expect(canvas(studio).locator('[data-diagram-node="instance:heatCalibrate"]')).toBeVisible();
    await expect(canvas(studio).locator('[data-diagram-node="fold:heat"]')).toHaveCount(0);
    await canvas(studio).locator('[data-diagram-select-node="instance:heatCalibrate"]').focus();
    await page.keyboard.press('Enter');
    await studio.getByRole('button', { name: 'Fold Heat branch', exact: true }).click();
    await expect(canvas(studio).locator('[data-diagram-node="fold:heat"]')).toBeVisible();
    await expect(canvas(studio).locator('[data-diagram-select-node="fold:heat"]')).toBeFocused();
    expect((await events(page, 'fold')).map(({ id, open }) => [id, open])).toEqual([['heat', true], ['heat', false]]);
  });

  test('in Runs on a folded branch dragged onto a processor moves every box of it, as one edit', async ({ page }) => {
    const studio = await openStage(page, { design: fullDesign({ laserHost: 'Processor1' }), pipeline: fullPipeline(null) });
    await page.evaluate(() => window.handle.openView('deployment-diagram'));
    const fold = canvas(studio).locator('[data-diagram-node="fold:laser"] [data-diagram-select-node]');
    const target = canvas(studio).locator('[data-diagram-node="host:Processor2"]');
    await expect(fold).toBeVisible();
    const from = await fold.boundingBox();
    const to = await target.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 10, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => events(page, 'edit')).toHaveLength(1);
    expect((await events(page, 'edit'))[0].edit).toEqual({ op: 'host', instances: ['laserUnpack', 'laserDrop', 'laserCalibrate'], host: 'Processor2' });
  });
});

test.describe('the stage moving', () => {
  test('the run moves at once, starts again after an edit, and the page’s marks replace without restarting it', async ({ page }) => {
    await openStage(page);
    await expect.poll(() => flowState(page).then(state => state.clockMs), { message: 'the clock runs' }).toBeGreaterThan(80);
    const state = await flowState(page);
    expect(state).toMatchObject({ slow: 10, durationMs: 10000, source: 'simulator' });
    await page.waitForTimeout(600);
    const before = (await flowState(page)).clockMs;
    await page.evaluate(() => window.handle.showFlow({ marks: [{ connection: 'camera--calibrateA', fromMs: 0, toMs: 10000, mark: 'damaged' }] }));
    expect((await flowState(page)).clockMs).toBeGreaterThanOrEqual(before);
    await expect(studioFrame(page).locator('.studio-flow-item.is-damaged')).toHaveAttribute('d', /M/);
    await page.evaluate(() => window.handle.edit({ op: 'move', instance: 'dropA', connection: 'camera--calibrateA' }));
    // The edit's run comes back from the simulator, and the stage starts from the beginning.
    await expect.poll(async () => (await flowState(page)).clockMs < before, { timeout: 15000 }).toBe(true);
  });

  test('an overloaded processor builds a queue, said in the stage’s words and drawn with its number', async ({ page }) => {
    await openStage(page, { design: fullDesign({ laserHost: 'Processor1' }), pipeline: fullPipeline('laser') });
    await expect.poll(() => flowState(page).then(state => state.summary)).toMatch(/up to \d+ items wait at/);
    await expect.poll(() => studioFrame(page).locator('.studio-diagram-flow text').allTextContents(), { timeout: 15000 })
      .toEqual(expect.arrayContaining([expect.stringMatching(/^\d+ waiting/)]));
  });

  test('still pictures and reduced motion show items a second and the longest queues, and Pause stops the motion', async ({ page }) => {
    const studio = await openStage(page);
    await studio.getByRole('button', { name: 'Pause motion', exact: true }).click();
    const paused = (await flowState(page)).clockMs;
    await page.waitForTimeout(400);
    expect((await flowState(page)).motion).toBe('paused');
    expect((await flowState(page)).clockMs).toBe(paused);
    await page.evaluate(() => window.handle.flowMotion('still'));
    await expect(studioFrame(page).locator('.studio-diagram-flow text').first()).toHaveText('20/s');
    await expect(studio.getByRole('group', { name: 'Moving stage' })).toContainText('Still');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => window.handle.flowMotion('moving'));
    expect((await flowState(page)).motion).toBe('still');
  });
});

test.describe('for everyone', () => {
  for (const dark of [false, true]) {
    test(`the moving stage passes the accessibility audit in ${dark ? 'dark' : 'light'} mode, and prints light without the flow`, async ({ page }) => {
      await openStage(page, { design: fullDesign(), pipeline: fullPipeline('laser'), dark });
      // As the board shows it: fitted to the stage, so every target keeps 24 px.
      expect(await fittedZoom(page)).toBeGreaterThanOrEqual(LEAST_ZOOM);
      await auditInteractiveState(page, `pipeline stage, ${dark ? 'dark' : 'light'}`, { darkMode: false });
      await page.emulateMedia({ media: 'print' });
      const printed = await frameOf(page).evaluate(() => ({
        card: getComputedStyle(document.querySelector('.studio-pipeline-card .studio-diagram-node-label')).color,
        flow: getComputedStyle(document.querySelector('.studio-diagram-flow')).display,
      }));
      expect(printed.flow).toBe('none');
      // Paper is light: a card's name prints dark whatever the theme on screen.
      const [red, green, blue] = printed.card.match(/\d+/g).map(Number);
      expect(0.2126 * red + 0.7152 * green + 0.0722 * blue, `card name ${printed.card}`).toBeLessThan(90);
    });
  }

  test('on a phone held upright or sideways the stage folds first and does not scroll sideways', async ({ page }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await openStage(page, { design: fullDesign(), pipeline: fullPipeline(null), viewport, frame: { width: viewport.width - 16, height: Math.min(460, viewport.height - 40) } });
      const widths = await frameOf(page).evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(widths.scroll).toBeLessThanOrEqual(widths.client);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await expect(canvas(studioFrame(page).locator('body')).locator('[data-diagram-node="fold:heat"]')).toBeVisible();
    }
  });
});

// ---------------------------------------------------------------- Round 6: the second play-through

const BOARD_FRAMES = [['1280×720', { width: 884, height: 453 }], ['1360×860', { width: 956, height: 538 }]];
const inside = (box, frame) => box.left >= frame.left - 0.5 && box.right <= frame.right + 0.5 && box.top >= frame.top - 0.5 && box.bottom <= frame.bottom + 0.5;
const rectOf = (page, selector) => frameOf(page).evaluate(found => {
  const element = document.querySelector(found);
  if (!element) return null;
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return { left, right, top, bottom };
}, selector);
const frameRect = page => frameOf(page).evaluate(() => ({ left: 0, top: 0, right: innerWidth, bottom: innerHeight }));
const cardRects = page => frameOf(page).evaluate(() => Object.fromEntries([...document.querySelectorAll('.studio-diagram-node')]
  .map(card => [card.dataset.diagramNode, (({ left, top }) => ({ left: Math.round(left), top: Math.round(top) }))(card.getBoundingClientRect())])));

test.describe('round 6: the chosen part and the palette stay in the frame', () => {
  for (const [size, frame] of [...BOARD_FRAMES, ['phone', { width: 358, height: 300 }]]) {
    test(`at ${size} a chosen box’s actions stand inside the stage, and the wheel leaves a fitted diagram in view`, async ({ page }) => {
      const phone = size === 'phone';
      await openStage(page, { design: fullDesign(), pipeline: fullPipeline(phone ? 'heat' : null), frame,
        ...(phone && { viewport: { width: 390, height: 844 }, show: { zoom: 0.9 } }) });
      const studio = studioFrame(page);
      const box = phone ? 'instance:heatDrop' : 'instance:detect';
      await studio.locator(`[data-diagram-select-node="${box}"]`).focus();
      await page.keyboard.press('Enter');
      for (const action of ['Move', 'Connect', 'Delete']) {
        const button = studio.locator('.studio-stage-action').filter({ hasText: action });
        await expect(button).toBeVisible();
        expect(inside(await button.boundingBox().then(({ x, y, width, height }) => ({ left: x - 0, top: y, right: x + width, bottom: y + height })),
          await page.locator('iframe').boundingBox().then(({ x, y, width, height }) => ({ left: x, top: y, right: x + width, bottom: y + height })))).toBe(true);
      }
      if (!phone) {
        const before = await cardRects(page);
        const viewport = await page.locator('iframe').boundingBox();
        await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
        await page.mouse.wheel(0, 400);
        await page.mouse.wheel(300, 0);
        await page.waitForTimeout(200);
        expect(await cardRects(page)).toEqual(before);
      }
    });
  }

  test('the palette lies over the canvas, grouped, each entry with what it does and costs, and closes when one is chosen', async ({ page }) => {
    await openStage(page, { design: fullDesign(), pipeline: fullPipeline(null), frame: BOARD_FRAMES[0][1] });
    const studio = studioFrame(page);
    const before = await cardRects(page);
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    const palette = studio.getByRole('group', { name: 'Palette' });
    await expect(palette).toBeVisible();
    await expect(palette.locator('[data-stage-entry]').first()).toBeFocused();
    await expect(palette.getByRole('heading', { name: 'Filters' })).toBeVisible();
    await expect(palette.getByRole('heading', { name: 'Stores' })).toBeVisible();
    await expect(palette.locator('[data-stage-entry="Drop"]')).toContainText('takes damaged frames out · 5 of Kite’s minutes');
    expect(await cardRects(page)).toEqual(before);
    expect(inside(await rectOf(page, '.studio-stage-palette'), await rectOf(page, '[data-studio-viewport]'))).toBe(true);
    await palette.locator('[data-stage-entry="Calibrate"]').click();
    await expect(palette).toBeHidden();
    await expect(studio.locator('.studio-stage-prompt')).toContainText('Choose where Calibrate goes');
    expect(await overlaps(page)).toEqual([]);
  });

  test('by keyboard a filter goes in with a handful of presses: A, a palette entry, Enter, Enter on the pipe', async ({ page }) => {
    await openStage(page);
    const studio = studioFrame(page);
    await studio.locator('[data-diagram-select-node="instance:dropA"]').focus();
    let presses = 0;
    const press = async key => { presses += 1; await page.keyboard.press(key); };
    await press('a');
    await press('ArrowDown');
    await press('Enter');
    await expect(studio.locator('.studio-diagram-edge[data-notation="pipe"]').first()).toBeFocused();
    await press('Enter');
    await expect.poll(() => events(page, 'edit').then(list => list.map(event => event.edit.op))).toEqual(['insert']);
    expect(presses).toBeLessThanOrEqual(5);
  });

  test('keys while the stage has focus: M moves, C connects, F folds, Delete deletes the chosen box', async ({ page }) => {
    await openStage(page, { design: openOutputDesign(), pipeline: { ...fullPipeline('heat'), foldable: true } });
    const studio = studioFrame(page);
    await studio.locator('[data-diagram-select-node="instance:heatMeasure"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('m');
    await expect(studio.locator('.studio-stage-prompt')).toContainText('Choose where');
    await page.keyboard.press('Escape');
    await page.keyboard.press('c');
    await expect(studio.locator('.studio-stage-prompt')).toContainText('Choose the box');
    await page.keyboard.press('Escape');
    await page.keyboard.press('f');
    await expect(studio.locator('[data-diagram-node="fold:heat"]')).toBeVisible();
  });
});

test.describe('round 6: pipes, stores, kinds, Kite’s patch', () => {
  test('a chosen pipe is deleted from the bar and with the Delete key, as disconnect; the chosen pipe and the one with focus say their kind', async ({ page }) => {
    const raw = { ...asFoundPipeline(), kinds: { 'camera--calibrateA': 'raw frames A', 'count--report': 'bursts' } };
    await openStage(page, { pipeline: raw });
    const studio = studioFrame(page);
    const pipe = studio.locator('path.studio-diagram-route-hit[data-diagram-edge="connection:camera--calibrateA"]');
    await pipe.dispatchEvent('click');
    await expect(studio.locator('.studio-stage-prompt')).toContainText('raw frames A');
    await studio.locator('.studio-stage-action').filter({ hasText: 'Delete' }).click();
    await expect.poll(() => events(page, 'edit').then(list => list.map(event => event.edit))).toEqual([{ op: 'disconnect', connection: 'camera--calibrateA' }]);
    await studio.getByRole('button', { name: 'Pipe from Count bursts to Report, bursts', exact: true }).focus();
    await expect(studio.locator('.studio-stage-prompt')).toContainText('bursts');
    await page.keyboard.press('Delete');
    await expect.poll(() => events(page, 'edit').then(list => list.at(-1).edit)).toEqual({ op: 'disconnect', connection: 'count--report' });
  });

  test('a drag the guard refuses puts the box back, and a chosen filter’s pipe rings sit on their pipes after a pan', async ({ page }) => {
    await openStage(page);
    await page.evaluate(() => { window.guardAnswer = 'Not there.'; });
    const studio = studioFrame(page);
    const before = await cardRects(page);
    const card = studio.locator('[data-diagram-select-node="instance:dropA"]');
    const pipe = studio.locator('path.studio-diagram-route-hit[data-diagram-edge="connection:measureA--detect"]');
    const from = await card.boundingBox();
    const to = await pipe.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 10, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => events(page, 'refused')).toHaveLength(1);
    // The refusal is said in the bar's line.
    await expect(studioFrame(page).locator('.studio-stage-prompt.is-refusal')).toHaveText('Not there.');
    await expect.poll(() => cardRects(page)).toEqual(before);
    await page.evaluate(() => { window.guardAnswer = undefined; });
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="Drop"]').click();
    const onLine = await frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-diagram-edge[data-notation="pipe"]')].every(control => {
      const box = control.getBoundingClientRect();
      const centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      const path = document.querySelector(`path.studio-diagram-route-hit[data-diagram-edge="${control.dataset.diagramEdge}"]`);
      const length = path.getTotalLength();
      const matrix = path.getScreenCTM();
      return Array.from({ length: 21 }, (_, index) => path.getPointAtLength(length * index / 20).matrixTransform(matrix))
        .some(point => Math.hypot(point.x - centre.x, point.y - centre.y) < 3);
    }));
    expect(onLine).toBe(true);
  });

  test('a shared store is drawn as a data store with writing and reading lines; Kite’s patch as a dashed line above the rows', async ({ page }) => {
    const design = asFound();
    design.instances.push({ id: 'store', type: 'Store', host: 'Processor1', queue: 10000 });
    design.connections = design.connections.filter(link => link.id !== 'count--report');
    design.connections.push({ id: 'count--store', from: 'count.out', to: 'store.in', mode: 'queue', delayMs: 0 },
      { id: 'store--report', from: 'store.out', to: 'report.in', mode: 'queue', delayMs: 0 });
    const pipeline = { ...asFoundPipeline(), palette: fullPipeline().palette,
      bypass: [{ id: 'patch', from: 'camera', to: 'report', label: 'reads the camera’s file' }] };
    await openStage(page, { design, pipeline });
    const studio = studioFrame(page);
    await expect(studio.locator('[data-diagram-node="instance:store"]')).toHaveClass(/studio-pipeline-store/);
    await expect(studio.locator('[data-diagram-node="instance:store"]')).toContainText('«data store»');
    await expect(studio.locator('path.studio-diagram-route[data-line-role="write"]')).toHaveCount(1);
    await expect(studio.locator('path.studio-diagram-route[data-line-role="read"]')).toHaveCount(1);
    await expect.poll(() => frameOf(page).evaluate(() => document.querySelector('.studio-flow-bypass').getAttribute('d'))).toMatch(/^M/);
    await expect(studio.locator('.studio-diagram-flow text').filter({ hasText: 'reads the camera’s file' })).toHaveCount(1);
    // The dashed line runs behind no card but its own two ends.
    const behind = await frameOf(page).evaluate(() => {
      const path = document.querySelector('.studio-flow-bypass');
      const length = path.getTotalLength();
      const matrix = path.getScreenCTM();
      const cards = [...document.querySelectorAll('.studio-diagram-node')].filter(card => !['instance:camera', 'instance:report'].includes(card.dataset.diagramNode));
      return Array.from({ length: 60 }, (_, index) => path.getPointAtLength(length * index / 59).matrixTransform(matrix)).flatMap(point => cards
        .filter(card => { const box = card.getBoundingClientRect(); return point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom; })
        .map(card => card.dataset.diagramNode));
    });
    expect(behind).toEqual([]);
    expect(await overlaps(page)).toEqual([]);
  });
});

test.describe('an idle moving stage holds still but for its items', () => {
  for (const [name, design, pipeline, steadyPipes] of [['as found', asFound, asFoundPipeline, ['camera--calibrateA', 'calibrateA--dropA', 'dropA--measureA']],
    ['three rows', fullDesign, () => fullPipeline(null), []]]) {
    test(`${name}: over three seconds of frames no card, label or the bar changes, and the pipes never all empty at once`, async ({ page }) => {
      await openStage(page, { design: design(), pipeline: pipeline() });
      await page.waitForTimeout(800);
      const frames = await frameOf(page).evaluate(() => new Promise(resolve => {
        const list = [];
        const start = performance.now();
        const picture = () => ({
          cards: [...document.querySelectorAll('.studio-diagram-node')].map(card => {
            const box = card.getBoundingClientRect();
            return `${card.dataset.diagramNode} ${box.left.toFixed(1)} ${box.top.toFixed(1)} ${box.width.toFixed(1)} ${card.textContent.trim()}`;
          }).join('|'),
          bar: (() => { const bar = document.querySelector('[data-studio-float="build"]'); const box = bar.getBoundingClientRect(); return `${box.width} ${box.height} ${bar.textContent}`; })(),
          layer: (() => { const layer = document.querySelector('.studio-diagram-flow'); const style = getComputedStyle(layer); return `${style.opacity} ${style.display} ${style.visibility} ${layer.getAttribute('viewBox')}`; })(),
          items: [...document.querySelectorAll('.studio-flow-item')].reduce((sum, path) => sum + ((path.getAttribute('d') ?? '').match(/M/g)?.length ?? 0), 0),
        });
        const step = () => {
          list.push(picture());
          if (performance.now() - start < 3000) requestAnimationFrame(step); else resolve(list);
        };
        requestAnimationFrame(step);
      }));
      expect(frames.length).toBeGreaterThan(60);
      for (const key of ['cards', 'bar', 'layer']) expect(new Set(frames.map(frame => frame[key])).size, `${key} changed`).toBe(1);
      expect(frames.filter(frame => frame.items === 0), 'frames with no item on any pipe').toEqual([]);
      // A pipe carrying the camera's steady stream always holds two items or more: one item alone jumps back to the pipe's
      // start as the next leaves the port, on every pipe at once, which reads as a flicker.
      const counts = await page.evaluate(() => new Promise(resolve => {
        const list = [];
        const start = performance.now();
        const step = () => {
          list.push(window.handle.flowState().onPipes);
          if (performance.now() - start < 2000) requestAnimationFrame(step); else resolve(list);
        };
        requestAnimationFrame(step);
      }));
      for (const pipe of steadyPipes) expect(counts.filter(onPipes => !(onPipes[pipe] >= 2)).length, `frames with fewer than two items on ${pipe}`).toBe(0);
    });
  }
});

test.describe('round 6: the run made readable', () => {
  test('traces stand under their boxes, still or moving; marks are larger; a replay plays from its start to its end', async ({ page }) => {
    await openStage(page);
    await page.evaluate(() => window.handle.showFlow({
      marks: [{ connection: 'camera--calibrateA', fromMs: 0, toMs: 10000, mark: 'damaged' }],
      traces: { dropA: ['3 damaged passed'], report: ['2 lines late'] },
    }));
    const words = () => studioFrame(page).locator('.studio-diagram-flow text').allTextContents();
    await expect.poll(words).toEqual(expect.arrayContaining([expect.stringContaining('3 damaged passed'), expect.stringContaining('2 lines late')]));
    const size = await frameOf(page).evaluate(() => {
      const box = path => { const { width } = document.querySelector(path).getBBox(); return width; };
      return { damaged: box('.studio-flow-item.is-damaged'), plain: box('.studio-flow-item.is-plain') };
    });
    expect(size.damaged).toBeGreaterThan(0);
    await page.evaluate(() => window.handle.playFlow({ from: 0, speed: 40 }));
    const start = await flowState(page);
    expect(start.playing).toBe(true);
    expect(start.progress).toBeLessThan(0.5);
    await expect.poll(() => flowState(page).then(state => [state.playing, state.progress]), { timeout: 15000 }).toEqual([false, 1]);
    await page.evaluate(() => window.handle.flowMotion('still'));
    await expect.poll(words).toEqual(expect.arrayContaining([expect.stringContaining('3 damaged passed')]));
    expect(await overlaps(page)).toEqual([]);
  });
});

// ---------------------------------------------------------------- Round 7: exercise 1's look, and Kite's walk

/** The stage still (Understand): no motion to wait for. */
async function openStill(page, { design = asFound(), pipeline = asFoundPipeline(), frame = STAGE_1280, show, dark = true } = {}) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const studio = await embed(page, { design, mission: stageMission(pipeline, { flow: false, edits: [], ...show }), frame, guard, dark });
  await connected(page);
  await asOnTheBoard(page);
  await expect(studio.locator('[data-diagram-select-node^="instance:"]').first()).toBeVisible();
  return studio;
}

/** The ship look, as a Stargazer board dresses the Studio's frame (js/voidbound/board-ship-look.mjs dressFrame). */
async function dressAsTheBoard(page) {
  await frameOf(page).evaluate(() => Promise.all(['voidbound-diagram.css', 'voidbound-blueprint.css'].map(name => new Promise(resolve => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `/css/${name}`;
    link.onload = link.onerror = resolve;
    document.head.append(link);
  }))));
}

/** The computed `properties` of `selector`'s first match, and of a reference element made like exercise 1's. */
const lookOf = (page, selector, reference, properties) => frameOf(page).evaluate(({ selector, reference, properties }) => {
  const viewport = document.querySelector('[data-studio-viewport]');
  const holder = document.createElement('div');
  holder.innerHTML = reference;
  holder.className = 'studio-diagram-stage';
  holder.style.setProperty('position', 'absolute');
  viewport.append(holder);
  const read = element => Object.fromEntries(properties.map(name => [name, getComputedStyle(element)[name]]));
  const result = { stage: read(document.querySelector(selector)), exerciseOne: read(holder.querySelector('[data-reference]')) };
  holder.remove();
  return result;
}, { selector, reference, properties });

test.describe('round 7: exercise 1’s look on a pipeline stage', () => {
  test('cards, names, marks, pipes, ports and the ground take the ship look exactly as exercise 1’s component cards do', async ({ page }) => {
    await openStill(page);
    await dressAsTheBoard(page);
    const card = await lookOf(page, '.studio-diagram-node.studio-pipeline-card',
      '<div class="studio-diagram-node" data-notation="component" data-reference></div>',
      ['backgroundImage', 'borderTopLeftRadius', 'borderTopColor', 'borderTopWidth', 'boxShadow']);
    expect(card.stage).toEqual(card.exerciseOne);
    const name = await lookOf(page, '.studio-pipeline-card .studio-diagram-node-label',
      '<div class="studio-diagram-node" data-notation="component"><span class="studio-diagram-node-label" data-reference>x</span></div>', ['color', 'fontWeight']);
    expect(name.stage).toEqual(name.exerciseOne);
    const mark = await lookOf(page, '.studio-pipeline-card .studio-uml-stereotype',
      '<div class="studio-diagram-node" data-notation="component"><span class="studio-uml-stereotype studio-uml-style-role" data-reference>x</span></div>', ['color', 'fontStyle']);
    expect(mark.stage).toEqual(mark.exerciseOne);
    const pin = await lookOf(page, '.studio-pipeline-card .studio-uml-pin',
      '<div class="studio-diagram-node" data-notation="component"><span class="studio-uml-pin" data-reference></span></div>',
      ['borderTopColor', 'borderTopLeftRadius', 'backgroundColor', 'boxShadow']);
    expect(pin.stage).toEqual(pin.exerciseOne);
    const pipe = await frameOf(page).evaluate(() => {
      const route = document.querySelector('path.studio-diagram-route[data-notation="pipe"]');
      const style = getComputedStyle(route);
      return { width: style.strokeWidth, filter: style.filter, stroke: style.stroke };
    });
    expect(pipe).toEqual({ width: '2.25px', filter: expect.stringContaining('drop-shadow'), stroke: expect.any(String) });
    const ground = await frameOf(page).evaluate(() => getComputedStyle(document.querySelector('[data-studio-viewport]')).backgroundImage);
    expect(ground).toContain('radial-gradient(95% 95% at 50% 46%');
  });

  test('a bar with nothing in it is not drawn: no empty pill over the stage', async ({ page }) => {
    const studio = await openStill(page);
    await expect(studio.locator('[data-studio-float="build"]')).toBeHidden();
  });
});

test.describe('round 7: cards named one at a time, and marks shown when Kite explains them', () => {
  const box = (page, id) => frameOf(page).evaluate(found => {
    const { left, top, width, height } = document.querySelector(`[data-diagram-node="${found}"]`).getBoundingClientRect();
    return { left, top, width, height };
  }, id);

  for (const marks of [true, false]) test(`marks ${marks ? 'on' : 'off'}: a card not named yet has its full size and says it is a step not named yet; naming it moves nothing and is said`, async ({ page }) => {
    const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), marks, unnamed: ['camera', 'calibrateA', 'dropA', 'measureA', 'detect', 'count', 'report'] },
      show: { announce: true } });
    await expect(studio.getByRole('button', { name: 'Step 2, not named yet', exact: true })).toBeVisible();
    await expect(studio.getByRole('button', { name: 'Calibrate A', exact: true })).toHaveCount(0);
    const invisible = await frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-pipeline-card.is-unnamed')]
      .every(card => [...card.querySelectorAll('.studio-diagram-node-label-hidden, .studio-uml-stereotype')].every(text => getComputedStyle(text).visibility === 'hidden')));
    expect(invisible).toBe(true);
    const before = await Promise.all(['instance:camera', 'instance:calibrateA', 'instance:report'].map(id => box(page, id)));
    await page.evaluate(() => window.handle.setPipeline({ unnamed: ['dropA', 'measureA', 'detect', 'count', 'report'] }));
    await expect(studio.getByRole('button', { name: 'Calibrate A', exact: true })).toBeVisible();
    await expect(studio.getByRole('button', { name: 'Optical camera', exact: true })).toBeVisible();
    expect(await Promise.all(['instance:camera', 'instance:calibrateA', 'instance:report'].map(id => box(page, id)))).toEqual(before);
    await expect(frameOf(page).locator('[data-studio-diagram-status]')).toContainText('Step 1 is Optical camera. Step 2 is Calibrate A.');
  });

  test('marks off: names show and no «source» or «sink»; turned on, they appear', async ({ page }) => {
    const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), marks: false } });
    await expect(studio.getByRole('button', { name: 'Report', exact: true })).toBeVisible();
    await expect(studio.locator('.studio-uml-stereotype')).toHaveCount(0);
    await page.evaluate(() => window.handle.setPipeline({ marks: true }));
    await expect(studio.locator('[data-diagram-node="instance:report"] .studio-uml-stereotype')).toHaveText('«sink»');
    await expect(studio.locator('[data-diagram-node="instance:camera"] .studio-uml-stereotype')).toHaveText('«source»');
  });
});

test.describe('round 7: what a box does stays written on it', () => {
  const NOTES = {
    camera: 'sends a raw frame twenty times a second',
    calibrateA: 'subtracts the camera’s own glow',
    dropA: 'throws away frames that don’t fit their checksum',
    measureA: 'turns each frame into one brightness',
    detect: 'finds where the star dims and comes back',
    count: 'groups the dims into bursts',
    report: 'writes one line per burst',
  };
  for (const [size, frame] of [['1280×720', { width: 884, height: 416 }], ['1360×860', { width: 956, height: 495 }]]) {
    test(`at ${size}, seven captions in one row read at 12 px or more, the row keeps one height, and no caption touches a pipe or a card`, async ({ page }) => {
      await openStill(page, { pipeline: { ...asFoundPipeline(), notes: NOTES }, frame });
      await page.waitForTimeout(400);
      const measured = await frameOf(page).evaluate(() => {
        const cards = [...document.querySelectorAll('.studio-pipeline-card')];
        const boxOf = element => element.getBoundingClientRect();
        const scale = card => card.getBoundingClientRect().height / card.offsetHeight;
        const notes = [...document.querySelectorAll('.studio-pipeline-note')];
        const routes = [...document.querySelectorAll('path.studio-diagram-route')].map(path => {
          const length = path.getTotalLength();
          const matrix = path.getScreenCTM();
          return Array.from({ length: 30 }, (_, index) => path.getPointAtLength(length * index / 29).matrixTransform(matrix));
        });
        const touches = [];
        for (const note of notes) {
          const box = boxOf(note);
          const own = note.closest('.studio-diagram-node');
          if (!own.contains(note) || box.right > boxOf(own).right + 0.5 || box.bottom > boxOf(own).bottom + 0.5) touches.push(`${own.dataset.diagramNode} spills`);
          for (const card of cards) if (card !== own) {
            const other = boxOf(card);
            if (box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top) touches.push(`${own.dataset.diagramNode} on ${card.dataset.diagramNode}`);
          }
          for (const points of routes) if (points.some(point => point.x > box.left - 2 && point.x < box.right + 2 && point.y > box.top - 2 && point.y < box.bottom + 2)) touches.push(`${own.dataset.diagramNode} on a pipe`);
        }
        return {
          notePx: Math.min(...notes.map(note => parseFloat(getComputedStyle(note).fontSize) * scale(note.closest('.studio-diagram-node')))),
          namePx: Math.min(...cards.map(card => parseFloat(getComputedStyle(card.querySelector('.studio-diagram-node-label')).fontSize) * scale(card))),
          heights: new Set(cards.map(card => Math.round(boxOf(card).height))).size,
          lines: Math.max(...notes.map(note => Math.round(note.getBoundingClientRect().height / (parseFloat(getComputedStyle(note).lineHeight) * scale(note.closest('.studio-diagram-node')) || 1)))),
          inFrame: cards.every(card => { const box = boxOf(card); return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight; }),
          touches,
        };
      });
      if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/r7-captions-${frame.width}x${frame.height}.png` });
      expect(measured.notePx).toBeGreaterThanOrEqual(12);
      expect(measured.namePx).toBeGreaterThanOrEqual(size === '1360×860' ? 13 : 12);
      expect(measured.heights).toBe(1);
      expect(measured.inFrame).toBe(true);
      expect(measured.touches).toEqual([]);
    });
  }
});

test.describe('round 7: what travels in a pipe, shown under it', () => {
  const NOTES = {
    calibrateA: 'subtracts the camera’s own glow', dropA: 'throws away frames that fail their checksum',
    measureA: 'turns each frame into one brightness', detect: 'finds where the star dims',
  };
  const BRIGHTNESS = Array.from({ length: 45 }, (_, index) => ([14, 15, 31, 32].includes(index) ? 40 : 360 + (index % 3)));
  const sampleBoxes = page => frameOf(page).evaluate(() => {
    const box = element => (({ left, right, top, bottom }) => ({ left, right, top, bottom }))(element.getBoundingClientRect());
    return {
      samples: [...document.querySelectorAll('.studio-pipe-sample')].map(sample => ({ connection: sample.dataset.pipeSample, box: box(sample),
        leader: box(sample.querySelector('.studio-pipe-sample-leader')), name: sample.getAttribute('aria-label') })),
      cards: [...document.querySelectorAll('.studio-diagram-node')].map(card => ({ id: card.dataset.diagramNode, box: box(card) })),
      pipes: Object.fromEntries([...document.querySelectorAll('path.studio-diagram-route-hit[data-diagram-edge^="connection:"]')].map(path => {
        const point = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
        return [path.dataset.diagramEdge.slice('connection:'.length), { x: point.x, y: point.y }];
      })),
      viewport: box(document.querySelector('[data-studio-viewport]')),
    };
  });
  const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  for (const [size, frame] of [['1280×720', { width: 884, height: 416 }], ['1360×860', { width: 956, height: 495 }]]) {
    test(`at ${size}, samples stand under the middle of their pipes, on nothing else and inside the frame; cards do not move`, async ({ page }) => {
      const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), notes: NOTES, samples: true }, frame });
      await page.waitForTimeout(300);
      const before = await cardRects(page);
      await page.evaluate(brightness => {
        window.handle.showSample('camera--calibrateA', { text: 'frames, 20 a second', tiles: { count: 12, dark: [3, 4] } });
        window.handle.showSample('measureA--detect', { text: 'a brightness per frame', chart: { values: brightness, alt: 'Brightness near 360, with two dips to about 40' } });
        window.handle.showSample('detect--count', { text: 'dim · dim' });
        window.handle.showSample('count--report', { text: '2' });
      }, BRIGHTNESS);
      await expect(studio.locator('.studio-pipe-sample')).toHaveCount(4);
      await page.waitForTimeout(200);
      expect(await cardRects(page)).toEqual(before);
      const { samples, cards, pipes, viewport } = await sampleBoxes(page);
      for (const sample of samples) {
        const pipe = pipes[sample.connection];
        expect(Math.abs((sample.leader.left + sample.leader.right) / 2 - pipe.x), `${sample.connection}: its leader starts at its pipe`).toBeLessThan(3);
        expect(Math.abs(sample.leader.top - pipe.y), `${sample.connection}: from the pipe's line`).toBeLessThan(4);
        expect(sample.leader.bottom).toBeGreaterThanOrEqual(sample.box.top - 1);
        expect(sample.box.left >= viewport.left && sample.box.right <= viewport.right && sample.box.bottom <= viewport.bottom, `${sample.connection} inside`).toBe(true);
        for (const card of cards) expect(meets(sample.box, card.box), `${sample.connection} on ${card.id}`).toBe(false);
        for (const other of samples) if (other !== sample) expect(meets(sample.box, other.box), `${sample.connection} on ${other.connection}`).toBe(false);
      }
      expect(samples.find(sample => sample.connection === 'camera--calibrateA').name).toBe('On the pipe from Optical camera to Calibrate A: frames, 20 a second');
      await expect(studio.getByRole('img', { name: 'Brightness near 360, with two dips to about 40' })).toBeVisible();
      await expect(studio.getByRole('img', { name: '12 frames, 2 of them black' })).toBeVisible();
      const px = await frameOf(page).evaluate(() => {
        const sample = document.querySelector('.studio-pipe-sample-text');
        const card = document.querySelector('.studio-diagram-node');
        return parseFloat(getComputedStyle(sample).fontSize) * card.getBoundingClientRect().height / card.offsetHeight;
      });
      expect(px).toBeGreaterThanOrEqual(12);
      if (process.env.STUDIO_PICTURES) {
        await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/r7-samples-${frame.width}x${frame.height}.png` });
        await dressAsTheBoard(page);
        await page.waitForTimeout(300);
        await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/r7-samples-ship-${frame.width}x${frame.height}.png` });
      }
      await page.evaluate(() => window.handle.showSample('detect--count', null));
      await expect(studio.locator('.studio-pipe-sample')).toHaveCount(3);
      await page.evaluate(() => window.handle.clearSamples());
      await expect(studio.locator('.studio-pipe-sample')).toHaveCount(0);
    });
  }
});

test.describe('round 7: port squares shown when Kite explains them', () => {
  test('ports off: no square shows, each pipe ends at its card’s edge; turned on, the squares appear and nothing moves', async ({ page }) => {
    const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), ports: false } });
    const pins = () => frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-pipeline-card .studio-uml-pin')]
      .filter(pin => pin.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length);
    expect(await pins()).toBe(0);
    const ends = await frameOf(page).evaluate(() => {
      const path = document.querySelector('path.studio-diagram-route-hit[data-diagram-edge="connection:calibrateA--dropA"]');
      const matrix = path.getScreenCTM();
      const start = path.getPointAtLength(0).matrixTransform(matrix);
      const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix);
      const from = document.querySelector('[data-diagram-node="instance:calibrateA"]').getBoundingClientRect();
      const to = document.querySelector('[data-diagram-node="instance:dropA"]').getBoundingClientRect();
      return { start: start.x - from.right, end: to.left - end.x };
    });
    expect(Math.abs(ends.start)).toBeLessThan(2);
    expect(Math.abs(ends.end)).toBeLessThan(2);
    const before = await cardRects(page);
    await page.evaluate(() => window.handle.setPipeline({ ports: true }));
    await expect.poll(pins).toBeGreaterThan(5);
    expect(await cardRects(page)).toEqual(before);
    await expect(studio.getByRole('button', { name: 'Calibrate A', exact: true })).toBeVisible();
  });
});

test.describe('round 7: the list of filters in the page’s own groups, and the store as a store', () => {
  const groups = [
    { id: 'heat', heading: 'For the heat camera only', line: 'Copies of the A filters, for format B.' },
    { id: 'any', heading: 'For any camera', line: 'These read a common frame.' },
    { id: 'join', heading: 'To bring two cameras’ data together', line: 'Two pipes in, one out, or one store for all.' },
    { id: 'chain', heading: 'In the chain already', line: '' },
  ];
  const palette = [
    { type: 'Drop', label: 'Drop damaged B', group: 'heat', does: 'throws away heat frames that fail their check', cost: 'about 10 minutes' },
    { type: 'UnpackB', label: 'Unpack B', group: 'any', does: 'turns format B into common frames', cost: 'about 10 minutes' },
    { type: 'Match', label: 'Match', group: 'join', does: 'pairs each dim with numbers from the same moment', cost: '1 minute to wire' },
    { type: 'Store', label: 'Shared store', group: 'join', store: true, does: 'keeps everything by time', cost: '1 minute to wire' },
    { type: 'Count', label: 'Count bursts', group: 'chain' },
  ];

  test('each group has its heading and its line; a store’s entry says it is a data store and shows its shape', async ({ page }) => {
    const studio = await openStage(page, { pipeline: { ...asFoundPipeline(), groups, palette } });
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    const list = studio.getByRole('group', { name: 'Palette' });
    for (const group of groups) {
      const section = list.getByRole('region', { name: group.heading });
      await expect(section.getByRole('heading', { name: group.heading })).toBeVisible();
      if (group.line) await expect(section.locator('.studio-stage-palette-intro')).toHaveText(group.line);
    }
    await expect(list.getByRole('region', { name: 'To bring two cameras’ data together' }).locator('[data-stage-entry]')).toHaveCount(2);
    const store = list.locator('[data-stage-entry="Store"]');
    await expect(store).toHaveAccessibleName(/^Shared store, a data store/);
    await expect(store.locator('.studio-stage-palette-store')).toBeVisible();
  });

  test('a store’s card is drawn as a store in the ship look too, and says it is one', async ({ page }) => {
    const design = asFound();
    design.instances.push({ id: 'store', type: 'Store', host: 'Processor1', queue: 10000 });
    design.connections = design.connections.filter(link => link.id !== 'count--report');
    design.connections.push({ id: 'count--store', from: 'count.out', to: 'store.in', mode: 'queue', delayMs: 0 },
      { id: 'store--report', from: 'store.out', to: 'report.in', mode: 'queue', delayMs: 0 });
    const studio = await openStill(page, { design, pipeline: { ...asFoundPipeline(), groups, palette } });
    await dressAsTheBoard(page);
    await expect(studio.getByRole('button', { name: 'Shared store, a data store', exact: true })).toBeVisible();
    const shape = await frameOf(page).evaluate(() => {
      const store = document.querySelector('[data-diagram-node="instance:store"]');
      const filter = document.querySelector('[data-diagram-node="instance:count"]');
      return { store: getComputedStyle(store).borderTopLeftRadius, filter: getComputedStyle(filter).borderTopLeftRadius,
        lid: getComputedStyle(store, '::before').content };
    });
    expect(shape.store).not.toBe(shape.filter);
    expect(shape.lid).toBe('""');
  });
});

test.describe('the pointer over a still stage changes nothing on it', () => {
  /** Every card's, pipe's, sample's and the bar's box and visibility, and the elements of the stage, per frame. */
  const watch = page => frameOf(page).evaluate(() => {
    window.stageFrames = [];
    window.stageChanges = 0;
    const root = document.querySelector('.architecture-studio');
    new MutationObserver(records => { for (const record of records) window.stageChanges += record.addedNodes.length + record.removedNodes.length; })
      .observe(root.querySelector('[data-studio-viewport]'), { subtree: true, childList: true });
    const picture = () => [...root.querySelectorAll('.studio-diagram-node, path.studio-diagram-route, .studio-pipe-sample, [data-studio-float="build"]')]
      .map(element => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return `${left.toFixed(1)},${top.toFixed(1)},${width.toFixed(1)},${height.toFixed(1)},${element.checkVisibility({ visibilityProperty: true, opacityProperty: true })}`;
      }).join('|');
    const step = () => { window.stageFrames.push(picture()); window.stageWatch = requestAnimationFrame(step); };
    step();
  });
  const stop = page => frameOf(page).evaluate(() => {
    cancelAnimationFrame(window.stageWatch);
    return { distinct: new Set(window.stageFrames).size, frames: window.stageFrames.length, changes: window.stageChanges };
  });

  for (const [name, show] of [['the walk', {}], ['Design', { edits: undefined }]]) {
    test(`${name}: resting on and moving across a card, a pipe and a sample moves, resizes, shows or hides nothing`, async ({ page }) => {
      const studio = await openStill(page, {
        pipeline: { ...asFoundPipeline(), samples: true, unnamed: ['calibrateA', 'dropA', 'measureA', 'detect', 'count'], kinds: { 'camera--calibrateA': 'raw frames A' } },
        frame: { width: 884, height: 416 }, show,
      });
      await page.evaluate(() => window.handle.showSample('camera--calibrateA', { text: 'frames, 20 a second', tiles: { count: 12, dark: [3] } }));
      await page.waitForTimeout(500);
      const iframe = await page.locator('iframe').boundingBox();
      const at = async selector => {
        const box = await studio.locator(selector).first().boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const points = [await at('[data-diagram-node="instance:camera"]'), await at('[data-diagram-node="instance:dropA"]'),
        await at('path.studio-diagram-route-hit[data-diagram-edge="connection:camera--calibrateA"]'),
        await at('path.studio-diagram-route-hit[data-diagram-edge="connection:measureA--detect"]'),
        await at('.studio-pipe-sample'), await at('.studio-pipe-sample-leader'), { x: iframe.x + 40, y: iframe.y + iframe.height - 40 }];
      await page.mouse.move(points[0].x, points[0].y);
      await page.waitForTimeout(300);
      await watch(page);
      for (const point of points) {
        await page.mouse.move(point.x, point.y, { steps: 12 });
        await page.waitForTimeout(250);
        // Across the card's edge and the gap beside it, a pixel at a time.
        for (let dx = -6; dx <= 6; dx += 1) await page.mouse.move(point.x + dx, point.y + dx / 2);
      }
      await page.waitForTimeout(300);
      const seen = await stop(page);
      expect(seen.frames).toBeGreaterThan(30);
      expect(seen.distinct, 'pictures of the stage while the pointer moves').toBe(1);
      expect(seen.changes, 'elements added to or taken from the stage').toBe(0);
    });
  }
});

test.describe('pressing a pipe moves nothing, and nothing says an internal name', () => {
  for (const [size, frame] of [['1280×720', { width: 884, height: 416 }], ['1360×860', { width: 956, height: 495 }]]) {
    test(`at ${size}, pressing pipe after pipe in a still stage keeps every card where it is; the bar stays on one line inside the frame`, async ({ page }) => {
      const kinds = { 'camera--calibrateA': 'a raw frame A: when it was taken, the picture and its checksum', 'calibrateA--dropA': 'a calibrated frame A',
        'dropA--measureA': 'a frame A that passed its checksum', 'measureA--detect': 'one brightness a frame' };
      const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), kinds }, frame });
      await page.waitForTimeout(400);
      const before = await cardRects(page);
      for (const pipe of Object.keys(kinds)) {
        await studio.locator(`path.studio-diagram-route-hit[data-diagram-edge="connection:${pipe}"]`).dispatchEvent('click');
        await page.waitForTimeout(250);
        expect(await cardRects(page), `after pressing ${pipe}`).toEqual(before);
        const bar = await rectOf(page, '[data-studio-float="build"]');
        const viewport = await frameRect(page);
        expect(bar.right, 'the bar inside the frame').toBeLessThanOrEqual(viewport.right + 0.5);
      }
    });
  }

  test('a pipe that is gone is not offered by its id; a sentence names a box made in the same step by its name', async ({ page }) => {
    const studio = await openStage(page);
    const pipe = studio.locator('path.studio-diagram-route-hit[data-diagram-edge="connection:measureA--detect"]');
    await pipe.dispatchEvent('click');
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="Calibrate"]').click();
    await studio.getByRole('button', { name: 'Pipe from Measure A to Detect dims', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'edit').then(list => list.length)).toBe(1);
    const shown = await frameOf(page).evaluate(() => [document.querySelector('[data-studio-float="build"]').textContent,
      ...[...document.querySelectorAll('.studio-stage-action')].map(button => button.getAttribute('aria-label'))].join(' '));
    expect(shown).not.toMatch(/--/);
    const sentence = (await events(page, 'edit')).at(-1).sentence;
    expect(sentence).not.toMatch(/calibrate-\d/);
  });
});

test.describe('round 8: the review’s stage findings', () => {
  test('a student’s Pause holds through every replay the page starts (WCAG 2.2.2)', async ({ page }) => {
    const studio = await openStage(page);
    await studio.getByRole('button', { name: 'Pause motion', exact: true }).click();
    await expect.poll(() => flowState(page).then(state => state.motion)).toBe('paused');
    await page.evaluate(() => window.handle.playFlow({ from: 0 }));
    const start = await flowState(page);
    expect(start.motion).toBe('paused');
    await page.waitForTimeout(600);
    expect((await flowState(page)).clockMs).toBe(start.clockMs);
    await expect(studio.getByRole('button', { name: 'Play motion', exact: true })).toBeVisible();
    await page.evaluate(() => window.handle.showFlow({ marks: [] }));
    expect((await flowState(page)).motion).toBe('paused');
  });

  test('no skip link takes a tab stop in a mission’s frame', async ({ page }) => {
    await openStill(page);
    const links = await frameOf(page).evaluate(() => [...document.querySelectorAll('a.skip-link, a.studio-skip-link')]
      .filter(link => getComputedStyle(link).display !== 'none' && !link.hidden).map(link => link.textContent));
    expect(links).toEqual([]);
  });

  test('a phase with nothing to say in the bar gives its room to the diagram; pressing pipes still moves nothing', async ({ page }) => {
    const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), kinds: { 'camera--calibrateA': 'a raw frame A' } }, frame: { width: 884, height: 416 } });
    await page.waitForTimeout(300);
    expect(await frameOf(page).evaluate(() => document.querySelector('[data-studio-float="build"]').getClientRects().length)).toBe(0);
    const before = await cardRects(page);
    await studio.locator('path.studio-diagram-route-hit[data-diagram-edge="connection:camera--calibrateA"]').dispatchEvent('click');
    await studio.getByRole('button', { name: /^Pipe from Calibrate A to Drop damaged A/ }).focus();
    await page.waitForTimeout(300);
    expect(await cardRects(page)).toEqual(before);
  });

  test('a pipe under the pointer lights up and shows a pointer; a card does too, with grab only where it can be dragged', async ({ page }) => {
    const studio = await openStill(page);
    const hit = studio.locator('path.studio-diagram-route-hit[data-diagram-edge="connection:camera--calibrateA"]');
    const route = () => frameOf(page).evaluate(() => {
      const path = [...document.querySelectorAll('path.studio-diagram-route[data-notation="pipe"]')]
        .find(item => item.nextElementSibling?.dataset.diagramEdge === 'connection:camera--calibrateA');
      return { width: getComputedStyle(path).strokeWidth, cursor: getComputedStyle(path.nextElementSibling).cursor };
    });
    const plain = await route();
    const box = await hit.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const hovered = await route();
    expect(hovered.width).not.toBe(plain.width);
    expect(hovered.cursor).toBe('pointer');
    const card = studio.locator('[data-diagram-node="instance:dropA"]');
    const look = () => card.evaluate(element => ({ outline: getComputedStyle(element).outlineStyle,
      cursor: getComputedStyle(element.querySelector('.studio-diagram-node-label')).cursor }));
    const resting = await look();
    const cardBox = await card.boundingBox();
    await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
    const over = await look();
    expect(over.outline).not.toBe(resting.outline);
    expect(over.cursor).toBe('pointer');
  });

  test('where a box can be moved, it shows grab; the bar keeps one height and shows its whole instruction', async ({ page }) => {
    const studio = await openStage(page, { frame: { width: 884, height: 416 } });
    expect(await studio.locator('[data-diagram-node="instance:dropA"] .studio-diagram-node-label').evaluate(label => getComputedStyle(label).cursor)).toBe('grab');
    const bar = () => rectOf(page, '[data-studio-float="build"]');
    const before = await bar();
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    await studio.locator('[data-stage-entry="Calibrate"]').click();
    const prompt = studio.locator('.studio-stage-prompt');
    await expect(prompt).toContainText('Choose where Calibrate goes');
    expect(await prompt.evaluate(element => element.scrollWidth <= element.clientWidth + 1 && element.scrollHeight <= element.clientHeight + 1), 'the whole instruction shows').toBe(true);
    expect((await bar()).bottom).toBe(before.bottom);
  });

  test('on a phone, the box Kite names comes into view, and the pan note does not ask for Tab', async ({ page }) => {
    const unnamed = ['camera', 'calibrateA', 'dropA', 'measureA', 'detect', 'count', 'report'];
    await page.setViewportSize({ width: 390, height: 844 });
    const studio = await openStill(page, { pipeline: { ...asFoundPipeline(), unnamed }, frame: { width: 358, height: 300 }, show: { zoom: 0.9 } });
    await expect(studio.locator('.studio-stage-prompt')).toContainText('Wider than the stage');
    await expect(studio.locator('.studio-stage-prompt')).not.toContainText('Tab');
    await page.evaluate(() => window.handle.setPipeline({ unnamed: ['calibrateA', 'dropA', 'measureA', 'detect', 'count'] }));
    await expect(studio.getByRole('button', { name: 'Report', exact: true })).toBeInViewport();
  });

  test('after a Move or a Delete by keyboard, focus stays on the stage: on the moved box, or on the box after the deleted one', async ({ page }) => {
    const studio = await openStage(page);
    await canvas(studio).locator('[data-diagram-select-node="instance:dropA"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('m');
    await canvas(studio).getByRole('button', { name: 'Pipe from Optical camera to Calibrate A', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'edit').then(list => list.length)).toBe(1);
    await expect(canvas(studio).locator('[data-diagram-select-node="instance:dropA"]')).toBeFocused();
    await canvas(studio).locator('[data-diagram-select-node="instance:measureA"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Delete');
    await expect.poll(() => events(page, 'edit').then(list => list.length)).toBe(2);
    await expect(canvas(studio).locator('[data-diagram-select-node="instance:detect"]')).toBeFocused();
  });

  test('ports that are not controls on a stage are not read out ("Out · Item")', async ({ page }) => {
    const studio = await openStill(page);
    await expect(studio.getByRole('button', { name: /output on|input on/ })).toHaveCount(0);
  });

  test('Ctrl+Z on the stage undoes the last change, and the page hears it', async ({ page }) => {
    const studio = await openStage(page);
    await page.evaluate(() => window.handle.edit({ op: 'move', instance: 'dropA', connection: 'camera--calibrateA' }));
    await canvas(studio).locator('[data-diagram-select-node="instance:camera"]').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(() => events(page, 'edit').then(list => list.at(-1).edit)).toEqual({ op: 'undo' });
  });

  test('items on a busy pipe and in a queue stand apart: no two dots overlap, and no track is drawn under a card', async ({ page }) => {
    await openStage(page, { design: fullDesign({ laserHost: 'Processor1' }), pipeline: fullPipeline(null) });
    await page.waitForTimeout(1500);
    const found = await frameOf(page).evaluate(() => {
      const dots = [];
      for (const path of document.querySelectorAll('.studio-flow-item.is-plain')) {
        for (const match of (path.getAttribute('d') ?? '').matchAll(/M([\d.-]+) ([\d.-]+)/g)) dots.push([Number(match[1]), Number(match[2])]);
      }
      let close = 0;
      for (let i = 0; i < dots.length; i += 1) for (let j = i + 1; j < dots.length; j += 1) {
        if (Math.hypot(dots[i][0] - dots[j][0], dots[i][1] - dots[j][1]) < 6) close += 1;
      }
      return { dots: dots.length, close, track: document.querySelector('.studio-flow-track')?.getAttribute('d') ?? '' };
    });
    expect(found.dots).toBeGreaterThan(10);
    expect(found.close).toBe(0);
    expect(found.track).toBe('');
  });

  test('the stage’s text alternative has no doubled full stop', async ({ page }) => {
    await openStage(page, { design: fullDesign(), pipeline: fullPipeline(null) });
    for (const motion of ['still', 'moving']) {
      await page.evaluate(next => window.handle.flowMotion(next), motion);
      await expect.poll(() => flowState(page).then(state => state.summary)).toMatch(/\.$/);
      expect((await flowState(page)).summary).not.toMatch(/\.\./);
    }
  });

  for (const [size, frame] of [['1280×720', { width: 884, height: 416 }], ['1360×860', { width: 956, height: 495 }]]) {
    test(`at ${size}, the open list of filters covers no source; a group the page marks collapsed opens when pressed`, async ({ page }) => {
      const groups = [{ id: 'new', heading: 'New filters', line: 'Written for this camera.' },
        { id: 'chain', heading: 'In the chain already', line: 'The filters the chain has.', collapsed: true }];
      const palette = [{ type: 'Drop', label: 'Drop damaged B', group: 'new', does: 'throws away damaged frames', cost: 'about 10 minutes' },
        { type: 'Calibrate', label: 'Calibrate B', group: 'new', does: 'subtracts the glow', cost: 'about 10 minutes' },
        { type: 'Measure', label: 'Measure B', group: 'new', does: 'turns a frame into a number', cost: 'about 10 minutes' },
        { type: 'Count', label: 'Count bursts', group: 'chain' }];
      const studio = await openStage(page, { design: fullDesign(), pipeline: { ...fullPipeline(null), groups, palette }, frame });
      await studio.getByRole('button', { name: 'Filters', exact: true }).click();
      const list = studio.getByRole('group', { name: 'Palette' });
      await expect(list).toBeVisible();
      const overlaps = await frameOf(page).evaluate(() => {
        const box = document.querySelector('.studio-stage-palette').getBoundingClientRect();
        return ['camera', 'heat', 'laser'].filter(id => {
          const card = document.querySelector(`[data-diagram-node="instance:${id}"]`).getBoundingClientRect();
          return card.left < box.right && card.right > box.left && card.top < box.bottom && card.bottom > box.top;
        });
      });
      expect(overlaps).toEqual([]);
      const toggle = list.getByRole('button', { name: 'In the chain already', exact: true });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(list.locator('[data-stage-entry="Count"]')).toBeHidden();
      await expect(list.getByRole('button', { name: 'New filters' })).toHaveCount(0);
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(list.locator('[data-stage-entry="Count"]')).toBeVisible();
      await toggle.press('Enter');
      await expect(list.locator('[data-stage-entry="Count"]')).toBeHidden();
    });
  }
});

test.describe('round 10: the fourth play-through’s stage faults', () => {
  /** A design whose Measure B has an open output: a heat row of three new filters after the heat camera. */
  function heatRowDesign() {
    const design = fullDesign();
    // The heat row ends in heatMeasure, its pipe into Match (heat) taken away: Measure B's output is open.
    design.connections = design.connections.filter(link => link.id !== 'heatMeasure--matchHeat');
    return design;
  }
  const ringedCards = page => frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-diagram-node.is-connect-target')].map(card => card.dataset.diagramNode));

  test('Connect rings the boxes that can take the pipe, not the pipes, and a press on a ringed box connects', async ({ page }) => {
    const studio = await openStage(page, { design: heatRowDesign(), pipeline: fullPipeline('heat') });
    await canvas(studio).locator('[data-diagram-select-node="instance:heatMeasure"]').click();
    await studio.locator('.studio-stage-action[data-stage-action="connect"]').click();
    expect(await ringedCards(page)).toEqual(['instance:matchHeat']);
    const pipeRings = await frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-diagram-edge[data-notation="pipe"]')]
      .filter(control => getComputedStyle(control).clipPath === 'none' && control.getBoundingClientRect().width > 2).length);
    expect(pipeRings).toBe(0);
    const target = await canvas(studio).locator('[data-diagram-node="instance:matchHeat"]').boundingBox();
    await page.mouse.click(target.x + target.width / 2, target.y + target.height - 6);
    await expect.poll(() => events(page, 'edit').then(list => list.at(-1)?.edit)).toMatchObject({ op: 'connect', from: 'heatMeasure.out', to: 'matchHeat.partner' });
    expect(await ringedCards(page)).toEqual([]);
  });

  test('Connect with no box that can take the pipe says so at once, in the page’s words when it gives them', async ({ page }) => {
    const studio = await openStage(page, { design: heatRowDesign(), pipeline: { ...fullPipeline('heat'), words: { connectNone: '{box} has nowhere to go yet: every box’s inputs are taken.' } } });
    // Fill Match (heat)'s partner first, from the optical branch's end, so nothing is left.
    await page.evaluate(() => window.handle.edit({ op: 'connect', from: 'heatCalibrate.out', to: 'matchHeat.partner' }));
    await canvas(studio).locator('[data-diagram-select-node="instance:heatMeasure"]').click();
    await studio.locator('.studio-stage-action[data-stage-action="connect"]').click();
    await expect(studio.locator('.studio-stage-prompt')).toHaveText('Measure has nowhere to go yet: every box’s inputs are taken.');
    expect((await events(page, 'refused')).at(-1)).toEqual({ kind: 'refused', edit: { op: 'connect', from: 'heatMeasure' },
      sentence: 'Measure has nowhere to go yet: every box’s inputs are taken.', code: 'no-port' });
    expect(await ringedCards(page)).toEqual([]);
  });

  test('a press anywhere on a box chooses it, and its keys stand beside it, inside the frame; another box takes them along', async ({ page }) => {
    const studio = await openStage(page, { pipeline: { ...asFoundPipeline(), notes: { dropA: 'throws away frames that fail their checksum' } } });
    const pressBody = async id => {
      const note = canvas(studio).locator(`[data-diagram-node="instance:${id}"] .studio-pipeline-note, [data-diagram-node="instance:${id}"]`).first();
      const box = await note.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height - 5);
    };
    for (const id of ['dropA', 'measureA']) {
      await pressBody(id);
      const keys = studio.locator('.studio-stage-actions');
      await expect(keys.locator('[data-stage-action="move"]')).toBeVisible();
      const card = await canvas(studio).locator(`[data-diagram-node="instance:${id}"]`).boundingBox();
      const group = await keys.boundingBox();
      const frame = await page.locator('iframe').boundingBox();
      expect(Math.abs(group.x - card.x), `${id}: the keys start under the box`).toBeLessThan(card.width);
      expect(group.y >= card.y + card.height - 1 || group.y + group.height <= card.y + 1, `${id}: beside it, above or below`).toBe(true);
      expect(group.x >= frame.x && group.x + group.width <= frame.x + frame.width && group.y + group.height <= frame.y + frame.height).toBe(true);
      const moveKey = await keys.locator('[data-stage-action="move"]').boundingBox();
      expect(moveKey.height).toBeGreaterThanOrEqual(24);
    }
  });

  test('a refusal in the bar clears at the next action', async ({ page }) => {
    const studio = await openStage(page);
    await page.evaluate(() => window.handle.edit({ op: 'remove', instance: 'camera' }));
    await expect(studio.locator('.studio-stage-prompt.is-refusal')).toBeVisible();
    await canvas(studio).locator('[data-diagram-select-node="instance:dropA"]').click();
    await expect(studio.locator('.studio-stage-prompt.is-refusal')).toHaveCount(0);
    await page.evaluate(() => window.handle.edit({ op: 'remove', instance: 'camera' }));
    await expect(studio.locator('.studio-stage-prompt.is-refusal')).toBeVisible();
    await page.evaluate(() => window.handle.playFlow({ from: 0 }));
    await expect(studio.locator('.studio-stage-prompt.is-refusal')).toHaveCount(0);
  });

  for (const [size, frame] of [['1280×720', { width: 884, height: 416 }], ['1360×860', { width: 956, height: 495 }]]) {
    test(`at ${size}, the bar stays one line while a filter is placed, and no text runs under Pause`, async ({ page }) => {
      const studio = await openStage(page, { frame });
      await canvas(studio).locator('[data-diagram-select-node="instance:dropA"]').click();
      const before = await rectOf(page, '[data-studio-float="build"]');
      const cards = await cardRects(page);
      await studio.getByRole('button', { name: 'Filters', exact: true }).click();
      await studio.locator('[data-stage-entry="Calibrate"]').click();
      await expect(studio.locator('.studio-stage-prompt')).toContainText('Choose where Calibrate goes');
      const after = await rectOf(page, '[data-studio-float="build"]');
      expect(after.bottom - after.top).toBe(before.bottom - before.top);
      expect(await cardRects(page)).toEqual(cards);
      const clash = await frameOf(page).evaluate(() => {
        const pause = document.querySelector('.studio-flow-pause');
        const text = [...document.querySelectorAll('.studio-flow-legend > p')].filter(p => p.checkVisibility());
        if (!pause?.checkVisibility()) return [];
        const p = pause.getBoundingClientRect();
        return text.map(t => t.getBoundingClientRect()).filter(t => t.right > p.left + 0.5 && t.left < p.right && t.bottom > p.top && t.top < p.bottom).length;
      });
      expect(clash).toEqual(0);
    });
  }

  test('no stray marks: no dot under a box, and a mark on a pipe is named in the legend', async ({ page }) => {
    await openStage(page, { design: fullDesign({ laserHost: 'Processor1' }), pipeline: fullPipeline(null) });
    await page.evaluate(() => window.handle.showFlow({ marks: [{ connection: 'laser--laserUnpack', fromMs: 0, toMs: 10000, mark: 'damaged' }] }));
    await page.waitForTimeout(1200);
    const under = await frameOf(page).evaluate(() => {
      const cards = [...document.querySelectorAll('.studio-diagram-node')].map(card => card.getBoundingClientRect());
      const dots = [...document.querySelectorAll('.studio-flow-item')].flatMap(path => {
        const matrix = path.getScreenCTM();
        return [...(path.getAttribute('d') ?? '').matchAll(/M([\d.-]+) ([\d.-]+)/g)].map(m => new DOMPoint(Number(m[1]), Number(m[2])).matrixTransform(matrix));
      });
      return dots.filter(dot => cards.some(card => dot.x > card.left && dot.x < card.right && dot.y > card.bottom && dot.y < card.bottom + 12)).length;
    });
    expect(under).toBe(0);
    await expect(studioFrame(page).locator('.studio-flow-legend')).toContainText('× damaged');
  });

  test('rows are stacked so that no pipe crosses another: a branch that joins further left stands higher', async ({ page }) => {
    const design = fullDesign();
    // The laser joins the chain at the first Match, the heat at the second: the laser joins at an earlier column.
    const partnerOf = { 'matchHeat.partner': 'matchLaser.partner', 'matchLaser.partner': 'matchHeat.partner' };
    design.connections = design.connections.map(link => (partnerOf[link.to] ? { ...link, to: partnerOf[link.to] } : link));
    await openStage(page, { design, pipeline: fullPipeline(null) });
    const crossings = await frameOf(page).evaluate(() => {
      const paths = [...document.querySelectorAll('path.studio-diagram-route[data-notation="pipe"]')].map(path => {
        const length = path.getTotalLength();
        return Array.from({ length: 60 }, (_, index) => path.getPointAtLength(length * index / 59));
      });
      const segments = paths.map(points => points.slice(1).map((point, index) => [points[index], point]));
      const cross = ([a, b], [c, d]) => {
        const d1 = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        const d2 = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
        const d3 = (d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x);
        const d4 = (d.x - c.x) * (b.y - c.y) - (d.y - c.y) * (b.x - c.x);
        return d1 * d2 < -1 && d3 * d4 < -1;
      };
      let count = 0;
      for (let i = 0; i < segments.length; i += 1) for (let j = i + 1; j < segments.length; j += 1) {
        if (segments[i].some(one => segments[j].some(other => cross(one, other)))) count += 1;
      }
      return count;
    });
    expect(crossings).toBe(0);
  });
});

test.describe('round 11: the fifth play-through’s stage faults', () => {
  test('Fold is offered only where the page allows it; a box that folds away takes its keys along', async ({ page }) => {
    const studio = await openStage(page, { design: fullDesign(), pipeline: fullPipeline('heat') });
    await canvas(studio).locator('[data-diagram-select-node="instance:heatDrop"]').click();
    await expect(studio.locator('.studio-stage-action[data-stage-action="move"]')).toBeVisible();
    await expect(studio.locator('.studio-stage-action[data-stage-action="fold"]')).toBeHidden();
    await page.keyboard.press('f');
    await expect(canvas(studio).locator('[data-diagram-node="instance:heatDrop"]')).toBeVisible();
    await page.evaluate(() => window.handle.setPipeline({ foldable: true }));
    await canvas(studio).locator('[data-diagram-select-node="instance:heatDrop"]').click();
    await expect(studio.locator('.studio-stage-action[data-stage-action="fold"]')).toBeVisible();
    // The page folds the branch the chosen box is in: no key strip is left on the canvas.
    await page.evaluate(() => window.handle.fold('heat', false));
    await expect(canvas(studio).locator('[data-diagram-node="fold:heat"]')).toBeVisible();
    await expect(studio.locator('.studio-stage-actions')).toBeHidden();
  });

  for (const [size, frame] of [['1280×720', { width: 884, height: 416 }], ['1360×860', { width: 956, height: 495 }]]) {
    test(`at ${size}, a legend naming all four marks stays clear of Pause and shows whole`, async ({ page }) => {
      await openStage(page, { design: fullDesign(), pipeline: fullPipeline(null), frame });
      await page.evaluate(() => window.handle.showFlow({ marks: ['damaged', 'late', 'unpaired', 'doubled'].map(mark => ({ connection: 'laser--laserUnpack', fromMs: 0, toMs: 10000, mark })) }));
      const legend = studioFrame(page).locator('.studio-flow-legend > p:not(.studio-stage-prompt)');
      await expect(legend).toContainText('counted twice');
      const found = await frameOf(page).evaluate(() => {
        const text = document.querySelector('.studio-flow-legend > p:not(.studio-stage-prompt)');
        const pause = document.querySelector('.studio-flow-pause').getBoundingClientRect();
        const box = text.getBoundingClientRect();
        return { whole: text.scrollWidth <= text.clientWidth + 1 && text.scrollHeight <= text.clientHeight + 1,
          clash: box.right > pause.left + 0.5 && box.left < pause.right && box.bottom > pause.top && box.top < pause.bottom,
          inside: box.right <= innerWidth };
      });
      expect(found).toEqual({ whole: true, clash: false, inside: true });
    });
  }

  test('a joining pipe runs along no card’s edge and crosses no pipe, with the laser branch open after the heat', async ({ page }) => {
    const pipeline = { ...fullPipeline('laser'), notes: { matchHeat: 'waits up to 500 ms', matchLaser: 'waits up to 0 ms' } };
    await openStage(page, { design: fullDesign(), pipeline, frame: { width: 884, height: 416 } });
    const found = await frameOf(page).evaluate(() => {
      const cards = [...document.querySelectorAll('.studio-diagram-node')].map(card => ({ id: card.dataset.diagramNode, box: card.getBoundingClientRect() }));
      const problems = [];
      const routes = [...document.querySelectorAll('path.studio-diagram-route[data-notation="pipe"]')].map(path => {
        const edge = path.nextElementSibling?.dataset.diagramEdge ?? '';
        const length = path.getTotalLength();
        const matrix = path.getScreenCTM();
        return { edge, points: Array.from({ length: 80 }, (_, index) => path.getPointAtLength(length * index / 79).matrixTransform(matrix)) };
      });
      for (const { edge, points } of routes) {
        const [, from, to] = edge.match(/^connection:(.+?)--(.+?)(?:--\d+)?$/) ?? [];
        for (const point of points.slice(4, -4)) {
          for (const { id, box } of cards) {
            if (id === `instance:${from}` || id === `instance:${to}` || id.startsWith('fold:')) continue;
            const dx = Math.max(box.left - point.x, 0, point.x - box.right);
            const dy = Math.max(box.top - point.y, 0, point.y - box.bottom);
            if (Math.hypot(dx, dy) < 6) { problems.push(`${edge} along ${id}`); break; }
          }
        }
      }
      return [...new Set(problems)];
    });
    expect(found).toEqual([]);
  });

  test('with a readable size the page sets, names keep it and a wide pipeline pans instead of shrinking', async ({ page }) => {
    const studio = await openStage(page, { design: fullDesign(), pipeline: { ...fullPipeline('laser'), readable: 14 }, frame: { width: 884, height: 416 } });
    await page.waitForTimeout(500);
    const smallest = await frameOf(page).evaluate(() => Math.min(...[...document.querySelectorAll('[data-diagram-select-node]')].map(label => {
      const card = label.closest('.studio-diagram-node');
      return parseFloat(getComputedStyle(label).fontSize) * card.getBoundingClientRect().height / card.offsetHeight;
    })));
    expect(smallest).toBeGreaterThanOrEqual(14);
    await expect(studio.locator('.studio-stage-prompt')).toContainText(/(Wider|Taller) than the stage/);
  });

  test('a mark’s words in the legend can come from the page', async ({ page }) => {
    await openStage(page, { pipeline: { ...asFoundPipeline(), words: { unpaired: 'without its readings' } } });
    await page.evaluate(() => window.handle.showFlow({ marks: [{ connection: 'camera--calibrateA', fromMs: 0, toMs: 10000, mark: 'unpaired' }] }));
    await expect(studioFrame(page).locator('.studio-flow-legend')).toContainText('□ without its readings');
  });

  test('a Filters entry under the pointer is highlighted, not underlined', async ({ page }) => {
    const studio = await openStage(page);
    await studio.getByRole('button', { name: 'Filters', exact: true }).click();
    const entry = studio.locator('[data-stage-entry="Drop"]');
    const plain = await entry.evaluate(button => getComputedStyle(button).backgroundColor);
    await entry.hover();
    const hovered = await entry.evaluate(button => ({ background: getComputedStyle(button).backgroundColor,
      underline: [button, ...button.querySelectorAll('*')].some(element => getComputedStyle(element).textDecorationLine.includes('underline')) }));
    expect(hovered.underline).toBe(false);
    expect(hovered.background).not.toBe(plain);
  });
});


test.describe('a mission’s fit holds through the frame’s last resize', () => {
  // Exercise 1's board fits its stage once (mission zoom 'fit'), then the frame settles 30 ms later at its final size:
  // the zoom must be the one that fits the final size, whatever the order.
  test('fitted at one size, then resized: the zoom is the fit of the last size, as a fresh Fit gives', async ({ page }) => {
    const mission = { show: { views: ['topology'], results: [], menu: false, run: false, palette: false, properties: false, notation: false,
      guide: false, assistant: false, canvas: true, zoom: 'fit', banner: false, history: false, overlays: false, more: false, help: false, toasts: false, fill: true } };
    await embed(page, { design: asFound(), mission, frame: { width: 925, height: 300 }, dark: true });
    await connected(page);
    const scale = () => frameOf(page).evaluate(() => Number(getComputedStyle(document.querySelector('[data-studio-viewport]')).getPropertyValue('--diagram-scale')));
    await expect.poll(scale).toBeGreaterThan(0);
    await page.waitForTimeout(400);
    const first = await scale();
    await page.evaluate(() => { const frame = document.querySelector('iframe'); frame.width = '956'; frame.height = '640'; });
    await page.waitForTimeout(400);
    const held = await scale();
    await frameOf(page).evaluate(() => document.querySelector('[data-studio-diagram-fit]').click());
    await page.waitForTimeout(200);
    const fresh = await scale();
    expect(fresh).toBeGreaterThan(first);
    expect(held).toBeCloseTo(fresh, 3);
  });
});

// ---------------------------------------------------------------- Exercise 3: connectors on a stage
const { watchDesign, watchPipeline } = require('../scripts/tests/helpers/architecture-studio-keep-watching-models.js');
const WATCH_FRAMES = [['1360×860', { width: 950, height: 370 }], ['1280×720', { width: 870, height: 270 }]];

/** A connector stage: the design in columns, still (the page runs it), nothing to edit. */
async function openWatch(page, { variant = 'bus', design = watchDesign(variant), frame = WATCH_FRAMES[0][1], pipeline = {}, show = {}, dark = true } = {}) {
  return openStill(page, { design, pipeline: watchPipeline(pipeline), frame, dark,
    show: { layout: 'columns', flow: 'page', ...show } });
}

/** What the stage draws: trays (cells, line), buses, calls, and every crossing or line along a card. */
const watchDrawing = page => frameOf(page).evaluate(() => {
  const scale = card => card.getBoundingClientRect().height / card.offsetHeight;
  const trays = [...document.querySelectorAll('.studio-stage-tray')].map(tray => ({
    id: tray.dataset.diagramNode, connector: tray.dataset.connector, receiver: tray.dataset.receiver ?? null,
    cells: tray.querySelectorAll('.studio-stage-cell').length,
    rows: new Set([...tray.querySelectorAll('.studio-stage-cell')].map(cell => Math.round(cell.getBoundingClientRect().top))).size,
    cellPx: tray.querySelector('.studio-stage-cell')?.getBoundingClientRect().width ?? 0,
    name: tray.querySelector('[data-diagram-select-node]')?.getAttribute('aria-label') ?? '',
  }));
  const buses = [...document.querySelectorAll('.studio-stage-bus')].map(bus => {
    const box = bus.getBoundingClientRect();
    return { id: bus.dataset.diagramNode, upright: box.height > box.width * 2, top: box.top, bottom: box.bottom };
  });
  const calls = document.querySelectorAll('.studio-stage-call').length;
  const names = [...document.querySelectorAll('.studio-diagram-node[data-diagram-node^="instance:"] [data-diagram-select-node]')]
    .map(label => parseFloat(getComputedStyle(label).fontSize) * scale(label.closest('.studio-diagram-node')));
  const portsOnConnectors = [...document.querySelectorAll(':is(.studio-stage-tray, .studio-stage-bus) .studio-uml-pin')]
    .filter(pin => pin.checkVisibility({ visibilityProperty: true })).length;
  const cards = [...document.querySelectorAll('.studio-diagram-node')].map(card => ({ id: card.dataset.diagramNode, box: card.getBoundingClientRect() }));
  const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
  const routes = [...document.querySelectorAll('path.studio-diagram-route')].map(path => {
    const edge = path.nextElementSibling?.dataset.diagramEdge ?? '';
    const length = path.getTotalLength();
    const matrix = path.getScreenCTM();
    return { edge, points: Array.from({ length: 60 }, (_, index) => path.getPointAtLength(length * index / 59).matrixTransform(matrix)) };
  });
  const along = [];
  for (const { edge, points } of routes) for (const point of points.slice(6, -6)) for (const { id, box } of cards) {
    if (point.x > box.left + 1 && point.x < box.right - 1 && point.y > box.top + 1 && point.y < box.bottom - 1) along.push(`${edge} behind ${id}`);
  }
  const cross = ([a, b], [c, d]) => {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return side(a, b, c) * side(a, b, d) < -1 && side(c, d, a) * side(c, d, b) < -1;
  };
  let crossings = 0;
  for (let i = 0; i < routes.length; i += 1) for (let j = i + 1; j < routes.length; j += 1) {
    const one = routes[i].points.slice(1).map((point, index) => [routes[i].points[index], point]);
    const two = routes[j].points.slice(1).map((point, index) => [routes[j].points[index], point]);
    if (one.some(a => two.some(b => cross(a, b)))) crossings += 1;
  }
  const inside = cards.every(({ box }) => box.left >= viewport.left - 0.5 && box.right <= viewport.right + 0.5 && box.top >= viewport.top - 0.5 && box.bottom <= viewport.bottom + 0.5);
  // A line that turns back on itself (a small loop beside a port): along x it only goes right, along y only one way.
  const backtracks = routes.filter(({ points }) => {
    let xBack = false;
    const ySigns = new Set();
    for (let index = 1; index < points.length; index += 1) {
      const dx = points[index].x - points[index - 1].x;
      const dy = points[index].y - points[index - 1].y;
      if (dx < -0.5) xBack = true;
      if (Math.abs(dy) > 0.5) ySigns.add(Math.sign(dy));
    }
    return xBack || ySigns.size > 1;
  }).map(({ edge }) => edge);
  // A port on a card's rounded corner instead of the straight part of its edge.
  const onCorners = [...document.querySelectorAll('.studio-diagram-node[data-diagram-node^="instance:"]')].flatMap(card => {
    const box = card.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) * scale(card);
    return [...card.querySelectorAll('.studio-uml-pin')].filter(pin => pin.checkVisibility({ visibilityProperty: true })).filter(pin => {
      const { top, bottom } = pin.getBoundingClientRect();
      const middle = (top + bottom) / 2;
      return middle < box.top + radius || middle > box.bottom - radius;
    }).map(pin => `${card.dataset.diagramNode} ${pin.closest('[data-diagram-port]')?.dataset.diagramPort ?? ''}`);
  });
  const portNames = Object.fromEntries([...document.querySelectorAll('.studio-diagram-node[data-diagram-node^="instance:"]')].map(card =>
    [card.dataset.diagramNode, [...card.querySelectorAll('.studio-diagram-port-name')].filter(name => name.checkVisibility({ visibilityProperty: true })).map(name => name.textContent.trim())]));
  const columnOf = id => { const box = cards.find(card => card.id === id)?.box; return box ? (box.left + box.right) / 2 : null; };
  const errors = [...document.querySelectorAll('.studio-diagram-node.has-model-error')].map(card => card.dataset.diagramNode);
  return { trays, buses, calls, smallestName: Math.min(...names), portsOnConnectors, behind: [...new Set(along)], crossings, inside, backtracks, onCorners,
    portNames, errors, centres: Object.fromEntries(cards.map(({ id, box }) => [id, { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }])) };
});

test.describe('exercise 3: connectors drawn as what they promise', () => {
  for (const [size, frame] of WATCH_FRAMES) {
    test(`at ${size}: message queues as trays, the event bus with a queue per subscriber, cells per place, readable, no crossing`, async ({ page }) => {
      await openWatch(page, { variant: 'bus', frame });
      await page.waitForTimeout(400);
      if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/ex3-bus-${frame.width}x${frame.height}.png` });
      const drawn = await watchDrawing(page);
      const tray = id => drawn.trays.find(item => item.id === id);
      expect(tray('connector-tray:bus:archive')).toMatchObject({ connector: 'bus', receiver: 'archive', cells: 27, rows: 2 });
      expect(tray('connector-tray:bus:wayOut')).toMatchObject({ connector: 'bus', receiver: 'wayOut', cells: 6, rows: 1 });
      expect(tray('connector-instance:toView')).toMatchObject({ connector: 'toView', cells: 1 });
      expect(tray('connector-instance:toView').name).toBe('Message queue to Malik’s view');
      expect(drawn.buses).toHaveLength(1);
      expect(drawn.buses[0].upright).toBe(true);
      for (const item of drawn.trays) expect(item.cellPx, item.id).toBeGreaterThanOrEqual(9);
      expect(drawn.smallestName).toBeGreaterThanOrEqual(13);
      expect(drawn.portsOnConnectors).toBe(0);
      expect(drawn.behind).toEqual([]);
      expect(drawn.crossings).toBe(0);
      expect(drawn.inside).toBe(true);
    });
  }

  test('a blocking call is a line that says "call"; one queue for two readers; a queue with no reader and a bus with no subscriber yet', async ({ page }) => {
    await openWatch(page, { variant: 'call' });
    await page.waitForTimeout(300);
    if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/ex3-call.png` });
    let drawn = await watchDrawing(page);
    expect(drawn.calls).toBe(2);
    expect(drawn.trays).toEqual([]);
    expect(drawn.crossings).toBe(0);
    await page.evaluate(design => window.handle.replaceDesign(design), watchDesign('shared'));
    await expect.poll(() => watchDrawing(page).then(found => found.trays.map(item => [item.id, item.cells, item.rows]))).toEqual([['connector-instance:shared', 40, 2]]);
    drawn = await watchDrawing(page);
    expect(drawn.trays[0].name).toBe('Message queue to Sophia’s archive and Malik’s view');
    expect(drawn.crossings).toBe(0);
    await page.evaluate(design => window.handle.replaceDesign(design), watchDesign('open'));
    await expect.poll(() => watchDrawing(page).then(found => found.trays.map(item => item.name))).toContain('Message queue with no reader yet');
    await expect(studioFrame(page).getByRole('button', { name: 'Event bus, no subscriber yet', exact: true })).toBeVisible();
    if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/ex3-open.png` });
  });
});

test.describe('exercise 3: tried on the real stage, second time', () => {
  for (const variant of ['call', 'call-replied']) for (const [size, frame] of WATCH_FRAMES) {
    test(`at ${size}, ${variant === 'call' ? 'with the reply left out' : 'with the reply stated'}: the caller on the left, the callees with the receivers, no error sign, no port name`, async ({ page }) => {
      await openWatch(page, { variant, frame });
      const drawn = await watchDrawing(page);
      expect(drawn.calls).toBe(2);
      expect(drawn.errors).toEqual([]);
      const { centres } = drawn;
      for (const callee of ['instance:archive', 'instance:view']) {
        expect(centres[callee].x, `${callee} stands right of the calls`).toBeGreaterThan(centres['connector-instance:callArchive'].x);
      }
      expect(centres['instance:feed'].x).toBeLessThan(centres['connector-instance:callArchive'].x);
      expect(Math.abs(centres['instance:archive'].y - centres['instance:view'].y), 'one callee a row').toBeGreaterThan(20);
      expect(drawn.portNames['instance:feed']).toEqual([]);
      expect(drawn.behind).toEqual([]);
      expect(drawn.crossings).toBe(0);
      expect(drawn.inside).toBe(true);
    });
  }

  for (const [size, frame] of WATCH_FRAMES) {
    test(`at ${size}: no line loops beside a port, and no port stands on a card's rounded corner`, async ({ page }) => {
      for (const variant of ['bus', 'queues', 'call', 'newcomer']) {
        await openWatch(page, { variant, frame, pipeline: variant === 'newcomer' ? { later: [{ instance: 'archive', from: 'feed' }] } : {} });
        const drawn = await watchDrawing(page);
        expect(drawn.backtracks, variant).toEqual([]);
        expect(drawn.onCorners, variant).toEqual([]);
      }
    });
  }

  test('at 870×270, a chosen queue’s keys run like its cells, the front at the receiver, and cover no card and no line', async ({ page }) => {
    await openWatch(page, { variant: 'bus', frame: WATCH_FRAMES[1][1], pipeline: { pressItems: true } });
    const held = Array.from({ length: 16 }, (_, index) => 40 + index);
    await page.evaluate(list => window.handle.showFlow({ durationMs: 60000, queues: [{ connector: 'bus', receiver: 'archive', atMs: 1000, held: list }] }), held);
    await page.evaluate(() => window.handle.showFlowAt(2000));
    const studio = studioFrame(page);
    await studio.getByRole('button', { name: /^Event bus: the queue for Sophia’s archive/ }).click();
    await expect(studio.locator('.studio-stage-item-key')).toHaveCount(16);
    const found = await frameOf(page).evaluate(() => {
      const box = element => element.getBoundingClientRect();
      const keys = [...document.querySelectorAll('.studio-stage-item-key')].map(key => ({ item: Number(key.dataset.stageKeyItem), box: box(key) }));
      const cells = [...document.querySelector('[data-diagram-node="connector-tray:bus:archive"]').querySelectorAll('[data-stage-item]')]
        .map(cell => ({ item: Number(cell.dataset.stageItem), box: box(cell) }));
      const strip = box(document.querySelector('.studio-stage-actions'));
      const over = [...document.querySelectorAll('.studio-diagram-node')].filter(card => {
        const one = box(card);
        return one.left < strip.right - 0.5 && one.right > strip.left + 0.5 && one.top < strip.bottom - 0.5 && one.bottom > strip.top + 0.5;
      }).map(card => card.dataset.diagramNode).concat([...document.querySelectorAll('path.studio-diagram-route')].filter(path => {
        const length = path.getTotalLength();
        const matrix = path.getScreenCTM();
        return Array.from({ length: 40 }, (_, index) => path.getPointAtLength(length * index / 39).matrixTransform(matrix))
          .some(point => point.x > strip.left + 0.5 && point.x < strip.right - 0.5 && point.y > strip.top + 0.5 && point.y < strip.bottom - 0.5);
      }).map(path => path.nextElementSibling?.dataset.diagramEdge ?? 'a line'));
      const viewport = box(document.querySelector('[data-studio-viewport]'));
      // Line by line, top to bottom, each left to right.
      const leftToRight = list => {
        const lines = [];
        for (const entry of [...list].sort((one, two) => one.box.top - two.box.top)) {
          const line = lines.find(found => Math.abs(found.top - entry.box.top) < 4);
          if (line) line.items.push(entry); else lines.push({ top: entry.box.top, items: [entry] });
        }
        return lines.map(line => line.items.sort((one, two) => one.box.left - two.box.left).map(entry => entry.item));
      };
      return { keys: leftToRight(keys), cells: leftToRight(cells), over,
        inside: strip.left >= viewport.left - 0.5 && strip.right <= viewport.right + 0.5 && strip.top >= viewport.top - 0.5 && strip.bottom <= viewport.bottom + 0.5 };
    });
    // As on the tray: the front (the oldest, 40) at the right end of the first line, each line running right to left.
    for (const lines of [found.keys, found.cells]) {
      expect(lines[0].at(-1)).toBe(40);
      for (const line of lines) expect(line).toEqual([...line].sort((one, two) => two - one));
    }
    expect(found.keys.flat().sort()).toEqual(held.map(String).sort().map(Number));
    expect(found.over).toEqual([]);
    expect(found.inside).toBe(true);
  });
});

test.describe('exercise 3: tried on the real stage, third time', () => {
  const rowOrder = page => frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-diagram-node[data-diagram-node^="instance:"]')]
    .map(card => ({ id: card.dataset.diagramNode.slice('instance:'.length), box: card.getBoundingClientRect() }))
    .filter(({ id }) => ['archive', 'view', 'wayOut'].includes(id)).sort((one, two) => one.box.top - two.box.top).map(({ id }) => id));
  const listed = (design, order) => ({ ...design, instances: [...design.instances].sort((one, two) => order.indexOf(one.id) - order.indexOf(two.id)) });

  for (const [size, frame] of WATCH_FRAMES) {
    test(`at ${size}: the receivers stand in the order of the design's instances, and a connector changed moves no row`, async ({ page }) => {
      const later = [{ instance: 'wayOut', from: 'feed' }];
      await openWatch(page, { variant: 'newcomer', frame, pipeline: { later } });
      await expect.poll(() => rowOrder(page)).toEqual(['archive', 'view', 'wayOut']);
      // Sophia's archive moves to the bus, listed after Malik's queue: nobody changes rows.
      await page.evaluate(design => window.handle.replaceDesign(design), watchDesign('mixed'));
      await expect.poll(() => rowOrder(page)).toEqual(['archive', 'view', 'wayOut']);
      const drawn = await watchDrawing(page);
      expect(drawn.crossings).toBe(0);
      expect(drawn.behind).toEqual([]);
    });

    test(`at ${size}: a program that joins later from the bus beside the archive crosses no line, whatever the instances' order`, async ({ page }) => {
      const later = [{ instance: 'wayOut', from: 'bus' }];
      for (const order of [['archive', 'wayOut', 'view'], ['archive', 'view', 'wayOut']]) {
        await openWatch(page, { design: listed(watchDesign('mixed'), ['camera', 'feed', ...order]), frame, pipeline: { later } });
        const drawn = await watchDrawing(page);
        expect(drawn.crossings, order.join(' ')).toBe(0);
        expect(drawn.behind, order.join(' ')).toEqual([]);
        expect(drawn.inside, order.join(' ')).toBe(true);
        // The bus's programs stand together, in the instances' order; the others keep theirs.
        expect(await rowOrder(page), order.join(' ')).toEqual(['archive', 'wayOut', 'view']);
      }
    });
  }
});

test('at 950×370, a chosen queue’s keys stand right by it where there is room', async ({ page }) => {
  // Malik's queue as long as the archive's, in the bottom row: the room under it is free at this size.
  const longView = () => {
    const design = watchDesign('queues');
    design.connectorInstances.find(item => item.id === 'toView').type = 'Queue25';
    return design;
  };
  for (const [connector, design, held] of [['toArchive', watchDesign('queues'), 10], ['toArchive', watchDesign('queues'), 16], ['toView', longView(), 10], ['toView', longView(), 16]]) {
    await openWatch(page, { design, frame: WATCH_FRAMES[0][1], pipeline: { pressItems: true } });
    const list = Array.from({ length: held }, (_, index) => 100 + index);
    await page.evaluate(([id, items]) => window.handle.showFlow({ durationMs: 60000, queues: [{ connector: id, atMs: 1000, held: items }] }), [connector, list]);
    await page.evaluate(() => window.handle.showFlowAt(2000));
    await studioFrame(page).locator(`[data-diagram-node="connector-instance:${connector}"] [data-diagram-select-node]`).click();
    await expect(studioFrame(page).locator('.studio-stage-item-key')).toHaveCount(held);
    const gap = await frameOf(page).evaluate(id => {
      const strip = document.querySelector('.studio-stage-actions').getBoundingClientRect();
      const tray = document.querySelector(`[data-diagram-node="connector-instance:${id}"]`).getBoundingClientRect();
      const dx = Math.max(0, tray.left - strip.right, strip.left - tray.right);
      const dy = Math.max(0, tray.top - strip.bottom, strip.top - tray.bottom);
      return Math.hypot(dx, dy);
    }, connector);
    expect(gap, `${connector}, ${held} waiting`).toBeLessThanOrEqual(12);
  }
});

test.describe('exercise 3: the run’s state, and a clock that stops', () => {
  const RUN = {
    durationMs: 60000,
    queues: [{ connector: 'toArchive', atMs: 30000, held: [30, 31] }, { connector: 'toArchive', atMs: 32900, held: [38, 39, 40] },
      { connector: 'toView', atMs: 32000, held: [37] }],
    states: [{ instance: 'feed', atMs: 32100, tone: 'waiting', words: 'waits for an answer', waitsFor: 'toArchive' },
      { instance: 'archive', atMs: 32000, tone: 'paused', words: 'drive pauses' }, { instance: 'view', atMs: 32000, tone: 'idle' },
      { instance: 'feed', atMs: 40000, tone: 'works' }],
    lost: [{ connector: 'toArchive', atMs: 52900, item: 63 }, { connector: 'toArchive', atMs: 53700, item: 64 }],
  };
  const look = page => frameOf(page).evaluate(() => {
    const card = id => document.querySelector(`[data-diagram-node="${id}"]`);
    const tray = card('connector-instance:toArchive');
    return {
      held: tray.querySelectorAll('.studio-stage-cell.is-held').length,
      trayName: tray.querySelector('[data-diagram-select-node]').getAttribute('aria-label'),
      lost: tray.querySelector('.studio-stage-tray-status').textContent,
      feed: { tone: [...card('instance:feed').classList].find(name => name.startsWith('is-tone-')) ?? '', words: card('instance:feed').querySelector('.studio-stage-state').textContent },
      archive: card('instance:archive').querySelector('.studio-stage-state').textContent,
      view: card('instance:view').querySelector('.studio-stage-state').textContent,
      waitedFor: [...document.querySelectorAll('.is-waited-for')].map(item => item.dataset.diagramNode),
      boxes: [...document.querySelectorAll('.studio-diagram-node')].map(item => { const box = item.getBoundingClientRect(); return `${box.left.toFixed(1)},${box.top.toFixed(1)},${box.width.toFixed(1)},${box.height.toFixed(1)}`; }).join('|'),
      legend: document.querySelector('.studio-flow-legend')?.textContent ?? '',
    };
  });

  test('at a held moment: the queue fills its cells, each part says what it does with its own sign, losses counted, and nothing moves', async ({ page }) => {
    await openWatch(page, { variant: 'queues' });
    const before = (await look(page)).boxes;
    await page.evaluate(run => window.handle.showFlow(run), RUN);
    await page.evaluate(() => window.handle.showFlowAt(33000));
    await expect.poll(() => look(page).then(found => found.held)).toBe(3);
    let found = await look(page);
    expect(found.feed).toEqual({ tone: 'is-tone-waiting', words: '⌛ waits for an answer' });
    expect(found.archive).toBe('‖ drive pauses');
    expect(found.view).toBe('○ idle');
    expect(found.waitedFor).toEqual(['connector-instance:toArchive']);
    expect(found.trayName).toBe('Message queue to Sophia’s archive, 3 of 25 waiting, the oldest next to Sophia’s archive');
    expect(found.legend).toContain('⌛ waits');
    expect(found.legend).toContain('‖ paused');
    if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/ex3-state.png` });
    expect(found.boxes).toBe(before);
    await page.evaluate(() => window.handle.showFlowAt(54000));
    await expect.poll(() => look(page).then(item => item.lost)).toBe('× 2 lost');
    found = await look(page);
    expect(found.trayName).toBe('Message queue to Sophia’s archive, 3 of 25 waiting, the oldest next to Sophia’s archive, 2 lost');
    expect(found.feed.words).toBe('▶ works');
    expect(found.legend).toContain('× lost');
    expect(found.boxes).toBe(before);
  });

  test('the bus says which picture it carries; the held moment stays through a new design; playing, the page hears the clock', async ({ page }) => {
    await openWatch(page, { variant: 'bus' });
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, onBus: [{ connector: 'bus', fromMs: 32100, toMs: 32700, item: 37 }],
      queues: [{ connector: 'bus', receiver: 'archive', atMs: 32000, held: [35, 36] }] }));
    await page.evaluate(() => window.handle.showFlowAt(32500));
    const bus = () => frameOf(page).evaluate(() => document.querySelector('.studio-stage-bus .studio-stage-carrying').textContent);
    await expect.poll(bus).toBe('carries 37');
    await expect.poll(() => frameOf(page).evaluate(() => document.querySelectorAll('[data-diagram-node="connector-tray:bus:archive"] .studio-stage-cell.is-held').length)).toBe(2);
    expect((await events(page, 'clock')).at(-1)).toEqual({ kind: 'clock', ms: 32500 });
    await page.evaluate(design => window.handle.replaceDesign(design), watchDesign('bus'));
    await page.waitForTimeout(300);
    expect((await flowState(page)).clockMs).toBe(32500);
    // A design nobody has run yet shows no run: the bus carries nothing until the page sends this design's run.
    expect(await bus()).toBe('');
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, onBus: [{ connector: 'bus', fromMs: 32100, toMs: 32700, item: 37 }] }));
    await expect.poll(bus).toBe('carries 37');
    const heard = (await events(page, 'clock')).length;
    await page.evaluate(() => window.handle.playFlow({ from: 0, speed: 1 }));
    await page.waitForTimeout(1000);
    const clocks = (await events(page, 'clock')).slice(heard);
    expect(clocks.length).toBeGreaterThanOrEqual(6);
    expect(clocks.length).toBeLessThanOrEqual(14);
    expect(clocks.at(-1).ms).toBeGreaterThan(clocks[0].ms);
  });
});

test.describe('exercise 3: choosing a connector by a press', () => {
  const lastSelect = page => events(page, 'select').then(list => list.at(-1)?.target);
  const pressBody = async (page, id) => {
    const box = await studioFrame(page).locator(`[data-diagram-node="${id}"]`).boundingBox();
    await page.mouse.click(box.x + box.width - 8, box.y + box.height - 6);
  };

  test('a press anywhere on a queue, the bus or a subscriber’s queue chooses that connector; by keyboard too', async ({ page }) => {
    await openWatch(page, { variant: 'bus' });
    await pressBody(page, 'connector-tray:bus:archive');
    await expect.poll(() => lastSelect(page)).toEqual({ kind: 'connector', id: 'bus', receiver: 'archive' });
    await pressBody(page, 'connector-instance:toView');
    await expect.poll(() => lastSelect(page)).toEqual({ kind: 'connector', id: 'toView' });
    await pressBody(page, 'connector-instance:bus');
    await expect.poll(() => lastSelect(page)).toEqual({ kind: 'connector', id: 'bus' });
    await pressBody(page, 'instance:feed');
    await expect.poll(() => lastSelect(page)).toEqual({ kind: 'instance', id: 'feed' });
    await studioFrame(page).getByRole('button', { name: 'Event bus: the queue for Way out', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => lastSelect(page)).toEqual({ kind: 'connector', id: 'bus', receiver: 'wayOut' });
    // Nothing can be edited here: no keys stand beside the chosen part, so none covers a tray.
    await expect(studioFrame(page).locator('.studio-stage-actions')).toBeHidden();
  });

  test('a press on a call’s line chooses the call', async ({ page }) => {
    await openWatch(page, { variant: 'call' });
    await studioFrame(page).locator('path.studio-diagram-route-hit[data-diagram-edge="connector:callArchive:to"]').dispatchEvent('click');
    await expect.poll(() => lastSelect(page)).toEqual({ kind: 'connector', id: 'callArchive' });
  });
});


test.describe('exercise 3: the front of a queue, a program that joins later, a design not yet run', () => {
  test('the oldest item stands at the end next to its receiver, new ones join at the other end, and the name says which end is the front', async ({ page }) => {
    await openWatch(page, { variant: 'queues' });
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, queues: [{ connector: 'toArchive', atMs: 1000, held: [38, 39, 40] }] }));
    await page.evaluate(() => window.handle.showFlowAt(2000));
    const found = await frameOf(page).evaluate(() => {
      const tray = document.querySelector('[data-diagram-node="connector-instance:toArchive"]');
      const cells = [...tray.querySelectorAll('.studio-stage-cell')].map(cell => ({ held: cell.classList.contains('is-held'), box: cell.getBoundingClientRect() }));
      const receiver = document.querySelector('[data-diagram-node="instance:archive"]').getBoundingClientRect();
      const held = cells.filter(cell => cell.held);
      const empty = cells.filter(cell => !cell.held);
      const rows = [...new Set(cells.map(cell => Math.round(cell.box.top)))];
      const rowRight = top => Math.max(...cells.filter(cell => Math.round(cell.box.top) === top).map(cell => cell.box.right));
      return {
        // The held cells are the first row's right end (next to the receiver), the empty ones to their left.
        heldNearReceiver: Math.abs(Math.max(...held.map(cell => cell.box.right)) - Math.max(...cells.map(cell => cell.box.right))) < 1
          && Math.min(...held.map(cell => cell.box.left)) > Math.min(...empty.filter(cell => Math.round(cell.box.top) === Math.round(held[0].box.top)).map(cell => cell.box.left))
          && receiver.left > Math.max(...held.map(cell => cell.box.right)),
        rightAligned: rows.length < 2 || Math.abs(rowRight(rows[0]) - rowRight(rows[1])) < 1,
        name: tray.querySelector('[data-diagram-select-node]').getAttribute('aria-label'),
      };
    });
    expect(found.heldNearReceiver).toBe(true);
    expect(found.rightAligned).toBe(true);
    expect(found.name).toBe('Message queue to Sophia’s archive, 3 of 25 waiting, the oldest next to Sophia’s archive');
  });

  test('a program that joins later has its card from the start, with a dashed line from the bus or from the feed', async ({ page }) => {
    const design = watchDesign('open');
    await openWatch(page, { variant: 'open', pipeline: { later: [{ instance: 'wayOut', from: 'bus' }] } });
    const line = () => frameOf(page).evaluate(() => {
      const path = document.querySelector('path.studio-diagram-route[data-line-role="later"]');
      if (!path) return null;
      return { dashed: getComputedStyle(path).strokeDasharray !== 'none', name: path.nextElementSibling?.getAttribute('aria-label') ?? '' };
    });
    await expect(studioFrame(page).getByRole('button', { name: 'Way out', exact: true })).toBeVisible();
    await expect.poll(line).toMatchObject({ dashed: true });
    await expect(studioFrame(page).getByRole('button', { name: 'Way out joins later, from the event bus', exact: true })).toHaveCount(1);
    await page.evaluate(() => window.handle.setPipeline({ later: [{ instance: 'wayOut', from: 'feed' }] }));
    await expect(studioFrame(page).getByRole('button', { name: 'Way out joins later, from the Picture feed', exact: true })).toHaveCount(1);
    expect(design.instances.some(item => item.id === 'wayOut')).toBe(true);
  });

  test('a design change with no run shows empty queues and no tones', async ({ page }) => {
    await openWatch(page, { variant: 'queues' });
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, queues: [{ connector: 'toArchive', atMs: 1000, held: [1, 2, 3, 4] }],
      states: [{ instance: 'feed', atMs: 1000, tone: 'waiting', waitsFor: 'toArchive' }] }));
    await page.evaluate(() => window.handle.showFlowAt(2000));
    const shown = () => frameOf(page).evaluate(() => ({
      held: document.querySelectorAll('.studio-stage-cell.is-held').length,
      tones: document.querySelectorAll('[class*="is-tone-"]').length,
      words: [...document.querySelectorAll('.studio-stage-state')].map(line => line.textContent).join(''),
      rings: document.querySelectorAll('.is-waited-for').length,
    }));
    await expect.poll(() => shown().then(item => item.held)).toBe(4);
    const changed = watchDesign('queues');
    changed.connectorTypes.find(type => type.id === 'Queue25').settings.capacity = 30;
    await page.evaluate(design => window.handle.replaceDesign(design), changed);
    await page.waitForTimeout(400);
    expect(await shown()).toEqual({ held: 0, tones: 0, words: '', rings: 0 });
  });
});

test.describe('exercise 3: tried on the real stage', () => {
  const NAME_FLOOR = 13 * 0.95;
  const cutOff = page => frameOf(page).evaluate(() => {
    const viewport = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
    return [...document.querySelectorAll('.studio-diagram-node')].filter(card => {
      const box = card.getBoundingClientRect();
      return box.top < viewport.top - 0.5 || box.bottom > viewport.bottom + 0.5 || box.left < viewport.left - 0.5 || box.right > viewport.right + 0.5;
    }).map(card => card.dataset.diagramNode);
  });

  test('a call is as wide as a queue, with its word on its line, and is chosen by a press', async ({ page }) => {
    await openWatch(page, { variant: 'call', pipeline: { names: { ...watchPipeline().names, callArchive: 'blocking call' } } });
    await page.waitForTimeout(300);
    const calls = await frameOf(page).evaluate(() => [...document.querySelectorAll('.studio-stage-call')].map(card => {
      const box = card.getBoundingClientRect();
      const label = card.querySelector('[data-diagram-select-node]');
      const routes = [...document.querySelectorAll('path.studio-diagram-route')].map(path => path.getBoundingClientRect());
      const onLine = routes.some(route => Math.abs((route.top + route.bottom) / 2 - (box.top + box.bottom) / 2) < box.height / 2 && route.right >= box.left - 2 && route.left <= box.right + 2);
      return { width: box.width, text: label.textContent.trim(), name: label.getAttribute('aria-label'), onLine };
    }));
    expect(calls).toHaveLength(2);
    for (const call of calls) expect(call.width).toBeGreaterThan(120);
    expect(calls.map(call => call.text).sort()).toEqual(['blocking call', 'call']);
    expect(calls.map(call => call.name).sort()).toEqual(['Blocking call from Picture feed to Sophia’s archive', 'Call from Picture feed to Malik’s view']);
    for (const call of calls) expect(call.onLine).toBe(true);
    await studioFrame(page).locator('[data-diagram-node="connector-instance:callView"] [data-diagram-select-node]').click();
    await expect.poll(() => events(page, 'select').then(list => list.at(-1)?.target)).toEqual({ kind: 'connector', id: 'callView' });
  });

  for (const [size, frame] of WATCH_FRAMES) {
    test(`at ${size}, a bus nobody is on yet shows no error, stands in the free row, and nothing is cut off; nor with only the newcomer on it`, async ({ page }) => {
      await openWatch(page, { variant: 'empty-bus', frame, pipeline: { later: [{ instance: 'wayOut', from: 'bus' }] } });
      await page.waitForTimeout(400);
      if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/ex3-empty-bus-${frame.width}x${frame.height}.png` });
      const bus = studioFrame(page).locator('[data-diagram-node="connector-instance:bus"]');
      await expect(bus).not.toHaveClass(/has-model-error/);
      expect(await bus.locator('[data-diagram-select-node]').getAttribute('aria-describedby')).toBeNull();
      const rows = await frameOf(page).evaluate(() => {
        const middle = id => { const box = document.querySelector(`[data-diagram-node="${id}"]`).getBoundingClientRect(); return (box.top + box.bottom) / 2; };
        return { bus: middle('connector-instance:bus'), wayOut: middle('instance:wayOut') };
      });
      expect(Math.abs(rows.bus - rows.wayOut)).toBeLessThan(4);
      expect(await cutOff(page)).toEqual([]);
      expect((await watchDrawing(page)).smallestName).toBeGreaterThanOrEqual(NAME_FLOOR);
      await page.evaluate(design => window.handle.replaceDesign(design), watchDesign('newcomer'));
      await page.waitForTimeout(500);
      if (process.env.STUDIO_PICTURES) await page.locator('iframe').screenshot({ path: `${process.env.STUDIO_PICTURES}/ex3-newcomer-${frame.width}x${frame.height}.png` });
      expect(await cutOff(page)).toEqual([]);
      expect((await watchDrawing(page)).smallestName).toBeGreaterThanOrEqual(NAME_FLOOR);
    });
  }

  test('while the page asks which picture comes next, a chosen queue offers each waiting picture as a key named by its number, and a press says which', async ({ page }) => {
    await openWatch(page, { variant: 'queues', pipeline: { pressItems: true } });
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, queues: [{ connector: 'toArchive', atMs: 1000, held: [95, 96, 97] }] }));
    await page.evaluate(() => window.handle.showFlowAt(2000));
    const studio = studioFrame(page);
    expect(await studio.locator('[data-diagram-node="connector-instance:toArchive"] [data-diagram-select-node]').getAttribute('aria-label'))
      .toBe('Message queue to Sophia’s archive, 3 of 25 waiting');
    // A press on a cell is the pointer's shortcut; the cells themselves are no tab stops (each is under 24 px).
    await studio.locator('[data-diagram-node="connector-instance:toArchive"] [data-stage-item="96"]').click();
    await expect.poll(() => events(page, 'select').then(list => list.at(-1)?.target)).toEqual({ kind: 'item', connector: 'toArchive', item: 96 });
    expect(await studio.locator('.studio-stage-cell[tabindex], .studio-stage-cell[role]').count()).toBe(0);
    // Choosing the queue offers its pictures as full-size keys, front first.
    await studio.locator('[data-diagram-node="connector-instance:toArchive"] [data-diagram-select-node]').focus();
    await page.keyboard.press('Enter');
    const keys = studio.locator('.studio-stage-actions').getByRole('button', { name: /^picture / });
    await expect(keys).toHaveCount(3);
    for (const box of await keys.evaluateAll(list => list.map(key => key.getBoundingClientRect()))) {
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    await studio.getByRole('button', { name: 'picture 95', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'select').then(list => list.at(-1)?.target)).toEqual({ kind: 'item', connector: 'toArchive', item: 95 });
    // The keys follow the queue as the run moves on.
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, queues: [{ connector: 'toArchive', atMs: 1000, held: [96, 97] }] }));
    await page.evaluate(() => window.handle.showFlowAt(2000));
    await expect(keys).toHaveCount(2);
  });

  test('with the page keeping the clock, the bar shows the legend alone; a named connector keeps its programs’ names as written', async ({ page }) => {
    await openWatch(page, { variant: 'shared', pipeline: { clock: 'page', names: { ...watchPipeline().names, shared: 'one queue for both' } } });
    await page.evaluate(() => window.handle.showFlow({ durationMs: 60000, states: [{ instance: 'feed', atMs: 0, tone: 'works' }] }));
    await page.evaluate(() => window.handle.showFlowAt(1000));
    const legend = studioFrame(page).locator('.studio-flow-legend');
    await expect(legend).toContainText('▶ works');
    await expect(legend).not.toContainText('slower than real time');
    await expect(studioFrame(page).locator('.studio-flow-pause')).toBeHidden();
    expect(await studioFrame(page).locator('[data-diagram-node="connector-instance:shared"] [data-diagram-select-node]').getAttribute('aria-label'))
      .toMatch(/^One queue for both, message queue to Sophia’s archive and Malik’s view/);
  });
});


test.describe('exercise 3: the connector stage for everyone', () => {
  /** Queues, a bus with subscriber queues, a program that joins later from the bus, tones, losses, items pressable. */
  function everything() {
    const design = watchDesign('bus');
    const bus = design.connectorInstances.find(item => item.id === 'bus');
    bus.attachments = bus.attachments.filter(item => item.endpoint !== 'wayOut.in');
    return design;
  }
  const RUN = {
    durationMs: 60000,
    queues: [{ connector: 'toView', atMs: 1000, held: [12] }, { connector: 'bus', receiver: 'archive', atMs: 1000, held: [5, 6, 7, 8] }],
    states: [{ instance: 'feed', atMs: 1000, tone: 'waiting', words: 'waits for the bus', waitsFor: 'bus' },
      { instance: 'archive', atMs: 1000, tone: 'paused', words: 'drive pauses' }, { instance: 'view', atMs: 1000, tone: 'works', words: 'works on 12' },
      { instance: 'wayOut', atMs: 1000, tone: 'idle' }, { instance: 'camera', atMs: 1000, tone: 'works' }],
    lost: [{ connector: 'bus', receiver: 'archive', atMs: 1500, item: 9 }],
  };
  const contrast = page => frameOf(page).evaluate(() => {
    const parse = color => (color.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = color => {
      const [r, g, b] = parse(color).slice(0, 3).map(value => value / 255).map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (one, two) => { const [a, b] = [luminance(one), luminance(two)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };
    const opaque = element => {
      for (let node = element; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor;
        if (parse(color)[3] !== 0 && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)') return color;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const tray = document.querySelector('[data-diagram-node="connector-tray:bus:archive"]');
    const cell = tray.querySelector('.studio-stage-cell:not(.is-held)');
    const held = tray.querySelector('.studio-stage-cell.is-held');
    const lost = tray.querySelector('.studio-stage-tray-status');
    const canvas = opaque(document.querySelector('[data-studio-viewport]'));
    const waiting = document.querySelector('.is-tone-waiting');
    const paused = document.querySelector('.is-tone-paused');
    const later = document.querySelector('path.studio-diagram-route[data-line-role="later"]');
    return {
      cellEdge: ratio(getComputedStyle(cell).borderTopColor, opaque(tray)),
      heldFill: ratio(getComputedStyle(held).backgroundColor, opaque(tray)),
      lostText: ratio(getComputedStyle(lost).color, opaque(tray)),
      waitingEdge: ratio(getComputedStyle(waiting).outlineColor, canvas),
      pausedEdge: ratio(getComputedStyle(paused).outlineColor, canvas),
      laterLine: ratio(getComputedStyle(later).stroke, canvas),
    };
  });

  for (const dark of [false, true]) for (const [size, frame] of WATCH_FRAMES) {
    test(`${dark ? 'dark' : 'light'} at ${size}: axe passes, the run's signs keep AA contrast, and print comes out light`, async ({ page }) => {
      await openWatch(page, { design: everything(), frame, dark, pipeline: { pressItems: true, later: [{ instance: 'wayOut', from: 'bus' }] } });
      await page.evaluate(run => window.handle.showFlow(run), RUN);
      await page.evaluate(() => window.handle.showFlowAt(2000));
      await expect(studioFrame(page).locator('[data-stage-item="5"]')).toBeVisible();
      const found = await contrast(page);
      for (const name of ['cellEdge', 'heldFill', 'waitingEdge', 'pausedEdge', 'laterLine']) expect(found[name], name).toBeGreaterThanOrEqual(3);
      expect(found.lostText, 'lostText').toBeGreaterThanOrEqual(4.5);
      await auditInteractiveState(page, `connector stage, ${dark ? 'dark' : 'light'}, ${size}`, { darkMode: false });
      await page.emulateMedia({ media: 'print' });
      const printed = await frameOf(page).evaluate(() => {
        const [r, g, b] = getComputedStyle(document.querySelector('.studio-stage-tray .studio-diagram-node-label')).color.match(/\d+/g).map(Number);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      });
      expect(printed, 'a tray’s name prints dark on paper').toBeLessThan(90);
      const paper = await contrast(page);
      for (const name of ['cellEdge', 'heldFill', 'waitingEdge', 'pausedEdge', 'laterLine']) expect(paper[name], `print ${name}`).toBeGreaterThanOrEqual(3);
      expect(paper.lostText, 'print lostText').toBeGreaterThanOrEqual(4.5);
    });
  }

  test('by keyboard alone every queue, the bus and each call is reached, shows its focus and is pressed, and a chosen queue’s pictures too', async ({ page }) => {
    await openWatch(page, { design: everything(), pipeline: { pressItems: true } });
    await page.evaluate(run => window.handle.showFlow(run), RUN);
    await page.evaluate(() => window.handle.showFlowAt(2000));
    const focusShows = () => frameOf(page).evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { name: document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim(),
        ring: (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2) || style.boxShadow !== 'none' };
    });
    async function tabTo(wanted) {
      const reached = new Map();
      for (let step = 0; step < 60 && reached.size < wanted.length; step += 1) {
        await page.keyboard.press('Tab');
        const now = await focusShows();
        // The longest name it starts with: "Event bus: the queue for …" is that queue, not the bus.
        const hit = wanted.filter(name => now.name.startsWith(name)).sort((one, two) => two.length - one.length)[0];
        if (hit) reached.set(hit, now.ring);
      }
      expect([...reached.keys()].sort()).toEqual([...wanted].sort());
      for (const [name, ring] of reached) expect(ring, `${name} shows its focus`).toBe(true);
    }
    await frameOf(page).evaluate(() => document.querySelector('[data-studio-viewport]').focus());
    await tabTo(['Event bus', 'Event bus: the queue for Sophia’s archive', 'Message queue to Malik’s view']);
    const queue = studioFrame(page).getByRole('button', { name: /^Event bus: the queue for Sophia’s archive/ });
    await queue.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'select').then(list => list.at(-1)?.target)).toEqual({ kind: 'connector', id: 'bus', receiver: 'archive' });
    await tabTo(['picture 5', 'picture 8']);
    await studioFrame(page).getByRole('button', { name: 'picture 8', exact: true }).focus();
    await page.keyboard.press(' ');
    await expect.poll(() => events(page, 'select').then(list => list.at(-1)?.target)).toEqual({ kind: 'item', connector: 'bus', receiver: 'archive', item: 8 });
    // The calls, on their own design.
    await page.evaluate(design => window.handle.replaceDesign(design), watchDesign('call'));
    await frameOf(page).evaluate(() => document.querySelector('[data-studio-viewport]').focus());
    await tabTo(['Call from Picture feed to Sophia’s archive']);
    await page.keyboard.press('Enter');
    await expect.poll(() => events(page, 'select').then(list => list.at(-1)?.target?.kind)).toBe('connector');
  });
});

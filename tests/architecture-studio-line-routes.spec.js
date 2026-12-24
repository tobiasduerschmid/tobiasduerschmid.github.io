// Lines are painted under the cards, so a line that runs behind a card is lost there. Wherever a student puts the parts,
// every line stays in sight from its source to its target: it runs behind no card, its own two included. The routing
// rules themselves are tested on numbers in scripts/tests/architecture-studio-surface-layout.test.js; here they meet the
// cards as the browser draws them.
const fs = require('node:fs');
const path = require('node:path');
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { canvasTool, chooseView, closeMenu, expectDesignName, loadExample, openMenu, openStudio } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const canvasOf = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const airLoop = fs.readFileSync(path.join(__dirname, 'fixtures', 'architecture-studio-three-hosts.arch'), 'utf8');

/**
 * The lines on the canvas against its cards, in the page's pixels: `behind`, each line that runs behind a card as
 * "line behind card", and `lines`, the corners of each line by its id (or its number, for a line that only gives context).
 * Of its own two cards a line touches no more than the edge where it leaves the one and enters the other.
 */
const drawnLines = canvas => canvas.evaluate(viewport => {
  const cards = [...viewport.querySelectorAll('.studio-diagram-node')].map(card => ({ id: card.dataset.diagramNode, box: card.getBoundingClientRect() }));
  // A port's pin sits a few pixels inside the edge of some cards.
  const edge = 8;
  const holds = ({ box }, { x, y }) => x > box.left - edge && x < box.right + edge && y > box.top && y < box.bottom;
  const behind = [];
  const lines = {};
  [...viewport.querySelectorAll('path.studio-diagram-route')].forEach((line, number) => {
    const id = line.nextElementSibling?.dataset.diagramEdge || `line ${number}`;
    const toScreen = line.getScreenCTM();
    let [x, y] = [0, 0];
    const corners = [...line.getAttribute('d').matchAll(/([MHV])([-\d. ]+)/g)].map(([, command, numbers]) => {
      const values = numbers.trim().split(' ').map(Number);
      if (command === 'M') [x, y] = values;
      else if (command === 'H') [x] = values;
      else [y] = values;
      return new DOMPoint(x, y).matrixTransform(toScreen);
    });
    lines[id] = corners.map(corner => ({ x: corner.x, y: corner.y }));
    corners.slice(1).forEach((end, index) => {
      const start = corners[index];
      for (const card of cards) {
        const own = (index === 0 && holds(card, start)) || (index === corners.length - 2 && holds(card, end));
        const { left, right, top, bottom } = card.box;
        const inside = own ? edge : 1;
        if (Math.max(start.x, end.x) > left + inside && Math.min(start.x, end.x) < right - inside
          && Math.max(start.y, end.y) > top + 1 && Math.min(start.y, end.y) < bottom - 1) behind.push(`${id} behind ${card.id}`);
      }
    });
  });
  return { behind, lines };
});

/** The cabin air loop (sensor, two controllers, fans, cabin air) with its parts at `positions`. */
async function airLoopAt(positions) {
  const design = await studioFiles.readDesign(airLoop);
  design.diagramLayout = { topology: Object.fromEntries(Object.entries(positions).map(([id, [x, y]]) => [`instance:${id}`, { x, y }])) };
  return design;
}

/** Open a design and fit it into view. Pass replace when one is open that the page would ask about. */
async function openDesign(studio, design, { replace = false } = {}) {
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(design));
  if (replace) await button(studio.page(), 'Replace design').click();
  await expect(studio.getByRole('status').filter({ hasText: /^DSL design opened\./ })).toBeVisible();
  await expectDesignName(studio, design.title);
  await closeMenu(studio);
  await (await canvasTool(studio, 'Fit diagram')).click();
}

test('a part dragged above the part that feeds it keeps their line in sight, through the gap between the two', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await openDesign(studio, await airLoopAt({ sensor: [0, 200], primary: [300, 330], spare: [300, 520], fans: [600, 420], cabin: [960, 200] }));
  const canvas = canvasOf(studio);
  const card = id => canvas.locator(`[data-diagram-node="instance:${id}"]`);
  const [cabin, fans] = [await card('cabin').boundingBox(), await card('fans').boundingBox()];
  // To where the cabin air's left side stands above the middle of the fans, a little above them.
  const grip = { x: cabin.x + cabin.width / 2, y: cabin.y + 8 };
  const drop = { x: grip.x + fans.x + fans.width * .55 - cabin.x, y: grip.y + fans.y - 34 - cabin.y - cabin.height };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move((grip.x + drop.x) / 2, (grip.y + drop.y) / 2, { steps: 4 });
  expect((await drawnLines(canvas)).behind, 'on the way').toEqual([]);
  await page.mouse.move(drop.x, drop.y, { steps: 4 });
  await page.mouse.up();

  await expect.poll(async () => (await card('cabin').boundingBox()).x).toBeLessThan(cabin.x - 50);
  const { behind, lines } = await drawnLines(canvas);
  expect(behind).toEqual([]);
  const [above, below] = [await card('cabin').boundingBox(), await card('fans').boundingBox()];
  expect(above.x, 'the cabin air reaches over the fans').toBeLessThan(below.x + below.width);
  const airflow = lines['connection:airflow'];
  const across = airflow.slice(1).map((end, index) => [airflow[index], end]).filter(([start, end]) => Math.abs(start.y - end.y) < .5)
    .sort(([a, b], [c, d]) => Math.abs(d.x - c.x) - Math.abs(b.x - a.x))[0];
  expect(across[0].y, 'below the cabin air').toBeGreaterThan(above.y + above.height);
  expect(across[0].y, 'and above the fans').toBeLessThan(below.y);
});

test('stacked and folded arrangements draw no line behind a card', async ({ page }) => {
  const arrangements = {
    'one column': { sensor: [0, 0], primary: [0, 200], spare: [0, 400], fans: [0, 600], cabin: [0, 760] },
    'read right to left': { sensor: [1000, 100], primary: [660, 0], spare: [660, 220], fans: [330, 100], cabin: [0, 100] },
    'folded back': { sensor: [0, 0], cabin: [330, 0], primary: [330, 220], spare: [330, 420], fans: [0, 260] },
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  let replace = false;
  for (const [title, positions] of Object.entries(arrangements)) {
    await openDesign(studio, { ...await airLoopAt(positions), title }, { replace });
    replace = true;
    expect((await drawnLines(canvasOf(studio))).behind, title).toEqual([]);
  }
});

for (const [view, examples] of [
  ['Architecture', [['exhibit-mvc', 'Exhibit schedule · two views of one model'], ['field-peers', 'Field stations · peers exchange readings'],
    ['keyed-reduction', 'Plant survey · shuffle by species and reduce'], ['paper-attribution', 'Paper attribution · blackboard knowledge sources'],
    ['directory-service', 'Ticket service · look up, bind, invoke']]],
  ['Workloads', [['relay', 'Interplanetary Relay'], ['repository', 'Read and write through a repository'],
    ['greenhouse-control', 'Greenhouse · sampled feedback and edge telemetry'], ['door-register', 'Venue sign · shared door-status register']]],
]) {
  test(`the ${view} view of the example designs draws no line behind a card`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const studio = await openStudio(page);
    let replace = false;
    for (const [id, title] of examples) {
      await loadExample(studio, id, title, { replace });
      replace = true;
      await chooseView(studio, view);
      const { behind, lines } = await drawnLines(canvasOf(studio));
      expect(Object.keys(lines).length, `${title} draws lines`).toBeGreaterThan(3);
      expect(behind, title).toEqual([]);
    }
  });
}

test('an arrowhead lies over the port it points into, its tip on the port’s edge', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const wire = canvasOf(studio).getByRole('button', { name: /: decoder1\.decoded to forwarder\.forward$/ });
  const edge = await wire.getAttribute('data-diagram-edge');
  const facts = await canvasOf(studio).evaluate((viewport, id) => {
    const line = viewport.querySelector(`path.studio-diagram-route-hit[data-diagram-edge="${id}"]`);
    const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.getScreenCTM());
    const pins = [...viewport.querySelectorAll('.studio-uml-pin')].map(pin => pin.getBoundingClientRect());
    const pin = pins.find(box => end.x >= box.left && end.x <= box.right && end.y >= box.top && end.y <= box.bottom);
    // The arrowhead whose tip is nearest to that port.
    const [{ head, tip, away }] = [...viewport.querySelectorAll('.studio-diagram-head')].map(head => {
      const tip = head.getPointAtLength(head.getTotalLength() / 2).matrixTransform(head.getScreenCTM());
      return { head, tip, away: Math.hypot(tip.x - pin.left, tip.y - pin.top - pin.height / 2) };
    }).sort((a, b) => a.away - b.away);
    // Arrowheads take no pointer: let this one, to ask the page what lies on top at its tip.
    head.style.pointerEvents = 'stroke';
    const onTop = document.elementFromPoint(tip.x - .5, tip.y) === head;
    head.style.pointerEvents = '';
    return { away, onTop, takesPointer: document.elementFromPoint(tip.x - .5, tip.y) === head };
  }, edge);
  expect(facts.away, 'its tip is on the middle of the port’s outer edge').toBeLessThan(1);
  expect(facts.onTop, 'nothing covers it').toBe(true);
  expect(facts.takesPointer, 'and it leaves the port and the line to the pointer').toBe(false);
});

/** The ports whose arrowheads do not have the colours of the lines that end there. */
const oddArrowheads = canvas => canvas.evaluate(viewport => {
  const colour = shape => getComputedStyle(shape).stroke;
  const ports = [];
  for (const line of viewport.querySelectorAll('.studio-diagram-route')) {
    const { x, y } = line.getPointAtLength(line.getTotalLength());
    let port = ports.find(other => Math.hypot(other.x - x, other.y - y) < 1);
    if (!port) ports.push(port = { x, y, lines: [], heads: [] });
    port.lines.push(colour(line));
  }
  for (const head of viewport.querySelectorAll('.studio-diagram-head')) {
    const tip = head.getPointAtLength(head.getTotalLength() / 2);
    const away = port => Math.hypot(port.x - tip.x, port.y - tip.y);
    ports.reduce((nearest, port) => (away(port) < away(nearest) ? port : nearest)).heads.push(colour(head));
  }
  return ports.filter(({ lines, heads }) => String(lines.sort()) !== String(heads.sort()));
});

test('arrowheads have the colour of their lines, also of the quiet lines in Availability and Workloads', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  for (const view of ['Architecture', 'Availability', 'Workloads']) {
    await chooseView(studio, view);
    expect(Object.keys((await drawnLines(canvasOf(studio))).lines).length, `${view} draws lines`).toBeGreaterThan(3);
    expect(await oddArrowheads(canvasOf(studio)), view).toEqual([]);
  }
});

test('an arrowhead keeps the colour of its line when the line is selected and while one end is being moved', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const canvas = canvasOf(await openStudio(page));
  const wire = canvas.getByRole('button', { name: /: decoder1\.decoded to forwarder\.forward$/ });
  const line = canvas.locator(`path.studio-diagram-route:has(+ [data-diagram-edge="${await wire.getAttribute('data-diagram-edge')}"])`);
  const colour = () => line.evaluate(path => getComputedStyle(path).stroke);
  const plain = await colour();

  await wire.click();
  await expect(wire).toHaveAttribute('aria-pressed', 'true');
  const selected = await colour();
  expect(selected, 'a selected line stands out').not.toBe(plain);
  expect(await oddArrowheads(canvas), 'selected').toEqual([]);
  // The other decoders' lines enter the same port.
  const headsAtPort = await line.evaluate(path => {
    const end = path.getPointAtLength(path.getTotalLength());
    const heads = [...document.querySelectorAll('.studio-diagram-head')].filter(head => {
      const tip = head.getPointAtLength(head.getTotalLength() / 2);
      return Math.hypot(tip.x - end.x, tip.y - end.y) < 12;
    });
    return heads.map(head => getComputedStyle(head).stroke);
  });
  expect(headsAtPort.length, 'several arrowheads share the port').toBeGreaterThan(1);
  expect(headsAtPort.at(-1), 'the selected line’s arrowhead is drawn last, over the others').toBe(selected);

  const end = button(canvas, 'Move destination');
  await end.press('Enter');
  await expect(end).toHaveAttribute('aria-pressed', 'true');
  expect(await colour(), 'the line steps back for the one being drawn').not.toBe(selected);
  expect(await oddArrowheads(canvas), 'while its end is moved').toEqual([]);
});

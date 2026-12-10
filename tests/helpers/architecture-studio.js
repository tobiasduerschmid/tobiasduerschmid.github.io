const { expect } = require('@playwright/test');

const studioPath = '/SEBook/tools/architecture-studio';
const tourPath = '/SEBook/tools/architecture-studio-tour';
const button = (area, name) => area.getByRole('button', { name, exact: true });

/** The Menu button, whose name also counts the view's controls waiting in the Menu ("Menu, 1 view control inside"). */
const menuToggle = area => area.getByRole('button', { name: /^Menu(, \d+ view controls? inside)?$/ });

/** Open the Studio and wait until its default example, the relay, is drawn. */
async function openStudio(page) {
  await page.route('https://models.dev/api.json', route => route.fulfill({ json: { openai: { models: { 'gpt-4.1-mini': { cost: { input: 1, output: 2 } } } } } }));
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(button(canvas, 'receiver')).toBeVisible();
  return studio;
}

/**
 * Serve the tour page at `path` (the first tour's by default) with `script` as its tour script, in place of the one the
 * page names: a test's own small tour (fault injection and targets the real tour does not have), never a change to the
 * real one. `script` may also be a function of the page's own script that returns the one to serve, for a test that
 * needs the real tour under a condition of its own (such as without its recording).
 */
// The tour page's script element, however it is written: its `data-studio-tour-spec` attribute bare (the include) or
// with an empty value (`=""`, as Jekyll's build writes it), among any other attributes, in any order and white space.
const tourScriptElement = /(<script\b[^>]*?\sdata-studio-tour-spec(?:\s*=\s*(?:""|''))?(?=[\s/>])[^>]*>)[\s\S]*?(<\/script>)/i;

/**
 * `html`, the tour page, with `script` as its tour script (or, for a function, with what it returns for the page's
 * own script); throws when the page has no tour script element.
 */
function withTourScript(html, script) {
  const found = tourScriptElement.exec(html);
  if (!found) {
    throw new Error('routeTourScript: the tour page has no tour script element ([data-studio-tour-spec]) to replace.');
  }
  const served = typeof script === 'function' ? script(JSON.parse(found[0].slice(found[1].length, -found[2].length))) : script;
  return html.replace(tourScriptElement, (_all, open, close) => open + JSON.stringify(served).replace(/<\//g, '<\\/') + close);
}

/** The pages whose tour script routeTourScript replaces, and what went wrong when it could not. */
const tourScriptFaults = new WeakMap();

async function routeTourScript(page, script, path = tourPath) {
  tourScriptFaults.set(page, null);
  await page.route(`**${path}`, async route => {
    const response = await route.fetch();
    let body;
    try {
      body = withTourScript(await response.text(), script);
    } catch (error) {
      // Recorded for openTour, which fails the test with it: a page served without the test's script never passes quietly.
      tourScriptFaults.set(page, error);
      await route.fulfill({ status: 500, contentType: 'text/plain', body: error.message });
      return;
    }
    await route.fulfill({ response, body });
  });
}

/** WCAG contrast ratio between two computed `rgb(…)` colours. */
function contrastRatio(a, b) {
  const luminance = rgb => {
    const [r, g, bl] = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(c => c / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Open a guided tour's page, the first tour's unless `path` names another, at `#step=<step>` when given, and wait for
 * its panel, the region *Guided tour*, to be shown. Returns the Studio's region and the tour panel's. The tour plays
 * with silent timing unless `audio` is set: its script is served without its `media` block, so a test's timing does
 * not depend on whether a build serves the recording. A test that routes its own script (routeTourScript) gets it as
 * it wrote it.
 */
async function openTour(page, { step, audio = false, path = tourPath } = {}) {
  if (!audio && !tourScriptFaults.has(page)) await routeTourScript(page, ({ media, ...silent }) => silent, path);
  await page.goto(step === undefined ? path : `${path}#step=${step}`);
  const fault = tourScriptFaults.get(page);
  if (fault) throw fault;
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const tour = studio.getByRole('region', { name: 'Guided tour', exact: true });
  await expect(tour).toBeVisible();
  return { studio, tour };
}

/**
 * Open the Studio's Menu unless it is open. With `item`, then choose the Menu's button of that name, which closes the
 * Menu when it opens a view.
 */
async function openMenu(studio, item) {
  const toggle = menuToggle(studio);
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  if (item !== undefined) await button(studio, item).click();
}

/** Close the Studio's Menu, as a student does once done with it, unless it is closed. */
async function closeMenu(studio) {
  const toggle = menuToggle(studio);
  if (await toggle.getAttribute('aria-expanded') === 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
}

async function chooseFromProject(studio, choose, title, replace) {
  await openMenu(studio);
  await choose();
  // An edited design asks before it is replaced; a fresh page replaces it at once.
  if (replace) await button(studio.page(), 'Replace design').click();
  await expectDesignName(studio, title);
}

/**
 * The selection's Properties region, shown: on a phone it opens on demand, from *Properties* in the selection toolbar,
 * which this presses unless the region shows already.
 */
async function showProperties(studio) {
  // The Properties card, or on a phone the Properties sheet (a modal dialog).
  const region = studio.getByRole('region', { name: 'Properties', exact: true })
    .or(studio.getByRole('dialog', { name: 'Properties', exact: true }));
  if (!await region.isVisible()) {
    await studio.getByRole('group', { name: /actions$/ }).getByRole('button', { name: 'Properties', exact: true }).click();
  }
  await expect(region).toBeVisible();
  return region;
}

/**
 * Expect the open design to be named `title`: a visible heading at the head of the Menu panel; on a phone, where the
 * name heads the closed Menu, the name's text.
 */
async function expectDesignName(studio, title) {
  const name = studio.locator('[data-studio-title]');
  if (await studio.locator('[data-studio-float="menu"] > [data-studio-title]').count()) {
    await expect(studio.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
  } else {
    await expect(name).toHaveText(title);
  }
}

/** Replace the open design with a blank one. Pass replace after an edit, to confirm the replacement. */
async function newDesign(studio, { replace = false } = {}) {
  await chooseFromProject(studio, () => button(studio, 'New design').click(), 'Untitled architecture', replace);
}

/** Open an example design by its id and wait for its title. Pass replace after an edit, to confirm the replacement. */
async function loadExample(studio, id, title, { replace = false } = {}) {
  await chooseFromProject(studio, async () => {
    await studio.getByLabel('Example design', { exact: true }).selectOption(id);
    await button(studio, 'Load example').click();
  }, title, replace);
}

/** Open the Results disclosure that holds every measurement table, once the results are shown. */
async function showAllMeasurements(studio) {
  const measurements = studio.locator('[data-studio-all-measurements]');
  await expect(measurements).toBeVisible();
  if (!await measurements.evaluate(disclosure => disclosure.open)) {
    await measurements.getByText('All measurements', { exact: true }).click();
  }
  await expect(measurements).toHaveAttribute('open', '');
}

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The Version control's summary, which names the open version. */
const versionSummary = (studio, name) => studio.getByText(new RegExp(`^Version: ${escapeRegExp(name)}$`));

/** Open the Version panel, unless it is open, and return its radio group of versions. */
async function showVersions(studio) {
  const versions = studio.getByRole('group', { name: 'Versions', exact: true });
  if (!await versions.isVisible()) await studio.getByText(/^Version: /).click();
  await expect(versions).toBeVisible();
  return versions;
}

/** Close the Version panel, as a student does before working on the design it covers. */
async function closeVersions(studio) {
  const versions = studio.getByRole('group', { name: 'Versions', exact: true });
  if (await versions.isVisible()) await studio.getByText(/^Version: /).click();
  await expect(versions).toBeHidden();
}

/**
 * Make a new version of the open one, with an optional note, and wait until it is open. A design of one version
 * shows no Version control, so its first new version is made under Project; later ones in the Version panel.
 */
async function newVersion(studio, name, { note } = {}) {
  if (await studio.getByText(/^Version: /).isVisible()) await showVersions(studio);
  else await openMenu(studio);
  await button(studio, 'New version from this one').click();
  await studio.getByLabel('Version name', { exact: true }).fill(name);
  if (note !== undefined) await studio.getByLabel('Note (optional)', { exact: true }).fill(note);
  await button(studio, 'Create version').click();
  await expect(versionSummary(studio, name)).toBeVisible();
  await closeVersions(studio);
}

/** Open the version `name` from the Version panel, wait until it is open, and close the panel. */
async function openVersion(studio, name) {
  const versions = await showVersions(studio);
  await versions.getByRole('radio', { name, exact: true }).check();
  await expect(versionSummary(studio, name)).toBeVisible();
  await closeVersions(studio);
}

/** Rename the open version to `name` in the Version panel and wait until the control names it. */
async function renameOpenVersion(studio, name) {
  await showVersions(studio);
  await button(studio, 'Rename').click();
  await studio.getByLabel('Version name', { exact: true }).fill(name);
  await button(studio, 'Rename version').click();
  await expect(versionSummary(studio, name)).toBeVisible();
  await closeVersions(studio);
}

/** Delete the open version, confirming in the dialog, and wait for the status that names it. */
async function deleteOpenVersion(studio, name) {
  await showVersions(studio);
  await button(studio, 'Delete').click();
  await button(studio.page().getByRole('dialog', { name: `Delete version ${name}?` }), 'Delete version').click();
  await expect(studio.getByRole('status').filter({ hasText: `Deleted version ${name}.` })).toBeVisible();
}

/** The canvas panel's controls that wait under its *More canvas actions* disclosure. */
const moreCanvasActions = new Set(['Reset layout', 'Pan left', 'Pan right', 'Pan up', 'Pan down']);

/**
 * The canvas panel's button named `name` (Fit diagram, Zoom in, Hide panels, Reset layout, a pan button, ...). Reset
 * layout and the pan buttons wait under *More canvas actions*, which this opens unless it is open.
 */
async function canvasTool(studio, name) {
  const panel = studio.locator('[data-studio-float="canvas"]');
  if (moreCanvasActions.has(name)) {
    const more = panel.getByLabel('More canvas actions', { exact: true });
    if (!await button(panel, name).isVisible()) await more.click();
    await expect(button(panel, name)).toBeVisible();
  }
  return button(panel, name);
}

/**
 * The view button named `name`, also while the views are folded into the closed View menu, for checking which view is
 * pressed (`aria-pressed`); choose a view with chooseView.
 */
function viewButton(studio, name) {
  return studio.getByRole('group', { name: 'Studio views', exact: true, includeHidden: true })
    .getByRole('button', { name, exact: true, includeHidden: true });
}

/**
 * The top-left corner of the canvas clear of the panels at its top (the top row and the scope panel) and of the build
 * bar and its open boxes at its left, as an offset into the Diagram canvas region: positions added to it land on open
 * canvas rather than on a panel.
 */
async function openCanvasCorner(studio) {
  const canvas = await studio.getByRole('region', { name: 'Diagram canvas', exact: true }).boundingBox();
  let top = canvas.y;
  for (const name of ['menu', 'views', 'run', 'scope']) {
    const box = await studio.locator(`[data-studio-float="${name}"]`).boundingBox();
    if (box && box.width * box.height > 0) top = Math.max(top, box.y + box.height);
  }
  let left = canvas.x;
  for (const panel of await studio.locator('[data-studio-float="build"], [data-studio-float="parts-box"]').all()) {
    const box = await panel.boundingBox();
    if (box && box.width * box.height > 0) left = Math.max(left, box.x + box.width);
  }
  return { x: left - canvas.x + 12, y: top - canvas.y + 12 };
}

/**
 * The build bar's button *Add <name>* for a part of the current view. A part on the bar is returned as it is; any
 * other waits in a parts box, or in a nested box inside one, which this opens, as a student looking for it would. On a
 * phone the bar is one *Add* button whose sheet lists the parts; this searches the sheet for the part.
 */
async function paletteTool(studio, name) {
  const tool = button(studio, `Add ${name}`);
  const bar = studio.locator('[data-studio-float="build"]');
  // Wait for the view's parts: a button on the bar besides Search and Text.
  await expect(bar.getByRole('button', { name: /^(?!Search$|Text$)/ }).first()).toBeVisible();
  if (await tool.isVisible()) return tool;
  const add = button(bar, 'Add');
  if (await add.isVisible()) return sheetTool(studio, add, tool, name);
  // The bar's buttons that open a box (a category's, not Search's) carry aria-expanded.
  for (const opener of await bar.getByRole('button').all()) {
    const expanded = await opener.getAttribute('aria-expanded');
    if (expanded === null || await opener.textContent().then(text => text.trim()) === 'Search') continue;
    if (expanded !== 'true') await opener.click();
    if (await tool.isVisible()) return tool;
    const box = studio.locator(`#${await opener.getAttribute('aria-controls')}`);
    for (const nested of await box.getByRole('button', { expanded: false }).all()) {
      await nested.click();
      if (await tool.isVisible()) return tool;
    }
  }
  throw new Error(`No part named ${name} in the build bar or its boxes.`);
}

/**
 * On a phone: the part's button in the sheet *Add* opens, one level at a time, as a student drills down to it: each
 * category of the first level, then each nested row inside it, with *Back* between them.
 */
async function sheetTool(studio, add, tool, name) {
  if (await add.getAttribute('aria-expanded') !== 'true') await add.click();
  const level = studio.locator('[data-studio-parts-box="category"]');
  const nestedLevel = studio.locator('[data-studio-parts-box="nested"]');
  const back = area => area.getByRole('button', { name: /^Back to / });
  if (await tool.isVisible()) return tool;
  // Climb back to the first level, wherever the sheet was left.
  if (await back(nestedLevel).isVisible()) await back(nestedLevel).click();
  if (await back(level).isVisible()) await back(level).click();
  // The first level's rows that lead to a category (not Search, nor a part listed there directly).
  const categories = level.locator('[data-studio-parts-category]:not([data-studio-parts-category="search"])');
  const count = await categories.count();
  for (let index = 0; index < count; index += 1) {
    await categories.nth(index).click();
    if (await tool.isVisible()) return tool;
    for (const nested of await level.getByRole('button', { expanded: false }).all()) {
      await nested.click();
      if (await tool.isVisible()) return tool;
      await back(nestedLevel).click();
    }
    await back(level).click();
  }
  throw new Error(`No part named ${name} in the Add sheet.`);
}

/**
 * A control of the current view (its style chip, settings, alternate view, Open Architecture, Back to request). It sits
 * beside the design name, or in the scope panel inside an assembly or a behavior; when the top row has no room for it,
 * it waits in the Menu under *This view*, which this opens.
 */
async function viewControl(studio, name) {
  const control = button(studio, name);
  if (!await control.isVisible()) await openMenu(studio);
  await expect(control).toBeVisible();
  return control;
}

/** Choose a view in the views panel, opening its *View* menu first while the views are folded into it. */
async function chooseView(studio, name) {
  const views = studio.getByRole('group', { name: 'Studio views', exact: true });
  const folded = studio.getByRole('button', { name: /^View: /, exact: false });
  if (!await button(views, name).isVisible() && await folded.isVisible()) await folded.click();
  await button(views, name).click();
}

/** Set the visible Auto-run switch to the mode the scenario exercises. */
async function setAutoRun(studio, on) {
  const toggle = button(studio, 'Auto-run simulation');
  if ((await toggle.getAttribute('aria-pressed')) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', String(on));
}

/**
 * Show the current scope as text (`on`) or as the diagram, with the build bar's *Text* button, unless it already is;
 * the text opens as a sheet over the diagram.
 */
async function showText(studio, on = true) {
  const text = button(studio, 'Text');
  if (await text.getAttribute('aria-pressed') !== String(on)) await text.click();
  await expect(text).toHaveAttribute('aria-pressed', String(on));
}

/** The accessibility checkpoint's scope for a Studio page: the Studio's own markup. */
const studioAudit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

/** A type's card on the canvas of the Components view, found by its name button. */
const typeCard = (studio, type) => studio.getByRole('region', { name: 'Diagram canvas', exact: true }).locator('[data-diagram-node]')
  .filter({ has: studio.page().getByRole('button', { name: type, exact: true }) });

/** Switch the site's theme to dark as its toggle does, and wait until the page has it. */
async function useDarkMode(page) {
  await page.evaluate(() => document.documentElement.classList.add('dark-mode'));
  await expect(page.locator('html')).toHaveClass(/(^|\s)dark-mode(\s|$)/);
}

module.exports = {
  studioAudit, typeCard, useDarkMode,
  canvasTool, chooseView, closeMenu, contrastRatio, expectDesignName, menuToggle, openCanvasCorner, closeVersions, deleteOpenVersion, loadExample, newDesign, newVersion, openMenu, openStudio, openTour, openVersion,
  paletteTool, renameOpenVersion, routeTourScript, withTourScript, setAutoRun, showProperties, showAllMeasurements, showText, showVersions, versionSummary, viewButton, viewControl,
};

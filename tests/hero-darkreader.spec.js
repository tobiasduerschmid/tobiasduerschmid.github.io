// A student's hero keeps the colors the student chose while the browser extension Dark Reader recolors the page around
// it (css/hero-darkreader.css). The extension itself is not here: the page gets what it adds, as version 4.9.138 does.
const { test, expect } = require('@playwright/test');

const hero = scope => scope.locator('[data-gym-hero-svg]').filter({ visible: true }).first();

async function openGym(page) {
  await page.goto('/robots.txt');
  await page.addScriptTag({ url: '/js/se-gym-hero-avatar.js' });
  // The customizer needs an active gym.
  await page.evaluate(() => { document.cookie = 'se-gym-active=true; path=/'; });
  await page.evaluate(() => {
    const saved = structuredClone(window.HeroAvatar.DEFAULTS);
    saved.kind = 'human';
    Object.assign(saved.appearance, { hairStyle: 'curly-bob', skin: '#754b39' });
    window.HeroAvatar.saveAvatar(saved);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/se-gym/');
  await expect(hero(page)).toHaveAttribute('data-hero-avatar-ready', 'true', { timeout: 30000 });
}

/** The colors every shape of the hero is drawn in, by where they are used. */
const drawnColors = page => hero(page).evaluate(svg => [...svg.querySelectorAll('*:not(style)')].map(shape => {
  const { fill, stroke, stopColor } = getComputedStyle(shape);
  return [fill, stroke, stopColor].join(' ');
}));

/** The dynamic mode: a mark on each shape with a color attribute, an important color over it, and recolored style rules. */
const dynamicMode = page => page.evaluate(() => {
  const colors = { fill: 'fill', stroke: 'stroke', 'stop-color': 'stopcolor' };
  const style = document.createElement('style');
  style.textContent = Object.entries(colors).map(([color, mark]) => `[data-darkreader-inline-${mark}] { ${color}: var(--darkreader-inline-${mark}) !important; }`).join('\n');
  document.head.append(style);
  document.documentElement.dataset.darkreaderMode = 'dynamic';
  // Next to each style sheet a copy of its rules follows, with its own colors in place of the variables.
  const recolor = rules => [...rules].map(rule => {
    if (rule instanceof CSSLayerBlockRule) return `@layer ${rule.name} { ${recolor(rule.cssRules)} }`;
    const set = ['fill', 'stroke'].filter(color => rule.style?.getPropertyValue(color).includes('var('));
    return set.length ? `${rule.selectorText} { ${set.map(color => `${color}: rgb(1, 2, 3)${rule.style.getPropertyPriority(color) && ' !important'};`).join(' ')} }` : '';
  }).join('\n');
  for (const drawn of document.querySelectorAll('svg style')) {
    const copy = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    copy.textContent = recolor(drawn.sheet.cssRules);
    drawn.after(copy);
  }
  for (const [color, mark] of Object.entries(colors)) for (const shape of document.querySelectorAll(`svg [${color}]`)) {
    shape.style.setProperty(`--darkreader-inline-${mark}`, 'rgb(1, 2, 3)');
    shape.setAttribute(`data-darkreader-inline-${mark}`, '');
  }
});

/** The filter mode: the whole page inverted. */
const filterMode = page => page.evaluate(() => {
  const style = document.createElement('style');
  style.textContent = '@media screen { html { filter: invert(100%) hue-rotate(180deg) !important; background: white !important; } }';
  document.head.append(style);
  document.documentElement.dataset.darkreaderMode = 'filter';
});

/** The mean color of the hero's chest, as it shows on screen. */
async function chest(page, svg) {
  const box = await svg.boundingBox();
  const clip = { x: box.x + box.width * 0.42, y: box.y + box.height * 0.42, width: box.width * 0.05, height: box.height * 0.05 };
  const picture = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async source => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + source;
    await image.decode();
    const pen = new OffscreenCanvas(1, 1).getContext('2d');
    pen.drawImage(image, 0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, picture);
}
const apart = (one, other) => Math.max(...one.map((value, channel) => Math.abs(value - other[channel])));

test('Dark Reader’s dynamic mode changes no color of the hero', async ({ page }) => {
  await openGym(page);
  const chosen = await drawnColors(page);
  await dynamicMode(page);
  const now = await drawnColors(page);
  expect(now.filter((colors, shape) => colors !== chosen[shape])).toEqual([]);
});

test('Dark Reader’s filter mode shows the hero as it was, on the page and in the customizer', async ({ page }) => {
  await openGym(page);
  const chosen = await chest(page, hero(page));
  await filterMode(page);
  expect(apart(await chest(page, hero(page)), chosen)).toBeLessThan(30);

  // The customizer is a dialog above the page, where the page's filter does not reach.
  await page.getByRole('button', { name: 'Customize Hero' }).click();
  const preview = hero(page.getByRole('dialog', { name: 'Customize your hero' }));
  await expect(preview).toBeVisible({ timeout: 30000 });
  const inverted = await chest(page, preview);
  await page.evaluate(() => { delete document.documentElement.dataset.darkreaderMode; });
  expect(apart(inverted, await chest(page, preview))).toBeLessThan(30);
});

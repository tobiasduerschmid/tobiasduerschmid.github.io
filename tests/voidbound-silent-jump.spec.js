const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// The jump on the real page for people who read instead of listen.
test.use({ launchOptions: graphicsLaunchOptions(), viewport: { width: 1280, height: 720 } });

// Runs before the page. Once held, the page's clock and its animation frames
// move only when the test says so.
function installClock() {
  const now = performance.now.bind(performance);
  const frame = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
  let held, waiting = new Map(), next = 1e6;
  performance.now = () => held ?? now();
  window.requestAnimationFrame = callback => {
    if (held === undefined) return frame(callback);
    waiting.set(++next, callback);
    return next;
  };
  window.cancelAnimationFrame = id => { waiting.delete(id); cancel(id); };
  window.clock = {
    frame: () => new Promise(frame),
    hold() { return held = now(); },
    move(to) {
      held = to;
      const due = waiting;
      waiting = new Map();
      for (const callback of due.values()) callback(held);
    },
  };
}

test('after “Read silently” the jump flashes no more than with voices', async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(installClock);
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows no moving passage.');
  const button = name => page.getByRole('button', { name, exact: true });
  const camera = page.locator('#prologue canvas.orbital-view:not(.last-frame)');
  await button('Read silently').click();
  for (let shot = 0; shot < 3; shot++) await button('Next scene').click();
  await expect(camera).toBeVisible();
  await page.evaluate(installAreaFlashScreen);
  const start = await page.evaluate(() => window.clock.hold());
  await button('Next scene').click();
  await expect(page.locator('#prologue')).toHaveAttribute('data-scene', 'jump');
  const { flashes } = await page.evaluate(async start => {
    const { timing } = await import('/js/voidbound/edit.mjs');
    const { fieldOff } = await import('/js/voidbound/flight-clock.mjs');
    const view = () => document.querySelector('#prologue canvas.orbital-view:not(.last-frame)');
    // The held picture of the last shot goes once the ship has been painted
    // and the dissolve is over. Only then does the clock move on.
    do {
      window.clock.move(start+1);
      await window.clock.frame();
    } while (document.querySelector('#prologue .last-frame') || !view());
    const end = timing('crossing').lead/1000+fieldOff+.3;
    return window.areaFlashes(0, end, time => {
      window.clock.move(start+1+1000*time);
      return view();
    });
  }, start);
  expect(flashes).toBeLessThanOrEqual(flashesAllowed);
});

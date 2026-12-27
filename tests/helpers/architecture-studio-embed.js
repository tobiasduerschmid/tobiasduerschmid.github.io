// Embedding the Studio in a page's frame, as a game or another page does: a fixture page whose frame element carries the
// host object, and the parts of the Studio the embedding specs look at.
const { expect } = require('@playwright/test');

const fixturePath = '/studio-embed-fixture.html';

/**
 * Open the fixture page: it embeds the Studio in a frame whose host object has `mission` (unless undefined), opened on
 * `design`, at `src` (the Studio by default), in a frame of `frame` size (`{ width, height }` px), and records every
 * call the Studio makes on `window.calls`. `guard` is the source of the host's guard function, which may read
 * `window.guardAnswer`; `dark` starts the Studio dark; `viewport` sizes the page.
 */
async function embed(page, { mission, design, src = '/SEBook/tools/architecture-studio', frame: size = { width: 1300, height: 820 },
  guard, dark = false, viewport = { width: 1400, height: 900 } }) {
  await page.setViewportSize(viewport);
  const config = JSON.stringify({ mission, design, src, size, dark });
  await page.route(`**${fixturePath}`, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>
<html lang="en"><head><title>Embedding fixture</title></head><body>
<script type="module">
import { projectOf } from '/js/architecture-studio/project-versions.mjs';
const { mission, design, src, size, dark } = ${config};
window.calls = { connects: 0, faults: [], events: [], updates: [] };
const frame = document.createElement('iframe');
frame.title = 'Architecture Studio';
frame.width = String(size.width);
frame.height = String(size.height);
frame.studioExercise = {
  project: projectOf(design), dark,
  ${guard ? `guard: ${guard},` : ''}
  ...(mission !== undefined && { mission }),
  update: state => window.calls.updates.push({ result: state.result ? 'result' : null }),
  report() {},
  connect(handle) { window.calls.connects += 1; window.handle = handle; },
  fault: sentence => window.calls.faults.push(sentence),
  event: event => window.calls.events.push(event),
};
frame.src = src;
document.body.append(frame);
</script></body></html>` }));
  await page.goto(fixturePath);
  const frame = page.frameLocator('iframe[title="Architecture Studio"]');
  return frame.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
}

const connected = page => expect.poll(() => page.evaluate(() => window.calls.connects), { message: 'the Studio connects' }).toBe(1);
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const views = studio => studio.getByRole('group', { name: 'Studio views', exact: true });
const callout = studio => studio.getByRole('complementary', { name: 'Note', exact: true });

module.exports = { callout, canvas, connected, embed, properties, views };

const { expect, test } = require('@playwright/test');
const { openMenu } = require('./helpers/architecture-studio');
const { loadLesson } = require('../scripts/narration/source');
const { wordMarks } = require('../js/video-narration-marks');
const { narrationPlayer } = require('./helpers/narration-player');

const entry = loadLesson('studio_queue');
const { lesson, story } = entry;
const button = (area, name) => area.getByRole('button', { name, exact: true });

async function compareExample(studio, id, title, expected, { replace = false } = {}) {
  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption(id);
  await button(studio, 'Load example').click();
  if (replace) await button(studio.page(), 'Replace design').click();
  await expect(studio.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await button(studio, 'Run simulation').click();
  await expect(studio.getByText('Simulation complete.', { exact: true })).toBeVisible();
  await studio.getByText('View first replication trace', { exact: true }).click();
  await studio.getByRole('combobox', { name: 'Original request', exact: true }).selectOption('stage-cues:2');
  await studio.getByRole('checkbox', { name: 'Offers and milestones only', exact: true }).check();
  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });
  await expect(trace.getByRole('row')).toHaveCount(5);
  for (const [subject, time] of Object.entries(expected)) {
    const row = trace.getByRole('row').filter({ has: studio.page().getByRole('cell', { name: subject, exact: true }) });
    await expect(row.getByRole('rowheader')).toHaveText(String(time));
  }
}

test('both concert examples reproduce the observed sequence for the same stage cue', async ({ page }) => {
  await page.goto(lesson.chapter);
  await expect(page.getByRole('heading', { name: 'Concert cues under pressure' }).first()).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Architecture Studio', exact: true }).click();
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(studio.getByRole('heading', { name: 'Interplanetary Relay', exact: true })).toBeVisible();
  await compareExample(studio, 'show-cue-call', 'Concert cues · call–return', {
    // A matched reply resumes the desk ahead of queued cues (see scripts/tests/architecture-studio-lesson.test.js).
    'display.displayed': 280.0106, 'archive.recorded': 400.0136, 'desk.confirmed': 400.0151,
  });
  await compareExample(studio, 'show-cue-events', 'Concert cues · publish–subscribe', {
    'desk.accepted': 60, 'display.displayed': 80.0015, 'archive.recorded': 360.0015,
  }, { replace: true });
});

test('the walkthrough plays its actual audio and offers captions and a reading view', async ({ page }) => {
  await page.goto(lesson.chapter);
  const player = narrationPlayer(page, entry);
  await expect(player.getByText('Our task', { exact: true })).toHaveCount(0);
  await expect(player.getByText('Study tools', { exact: true })).toHaveCount(0);
  await button(player, 'Player settings').click();
  await expect(player.getByRole('checkbox', { name: 'Pause and predict', exact: true })).toHaveCount(0);
  await button(player, 'Close settings').click();
  const captions = await page.request.get(story.captions);
  expect(captions.ok()).toBe(true);
  expect(await captions.text()).toContain('WEBVTT');
  expect(await captions.text()).toContain('concert stage manager');
  await button(player, 'Play narration').click();
  await expect.poll(() => player.locator('audio').evaluate(audio => audio.currentTime)).toBeGreaterThan(0);
  await button(player, 'Pause narration').click();
  await expect(button(player, 'Reveal explanation')).toHaveCount(0);
  // Play started the video in full screen, which shows the video alone; the reading links sit under the inline player.
  await button(player, 'Exit full screen').click();
  await player.getByRole('link', { name: 'Read at my own pace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Narration and visual descriptions', exact: true })).toBeVisible();
  await expect(page.getByText(/three operator notes go only to the archive/i).first()).toBeVisible();
  await expect(page.getByText('Our task:', { exact: true })).toHaveCount(0);
});

test('every authored footage cut shows a fully decoded wide shot at its narration time', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto(lesson.animation.page);
  await page.evaluate(() => window.VideoNarrationStage.ready);
  const timing = require('../_data/explainers/studio_queue_timing.json');
  for (const [sceneIndex, scene] of story.scenes.entries()) {
    for (const [index, cue] of scene.cues.entries()) {
      const interval = timing.scenes[sceneIndex].cues[index];
      const marks = wordMarks(cue.text, interval.start, interval.speech_end);
      for (const cut of cue.footage) {
        const at = (cut.word ? marks[cut.word] : interval.start) + .17;
        await page.evaluate(time => window.VideoNarrationStage.seek(time), at);
        await expect.poll(() => page.locator('main img').evaluateAll(images => images
          .filter(image => image.checkVisibility({ checkOpacity: true }) && Number(getComputedStyle(image.parentElement).opacity) > .95)
          .map(image => ({ image: new URL(image.src).pathname.split('/').at(-1),
            decoded: image.naturalWidth > 1000 && image.naturalWidth / image.naturalHeight > 1.77,
            width: Math.round(image.getBoundingClientRect().width), height: Math.round(image.getBoundingClientRect().height) }))))
          .toEqual([{ image: `${cut.image}.png`, decoded: true, width: 960, height: 540 }]);
      }
    }
  }
});

// The User Stories video narration: every cue shows its stage named by its
// visual and rests on its picture; the picture keeps its words apart, inside
// their cards, readable, and on the stage; text keeps 4.5:1 on the light and
// the dark wall; a theme switch repaints like a fresh video; the roadmap
// works from the first frame; every check waits for the finished picture and
// the last one continues to the song; and the player, quiz, and reading views
// stay accessible on desktop and phone.
const { loadStory, loadRegistry } = require('../scripts/narration/source');
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { seekNarration, setSiteTheme, serveAudioRanges } = require('./helpers/narration-player');
const { WALL_SKIPPED, stageTextProblems, crowdedBoxes, stageContrastProblems, textSpillProblems, stagePaint } = require('./helpers/video-narration-stage');
const { readFileSync } = require('node:fs');
const yaml = require('js-yaml');

const topic = 'user_stories';
const story = loadStory(topic);
const lesson = loadRegistry('video')[topic];
const timing = require(`../_data/explainers/${topic}_timing.json`);
const quizzes = yaml.load(readFileSync(require.resolve(`../_data/explainers/${topic}_quizzes.yml`), 'utf8'));
// The lesson's pieces that sit over or against artwork on purpose, so the gap
// check leaves them out (the same list as UserStoriesKit.STAGE_SKIPPED): people
// stand against the desk and the box of lost things, the desk is scenery, the
// footprints lie under feet, and the lens passes over cards. A balance's pans
// hang from its beam.
const US_SKIPPED = `${WALL_SKIPPED}, .sk-balance-pan, .ust-art--person, .ust-art--desk, .ust-art--footprints, .ust-art--lens`;

const player = page => page.getByRole('region', { name: story.title, exact: true });
const questionsOf = id => (quizzes[id] ? quizzes[id].questions || [quizzes[id]] : []);
const seek = (page, time) => seekNarration(player(page), time);
const cueIndex = (sceneId, cueId) => {
  const scene = story.scenes.findIndex(each => each.id === sceneId);
  return [scene, story.scenes[scene].cues.findIndex(cue => cue.id === cueId)];
};
const cueTime = ([scene, cue], fraction = 0.5) => {
  const span = timing.scenes[scene].cues[cue];
  return span.start + (span.end - span.start) * fraction;
};
const restTime = ([scene, cue]) => timing.scenes[scene].cues[cue].end - 0.3;
// Each cue at rest: the picture its speech has built, just before the next cue.
const restingPoses = story.scenes.flatMap((scene, sceneIndex) => scene.cues.map((cue, index) => ({
  id: `${scene.id}/${cue.id}`, time: restTime([sceneIndex, index]),
})));
const CHECKPOINTS = [['intro', 'search'], ['role', 'empathy'], ['criteria', 'line'], ['negotiable', 'better'], ['small', 'manage'], ['summary', 'recap_invest']];
const MOBILE = [['goal', 'so_that'], ['guidelines', 'tradeoff']];

/** The stage page in the given theme. */
async function openStage(page, { dark = false } = {}) {
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto(lesson.animation.page);
  await page.evaluate(isDark => document.documentElement.classList.toggle('dark-mode', isDark), dark);
  await page.evaluate(() => window.VideoNarrationStage.ready);
}

/** Runs `check` on the stage page at every resting pose; returns the problems by cue. */
async function problemsAtRest(page, check, argument) {
  const found = {};
  for (const pose of restingPoses) {
    await page.evaluate(time => window.VideoNarrationStage.seek(time), pose.time);
    const problems = await page.evaluate(check, argument);
    if (problems.length) found[pose.id] = problems;
  }
  return found;
}

// Finds stage text drawn smaller than the lesson allows: 20px in the artwork,
// which the picture body's 91% scale renders at 18px on the 960-wide stage;
// decorative uppercase labels may be 17px in the artwork.
function smallTextProblems() {
  const stageNode = document.getElementById('stage');
  const shown = (node) => {
    for (let n = node; n && n !== stageNode; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.35) return false;
    }
    return true;
  };
  const small = new Set();
  const walker = document.createTreeWalker(stageNode, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const element = node.parentElement;
    if (!node.textContent.trim() || !shown(element) || element.closest('.confetti-layer, svg')) continue;
    let factor = 1;
    for (let n = element; n && n !== stageNode; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.scale && style.scale !== 'none') factor *= parseFloat(style.scale);
      if (style.transform !== 'none') { const matrix = new DOMMatrix(style.transform); factor *= Math.hypot(matrix.a, matrix.b); }
    }
    const rendered = parseFloat(getComputedStyle(element).fontSize) * factor;
    const uppercase = getComputedStyle(element).textTransform === 'uppercase';
    if (rendered < (uppercase ? 15.4 : 17.9)) small.add(`${rendered.toFixed(1)}px: ${node.textContent.trim().slice(0, 28)}`);
  }
  return [...small];
}

test.describe(topic, () => {
  test('each cue shows the animated stage, named by the cue\'s visual, beside its words', async ({ page }) => {
    test.setTimeout(180000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await serveAudioRanges(page, story.audio);
    await page.goto(lesson.chapter);
    const animation = player(page);
    await expect(animation.getByRole('combobox', { name: 'Code language' })).toHaveCount(0);
    for (const [sceneIndex, scene] of story.scenes.entries()) {
      for (const [index, cue] of scene.cues.entries()) {
        const label = `${scene.id}/${cue.id}`;
        await seek(page, cueTime([sceneIndex, index]));
        await expect(animation.getByRole('region', { name: 'Narration', exact: true }), label).toHaveText(cue.text);
        const screen = animation.getByRole('group', { name: cue.visual, exact: true });
        await expect(screen.locator('[data-vn-panel="animation"]'), label).toBeVisible();
        await expect(animation.locator('.nja-player > .nja-takeaway'), label).toBeVisible({ visible: !cue.prediction });
      }
    }
    expect(errors).toEqual([]);
  });

  test('the animated stage builds every scene and poses the narration\'s picture', async ({ page }) => {
    test.setTimeout(120000);
    await serveAudioRanges(page, story.audio);
    await page.goto(lesson.chapter);
    const animation = player(page);
    const panel = animation.locator('[data-vn-panel="animation"]');
    await panel.scrollIntoViewIfNeeded();
    // The stage built every scene: a misspelled word mark would have rejected it.
    await expect(panel).toHaveClass(/is-ready/, { timeout: 30000 });
    await animation.getByRole('button', { name: 'Player settings' }).click();
    await animation.getByRole('checkbox', { name: 'Animate visuals' }).uncheck();
    const stage = page.frame({ url: /video-narration/ });
    for (const [sceneIndex, scene] of story.scenes.entries()) {
      for (const [index, cue] of scene.cues.entries()) {
        const label = `${scene.id}/${cue.id}`;
        await seek(page, cueTime([sceneIndex, index]));
        await expect.poll(() => stage.evaluate(() => [...document.querySelectorAll('#stage .scene')]
          .filter(each => Number(getComputedStyle(each).opacity) > 0.9).length), label).toBeGreaterThan(0);
        const posed = await stage.evaluate(() => document.getAnimations()[0]?.currentTime / 1000);
        expect(posed, label).toBeCloseTo(restTime([sceneIndex, index]), 1);
      }
    }
  });

  test('every scene keeps the lesson\'s roadmap, marks its own part, and each part jumps to its start', async ({ page }) => {
    test.setTimeout(120000);
    await serveAudioRanges(page, story.audio);
    await page.goto(lesson.chapter);
    const animation = player(page);
    const position = animation.getByRole('slider', { name: 'Narration position' });
    // The roadmap works before playback, on the opening scene.
    const opening = animation.getByRole('list', { name: `Scenes in ${lesson.parts[0]}`, exact: true });
    await expect(opening.getByRole('button')).toHaveText(story.scenes.filter(scene => scene.part === lesson.parts[0]).map(scene => scene.outline));
    for (const part of lesson.parts) {
      const index = story.scenes.findIndex(scene => scene.part === part);
      await animation.locator('.nja-scene:visible').getByRole('button', { name: `${part}: jump to its start` }).click();
      await expect(animation.getByRole('heading', { name: story.scenes[index].title, exact: true })).toBeVisible();
      await expect.poll(async () => Number(await position.inputValue())).toBeCloseTo(timing.scenes[index].start, 0);
    }
    for (const [index, scene] of story.scenes.entries()) {
      await seek(page, timing.scenes[index].start + 0.5);
      const parts = animation.locator('.nja-scene:visible').getByRole('list', { name: lesson.parts_label });
      await expect(parts.getByRole('listitem')).toHaveText(lesson.parts);
      await expect(parts.locator('[aria-current="step"]')).toHaveText(scene.part ? [scene.part] : []);
    }
  });

  test('no cue\'s picture overlaps its words, crowds its cards, or leaves the stage', async ({ page }) => {
    test.setTimeout(180000);
    await openStage(page);
    expect(await problemsAtRest(page, stageTextProblems)).toEqual({});
    expect(await problemsAtRest(page, crowdedBoxes, US_SKIPPED)).toEqual({});
  });

  test('no words spill out of the card, tag, label, or phone they are written on', async ({ page }) => {
    test.setTimeout(120000);
    await openStage(page);
    expect(await problemsAtRest(page, textSpillProblems)).toEqual({});
  });

  test('every word on the stage is at least paragraph size', async ({ page }) => {
    test.setTimeout(120000);
    await openStage(page);
    expect(await problemsAtRest(page, smallTextProblems)).toEqual({});
  });

  for (const dark of [false, true]) {
    test(`every cue's text keeps 4.5:1 contrast on the ${dark ? 'dark' : 'light'} wall`, async ({ page }) => {
      test.setTimeout(120000);
      await openStage(page, { dark });
      expect(await problemsAtRest(page, stageContrastProblems)).toEqual({});
    });
  }

  // The notes page copies the stage once per cue, so every copy must stay a
  // valid page: the illustrations carry no text (their labels are HTML beside
  // them, where contrast is checked) and no ids or paint servers that copies
  // would duplicate.
  test('every cue\'s illustrations can be copied: no text, ids, or paint servers in the art', async ({ page }) => {
    test.setTimeout(120000);
    await openStage(page);
    const artProblems = () => [...document.querySelectorAll('#stage .usa-art')].flatMap((art) => {
      const name = [...art.classList].find(each => each !== 'usa-art');
      const marked = [...art.querySelectorAll('text, defs, [id]')].map(node => `${name}: <${node.tagName}>${node.id ? ` #${node.id}` : ''}`);
      const painted = [...art.querySelectorAll('*')]
        .filter(node => /url\(/.test(`${getComputedStyle(node).fill} ${getComputedStyle(node).stroke}`))
        .map(node => `${name}: paint server on <${node.tagName}>`);
      return [...marked, ...painted];
    });
    expect(await problemsAtRest(page, artProblems)).toEqual({});
  });

  // Switching theme after the stage is built must paint exactly the colors a
  // stage built in that theme paints. Firefox's rounded-surface repaint copies
  // colors into inline styles, so it runs here too (forced), or Chromium
  // would never exercise the path where a theme switch can leave stale colors.
  for (const [from, to] of [['light', 'dark'], ['dark', 'light']]) {
    test(`switching from ${from} to ${to} mode while watching any cue paints it like a fresh ${to} video`, async ({ browser }) => {
      test.setTimeout(240000);
      const stageIn = async (theme) => {
        const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
        const page = await context.newPage();
        await page.goto(lesson.animation.page);
        await page.evaluate(() => window.VideoNarrationStage.ready);
        await page.evaluate((dark) => {
          document.documentElement.classList.toggle('dark-mode', dark);
          window.SongRoundedSurfaces.prepare(document.getElementById('stage'), { force: true });
        }, theme === 'dark');
        return { page, context };
      };
      const setTheme = (page, theme) => page.evaluate(dark => document.documentElement.classList.toggle('dark-mode', dark), theme === 'dark');
      const poseAt = (page, time) => page.evaluate(t => window.VideoNarrationStage.seek(t), time);
      const switched = await stageIn(from);
      const fresh = await stageIn(to);
      const differing = [];
      for (const pose of restingPoses) {
        await poseAt(switched.page, pose.time);
        await setTheme(switched.page, to);
        await poseAt(fresh.page, pose.time);
        const [a, b] = await Promise.all([switched, fresh].map(({ page }) => page.evaluate(stagePaint)));
        const first = a.findIndex((paint, i) => paint !== b[i]);
        if (first >= 0) differing.push(`${pose.id}: ${a[first]} / ${b[first]}`);
        await setTheme(switched.page, from);
      }
      await Promise.all([switched, fresh].map(({ context }) => context.close()));
      expect(differing).toEqual([]);
    });
  }

  for (const speed of [1, 2]) {
    test(`narration at ${speed}x holds the final picture after speech before each check, and a section without one plays on`, async ({ page }) => {
      test.setTimeout(300000);
      await serveAudioRanges(page, story.audio);
      await page.addInitScript(() => {
        const pause = HTMLMediaElement.prototype.pause;
        window.pausedAt = null;
        HTMLMediaElement.prototype.pause = function recordPause() {
          if (window.pausedAt === null) {
            window.pausedAt = this.currentTime;
            window.pausedWall = performance.now();
          }
          return pause.call(this);
        };
      });
      await page.goto(lesson.chapter);
      const animation = player(page);
      // Load the audio before selecting a speed; loading resets the media rate.
      await seek(page, timing.scenes[0].cues.at(-1).speech_end - 0.5);
      await animation.getByRole('button', { name: 'Player settings' }).click();
      await animation.getByRole('combobox', { name: 'Speed', exact: true }).selectOption(String(speed));
      // Predictions are a separate hold; this test is about the checks.
      await animation.getByRole('checkbox', { name: /predict/i }).uncheck();
      await animation.getByRole('button', { name: 'Player settings' }).click();
      for (const [index, scene] of story.scenes.entries()) {
        const end = timing.scenes[index].end;
        const speechEnd = timing.scenes[index].cues.at(-1).speech_end;
        await seek(page, speechEnd - 0.5);
        await page.evaluate(() => { window.pausedAt = null; window.pausedWall = null; });
        await animation.getByRole('button', { name: 'Play narration' }).click();
        await expect(animation.locator('audio')).toHaveJSProperty('playbackRate', speed);
        const questions = questionsOf(scene.id);
        if (!questions.length) {
          // No check: the next section starts and keeps playing.
          await expect(animation.getByRole('heading', { name: story.scenes[index + 1].title, exact: true })).toBeVisible();
          await animation.getByRole('button', { name: 'Pause narration' }).click();
          continue;
        }
        const kind = questions.length > 1 ? 'Summary quiz' : 'Knowledge check';
        const quiz = animation.getByRole('region', { name: `${index + 1}. ${scene.label} — ${kind}`, exact: true });
        // The audio stops in the silence right after the last word: audio that a
        // device has already buffered plays on after a pause, so a stop near the
        // boundary would let the next section's first syllable out.
        await expect.poll(() => page.evaluate(() => window.pausedAt), { intervals: [50, 100] }).not.toBeNull();
        const pausedAt = await page.evaluate(() => window.pausedAt);
        expect(pausedAt - speechEnd, `${scene.id}: stops right after the last word`).toBeLessThan(0.6);
        expect(end - pausedAt, `${scene.id}: leaves the silence before the next section unplayed`).toBeGreaterThan(1.5);
        // The finished picture holds through the viewing pause before the check covers it.
        await expect(animation.getByRole('group', { name: scene.cues.at(-1).visual, exact: true })).toBeVisible();
        await expect(quiz).toBeVisible();
        const heldFor = await page.evaluate(() => (performance.now() - window.pausedWall) / 1000);
        expect(pausedAt - speechEnd + heldFor * speed, `${scene.id}: time to inspect the picture after the last word`).toBeGreaterThanOrEqual(2);
        await expect(animation.locator('audio')).toHaveJSProperty('paused', true);
        for (const question of questions) {
          await expect(quiz.getByText(question.question.trim(), { exact: true })).toBeVisible();
          await quiz.getByRole('radio').filter({ hasText: String(question.options[question.correct_index]).trim() }).click();
          await expect(quiz.getByText(question.explanation.trim(), { exact: true })).toBeVisible();
          if (question !== questions.at(-1)) await quiz.getByRole('button', { name: /^Next/ }).click();
        }
        if (questions.length > 1) await quiz.getByRole('button', { name: 'See Results' }).click();
        // The last check hands over to the chapter's song, Invest in Your Stories.
        const last = index + 1 === story.scenes.length;
        await quiz.getByRole('button', { name: last ? 'Continue to song' : 'Continue narration' }).click();
        await expect(quiz).toBeHidden();
        if (last) await expect(animation.getByTitle(/^Invest in Your Stories.*interactive music player$/)).toBeVisible();
        if (!last) {
          await animation.getByRole('button', { name: 'Pause narration' }).click();
          await expect(animation.getByRole('heading', { name: story.scenes[index + 1].title, exact: true })).toBeVisible();
        }
      }
    });
  }

  for (const dark of [false, true]) {
    test(`player and quiz are readable and accessible in ${dark ? 'dark' : 'light'} mode, including mobile`, async ({ page }, testInfo) => {
      test.setTimeout(120000);
      const include = `#${topic}-video .nja-player`;
      await page.setViewportSize({ width: 1500, height: 1000 });
      await serveAudioRanges(page, story.audio);
      await page.goto(lesson.chapter);
      await setSiteTheme(page, dark);
      const animation = player(page);
      for (const [sceneId, cueId] of CHECKPOINTS) {
        await seek(page, cueTime(cueIndex(sceneId, cueId)));
        await a11yCheckpoint(page, `${topic} ${sceneId}/${cueId} ${dark ? 'dark' : 'light'}`, { include, feature: 'user-stories-narration' });
        await animation.locator('.nja-player').screenshot({ path: testInfo.outputPath(`${sceneId}-${cueId}.png`) });
      }
      await page.setViewportSize({ width: 320, height: 850 });
      for (const [sceneId, cueId] of MOBILE) {
        await seek(page, cueTime(cueIndex(sceneId, cueId)));
        await expect.poll(() => animation.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
        await a11yCheckpoint(page, `${topic} mobile ${sceneId}/${cueId}`, { include, feature: 'user-stories-narration' });
      }
      // The knowledge check of the scene on screen, answered wrongly.
      await animation.getByRole('button', { name: 'Player settings' }).click();
      await animation.getByRole('button', { name: 'Knowledge check', exact: true }).click();
      const question = questionsOf(MOBILE.at(-1)[0])[0];
      const wrong = Number(Object.keys(question.option_feedback)[0]);
      await animation.getByRole('region', { name: /— (Knowledge check|Summary quiz)$/ }).getByRole('radio').filter({ hasText: question.options[wrong] }).click();
      await expect(animation.getByText(question.option_feedback[wrong].trim(), { exact: true })).toBeVisible();
      await a11yCheckpoint(page, `${topic} mobile incorrect answer`, { include, feature: 'user-stories-narration' });
    });
  }

  test('reading and print views include every step, picture description, and question without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const questions = story.scenes.reduce((count, scene) => count + questionsOf(scene.id).length, 0);
    for (const view of ['read', 'print']) {
      await page.goto(`${lesson.views}/${view}/`);
      await expect(page.locator('audio')).toHaveCount(0);
      await expect(page.locator('iframe')).toHaveCount(0);
      await expect(page.locator('.np-reading-step')).toHaveCount(story.scenes.reduce((count, scene) => count + scene.cues.length, 0));
      for (const scene of story.scenes) {
        for (const [index, cue] of scene.cues.entries()) {
          const step = page.locator(`[data-reading-scene="${scene.id}"][data-reading-cue="${index}"]`);
          await expect(step.getByText(cue.text, { exact: true })).toBeVisible();
          await expect(step.locator('.vn-animation-description')).toContainText(cue.visual);
        }
      }
      await expect(page.locator('.np-print-question')).toHaveCount(questions);
    }
    await context.close();
  });
});

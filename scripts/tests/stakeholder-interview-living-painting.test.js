const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const root = path.join(__dirname, '..', '..');
const engine = '../../js/stakeholder-interview/living-painting';
const [paintingWidth, paintingHeight] = [3840, 2160];

/** Where a painting pixel lands in a box, as a fraction of the box from its top left corner. */
function placed([scaleX, scaleY, offsetX, offsetY], x, y) {
  return [(x * scaleX + offsetX + 1) / 2, (1 - (y * scaleY + offsetY)) / 2];
}

for (const [shape, width, height] of [['wide', 1728, 743], ['tall', 390, 420], ['16:9', 1280, 720]]) {
  test(`a living painting is framed like its still in a ${shape} box: it covers the box around the same focal point`, async () => {
    const { coverView } = await import(`${engine}/stage.mjs`);
    const focus = [.54, .14];
    const view = coverView(width, height, focus);

    const focal = placed(view, paintingWidth * focus[0], paintingHeight * focus[1]);
    assert.ok(Math.hypot(focal[0] - focus[0], focal[1] - focus[1]) < 1e-9, 'the focal point keeps its place, as object-position does');
    const [left, top] = placed(view, 0, 0);
    const [right, bottom] = placed(view, paintingWidth, paintingHeight);
    assert.ok(left <= 1e-9 && top <= 1e-9 && right >= 1 - 1e-9 && bottom >= 1 - 1e-9, 'no part of the box stays empty');
    const pixelWidth = (right - left) * width / paintingWidth;
    const pixelHeight = (bottom - top) * height / paintingHeight;
    assert.ok(Math.abs(pixelWidth - pixelHeight) < 1e-9, 'the painting is not stretched');
    assert.ok(Math.abs(Math.min(right - left, bottom - top) - 1) < 1e-9, 'and not enlarged more than needed');
  });
}

/** What the pace says frame by frame, on a machine where frames take this many milliseconds with and without the picture. */
async function watchPace({ drawing, resting, frames }) {
  const { createPace } = await import(`${engine}/pace.mjs`);
  const pace = createPace();
  const answers = ['draw'];
  for (let i = 0; i < frames && answers.at(-1) !== 'lighten'; i++) {
    const milliseconds = answers.at(-1) === 'rest' ? resting : drawing;
    answers.push(pace.next(typeof milliseconds === 'function' ? milliseconds(i) : milliseconds));
  }
  return answers;
}

test('a picture that runs smoothly is never interrupted, not even by one long stall', async () => {
  const answers = await watchPace({ drawing: i => i === 500 ? 2500 : 16.7, resting: 16.7, frames: 3000 });
  assert.deepEqual([...new Set(answers)], ['draw']);
});

test('a picture that is too much for the machine is made lighter within a few seconds', async () => {
  const answers = await watchPace({ drawing: 80, resting: 17, frames: 200 });
  assert.equal(answers.at(-1), 'lighten');
});

test('a computer that is busy with something else keeps its living picture, almost without a pause', async () => {
  const answers = await watchPace({ drawing: 80, resting: 72, frames: 3000 });
  assert.ok(!answers.includes('lighten'), 'the picture is not to blame');
  assert.ok(answers.filter(answer => answer === 'rest').length < answers.length * .04, 'and it rarely holds still to find out');
});

test('the relay begins in its painted pose, with every part on its own pixels', async () => {
  const { createCraftParts, relayPose, view } = await import(`${engine}/scenes/orbital-relay/rig.mjs`);
  const { drift, ...angles } = relayPose(0);
  for (const [joint, angle] of Object.entries({ ...angles, driftX: drift[0], driftY: drift[1] })) {
    assert.ok(Math.abs(angle) < 1e-12, `${joint} is at rest`);
  }
  const strayed = createCraftParts().flatMap(({ name, points }) => points.filter(({ x, y, z }) => {
    const [seenX, seenY] = view.look(view.lift(x, y, z));
    return Math.hypot(seenX - x, seenY - y) > 1e-6;
  }).map(() => name));
  assert.deepEqual(strayed, []);
});

test('the relay turns without a jump, however long someone watches', async () => {
  const { relayPose } = await import(`${engine}/scenes/orbital-relay/rig.mjs`);
  const degree = Math.PI / 180;
  const fps = 30;
  let before = relayPose(0);
  for (let i = 1; i < 240 * fps; i++) {
    const now = relayPose(i / fps);
    for (const joint of ['sun', 'open', 'swing', 'antenna', 'yaw', 'pitch', 'roll']) {
      assert.ok(Math.abs(now[joint] - before[joint]) < .2 * degree, `${joint} jumps at ${(i / fps).toFixed(1)} s`);
    }
    before = now;
  }
});

test('indoor plants start as painted, soon lean where one can see it, take seconds to do so, and never freeze for long', async () => {
  const { draught } = await import(`${engine}/draught.mjs`);
  const perSecond = 20, leaves = 40;
  let seenLeaning = 0;
  for (let leaf = 0; leaf < leaves; leaf++) {
    const at = [90 * leaf, 300 + 45 * leaf];
    let before = draught(0, at, leaf), most = 0, held = before, heldSince = 0;
    assert.equal(before, 0);
    for (let i = 1; i <= 60 * perSecond; i++) {
      const now = draught(i / perSecond, at, leaf);
      assert.ok(now >= 0 && now <= 1);
      assert.ok(Math.abs(now - before) * perSecond < .5, `leaf ${leaf} needs seconds, not moments, to lean at ${i / perSecond} s`);
      if (i <= 20 * perSecond) most = Math.max(most, now);
      if (Math.abs(now - held) > .03) [held, heldSince] = [now, i];
      assert.ok(i - heldSince < 7 * perSecond, `leaf ${leaf} has stood still for 7 s at ${i / perSecond} s`);
      before = now;
    }
    if (most > .5) seenLeaning++;
  }
  assert.ok(seenLeaning > .75 * leaves, `${seenLeaning} of ${leaves} leaves lean clearly within one shot`);
});

test('a picture seen through the camera lies where the stylesheet would have moved its box', async () => {
  const { eased, throughCamera } = await import(`${engine}/camera.mjs`);
  assert.ok(Math.abs(eased(0)) < 1e-6 && Math.abs(eased(1) - 1) < 1e-6 && Math.abs(eased(.5) - .5) < 1e-6);
  const [width, height] = [1600, 900];
  const still = [2 / 3840, -2 / 2160, -1, 1];
  const pose = { zoom: 1.2, centreX: .5, centreY: .77, x: -12, y: 31.25 };
  const [scaleX, scaleY, left, top] = throughCamera(still, pose, width, height);
  for (const [paintX, paintY] of [[0, 0], [3840, 2160], [900, 1500]]) {
    // CSS: scale about the origin, then translate.
    const cssX = pose.centreX * width + pose.zoom * (paintX / 2.4 - pose.centreX * width) + pose.x;
    const cssY = pose.centreY * height + pose.zoom * (paintY / 2.4 - pose.centreY * height) + pose.y;
    assert.ok(Math.abs((paintX * scaleX + left + 1) / 2 * width - cssX) < 1e-6);
    assert.ok(Math.abs((1 - paintY * scaleY - top) / 2 * height - cssY) < 1e-6);
  }
});

test('both solar arrays turn the same way, as panels that follow one sun do', async () => {
  const { createCraftParts, facing, relayPose } = await import(`${engine}/scenes/orbital-relay/rig.mjs`);
  const arrays = ['left', 'right'].map(side => createCraftParts().find(({ name, joint }) => name === 'panel' && joint === side));
  const between = sun => Math.acos(facing(arrays[0], sun).reduce((sum, value, i) => sum + value * facing(arrays[1], sun)[i], 0)) * 180 / Math.PI;
  const { sun } = relayPose(20);
  for (const array of arrays) {
    const [before, after] = [facing(array, 0), facing(array, sun)];
    const turned = Math.acos(before.reduce((sum, value, i) => sum + value * after[i], 0)) * 180 / Math.PI;
    assert.ok(turned > 4, `the ${array.joint} array has visibly turned after 20 s`);
  }
  assert.ok(Math.abs(between(sun) - between(0)) < 3, 'the arrays stay as parallel as they were painted');
});

test('Mars rolls on in one direction and never past the ground that was painted', async () => {
  const { orbitAngle } = await import(`${engine}/scenes/orbital-relay/scene.mjs`);
  let before = orbitAngle(0);
  assert.equal(before, 0);
  for (let second = 1; second <= 60; second++) {
    const now = orbitAngle(second);
    assert.ok(now > before, `the ground still moves at ${second} s`);
    before = now;
  }
  // Beyond about 3.5 degrees the nearest ground would have to come from behind the painted horizon.
  assert.ok(orbitAngle(3600) < 3.5 * Math.PI / 180);
});

test('every shot of the Mars briefing has a complete living painting that loads quickly', async () => {
  const scenario = yaml.load(fs.readFileSync(path.join(root, '_data/stakeholder_interviews/mars-friends.yml'), 'utf8'));
  for (const { artwork } of scenario.opening.beats) {
    const name = path.basename(artwork);
    const scene = await import(`${engine}/scenes/${name}/scene.mjs`);
    const files = Object.values({ ...scene.images, ...scene.data }).map(({ file }) => path.join(root, 'assets/stakeholder-interviews/scenes/living', name, file));
    assert.deepEqual(files.filter(file => !fs.existsSync(file)), [], `${name} is missing files`);
    const kilobytes = files.reduce((sum, file) => sum + fs.statSync(file).size, 0) / 1024;
    // A scene with sculpted people may cost more: they replace what would otherwise have to be painted for every view.
    assert.ok(kilobytes < (scene.data ? 1800 : 800), `${name} loads ${Math.round(kilobytes)} KB on top of its painting`);
    for (const [left, top, width, height] of scene.retouch ?? []) {
      assert.ok(left >= 0 && top >= 0 && left + width <= paintingWidth && top + height <= paintingHeight, `${name} corrects a place outside the painting`);
    }
  }
});

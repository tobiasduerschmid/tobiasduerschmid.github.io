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

test('the residents push their loads as people do: at a natural tempo, on a straight leg, leaning forward', async () => {
  const people = `${engine}/scenes/residents-cooperative/people`;
  const [{ createGait }, { createWay }, { armOf, walkerPose }, { nearWoman }, { farWoman }] =
    await Promise.all(['gait', 'floor', 'pose', 'near', 'far'].map(name => import(`${people}/${name}.mjs`)));
  const minus = (a, b) => a.map((value, i) => value - b[i]);
  for (const { walk, trolley: { wheelbase }, build } of [nearWoman, farWoman]) {
    const stepsAMinute = 60 * walk.speed / walk.stride.level;
    assert.ok(stepsAMinute > 72 && stepsAMinute < 125, `${stepsAMinute.toFixed(0)} steps a minute`);

    const way = createWay(walk.places);
    const gait = createGait({ ...walk, end: way.length, hipHeight: build.hipHeight, strideAt: () => walk.stride.level });
    const plan = { way, gait, wheelbase, build: { ...build, arm: armOf(build) } };
    // Bend of the right knee, and whether the foot is in the air, all along one stride.
    const stride = [];
    for (let rolled = 2; rolled < 2 + 4.2 * walk.stride.level; rolled += .01) {
      const joints = walkerPose(plan, rolled);
      const [thigh, shin] = ['hipR', 'ankleR'].map(end => minus(joints[end], joints.kneeR));
      const cosine = thigh.reduce((sum, value, i) => sum + value * shin[i], 0) / Math.hypot(...thigh) / Math.hypot(...shin);
      stride.push({ bend: 180 - Math.acos(cosine) * 180 / Math.PI, flies: joints.footR.up > 0 });
      // Her neck is ahead of her hips on the way to the handle.
      const push = minus(joints.handR, joints.seat), trunk = minus(joints.neck, joints.seat);
      assert.ok(push[0] * trunk[0] + push[2] * trunk[2] > 0, `leans back after ${rolled.toFixed(2)} m`);
    }
    // Measured walking: the knee is nearly straight as the foot lands, gives by 10 to 20 degrees under the weight,
    // straightens as the body passes over it, and bends by about 60 degrees as the leg swings through.
    const lands = stride.findIndex(({ flies }, i) => i > 0 && !flies && stride[i - 1].flies);
    const leaves = stride.findIndex(({ flies }, i) => i > lands && flies);
    const again = stride.findIndex(({ flies }, i) => i > leaves && !flies);
    const bends = (from, to) => stride.slice(from, to).map(({ bend }) => bend);
    const stands = leaves - lands, share = stands / (again - lands);
    assert.ok(share > .57 && share < .67, `the foot stands for ${(100 * share).toFixed(0)} % of the stride`);
    assert.ok(stride[lands].bend < 12, `lands with a knee bent by ${stride[lands].bend.toFixed(0)} degrees`);
    const gives = Math.max(...bends(lands, lands + Math.round(stands * .4)));
    assert.ok(gives > 10 && gives < 25, `gives by ${gives.toFixed(0)} degrees`);
    assert.ok(Math.min(...bends(lands + Math.round(stands * .4), leaves)) < 12, 'stands on a straight leg');
    const swings = Math.max(...bends(leaves, again));
    assert.ok(swings > 52 && swings < 70, `swings through with ${swings.toFixed(0)} degrees`);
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
    const files = Object.values(scene.images).map(({ file }) => path.join(root, 'assets/stakeholder-interviews/scenes/living', name, file));
    assert.deepEqual(files.filter(file => !fs.existsSync(file)), [], `${name} is missing images`);
    const kilobytes = files.reduce((sum, file) => sum + fs.statSync(file).size, 0) / 1024;
    assert.ok(kilobytes < 800, `${name} loads ${Math.round(kilobytes)} KB on top of its painting`);
    for (const [left, top, width, height] of scene.retouch ?? []) {
      assert.ok(left >= 0 && top >= 0 && left + width <= paintingWidth && top + height <= paintingHeight, `${name} corrects a place outside the painting`);
    }
  }
});

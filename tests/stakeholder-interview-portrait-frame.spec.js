// @ts-check
const { test, expect } = require('@playwright/test');
const { enterInterview, portraitArtwork } = require('./helpers/stakeholder-interview');

// The portrait is drawn in its own frame over the scene. An arm swung out
// in a gesture must be cut only by the scene's edge, never by that frame's
// edge in the middle of the scenery. The oracle is the painted figure: the
// frame's pixels with a stand-in figure shown, against the same pixels with
// it hidden, through every gesture a close-up can make.
test.use({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });

async function marsPortrait(page) {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const head = portraitArtwork(page).getByTestId('song-hero-head');
  await expect(head).toBeVisible();
  await page.getByLabel('Read dialogue aloud').uncheck();
  return selectMarsPortrait(page, 'Noor');
}

async function selectMarsPortrait(page, speaker) {
  // Keep the next real figure so the test can pose both arms synchronously
  // without relying on any particular line of dialogue or playback speed.
  const portrait = await page.evaluateHandle(() => {
    const cast = window.OperaCast, build = cast.buildFigure;
    const next = {};
    cast.buildFigure = (...args) => {
      cast.buildFigure = build;
      next.actor = build(...args);
      return next.actor;
    };
    return next;
  });
  await page.getByRole('button', {name:new RegExp('^' + speaker + ' ')}).click();
  await expect(page.locator('[data-stage-name]')).toHaveText(speaker);
  return portrait;
}

test('an extended Mars hand is about four fifths as long as the head is tall', async ({page}) => {
  const {scenario, cast} = await (await page.request.get('/SEBook/interviews/mars-friends/scenario.json')).json();
  const first = await marsPortrait(page);
  for (const speaker of ['Noor','Val','Ari']) {
    const portrait = speaker === 'Noor' ? first : await selectMarsPortrait(page, speaker);
    const head = portraitArtwork(page).getByTestId('song-hero-head');
    await expect(head.locator('[clip-path] > [data-hero-eye-surface]')).toHaveCount(2);
    // The eyes sit halfway down a head. The painting's own landmarks give the head's
    // height on screen from the distance between the eyes and the lips.
    const face = cast[scenario.stakeholders.find(person => person.name === speaker).character].portrait;
    const eyesToMouth = await head.evaluate(svg => {
      const middle = node => { const box = node.getBoundingClientRect(); return box.top + box.height / 2; };
      const eyes = Array.from(svg.querySelectorAll('[clip-path] > [data-hero-eye-surface]'), middle);
      return middle(svg.querySelector('.song-hero-expression-seam')) - (eyes[0] + eyes[1]) / 2;
    });
    const headHeight = eyesToMouth * 2 * (face.chin - face.eyeline) / (face.mouthline - face.eyeline);
    const lengths = await portrait.evaluate(({actor}) => {
      const {REST} = window.OperaCast;
      const samples = [];
      // Upright fingers let us read the visible tip directly, including
      // the hand's own scale but excluding its shadows and cuff.
      for (const shape of ['open','flat','point']) {
        actor.pose({...REST, left:[38,180], right:[38,180], leftHand:0, rightHand:0,
          leftGrip:0, rightGrip:0, leftRoll:1, rightRoll:1, leftCount:4,
          leftShape:shape, rightShape:shape}, 0, 0, 0);
        for (const side of ['left','right']) {
          const {hand} = actor.arms[side];
          const skin = [...hand.querySelectorAll('.oc-skin')].map(path => path.getBoundingClientRect());
          const tip = Math.min(...skin.filter(box => box.width).map(box => box.top));
          samples.push({side, shape, length:hand.getScreenCTM().f - tip});
        }
      }
      return samples;
    });
    for (const {side, shape, length} of lengths) {
      // A hand is about 19 cm from wrist to fingertip on a head of about 23 cm.
      const label = [speaker,side,shape].join(' ');
      expect(length / headHeight, label).toBeGreaterThan(.68);
      expect(length / headHeight, label).toBeLessThan(.92);
    }
  }
});

test('each painted speaker keeps the neck seated in the collar as the head nods and tilts, and breathes under the shirt', async ({page}) => {
  const first = await marsPortrait(page);
  for (const speaker of ['Noor','Val','Ari']) {
    const portrait = speaker === 'Noor' ? first : await selectMarsPortrait(page, speaker);
    await expect(portraitArtwork(page).locator('[data-portrait-neck]')).toBeAttached();
    const poses = await portrait.evaluate(({actor}) => {
      const {REST} = window.OperaCast;
      const art = actor.arms.left.hand.ownerDocument;
      const box = selector => {
        const {left, top, width, height} = art.querySelector(selector).getBoundingClientRect();
        return {left, top, width, height};
      };
      return [{}, {nod:1.6, tilt:3}, {nod:-1.2, tilt:-3}, {breath:-1}, {breath:1}].map(change => {
        actor.pose({...REST, ...change}, 0, 0, 0);
        return {neck:box('[data-portrait-neck]'), eyes:box('[data-hero-slot="eye-shape"]'), shirt:box('.oc-top-layer')};
      });
    });
    const [rest, down, up, exhaled, inhaled] = poses;
    for (const [label, pose] of [['nodding down', down], ['lifting the chin', up]]) {
      expect(Math.abs(pose.eyes.top - rest.eyes.top), speaker + ' moves the head ' + label).toBeGreaterThan(1);
      for (const side of ['left', 'top', 'width', 'height']) {
        expect(pose.neck[side], speaker + ' keeps the neck ' + side + ' ' + label).toBeCloseTo(rest.neck[side], 1);
      }
    }
    expect(inhaled.shirt.width, speaker + ' fills the shirt on a breath in').toBeGreaterThan(exhaled.shirt.width + .5);
  }
});

test('both hands match the painted cheeks and catch light from the scene’s bright side', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const first = await marsPortrait(page);
  const frame = page.getByTitle('Stakeholder portrait', {exact: true});
  for (const speaker of ['Noor', 'Val', 'Ari']) {
    const portrait = speaker === 'Noor' ? first : await selectMarsPortrait(page, speaker);
    const head = portraitArtwork(page).getByTestId('song-hero-head');
    await expect(head.locator('[clip-path] > [data-hero-eye-surface]')).toHaveCount(2);
    await expect(head.locator('[data-portrait-lines]')).toBeAttached();
    // Hold both hands upright. Compare the backs to the cheeks, leaving
    // the naturally paler palms, the nail plates and the cuffs out of it.
    await portrait.evaluate(({actor}) => actor.pose({...window.OperaCast.REST,
      left:[28,-169], right:[28,-169], leftHand:11, rightHand:11, leftLift:.94, rightLift:.94,
      leftGrip:.15, rightGrip:.15, leftRoll:1, rightRoll:1, leftShape:'flat', rightShape:'flat',
    }, 0, 0, 0));
    const png = await frame.screenshot({scale:'css'});
    const {cheeks, hands} = await frame.evaluate(readSkin, png.toString('base64'));
    // The station window is on the left. The habitat sun and kitchen lamp
    // are on the right. Mirroring an arm must not mirror the room.
    const towardLight = speaker === 'Val' ? -1 : 1;
    for (const side of ['left','right']) {
      expect(towardLight * hands[side].across, speaker + ' ' + side + ' light direction').toBeGreaterThan(5);
    }
    for (const [part, skin] of Object.entries(hands)) {
      const label = speaker + ' ' + part;
      // Allow different angles to the light, but reject a flat fill or a
      // hand whose highlights barely reach the face's midtones.
      for (const channel of ['r','g','b']) {
        expect(Math.abs(skin[channel] - cheeks[channel]), label + ' ' + channel).toBeLessThan(25);
      }
      // Seen as the eye sees lightness, a hand is the same skin as its face, on dark skin too.
      expect(Math.abs(lightness(skin) / lightness(cheeks) - 1), label + ' lightness').toBeLessThan(.1);
      expect(skin.light, label + ' highlights').toBeGreaterThan(cheeks.light - 19);
      expect(skin.light - skin.dark, label + ' contrast').toBeGreaterThan(.5 * (cheeks.light - cheeks.dark));
    }
  }
});

test('each speaker’s clothing catches the scene’s light on the side it comes from', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const first = await marsPortrait(page);
  const frame = page.getByTitle('Stakeholder portrait', {exact: true});
  for (const speaker of ['Noor', 'Val', 'Ari']) {
    const portrait = speaker === 'Noor' ? first : await selectMarsPortrait(page, speaker);
    await expect(portraitArtwork(page).getByTestId('song-hero-head').locator('[data-portrait-lines]')).toBeAttached();
    // Both arms hang at rest, mirror images of each other: only the light falls on them differently.
    await portrait.evaluate(({actor}) => actor.pose(window.OperaCast.REST, 0, 0, 0));
    const png = await frame.screenshot({scale:'css'});
    const sleeves = await frame.evaluate(readSleeves, png.toString('base64'));
    // As for the hands: the station window is on the left, the habitat sun and kitchen lamp on the right.
    const [lit, far] = speaker === 'Val' ? ['left', 'right'] : ['right', 'left'];
    expect(sleeves[lit] - sleeves[far], speaker + ' sleeve edge towards the light').toBeGreaterThan(SLEEVE_EDGE_CONTRAST);
  }
});

// Light every rig with a colour no cloth, skin or scenery here has, from one side and then the other.
for (const [lit, far, offset] of [['right', 'left', 1.4], ['left', 'right', -1.4]]) {
  test(`a flight jacket’s shoulder takes the colour of a light from the ${lit}`, async ({page}) => {
    await page.route('**/SEBook/interviews/mars-friends/scenario.json', async route => {
      const response = await route.fetch();
      const built = await response.json();
      for (const rig of Object.values(built.lighting)) if (rig.rim) rig.rim = {...rig.rim, color:'#00ff00', offset};
      await route.fulfill({response, json:built});
    });
    const portrait = await marsPortrait(page);
    await expect(portraitArtwork(page).getByTestId('song-hero-head').locator('[data-portrait-lines]')).toBeAttached();
    await portrait.evaluate(({actor}) => actor.pose(window.OperaCast.REST, 0, 0, 0));
    const frame = page.getByTitle('Stakeholder portrait', {exact: true});
    const png = await frame.screenshot({scale:'css'});
    const green = await frame.evaluate(readShoulders, png.toString('base64'));
    expect(green[lit] - green[far], 'Noor’s ' + lit + ' shoulder').toBeGreaterThan(SHOULDER_TINT);
  });
}

test('a hand takes the face’s middle tone, not the sheen on a cheekbone, and darker skin gets darker highlights', async ({page}) => {
  await page.goto('/SEBook/interviews/mars-friends/');
  const read = await page.evaluate(async () => {
    const {skinTones} = await import('/js/stakeholder-interview/portrait-skin.mjs');
    // A plain painted face: skin of one colour, with or without a bright sheen across the
    // cheekbones, from a third to half of the way from the eyes down to the mouth.
    const map = {width:200, height:200, eyes:70, mouth:130, pupils:[70, 130], cheeks:[45, 155]};
    const face = (skin, sheen) => {
      const canvas = Object.assign(document.createElement('canvas'), {width:200, height:200});
      const context = canvas.getContext('2d');
      context.fillStyle = skin;
      context.fillRect(0, 0, 200, 200);
      if (sheen) {
        context.fillStyle = sheen;
        for (const x of map.pupils) context.fillRect(x - 14, 88, 28, 12);
      }
      return skinTones(canvas, map);
    };
    return {plain:face('#7a4a32'), sheen:face('#7a4a32', '#d8a888'), light:face('#d8a07f')};
  });
  const lightnessOf = hex => lightness({r:parseInt(hex.slice(1, 3), 16), g:parseInt(hex.slice(3, 5), 16), b:parseInt(hex.slice(5, 7), 16)});
  expect(Math.abs(lightnessOf(read.sheen.tone) - lightnessOf(read.plain.tone)), 'the sheen leaves the skin colour alone').toBeLessThan(1);
  expect(lightnessOf(read.sheen.light), 'and shows in the highlights').toBeGreaterThan(lightnessOf(read.plain.light) + 5);
  // The same light on darker skin: the rim stays relatively darker, not the same near-white.
  expect(lightnessOf(read.plain.rim) / lightnessOf(read.light.rim), 'a darker rim on darker skin').toBeLessThan(.9);
});

/** CIE lightness (0 to 100) of a mean sRGB colour. */
function lightness({r, g, b}) {
  const linear = v => { const u = v / 255; return u <= .04045 ? u / 12.92 : ((u + .055) / 1.055) ** 2.4; };
  const y = .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
  return y > .008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

// How much brighter, in 0–255 lightness, the outer edge of the sleeve facing the light is than
// the same place on the other sleeve: plainly visible, not a rounding difference.
const SLEEVE_EDGE_CONTRAST = 15;

/** The mean brightness of each upper sleeve's outer edge at rest, at mirrored places, from a picture of the frame. */
async function readSleeves(iframe, png) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), {width:iframe.clientWidth, height:iframe.clientHeight});
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const doc = iframe.contentDocument;
  const sleeves = {};
  for (const side of ['left', 'right']) {
    // Each arm is drawn as the picture's right arm and mirrored onto the left, so one
    // point in the arm's own frame falls at mirrored places on the two sleeves: here just
    // inside the outer edge, between the shoulder and the elbow.
    const m = doc.querySelector(`[data-testid="oc-arm-${side}"]`).getScreenCTM();
    const unit = Math.hypot(m.a, m.b);
    const at = new DOMPoint(114.6, 124).matrixTransform(m);
    const [w, h] = [Math.max(1, Math.round(1.2 * unit)), Math.round(8 * unit)];
    const {data} = context.getImageData(Math.round(at.x - w / 2), Math.round(at.y - h / 2), w, h);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
    sleeves[side] = sum / (data.length / 4);
  }
  return sleeves;
}

// How much more green, over the mean of red and blue, a vivid green light leaves on the top of
// the shoulder facing it than on the other.
const SHOULDER_TINT = 10;

/** The strongest green over the mean of red and blue along each shoulder's top edge, at mirrored places. */
async function readShoulders(iframe, png) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), {width:iframe.clientWidth, height:iframe.clientHeight});
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // The body's own frame, in which the two shoulders are mirror images about x 80.
  const m = iframe.contentDocument.querySelector('.oc-top-layer').getScreenCTM();
  const green = {};
  for (const [side, x] of [['left', 64], ['right', 96]]) {
    let strongest = -Infinity;
    // Down across the edge, from the room above the shoulder into the cloth.
    for (let y = 78; y <= 88; y += .25) {
      const at = new DOMPoint(x, y).matrixTransform(m);
      const {data} = context.getImageData(Math.round(at.x) - 2, Math.round(at.y), 5, 1);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i + 1] - (data[i] + data[i + 2]) / 2;
      strongest = Math.max(strongest, sum / 5);
    }
    green[side] = strongest;
  }
  return green;
}

async function readSkin(iframe, png) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  // The scene can zoom its portrait. Sample in the iframe's own coordinates.
  const canvas = Object.assign(document.createElement('canvas'), {width:iframe.clientWidth, height:iframe.clientHeight});
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const patch = (x,y,w,h) => {
    const {data} = context.getImageData(Math.round(x-w/2), Math.round(y-h/2), Math.round(w), Math.round(h));
    const pixels = [];
    for (let i=0; i<data.length; i+=4) pixels.push([data[i], data[i+1], data[i+2]]);
    return pixels;
  };
  function range(pixels) {
    const mean = i => pixels.reduce((sum,p) => sum+p[i], 0) / pixels.length;
    const values = pixels.map(brightness).sort((a,b) => a-b);
    return {r:mean(0), g:mean(1), b:mean(2), dark:values[Math.floor(.1*values.length)], light:values[Math.floor(.9*values.length)]};
  }
  function brightness([r,g,b]) { return .2126*r + .7152*g + .0722*b; }
  const doc = iframe.contentDocument;
  const eyes = [...doc.querySelectorAll('[clip-path] > [data-hero-eye-surface]')].map(el => el.getBoundingClientRect()).sort((a,b) => a.x-b.x);
  const span = Math.abs(eyes[1].x - eyes[0].x);
  const cheeks = range(eyes.flatMap((eye,i) => patch(eye.x + eye.width/2 + (i ? .1 : -.1)*span,
    eye.y + eye.height/2 + .52*span, .48*span, .45*span)));
  const hands = {};
  for (const side of ['left', 'right']) {
    const hand = doc.querySelector(`[data-testid="oc-arm-${side}"] [data-testid="oc-hand"]`);
    const m = hand.getScreenCTM();
    // The wrist is the origin. The middle finger lies just off its axis.
    const unit = Math.hypot(m.a, m.b);
    hands[side] = range(patch(m.e, m.f-7*unit, 7.5*unit, 8*unit));
    const flank = sign => {
      const pixels = patch(m.e + sign*3.3*unit, m.f-7*unit, 1.5*unit, 4*unit);
      return pixels.reduce((sum, rgb) => sum + brightness(rgb), 0) / pixels.length;
    };
    hands[side].across = flank(1) - flank(-1);
    hands[side+' middle finger'] = range(patch(m.e-m.a, m.f-17.5*unit, 1.6*unit, 6*unit));
  }
  return {cheeks, hands};
}

test('reaching forward shortens each sleeve to the wrist without shrinking the hand', async ({ page }) => {
  const portrait = await marsPortrait(page);
  const depth = .35;
  // The forearm passes in front of the upper sleeve on the way to a raised finger.
  // The cloth at that bend must never push the wrist off its projected path.
  for (const angle of [90, -145, -170]) {
    const samples = await portrait.evaluate(measureForearms, { depth, angle });
    for (const {side, frames} of samples) {
      const [flat, forward, reset] = frames;
      const label = side + ' at ' + angle + '°';
      expect(forward.length, label + ' projected elbow to wrist').toBeCloseTo(flat.length * (1-depth), 1);
      expect(forward.width, label + ' hand width').toBeCloseTo(flat.width, 1);
      expect(forward.height, label + ' hand height').toBeCloseTo(flat.height, 1);
      expect(forward.joined, label + ' sleeve ends under the cuff').toBe(true);
      expect(reset, label + ' after seeking back').toEqual(flat);
    }
  }
});

function measureForearms({actor}, {depth, angle}) {
  const {REST, ELBOW} = window.OperaCast;
  return ['left','right'].map(side => {
    const {hand, limbFill} = actor.arms[side];
    // A hanging upper arm fixes the elbow. A straight wrist keeps the
    // hand's local y-axis aligned with the forearm through the cuff.
    const pose = {...REST, [side]:[0,angle], [side+'Hand']:0, [side+'Shape']:'open'};
    const frames = [0,depth,0].map(amount => {
      actor.pose({...pose, [side+'Depth']:amount}, 0, 0, 0);
      const local = DOMMatrix.fromMatrix(limbFill.getScreenCTM()).inverse().multiply(hand.getScreenCTM());
      const length = Math.hypot(local.e - ELBOW[0], local.f - ELBOW[1]);
      const sleeve = y => limbFill.isPointInFill(new DOMPoint(0,y).matrixTransform(local));
      const {width, height} = hand.getBoundingClientRect();
      return {length, width, height, joined:sleeve(-3) && !sleeve(3)};
    });
    return {side, frames};
  });
}

test('both Mars hands curl independently and keep fingers, thumbs and cuffs aligned through a seek', async ({ page }) => {
  const portrait = await marsPortrait(page);
  for (const {shape, bend, side, other, poses} of fingerCurls()) {
    const hands = await portrait.evaluate(measureHands, poses);
    const frames = hands.map(pair => ({hand:pair[side], other:pair[other]}));
    const label = `${side} ${shape} at ${bend}°`;
    const [extended, midway, curled, replay] = frames;
    expect(extended.hand.reach - curled.hand.reach, label + ' visible curl').toBeGreaterThan(1);
    expect(midway.hand.reach, label).toBeLessThan(extended.hand.reach);
    expect(midway.hand.reach, label).toBeGreaterThan(curled.hand.reach);
    expect(replay, label + ' after seeking back').toEqual(extended);
    for (const {hand, other} of frames) {
      expect(other, label + ' leaves the other hand still').toEqual(extended.other);
      expect(hand.joined, label + ' has a continuous wrist').toBe(true);
      if (shape === 'point') expect(hand.fingers, label + ' extends only the index').toBe(1);
      if (shape === 'open' || shape === 'flat') {
        expect(hand.fingers, label + ' has four distinct fingers past the thumb').toBe(4);
        expect(hand.thumb, label + ' thumb side').toBe((side === 'right' ? 1 : -1) * (shape === 'open' ? 1 : -1));
      }
    }
  }
});

function* fingerCurls() {
  for (const shape of ['rest','open','flat','point']) {
    for (const bend of [-55,65]) {
      const pose = {leftHand:bend, rightHand:bend, leftShape:shape, rightShape:shape, leftGrip:0, rightGrip:0};
      for (const [side, other] of [['left','right'], ['right','left']]) {
        const poses = [0, .5, 1, 0].map(grip => ({...pose, [side+'Grip']:grip}));
        yield {shape, bend, side, other, poses};
      }
    }
  }
}

test('each hand shows one through four raised fingers and restores the same count when seeking back', async ({ page }) => {
  const portrait = await marsPortrait(page);
  const counts = [[1,4], [2,4], [3,3], [4,2], [4,1]];
  const poses = counts.map(([leftCount, rightCount]) => ({
    leftShape:'point', rightShape:'point', leftGrip:.1, rightGrip:.1,
    leftRoll:1, rightRoll:1, leftCount, rightCount,
  }));
  const frames = await portrait.evaluate(measureHands, [...poses, ...poses.slice(0,-1).reverse()]);
  for (const [i, [left, right]] of counts.entries()) {
    expect(frames[i].left.fingers, 'left hand at step ' + i).toBe(left);
    expect(frames[i].right.fingers, 'right hand at step ' + i).toBe(right);
    if (i < counts.length-1) expect(frames.at(-1-i), 'seeking back to step ' + i).toEqual(frames[i]);
  }
});

test('both hands turn thumb-first so the fingertips curl inward halfway to palm-up', async ({ page }) => {
  const portrait = await marsPortrait(page);
  for (const shape of ['open', 'point']) {
    const poses = [0, 1].map(grip => ({
      leftShape:shape, rightShape:shape, leftRoll:.5, rightRoll:.5, leftGrip:grip, rightGrip:grip,
    }));
    const [extended, curled] = await portrait.evaluate(measureHands, poses);
    // The arm names refer to the screen. In the upright wrist frame the
    // screen-right palm faces left at half turn, and its partner faces right.
    for (const side of ['left', 'right']) {
      const inward = side === 'left' ? 1 : -1;
      const label = side + ' ' + shape;
      expect(extended[side].thumb, label + ' thumb leads the turn').toBe(inward);
      const travel = curled[side].tipX - extended[side].tipX;
      expect(inward * travel, label + ' fingertips bend toward the palm').toBeGreaterThan(1);
    }
  }
});

test('both hands turn through a solid side view without flipping or detaching from the cuff', async ({ page }) => {
  const portrait = await marsPortrait(page);
  for (const shape of ['open','flat','point']) {
    const rest = {leftGrip:.33, rightGrip:.33};
    const final = {...rest, leftShape:shape, rightShape:shape};
    // Turn the two wrists in opposite directions so one cannot drive both.
    const turn = t => ({...final, leftRoll:t, rightRoll:1-t});
    const steps = 32;
    const poses = Array.from({length:steps+1}, (_, i) => turn(i/steps));
    const [relaxed, target, ...frames] = await portrait.evaluate(measureHands,
      [rest, final, ...poses, turn(.5)]);
    const replay = frames.pop();
    for (const side of ['left','right']) {
      const label = side + ' ' + shape;
      const hands = frames.map(pair => pair[side]);
      if (side === 'right') hands.reverse();
      expect(hands[0], label + ' starts at rest').toEqual(relaxed[side]);
      expect(hands.at(-1), label + ' reaches its original shape').toEqual(target[side]);
      expect(hands[steps/2], label + ' after seeking back').toEqual(replay[side]);
      checkTurn(hands, side, shape);
    }
  }
});

function checkTurn(hands, side, shape) {
  const label = side + ' ' + shape;
  const palmSide = side === 'right' ? 1 : -1;
  const width = hand => hand.right - hand.left;
  const rest = width(hands[0]);
  expect(hands[0].thumb, label + ' resting thumb').toBe(-palmSide);
  if (shape === 'open') {
    expect(width(hands[(hands.length-1)/2]), label + ' turns edge-on').toBeLessThan(.8 * rest);
    expect(hands.at(-1).thumb, label + ' upturned thumb').toBe(palmSide);
  }
  if (shape === 'point') {
    expect(hands.at(-2).fingerWidth, label + ' fingers fold before contact').toBeLessThan(.6 * hands[0].fingerWidth);
    expect(hands.at(-1).fingers, label + ' extends only the index').toBe(1);
  }
  for (const [i, hand] of hands.entries()) {
    if (shape === 'flat') expect(hand.thumb, label + ' stays dorsal at step ' + i).toBe(-palmSide);
    expect(hand.joined, label + ' cuff at step ' + i).toBe(true);
    expect(hand.solid, label + ' palm stays opaque through the turn at step ' + i).toBe(true);
    expect(width(hand), label + ' palm thickness at step ' + i).toBeGreaterThan(.25 * rest);
    if (!i) continue;
    const last = hands[i-1];
    const step = Math.max(Math.abs(hand.left-last.left), Math.abs(hand.right-last.right), Math.abs(hand.reach-last.reach));
    expect(step, label + ' contour at step ' + i).toBeLessThan(rest/4);
  }
}

function measureHands({actor}, poses) {
  function silhouette({hand, fore}) {
    // Undo rotation and scale in the browser's rendered geometry, retaining
    // the reflection of the whole arm as well as that of the hand itself.
    const {c, d, e, f} = hand.getScreenCTM();
    const upright = new DOMMatrix([d, -c, c, d, e, f]);
    const mask = path => {
      const local = DOMMatrix.fromMatrix(path.getScreenCTM()).inverse().multiply(upright);
      return (x,y) => path.isPointInFill(new DOMPoint(x,y).matrixTransform(local));
    };
    const paths = [...hand.querySelectorAll('.oc-skin')].filter(path => path.getBoundingClientRect().width);
    const reach = Math.max(...paths.map(path => path.getBBox().y + path.getBBox().height));
    const fills = paths.map(mask);
    const skin = (x,y) => fills.some(inside => inside(x,y));
    // The thumb crosses the index in projection. Their outlines can
    // cancel each other even while the outside silhouette looks right.
    // A narrow strip inside the palm stays filled even when edge-on.
    let solid = true;
    for (let y=4; y<=10.5 && solid; y+=.5) {
      for (let x=-1.8; x<=1.8 && solid; x+=.3) solid = skin(x,y);
    }
    const cuff = mask(fore.querySelector('.oc-cuff'));
    const joined = cuff(0,-1) && [-3,0,3].every(x => [-1,0,1].every(y => skin(x,y)));
    // Sample across the knuckles and the thumb in wrist units, independent of device pixels.
    const across = Array.from({length:561}, (_, i) => i / 20 - 14);
    const palm = across.filter(x => skin(x,11.5));
    const thumb = Math.sign(palm[0] + palm.at(-1));
    // Cross the fingers above the webs but before the curled little fingertip.
    const row = across.map(x => skin(x,17.25));
    const fingers = row.filter((filled, i) => filled && !row[i-1]).length;
    const fingerWidth = row.filter(Boolean).length / 20;
    // Follow the leading fingertip as a curl shortens its projected reach.
    const tip = across.filter((x,i) => i % 5 === 0 && skin(x,reach-1));
    const tipX = (tip[0] + tip.at(-1)) / 2;
    return {joined, solid, fingers, fingerWidth, thumb, reach, tipX, left:palm[0], right:palm.at(-1)};
  }
  const base = {...window.OperaCast.REST, left:[10,105], right:[10,105]};
  return poses.map(pose => {
    actor.pose({...base, ...pose}, 0, 0, 0);
    return {left:silhouette(actor.arms.left), right:silhouette(actor.arms.right)};
  });
}

test('a gesturing arm stays inside the portrait frame, which only the scene may crop', async ({ page }) => {
  // Capture and compare a few hundred poses, even on a software renderer.
  test.slow();
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const frame = page.locator('[data-stage-portrait] iframe');
  await expect(page.locator('[data-stage-portrait]')).toHaveAttribute('data-face-state', 'ready');
  // Hold the conversation still and clear the scene of what moves on its
  // own (rain, captions) and of its badges: only the figure may change.
  await page.evaluate(() => document.querySelectorAll('audio').forEach((clip) => clip.pause()));
  await page.addStyleTag({ content: '.interview-stage__underlay, .interview-stage__set, .interview-scene-motion, .interview-stage__subtitles, .interview-stage__byline, [data-stage-setting] { visibility: hidden !important; }' });
  // A stand-in figure, framed as the portrait frames its own (portrait.mjs),
  // in place of the live one, which reacts to the conversation. Plan each of the
  // close-up's own gestures for both hands and for the widest reach a persona allows.
  const gestures = await frame.evaluate(async (iframe) => {
    const doc = iframe.contentDocument;
    const surface = doc.querySelector('.interview-portrait');
    const live = surface.querySelector('.oc-art');
    for (const figure of surface.querySelectorAll('.oc-art')) figure.style.visibility = 'hidden';
    const svg = window.SongKit.svg('svg', { class: 'oc-figure oc-figure--casual-hoodie oc-art', viewBox: live.getAttribute('viewBox'), preserveAspectRatio: 'xMidYMin slice', 'data-testid': 'stand-in' }, surface);
    window.standIn = window.OperaCast.buildFigure(svg, window.SongKit.svg('g', {}, svg), 'casual-hoodie');
    window.standIn.pose({ ...window.OperaCast.REST }, 0, 0, 0);
    const root = new URL(document.querySelector('[data-interview]').dataset.siteRoot, location.href);
    const load = name => import(new URL('js/stakeholder-interview/' + name, root));
    const [{ castActors }, { anatomyOf }, { armTrack, armsAt }, { gestureLibrary }] = await Promise.all(
      ['cast.mjs', 'portrait-build.mjs', 'portrait-arms.mjs', 'portrait-gestures.mjs'].map(load));
    const { scenario, cast, lighting } = await (await fetch(document.querySelector('[data-interview]').dataset.source)).json();
    const actor = castActors(scenario, cast, lighting).values().next().value;
    const anatomy = anatomyOf(actor);
    window.gestureAt = ({ name, lead, t }) => {
      const beat = { at: 1.2, strength: 1, accent: true, hold: 1.4 };
      const actions = armTrack(window.OperaCast, [beat], { duration: 8, gesture: name === 'count' ? undefined : name,
        persona: { ...actor.persona, reach: 1.4, gestures: 0 }, lead, text: 'four', marks: [[0, 1.2, 1.6]],
        counts: name === 'count' ? { four: 4 } : undefined, anatomy });
      const { raised, shrug, ...arms } = armsAt(window.OperaCast, actions, actions[0].start + t, { relaxed: .57 });
      window.standIn.pose({ ...window.OperaCast.REST, ...arms }, 0, 0, 0);
      return actions[0].end - actions[0].start;
    };
    return Object.keys(gestureLibrary);
  });
  expect(gestures).toEqual(expect.arrayContaining(['chest', 'shrug', 'reassure', 'finger', 'temple', 'offer', 'count']));
  const box = await frame.boundingBox();
  const scene = await page.locator('.interview-stage__scene').boundingBox();
  if (!box || !scene) throw new Error('the stage has no layout');
  // The frame where it lies on the scene, and its sides that lie inside the
  // scene (an edge the scene crops is no fault of the frame).
  const [left, top] = [Math.ceil(Math.max(box.x, scene.x)), Math.ceil(Math.max(box.y, scene.y))];
  const clip = { x: left, y: top,
    width: Math.floor(Math.min(box.x + box.width, scene.x + scene.width)) - left,
    height: Math.floor(Math.min(box.y + box.height, scene.y + scene.height)) - top };
  const sides = { left: box.x > scene.x + 1, right: box.x + box.width < scene.x + scene.width - 1 };
  const setStandIn = (shown) => frame.evaluate((iframe, shown) => {
    iframe.contentDocument.querySelector('[data-testid="stand-in"]').style.visibility = shown ? '' : 'hidden';
  }, shown);
  await setStandIn(false);
  const without = await page.screenshot({ clip });
  await setStandIn(true);
  const reached = [];
  for (const name of gestures) for (const lead of ['right', 'left']) {
    const lasts = await frame.evaluate((iframe, pose) => window.gestureAt(pose), { name, lead, t: 0 });
    for (let t = 0.1; t < lasts; t += 0.3) {
      await frame.evaluate((iframe, pose) => { window.gestureAt(pose); }, { name, lead, t });
      const shot = await page.screenshot({ clip });
      // The columns the figure paints, against the frame without it.
      const [first, last] = await page.evaluate(async ([a, b]) => {
        const read = async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        };
        const [p, q] = await Promise.all([read(a), read(b)]);
        let lo = p.width, hi = -1;
        for (let y = 0; y < p.height; y += 2) {
          for (let x = 0; x < p.width; x++) {
            const i = (y * p.width + x) * 4;
            if (Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2])) > 24) {
              if (x < lo) lo = x;
              if (x > hi) hi = x;
            }
          }
        }
        return [lo, hi];
      }, [without.toString('base64'), shot.toString('base64')]);
      if ((sides.left && first <= 1) || (sides.right && last >= clip.width - 2)) reached.push(`${name} ${lead} at ${t.toFixed(2)} s`);
    }
  }
  expect(reached, 'moments when the figure reaches the frame\'s edge').toEqual([]);
});

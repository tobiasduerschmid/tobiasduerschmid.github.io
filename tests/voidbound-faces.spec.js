const { test, expect } = require('@playwright/test');
const { seedVoyage } = require('./helpers/stargazer');
const { finishedVoyage } = require('./helpers/stargazer-voyages');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

test('a fast handoff to crew keeps the portrait above the fullscreen bridge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Dead Air is played as places; the crew interview frame serves exercises 2 to 5, so this starts at exercise 2.
  await seedVoyage(page, await finishedVoyage('dead-air'));
  await page.goto('/games/stargazer/');
  await expect(page.getByRole('button', { name:'Skip intro' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name:'Continue', exact:true }).click();
  const interview = page.getByRole('dialog', { name:/A New Instrument Before Dawn/ })
    .getByRole('button', { name:'Crew interviews' });
  // The exercise loads asynchronously. Start the real fullscreen transition
  // on the interview gesture so the dialog opens before it completes.
  await interview.evaluate(button => {
    button.addEventListener('click', () => {
      const root = document.documentElement;
      (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root);
    }, { once:true, capture:true });
  });
  await interview.click();
  const room = page.frameLocator('iframe[title="Crew interviews"]');
  await expect(room.getByRole('button', { name:'Reduce motion' })).toBeVisible();
  test.skip(!await page.evaluate(() => document.fullscreenElement || document.webkitFullscreenElement),
    'This browser did not enter fullscreen.');
  // The iframe can be hit-testable yet completely covered in the final
  // composite. Check that suppressing the portrait changes actual pixels.
  const portrait = room.locator('.interview-stage__still');
  const { x, y, width, height } = await portrait.boundingBox();
  const clip = { x:x+.48*width, y:y+.28*height, width:.17*width, height:.24*height };
  const visible = await page.screenshot({ clip });
  await portrait.evaluate(element => { element.style.visibility = 'hidden'; });
  expect((await page.screenshot({ clip })).equals(visible)).toBe(false);
});

test('a lowered jaw carries the visible chin even when the lips meet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no facial skeleton.');
  const contours = await page.evaluate(async () => {
    const { createRig } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const view = document.createElement('canvas');
    view.width = view.height = 724;
    const gl = view.getContext('webgl2', { alpha:true, depth:true, antialias:true });
    async function actor(name) {
      const image = new Image();
      image.src = '/assets/voidbound/' + name + '.webp';
      await image.decode();
      const response = await fetch('/assets/voidbound/' + name + '-depth.bin');
      return createRig(gl, image, new DataView(await response.arrayBuffer()), true);
    }
    const [crew, sophia] = await Promise.all([actor('crew'), actor('hana')]);
    const rest = { nod:0, turn:0, breath:.5, gazeX:0, gazeY:0, blink:0,
      brow:0, smile:0, wide:0, round:0, jaw:0 };
    const contours = {};
    // Scan up from the transparent strip between the chin and the collar
    // just in front of each neck. Measure the outline, independent of light.
    for (const [person, x] of Object.entries({ hana:463, engineer:493, captain:487, pilot:526 })) {
      function edge(mandible, jaw) {
        (person === 'hana' ? sophia : crew)(faces[person], { ...rest, mandible, jaw });
        const pixels = new Uint8Array(4*70);
        gl.readPixels(x,724-490,1,70,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let gap = false;
        for (let i=0; i<70; i++) {
          if (pixels[4*i+3] <= 127) gap = true; // Some collars reach into the scan.
          else if (gap) return 489-i;
        }
        throw new Error('Missing chin for ' + person);
      }
      // Sample across the exposed throat into the background, below the
      // moving underside of the chin. Hold breathing and head pose fixed.
      const [front, top] = { hana:[456,482], engineer:[488,469],
        captain:[482,491], pilot:[521,481] }[person];
      function throat() {
        const pixels = new Uint8Array(32*8*4);
        gl.readPixels(front-24,724-top-8,32,8,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      }
      const resting = edge(0,0);
      const baseline = throat();
      const sealed = edge(.44,0);
      const vowel = edge(.44,.64);
      const drift = throat().reduce((sum,value,i)=>sum+Math.abs(value-baseline[i]),0);
      contours[person] = { rest:resting, sealed, vowel, drift:drift/baseline.length };
    }
    return contours;
  });
  for (const [person, chin] of Object.entries(contours)) {
    expect.soft(chin.drift, person + ' throat stability').toBeLessThan(.1);
    expect.soft(chin.sealed-chin.rest, person + ' jaw travel').toBeGreaterThan(3);
    expect.soft(Math.abs(chin.vowel-chin.sealed), person + ' lip independence').toBeLessThan(2);
  }
});

async function openGame(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'Software player uses the pre-rendered portrait.');
}

// One person alone on a square canvas, by default at the size of the
// painted portrait.
function isolatedPortrait(page, person, sheet, size = 724) {
  return page.evaluateHandle(async ({ person, sheet, size }) => {
    const { createRig } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const { direction } = await import('/js/voidbound/acting.mjs');
    const view = document.createElement('canvas');
    view.width = view.height = size;
    const gl = view.getContext('webgl2', { alpha:true, depth:true, antialias:true });
    const image = new Image();
    image.src = `/assets/voidbound/${sheet}.webp`;
    await image.decode();
    const depth = await fetch(`/assets/voidbound/${sheet}-depth.bin`);
    const render = createRig(gl, image, new DataView(await depth.arrayBuffer()), true);
    return { render, gl, face:faces[person], looking:direction('lost-0',0,1), relaxed:direction(null) };
  }, { person, sheet, size });
}

async function sophia(page) {
  await openGame(page);
  return isolatedPortrait(page,'hana','hana');
}

test('Sophia lifts the visible brow as an arc, without a spike between the bangs', async ({ page }) => {
  const actor = await sophia(page);
  const travel = await actor.evaluate(({ render, face, gl, looking }) => {
    // Track the centre of the dark band in narrow strips, keeping
    // head pose fixed. A peak can move while both neighbours stay put.
    function height(pose) {
      render(face, { ...looking, nod:0, turn:0, breath:.5, blink:0, jaw:0, wide:0, round:0, ...pose });
      return [399,407,415,488,496,504].map(x => {
        const pixels = new Uint8Array(5*32*4);
        gl.readPixels(x-2,724-222,5,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let sum = 0, moment = 0;
        for (let i=0; i<pixels.length; i+=4) {
          const darkness = Math.max(0,120-pixels[i]);
          sum += darkness;
          moment += Math.floor(i/20)*darkness;
        }
        return moment/sum;
      });
    }
    const rest = height({ brow:0, arch:0, tilt:0, inner:0 });
    // The lifted expression on “primes”.
    return height({ brow:.48, arch:.06, tilt:.25, inner:.19 }).map((y,i) => y-rest[i]);
  });
  for (const [left, peak, right] of [travel.slice(0,3),travel.slice(3)]) {
    expect(peak, 'the brow still lifts').toBeGreaterThan(1);
    expect(Math.abs(peak-(left+right)/2), 'local ridge above adjacent hairs').toBeLessThan(1.75);
  }
});

test('Sophia’s smile on arrival leaves the skin between nose and lip continuous', async ({ page }) => {
  const actor = await sophia(page);
  const contrasts = await actor.evaluate(({ render, face, gl, looking }) => {
    // The broad vowel in “here”. Hold the head still and sample the
    // cheek next to the nostril as the smile builds. Average each row
    // to distinguish a horizontal ridge from individual pores.
    return [.7, .85, 1].map(t => {
      render(face, { ...looking, turn:0, nod:0, breath:.5, blink:0, lean:0, incline:0,
        jaw:.83*t, mandible:.51*t, smile:.54*t, wide:.91*t, round:.03*t,
        raise:.47*t, depress:.45*t, dimple:.37*t, asymmetry:.09*t });
      const width = 8, height = 15;
      const pixels = new Uint8Array(width*height*4);
      gl.readPixels(494,724-354,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const rows = Array.from({ length:height }, (_,y) => {
        let sum = 0;
        for (let x=0; x<width; x++) sum += pixels[4*(y*width+x)+1];
        return sum/width;
      });
      return Math.max(...rows.slice(3,-3).map((value,i) =>
        Math.abs(value-(rows[i]+rows[i+6])/2)));
    });
  });
  for (const contrast of contrasts) expect(contrast, 'crease across the cheek').toBeLessThan(7);
});

test('Sophia keeps both catchlights until her lashes close over the lower lids', async ({ page }) => {
  const actor = await sophia(page);
  const lights = await actor.evaluate(({ render, face, gl, looking }) => {
    // Small head turns should keep both reflections in view. Use the
    // opening sightline and the same crops through the entire turn.
    function observe(blink, turn) {
      render(face, { ...looking, nod:0, turn, breath:.5, blink, jaw:0, wide:0, round:0 });
      return face.eyes.map(lid => {
        const top = Math.min(...lid.map(point => point[1]));
        const bottom = Math.max(...lid.map(point => point[2]));
        const x = Math.round((lid[0][0]+lid.at(-1)[0])/2);
        const w = 24, h = bottom-top;
        const pixels = new Uint8Array(w*h*4);
        gl.readPixels(x-w/2,724-bottom,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        // The whites and skin are light too. Look for a small, bright
        // reflection surrounded by dark iris in every direction.
        const value = i => pixels[4*i+1];
        let peak = 0;
        for (let y=3; y<h-3; y++) for (let x=3; x<w-3; x++) {
          const i = x+w*y;
          const around = Math.max(value(i-3), value(i+3), value(i-3*w), value(i+3*w));
          peak = Math.max(peak,value(i)-around);
        }
        // At full closure the upper lashes overlap the wet lower rim.
        // Compare a strip across its centre against the same skin at
        // rest. The red channel separates skin from hair even in shade.
        const [center,,rim] = lid[Math.floor(lid.length/2)];
        const strip = new Uint8Array(18*2*4);
        gl.readPixels(center-9,724-rim-2,18,2,gl.RGBA,gl.UNSIGNED_BYTE,strip);
        let sum = 0;
        for (let i=0; i<strip.length; i+=4) sum += strip[i];
        return { peak, rim:sum/(strip.length/4) };
      });
    }
    return { turns:[-.06,-.03,.03,.06].flatMap(turn => observe(0,turn)),
      open:observe(0,0), closed:observe(1,0), reopened:observe(0,0) };
  });
  for (const eye of [...lights.open,...lights.turns,...lights.reopened]) expect(eye.peak).toBeGreaterThan(105);
  for (const [i,eye] of lights.closed.entries()) {
    expect(eye.peak).toBeLessThan(45);
    expect(eye.rim, 'lashes shade the lower rim').toBeLessThan(.8*lights.open[i].rim);
    expect(lights.reopened[i].rim).toBeCloseTo(lights.open[i].rim,0);
  }
});

test('a blink does not darken the skin under the brow', async ({ page }) => {
  await openGame(page);
  for (const [person, sheet] of Object.entries({ hana:'hana', captain:'crew', engineer:'crew', pilot:'crew' })) {
    const actor = await isolatedPortrait(page,person,sheet);
    const eyes = await actor.evaluate(({ render, gl, face, relaxed }) => {
      // The middle half of each eye, between its upper lashes and the brow.
      function brightness(blink) {
        render(face, { ...relaxed, nod:0, turn:0, breath:.5, blink, jaw:0, wide:0, round:0 });
        return face.eyes.map(lid => {
          const lashLine = Math.min(...lid.map(point => point[1]));
          const left = lid[0][0], span = lid.at(-1)[0]-left;
          const x = Math.round(left+.25*span), w = Math.round(.5*span), h = 14;
          const pixels = new Uint8Array(w*h*4);
          gl.readPixels(x,724-Math.round(lashLine-20)-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          let sum = 0;
          for (let i=0; i<pixels.length; i+=4) sum += .3*pixels[i]+.59*pixels[i+1]+.11*pixels[i+2];
          return sum/(w*h);
        });
      }
      const open = brightness(0), shut = brightness(1);
      return open.map((light,i) => ({ open:light, shut:shut[i] }));
    });
    for (const [i,{ open, shut }] of eyes.entries()) {
      expect.soft(shut/open, `${person}, eye ${i}: light left under the brow`).toBeGreaterThanOrEqual(.96);
    }
  }
});

// One shut eye at three pixels per portrait unit, seen from the edge of
// the lids outwards. Every picture is a grid of brightness, row by row.
async function shutEyes(page) {
  await openGame(page);
  const result = {};
  for (const [person, sheet] of Object.entries({ hana:'hana', captain:'crew', engineer:'crew', pilot:'crew' })) {
    const actor = await isolatedPortrait(page,person,sheet,2172);
    result[person] = await actor.evaluate(({ render, gl, face, relaxed }) => {
      function picture(blink, { x, y, w, h }) {
        render(face, { ...relaxed, nod:0, turn:0, breath:.5, blink, jaw:0, wide:0, round:0 });
        const pixels = new Uint8Array(w*h*4);
        gl.readPixels(x,2172-y-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return Array.from({ length:h }, (_,row) => Array.from({ length:w }, (_,col) => {
          const i = 4*((h-1-row)*w+col);
          return .3*pixels[i]+.59*pixels[i+1]+.11*pixels[i+2];
        }));
      }
      return face.eyes.map(lid => {
        const left = lid[0][0], span = lid.at(-1)[0]-left;
        const top = Math.min(...lid.map(point => point[1])), bottom = Math.max(...lid.map(point => point[2]));
        const box = { x:Math.round(3*left), y:Math.round(3*(top-14)), w:Math.round(3*span), h:Math.round(3*(bottom-top+22)) };
        return { open:picture(0,box), shut:picture(1,box) };
      });
    });
  }
  return result;
}

const mean = values => values.reduce((sum,value) => sum+value,0)/values.length;

// The darkest row of each column is where the lids meet.
function contactLine(picture) {
  return picture[0].map((_,x) => {
    let line = 45;
    for (let y=45; y<picture.length-12; y++) if (picture[y][x]<picture[line][x]) line = y;
    return line;
  });
}

test('a shut lid is plain skin, without a fold from elsewhere on the face', async ({ page }) => {
  const people = await shutEyes(page);
  for (const [person, eyes] of Object.entries(people)) for (const [i,{ shut }] of eyes.entries()) {
    const line = contactLine(shut);
    const width = line.length, cell = 9;
    // The light of cells three units wide, from the edge of the lid
    // upwards. Pores average out. A crease stands out from both sides.
    const light = (x,up) => mean(shut.slice(line[x]-up-cell,line[x]-up).map(row => mean(row.slice(x-4,x+5))));
    let crease = 0;
    for (let x=Math.round(.2*width); x<.8*width; x+=3) for (let up=18; up<=36; up+=3) {
      const here = light(x,up), beside = (light(x-12,up)+light(x+12,up))/2, across = (light(x,up-12)+light(x,up+12))/2;
      crease = Math.max(crease,Math.abs(1-here/beside),Math.abs(1-here/across));
    }
    expect.soft(crease, `${person}, eye ${i}: strongest crease on the lid`).toBeLessThan(.1);
  }
});

test('shut lids meet in a thin line up to both corners', async ({ page }) => {
  const people = await shutEyes(page);
  for (const [person, eyes] of Object.entries(people)) for (const [i,{ shut }] of eyes.entries()) {
    const line = contactLine(shut);
    const thickness = line.map((y,x) => {
      // Dark means darker than halfway to the skin of the lid above it.
      const dark = (shut[y][x]+mean(shut.slice(y-24,y-15).map(row => row[x])))/2;
      let rows = 1;
      for (let up=y-1; up>=0 && shut[up][x]<dark; up--) rows++;
      for (let down=y+1; down<shut.length && shut[down][x]<dark; down++) rows++;
      return rows/3;
    });
    // Leave out the outer third, where the painted shade of the temple
    // and the lower lashes run into the line.
    const near = i===0 ? thickness.slice(Math.round(.35*line.length),-3) : thickness.slice(3,Math.round(.65*line.length));
    const sorted = near.sort((a,b) => a-b);
    expect.soft(sorted[Math.floor(.9*sorted.length)], `${person}, eye ${i}: thickness of the line in portrait units`).toBeLessThan(4);
  }
});

// The recordings play outside the document. Keep hold of them to begin
// shortly before a cut and to know when the next shot speaks.
async function keepRecordings(page) {
  await page.addInitScript(() => {
    window.recordings = {};
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const name = /speech\/([\w-]+)\.mp3/.exec(this.src)?.[1];
      if (name) window.recordings[name] = this;
      return play.call(this);
    };
  });
}

test('Sophia stays in her corner while the film cuts from the shipyard to orbit', async ({ page }) => {
  await keepRecordings(page);
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The software player shows still portraits.');
  await page.getByRole('button', { name:'Play intro' }).click();
  await page.getByRole('button', { name:'Next scene' }).click();
  // How much of her corner is filled by an opaque person, from 0 to 1.
  await page.evaluate(() => {
    // The people are on a transparent layer above the scenery.
    const film = document.querySelector('#prologue .opening > canvas.flight');
    const small = document.createElement('canvas');
    small.width = 48;
    small.height = 54;
    const view = small.getContext('2d', { willReadFrequently:true });
    window.corner = () => {
      view.clearRect(0,0,48,54);
      view.drawImage(film,0,0,film.width/2,film.height,0,0,48,54);
      const { data } = view.getImageData(0,0,48,54);
      let opaque = 0;
      for (let i=3; i<data.length; i+=4) if (data[i] > 250) opaque++;
      return opaque/(48*54);
    };
  });
  // Everything may still be loading. Hold the shot until she is there.
  await page.waitForFunction(() => window.recordings.shipyard?.currentTime > .1);
  // The transport hides itself while the film plays.
  await page.getByRole('button', { name:'Pause dialogue' }).press('Enter');
  await page.waitForFunction(() => window.corner() > .04);
  await page.evaluate(() => {
    const { shipyard } = window.recordings;
    shipyard.currentTime = shipyard.duration-2.5;
  });
  await page.getByRole('button', { name:'Resume dialogue' }).press('Enter');
  const seen = await page.evaluate(() => new Promise(resolve => {
    const frames = [];
    requestAnimationFrame(function look() {
      frames.push({ scene:document.querySelector('#prologue').dataset.scene, filled:window.corner() });
      if (window.recordings.preface?.currentTime > .6) resolve(frames);
      else requestAnimationFrame(look);
    });
  }));
  const scenes = [...new Set(seen.map(({ scene }) => scene))];
  expect(scenes).toEqual(['yard','departure']);
  const usual = seen[0].filled;
  expect(Math.min(...seen.map(({ filled }) => filled))).toBeGreaterThan(.9*usual);
});

test('nobody shows through while a shot waits for its scenery, unless they stay', async ({ page }) => {
  await keepRecordings(page);
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/voidbound/core.webp*', async route => { await waiting; await route.continue(); });
  try {
    await page.goto('/games/stargazer/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
      'The software player shows still portraits.');
    await page.getByRole('button', { name:'Play intro' }).click();
    // Mara speaks in the picture itself, then in the corner of the next shot.
    const title = page.getByRole('dialog').getByRole('heading', { level:2 });
    while (await title.textContent() !== 'Reserve air only') {
      await page.getByRole('button', { name:'Next scene' }).press('Enter');
    }
    await page.waitForFunction(() => window.recordings['air-loss']?.currentTime > .1, null, { timeout:30000 });
    await page.evaluate(() => {
      const film = document.querySelector('#prologue .opening > canvas.flight');
      const small = document.createElement('canvas');
      small.width = small.height = 64;
      const view = small.getContext('2d', { willReadFrequently:true });
      // The most opaque spot of the layer that carries the people, 0 to 255.
      window.people = () => {
        view.clearRect(0,0,64,64);
        view.drawImage(film,0,0,64,64);
        return view.getImageData(0,0,64,64).data.reduce((most,value,i) => i%4 === 3 ? Math.max(most,value) : most,0);
      };
      const recording = window.recordings['air-loss'];
      recording.currentTime = recording.duration-.8;
    });
    await page.waitForFunction(() => document.querySelector('#prologue').dataset.scene === 'core');
    const held = await page.evaluate(() => new Promise(resolve => {
      let most = 0, frames = 0;
      requestAnimationFrame(function look() {
        // The first frames may still clear away the shot before.
        if (frames > 5) most = Math.max(most,window.people());
        if (++frames < 40) requestAnimationFrame(look);
        else resolve({ most, waiting:!!document.querySelector('.last-frame') });
      });
    }));
    expect(held).toEqual({ most:0, waiting:true });
  } finally { release(); }
  await page.waitForFunction(() => window.people() === 255);
});

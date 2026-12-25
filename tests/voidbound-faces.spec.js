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
      return createRig(gl, image, true);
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
    const render = createRig(gl, image, true);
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
        // It is about two pixels wide. Four together show it alike, whether it
        // lies on one of them or between them.
        const value = i => (pixels[4*i+1]+pixels[4*i+5]+pixels[4*(i+w)+1]+pixels[4*(i+w)+5])/4;
        let peak = 0;
        for (let y=3; y<h-4; y++) for (let x=3; x<w-4; x++) {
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
  for (const eye of [...lights.open,...lights.turns,...lights.reopened]) expect(eye.peak).toBeGreaterThan(70);
  for (const [i,eye] of lights.closed.entries()) {
    expect(eye.peak).toBeLessThan(20);
    expect(eye.rim, 'lashes shade the lower rim').toBeLessThan(.8*lights.open[i].rim);
    expect(lights.reopened[i].rim).toBeCloseTo(lights.open[i].rim,0);
  }
});

// Both eyes of everyone, drawn at three pixels per portrait unit beside the
// painting they come from. `report(eye)` runs in the page and measures one eye:
// look(pose) draws, drawn(x,y) and painted(x,y) give the brightness of a spot
// one unit wide, and gazeTo(x,y) is the gaze that brings the iris to a place.
async function eyeReports(page, report) {
  await openGame(page);
  const reports = {};
  for (const [person, sheet] of Object.entries({ hana:'hana', captain:'crew', engineer:'crew', pilot:'crew' })) {
    const actor = await isolatedPortrait(page,person,sheet,2172);
    reports[person] = await actor.evaluate(async ({ render, gl, face, relaxed }, { sheet, source }) => {
      const { gazeArc } = await import('/js/face-engine/pose-units.mjs');
      const size = 2172, scale = 3, pixels = new Uint8Array(4*size*size);
      const image = new Image();
      image.src = `/assets/voidbound/${sheet}.webp`;
      await image.decode();
      const plate = document.createElement('canvas');
      plate.width = plate.height = size;
      const ctx = plate.getContext('2d',{ willReadFrequently:true });
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image,face.column*image.height,0,image.height,image.height,0,0,size,size);
      const luma = (data, i) => .3*data[i]+.59*data[i+1]+.11*data[i+2];
      function spot(read, x, y) {
        const left = Math.round(scale*x)-1, top = Math.round(scale*y)-1;
        let sum = 0;
        for (let j=0; j<3; j++) for (let i=0; i<3; i++) sum += read(left+i,top+j);
        return sum/9;
      }
      const drawnPixel = (x, y) => luma(pixels,4*((size-1-y)*size+x));
      const measure = new Function(`return ${source}`)();
      return face.eyes.map((lids, side) => {
        const [centreX,centreY,radiusX,radiusY,,,biasX,biasY] = face.irises[side], low = face.sideLit;
        // The nearer eye may go less far than the other with the same look.
        const [aboveX,aboveY] = [gazeArc.portraitX*face.sideTravel[side],low ? gazeArc.portraitSideLit : gazeArc.portraitLow];
        const rest = [centreX+biasX,centreY+biasY*(low ? 1 : .74)];
        const box = [lids[0][0],Math.min(...lids.map(point => point[1]))-2,lids.at(-1)[0],Math.max(...lids.map(point => point[2]))+4].map(value => Math.round(scale*value));
        const painting = ctx.getImageData(box[0],box[1],box[2]-box[0],box[3]-box[1]);
        const paintedPixel = (x, y) => luma(painting.data,4*((y-box[1])*painting.width+x-box[0]));
        return measure({ lids, radiusX, radiusY, centreX, centreY, rim:face.paintedRims[side],
          drawn:(x, y) => spot(drawnPixel,x,y), painted:(x, y) => spot(paintedPixel,x,y), drawnPixel, scale,
          // A height is 0 at the upper lid of the painting and 1 at the lower.
          atHeight(x, height) {
            let i = 1;
            while (i<lids.length-1 && lids[i][0]<x) i++;
            const [a,b] = [lids[i-1],lids[i]], t = (x-a[0])/(b[0]-a[0]), edge = k => a[k]+t*(b[k]-a[k]);
            return edge(1)+height*(edge(2)-edge(1));
          },
          gazeTo:(x, y) => ({ gazeX:(x-rest[0])/(radiusX*aboveX), gazeY:(y-rest[1])/(radiusY*aboveY) }),
          irisAt:({ gazeX, gazeY }) => [rest[0]+gazeX*radiusX*aboveX,rest[1]+gazeY*radiusY*aboveY],
          look(gaze) {
            render(face,{ ...relaxed,nod:0,turn:0,breath:.5,blink:0,jaw:0,wide:0,round:0,...gaze });
            gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          } });
      });
    },{ sheet, source:String(report) });
  }
  return Object.entries(reports).flatMap(([person,eyes]) => eyes.map((eye,i) => [`${person}, eye ${i}`,eye]));
}

test('the white that an eye uncovers lies in the shade of the lid like the painted white beside it', async ({ page }) => {
  const eyes = await eyeReports(page,eye => {
    // In this look the iris has left the right third of its painted place.
    eye.look({ gazeX:-.7, gazeY:.15 });
    const average = values => values.reduce((sum,value) => sum+value,0)/values.length;
    const shade = (read, places) => average(places.map(part => {
      const x = eye.centreX+part*eye.radiusX;
      return 1-read(x,eye.atHeight(x,.25))/read(x,eye.atHeight(x,.75));
    }));
    // The tone of an upright strip. Fine veins average out, a seam does not.
    const strip = (read, part) => {
      const x = eye.centreX+part*eye.radiusX;
      return average([.6,.65,.7,.75,.8].map(height => read(x,eye.atHeight(x,height))));
    };
    const row = [.55,.65,.75,.85,.95].map(part => strip(eye.drawn,part));
    // The tone along rings around the old iris, from under it to 1.31 radii.
    // The ball turns away there, so the white only darkens. New white meets
    // the painted white on such a ring, and a seam makes it brighter again.
    const ring = radius => average([.5,.55,.6,.65,.7,.75].map(height => {
      const [middleX,middleY,radiusX,radiusY] = eye.rim;
      let x = middleX+radius*radiusX;
      for (let pass=0; pass<5; pass++) {
        const rise = (eye.atHeight(x,height)-middleY)/radiusY;
        x = middleX+radiusX*Math.sqrt(Math.max(.02,radius*radius-rise*rise));
      }
      return eye.drawn(x,eye.atHeight(x,height));
    }));
    const outwards = Array.from({ length:15 },(_,i) => ring(.89+.03*i));
    return { rise:Math.max(...outwards.slice(2).map((value,i) => value/outwards[i]-1)),
      uncovered:shade(eye.drawn,[.6,.7,.8]), painted:shade(eye.painted,[-1.2,1.15]),
      join:row.at(-1)/Math.max(...[1.04,1.08,1.12,1.16].map(part => strip(eye.painted,part))),
      beside:average([1.1,1.15,1.2].map(part => strip(eye.drawn,part)/strip(eye.painted,part))),
      step:Math.max(...row.slice(1).map((value,i) => Math.abs(value-row[i])/Math.max(value,row[i]))) };
  });
  for (const [eye,{ uncovered, painted, join, beside, step, rise }] of eyes) {
    expect.soft(uncovered,`${eye}: how much darker the new white gets under the lid`).toBeGreaterThan(.9*painted);
    for (const [place,share] of Object.entries({ 'the new white next to the painted white':join, 'the painted white beside the old iris':beside })) {
      expect.soft(share,`${eye}: ${place}, against the painting`).toBeGreaterThan(.8);
      expect.soft(share,`${eye}: ${place}, against the painting`).toBeLessThan(1.25);
    }
    expect.soft(step,`${eye}: largest change of tone from one place to the next`).toBeLessThan(.08);
    expect.soft(rise,`${eye}: brighter towards the corner from one ring to the next`).toBeLessThan(.025);
  }
});

test('an eye that looks where the painter had it shows the painting', async ({ page }) => {
  const eyes = await eyeReports(page,eye => {
    eye.look(eye.gazeTo(eye.rim[0],eye.rim[1]));
    let sum = 0, count = 0;
    for (let x=eye.lids[0][0]+6; x<eye.lids.at(-1)[0]-6; x++) for (let height=.3; height<.82; height+=.06) {
      const y = eye.atHeight(x,height);
      sum += Math.abs(eye.drawn(x,y)-eye.painted(x,y));
      count++;
    }
    return sum/count;
  });
  for (const [eye,difference] of eyes) expect.soft(difference,`${eye}: mean difference from the painting`).toBeLessThan(9.5);
});

test('the light in an eye stays one spot at every gaze and moves less than the iris', async ({ page }) => {
  const eyes = await eyeReports(page,eye => {
    // The largest of the separate spots in the iris that are nearly as bright
    // as the brightest one, and how many there are.
    function reflection(gaze) {
      eye.look(gaze);
      const [x,y] = eye.irisAt(gaze), halfWidth = Math.round(.8*eye.radiusX*eye.scale), halfHeight = Math.round(.8*eye.radiusY*eye.scale);
      const left = Math.round(x*eye.scale)-halfWidth, top = Math.round(y*eye.scale)-halfHeight, width = 2*halfWidth, height = Math.round(1.5*halfHeight);
      const light = new Float32Array(width*height);
      let peak = 0;
      for (let j=0; j<height; j++) for (let i=0; i<width; i++) {
        if (Math.hypot(i/halfWidth-1,j/halfHeight-1)>1) continue;
        light[j*width+i] = eye.drawnPixel(left+i,top+j);
        peak = Math.max(peak,light[j*width+i]);
      }
      const seen = new Set(), spots = [];
      for (let start=0; start<light.length; start++) {
        if (light[start]<.6*peak || seen.has(start)) continue;
        const spot = [start];
        seen.add(start);
        for (const n of spot) for (const next of [n-1,n+1,n-width,n+width]) {
          if (light[next]>=.6*peak && !seen.has(next)) { seen.add(next); spot.push(next); }
        }
        spots.push({ area:spot.length/eye.scale**2, x:(left+spot.reduce((sum,n) => sum+n%width,0)/spot.length)/eye.scale });
      }
      const large = spots.filter(({ area }) => area>.5).sort((a,b) => b.area-a.area);
      return { count:large.length, area:large[0].area, x:large[0].x, iris:x };
    }
    return [[-.7,.2],[-.35,.1],[0,0],[.3,-.1],[.6,-.2]].map(([gazeX,gazeY]) => reflection({ gazeX, gazeY }));
  });
  for (const [eye,spots] of eyes) {
    // The painter gave Sophia two lamps, with a third glint at the rim of one iris, and everyone else one window.
    for (const { count, area } of spots) {
      expect.soft(count,`${eye}: separate lights`).toBeLessThanOrEqual(eye.startsWith('hana') ? 3 : 1);
      expect.soft(area/spots[2].area,`${eye}: size of the light against rest`).toBeGreaterThan(.55);
      expect.soft(area/spots[2].area,`${eye}: size of the light against rest`).toBeLessThan(1.6);
    }
    const share = (spots.at(-1).x-spots[0].x)/(spots.at(-1).iris-spots[0].iris);
    expect.soft(share,`${eye}: travel of the light against the iris`).toBeGreaterThan(.55);
    expect.soft(share,`${eye}: travel of the light against the iris`).toBeLessThan(.95);
  }
});

test('the pupil can be told from the iris on every face', async ({ page }) => {
  const eyes = await eyeReports(page,eye => {
    const gaze = { gazeX:0, gazeY:0 };
    eye.look(gaze);
    const [x,y] = eye.irisAt(gaze);
    // Below the reflections and above the lower lid.
    const middle = radii => {
      const values = [];
      for (let angle=10; angle<=170; angle+=8) for (const radius of radii) {
        const px = x+radius*eye.radiusX*Math.cos(angle*Math.PI/180), py = y+radius*eye.radiusY*Math.sin(angle*Math.PI/180);
        if (py<eye.atHeight(px,1)-1) values.push(eye.drawn(px,py));
      }
      return values.sort((a,b) => a-b)[values.length>>1];
    };
    return { iris:middle([.55,.65,.75]), pupil:middle([.1,.2]) };
  });
  for (const [eye,{ iris, pupil }] of eyes) {
    expect.soft(iris/pupil,`${eye}: iris ${iris.toFixed(0)}, pupil ${pupil.toFixed(0)}`).toBeGreaterThan(3);
  }
});

test('the iris stays dark behind nearly shut lids', async ({ page }) => {
  // The wet edge of the lower lid must not cross it as a pale line.
  const eyes = await eyeReports(page,eye => {
    const gaze = { gazeX:-.35, gazeY:.15 };
    eye.look({ ...gaze,blink:.88 });
    const [centre] = eye.irisAt(gaze);
    return [-.4,-.2,0,.2,.4].map(part => {
      const x = centre+part*eye.radiusX, column = [];
      for (let y=eye.atHeight(x,0)-6; y<eye.atHeight(x,1)+4; y+=1/eye.scale) column.push(eye.drawn(x,y));
      const lid = Math.max(...column.slice(0,18)), dark = column.map(value => value<.2*lid);
      const slit = column.slice(dark.indexOf(true),dark.lastIndexOf(true)+1);
      return Math.max(...slit)/lid;
    });
  });
  for (const [eye,columns] of eyes) {
    expect.soft(Math.max(...columns),`${eye}: brightest place in the slit, against the skin of the lid`).toBeLessThan(.33);
  }
});

test('a blink does not darken the skin under the brow', async ({ page }) => {
  // The fold of the lid may cast a soft shade there, a tenth at most.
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
      expect.soft(shut/open, `${person}, eye ${i}: light left under the brow`).toBeGreaterThanOrEqual(.9);
    }
  }
});

// Both shut eyes of each person at three pixels per portrait unit, as
// rows of brightness and rows of redness (red over green).
async function shutEyes(page) {
  await openGame(page);
  const result = {};
  for (const [person, sheet] of Object.entries({ hana:'hana', captain:'crew', engineer:'crew', pilot:'crew' })) {
    const actor = await isolatedPortrait(page,person,sheet,2172);
    result[person] = await actor.evaluate(({ render, gl, face, relaxed }) => {
      render(face, { ...relaxed, nod:0, turn:0, breath:.5, blink:1, jaw:0, wide:0, round:0 });
      return face.eyes.map(lid => {
        const left = lid[0][0], span = lid.at(-1)[0]-left;
        const top = Math.min(...lid.map(point => point[1])), bottom = Math.max(...lid.map(point => point[2]));
        const x = Math.round(3*left), y = Math.round(3*(top-20)), w = Math.round(3*span), h = Math.round(3*(bottom-top+28));
        const pixels = new Uint8Array(w*h*4);
        gl.readPixels(x,2172-y-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        const rows = value => Array.from({ length:h }, (_,row) => Array.from({ length:w }, (_,col) =>
          value(4*((h-1-row)*w+col))));
        return {
          light:rows(i => .3*pixels[i]+.59*pixels[i+1]+.11*pixels[i+2]),
          redness:rows(i => pixels[i]/Math.max(1,pixels[i+1])),
        };
      });
    });
  }
  return result;
}

const mean = values => values.reduce((sum,value) => sum+value,0)/values.length;

// Where the lids meet, in each column: the darkest row at the lower end of the lid.
// The lashes that hang from there can be as dark, so look from above. A single
// lash does not move the line.
function contactLine(picture) {
  const line = picture[0].map((_,x) => {
    let darkest = 63;
    for (let y=63; y<picture.length-12; y++) if (picture[y][x]<picture[darkest][x]) darkest = y;
    const lid = mean(picture.slice(darkest-39,darkest-30).map(row => row[x]));
    const dark = picture[darkest][x]+.4*(lid-picture[darkest][x]);
    let edge = darkest-30;
    while (picture[edge][x]>=dark) edge++;
    let row = edge;
    for (let y=edge; y<=Math.min(darkest,edge+5); y++) if (picture[y][x]<picture[row][x]) row = y;
    return row;
  });
  return line.map((_,x) => {
    const around = line.slice(Math.max(0,x-4),x+5).sort((a,b) => a-b);
    return around[around.length>>1];
  });
}

// The mean over a square of 3 units on the lid, `up` units above the line
// where the lids meet. Pores average out.
function onLid(picture, line, x, up) {
  const y = line[x]-3*up;
  return mean(picture.slice(y-4,y+5).map(row => mean(row.slice(x-4,x+5))));
}

test('no streak in another colour crosses a shut lid', async ({ page }) => {
  // The skin under the eye lends the lid its texture. Its crease used to
  // come along as an orange diagonal. Wrinkles may be darker, not redder.
  // On fair skin a weaker streak shows.
  const people = await shutEyes(page);
  for (const [person, eyes] of Object.entries(people)) for (const [i,{ light, redness }] of eyes.entries()) {
    const line = contactLine(light), width = line.length;
    let streak = 0;
    // The soft shade of the lashes ends five rows above the line.
    for (let x=Math.round(.2*width); x<.8*width; x+=3) for (let up=6; up<14; up++) {
      const beside = (onLid(redness,line,x-15,up)+onLid(redness,line,x+15,up))/2;
      streak = Math.max(streak,Math.abs(1-onLid(redness,line,x,up)/beside));
    }
    expect.soft(streak, `${person}, eye ${i}: strongest change of colour`).toBeLessThan(person==='hana' ? .05 : .1);
  }
});

test('a shut lid has volume', async ({ page }) => {
  // A lid over the ball of the eye crests and sinks into the fold. On a
  // flat sheet the light only runs evenly from the lashes to the brow.
  const people = await shutEyes(page);
  for (const [person, eyes] of Object.entries(people)) for (const [i,{ light }] of eyes.entries()) {
    const line = contactLine(light), width = line.length;
    const columns = Array.from({ length:12 }, (_,k) => Math.round((.3+.4*k/11)*width));
    const profile = Array.from({ length:19 }, (_,k) => mean(columns.map(x => onLid(light,line,x,3+k))));
    const bend = profile.map((value,k) => (value-profile[0]-(profile.at(-1)-profile[0])*k/18)/mean(profile));
    const relief = Math.max(...bend)-Math.min(...bend);
    expect.soft(relief, `${person}, eye ${i}: relief of the lid`).toBeGreaterThan(.1);
  }
});

test('the sunlit lids of Mara and Malik darken towards the lashes', async ({ page }) => {
  // The light falls off over the ball of the eye. Too wide a blur evens
  // it out and leaves a brown sheet, even with a fold drawn on it.
  const people = await shutEyes(page);
  for (const person of ['engineer','pilot']) {
    const { light } = people[person][1];
    const line = contactLine(light), width = line.length;
    const across = (low, high) => mean([.3,.4,.5,.6,.7].flatMap(share =>
      Array.from({ length:high-low+1 }, (_,k) => onLid(light,line,Math.round(share*width),low+k))));
    const fall = 1-across(5,7)/across(17,21);
    expect.soft(fall, `${person}: darker near the lashes than under the brow by`).toBeGreaterThan(.18);
  }
});

test('shut lids meet in a thin line up to the inner corner', async ({ page }) => {
  const people = await shutEyes(page);
  for (const [person, eyes] of Object.entries(people)) for (const [i,{ light:shut }] of eyes.entries()) {
    const line = contactLine(shut);
    const thickness = line.map((y,x) => {
      // Only the black core counts, not the soft shade of the lashes
      // around it: up to a sixth of the way to the skin of the lid.
      const dark = (5*shut[y][x]+mean(shut.slice(y-24,y-15).map(row => row[x])))/6;
      let rows = 1;
      for (let up=y-1; up>=0 && shut[up][x]<dark; up--) rows++;
      for (let down=y+1; down<shut.length && shut[down][x]<dark; down++) rows++;
      return rows/3;
    });
    // Leave out the outer third, where the painted shade of the temple
    // and the lower lashes run into the line.
    const near = i===0 ? thickness.slice(Math.round(.35*line.length),-3) : thickness.slice(3,Math.round(.65*line.length));
    // The upper lashes hang from the line. Between them it is as thin as it really
    // is, in every stretch up to the inner corner.
    const stretch = Math.ceil(near.length/5);
    for (let from=0; from<near.length; from+=stretch) {
      const sorted = near.slice(from,from+stretch).sort((a,b) => a-b);
      expect.soft(sorted[Math.floor(.4*sorted.length)], `${person}, eye ${i}, stretch ${from/stretch}: thickness of the line in portrait units`).toBeLessThan(3.6);
    }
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
  // Everything may still be loading, and she fades in before her first word. The
  // shot is long enough to wait for both.
  await page.waitForFunction(() => window.recordings.shipyard?.currentTime > .1 && window.corner() > .04,
    null,{ timeout:20000 });
  await page.evaluate(() => {
    const { shipyard } = window.recordings;
    shipyard.currentTime = shipyard.duration-2.5;
  });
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
    while (await title.textContent() !== 'A call from engineering') {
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

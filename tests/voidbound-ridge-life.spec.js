const { test, expect } = require('@playwright/test');

// How the picture of young Sophia answers to her small movements. Replace the
// module that decides about them, hold the moment, and change only the pose.
// The camera, the wind and the authored acting are then the same every time.
const still = { pitch:0, yaw:0, sway:0, blink:0, glance:[0,0] };

test.beforeEach(async ({ page }) => {
  await page.route('**/voidbound/ridge-life.mjs*',route => route.fulfill({
    contentType:'text/javascript', body:'export const observerLife = () => window.pose;' }));
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const ready = await page.evaluate(async still => {
    window.pose = still;
    const [{ createVista },{ sceneTime }] = await Promise.all([
      import('/js/voidbound/vista.mjs'), import('/js/voidbound/edit.mjs')]);
    const width = 1280, height = 720;
    const paint = createVista(() => {},width);
    const stage = document.createElement('div');
    const picture = document.createElement('canvas');
    picture.width = width;
    picture.height = height;
    const ctx = picture.getContext('2d',{ willReadFrequently:true });
    window.brightnessAt = async (time,pose) => {
      window.pose = pose;
      const deadline = performance.now()+20000;
      while (!paint(stage,'lost',sceneTime('lost',time),0,undefined,undefined,undefined,time)) {
        if (paint.needsFallback() || performance.now() > deadline) return;
        await new Promise(resolve => setTimeout(resolve,30));
      }
      ctx.drawImage(stage.querySelector('canvas'),0,0,width,height);
      const { data } = ctx.getImageData(0,0,width,height);
      return Float32Array.from({ length:width*height },(_,i) => .3*data[i*4]+.59*data[i*4+1]+.11*data[i*4+2]);
    };
    return !!await window.brightnessAt(11,still);
  },still);
  test.skip(!ready,'No WebGL2 device for the film.');
});

// Where small pieces of the picture, given as [x, y], go when the pose changes.
async function moved(page, time, change, pieces) {
  const places = await page.evaluate(async ({ time,still,pose,pieces }) => {
    const width = 1280, half = 9, reach = 16;
    const before = await window.brightnessAt(time,still), after = await window.brightnessAt(time,pose);
    return pieces.map(([x,y]) => {
      let best = Infinity, place;
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        let error = 0;
        for (let v = -half; v <= half; v++) for (let u = -half; u <= half; u++)
          error += (after[(y+dy+v)*width+x+dx+u]-before[(y+v)*width+x+u])**2;
        if (error < best) { best = error; place = [dx,dy]; }
      }
      return place;
    });
  },{ time,still,pose:{ ...still,...change },pieces:Object.values(pieces) });
  return Object.fromEntries(Object.keys(pieces).map((name,i) => [name,places[i]]));
}

const apart = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const nowhere = [0,0];

// Neighbours on the head that a viewer would see part: skin beside hair.
const face = { nose:[550,235], mole:[659,254], ear:[838,322], hairAtEar:[805,285],
  forehead:[590,50], hairline:[640,75], collar:[440,490], cord:[422,570] };

test('when her head turns, hair and ear turn with her face and her collar stays', async ({ page }) => {
  for (const [name,change] of [['chin up',{ pitch:-.05 }],['to the side',{ yaw:.05 }]]) {
    const to = await moved(page,11,change,face);
    expect(apart(to.nose,nowhere),name+': the nose moves').toBeGreaterThan(7);
    expect(apart(to.ear,to.hairAtEar),name+': the hair slides on the ear').toBeLessThan(5);
    expect(apart(to.forehead,to.hairline),name+': the hair slides on the forehead').toBeLessThan(4);
    expect(apart(to.collar,nowhere),name+': the collar moves').toBeLessThan(2);
    expect(apart(to.cord,nowhere),name+': the jacket moves').toBeLessThan(2);
  }
  const { nose } = await moved(page,11,{ pitch:-.05 },face);
  expect(nose[1],'negative pitch raises the chin').toBeLessThan(-7);
});

test('when her weight shifts, head and shoulders move as one', async ({ page }) => {
  const to = await moved(page,11,{ sway:12 },face);
  for (const [name,place] of Object.entries(to)) {
    expect(place[0],name).toBeGreaterThan(3);
    expect(apart(place,to.nose),name+' parts from the nose').toBeLessThan(2);
  }
});

test('at the telescope her feet stay where they are when her weight shifts', async ({ page }) => {
  const body = { head:[818,152], hood:[805,215], hem:[757,385], shoe:[780,608] };
  const swayed = await moved(page,3,{ sway:6 },body);
  for (const name of ['head','hood','hem']) expect(swayed[name][0],name).toBeGreaterThan(3);
  expect(swayed.shoe).toEqual(nowhere);
  const looksUp = await moved(page,3,{ pitch:-.12 },body);
  expect(apart(looksUp.head,nowhere),'the head moves').toBeGreaterThan(1);
  expect(apart(looksUp.hood,nowhere),'the hood stays').toBeLessThan(1.5);
});

test('a blink covers both eyes and nothing else moves', async ({ page }) => {
  const dark = await page.evaluate(async still => {
    const count = async blink => {
      const picture = await window.brightnessAt(11,{ ...still,blink });
      // The middle of both irises.
      return [[509,148],[645,160]].map(([x,y]) => {
        let pixels = 0;
        for (let v = -8; v <= 8; v++) for (let u = -10; u <= 10; u++) if (picture[(y+v)*1280+x+u] < 45) pixels++;
        return pixels;
      });
    };
    return { open:await count(0), shut:await count(1) };
  },still);
  dark.open.forEach((pixels,eye) => {
    expect(pixels,'an open eye shows its iris').toBeGreaterThan(80);
    expect(dark.shut[eye],'the lid covers it').toBeLessThan(.35*pixels);
  });
  const to = await moved(page,11,{ blink:1 },{ nose:face.nose, ear:face.ear });
  expect(to).toEqual({ nose:nowhere, ear:nowhere });
});

test('her gaze wanders inside the open eye', async ({ page }) => {
  const shift = await page.evaluate(async still => {
    const row = async glance => {
      const picture = await window.brightnessAt(11,{ ...still,glance });
      let weight = 0, sum = 0;
      for (let y = 154; y <= 164; y++) for (let x = 618; x <= 674; x++) {
        const dark = Math.max(0,60-picture[y*1280+x]);
        weight += dark;
        sum += dark*x;
      }
      return sum/weight;
    };
    return await row([5,0])-await row([-5,0]);
  },still);
  // The lashes are as dark as the iris and stay, so they hold the mean back.
  expect(shift).toBeGreaterThan(1);
});

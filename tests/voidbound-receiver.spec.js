const { test, expect } = require('@playwright/test');

test('the captain answers Sophia on the private channel before addressing the ship', async ({ page }) => {
  // Exercise a real continuous handoff, including the reduced-motion path
  // where no animation frame can be relied on to change the chapter.
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const button = name => page.getByRole('button', { name, exact:true });
  const room = page.getByRole('dialog', { name:'Private channel' });
  const ship = page.getByRole('dialog', { name:'Twelve seconds' });
  const order = ship.getByText(/All hands, brace for the jump/);
  await button('Play intro').click();
  await button('Pause dialogue').click();
  for (let i=0; i<3; i++) await button('Next scene').click();
  await expect(room).toBeVisible();
  await button('Resume dialogue').click();
  await expect(room.getByText(/What might be waiting for us there/)).toBeVisible({ timeout:12000 });
  await expect(room.getByText(/Let’s go and find out/)).toBeVisible({ timeout:12000 });
  await expect(room.locator('[data-speaker="captain"]')).toHaveCount(0);
  await expect(order).toBeVisible();
  await page.mouse.move(50,50);
  await button('Pause dialogue').click();
  await button('Previous scene').click();
  await expect(room).toBeVisible();
  await button('Next scene').click();
  await expect(order).toBeVisible();
  await expect(ship.getByText(/Let’s go and find out/)).not.toBeVisible();
});

// Capture both close-ups at their common camera scale. Sample this
// browser's own output so the checks need no device-specific bitmaps.
async function prepareCamera(page) {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no skeletal animation.');
  return page.evaluateHandle(async () => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const actors = await createCloseups();
    const stage = document.createElement('div');
    const camera = createVista(() => {},1680);
    const frame = document.createElement('canvas');
    frame.width = 920;
    frame.height = 757;
    const ctx = frame.getContext('2d', { willReadFrequently:true });

    return async (id,seconds,time) => {
      const shot = { ...prologue.find(s => s.id === id) };
      if (id === 'crossing') shot.scene = 'signal';
      const pose = { ...actors.receiver(shot,time), nod:0, incline:0 };
      while (!camera(stage,shot.scene,seconds,0,undefined,pose)) {
        if (camera.needsFallback()) throw new Error(shot.title+' could not render');
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(stage.querySelector('canvas'),-752,0,1672,941);
      return ctx;
    };
  });
}

test('the private reply moves Minho’s own mouth without pulling his ear or fingers', async ({ page }) => {
  const camera = await prepareCamera(page);
  const [lips, fingers, receiver, nose] = await camera.evaluate(async render => {
    // Hold the lighting and angle fixed while he pronounces a vowel.
    async function capture(time) {
      const ctx = await render('crossing',14,time);
      return [[327,350,102,52],[545,316,140,85],[555,210,40,52],[316,282,65,35]]
        .map(box => ctx.getImageData(...box).data);
    }
    const rest = await capture(1.65);
    const vowel = await capture(1.2);
    return rest.map((pixels,i) => pixels.reduce((n,v,j) => n+(Math.abs(v-vowel[i][j])>15),0));
  });
  expect(lips).toBeGreaterThan(500);
  expect(fingers).toBe(0);
  expect(receiver).toBe(0);
  expect(nose).toBe(0);
});

function trackLandmarks(camera,scene,times,points) {
  return camera.evaluate(async (render,{scene,times,points}) => {
    async function capture(seconds) {
      const ctx = await render(scene,seconds,-1);
      return ctx.getImageData(0,0,920,757).data;
    }
    const first = await capture(0);
    // Track a 15-pixel patch around each landmark. Green is least
    // affected by the changing red emergency lights on the skin.
    function locate(frame,x,y) {
      let best = Infinity, offset;
      for (let dy=-18; dy<=18; dy++) for (let dx=-18; dx<=18; dx++) {
        let error = 0;
        for (let v=y-7; v<=y+7; v++) for (let u=x-7; u<=x+7; u++) {
          const p = (920*v+u)*4+1;
          error += (first[p]-frame[p+(920*dy+dx)*4])**2;
        }
        if (error < best) { best = error; offset = [dx,dy]; }
      }
      return offset;
    }
    const samples = [];
    for (const t of times) {
      const frame = await capture(t);
      samples.push(Object.fromEntries(Object.entries(points).map(([name,[x,y]]) =>
        [name,locate(frame,x,y)])));
    }
    return samples;
  },{scene,times,points});
}

test('the captain listens on the private channel without rocking his head and wrist', async ({ page }) => {
  const camera = await prepareCamera(page);
  const samples = await trackLandmarks(camera,'distress',[0,1.5,2.7,4.5,6,7.6,9,10.7,12.2,13.7],{
    nose:[342,300], grip:[626,314], receiver:[560,245],
  });
  // At this scale the earpiece light is about ten pixels wide. He
  // looks up when Sophia speaks, but the grip should stay within it.
  for (const key of ['nose','grip','receiver']) {
    const heights = samples.map(frame => frame[key][1]);
    const travel = Math.max(...heights)-Math.min(...heights);
    expect(travel,key).toBeLessThan(10);
    expect(travel,key).toBeGreaterThan(1);
  }
  for (const {grip,receiver} of samples) {
    expect(Math.hypot(grip[0]-receiver[0],grip[1]-receiver[1])).toBeLessThan(3);
  }
});

test('Mara’s grip follows the headset while the supporting fingers stay on the console', async ({ page }) => {
  const camera = await prepareCamera(page);
  const motions = await trackLandmarks(camera,'air-loss',[1.4,2.4,6.8,8.2,11.8,15.1,16.5,17.3],{
    tip:[338,319], joint:[291,307], radio:[296,276],
    cuff:[197,603], sleeve:[187,621],
    palm:[792,634], thumb:[703,677], nail:[797,704],
  });
  const separation = ([x,y],[u,v]) => Math.hypot(x-u,y-v);
  // Fixed bone lengths alone allow an apparent contraction if the arm
  // swings towards the lens. With the grip held, the tip and cuff
  // seam are two high-contrast ends of the same reach in the picture.
  const spans = motions.map(({tip,cuff}) =>
    Math.hypot(338-197+tip[0]-cuff[0],319-603+tip[1]-cuff[1]));
  expect(Math.max(...spans)-Math.min(...spans)).toBeLessThan(3);
  expect(Math.max(...motions.map(m => Math.hypot(...m.tip)))).toBeGreaterThan(4);
  for (const {tip,joint,radio,cuff,sleeve,palm,thumb,nail} of motions) {
    expect(separation(tip,joint)).toBeLessThan(2.5);
    expect(separation(tip,radio)).toBeLessThan(3);
    // The elbow bears weight. Cloth either side of the seam must
    // stay together, even when the wrist follows a head turn.
    expect(separation(cuff,sleeve)).toBeLessThan(2.5);
    expect(Math.hypot(...cuff)).toBeLessThan(4);
    for (const anchor of [palm,thumb,nail]) expect(Math.hypot(...anchor)).toBeLessThan(1.5);
  }
});

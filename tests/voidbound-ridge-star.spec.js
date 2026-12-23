const { test, expect } = require('@playwright/test');
const { replaceExport, openFilm, startFilm } = require('./helpers/young-sophia.js');
const { installFlashScreen, flashLimit } = require('./helpers/flash-screen');

// The counting star of the first scene: over the hill, as a light in the eye of
// young Sophia, and over the Earth.

test('the star over the hill and the light in her eye dim at the same moments', async ({ page }) => {
  test.skip(!await openFilm(page),'No WebGL2 device for the film.');
  const light = await page.evaluate(async () => {
    // How much light the film takes from a part of the picture at a moment.
    const lost = async (time,[x0,y0,x1,y1]) => {
      const [film,full] = [await window.brightnessAt(time),await window.brightnessAt(time,0)];
      let most = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) most = Math.max(most,full[y*1280+x]-film[y*1280+x]);
      return most;
    };
    const hill = [240,120,300,170], eyes = [380,60,760,240], list = [];
    for (const [part,starts] of [[hill,[.9,1.33,2.47,5.33,7.76]],[eyes,[9.91,11.05,11.48,13.2]]])
      for (const start of starts) list.push({ start, before:await lost(start-.05,part), deep:await lost(start+.12,part) });
    return list;
  });
  for (const { start,before,deep } of light) {
    expect(before,`before ${start}`).toBeLessThan(2);
    expect(deep,`in the dim at ${start}`).toBeGreaterThan(40);
  }
});

test('through the whole dissolve the light in the eye at the left lies on the star, and both dim as one', async ({ page }) => {
  test.setTimeout(120_000);
  const wide = 3456;
  // Shows her alone, so that only her light is measured.
  await replaceExport(page,'discovery.mjs','memoryExposure','return story => window.alone ? 1 : original(story);');
  test.skip(!await openFilm(page),'No WebGL2 device for the film.');
  await startFilm(page,wide);
  const pictures = await page.evaluate(async wide => {
    const { starPlace } = await import('/js/voidbound/discovery.mjs');
    const { sceneTime,timing } = await import('/js/voidbound/edit.mjs');
    const { dimming } = await import('/js/voidbound/count.mjs');
    const shot = (await import('/js/voidbound/narrative.mjs')).prologue.find(({ id }) => id === 'lost');
    window.alone = true;
    const list = [];
    for (let time = 13.35; time <= 14.9; time += 1/12) {
      const picture = await window.brightnessAt(time);
      const [x0,y0] = starPlace(sceneTime('lost',timing('lost').lead/1000+time)).map(v => v*wide/1672);
      let most = 0, x = x0, y = y0;
      // The middle of its bright core.
      for (let round = 0; round < 4; round++) {
        let sum = 0, across = 0, down = 0;
        for (let v = Math.round(y)-9; v <= y+9; v++) for (let u = Math.round(x)-9; u <= x+9; u++) {
          const value = picture[v*wide+u];
          most = Math.max(most,value);
          const weight = Math.max(0,value-.8*most);
          sum += weight; across += weight*(u+.5); down += weight*(v+.5);
        }
        [x,y] = [across/sum,down/sum];
      }
      // What a dim would take from her other eye tells on which side that is.
      const full = await window.brightnessAt(time,0), dark = await window.brightnessAt(time,1);
      let other = 0, side = 0;
      for (let v = Math.round(y0)-90; v < y0+130; v++) for (let u = Math.round(x0)-480; u < x0+480; u++) {
        const lost = full[v*wide+u]-dark[v*wide+u];
        if (Math.abs(u-x0) > 120 && lost > other) [other,side] = [lost,u-x0];
      }
      list.push({ time, other, side, apart:Math.hypot(x-x0,y-y0), most, dimmed:dimming(shot,time) });
    }
    return list;
  },wide);
  for (const { time,apart,other,side } of pictures) {
    expect(apart,`pixels apart at ${time}`).toBeLessThan(.6);
    expect(other,`the other eye dims too at ${time}`).toBeGreaterThan(40);
    expect(side,`her other eye is to the right at ${time}`).toBeGreaterThan(120);
  }
  const full = pictures.filter(({ dimmed }) => dimmed < .05), deep = pictures.filter(({ dimmed }) => dimmed > .8);
  expect(Math.max(...deep.map(({ most }) => most))).toBeLessThan(Math.min(...full.map(({ most }) => most))-20);
});

// What the page asks the film to show, and when.
const watch = page => replaceExport(page,'vista.mjs','createVista',`return (...given) => {
  const paint = original(...given);
  window.asked = [];
  return Object.assign((...moment) => {
    const [,scene,seconds,count] = moment, now = performance.now()/1000, shown = paint(...moment);
    if (shown && scene) window.asked.push({ now, scene, seconds, count });
    return shown;
  },paint);
};`);
// The deepest moments of the dims: when they were drawn, and where the clock of
// the scene stood. A picture drawn late still says which moment it shows.
async function dimsWithin(page, seconds) {
  await page.waitForFunction(() => window.asked?.length);
  await page.evaluate(() => { window.asked = window.asked.slice(-1); });
  await page.waitForTimeout(1000*seconds);
  return page.evaluate(() => {
    const { asked } = window, found = [];
    asked.forEach(({ now,seconds:moment,count },i) => {
      if (i && asked[i+1] && count > .5 && count >= asked[i-1].count && count > asked[i+1].count) found.push({ drawn:now-asked[0].now, moment:moment-asked[0].seconds });
    });
    return found;
  });
}
const hasFilm = page => page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));

test.describe('on the page', () => {
  test.use({ reducedMotion:'no-preference' });

  test('the star counts before the film begins, and stands still with less motion', async ({ page }) => {
    await watch(page);
    await page.goto('/games/stargazer/');
    test.skip(!await hasFilm(page),'No WebGL2 device for the film.');
    await page.waitForFunction(() => window.asked?.some(({ count }) => count > .5));
    const found = await dimsWithin(page,5);
    expect(found.length).toBeGreaterThan(4);
    await page.getByRole('button',{ name:'Reduce motion', exact:true }).first().click();
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.asked = []; });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.asked.length)).toBe(0);
  });

  test('pressing play during a dim neither stops the star nor makes it jump', async ({ page }) => {
    await watch(page);
    await page.goto('/games/stargazer/');
    test.skip(!await hasFilm(page),'No WebGL2 device for the film.');
    const seen = await page.evaluate(async () => {
      const play = [...document.querySelectorAll('button')].find(({ textContent }) => textContent.trim() === 'Play intro');
      const next = () => new Promise(requestAnimationFrame);
      // The second group, so that a rest and a group have gone before.
      let dims = 0, was = 0;
      for (;;) {
        const { count = 0 } = window.asked?.at(-1) ?? {};
        if (count > .5 && was <= .5) dims++;
        was = count;
        if (dims === 4 && count > .5) break;
        await next();
      }
      const pressed = performance.now()/1000;
      play.click();
      await new Promise(resolve => setTimeout(resolve,2500));
      return window.asked.filter(({ now }) => now > pressed-.05).map(({ now,count }) => [now-pressed,count]);
    });
    // The dim ends within its quarter of a second, and there is light and dark again soon.
    const pictures = seen.filter(([time]) => time < .3);
    expect(pictures.length,'pictures in the first 0.3 s').toBeGreaterThan(4);
    pictures.slice(1).forEach(([time,count],i) => {
      if (time-pictures[i][0] < .034) expect(Math.abs(count-pictures[i][1]),`the star jumps ${time} s after the press`).toBeLessThan(.5);
    });
    expect(Math.min(...pictures.map(([,count]) => count))).toBeLessThan(.1);
    expect(Math.max(...seen.filter(([time]) => time > .3).map(([,count]) => count)),'the star counts on').toBeGreaterThan(.5);
  });

  test('silent scenes that count keep the pace they have with voices', async ({ page }) => {
    test.slow();
    await watch(page);
    await page.goto('/games/stargazer/');
    test.skip(!await hasFilm(page),'No WebGL2 device for the film.');
    await page.waitForFunction(() => window.asked?.length);
    for (const id of ['lost','crossing','air-loss']) {
      const pace = await page.evaluate(async id => {
        const { project } = await import('/js/voidbound/motion.mjs');
        const { prologue } = await import('/js/voidbound/narrative.mjs');
        const { sceneTime } = await import('/js/voidbound/edit.mjs');
        const shot = prologue.find(shot => shot.id === id);
        window.asked = [];
        project(shot,undefined,shot.scene);
        // The page can stand still while it loads. Measure over two seconds of
        // even pictures, and read from the scene's own clock how far the voice
        // would be.
        let first, last;
        do {
          await new Promise(resolve => setTimeout(resolve,50));
          const gap = window.asked.findLastIndex(({ now },i,all) => i && now-all[i-1].now > .2);
          first = window.asked.slice(Math.max(gap,0)+3).find(({ seconds }) => seconds > .05);
          last = window.asked.at(-1);
        } while (!(first && last.now-first.now > 2));
        const real = last.now-first.now;
        let at = 0;
        while (sceneTime(id,at) < first.seconds) at += .005;
        return { seen:(last.seconds-first.seconds)/real, voiced:(sceneTime(id,at+real)-sceneTime(id,at))/real };
      },id);
      expect(Math.abs(pace.seen-pace.voiced),`${id}: ${JSON.stringify(pace)}`).toBeLessThan(.15);
    }
  });

  test('silent readers see the count from the start and in its real rhythm', async ({ page }) => {
    await watch(page);
    await page.goto('/games/stargazer/');
    test.skip(!await hasFilm(page),'No WebGL2 device for the film.');
    await page.getByRole('button',{ name:'Read silently', exact:true }).click();
    const found = await dimsWithin(page,4);
    expect(found.length).toBeGreaterThan(3);
    // A beat between two dims of a group, and a clear rest between groups. A
    // slow machine can miss a dim.
    const gaps = clock => found.slice(1).map((dim,i) => dim[clock]-found[i][clock]);
    const usual = list => list.toSorted((a,b) => a-b)[list.length-1>>1];
    const drawn = gaps('drawn'), moments = gaps('moment');
    expect(Math.abs(usual(drawn)-.43),`dims at ${JSON.stringify(found)}`).toBeLessThan(.09);
    expect(Math.max(...moments)/usual(moments),`dims at ${JSON.stringify(found)}`).toBeGreaterThan(2.3);
  });
});

test('the first scene does not flash until the Earth has taken over', async ({ page }) => {
  test.setTimeout(300_000);
  test.skip(!await openFilm(page),'No WebGL2 device for the film.');
  await page.evaluate(installFlashScreen);
  const busiest = await page.evaluate(() => window.busiestFlashingField(0,16,window.pictureAt));
  expect(busiest).toBeLessThan(flashLimit);
});

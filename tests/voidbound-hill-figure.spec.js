const { test, expect } = require('@playwright/test');

// Young Sophia on the hill, seen from behind, in the first shot of the film.
// The pictures themselves are measured, at the camera of the film.
// The film only chooses its light version for a screen, never for a picture
// of a fixed width. SCREEN puts the stage on the page for that.
async function openFilm(page, width, { screen = false } = {}) {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const ready = await page.evaluate(async ({ width,screen }) => {
    const [{ createVista },{ sceneTime,timing }] = await Promise.all([import('/js/voidbound/vista.mjs'),import('/js/voidbound/edit.mjs')]);
    const lead = timing('lost').lead/1000, height = width*9/16;
    const paint = createVista(() => {},screen ? undefined : width), stage = document.createElement('div');
    if (screen) {
      stage.style.cssText = `position:fixed;inset:0 auto auto 0;width:${width}px;height:${height}px;z-index:99`;
      document.body.append(stage);
    }
    const picture = document.createElement('canvas');
    Object.assign(picture,{ width,height });
    const ctx = picture.getContext('2d',{ willReadFrequently:true });
    // Region in fractions of the picture. On the start page the scene's
    // seconds run on while the time stands still.
    window.shotAt = async (time, [x,y,w,h], seconds = lead+time) => {
      const until = performance.now()+25000;
      while (!paint(stage,'lost',sceneTime('lost',seconds),0,undefined,undefined,undefined,time)) {
        if (paint.needsFallback() && performance.now() > until-20000 || performance.now() > until) return;
        await new Promise(resolve => setTimeout(resolve,30));
      }
      ctx.drawImage(stage.querySelector('canvas'),0,0,width,height);
      return ctx.getImageData(Math.round(x*width),Math.round(y*height),Math.round(w*width),Math.round(h*height));
    };
    window.filmContext = () => stage.querySelector('canvas').getContext('webgl2');
    return !!await window.shotAt(3,[0,0,.01,.01]);
  },{ width,screen });
  test.skip(!ready,'No WebGL2 device for the film.');
}
// The share of all light and dark in a region that lies between neighbouring
// pixels. An enlarged picture has none of it.
const fineness = (page, region) => page.evaluate(async region => {
  const { data,width,height } = await window.shotAt(3,region);
  const light = (x,y) => { const o = (y*width+x)*4; return data[o]+data[o+1]+data[o+2]; };
  const mean = data.reduce((sum,v,i) => i%4 === 3 ? sum : sum+v,0)/(width*height);
  let fine = 0, all = 0;
  for (let y = 1; y < height-1; y++) for (let x = 1; x < width-1; x++) {
    fine += (light(x,y)-(light(x-1,y)+light(x+1,y)+light(x,y-1)+light(x,y+1))/4)**2;
    all += (light(x,y)-mean)**2;
  }
  return Math.sqrt(fine/all);
},region);

test('hem and seams of her jacket are drawn as fine as the screen shows', async ({ page }) => {
  await openFilm(page,3456);
  // The gathered hem on her right, at the screen of the owner.
  expect(await fineness(page,[.625,.52,.02,.04])).toBeGreaterThan(.24);
});

// How far the film is from a drawing four times as fine in each direction,
// on the edges of what is dark against the night. That drawing, averaged over
// a pixel, is what a perfect camera would show. Only pixels with dark hair and
// bright sky in them count, so that the stars have no say.
const stepsOnEdges = (page, region) => page.evaluate(async region => {
  const [{ createVista },{ sceneTime,timing }] = await Promise.all([import('/js/voidbound/vista.mjs'),import('/js/voidbound/edit.mjs')]);
  const width = 960, finer = 4, lead = timing('lost').lead/1000, off = [];
  const [x,y,w,h] = region.map((v,k) => Math.round(v*(k%2 ? width*9/16 : width)));
  const cameras = [1,finer].map(size => ({ size, paint:createVista(() => {},size*width), stage:document.createElement('div') }));
  async function blue({ size,paint,stage }, time) {
    while (!paint(stage,'lost',sceneTime('lost',lead+time),0,undefined,undefined,undefined,time)) await new Promise(resolve => setTimeout(resolve,30));
    const ctx = Object.assign(document.createElement('canvas'),{ width:w*size,height:h*size }).getContext('2d',{ willReadFrequently:true });
    ctx.drawImage(stage.querySelector('canvas'),-x*size,-y*size);
    const { data } = ctx.getImageData(0,0,w*size,h*size);
    return (u,v) => data[(v*w*size+u)*4+2];
  }
  for (const time of [2,3.5,5]) {
    const shown = await blue(cameras[0],time), fine = await blue(cameras[1],time);
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      const parts = Array.from({ length:finer*finer },(_,i) => fine(u*finer+i%finer,v*finer+(i/finer|0)));
      if (Math.min(...parts) < 22 && Math.max(...parts) > 60) off.push(Math.abs(shown(u,v)-parts.reduce((sum,b) => sum+b,0)/parts.length));
    }
  }
  return { edges:off.length, steps:off.reduce((sum,v) => sum+v,0)/off.length };
},region);

test('no hair of her ponytail shows steps', async ({ page }) => {
  await openFilm(page,960);
  const { edges,steps } = await stepsOnEdges(page,[.61,.27,.09,.13]);
  expect(edges).toBeGreaterThan(200);
  // All-or-nothing hairs come to 13, soft ones drawn no finer than the film to 8.
  expect(steps).toBeLessThan(6.5);
});

test('the outline of her sleeve runs against the night without steps', async ({ page }) => {
  await openFilm(page,3456);
  // Where the blue night goes over into warm cloth, row by row, to a fraction
  // of a pixel. A smooth outline lies on a gentle curve. One with steps stands
  // still for some rows and then jumps by a pixel.
  const astray = await page.evaluate(async () => {
    const { data,width,height } = await window.shotAt(3,[.56,.44,.05,.1]), at = [], away = [];
    const warm = (x,y) => data[(y*width+x)*4]-data[(y*width+x)*4+2];
    for (let y = 0; y < height; y++) {
      // From inside the sleeve outwards. Beyond it stands the telescope.
      let x = Math.round(.6*width);
      while (x > 0 && warm(x-1,y) > 0) x--;
      at.push(x-warm(x,y)/(warm(x,y)-warm(x-1,y)));
    }
    // Away from the parabola through the ten rows above and below.
    const reach = 10, rows = Array.from({ length:2*reach+1 },(_,k) => k-reach);
    const sum = f => rows.reduce((total,k) => total+f(k),0), two = sum(k => k*k), four = sum(k => k**4), all = rows.length;
    for (let y = reach; y < height-reach; y++) {
      const mean = sum(k => at[y+k]), bent = sum(k => k*k*at[y+k]);
      away.push(Math.abs(at[y]-(four*mean-two*bent)/(all*four-two*two)));
    }
    return away.sort((a,b) => a-b)[away.length>>1];
  });
  // Hard edges come to .16 and more, an edge one texel wide to .09.
  expect(astray,'pixels away from a smooth line').toBeLessThan(.08);
});

test('her body keeps the outline it had in the painting', async ({ page }) => {
  await openFilm(page,3456);
  // Height in the picture and where the warm cloth of her left side begins.
  const painted = [[.47,.5787],[.50,.5807],[.53,.5842]];
  const found = await page.evaluate(async rows => {
    const at = [];
    for (const [y] of rows) {
      const { data,width } = await window.shotAt(3,[.55,y,.06,.0006]);
      let x = 0;
      while (x < width && data[x*4] <= data[x*4+2]) x++;
      at.push(.55+x/3456);
    }
    return at;
  },painted);
  painted.forEach(([,x],i) => expect(Math.abs(found[i]-x)*3456,'pixels from the painted outline').toBeLessThan(7));
});

test('she shows the same picture when one seeks as when one plays', async ({ page }) => {
  await openFilm(page,1280);
  const differs = await page.evaluate(async () => {
    const region = [.5,.2,.25,.75], played = [];
    for (let i = 0; i <= 40; i++) played.push((await window.shotAt(5+i/30,region)).data.slice());
    const most = [];
    for (const i of [31,7,40,18]) {
      const { data } = await window.shotAt(5+i/30,region);
      most.push(data.reduce((sum,v,k) => Math.max(sum,Math.abs(v-played[i][k])),0));
    }
    return Math.max(...most);
  });
  expect(differs).toBeLessThanOrEqual(1);
});

test.describe('the start page', () => {
  test.use({ viewport:{ width:1280,height:720 }, reducedMotion:'no-preference' });

  // The share of the sky around her ponytail that changes on the screen.
  async function ponytailMoves(page) {
    const box = { x:810,y:190,width:130,height:110 }, pictures = [];
    for (let i = 0; i < 4; i++) {
      pictures.push((await page.screenshot({ clip:box })).toString('base64'));
      await page.waitForTimeout(700);
    }
    return page.evaluate(async pictures => {
      const pixels = await Promise.all(pictures.map(async data => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const ctx = new OffscreenCanvas(image.width,image.height).getContext('2d');
        ctx.drawImage(image,0,0);
        return ctx.getImageData(0,0,image.width,image.height).data;
      }));
      return pixels.slice(1).map((now,k) => {
        let changed = 0;
        for (let i = 2; i < now.length; i += 4) if (Math.abs(now[i]-pixels[k][i]) > 20) changed++;
        return changed/(now.length/4);
      });
    },pictures);
  }

  test('the wind blows in her hair, and rests for readers who want less motion', async ({ page }) => {
    await page.goto('/games/stargazer/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),'No WebGL2 device for the film.');
    await expect(page.locator('.orbital-view')).toBeVisible({ timeout:20000 });
    await page.waitForTimeout(2500);
    for (const share of await ponytailMoves(page)) expect(share).toBeGreaterThan(.01);
    await page.getByRole('button',{ name:'Reduce motion', exact:true }).first().click();
    await page.waitForTimeout(800);
    for (const share of await ponytailMoves(page)) expect(share).toBeLessThan(.001);
  });
});

test('pressing play in a gust makes neither hair nor flame nor grass nor sky jump', async ({ page }) => {
  await openFilm(page,1280);
  const { pressed,plain } = await page.evaluate(async () => {
    const { firstMoment } = await import('/js/voidbound/night-air.mjs');
    const { windAt } = await import('/js/voidbound/hill-wind.mjs');
    const whole = [0,0,1,1], step = 1/60;
    let gust = 25; while (windAt(gust) < .9) gust += .05;
    // How much of the picture changes from one frame to the next.
    let before; const changes = [];
    async function show(time, seconds) {
      const { data } = await window.shotAt(time,whole,seconds);
      if (before) { let sum = 0; for (let i = 0; i < data.length; i++) sum += Math.abs(data[i]-before[i]) > 12; changes.push(sum); }
      before = data.slice();
    }
    for (let i = 0; i < 120; i++) await show(firstMoment,gust-firstMoment+i*step);
    // The camera sets off with the film. How much that alone changes shows
    // the same film without a start page before it.
    async function film() {
      changes.length = 0;
      for (let i = 0; i < 70; i++) await show(firstMoment+i*step);
      return [...changes];
    }
    await show(firstMoment,gust-firstMoment+120*step);
    const pressed = await film();
    before = undefined;
    await window.shotAt(5,whole);
    const plain = [0,...await film()];
    return { pressed,plain };
  });
  pressed.forEach((change,i) => expect(change,`frame ${i+1} after the press`).toBeLessThan(i ? 1.35*plain[i] : 2000));
});

test('she comes back unchanged after the graphics card was lost', async ({ page }) => {
  await openFilm(page,1280);
  const differs = await page.evaluate(async () => {
    const region = [.5,.2,.25,.75], before = (await window.shotAt(3,region)).data.slice();
    const card = window.filmContext().getExtension('WEBGL_lose_context');
    card.loseContext();
    await new Promise(resolve => setTimeout(resolve,200));
    card.restoreContext();
    await new Promise(resolve => setTimeout(resolve,200));
    const { data } = await window.shotAt(3,region);
    return data.reduce((sum,v,i) => sum+Math.abs(v-before[i]),0)/data.length;
  });
  expect(differs).toBeLessThan(.2);
});

test('a weak device draws the same girl with a full ponytail', async ({ page }) => {
  // The body and the thick of the ponytail against the bright night.
  const mean = region => page.evaluate(async region => {
    const { data } = await window.shotAt(3,region), sum = [0,0,0];
    for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += data[i+k]/(data.length/4);
    return sum;
  },region);
  const regions = [[.5,.2,.25,.75],[.665,.29,.03,.05]];
  await openFilm(page,1280,{ screen:true });
  const full = [];
  for (const region of regions) full.push(await mean(region));
  await page.addInitScript(() => Object.defineProperty(navigator,'deviceMemory',{ get:() => 2 }));
  await openFilm(page,1280,{ screen:true });
  for (const [i,region] of regions.entries()) {
    const light = await mean(region);
    full[i].forEach((v,k) => expect(Math.abs(light[k]-v),`region ${i}, colour ${k}`).toBeLessThan(i ? 6 : 2.5));
  }
});

const { test, expect } = require('@playwright/test');

// Young Sophia looks up at the star with her hair in the evening wind.
// Measure the picture itself, with the camera of the opening film.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const ready = await page.evaluate(async () => {
    const [{ createVista },{ sceneTime }] = await Promise.all([
      import('/js/voidbound/vista.mjs'), import('/js/voidbound/edit.mjs')]);
    const paint = createVista(() => {},1280);
    const stage = document.createElement('div');
    const picture = document.createElement('canvas');
    picture.width = 1280;
    picture.height = 720;
    const ctx = picture.getContext('2d',{ willReadFrequently:true });
    window.hairAt = async (time,region) => {
      const deadline = performance.now()+20000;
      while (!paint(stage,'lost',sceneTime('lost',time),0,undefined,undefined,undefined,time)) {
        if (paint.needsFallback() || performance.now() > deadline) return;
        await new Promise(resolve => setTimeout(resolve,30));
      }
      ctx.drawImage(stage.querySelector('canvas'),0,0,1280,720);
      return ctx.getImageData(...region);
    };
    return !!await window.hairAt(9.2,[0,0,1,1]);
  });
  test.skip(!ready,'No WebGL2 device for the film.');
});

// Count the pixels of hair that nothing connects to her head, which fills the
// left side of the region. `kind` tells how to recognise the hair: `signal`
// grows with it, and above `clear` a viewer cannot miss it.
async function floatingHair(page, times, region, kind) {
  return page.evaluate(async ({ times,region,kind }) => {
    const [,,width,height] = region, reach = 16, sizes = [];
    for (const time of times) {
      const { data } = await window.hairAt(time,region);
      const signal = Float32Array.from({ length:width*height },(_,i) =>
        kind.weights.reduce((sum,weight,k) => sum+weight*data[i*4+k],0));
      const clear = i => signal[i] > kind.clear;
      // A strand may grow faint on its way. Compare it with the sky around it.
      const faint = i => {
        if (clear(i)) return true;
        const x = i%width, y = i/width|0, around = [];
        for (let v = Math.max(0,y-reach); v <= Math.min(height-1,y+reach); v += 4)
          for (let u = Math.max(0,x-reach); u <= Math.min(width-1,x+reach); u += 4)
            around.push(signal[v*width+u]);
        return signal[i] > around.sort((a,b) => a-b)[around.length>>1]+3;
      };
      const seen = new Uint8Array(width*height);
      const follow = start => {
        const queue = [start];
        let size = 0, leaves = false;
        seen[start] = 1;
        while (queue.length) {
          const i = queue.pop(), x = i%width, y = i/width|0;
          if (clear(i)) size++;
          leaves ||= y === height-1;
          for (let v = Math.max(0,y-2); v <= Math.min(height-1,y+2); v++)
            for (let u = Math.max(0,x-2); u <= Math.min(width-1,x+2); u++) {
              const n = v*width+u;
              if (seen[n] || !faint(n)) continue;
              seen[n] = 1;
              queue.push(n);
            }
        }
        // What leaves the region at the bottom may hang together below it.
        return leaves ? 0 : size;
      };
      for (let i = 0; i < seen.length; i += width) if (!seen[i] && clear(i)) follow(i);
      let loose = 0;
      for (let i = 0; i < seen.length; i++) if (i%width > kind.sky && !seen[i] && clear(i)) loose += follow(i);
      sizes.push(loose);
    }
    return sizes;
  },{ times,region,kind });
}

test('every lock that the wind lifts hangs on her head', async ({ page }) => {
  // The lantern makes her hair warmer than anything behind it. Between the
  // ponytail and the hood there is shadow, not sky.
  const floating = await floatingHair(page,[8.9,10.5,11.3,12.9],[860,0,420,620],
    { weights:[1,0,-.55], clear:14, sky:150 });
  // Single pixels can differ between graphics cards.
  for (const pixels of floating) expect(pixels,`floating pixels ${floating}`).toBeLessThan(12);
});

test('seen from behind, her ponytail hangs together too', async ({ page }) => {
  // Here her hair is darker than the night sky behind it. The camera drifts,
  // so each region starts at the hair tie of its moment and ends above the
  // folds of her coat, which are dark as well.
  const floating = [];
  for (const [time,tie,height] of [[.5,862,80],[1.5,858,80],[3,845,80],[6,800,110],[6.4,796,110],[6.8,790,110]])
    floating.push(...await floatingHair(page,[time],[tie,190,110,height],
      { weights:[-.21,-.72,-.07], clear:-20, sky:35 }));
  for (const pixels of floating) expect(pixels,`floating pixels ${floating}`).toBeLessThan(12);
});

// Follow small pieces of the picture, given as [x, y] at the first moment,
// from one tenth of a second to the next. Returns how far each one strays from
// the place that it would keep if it were stiff. The first two pieces lie on
// her head and take out the camera, which pans, turns and comes closer. Choose
// a time in which her head itself is nearly still.
async function travel(page, from, until, kind, pieces) {
  return page.evaluate(async ({ from,until,kind,pieces }) => {
    const width = 1280, height = 720, half = 10, step = 6;
    const look = async time => {
      const { data } = await window.hairAt(time,[0,0,width,height]);
      return Float32Array.from({ length:width*height },(_,i) =>
        // The sky drifts past her. Make it flat, so that only hair is compared.
        Math.max(0,kind.weights.reduce((sum,weight,k) => sum+weight*data[i*4+k],-kind.faint)));
    };
    const first = await look(from);
    const find = (picture,[px,py],[ox,oy]) => {
      let best = Infinity, at;
      for (let dy = oy-step; dy <= oy+step; dy++) for (let dx = ox-step; dx <= ox+step; dx++) {
        let error = 0;
        for (let v = -half; v <= half; v++) for (let u = -half; u <= half; u++)
          error += (picture[(py+dy+v)*width+px+dx+u]-first[(py+v)*width+px+u])**2;
        if (error < best) { best = error; at = [dx,dy]; }
      }
      return at;
    };
    const last = pieces.map(() => [0,0]), paths = pieces.map(() => [[0,0]]);
    for (let k = 1; k <= Math.round((until-from)*10); k++) {
      const picture = await look(from+k/10);
      pieces.forEach((piece,n) => { last[n] = find(picture,piece,last[n]); });
      // The line between the two pieces on her head was [a,b] and is now [c,d].
      const [p,q] = pieces, [a,b] = [q[0]-p[0],q[1]-p[1]];
      const [c,d] = [a+last[1][0]-last[0][0],b+last[1][1]-last[0][1]];
      const size = a*a+b*b, grow = (a*c+b*d)/size, turn = (a*d-b*c)/size;
      pieces.forEach(([x,y],n) => {
        const [u,v] = [x-p[0],y-p[1]];
        paths[n].push([u+last[n][0]-last[0][0]-(grow*u-turn*v),v+last[n][1]-last[0][1]-(turn*u+grow*v)]);
      });
    }
    return paths.slice(2).map(path =>
      Math.max(...path.flatMap(a => path.map(b => Math.hypot(a[0]-b[0],a[1]-b[1])))));
  },{ from,until,kind,pieces });
}

// A stiff lock still strays a few pixels here, as it lies at another depth
// than her head. What a viewer sees as wind goes well beyond that.
function expectWaving([root,...tips], least) {
  expect(root,'the hair slides on her head').toBeLessThan(6);
  for (const tip of tips) expect(tip,`the tips travel ${tips.map(Math.round)} px`).toBeGreaterThan(least);
}

test('the wind waves the painted locks beside her face', async ({ page }) => {
  // From the mole on her cheek and her ear to the hair at the nape, then the
  // tips of the highest lock, the long middle lock and both golden low locks.
  expectWaving(await travel(page,10.9,12.9,{ weights:[1,0,-.55], faint:2 },
    [[652,253],[840,343],[925,310],[1114,183],[1155,420],[1178,590],[1113,560]]),14);
});

test('the wind waves her ponytail in the view from behind', async ({ page }) => {
  // From her crown and the hair tie to the root of the ponytail, then its tips.
  expectWaving(await travel(page,3.6,5.8,{ weights:[-.21,-.72,-.07], faint:-28 },
    [[802,150],[835,183],[834,197],[907,227],[897,250],[883,215]]),9);
});

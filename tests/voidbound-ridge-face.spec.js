const { test, expect } = require('@playwright/test');
const { width, replaceExport, holdLens, openFilm, startFilm } = require('./helpers/young-sophia.js');

// The face of young Sophia in the close-up, measured in the picture. The first
// tests watch the film as it is. The others hold her lids at a chosen turn.

// The picture in which her near eye shows least during the first blink, and the
// one a tenth of a second earlier.
async function firstBlink(page) {
  await page.evaluate(async width => {
    let least = Infinity, moment;
    for (let time = 9.2; time < 9.7; time += 1/60) {
      const picture = await window.brightnessAt(time);
      let dark = 0;
      for (let y = 156; y < 189; y++) for (let x = 641; x < 701; x++) dark += Math.max(0,60-picture[y*width+x]);
      if (dark < least) { least = dark; moment = time; window.shut = picture; }
    }
    window.before = await window.brightnessAt(moment-.1);
  },width);
}

test.describe('in the film', () => {
  test.beforeEach(async ({ page }) => { test.skip(!await openFilm(page),'No WebGL2 device for the film.'); });

  test('when she blinks, her brows stay down to their lowest hairs', async ({ page }) => {
    await firstBlink(page);
    const hairs = [[551,118],[658,138],[670,134],[670,138],[686,142]];
    const moves = await page.evaluate(hairs => window.follow(window.before,window.shut,hairs,[8,4],15),hairs);
    for (const [,y] of moves) expect(Math.abs(y),`the lid pulls on the brow: ${moves.join(' | ')}`).toBeLessThan(3);
  });

  test('her lids meet in one unbroken line, and her lashes hang below it', async ({ page }) => {
    await firstBlink(page);
    for (const [eye,[from,to,top,bottom],least] of [['far',[508,537,162,183],3],['near',[650,692,170,197],6]]) {
      const { line,below } = await page.evaluate(({ from,to,top,bottom,width }) => {
        const at = (x,y) => window.shut[y*width+x], line = [];
        let below = 0;
        for (let x = from; x <= to; x++) {
          let darkest = top;
          for (let y = top; y <= bottom; y++) if (at(x,y) < at(x,darkest)) darkest = y;
          line.push(darkest);
          for (let d = 3; d <= 6; d++) below += (at(x,darkest-d)-at(x,darkest+d))/4/(to-from+1);
        }
        return { line,below };
      },{ from,to,top,bottom,width });
      line.forEach((y,i) => { if (i) expect(Math.abs(y-line[i-1]),`the line of the ${eye} eye breaks: ${line}`).toBeLessThan(3); });
      expect(below,`how much darker it is below the line of the ${eye} eye`).toBeGreaterThan(least);
    }
  });

  test('her lips move of their own accord, not only with the jaw', async ({ page }) => {
    const gaps = await page.evaluate(async () => {
      const first = await window.brightnessAt(9.8), gaps = [0];
      for (const time of [10.4,11]) {
        const [upper,lower] = window.follow(first,await window.brightnessAt(time),[[539,290],[539,327]],[9,9],46);
        gaps.push(lower[1]-upper[1]);
      }
      return gaps;
    });
    expect(Math.max(...gaps)-Math.min(...gaps),`the gap between her lips changes by ${gaps}`).toBeGreaterThan(7);
  });

  test('her teeth stay in her head while her lips part for a smile', async ({ page }) => {
    // Her nose and her two front teeth sit on the same skull. The camera moves
    // both, by nearly the same way in so short a time.
    const moves = await page.evaluate(async () =>
      window.follow(await window.brightnessAt(11.9),await window.brightnessAt(12.3),[[448,224],[466,287],[485,291]],[8,6],24));
    const [nose,...teeth] = moves;
    for (const [x,y] of teeth) expect(Math.hypot(x-nose[0],y-nose[1]),`nose and teeth move by ${moves.join(' | ')}`).toBeLessThan(2.5);
  });
});

// `degrees` is how far both upper lids have turned down from where they were
// painted, or 'shut', which is what the film does in her first blink. No muscle
// of her face pulls.
async function holdLids(page) {
  await holdLens(page,'held');
  await replaceExport(page,'ridge-acting.mjs','faceAt',`
    const moments = Array.from({ length:100 },(_,i) => original(9+i/100));
    const shut = moments.reduce((a,b) => b.blink > a.blink ? b : a);
    return time => {
      const face = original(time), { degrees,gaze } = window.held ?? {};
      if (degrees == null) return face;
      const act = Object.fromEntries(Object.keys(face.act).map(name => [name,name === 'star' ? 1 : 0]));
      const { blink,lidTurn,lowerLid } = degrees === 'shut' ? shut
        : { blink:0, lidTurn:[-degrees,-degrees].map(v => v*Math.PI/180), lowerLid:[0,0,0] };
      return { act, blink, gaze:gaze ?? [0,0], lidTurn, lowerLid };
    };`);
}
const picture = (page,held,name) => page.evaluate(async ({ held,name }) => {
  window.held = held;
  window[name] = await window.brightnessAt(9.1);
},{ held,name });
// Largest and mean difference of two pictures in a part of them.
const differ = (page,one,other,[x,y,w,h],blurred = 0) => page.evaluate(({ one,other,x,y,w,h,blurred,width }) => {
  const at = (picture,u,v) => {
    let sum = 0;
    for (let dy = -blurred; dy <= blurred; dy++) for (let dx = -blurred; dx <= blurred; dx++) sum += picture[(v+dy)*width+u+dx];
    return sum/(2*blurred+1)**2;
  };
  let sum = 0, most = 0;
  for (let v = y; v < y+h; v++) for (let u = x; u < x+w; u++) {
    const change = Math.abs(at(window[one],u,v)-at(window[other],u,v));
    sum += change;
    most = Math.max(most,change);
  }
  return { mean:sum/(w*h), most };
},{ one,other,x,y,w,h,blurred,width });
const eyes = { far:[511,134,60,54], near:[636,144,84,60] };
const lips = [509,273,130,72];

test('without any expression her eyes and her mouth are the painting', async ({ page }) => {
  await holdLids(page);
  // The same film with the painting on every layer, so none of them can show.
  await replaceExport(page,'ridge-lid-skin.mjs','splitEyes',`return (portrait,[left,top]) => original(portrait,[left,top]).map(eye => {
    const paint = eye.skin.map((_,i) => portrait.data[4*((eye.y-top+Math.floor(i/4/eye.width))*portrait.width+eye.x-left+(i>>2)%eye.width)+i%4]);
    if (!window.plain) return eye;
    return { ...eye, skin:paint, front:paint.map((v,i) => i%4 === 3 ? 255 : v), grain:eye.grain.fill(128) };
  });`);
  await replaceExport(page,'ridge-teeth.mjs','bareTeeth',`return (portrait,[left,top]) => {
    const row = original(portrait,[left,top]), { x,y,width } = row;
    if (!window.plain) return row;
    return { ...row, pixels:row.pixels.map((_,i) => portrait.data[4*((y-top+Math.floor(i/4/width))*portrait.width+x-left+(i>>2)%width)+i%4]) };
  };`);
  test.skip(!await openFilm(page),'No WebGL2 device for the film.');
  await picture(page,{ degrees:0 },'ours');
  await page.evaluate(() => { window.plain = true; });
  await startFilm(page);
  await picture(page,{ degrees:0 },'painting');
  for (const [name,part] of Object.entries({ ...eyes,lips })) {
    const { mean,most } = await differ(page,'ours','painting',part);
    expect(mean,`${name}: differs from the painting`).toBeLessThan(.5);
    expect(most,`${name}: differs from the painting`).toBeLessThan(30);
  }
});

test.describe('with her lids held', () => {
  test.beforeEach(async ({ page }) => {
    await holdLids(page);
    test.skip(!await openFilm(page),'No WebGL2 device for the film.');
    await picture(page,{ degrees:'shut' },'shut');
  });

  // A lid that carried its own light down would show as a patch.
  test('the light on a lid belongs to its place, however far it has come down', async ({ page }) => {
    // Skin that shows above the lashes at each of these turns.
    const above = { 20:[[543,138,20,5],[662,150,34,5]], 30:[[539,142,24,12],[662,152,34,13]], 40:[[539,142,24,18],[662,152,34,20]] };
    for (const [degrees,parts] of Object.entries(above)) {
      await picture(page,{ degrees:+degrees },'turned');
      for (const part of parts) {
        const { mean,most } = await differ(page,'shut','turned',part,2);
        expect(mean,`${degrees} degrees at ${part}`).toBeLessThan(1.1);
        expect(most,`${degrees} degrees at ${part}`).toBeLessThan(5);
      }
    }
  });

  // A lid with another light than the skin around it would show as an arc.
  test('no edge shows where a shut lid begins', async ({ page }) => {
    // The border of each lid, where plain skin lies on both sides of it.
    const borders = { far:[[539,147],[545,145],[551,145],[557,147],[563,149],[566,152]],
      near:[[680,158],[686,159],[692,161],[698,164],[704,168],[710,174],[716,180]] };
    for (const [eye,border] of Object.entries(borders)) {
      const [skin,lid] = await page.evaluate(({ border,width }) => [-1,1].map(side => {
        let sum = 0, count = 0;
        for (let i = 1; i < border.length; i++) {
          const [[x0,y0],[x1,y1]] = [border[i-1],border[i]], length = Math.hypot(x1-x0,y1-y0);
          for (let along = 0; along < length; along++) for (const away of [2,3]) {
            const x = x0+((x1-x0)*along-(y1-y0)*side*away)/length, y = y0+((y1-y0)*along+(x1-x0)*side*away)/length;
            sum += window.shut[Math.round(y)*width+Math.round(x)];
            count++;
          }
        }
        return sum/count;
      }),{ border,width });
      expect(Math.abs(lid-skin),`light on the ${eye} lid and on the skin beside it: ${lid}, ${skin}`).toBeLessThan(2.5);
    }
  });

  // Only a picture as large as a big screen shows where the painting and the
  // skin of the lid meet.
  test('the line of a shut eye fades towards the nose and runs on into the fold beside the eye', async ({ page }) => {
    const wide = 3456;
    await startFilm(page,wide);
    await picture(page,{ degrees:'shut' },'shut');
    const { inner,edge } = await page.evaluate(wide => {
      const at = (x,y) => window.shut[y*wide+x];
      const darkestIn = (x,top,bottom) => {
        let darkest = top;
        for (let y = top; y < bottom; y++) if (at(x,y) < at(x,darkest)) darkest = y;
        return darkest;
      };
      // How dark the line is on its last pixels and further on.
      const inner = { far:[[1541,1553],[1492,1522]], near:[[1751,1758],[1774,1804]] };
      for (const eye of Object.keys(inner)) inner[eye] = inner[eye].map(([from,to]) => {
        const values = [];
        for (let x = from; x < to; x++) values.push(at(x,darkestIn(x,466,526)));
        return { darkest:Math.min(...values), mean:values.reduce((a,b) => a+b)/values.length };
      });
      // The height at which it gets dark, across the outer corner of her near eye.
      const edge = [];
      for (let x = 1844; x <= 1957; x++) {
        const line = darkestIn(x,468,546), half = (at(x,line)+(at(x,line-14)+at(x,line-13)+at(x,line-12))/3)/2;
        let y = line;
        while (at(x,y) < half) y--;
        edge.push(y+(at(x,y)-half)/(at(x,y)-at(x,y+1)));
      }
      return { inner,edge };
    },wide);
    for (const [eye,[end,middle]] of Object.entries(inner))
      expect(end.darkest,`the end of the line of the ${eye} eye against its middle, ${middle.mean}`).toBeGreaterThan(middle.mean+8);
    const steps = edge.slice(2).map((y,i) => Math.abs(y-edge[i]));
    expect(Math.max(...steps),`steps along the line of the near eye: ${edge.map(y => y.toFixed(1))}`).toBeLessThan(1.6);
  });

  test('the lids meet from corner to corner, so a glance behind them stays unseen', async ({ page }) => {
    await picture(page,{ degrees:'shut', gaze:[6,-5] },'glance');
    for (const part of Object.values(eyes)) expect((await differ(page,'shut','glance',part)).most).toBeLessThan(3);
  });

  test('her gaze moves both irises, sideways and up', async ({ page }) => {
    for (const [axis,gaze] of [['sideways',[3,0]],['up',[0,-3]]]) {
      await picture(page,{ degrees:0, gaze:gaze.map(v => -v) },'before');
      await picture(page,{ degrees:0, gaze },'after');
      const moves = await page.evaluate(() => window.follow(window.before,window.after,[[552,165],[674,177]],[7,7],8));
      for (const [x,y] of moves) {
        const [along,across] = axis === 'up' ? [-y,x] : [x,y];
        expect(along,axis+': '+moves).toBeGreaterThan(1);
        expect(Math.abs(across),axis+': '+moves).toBeLessThan(2);
      }
    }
  });
});

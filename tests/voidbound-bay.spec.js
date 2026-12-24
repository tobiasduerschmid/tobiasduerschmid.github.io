const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

// The engine bay and the bridge as the film draws them. The handle takes a
// scene, the seconds since its picture began, a box in pixels of the 1672 x 941
// painting and how far the star has dimmed, and returns the pixels of the box.
async function studio(page) {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no light of its own.');
  return page.evaluateHandle(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const stage = document.createElement('div'), camera = createVista(() => {},1680);
    const frame = document.createElement('canvas').getContext('2d',{ willReadFrequently:true });
    frame.canvas.width = 1672;
    frame.canvas.height = 941;
    return async (scene,seconds,box,count = 0) => {
      while (!camera(stage,scene,seconds,count)) {
        if (camera.needsFallback()) throw new Error(scene+' could not be drawn');
        await new Promise(requestAnimationFrame);
      }
      frame.drawImage(stage.querySelector('canvas'),0,0,1672,941);
      return frame.getImageData(...box).data;
    };
  });
}

// The pixels of a box that burn like flying metal, at each of some moments:
// bright and yellow or orange, but neither just before nor just after. Lamps stay,
// and all other light is blue. Returns how many there are and the row above
// which nine of ten lie.
function flying(camera,times,box) {
  return camera.evaluate(async (draw,{times,box}) => {
    async function hot(time) {
      const pixels = await draw('blackout',Math.max(0,time),box);
      return Array.from({ length:pixels.length/4 },(_,i) => {
        const [r,g,b] = pixels.slice(4*i,4*i+3);
        return r > 150 && g > .42*r && b < .6*r;
      });
    }
    const seen = [];
    for (const time of times) {
      const [before,now,after] = [await hot(time-1/24),await hot(time),await hot(time+1/24)];
      const moving = now.flatMap((burns,i) => burns && !before[i] && !after[i] ? [i] : []);
      seen.push({ count:moving.length, down:box[1]+Math.floor(moving[Math.floor(.9*moving.length)]/box[2]) });
    }
    return seen;
  },{times,box});
}
// The end of the cable.
const wire = [816,152];
const around = (dx,dy,width,height) => [wire[0]+dx,wire[1]+dy,width,height];

test('a burst throws drops to all sides, and then they all fall', async ({ page }) => {
  const camera = await studio(page), sides = {
    left:around(-120,-60,95,120), right:around(25,-60,95,120), above:around(-45,-110,90,80), below:around(-40,40,80,90),
  };
  for (const [side,box] of Object.entries(sides)) {
    const [{ count }] = await flying(camera,[.17],box);
    expect(count,side).toBeGreaterThan(4);
  }
  // A later burst, while the captain asks: the cloud sinks, and nothing stays
  // above the wire.
  const [early,late] = await flying(camera,[6.08,6.4],around(-150,-110,300,400));
  expect(late.down-early.down,JSON.stringify([early,late])).toBeGreaterThan(50);
  const [rising,over] = await flying(camera,[6.08,6.7],sides.above);
  expect(over.count,JSON.stringify([rising,over])).toBeLessThan(.3*rising.count);
});

test('some drops hop over the screen and the console, and none disturbs Mara’s words', async ({ page }) => {
  const camera = await studio(page), blackScreen = [530,480,260,150];
  const hops = (await flying(camera,[.8,.95,1.1,1.25],blackScreen)).map(({ count }) => count);
  expect(Math.max(...hops),String(hops)).toBeGreaterThan(5);
  // While she speaks, a drop or two may fall. Each is about a hundred pixels.
  const speaking = (await flying(camera,[2.6,3.2,3.8,4.6,8,8.8,9.6,10.4,11.2,12],around(-250,10,500,420))).map(({ count }) => count);
  expect(Math.max(...speaking),String(speaking)).toBeLessThan(330);
});

test('smoke rises in billows beside the window and behind her hand', async ({ page }) => {
  const camera = await studio(page);
  const plumes = await camera.evaluate(async draw => {
    async function light(time,[x,y,width,height]) {
      const pixels = await draw('blackout',time,[x,y,width,height]);
      return Array.from({ length:width*height },(_,i) => pixels[4*i]+pixels[4*i+1]+pixels[4*i+2]);
    }
    // What changes in a box from one moment to the next moves up with the smoke.
    // This finds how far, as the shift at which two such changes look most alike.
    async function climb(time,box) {
      const [,,width,height] = box, most = 10, step = 1/12;
      const [a,b,c] = [await light(time,box),await light(time+step,box),await light(time+2*step,box)];
      const [first,then] = [b.map((v,i) => v-a[i]),c.map((v,i) => v-b[i])];
      const alike = Array.from({ length:2*most+1 },(_,i) => {
        const shift = i-most, x = [], y = [];
        for (let row=most; row<height-most; row++) for (let at=0; at<width; at++) {
          x.push(first[row*width+at]);
          y.push(then[(row-shift)*width+at]);
        }
        const [mx,my] = [x,y].map(v => v.reduce((sum,n) => sum+n,0)/v.length);
        const product = (u,mu,v,mv) => u.reduce((sum,n,k) => sum+(n-mu)*(v[k]-mv),0);
        return product(x,mx,y,my)/Math.sqrt(product(x,mx,x,mx)*product(y,my,y,my)+1e-9);
      });
      return alike.indexOf(Math.max(...alike))-most;
    }
    const result = {};
    for (const [name,box] of [['window',[540,300,80,130]],['hand',[1596,520,60,130]]]) {
      const climbs = [];
      for (let i=0; i<12; i++) climbs.push(await climb(1.3+1.21*i,box));
      const levels = (await light(3,box)).map(sum => sum/3).sort((a,b) => a-b);
      result[name] = { climbs:climbs.sort((a,b) => a-b), form:levels[Math.floor(.95*levels.length)]-levels[Math.floor(.05*levels.length)] };
    }
    return result;
  });
  for (const [name,{ climbs, form }] of Object.entries(plumes)) {
    expect(climbs[6],name+' '+climbs).toBeGreaterThan(2);
    expect(form,name+' is an even haze').toBeGreaterThan(30);
  }
});

test('no billow of smoke comes back while the film looks at the engine bay', async ({ page }) => {
  const camera = await studio(page);
  const returning = await camera.evaluate(async draw => {
    const places = { 'beside the window':[505,215,190,250], 'before the gallery':[640,270,110,190], 'beside her arm':[770,330,130,200] };
    const step = 1/4, cell = 10, result = {};
    const minus = (v,mean) => v.map((n,i) => n-(Array.isArray(mean) ? mean[i] : mean));
    const average = v => v.reduce((sum,n) => sum+n,0)/v.length;
    for (const [place,box] of Object.entries(places)) {
      const [,,width,height] = box, pictures = [];
      for (let time=0; time<16; time+=step) {
        const pixels = await draw('blackout',time,box), columns = Math.floor(width/cell);
        const light = Array(columns*Math.floor(height/cell)).fill(0);
        // The alarm breathes in red, so leave that out.
        for (let y=0; y<height; y++) for (let x=0; x<width; x++) light[Math.floor(y/cell)*columns+Math.floor(x/cell)] += pixels[4*(y*width+x)+1]+pixels[4*(y*width+x)+2];
        pictures.push(light);
      }
      // What is always there says nothing about the smoke.
      const usual = pictures[0].map((_,i) => average(pictures.map(light => light[i])));
      const forms = pictures.map(light => {
        const form = minus(light,usual), even = minus(form,average(form)), size = Math.hypot(...even);
        return even.map(n => n/size);
      });
      // From three seconds on, somebody could take a form for the same one.
      const alike = forms.flatMap((form,i) => forms.slice(i+3/step).map(later => form.reduce((sum,n,k) => sum+n*later[k],0)));
      result[place] = Math.max(...alike);
    }
    return result;
  });
  for (const [place,likeness] of Object.entries(returning)) expect(likeness,place).toBeLessThan(.65);
});

test('the weather outside the engine bay is the weather outside the bridge', async ({ page }) => {
  // How bright the red of the sea and its clouds is in both windows.
  async function windows() {
    const camera = await studio(page);
    return camera.evaluate(async draw => {
      const red = [];
      for (const [scene,box] of [['blackout',[110,270,250,160]],['bridge',[1000,330,500,200]]]) {
        const pixels = await draw(scene,2,box);
        red.push(pixels.reduce((sum,v,i) => sum+(i%4 ? 0 : v),0)/(pixels.length/4));
      }
      return red;
    });
  }
  const cloudy = await windows();
  const noClouds = Buffer.from(await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(64,64);
    canvas.getContext('2d').fillRect(0,0,64,64);
    return [...new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())];
  }));
  await page.route('**/clouds.webp*', route => route.fulfill({ contentType:'image/png', body:noClouds }));
  const clear = await windows();
  // The storm before the bridge has a photograph of its own and stays.
  for (const [i,place] of ['engine bay','bridge'].entries()) {
    expect(clear[i],place+' '+cloudy[i].toFixed(0)+' to '+clear[i].toFixed(0)).toBeLessThan(.95*cloudy[i]);
  }
});

test('smoke drifts behind the monitors and never over them', async ({ page }) => {
  const camera = await studio(page);
  const [smoke,monitor] = await camera.evaluate(async draw => {
    const change = [];
    for (const box of [[660,390,120,40],[600,480,180,120]]) {
      const before = await draw('blackout',3,box), after = await draw('blackout',10,box);
      change.push(before.reduce((sum,v,i) => sum+(i%4 === 1 ? Math.abs(v-after[i]) : 0),0)/(before.length/4));
    }
    return change;
  });
  expect(smoke).toBeGreaterThan(1.5);
  expect(monitor).toBeLessThan(.5);
});

test('outside her window the star counts on, too faintly to draw the eye from Mara', async ({ page }) => {
  const camera = await studio(page);
  const { dims, group, depth, room } = await camera.evaluate(async draw => {
    const { beat, dimming } = await import('/js/voidbound/count.mjs');
    const { timing } = await import('/js/voidbound/edit.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const shot = prologue.find(({ id }) => id === 'air-loss'), lead = timing(shot.id).lead/1000;
    const light = pixels => pixels.reduce((sum,v,i) => sum+(i%4 === 3 ? 0 : (v/255)**2.2),0);
    // The planet through the first group and the rest after it.
    const planet = [], group = shot.count[0];
    for (let time = lead-.2; time < lead+(group+1)*beat; time += 1/25) {
      planet.push(light(await draw('blackout',time,[110,270,250,150],dimming(shot,time-lead))));
    }
    const brightest = Math.max(...planet), darkest = Math.min(...planet), middle = (brightest+darkest)/2;
    const places = { frame:[455,215,24,120], shafts:[640,130,60,150], smoke:[520,300,90,120], hair:[1000,40,30,90], face:[1110,190,110,130] };
    const room = {};
    for (const [place,box] of Object.entries(places)) {
      room[place] = Math.abs(1-light(await draw('blackout',3,box,1))/light(await draw('blackout',3,box,0)));
    }
    return { dims:planet.filter((v,i) => i && v < middle && planet[i-1] >= middle).length, group, depth:1-darkest/brightest, room };
  });
  expect(dims).toBe(group);
  expect(depth).toBeGreaterThan(.1);
  expect(depth).toBeLessThan(.16);
  // The room keeps its own light.
  for (const [place,change] of Object.entries(room)) expect(change,place).toBeLessThan(.2*depth);
});

for (const reading of ['with voices','in silent reading']) test('no part of the picture flashes more than three times in a second '+reading, async ({ page }) => {
  const camera = await studio(page);
  // WCAG 2.2, 2.3.1: a flash is a rise and a fall by a tenth of the relative
  // luminance. The cable spits, the star counts and the lamps breathe at once.
  const share = await camera.evaluate(async (draw,silent) => {
    const { dimming } = await import('/js/voidbound/count.mjs');
    const { timing } = await import('/js/voidbound/edit.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const shot = prologue.find(({ id }) => id === 'air-loss');
    // Without a voice the count begins with the picture.
    const lead = silent ? 0 : timing(shot.id).lead/1000;
    const step = 1/20, tile = 44, width = 1672, height = 924;
    const linear = Array.from({ length:256 },(_,v) => v <= 10 ? v/255/12.92 : ((v/255+.055)/1.055)**2.4);
    const tiles = [];
    // The burst at the cut, and the last ones.
    const moments = [[0,2.6],[13.2,16]].flatMap(([from,to]) => Array.from({ length:(to-from)/step },(_,i) => from+i*step));
    for (const time of moments) {
      const pixels = await draw('blackout',time,[0,0,width,height],dimming(shot,time-lead));
      let n = 0;
      for (let y=tile/2; y<height; y+=tile) for (let x=tile/2; x<width; x+=tile) {
        let light = 0;
        for (let dy=-8; dy<=8; dy+=4) for (let dx=-8; dx<=8; dx+=4) {
          const i = 4*((y+dy)*width+x+dx);
          light += (.2126*linear[pixels[i]]+.7152*linear[pixels[i+1]]+.0722*linear[pixels[i+2]])/25;
        }
        (tiles[n++] ??= []).push(light);
      }
    }
    // The moments at which the light has turned round by at least a tenth.
    function turns(lights) {
      let last = lights[0], up;
      return lights.flatMap((light,i) => {
        if (Math.abs(light-last) < .1) return [];
        const before = up;
        up = light > last;
        last = light;
        return before === undefined || before === up ? [] : [moments[i]];
      });
    }
    const flashing = tiles.filter(lights => {
      const at = turns(lights);
      return at.some(from => at.filter(t => t >= from && t < from+1).length > 6);
    });
    return flashing.length/tiles.length;
  },reading === 'in silent reading');
  // A quarter of ten degrees of sight is about a tenth of this picture.
  expect(share).toBeLessThan(.02);
});

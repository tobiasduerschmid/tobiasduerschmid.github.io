const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

const side = 1448; // two pixels for one unit of a portrait
const crew = ['engineer', 'captain', 'pilot', 'hana'];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // On the bridge no film draws faces beside those of the test.
  await page.goto('/games/stargazer/?screen=bridge');
  await page.evaluate(async side => {
    const { portraitCamera } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const gl = canvas.getContext('webgl2', { alpha: true, depth: true, antialias: true });
    const cameras = {};
    // The brightness of a face from 0 to 255 at a place of its portrait, or one of its colours.
    window.portrait = async (person, pose, light, lifelike) => {
      const sheet = person === 'hana' ? 'hana' : 'crew';
      const key = sheet + '-' + lifelike;
      if (!cameras[key]) {
        const image = new Image();
        image.src = '/assets/voidbound/' + sheet + '.webp';
        await image.decode();
        cameras[key] = portraitCamera(gl, image, true, false, lifelike);
        await cameras[key].loaded;
      }
      cameras[key](faces[person], pose, light);
      const pixels = new Uint8Array(4 * side * side);
      gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const read = (x, y, channel) => {
        const at = 4 * ((side - 1 - Math.round(2 * y)) * side + Math.round(2 * x));
        return channel === undefined ? .3 * pixels[at] + .59 * pixels[at + 1] + .11 * pixels[at + 2] : pixels[at + channel];
      };
      return { face: faces[person], read };
    };
  }, side);
});

test('Malik’s inner ear keeps the fold in shadow without a painted blue streak', async ({ page }) => {
  const fold = await page.evaluate(async () => {
    const { retouched } = await import('/js/voidbound/portrait-sheet.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const file = await (await fetch('/assets/voidbound/crew.webp')).blob();
    const sheet = await retouched(file,'crew',async () => {});
    const pen = document.createElement('canvas').getContext('2d');
    const scale = sheet.height/724;
    // The inner fold, away from the blue light that belongs on the outer rim.
    pen.drawImage(sheet, sheet.height*faces.pilot.column+222*scale, 327*scale, 24*scale, 24*scale, 0, 0, 48, 48);
    sheet.close();
    const { data } = pen.getImageData(0,0,48,48);
    let blue = 0, darkest = 255, lightest = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i+2] > 65 && data[i+2] > data[i]+10) blue++;
      darkest = Math.min(darkest,data[i]);
      lightest = Math.max(lightest,data[i]);
    }
    return { blueFraction:blue/(48*48), contrast:lightest-darkest };
  });
  expect(fold.blueFraction).toBeLessThan(.005);
  expect(fold.contrast).toBeGreaterThan(45);
});

test('the skin above Sophia’s moving upper lip keeps the warmth of her cheek', async ({ page }) => {
  const checks = await page.evaluate(async () => {
    const light = { direction:[.45,-.55], key:[1,.70,.50], fill:[.54,.6,.68] };
    const poses = { smiling:{ smile:.42 }, speaking:{ smile:.37, jaw:.29, wide:.28 }, rounded:{ smile:.05, round:.55, jaw:.22 } };
    const checks = [];
    for (const [name, pose] of Object.entries(poses)) {
      const { read } = await window.portrait('hana',pose,light,true);
      // The hollow above the lip can be darker. Compare hue across the
      // near side, including the pale blue band that adding red can leave.
      function tint(left, top) {
        let red = 0, green = 0, blue = 0;
        for (let x = left; x < left+13; x += .5) for (let y = top; y < top+4; y += .5) {
          red += read(x,y,0);
          green += read(x,y,1);
          blue += read(x,y,2);
        }
        return { red:red/green, blue:blue/green };
      }
      const cheek = tint(385,395);
      const skin = [395,398,401,404,407].map(y => tint(421,y));
      checks.push({
        name,
        warmth:Math.min(...skin.map(strip => strip.red/cheek.red)),
        // Only the upper three strips stay clear of the lip itself.
        cool:Math.max(...skin.slice(0,3).map(strip => strip.blue/cheek.blue)),
      });
    }
    return checks;
  });
  for (const { name, warmth, cool } of checks) {
    expect.soft(warmth,name+' red to green').toBeGreaterThan(.95);
    expect.soft(cool,name+' blue to green').toBeLessThan(1.07);
  }
});

test('the skin that a nose hides at rest joins the cheek without a seam', async ({ page }) => {
  const seam = await page.evaluate(async () => {
    const { read } = await window.portrait('engineer', { turn: -.65, nod: .78 });
    const even = (x, y) => {
      let sum = 0;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) sum += read(x + u / 2, y + v / 2);
      return sum / 9;
    };
    // A pore or a freckle is a point. A seam is a step along a whole line.
    const reach = 12;
    let steepest = { step: 0 };
    // Between the wing of her nose and the corner of her mouth.
    for (let y = 388; y <= 400; y += 2) for (let x = 470; x <= 480; x += 2) for (let turn = 0; turn < 12; turn++) {
      const angle = Math.PI * turn / 12, along = [Math.cos(angle), Math.sin(angle)], across = [-along[1], along[0]];
      let sum = 0, count = 0;
      for (let s = -reach; s <= reach; s += .75, count++) {
        const [px, py] = [x + s * along[0], y + s * along[1]];
        sum += even(px + across[0], py + across[1]) - even(px - across[0], py - across[1]);
      }
      const step = Math.abs(sum / count) / even(x, y);
      if (step > steepest.step) steepest = { step, x, y, angle: Math.round(180 * angle / Math.PI) };
    }
    return steepest;
  });
  expect(seam.step, `a line in Mara's cheek at ${seam.x}, ${seam.y}, ${seam.angle} degrees`).toBeLessThan(.085);
});

// Real lashes stand in tufts with gaps between them, so there are fewer dark strokes than hairs.
test('the upper lashes lie over the lower lid of a shut eye', async ({ page }) => {
  for (const person of crew) {
    const eyes = await page.evaluate(async person => {
      const { face, read } = await window.portrait(person, { blink: 1 });
      return face.eyes.map(lid => {
        const [from, to] = [lid[0][0], lid.at(-1)[0]], width = to - from;
        const row = [];
        // The lids meet in the darkest line near the eye.
        for (let x = from + .15 * width; x <= to - .15 * width; x += .5) {
          let line = 0, darkest = Infinity;
          for (let y = 214; y < 300; y += .5) {
            const light = (read(x - .5, y) + read(x, y) + read(x + .5, y)) / 3;
            if (light < darkest) { darkest = light; line = y; }
          }
          row.push(read(x, line + 3));
        }
        // A strand is a dark dip between two lighter places beside it.
        let strands = 0;
        for (let i = 2; i < row.length - 2; i++) {
          const beside = Math.min(Math.max(row[i - 1], row[i - 2]), Math.max(row[i + 1], row[i + 2]));
          if (row[i] <= row[i - 1] && row[i] < row[i + 1] && row[i] < .88 * beside) strands++;
        }
        return +(strands / (.7 * width) * 10).toFixed(2);
      });
    }, person);
    for (const strands of eyes) expect.soft(strands, `${person}: strands in ten units of the lid`).toBeGreaterThan(1.1);
  }
});

test('a smile with parted lips shows light teeth', async ({ page }) => {
  for (const person of crew) {
    const teeth = await page.evaluate(async person => {
      const { face, read } = await window.portrait(person, { smile: .65, jaw: .16, mandible: .12 });
      const { lips } = face, middle = (lips[0] + lips.at(-2)) / 2, width = lips.at(-2) - lips[0];
      const lights = [];
      // The lightest place with little colour on the way down between the lips.
      for (let x = middle - .2 * width; x <= middle + .2 * width; x += 1) {
        let light = 0;
        for (let y = 380; y < 470; y += .5) {
          const [r, g, b] = [0, 1, 2].map(channel => read(x, y, channel));
          const between = read(x, y - 6, 0) - read(x, y - 6, 2) > 18 && read(x, y + 6, 0) - read(x, y + 6, 2) > 18;
          if (between && r - b < .36 * r) light = Math.max(light, read(x, y));
        }
        lights.push(light);
      }
      return lights.sort((a, b) => a - b)[lights.length >> 1];
    }, person);
    expect.soft(teeth, `${person}: how light the teeth are, of 255`).toBeGreaterThan(90);
  }
});

test('skin that a turn opens up beside the nose keeps its pores round', async ({ page }) => {
  for (const [person, [left, top, right, bottom]] of Object.entries({
    captain: [432, 328, 468, 364], pilot: [492, 312, 520, 345], engineer: [470, 345, 500, 375],
  })) {
    const drawnOut = await page.evaluate(async ([person, left, top, right, bottom]) => {
      const { read } = await window.portrait(person, { turn: -.65, nod: .78, incline: -.5 });
      // Fine shade only: a place against the mean around it.
      const fine = (x, y) => {
        let sum = 0;
        for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) sum += read(x + u / 2, y + v / 2);
        return read(x, y) - sum / 49;
      };
      // How much the shade changes across the strongest direction against along it.
      // Round pores have no direction, in a streak it changes only across.
      let xx = 0, yy = 0, xy = 0;
      for (let y = top; y < bottom; y += .5) for (let x = left; x < right; x += .5) {
        const dx = fine(x + .5, y) - fine(x - .5, y), dy = fine(x, y + .5) - fine(x, y - .5);
        xx += dx * dx; yy += dy * dy; xy += dx * dy;
      }
      const middle = (xx + yy) / 2, apart = Math.hypot((xx - yy) / 2, xy);
      return (middle + apart) / (middle - apart);
    }, [person, left, top, right, bottom]);
    expect.soft(drawnOut, `${person}: shade across against along`).toBeLessThan(1.5);
  }
});

test('cabin light falls continuously from the bridge of a turned nose to the cheek', async ({ page }) => {
  // Patches of far slope below the tear duct and above the wing, in the portrait lens.
  const slopes = { hana:[413,348], engineer:[427,320], captain:[404,303], pilot:[448,300] };
  for (const [person, x, y] of crew.map(name => [name, ...slopes[name]])) {
    const changes = await page.evaluate(async ({ person, x, y }) => {
      const pose = { turn: -.54, nod: .62, breath: .3 };
      const lamp = key => window.portrait(person, pose, { direction: [.6,-.8], key, fill: [.8,.83,.88] });
      const off = await lamp([0,0,0]), on = await lamp([1,.68,.4]);
      // A pore darkens both pictures. Comparing the fraction of red light
      // added by the lamp isolates the shading from the portrait itself.
      const gain = (u,v) => on.read(u,v,0) / off.read(u,v,0) - 1;
      let sharpest = 0, strongest = 0;
      for (let v = y; v < y + 26; v += .5) for (let u = x; u < x + 39; u += .5) {
        const light = gain(u,v);
        strongest = Math.max(strongest,light);
        sharpest = Math.max(sharpest,Math.abs(light-gain(u+.5,v)),Math.abs(light-gain(u,v+.5)));
      }
      return { sharpest, strongest };
    }, { person, x, y });
    expect.soft(changes.strongest, person + ' catches the cabin light').toBeGreaterThan(.03);
    expect.soft(changes.sharpest, person + ' has no one-pixel lighting step').toBeLessThan(.035);
  }
});

test('the far nostril opens into soft shade without a bright slit', async ({ page }) => {
  const shade = await page.evaluate(async () => {
    const { read } = await window.portrait('captain', { turn: -.54, nod: .62, breath: .3 });
    let largestStep = 0, darkest = 255, lightest = 0;
    for (let y = 363; y < 375; y += .5) for (let x = 423; x < 446; x += .5) {
      const light = read(x,y);
      darkest = Math.min(darkest,light);
      lightest = Math.max(lightest,light);
      largestStep = Math.max(largestStep,Math.abs(light-read(x+.5,y)),Math.abs(light-read(x,y+.5)));
    }
    return { largestStep, darkest, lightest };
  });
  expect(shade.lightest - shade.darkest, 'clear contrast between the rim and the hollow').toBeGreaterThan(60);
  expect(shade.largestStep, 'no hard edge across a single pixel').toBeLessThan(42);
});

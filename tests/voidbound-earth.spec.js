const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 1280, height: 720 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal', '--mute-audio'] : ['--enable-unsafe-swiftshader', '--mute-audio'] },
});
test.slow();

// A moment of each picture at which nothing stands before its landmarks, and
// the planet has stopped falling past the ship.
const moments = { lost: ['lost', 30], photograph: ['shipyard', 11.5], yard: ['shipyard', 18], departure: ['preface', 14] };
const gate = [1672, 941];
const width = 1280;

// The film crops its maps, so a drawing needs the size of the original.
const sizes = { clouds: [1254, 1254], 'earth-day': [5400, 2700], 'earth-night': [8192, 4096] };
// Replace a map or the weather by a drawing. Areas are west, south, east and
// north in degrees.
async function paintMap(page, name, ground, areas = []) {
  const image = await page.evaluate(([[across, down], ground, areas]) => {
    const map = document.createElement('canvas');
    map.width = across;
    map.height = down;
    const ctx = map.getContext('2d');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, across, down);
    ctx.scale(across / 360, down / 180);
    ctx.fillStyle = 'white';
    for (const [west, south, east, north] of areas) ctx.fillRect(west + 180, 90 - north, east - west, north - south);
    return map.toDataURL('image/webp', .9).split(',')[1];
  }, [sizes[name], ground, areas]);
  await page.unroute(`**/voidbound/${name}.webp*`);
  await page.route(`**/voidbound/${name}.webp*`, route =>
    route.fulfill({ contentType: 'image/webp', body: Buffer.from(image, 'base64') }));
}
const ocean = '#020514';
// Views with sharp pictures of their own would not notice a painted map.
const withoutSheets = page => page.route('**/voidbound/earth/*.webp*', route => route.fulfill({ status: 404 }));

async function openFilm(page, move = {}) {
  await page.goto('/games/stargazer/');
  return page.evaluate(async ([move, width]) => {
    const load = name => import(`/js/voidbound/${name}.mjs`);
    const [{ createVista }, { prologue }, { timing, sceneTime }, { earthViews }] =
      await Promise.all(['vista', 'narrative', 'edit', 'earth-views'].map(load));
    for (const [name, change] of Object.entries(move)) Object.assign(earthViews[name], change);
    const paint = createVista(() => {}, width);
    const stage = document.createElement('div');
    const frame = new OffscreenCanvas(width, width * 9 / 16);
    const ctx = frame.getContext('2d', { willReadFrequently: true });
    window.clock = (id, time) => sceneTime(id, timing(id).lead / 1000 + time);
    window.exposure = async ([id, time]) => {
      const { scene } = prologue.find(shot => shot.id === id);
      while (!paint(stage, scene, window.clock(id, time), 0, undefined, undefined, undefined, time)) {
        if (paint.needsFallback()) throw new Error('No picture of ' + id);
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      ctx.drawImage(stage.querySelector('canvas'), 0, 0);
      return ctx.getImageData(0, 0, frame.width, frame.height).data;
    };
    return earthViews;
  }, [move, width]);
}

const radians = Math.PI / 180;
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => v.map(x => x / Math.hypot(...v));
const globe = ([lat, lon]) => [Math.cos(lat * radians) * Math.sin(lon * radians), Math.sin(lat * radians), Math.cos(lat * radians) * Math.cos(lon * radians)];

// Where a camera that follows the table would see a place, in radii of the
// disc. The table fixes the camera by one place, a compass direction and a distance.
function seen({ place, bearing, distance, at }, target) {
  const horizon = Math.sqrt(distance * distance - 1);
  const ray = unit([at[0] / horizon, at[1] / horizon, -1]);
  const reach = -dot([0, 0, distance], ray) - Math.sqrt(dot([0, 0, distance], ray) ** 2 - distance * distance + 1);
  const foot = ray.map((v, i) => reach * v + (i === 2 ? distance : 0));
  // On the ground there, the direction that leads straight up in the picture.
  const side = unit(cross(cross([0, 1, 0], ray), foot));
  const up = side[1] < 0 ? side.map(v => -v) : side;
  const [lat, lon] = place, here = globe(place);
  const north = globe([lat + 90, lon]), east = cross(north, here);
  const ahead = north.map((v, i) => v * Math.cos(bearing * radians) + east[i] * Math.sin(bearing * radians));
  const goal = globe(target);
  const parts = [[foot, here], [up, ahead], [cross(foot, up), cross(here, ahead)]].map(([view, ground]) => [view, dot(ground, goal)]);
  const point = [0, 1, 2].map(i => parts.reduce((sum, [view, amount]) => sum + view[i] * amount, 0));
  if (point[2] * distance <= 1) return null;
  return [point[0], point[1]].map(v => v / (distance - point[2]) * horizon);
}

// Where a spot on the disc lies on the 1672 by 941 gate. The dock's camera
// sees Earth beside its axis, which stretches the disc outwards.
function onGate(name, view, time, [x, y]) {
  if (name === 'yard') {
    const sky = ([px, py]) => unit([px - 836, 470.5 - py, 1480]);
    const earth = sky([1208, 44]), right = unit(cross([0, 1, 0], earth)), up = cross(earth, right);
    const ray = earth.map((v, i) => v + .0166 * view.size * (x * right[i] + y * up[i]));
    return [836 + 1480 * ray[0] / ray[2], 470.5 - 1480 * ray[1] / ray[2]];
  }
  const { radius, middle } = view.disc;
  return [middle[0] + 52 * Math.atan(time * .096) + radius * x, middle[1] + 16 * Math.cos(time * .115) - radius * y];
}
const pixelOf = (...where) => onGate(...where).map(v => Math.round(v * width / gate[0]));
const inGate = pixel => pixel && pixel[0] > 4 && pixel[1] > 4 && pixel[0] < width - 4 && pixel[1] < width * 9 / 16 - 4;

/** Mean colour around each place. */
async function colours(page, name, view, places) {
  const time = await page.evaluate(([id, t]) => window.clock(id, t), moments[name]);
  const spots = Object.entries(places).map(([label, place]) => [label, seen(view, place) && pixelOf(name, view, time, seen(view, place))]);
  for (const [label, pixel] of spots) expect(inGate(pixel), `${label} lies in the ${name} picture`).toBe(true);
  return page.evaluate(async ([moment, spots, width]) => {
    const data = await window.exposure(moment);
    return Object.fromEntries(spots.map(([label, [x, y]]) => {
      const sum = [0, 0, 0];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        for (let c = 0; c < 3; c++) sum[c] += data[4 * ((y + dy) * width + x + dx) + c] / 25;
      }
      return [label, sum.map(Math.round)];
    }));
  }, [moments[name], spots, width]);
}
// Moonlight tints the land, too, but only the sea is a deep blue.
const isBlue = ([r, , b]) => b > 2.2 * r + 15;

test('from the Moon land and sea lie where the map has them', async ({ page }) => {
  await paintMap(page, 'clouds', 'black');
  const { yard } = await openFilm(page);
  const land = { Sahara: [22, 8], Arabia: [22, 47], Congo: [-3, 22], Kalahari: [-24, 22], Madagascar: [-20, 46.5] };
  const water = { Atlantic: [5, -20], 'Gulf of Guinea': [-8, 3], 'Indian Ocean': [-10, 55] };
  const found = await colours(page, 'yard', yard, { ...land, ...water });
  expect(Object.keys(found).filter(label => isBlue(found[label])), JSON.stringify(found)).toEqual(Object.keys(water));
});

/** Brightness of every pixel of a picture. */
async function brightness(page, name) {
  const bytes = await page.evaluate(async moment => {
    const data = await window.exposure(moment);
    return btoa(Array.from({ length: data.length / 4 }, (_, i) =>
      String.fromCharCode(Math.round((data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) / 3))).join(''));
  }, moments[name]);
  return Buffer.from(bytes, 'base64');
}

// Middle of the white spots in a picture of a dark sea, on the gate.
async function spotsSeen(page, name, areas, move) {
  const frames = [];
  for (const painted of [[], areas]) {
    await paintMap(page, 'earth-day', ocean, painted);
    await openFilm(page, move);
    frames.push(await brightness(page, name));
  }
  const [before, after] = frames;
  let sum = 0, across = 0, down = 0;
  before.forEach((value, i) => {
    const change = Math.abs(after[i] - value);
    if (change < 12) return;
    sum += change;
    across += change * (i % width);
    down += change * Math.floor(i / width);
  });
  return sum && [across, down].map(v => v / sum * gate[0] / width);
}

for (const [title, move] of [
  ['the table says where a place stands and which way one looks', {}],
  ['one new entry moves a view, also across the date line and the equator', { lost: { place: [-1, 179.5], bearing: 120 } }],
]) {
  test(title, async ({ page }) => {
    await withoutSheets(page);
    await paintMap(page, 'clouds', 'black');
    await paintMap(page, 'earth-night', 'black');
    const { lost } = await openFilm(page, move);
    const time = await page.evaluate(([id, t]) => window.clock(id, t), moments.lost);
    const [lat, lon] = lost.place;
    // The same area once more, a turn of the globe farther on.
    const area = ([north, east]) => [-360, 0, 360].map(turn => [east + turn - 1, north - 1, east + turn + 1, north + 1]);
    const here = await spotsSeen(page, 'lost', area([lat, lon]), move);
    const expected = onGate('lost', lost, time, lost.at);
    expect(Math.hypot(here[0] - expected[0], here[1] - expected[1]), `${here} instead of ${expected}`).toBeLessThan(4);
    // What lies ahead in the direction of the table stands straight above it.
    const course = lost.bearing * radians;
    const there = await spotsSeen(page, 'lost', area([lat + 4 * Math.cos(course), lon + 4 * Math.sin(course) / Math.cos(lat * radians)]), move);
    expect(here[1] - there[1]).toBeGreaterThan(20);
    expect(Math.abs(there[0] - here[0]), 'it lies straight above').toBeLessThan(.2 * (here[1] - there[1]));
  });
}

test('a bank under shallow water shines turquoise in every view', async ({ page }) => {
  await withoutSheets(page);
  await paintMap(page, 'clouds', 'black');
  await paintMap(page, 'earth-night', 'black');
  const colour = async (name, ground) => {
    await paintMap(page, 'earth-day', ground);
    const views = await openFilm(page);
    const [lat, lon] = views[name].place;
    return (await colours(page, name, views[name], { here: [lat - 2, lon + 1] })).here;
  };
  for (const name of ['lost', 'yard']) {
    const deep = await colour(name, ocean), bank = await colour(name, '#216364');
    expect(bank[1] - deep[1], `${name}: ${deep} and ${bank}`).toBeGreaterThan(12);
    expect(bank[1] - bank[0], 'not grey').toBeGreaterThan(12);
  }
});

const cities = {
  Seattle: [47.6, -122.3], Portland: [45.5, -122.65], 'San Diego': [32.75, -117.1], 'San Francisco': [37.75, -122.4], 'Los Angeles': [34, -118.2], Denver: [39.75, -105], Dallas: [32.8, -96.9],
  Houston: [29.75, -95.4], Chicago: [41.85, -87.75], Atlanta: [33.8, -84.4], Miami: [25.85, -80.25], 'New York': [40.7, -73.95],
};
test('the great cities of the United States shine in the picture of the counting star', async ({ page }) => {
  const { lost } = await openFilm(page);
  const lit = await colours(page, 'lost', lost, cities);
  for (const [city, [red]] of Object.entries(lit)) expect.soft(red, city).toBeGreaterThan(90);
  // They stay inside the gate from the first picture of the orbit to the last.
  for (const time of [3, 6, 10]) for (const [city, place] of Object.entries(cities)) {
    expect(inGate(pixelOf('lost', lost, time, seen(lost, place))), `${city} at ${time} s`).toBe(true);
  }
});

test('moonlit ice and deserts do not glow like cities', async ({ page }) => {
  await withoutSheets(page);
  await paintMap(page, 'clouds', 'black');
  const places = {
    lost: { Chicago: cities.Chicago, 'Chihuahuan Desert': [29.5, -104.5], 'Lake Superior': [47.7, -87.5] },
    yard: { Johannesburg: [-26.15, 28.05], Sahara: [22, 8], Namib: [-24, 16] },
  };
  const film = [];
  for (const dark of [false, true]) {
    if (dark) await paintMap(page, 'earth-night', 'black');
    const views = await openFilm(page);
    film.push({ ...await colours(page, 'lost', views.lost, places.lost), ...await colours(page, 'yard', views.yard, places.yard) });
  }
  const [lit, unlit] = film;
  const glow = Object.fromEntries(Object.keys(lit).map(label => [label, lit[label][0] - unlit[label][0]]));
  for (const label of ['Chicago', 'Johannesburg']) expect.soft(glow[label], label).toBeGreaterThan(10);
  for (const label of ['Chihuahuan Desert', 'Lake Superior', 'Sahara', 'Namib']) expect.soft(glow[label], label).toBeLessThan(3);
});

// How much of each picture changes when areas of the globe turn from sea to
// white land. The share is of all pixels.
async function visibleShare(page, areas, names) {
  await paintMap(page, 'clouds', 'black');
  await paintMap(page, 'earth-night', 'black');
  const film = [];
  for (const painted of [[], areas]) {
    await paintMap(page, 'earth-day', ocean, painted);
    await openFilm(page);
    const frames = {};
    for (const name of names) {
      frames[name] = await brightness(page, name);
    }
    film.push(frames);
  }
  return Object.fromEntries(names.map(name => {
    const [before, after] = film.map(frames => frames[name]);
    return [name, before.filter((value, i) => Math.abs(value - after[i]) > 10).length / before.length];
  }));
}

test('the telescope photograph shows Asia', async ({ page }) => {
  await withoutSheets(page);
  const share = await visibleShare(page, [[68, 5, 145, 50]], ['photograph']);
  expect(share.photograph).toBeGreaterThan(.008);
});

// The sharp pictures of a view and the maps of the whole Earth show the same
// ground. Compare them blurred, where both hold the same detail.
for (const name of ['lost', 'departure']) {
  test(`the sharp and the coarse picture of the ${name} view agree`, async ({ page }) => {
    await paintMap(page, 'clouds', 'black');
    // Only one of them knows the weather of a real day.
    await page.route('**/voidbound/earth/*-weather*.webp*', route => route.fulfill({ status: 404 }));
    const blurred = async () => {
      await openFilm(page);
      return page.evaluate(async moment => {
        const data = await window.exposure(moment);
        const cells = [];
        for (let y = 420; y < 700; y += 10) for (let x = 200; x < 1000; x += 10) {
          let sum = 0;
          for (let dy = 0; dy < 10; dy++) for (let dx = 0; dx < 10; dx++) sum += data[4 * ((y + dy) * 1280 + x + dx) + 1];
          cells.push(sum / 100);
        }
        return cells;
      }, moments[name]);
    };
    const sharp = await blurred();
    await withoutSheets(page);
    const coarse = await blurred();
    const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
    const [a, b] = [sharp, coarse].map(values => values.map(v => v - mean(values)));
    expect(sharp).not.toEqual(coarse);
    expect(dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b))).toBeGreaterThan(.85);
  });
}

test('from the Moon one sees the globe to its edge and nothing behind it', async ({ page }) => {
  const [[lat, lon]] = [(await openFilm(page)).yard.place];
  const away = Array.from({ length: 180 * 90 }, (_, i) => [2 * (i % 180) - 179, 2 * Math.floor(i / 180) - 89])
    .map(([x, y]) => [x, y, Math.acos(dot(globe([lat, lon]), globe([y, x]))) / radians]);
  const cells = (from, to) => away.filter(([, , angle]) => angle > from && angle < to).map(([x, y]) => [x - 1, y - 1, x + 1, y + 1]);
  expect((await visibleShare(page, cells(77, 83), ['yard'])).yard, 'a belt 80 degrees from the middle').toBeGreaterThan(.0005);
  expect((await visibleShare(page, cells(93, 181), ['yard'])).yard, 'the far side').toBe(0);
});

test('from the Moon the rim of Earth glows towards the Sun and fades on the night side', async ({ page }) => {
  const views = await openFilm(page);
  // Brightness at a few distances from the middle, each the median of an arc,
  // so that no lamp or truss of the dock counts. Degrees run anticlockwise
  // from the right. The Sun stands at 188 degrees.
  const arc = (from, to, r) => Array.from({ length: to - from + 1 }, (_, i) => (from + i) * radians)
    .map(a => pixelOf('yard', views.yard, 0, [r * Math.cos(a), r * Math.sin(a)]));
  const across = (from, to) => ({ inside: arc(from, to, .94), rim: arc(from, to, .995), sky: arc(from, to, 1.08) });
  const { sunny, night } = await page.evaluate(async ([moment, sides, width]) => {
    const data = await window.exposure(moment);
    const light = ([x, y]) => [.21, .72, .07].reduce((sum, weight, c) => sum + weight * data[4 * (y * width + x) + c], 0);
    const middle = pixels => pixels.map(light).sort((a, b) => a - b)[pixels.length >> 1];
    return Object.fromEntries(Object.entries(sides).map(([side, rings]) =>
      [side, Object.fromEntries(Object.entries(rings).map(([ring, pixels]) => [ring, middle(pixels)]))]));
  }, [moments.yard, { sunny: across(190, 205), night: across(-36, 6) }, width]);
  const values = JSON.stringify({ sunny, night });
  expect(sunny.rim, values).toBeGreaterThan(200);
  expect(night.rim, values).toBeLessThan(60);
  expect(night.rim, 'a faint line parts Earth from the sky ' + values).toBeGreaterThan(night.sky + 10);
});

// Spots of the disc at which one sees these places. The wide field of the
// departure has no simple formula, so look for each place in the picture.
const spotsOf = (page, name, places) => page.evaluate(async ([name, places]) => {
  const { earthViews, globePoint, groundAt, viewRotation } = await import('/js/voidbound/earth-views.mjs');
  const view = earthViews[name], rotation = viewRotation(view);
  const away = ([x, y], [lat, lon]) => {
    if (Math.hypot(x, y) > .9999) return Infinity;
    const [a, b] = groundAt(view, globePoint(view, [x, y]), rotation);
    return Math.hypot(a - lat, (b - lon) * Math.cos(lat * Math.PI / 180));
  };
  return Object.fromEntries(Object.entries(places).map(([label, place]) => {
    let best = [0, .8], step = .1;
    while (step > 1e-5) {
      const around = [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap(i => [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(j => [best[0] + i * step, best[1] + j * step]));
      best = around.reduce((a, b) => away(b, place) < away(a, place) ? b : a, best);
      step *= .6;
    }
    return [label, best];
  }));
}, [name, places]);

// The ground goes on passing below the ship. How far it still has to turn, in
// radians around the middle of the disc.
const groundTurn = (page, name, time) => page.evaluate(async ([name, time]) => {
  const { launchAt } = await import('/js/voidbound/launch.mjs');
  const { earthViews } = await import('/js/voidbound/earth-views.mjs');
  return name === 'departure' ? launchAt(name, time).ground / earthViews[name].disc.radius : 0;
}, [name, time]);
const turned = ([x, y], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];

// The clouds of a view with sharp pictures are those of real days, baked for
// the film, and the clouds that earth-painting.mjs adds to them. Draw it with them, without any and closed all over. Where the last
// two differ one sees the ground. Where the first two differ a cloud shows.
const cell = 4;
async function skyOf(page, name, times, places) {
  const sheets = '**/voidbound/earth/*-weather*.webp*';
  await page.goto('/games/stargazer/');
  const plain = colour => page.evaluate(colour => {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 64;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 64, 64);
    return sheet.toDataURL('image/webp').split(',')[1];
  }, colour);
  const [white, black] = [await plain('white'), await plain('black')];
  const lightWith = async (image, painted) => {
    await page.unroute(sheets);
    if (image) await page.route(sheets, route => route.fulfill({ contentType: 'image/webp', body: Buffer.from(image, 'base64') }));
    await openFilm(page, painted ? {} : { [name]: { painted: false } });
    return page.evaluate(async ([id, times, width, cell]) => {
      const pictures = [];
      for (const time of times) {
        const data = await window.exposure([id, time]), light = [];
        for (let y = 0; y < width * 9 / 16; y += cell) for (let x = 0; x < width; x += cell) {
          const i = 4 * (y * width + x);
          light.push(data[i] + data[i + 1] + data[i + 2]);
        }
        pictures.push(light);
      }
      return pictures;
    }, [moments[name][0], times, width, cell]);
  };
  const closed = await lightWith(white), clear = await lightWith(black), own = await lightWith(undefined, true);
  const spots = await spotsOf(page, name, places);
  const { [name]: view } = await page.evaluate(async () => (await import('/js/voidbound/earth-views.mjs')).earthViews);
  const { radius } = view.disc, columns = width / cell;
  // How much the clouds of the day and a closed deck change the light of a spot, in
  // steps of 765. For the places, the first as a part of the second.
  const changes = [], over = Object.fromEntries(Object.keys(places).map(label => [label, []]));
  for (const [i, time] of times.entries()) {
    const clock = await page.evaluate(([id, time]) => window.clock(id, time), [moments[name][0], time]);
    const [left, top] = onGate(name, view, clock, [0, 0]);
    const inSight = k => Math.abs(closed[i][k] - clear[i][k]) > 12;
    for (let k = 0; k < clear[i].length; k++) {
      const x = k % columns * cell, y = Math.floor(k / columns) * cell;
      const depth = radius - Math.hypot(x * gate[0] / width - left, y * gate[0] / width - top);
      // Leave out the haze at the rim, and the lower corners in which the speakers stand.
      const behindFace = y > .66 * width * 9 / 16 && Math.min(Math.abs(x / width - .12), Math.abs(x / width - .87)) < .07;
      if (depth > 29 && inSight(k) && !behindFace) changes.push([own, closed].map(pictures => Math.abs(pictures[i][k] - clear[i][k])));
    }
    const turn = await groundTurn(page, name, clock);
    for (const [label, spot] of Object.entries(spots)) {
      const [x, y] = pixelOf(name, view, clock, turned(spot, -turn)).map(v => Math.round(v / cell));
      const around = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => (y + dy) * columns + x + dx));
      const change = pictures => around.reduce((sum, k) => sum + Math.abs(pictures[i][k] - clear[i][k]), 0);
      // Among bright lamps a closed deck can be as bright as single spots of the city.
      if (inGate([x * cell, y * cell]) && change(closed) > 12 * around.length) over[label].push(change(own) / change(closed));
    }
  }
  // A cover of .3 changes the light by about a ninth of what a closed deck does. One
  // sees a cloud only if that is a few steps.
  const share = changes.filter(([cloud, deck]) => cloud > 8 && cloud > .11 * deck).length / changes.length;
  return { share, over, named: view.clouds.share };
}

const landmarks = {
  lost: { 'Los Angeles': [34, -118.2], 'San Francisco': [37.6, -122.2], Dallas: [32.8, -96.8], Houston: [29.8, -95.4], Chicago: [41.8, -87.7],
    'New York': [40.7, -74], Miami: [25.8, -80.2], 'the tip of Florida': [25.3, -80.8], 'the north of Yucatan': [21.1, -89], 'Baja California': [24.5, -111.5] },
  departure: { Madrid: [40.4, -3.7], Lisbon: [38.8, -9.1], Paris: [48.9, 2.4], Milan: [45.5, 9.2], Rome: [41.9, 12.5], Sardinia: [40, 9], 'the south coast of Sicily': [37.1, 14],
    Tunis: [36.7, 10.1], Algiers: [36.7, 3.1] },
};
for (const [name, times] of [['lost', [16, 22, 34]], ['departure', [14, 24, 33]]]) {
  test(`a fifth to a quarter of the ground lies under clouds in the ${name} view, and one still knows it`, async ({ page }) => {
    const { share, named, over } = await skyOf(page, name, times, landmarks[name]);
    expect.soft(share).toBeGreaterThan(.2);
    expect.soft(share).toBeLessThan(.25);
    expect.soft(Math.abs(share - named), 'the table names the share').toBeLessThan(.03);
    for (const [label, clouds] of Object.entries(over)) {
      expect.soft(clouds.length, `${label} is in sight`).toBeGreaterThan(0);
      expect.soft(Math.max(...clouds), `clouds over ${label}`).toBeLessThan(.6);
    }
  });
}

test('the lamps still burn in the west of Europe when the Sun has long risen in the east', async ({ page }) => {
  const views = await openFilm(page);
  const time = await page.evaluate(() => window.clock('preface', 33));
  const places = await spotsOf(page, 'departure', { Madrid: [40.4, -3.7], Paris: [48.86, 2.35], Bulgaria: [42.4, 25.5] });
  const turn = await groundTurn(page, 'departure', time);
  const spots = Object.fromEntries(Object.entries(places).map(([label, spot]) => [label, pixelOf('departure', views.departure, time, turned(spot, -turn))]));
  const light = await page.evaluate(async ([spots, width]) => {
    const data = await window.exposure(['preface', 33]);
    return Object.fromEntries(Object.entries(spots).map(([label, [x, y]]) => {
      const values = [];
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
        const i = 4 * ((y + dy) * width + x + dx);
        values.push(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]);
      }
      values.sort((a, b) => a - b);
      return [label, { ground: values[Math.round(.25 * values.length)], brightest: values.at(-4) }];
    }));
  }, [spots, width]);
  for (const city of ['Madrid', 'Paris']) {
    expect(light[city].brightest, `${city} shines`).toBeGreaterThan(130);
    expect(light[city].ground, `${city} lies in the dusk`).toBeLessThan(60);
  }
  expect(light.Bulgaria.ground, 'the east lies in the Sun').toBeGreaterThan(70);
});

test('the fine city lights add detail, and without them the count still has its cities', async ({ page }) => {
  // How much the light around Dallas changes from one pixel to the next, and how bright it is.
  const texas = async () => {
    const views = await openFilm(page);
    const clock = await page.evaluate(() => window.clock('lost', 30));
    const [x, y] = pixelOf('lost', views.lost, clock, seen(views.lost, [32.8, -96.8]));
    return page.evaluate(async ([x, y, width]) => {
      const data = await window.exposure(['lost', 30]);
      const light = (x, y) => data[4 * (y * width + x) + 1];
      let detail = 0, brightest = 0;
      for (let dy = -40; dy <= 40; dy++) for (let dx = -60; dx <= 60; dx++) {
        const here = light(x + dx, y + dy);
        detail += Math.abs(4 * here - light(x + dx + 1, y + dy) - light(x + dx - 1, y + dy) - light(x + dx, y + dy + 1) - light(x + dx, y + dy - 1)) / 4;
        brightest = Math.max(brightest, here);
      }
      return { detail, brightest };
    }, [x, y, width]);
  };
  await page.goto('/games/stargazer/');
  const fine = await texas();
  await page.route('**/voidbound/earth/*-lamps.webp*', route => route.fulfill({ status: 404 }));
  const coarse = await texas();
  expect(coarse.brightest).toBeGreaterThan(150);
  expect(fine.brightest).toBeGreaterThan(150);
  expect(fine.detail / coarse.detail).toBeGreaterThan(1.05);
});

test('no bank of clouds beside Africa faces its own mirror image', async ({ page }) => {
  await openFilm(page);
  for (const time of [17, 20, 24]) {
    const likeness = await page.evaluate(async ([time, width]) => {
      const data = await window.exposure(['shipyard', time]);
      const light = (x, y) => data[4 * (y * width + x)] + data[4 * (y * width + x) + 1] + data[4 * (y * width + x) + 2];
      // Without the slow fall of light from the bright limb only the clouds count.
      const detail = (x, y) => {
        let sum = 0;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) sum += light(x + dx, y + dy) / 81;
        return light(x, y) - sum;
      };
      // The open sea between America and Africa, in bands: an axis follows a bent meridian.
      const pattern = Array.from({ length: 105 }, (_, y) => Array.from({ length: 70 }, (_, x) => detail(774 + x, 16 + y)));
      const bands = [0, 26, 52, 78].map(top => pattern.slice(top, top + 27));
      const alike = bands.map(band => {
        const results = [];
        for (let axis = 22; axis < 48; axis++) {
          let across = 0, left = 0, right = 0;
          for (const row of band) for (let away = 1; away <= 18; away++) {
            const [a, b] = [row[axis - away], row[axis + away]];
            across += a * b;
            left += a * a;
            right += b * b;
          }
          results.push(across / Math.sqrt(left * right));
        }
        return Math.max(...results);
      });
      return alike.reduce((sum, v) => sum + v, 0) / alike.length;
    }, [time, width]);
    expect(likeness, `At ${time} s`).toBeLessThan(.27);
  }
});

const {test, expect} = require('@playwright/test');

const mars = '/SEBook/interviews/mars-friends/';
const concert = '/SEBook/interviews/concert-cues/';
const animation = /\/scenes\/(?:motion\/[^/]+|opening\/[^/]+\/motion)\.svg$/;

test('scenery can be stopped across a change of speaker and resumed without playing dialogue', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const active = [];
  page.on('request', request => { if (animation.test(request.url())) active.push(new URL(request.url()).pathname); });
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  await page.goto(mars);
  const pause = page.getByRole('button', {name:'Pause scenery', exact:true});
  const play = page.getByRole('button', {name:'Play scenery', exact:true});
  await expect(pause).toBeVisible();
  await expect.poll(() => active).toContain(scenario.opening.beats[0].artwork + '/motion.svg');
  await page.getByRole('button', {name:'Next scene'}).click();
  await expect.poll(() => active).toContain(scenario.opening.beats[1].artwork + '/motion.svg');
  await pause.click();
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await expect(play).toBeVisible();
  await page.getByRole('button', {name:/Val Orbital/}).click();
  await expect(page.getByText('Space station in Mars orbit', {exact:true})).toBeVisible();
  const station = '/assets/stakeholder-interviews/scenes/motion/mars-orbital-station.svg';
  expect(active).not.toContain(station);
  await play.click();
  await expect.poll(() => active).toContain(station);
  await page.getByRole('button', {name:/Ari Friend/}).click();
  await expect.poll(() => active).toContain('/assets/stakeholder-interviews/scenes/motion/earth-kitchen.svg');
  await expect(page.locator('[data-stage-audio]')).toHaveJSProperty('paused', true);
});

test('reduced motion shows scenery as paused and loads only the still scenes', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const requests = [];
  page.on('request', request => { if (animation.test(request.url())) requests.push(request.url()); });
  await page.goto(mars);
  const paused = page.getByRole('button', {name:'Scenery paused', exact:true});
  await expect(paused).toBeVisible();
  await expect(paused).toBeDisabled();
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await page.getByRole('button', {name:/Val Orbital/}).click();
  const background = page.locator('img.interview-stage__set');
  await expect.poll(() => background.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(paused).toBeVisible();
  await expect(paused).toBeDisabled();
  expect(requests).toEqual([]);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const pause = page.getByRole('button', {name:'Pause scenery', exact:true});
  await expect(pause).toBeEnabled();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  await pause.click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(paused).toBeDisabled();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(page.getByRole('button', {name:'Play scenery', exact:true})).toBeEnabled();
  await page.goto(concert);
  await expect(page.getByRole('button', {name:'Start briefing'})).toBeVisible();
  await expect(page.getByRole('button', {name:/scenery/i})).toHaveCount(0);
});

test('the moving Seattle ferry and its wake pass behind shoreline trees', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(mars);
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await page.getByRole('button', {name:/Ari Friend/}).click();
  const view = page.locator('img.interview-stage__set');
  await expect.poll(() => view.evaluate(img => new URL(img.src).hash)).toBe('#in-motion');
  await page.getByRole('button', {name:'Pause scenery'}).click();
  await expect.poll(() => view.evaluate(img => new URL(img.src).hash)).toBe('');

  const evidence = await view.evaluate(async img => {
    const source = new DOMParser().parseFromString(await (await fetch(img.src)).text(), 'image/svg+xml');
    const inlet = source.getElementById('puget-sound').cloneNode(true);
    inlet.removeAttribute('transform');
    const svg = source.documentElement.cloneNode(false);
    svg.removeAttribute('id');
    svg.setAttribute('width', '1000');
    svg.setAttribute('height', '100');
    svg.setAttribute('viewBox', '0 230 1000 100');
    svg.append(source.querySelector('defs').cloneNode(true));
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 100;
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    async function pixels(drawing) {
      svg.append(drawing);
      const picture = new Image();
      picture.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml'}));
      try {
        await picture.decode();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(picture, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      } finally {
        URL.revokeObjectURL(picture.src);
        drawing.remove();
      }
    }
    const foreground = await pixels(inlet.querySelector('#near-shore').cloneNode(true));
    const empty = inlet.cloneNode(true);
    empty.querySelector('#ferry-lane').remove();
    const backdrop = await pixels(empty);
    let occluded = 0, leaked = 0, exposed = 0;
    for (const x of [241, 499, 746, 924]) {
      inlet.querySelector('#ferry-crossing').setAttribute('transform', `translate(${x} 280)`);
      const vessel = await pixels(inlet.querySelector('#ferry-lane').cloneNode(true));
      const actual = await pixels(inlet.cloneNode(true));
      for (let i = 0; i < vessel.length; i += 4) {
        if (vessel[i + 3] < 245) continue;
        const diff = Math.max(...[0,1,2].map(c => Math.abs(actual[i+c] - backdrop[i+c])));
        if (foreground[i+3] === 255) {
          occluded++;
          if (diff > 2) leaked++;
        } else if (foreground[i+3] === 0 && diff > 10) exposed++;
      }
    }
    return {occluded, leaked, exposed};
  });
  expect(evidence.occluded, 'the route crosses real tree silhouettes').toBeGreaterThan(30);
  expect(evidence.exposed, 'the ferry is visible on open water').toBeGreaterThan(100);
  expect(evidence.leaked, 'opaque shore pixels cover the vessel').toBe(0);
});

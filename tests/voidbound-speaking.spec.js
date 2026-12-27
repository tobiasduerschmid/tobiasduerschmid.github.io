// Whether a viewer can see that somebody in a corner of the film speaks.
const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

// The height of the dark and of the teeth that show between the lips, in
// millimetres of the head, for the longest open vowels and for the closed
// consonants of each person and of each line on camera. The head is held still, the mouth is that of the film.
function mouthsOfTheFilm(page) {
  return page.evaluate(async () => {
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ createRig },{ faces },{ actorKey },{ prologue },{ openingPerformances },acting] = await Promise.all(
      ['crew-actor','crew-geometry','crew-cast','narrative','speech-cues','opening-acting'].map(load));
    const takes = Object.assign({},...await Promise.all(['cutaways','performances']
      .map(async part => (await fetch('/assets/voidbound/opening-' + part + '.json')).json())));
    const view = document.createElement('canvas');
    view.width = view.height = 724;
    const gl = view.getContext('webgl2',{ alpha:true, depth:true, antialias:true });
    const rigs = {};
    for (const sheet of ['crew','hana']) {
      const image = new Image();
      image.src = '/assets/voidbound/' + sheet + '.webp';
      await image.decode();
      rigs[sheet] = createRig(gl,image,true);
    }
    const still = { nod:0, turn:0, incline:0, lean:0, breath:.5, gazeX:0, gazeY:0, blink:0, brow:0, smile:0,
      jaw:0, wide:0, round:0 };
    const mouth = ['jaw','mandible','lateral','forward','raise','depress','wide','round','pucker','funnel','dimple',
      'compression','cheekPull','dental','tongue'];

    // A column of light through the lips: [red, green, brightness] from top to bottom.
    function column(x, y) {
      const pixels = new Uint8Array(4*56);
      gl.readPixels(Math.round(x),724-Math.round(y)-40,1,56,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return Array.from({ length:56 },(_,i) => pixels.subarray(4*(55-i),4*(55-i)+3))
        .map(([r,g,b]) => [r,g,.3*r+.59*g+.11*b]);
    }
    const middleOf = values => values.toSorted((a,b) => a-b)[values.length>>1];
    function shown(face, pose) {
      rigs[face === faces.hana ? 'hana' : 'crew'](face,pose);
      const pixels = Math.hypot(...face.model.geometry(true).axes.slice(0,3)); // in a millimetre
      const heights = [];
      for (let i=2; i<face.lips.length-2; i+=2) {
        const light = column(face.lips[i],face.lips[i+1]);
        const lip = middleOf(light.slice(2,11).map(([,,level]) => level));
        // Lips are red. Teeth are not. The seam is in row 15, and the opening goes
        // on from there until the lower lip begins. Its edges are soft.
        const inside = light.map(([r,g,level]) => level<.7*lip || level>1.2*lip && g>.76*r);
        let first = 13, last = 13;
        while (first<20 && !inside[first]) first++;
        for (let row=first; row<inside.length && row-last<=2; row++) if (inside[row]) last = row;
        heights.push((last-first)/pixels);
      }
      return middleOf(heights);
    }

    const seen = {};
    for (const shot of prologue.filter(({ lines }) => lines)) {
      for (const cut of acting.portraitCuts(shot,acting.openingTracks(shot,takes))) for (const line of cut.lines ?? []) {
        const face = faces[actorKey(cut.person)];
        const sounds = openingPerformances[line.clip][0].split(' ')
          .map(key => ({ at:parseInt(key,10)/100, sound:key.replace(/^\d+/,'') }));
        const found = [cut.person,line.clip].map(name => seen[name] ??= { face, vowels:[], closed:[] });
        for (const [i,{ at, sound }] of sounds.entries()) {
          const end = sounds[i+1]?.at ?? at;
          const spoken = { length:end-at, time:line.start+(at+end)/2, shot, cut };
          if (/^(AA|AE|AH|AO|AW|AY|EH|EY)$/.test(sound)) found.forEach(({ vowels }) => vowels.push(spoken));
          else if (/^[MBP]$/.test(sound) && end-at>=.05) found.forEach(({ closed }) => closed.push(spoken));
        }
      }
    }
    const measured = {};
    for (const [name,{ face, vowels, closed }] of Object.entries(seen)) {
      if (!vowels.length) continue;
      const rest = shown(face,still);
      const opening = ({ shot, cut, time }) => {
        const pose = acting.performanceAt(shot,cut,time);
        return shown(face,{ ...still, ...Object.fromEntries(mouth.map(key => [key,pose[key] ?? 0])) })-rest;
      };
      measured[name] = {
        open:middleOf(vowels.toSorted((a,b) => b.length-a.length).slice(0,12).map(opening)),
        closed:middleOf([0,...closed.slice(0,12).map(opening)]),
      };
    }
    return measured;
  });
}

test('an open mouth can be seen on everybody who speaks from the corner, and closed lips too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  // On the bridge no film draws faces beside those of the test.
  await page.goto('/games/stargazer/?screen=bridge');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no facial skeleton.');
  const mouths = await mouthsOfTheFilm(page);
  // Sophia tells the story, and nobody has to wonder whether she speaks.
  const { open:clear } = mouths.hana;
  for (const person of ['engineer','captain','pilot']) {
    expect.soft(mouths[person].open,person + ' opens the mouth on open vowels').toBeGreaterThan(.5*clear);
    expect.soft(mouths[person].closed,person + ' closes the lips on M, B and P').toBeLessThan(.3*clear);
  }
  // The report of the emergency is the loudest line in a corner of the film.
  expect.soft(mouths['arrival-dark-0'].open,'the report is urgent').toBeGreaterThan(1.25*clear);
});

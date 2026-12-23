const { test, expect } = require('@playwright/test');
const { replaceExport, holdLens, openFilm } = require('./helpers/young-sophia.js');

// How the picture of young Sophia answers to her small movements. Replace what
// decides about them, hold the moment, and change only the pose. The camera, the
// wind and the authored acting are then the same every time.
const still = { pitch:0, yaw:0, sway:0 };

test.beforeEach(async ({ page }) => {
  await holdLens(page,'pose');
  await replaceExport(page,'ridge-life.mjs','observerLife',`return () => window.pose ?? ${JSON.stringify(still)};`);
  test.skip(!await openFilm(page),'No WebGL2 device for the film.');
});

// Where small pieces of the picture, given as [x, y], go when the pose changes.
async function moved(page, time, change, pieces) {
  const places = await page.evaluate(async ({ time,still,pose,pieces }) => {
    const see = pose => { window.pose = pose; return window.brightnessAt(time); };
    return window.follow(await see(still),await see(pose),pieces);
  },{ time,still,pose:{ ...still,...change },pieces:Object.values(pieces) });
  return Object.fromEntries(Object.keys(pieces).map((name,i) => [name,places[i]]));
}

const apart = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const nowhere = [0,0];

// Neighbours on the head that a viewer would see part: skin beside hair.
const face = { nose:[497,229], eyeCorner:[561,156], ear:[796,320], hairAtEar:[762,281],
  forehead:[538,37], hairline:[590,63], collar:[383,494], cord:[364,577],
  ponytail:[886,307], painted:[989,395], drawn:[1037,522] };

test('when her head turns, hair and ear turn with her face and her collar stays', async ({ page }) => {
  for (const [name,change] of [['chin up',{ pitch:-.05 }],['to the side',{ yaw:.05 }]]) {
    const to = await moved(page,11,change,face);
    expect(apart(to.nose,nowhere),name+': the nose moves').toBeGreaterThan(7);
    expect(apart(to.ear,to.hairAtEar),name+': the hair slides on the ear').toBeLessThan(5);
    expect(apart(to.forehead,to.hairline),name+': the hair slides on the forehead').toBeLessThan(4);
    // Painted and drawn hair hang on the same head.
    expect(apart(to.ear,to.ponytail),name+': the ponytail comes off').toBeLessThan(6);
    expect(apart(to.painted,to.drawn),name+': a loose strand comes off').toBeLessThan(5.5);
    expect(apart(to.collar,nowhere),name+': the collar moves').toBeLessThan(2);
    expect(apart(to.cord,nowhere),name+': the jacket moves').toBeLessThan(2);
  }
  const { nose } = await moved(page,11,{ pitch:-.05 },face);
  expect(nose[1],'negative pitch raises the chin').toBeLessThan(-7);
});

test('when her weight shifts, head and shoulders move as one', async ({ page }) => {
  const to = await moved(page,11,{ sway:12 },face);
  for (const [name,place] of Object.entries(to)) {
    expect(place[0],name).toBeGreaterThan(3);
    expect(apart(place,to.nose),name+' parts from the nose').toBeLessThan(2.5);
  }
});

test('at the telescope her feet stay where they are when her weight shifts', async ({ page }) => {
  const body = { head:[818,152], hood:[805,215], hem:[757,385], shoe:[780,608] };
  const swayed = await moved(page,3,{ sway:6 },body);
  for (const name of ['head','hood','hem']) expect(swayed[name][0],name).toBeGreaterThan(3);
  expect(swayed.shoe).toEqual(nowhere);
  const looksUp = await moved(page,3,{ pitch:-.12 },body);
  const looksDown = await moved(page,3,{ pitch:.12 },body);
  // Seen from behind, a rising chin takes the crown back and down.
  expect(looksUp.head[1],'chin up').toBeGreaterThan(0);
  expect(looksDown.head[1],'chin down').toBeLessThan(0);
  expect(apart(looksUp.hood,nowhere),'the hood stays').toBeLessThan(1.5);
});

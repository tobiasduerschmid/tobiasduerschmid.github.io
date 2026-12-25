// Every crew member is one painting. These tests hold each head within what its painting can
// show, and keep the eyes of whoever speaks open, in the film, in the clips and in the
// conversations. Tobias saw Mara turned too far: "her head seems a little bit deformed and
// not very pretty and healthy".
const test = require('node:test');
const assert = require('node:assert/strict');

// Beyond these a cheek and a jaw become broader than they were painted. The unit of the turn
// is about 14 degrees, that of the chin about 12.
const most = { turn:.36, nod:.40 };
// Eyes that are narrowed more than this look tired or ill.
const narrowest = .35, eyeToEye = .1;
// A broad smile or a deep frown narrows them more, and then it looks like joy or anger.
const explained = ({ smile, brow }) => .45*Math.max(0,smile,-brow)**2;
const frames = (from, to) => Array.from({ length:Math.max(1,Math.ceil((to-from)*30)) },(_,i) => from+i/30);

async function filmLines() {
  const { portraitCuts, portraitPose } = await import('../../js/voidbound/opening-acting.mjs');
  const { prologue, laterShots } = await import('../../js/voidbound/narrative.mjs');
  const known = new Map(), cuts = shot => {
    if (!known.has(shot)) known.set(shot,portraitCuts(shot,new Map()));
    return known.get(shot);
  };
  return [...prologue,...laterShots].flatMap(shot => cuts(shot).map(cut => ({
    name:`${shot.id}, ${cut.person} from ${cut.start.toFixed(1)} s`, shot, cut, pose:t => portraitPose(cuts,shot,cut,t,false) })));
}

test('no head in the film goes beyond its painting', async () => {
  for (const { name, cut, pose } of await filmLines()) for (const t of frames(cut.start-.3,cut.end+.3)) {
    const face = pose(t);
    for (const [key,limit] of Object.entries(most)) {
      // Sophia was painted looking past us. Turned to us she may go farther.
      const allowed = key === 'turn' && cut.person === 'hana' && face.turn < 0 ? .64 : limit;
      assert.ok(Math.abs(face[key]) <= allowed,`${name}: ${key} ${face[key].toFixed(2)} at ${t.toFixed(2)} s`);
    }
  }
});

test('whoever speaks in the film has open eyes, and wide awake ones for the player', async () => {
  const { facingTimes } = await import('../../js/voidbound/acting.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  for (const { name, shot, cut, pose } of await filmLines()) {
    for (const t of frames(cut.start,cut.end)) assert.ok(pose(t).squint <= narrowest,`${name}: lids at ${pose(t).squint.toFixed(2)} at ${t.toFixed(2)} s`);
    if (cut.listening) continue;
    for (const i of cut.indices) {
      const clip = `${shot.id}-${i}`, { starts, duration } = openingAudio[shot.id];
      const length = (starts[i+1] ?? duration)-starts[i];
      for (const [from,to] of facingTimes(clip,openingPerformances[clip][1],length)) {
        // The lids come along a moment after the eyes.
        for (const t of frames(starts[i]+from+.35,starts[i]+to-.05)) {
          assert.ok(pose(t).squint <= eyeToEye+explained(pose(t)),`${clip}: lids at ${pose(t).squint.toFixed(2)} at ${t.toFixed(2)} s, eye to eye`);
        }
      }
    }
  }
});

test('no head in a conversation goes beyond its painting', async () => {
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const { recordings } = await import('../tools/voidbound-audition/catalog.mjs');
  let lines = 0;
  for (const [clip,[phones]] of Object.entries(performances)) {
    const person = recordings.get(clip)?.person;
    if (!person) continue;
    lines++;
    const length = parseInt(phones.split(' ').at(-1),10)/100+.4, pose = auditionLine(person,clip,length,null);
    for (const t of frames(0,length)) {
      const face = pose(t);
      for (const [key,limit] of Object.entries(most)) assert.ok(Math.abs(face[key]) <= limit,`${clip}, ${person}: ${key} ${face[key].toFixed(2)} at ${t.toFixed(2)} s`);
      assert.ok(face.squint <= narrowest,`${clip}, ${person}: lids at ${face.squint.toFixed(2)} at ${t.toFixed(2)} s`);
    }
  }
  assert.ok(lines > 60,`only ${lines} recordings were looked at`);
});

test('the look into the lens is made with the eyes, not with the head alone', async () => {
  const { marks } = await import('../../js/voidbound/poses.mjs');
  const { headGain } = await import('../../js/voidbound/opening-acting.mjs');
  for (const [person,{ lens }] of Object.entries(marks)) {
    // What the body adds still has to fit.
    // Sophia was painted looking past us, so her head has to come farther than the others.
    assert.ok(Math.abs(headGain.turn*lens.turn) <= (person === 'hana' ? .7 : .3) && headGain.nod*lens.nod <= .3,`${person} turns ${lens.turn} and lowers the chin by ${lens.nod}`);
  }
});

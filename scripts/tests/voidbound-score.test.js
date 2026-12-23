const { test } = require('node:test');
const assert = require('node:assert/strict');

// Every line of the film, also of the scenes after a repair: who speaks it,
// what its notes say and when each word starts, in hundredths of a second.
async function filmLines() {
  const { prologue, passages } = await import('../../js/voidbound/narrative.mjs');
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  return [...prologue,...Object.values(passages)].flatMap(shot => shot.lines.map(({ person },i) => {
    const clip = shot.id+'-'+i;
    return { clip, person, hasFace:Object.hasOwn(faces,person),
      notes:filmScore[clip], words:openingPerformances[clip]?.[1] ?? {} };
  }));
}

// What the head of film-score.mjs explains.
const fields = ['to','mood','looks','undertone','accents','cues','speech','blocking','end','stress','before'];

test('every line of the film has its notes', async () => {
  const { speakers } = await import('../../js/voidbound/narrative.mjs');
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const lines = await filmLines();
  const listeners = [...Object.keys(speakers),'viewer','crew','self'];
  for (const { clip, hasFace, notes } of lines) {
    assert.ok(notes,clip+' has no notes');
    assert.ok(listeners.includes(notes.to),`${clip} is for ${notes.to}`);
    assert.ok(['ease','hold'].includes(notes.end),`${clip} ends with ${notes.end}`);
    assert.deepEqual(Object.keys(notes).filter(field => !fields.includes(field)),[],`${clip} has a note nobody reads`);
    if (!hasFace) continue;
    // Blocking moves the eyes itself. A look beside it would never show.
    assert.equal(notes.looks.length>0,!notes.blocking,`${clip} says ${notes.blocking ? 'twice' : 'nowhere'} where the eyes go`);
    assert.equal(notes.undertone?.length,2,clip+' has no feeling under it');
  }
  assert.deepEqual(Object.keys(filmScore).sort(),lines.map(({ clip }) => clip).sort(),'notes for a line nobody speaks');
});

test('every word the score names is spoken in that line', async () => {
  for (const { clip, notes:{ looks, accents, cues, blocking = [] }, words } of await filmLines()) {
    const named = [
      ...looks.slice(1).map(([word]) => word),
      ...accents.map(([word]) => word),
      ...cues.flatMap(({ at, until }) => [at,until]).filter(anchor => typeof anchor === 'string'),
      ...blocking.slice(1).map(([word]) => word),
    ];
    for (const word of named) assert.ok(Object.hasOwn(words,word),`${clip}: nobody says “${word}”`);
  }
});

test('whoever is named in a look has a place', async () => {
  const { marks } = await import('../../js/voidbound/poses.mjs');
  let named = 0;
  for (const { clip, person, hasFace, notes } of await filmLines()) {
    if (!hasFace) continue;
    const [first,...changes] = notes.looks;
    for (const look of [first,...changes.map(([,pose]) => pose)]) {
      if (!look?.toward) continue;
      named++;
      const place = marks[person][look.toward];
      assert.ok(place,`${clip}: ${person} does not know where to find ${look.toward}`);
      for (const key of ['gazeX','gazeY','turn','nod']) assert.ok(Number.isFinite(place[key]),`${clip}: ${key} of ${look.toward}`);
    }
  }
  assert.ok(named,'nobody looks at anybody by name');
});

test('a line says once where the eyes go', async () => {
  for (const { clip, notes, words } of await filmLines()) {
    const looks = notes.looks.slice(1);
    for (const [i,[word,,delay]] of looks.slice(1).entries()) {
      // A delay says that the writer has placed the look by hand.
      if (delay !== undefined) continue;
      const [last] = looks[i];
      const apart = (words[word]-words[last])/100;
      assert.ok(apart>=.3,`${clip}: “${word}” takes the eyes away ${apart.toFixed(2)} s after “${last}”`);
    }
  }
});

test('the people Sophia introduces answer to words she says', async () => {
  const { rollCall } = await import('../../js/voidbound/film-score.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { lines } = prologue.find(shot => shot.id === 'preface');
  for (const { person, names, beat } of rollCall) {
    const said = lines.some((_,i) => {
      const words = openingPerformances['preface-'+i][1];
      return names.some(name => Object.hasOwn(words,name)) && Object.hasOwn(words,beat);
    });
    assert.ok(said,`no line names ${person} and says “${beat}”`);
  }
});

test('a look towards somebody turns eyes and head and leaves the expression alone', async () => {
  const { followLooks } = await import('../../js/voidbound/acting.mjs');
  const { marks, reassure, toward } = await import('../../js/voidbound/poses.mjs');
  const looks = [reassure,['malik',toward('pilot')]];
  const at = seconds => followLooks(looks,seconds,5,{ malik:200 },'captain');
  const before = at(1), after = at(4);
  for (const key of Object.keys(before)) {
    const expected = marks.captain.pilot[key] ?? before[key];
    assert.ok(Math.abs(after[key]-expected)<1e-9,`${key} is ${after[key]} instead of ${expected}`);
  }
  assert.ok(Math.abs(after.gazeX-before.gazeX)>.3,'the eyes do turn');
});

test('a look at somebody without a place says who is looking for whom', async () => {
  const { followLooks } = await import('../../js/voidbound/acting.mjs');
  const { reassure, toward } = await import('../../js/voidbound/poses.mjs');
  const look = (looks,person) => () => followLooks(looks,3,5,{ kite:100 },person);
  assert.throws(look([toward('kite')],'hana'),/hana.*kite/);
  assert.throws(look([reassure,['kite',toward('kite')]],'hana'),/hana.*kite/);
  assert.throws(look([toward('viewer')],undefined),/viewer/);
});

test('every line can be played, also by somebody without a face', async () => {
  const { planLine } = await import('../../js/voidbound/delivery.mjs');
  for (const { clip, person, hasFace } of await filmLines()) {
    const pose = planLine({ clip, person, end:3 }).intent(1);
    for (const [key,value] of Object.entries(pose)) {
      assert.ok(Number.isFinite(value),`${clip}: ${key} is ${value}`);
      if (!hasFace) assert.equal(value,0,`${clip}: ${person} moves ${key}`);
    }
  }
});

test('without a look of its own a line is said to the person it is for', async () => {
  const { planLine } = await import('../../js/voidbound/delivery.mjs');
  const { marks } = await import('../../js/voidbound/poses.mjs');
  // Sophia shows her father the bottles.
  const { gazeX, gazeY, turn, nod, smile } = planLine({ clip:'reunion-1', person:'hana', end:6 }).intent(1);
  assert.deepEqual({ gazeX, gazeY, turn, nod },marks.hana.captain);
  assert.equal(smile,0);
});

const frame = 1/60;
const framesIn = (from,to) => Array.from({ length:Math.floor((to-from)/frame)+1 },(_,i) => from+i*frame);

// Every face in a corner of the opening as it is shown, with the recordings
// the film plays. `overrides` changes the feelings of single lines.
async function portraits(overrides) {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { portraitCuts, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const recordings = { ...require('../../assets/voidbound/opening-cutaways.json'),
    ...require('../../assets/voidbound/opening-performances.json') };
  return prologue.flatMap(shot => portraitCuts(shot,openingTracks(shot,recordings),overrides)
    .filter(cut => !inPicture(shot,cut)).map(cut => ({ shot, cut, pose:t => performanceAt(shot,cut,t) })));
}

test('the first picture of a line already shows what the line feels', async () => {
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { deliveries } = await import('../../js/voidbound/delivery-cues.mjs');
  const { emotions } = await import('../../js/face-engine/index.mjs');
  const clips = Object.keys(filmScore).filter(clip => filmScore[clip].mood);
  const withoutMood = Object.fromEntries(clips.map(clip => [clip,{ ...deliveries[clip], mood:undefined }]));
  const plain = await portraits(withoutMood);
  let shown = 0;
  for (const [i,{ cut, pose }] of (await portraits()).entries()) {
    const clip = cut.lines[0]?.clip;
    if (!clips.includes(clip)) continue;
    shown++;
    const [name] = filmScore[clip].mood;
    const [key,full] = Object.entries(emotions[name]).sort(([,a],[,b]) => Math.abs(b)-Math.abs(a))[0];
    const face = pose(cut.start), bare = plain[i].pose(cut.start);
    const change = Math.max(...Object.keys(emotions[name]).map(control => Math.abs(face[control]-bare[control])));
    // Another note of the line may have brought the same feeling already.
    const present = face[key]/full;
    assert.ok(change>=.4*Math.abs(full) || present>=.4,
      `${clip} begins with ${key} ${face[key].toFixed(2)}, ${bare[key].toFixed(2)} without its ${name}`);
  }
  assert.ok(shown>=5,`only ${shown} moods open a cut`);
});

test('the last feeling of a shot does not fade before the cut', async () => {
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { emotions } = await import('../../js/face-engine/index.mjs');
  // The recording adds a little play of the brows to every line.
  const play = .06;
  let held = 0;
  for (const { cut, pose } of await portraits()) {
    const line = cut.lines.at(-1);
    const notes = line && filmScore[line.clip];
    if (notes?.end !== 'hold') continue;
    held++;
    const last = notes.cues.at(-1)?.emotion ?? notes.mood[0];
    const feeling = typeof last === 'string' ? emotions[last] : last;
    const before = pose(cut.end-1), after = pose(cut.end);
    for (const key of ['inner','arch','brow','smile'].filter(control => Math.abs(feeling[control] ?? 0)>=.15)) {
      const strength = Math.max(Math.abs(before[key]),Math.abs(after[key]));
      const grown = Math.sign(after[key]) === Math.sign(before[key]) && Math.abs(after[key]) === strength;
      assert.ok(grown || Math.abs(after[key]-before[key])<=Math.max(.15*strength,play),
        `${line.clip}: ${key} goes from ${before[key].toFixed(2)} to ${after[key].toFixed(2)} in the last second`);
    }
  }
  assert.ok(held>=5,`only ${held} lines hold to the cut`);
});

// When a control has made a share of its way from the first to the last value.
function reaches(times,values,share) {
  const [from,to] = [values[0],values.at(-1)];
  return times[values.findIndex(value => (value-from)/(to-from)>=share)];
}

test('brows, lids and mouth do not change mood together', async () => {
  const { performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { direction, subtext } = await import('../../js/voidbound/acting.mjs');
  // Two lines with one feeling each, a fifth of a second apart, spoken by
  // somebody who does not move and makes no sound.
  const line = (start,end,feeling) => ({ start, end, preRoll:.09, pauses:[],
    intent:() => ({ ...direction(null), ...subtext(null), ...feeling }),
    speak:(t,base = {}) => ({ ...base, wide:0, round:0 }) });
  const shot = { lines:[{ pause:0 },{ pause:.2 }] };
  const cut = { start:0, end:6, indices:[0,1],
    lines:[line(0,2.8,{ brow:0, squint:.3, smile:-.4 }),line(3,6,{ brow:.4, squint:-.3, smile:0 })],
    body:() => ({ breath:.5, pitch:0, yaw:0, roll:0, lean:0, brow:0 }), eyes:() => ({ gazeX:0, gazeY:0, blink:0 }) };
  const times = framesIn(1.9,3), faces = times.map(t => performanceAt(shot,cut,t));
  const [brow,lids,mouth] = ['brow','squint','smile'].map(key => reaches(times,faces.map(face => face[key]),.1));
  assert.ok(mouth<=lids-.08 && lids<=brow-.08,`the mouth sets out at ${mouth}, the lids at ${lids}, the brows at ${brow}`);
});

test('Sophia’s worry for her father does not turn into a smile at once', async () => {
  const { cut, pose } = (await portraits()).find(({ shot, cut:{ person } }) => shot.id === 'preface' && person === 'hana');
  const malik = cut.lines.find(line => line.clip === 'preface-1').start;
  const times = framesIn(malik-1.1,malik), faces = times.map(pose);
  const smile = share => reaches(times,faces.map(face => face.smile),share);
  const brow = reaches(times,faces.map(face => face.brow),.5);
  assert.ok(brow-smile(.5)>=.08,`half the smile is there at ${smile(.5)}, half the brow at ${brow}`);
  assert.ok(smile(.9)-smile(.1)>=.5,`the smile takes ${smile(.9)-smile(.1)} s`);
});

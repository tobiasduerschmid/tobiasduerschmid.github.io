const { test } = require('node:test');
const assert = require('node:assert/strict');

// Every line of the film, also of the scenes after a repair: who speaks it,
// what its notes say and when each word starts, in hundredths of a second.
async function filmLines() {
  const { prologue, laterShots } = await import('../../js/voidbound/narrative.mjs');
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  return [...prologue,...laterShots].flatMap(shot => shot.lines.map(({ person },i) => {
    const clip = shot.id+'-'+i;
    return { clip, person, hasFace:Object.hasOwn(faces,person),
      notes:filmScore[clip], words:openingPerformances[clip]?.[1] ?? {} };
  }));
}

// What the head of film-score.mjs explains.
const fields = ['to','mood','looks','plannedTurns','undertone','accents','cues','speech','stay','blocking','end','before','listens','stress'];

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
    if ('plannedTurns' in notes) {
      assert.equal(typeof notes.plannedTurns,'boolean',clip+' needs a turn choice');
      assert.ok(hasFace && !notes.blocking,clip+' cannot plan turns without a free gaze');
    }
    if (!hasFace) continue;
    // Blocking moves the eyes itself. A look beside it would never show.
    assert.equal(notes.looks.length>0,!notes.blocking,`${clip} says ${notes.blocking ? 'twice' : 'nowhere'} where the eyes go`);
    assert.ok([2,3].includes(notes.undertone?.length),clip+' has no feeling under it');
  }
  assert.deepEqual(Object.keys(filmScore).sort(),lines.map(({ clip }) => clip).sort(),'notes for a line nobody speaks');
});

test('every word the score names is spoken in that line', async () => {
  for (const { clip, notes:{ looks, accents, cues, blocking = [], undertone = [] }, words } of await filmLines()) {
    const named = [
      ...looks.slice(1).map(([word]) => word),
      ...accents.map(([word]) => word),
      ...cues.flatMap(({ at, until }) => [at,until]).filter(anchor => typeof anchor === 'string'),
      ...blocking.slice(1).map(([word]) => word),
      ...undertone.slice(2),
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
  for (const { person, names, beat, echo } of rollCall) {
    const said = lines.some((_,i) => {
      const words = openingPerformances['preface-'+i][1];
      return names.some(name => Object.hasOwn(words,name)) && words[beat]<words[echo];
    });
    assert.ok(said,`no line names ${person} and says “${beat}” and later “${echo}”`);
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
  const { gazeX, gazeY, turn } = planLine({ clip:'reunion-1', person:'hana', end:6 }).intent(1);
  const { captain } = marks.hana;
  assert.deepEqual([gazeX,gazeY,turn],[captain.gazeX,captain.gazeY,captain.turn]);
});

const frame = 1/60;
const framesIn = (from,to) => Array.from({ length:Math.floor((to-from)/frame)+1 },(_,i) => from+i*frame);

// Every face in a corner of the opening as it is shown, with the recordings
// the film plays. `overrides` changes the feelings of single lines.
// `takes` replaces the recordings, for a film without a sound.
async function portraits(overrides, takes) {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { portraitCuts, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const recordings = { ...require('../../assets/voidbound/opening-cutaways.json'),
    ...require('../../assets/voidbound/opening-performances.json') };
  return prologue.flatMap(shot => portraitCuts(shot,openingTracks(shot,takes ?? recordings),overrides)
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
    const [name,level] = filmScore[clip].mood;
    const [key,full] = Object.entries(emotions[name]).sort(([,a],[,b]) => Math.abs(b)-Math.abs(a))[0];
    const face = pose(cut.start), bare = plain[i].pose(cut.start);
    const change = Math.max(...Object.keys(emotions[name]).map(control => Math.abs(face[control]-bare[control])));
    // Another note of the line may have brought the same feeling already.
    const present = face[key]/full;
    assert.ok(change>=Math.min(.4,.8*level)*Math.abs(full) || present>=.4,
      `${clip} begins with ${key} ${face[key].toFixed(2)}, ${bare[key].toFixed(2)} without its ${name}`);
  }
  assert.ok(shown>=5,`only ${shown} moods open a cut`);
});

test('the last feeling of a shot does not fade before the cut', async () => {
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { emotions } = await import('../../js/face-engine/index.mjs');
  // The recording and the stressed words move the brows as well. Without them
  // the face shows what the feeling alone does.
  const { performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const play = .06;
  let held = 0;
  for (const { shot, cut } of await portraits(undefined,{})) {
    const calm = { ...cut, body:t => ({ ...cut.body(t), brow:0 }) };
    const pose = t => performanceAt(shot,calm,t);
    const line = cut.lines.at(-1);
    const notes = line && filmScore[line.clip];
    if (notes?.end !== 'hold') continue;
    held++;
    const last = notes.cues.at(-1)?.emotion ?? notes.mood[0];
    const feeling = typeof last === 'string' ? emotions[last] : last;
    const before = pose(cut.end-1), after = pose(cut.end);
    for (const key of ['inner','arch','brow','smile'].filter(control => Math.abs(feeling[control] ?? 0)>=.15)) {
      // How much of the feeling is on the face, whichever way it moves it.
      const [once,still] = [before,after].map(face => Math.sign(feeling[key])*face[key]);
      assert.ok(still>=once-Math.max(.15*Math.abs(once),play),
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
    body:() => ({ breath:.5, pitch:0, yaw:0, roll:0, lean:0, brow:0 }), eyes:() => ({ gazeX:0, gazeY:0, blink:0 }),
    feeling:(t,face) => face, mouth:(t,face) => face };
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

test('the settings of a take decide whether its last feeling holds', async () => {
  const { planLine } = await import('../../js/voidbound/delivery.mjs');
  const holds = settings => planLine({ clip:'distress-1', person:'hana', end:8 },settings).holds;
  assert.equal(holds({}),true);
  assert.equal(holds({ end:'ease' }),false);
  assert.equal(planLine({ clip:'drill', end:8 }).holds,false);
});

test('her smile is gone when Sophia asks what might be waiting', async () => {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { cut, pose } = (await portraits()).find(({ shot, cut:{ person } }) => shot.id === 'distress' && person === 'hana');
  const waiting = cut.lines[0].start+openingPerformances['distress-1'][1].waiting/100;
  const mouth = framesIn(waiting,waiting+.8).map(t => pose(t).smile);
  assert.ok(Math.max(...mouth)<-.08,`the corners are at ${Math.max(...mouth)}`);
});

test('Sophia does not smile while she speaks of fear and danger, and the smile leaves softly', async () => {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  // Her painted mouth smiles a little when no muscle moves.
  const serious = -.2;
  for (const [clip,word] of [['shipyard-3','scared'],['preface-0','danger'],['distress-1','watching']]) {
    const { cut, pose } = (await portraits()).find(({ cut:{ person, lines } }) => person === 'hana' && lines.some(line => line.clip === clip));
    const line = cut.lines.find(line => line.clip === clip), at = line.start+openingPerformances[clip][1][word]/100;
    const said = pose(at+.2).smile;
    assert.ok(said<serious,`the corners are at ${said} on “${word}”`);
    for (const t of framesIn(at-.8,at+1.5)) {
      if (t < cut.start) continue;
      const step = Math.abs(pose(t+frame).smile-pose(t).smile);
      assert.ok(step<.06,`the mouth jumps by ${step} near “${word}”`);
    }
  }
});

test('a look towards somebody can bring an expression along', async () => {
  const { followLooks } = await import('../../js/voidbound/acting.mjs');
  const { alarm, marks, reassure, rest, toward } = await import('../../js/voidbound/poses.mjs');
  const late = looks => followLooks(looks,4,5,{ malik:200 },'captain');
  const mixed = { ...rest, ...alarm, ...marks.captain.pilot };
  for (const looks of [[toward('pilot',alarm)],[reassure,['malik',toward('pilot',alarm)]]]) {
    for (const [key,value] of Object.entries(late(looks))) assert.ok(Math.abs(value-mixed[key])<1e-9,key);
  }
  // A startled face is as quick when it turns to somebody.
  const soon = look => followLooks([reassure,['malik',look]],2.05,5,{ malik:200 },'captain').brow;
  assert.equal(soon(toward('pilot',alarm)),soon(alarm));
});

// Where the eyes of a line turn to somebody else by name.
async function addresses() {
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { speakers } = await import('../../js/voidbound/narrative.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  return (await portraits()).flatMap(({ cut, pose }) => cut.lines.flatMap(line => {
    const { looks } = filmScore[line.clip];
    return looks.slice(1).flatMap(([word,look,delay = 0],i) => {
      const before = i ? looks[i][1] : looks[0];
      if (!Object.hasOwn(speakers,look.toward ?? '') || before.toward === look.toward) return [];
      const said = line.start+openingPerformances[line.clip][1][word]/100;
      return [{ clip:line.clip, person:cut.person, target:look.toward, said, from:said+delay-.2, pose }];
    });
  }));
}

test('a name spoken to somebody turns the eyes to them', async () => {
  const { marks } = await import('../../js/voidbound/poses.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const turned = await addresses();
  assert.deepEqual(turned.map(({ clip, target }) => clip+' '+target).sort(),
    ['crossing-1 pilot','kite-1 kite','your-watch-0 pilot']);
  for (const { clip, person, target, said, from, pose } of turned) {
    const place = marks[person][target], away = face => Math.hypot(face.gazeX-place.gazeX,face.gazeY-place.gazeY);
    const before = pose(from), onset = pose(said+.02), after = pose(said+.6);
    assert.ok(away(before)-away(onset)>.3,`${clip}: the eyes come ${away(before)-away(onset)} closer to ${target}`);
    const yaw = (after.turn-before.turn)*headRadians.turn*180/Math.PI;
    const side = Math.sign(place.gazeX-before.gazeX);
    // Turning away from the player takes the whole head.
    assert.ok(side*yaw>=2 && side*yaw<=11,`${clip}: the head follows by ${yaw} degrees`);
  }
});

test('a line for the player is said to the player', async () => {
  const { marks } = await import('../../js/voidbound/poses.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const parts = (await portraits()).filter(({ shot }) => shot.id === 'your-watch');
  for (const { cut, pose } of parts) {
    const [line] = cut.lines, words = openingPerformances[line.clip][1];
    const until = line.start+(words.then ?? Infinity)/100;
    const last = line.phrases.at(-1)[1];
    const moments = [...line.accents.map(at => line.start+at).filter(t => t<until),...framesIn(last-.3,last)];
    const { gazeX, gazeY } = marks[cut.person].lens;
    for (const t of moments) {
      const face = pose(t);
      assert.ok(Math.hypot(face.gazeX-gazeX,face.gazeY-gazeY)<.08,`${line.clip} looks past the player at ${t}`);
    }
  }
});

// Not far: the eyes do most of it, see voidbound-portrait-range.test.js.
test('the head comes along when somebody looks at the player, a moment after the eyes, and stays', async () => {
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { marks } = await import('../../js/voidbound/poses.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const { headGain } = await import('../../js/voidbound/opening-acting.mjs');
  const degrees = (face,key) => face[key]*headRadians[key]*180/Math.PI;
  const turns = (await portraits()).filter(({ shot }) => shot.id === 'your-watch').flatMap(({ cut, pose }) => {
    const [line] = cut.lines, { looks } = filmScore[line.clip];
    const due = ([word,,delay = 0]) => line.start+openingPerformances[line.clip][1][word]/100+delay;
    return looks.slice(1).flatMap((look,i) => {
      const before = i ? looks[i][1] : looks[0];
      if (look[1].toward !== 'lens' || before.toward === 'lens') return [];
      const away = looks.slice(i+2).find(([,{ toward }]) => toward !== 'lens');
      return [{ clip:line.clip, person:cut.person, pose, from:due(look)-.2, until:away ? due(away)-.2 : cut.end }];
    });
  });
  assert.deepEqual(turns.map(({ clip }) => clip),['your-watch-0','your-watch-0','your-watch-1']);
  for (const { clip, person, pose, from, until } of turns) {
    const settled = from+1, { lens } = marks[person];
    const change = key => degrees(pose(settled),key)-degrees(pose(from),key);
    assert.ok(change('turn')<-1.2,`${clip}: the head turns by ${change('turn')} degrees`);
    assert.ok(change('nod')>.8,`${clip}: the chin comes down by ${change('nod')} degrees`);
    // At a cut the eyes are there from the first picture.
    const eyes = framesIn(from,settled).find(t => Math.hypot(pose(t).gazeX-lens.gazeX,pose(t).gazeY-lens.gazeY)<.12);
    const head = framesIn(from,settled).find(t => pose(t).turn-pose(from).turn<(pose(settled).turn-pose(from).turn)/2);
    assert.ok(head-eyes>.15 && head-eyes<.7,`${clip}: the head comes ${head-eyes} s after the eyes`);
    for (const t of framesIn(settled,until)) {
      const face = pose(t);
      // The body moves on. It takes the head no further than this from the mark.
      assert.ok(Math.abs(degrees(face,'turn')-degrees({ turn:headGain.turn*lens.turn },'turn'))<2.6,`${clip} turns away at ${t}`);
      assert.ok(face.incline<0,`${clip} leans away from the player at ${t}`);
    }
  }
});

// What is said to the player: from the first to the last word of each phrase.
const saidToPlayer = [
  ['preface-3','without','architect'], ['preface-5','hey','this'],
  ['your-watch-0',"you're",'breathing'], ['your-watch-0',"let's",'alone'], ['your-watch-1','we','her'],
];

async function phrasesToPlayer() {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const parts = await portraits();
  return saidToPlayer.map(([clip,first,last]) => {
    const { cut, pose } = parts.find(({ cut }) => cut.lines.some(line => line.clip === clip));
    const { start } = cut.lines.find(line => line.clip === clip), words = openingPerformances[clip][1];
    return { name:`${clip} “${first}”`, person:cut.person, pose, from:start+words[first]/100, to:start+words[last]/100 };
  });
}

test('whoever speaks to the player looks into the camera for the whole phrase', async () => {
  const { pastCamera } = await import('../voidbound-eyeline.mjs');
  for (const { name, person, pose, from, to } of await phrasesToPlayer()) {
    for (const t of framesIn(from,to)) {
      const { side, down } = pastCamera(person,pose(t));
      // Within this many degrees somebody still seems to look at us.
      assert.ok(Math.hypot(side,down)<4,`${name} at ${t}: ${side} degrees to the right and ${down} below the camera`);
    }
  }
});

test('nobody blinks on the first words to the player', async () => {
  for (const { name, pose, from, to } of await phrasesToPlayer()) {
    for (const t of framesIn(from,Math.min(from+1.6,to))) assert.ok(pose(t).blink<.2,`${name}: a blink at ${t}`);
  }
});

test('nobody looks away while they talk to the player eye to eye', async () => {
  const { marks } = await import('../../js/voidbound/poses.mjs');
  let said = 0;
  for (const { cut, pose } of (await portraits()).filter(({ cut }) => !cut.listening)) {
    const { lens } = marks[cut.person];
    for (const line of cut.lines) for (const [from,to] of line.facing) {
      for (const t of framesIn(Math.max(from+.25,cut.start),to)) {
        const { gazeX, gazeY } = pose(t);
        // Sophia's own mark lies beside the lens, and her eyes wander over the face.
        const near = cut.person === 'hana' ? .3 : .08;
        assert.ok(Math.hypot(gazeX-lens.gazeX,gazeY-lens.gazeY)<near,`${line.clip}: the eyes leave the player at ${t}`);
      }
      said += to-from;
    }
  }
  assert.ok(said>8,`only ${said} s are said to the player`);
});

test('a side tilt goes and comes with the place it belongs to', async () => {
  const { followLooks } = await import('../../js/voidbound/acting.mjs');
  const { marks, reassure, steady, toward } = await import('../../js/voidbound/poses.mjs');
  const looks = [steady,['you',toward('lens')],['malik',reassure]];
  const tilt = t => followLooks(looks,t,6,{ you:100, malik:300 },'captain').incline;
  assert.equal(tilt(.5),0);
  assert.ok(Math.abs(tilt(2.5)-marks.captain.lens.incline)<1e-9);
  assert.ok(Math.abs(tilt(5))<1e-9);
  assert.equal(followLooks([toward('lens')],0,1,{},'captain').incline,marks.captain.lens.incline);
});

test('Sophia turns to each person she introduces, eyes first, each time in another way, and comes back', async () => {
  const { marks } = await import('../../js/voidbound/poses.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const { cut, pose } = (await portraits()).find(({ shot, cut:{ person } }) => shot.id === 'preface' && person === 'hana');
  const { viewer } = marks.hana;
  // The others stand in the corner on her right, no higher than she does.
  const across = face => face.gazeX>.2 && face.gazeY>.1;
  const visits = [0,1,2].map(i => {
    const { start } = cut.lines[i], times = framesIn(start,start+2.4), there = times.filter(t => across(pose(t)));
    const [from] = there, to = there.at(-1), turned = t => pose(t).turn-pose(from).turn;
    assert.ok(to-from>.4 && to-from<1.5,`with them for ${to-from} s in line ${i}`);
    assert.ok(turned(from+.12)<.05,`the head is as quick as the eyes in line ${i}`);
    const head = Math.max(...framesIn(from,to+.2).map(turned))*headRadians.turn*180/Math.PI;
    assert.ok(head>1,`the head follows by ${head} degrees in line ${i}`);
    const back = pose(to+.2);
    assert.ok(Math.hypot(back.gazeX-viewer.gazeX,back.gazeY-viewer.gazeY)<.3,`not back in line ${i}`);
    const chin = (pose(to).nod-pose(from).nod)*headRadians.nod*180/Math.PI;
    return { long:to-from, head, chin };
  });
  for (const [i,a] of visits.entries()) for (const b of visits.slice(i+1)) {
    const differs = Math.abs(a.long-b.long)>.12 || Math.hypot(a.head-b.head,a.chin-b.chin)>1;
    assert.ok(differs,'two of the looks are the same');
  }
});

// Every pair of looks in the film at one and the same thing, where the eyes have
// just come to it: the second one deepens what the first one saw.
async function sightsNamedLater() {
  const { aimOf } = await import('../../js/voidbound/poses.mjs');
  const { marks } = await import('../../js/voidbound/poses.mjs');
  const { viewerMark } = await import('../../js/voidbound/acting.mjs');
  const apart = (a,b) => Math.hypot(a.gazeX-b.gazeX,a.gazeY-b.gazeY);
  const listener = (person,to) => marks[person][to] ?? viewerMark(person);
  return (await filmLines()).filter(({ hasFace }) => hasFace).flatMap(({ clip, person, notes, words }) => {
    const entries = notes.looks.map((look,i) => i ? { word:look[0], look:look[1], delay:look[2] ?? 0 } : { look });
    return entries.slice(2).flatMap((named,i) => {
      const [before,seen] = [entries[i],entries[i+1]];
      const [from,at,then] = [before,seen,named].map(({ look }) => aimOf(look,person));
      if (apart(from,at)<=.15 || apart(at,then)>.15 || apart(at,listener(person,notes.to))<=.3) return [];
      const face = look => look.as ?? look;
      return [{ clip, person, looks:notes.looks, words, landed:words[seen.word]/100+seen.delay-.02,
        from:face(seen.look), to:face(named.look) }];
    });
  });
}

test('what somebody sees shows on the face before they name it', async () => {
  const { followLooks } = await import('../../js/voidbound/acting.mjs');
  const pairs = await sightsNamedLater();
  assert.deepEqual(pairs.map(({ clip }) => clip).filter(clip => ['arrival-dark-2','preface-5'].includes(clip)),
    ['preface-5','arrival-dark-2']);
  for (const { clip, person, looks, words, landed, from, to } of pairs) {
    const face = followLooks(looks,landed+.6,6,words,person);
    for (const key of ['brow','squint'].filter(control => Math.abs(to[control]-from[control])>.05)) {
      const share = (face[key]-from[key])/(to[key]-from[key]);
      assert.ok(share>=.35 && share<=.65,`${clip}: ${key} has made ${share} of its way before the word`);
    }
  }
});

test('nobody shows a feeling early for a face they keep looking at', async () => {
  const { followLooks } = await import('../../js/voidbound/acting.mjs');
  const { address, delighted, marks, uncertain, windowView } = await import('../../js/voidbound/poses.mjs');
  // Sophia comes back to the viewer, and keeps the answer to herself until she says it.
  const looks = [windowView,['them',address],['prime',delighted]];
  const face = followLooks(looks,2,5,{ them:50, prime:300 },'hana');
  assert.ok(Math.abs(face.squint-address.squint)<1e-9 && Math.abs(face.brow-address.brow)<1e-9);
  // The same on the private channel, to her father.
  const father = { ...address, ...marks.hana.captain };
  const asking = followLooks([windowView,['dad',father],['what',uncertain]],2,5,{ dad:50, what:300 },'hana');
  assert.ok(Math.abs(asking.arch-father.arch)<1e-9 && Math.abs(asking.brow-father.brow)<1e-9);
});

// Where a look or a step of the blocking takes the eyes and the head, one after
// the other, per person and shot.
async function bigLooks() {
  const { aimOf } = await import('../../js/voidbound/poses.mjs');
  const { viewerMark } = await import('../../js/voidbound/acting.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const degrees = (a,b) => Math.hypot(...['turn','nod'].map(key => (a[key]-b[key])*headRadians[key]*180/Math.PI));
  const apart = (a,b) => Math.hypot(a.gazeX-b.gazeX,a.gazeY-b.gazeY);
  const found = [];
  for (const { clip, person, hasFace, notes } of await filmLines()) {
    if (!hasFace) continue;
    const steps = (notes.blocking ?? notes.looks).map((step,i) => i ? step[1] : step);
    let now = aimOf(steps[0],person);
    for (const step of steps.slice(1)) {
      const next = { ...now, ...aimOf(step,person) }, head = degrees(next,now);
      if (apart(next,now)>.3 && apart(next,viewerMark(person))>.3 && head>2) {
        found.push({ clip, scene:clip.replace(/-\d+$/,''), person, head, step, aim:next });
      }
      now = next;
    }
  }
  return { found, apart };
}

test('the same person does not make the same big look twice in a shot', async () => {
  const { found, apart } = await bigLooks();
  assert.ok(found.length>5,found.length+' big looks');
  for (const [i,first] of found.entries()) for (const second of found.slice(i+1)) {
    if (second.scene !== first.scene || second.person !== first.person) continue;
    // The score may say the same look again on purpose.
    if (second.step === first.step || second.step.toward && second.step.toward === first.step.toward) continue;
    const same = apart(first.aim,second.aim)<=.1 && Math.abs(first.head-second.head)<=.3*Math.max(first.head,second.head);
    assert.ok(!same,`${first.person} makes the big look of ${first.clip} again in ${second.clip}`);
  }
});

test('a check of an instrument is made with the eyes', async () => {
  const { planLine } = await import('../../js/voidbound/delivery.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  let glances = 0;
  for (const { clip, person, notes, words } of await filmLines()) {
    for (const [word,step,delay = 0] of (notes.blocking ?? []).slice(1)) {
      if (Object.keys(step).some(key => !key.startsWith('gaze'))) continue;
      glances++;
      const { intent } = planLine({ clip, person, end:openingAudio[clip.replace(/-\d+$/,'')].duration });
      const at = words[word]/100+delay, before = intent(at-.25), after = intent(at+.5);
      assert.ok(Math.hypot(after.gazeX-before.gazeX,after.gazeY-before.gazeY)>.3,clip+': the eyes go to the instrument');
      const head = Math.hypot(...['turn','nod'].map(key => (after[key]-before[key])*headRadians[key]*180/Math.PI));
      assert.ok(head<1,`${clip}: the head turns by ${head} degrees`);
      assert.ok(Math.abs(after.brow-before.brow)<=.05,`${clip}: the brows move`);
    }
  }
  assert.ok(glances,'nobody checks an instrument');
});

test('every line of the film says what its speaker feels', async () => {
  const { emotions } = await import('../../js/face-engine/index.mjs');
  for (const { clip, hasFace, notes:{ mood } } of await filmLines()) {
    if (!hasFace) continue;
    assert.ok(mood,clip+' begins without a feeling');
    const [emotion,level] = mood;
    assert.ok(Object.hasOwn(emotions,emotion),`${clip} begins with ${emotion}`);
    assert.ok(level>=.1 && level<=.7,`${clip} begins with ${level} of ${emotion}`);
  }
});

test('whatever is said to the player begins at the player', async () => {
  const { aimOf, marks } = await import('../../js/voidbound/poses.mjs');
  const elsewhere = {
    // They turn to the player with the first word.
    'your-watch-0':'crew', 'your-watch-1':'captain',
    // They say what they hear, see or read, and look at it.
    'decoded-1':'the lake', 'inbound-0':'a display', 'safe-dock-0':'the docking lights',
  };
  for (const { clip, person, notes } of await filmLines()) {
    // Sophia tells her story to somebody beside the lens. The last picture has no faces.
    if (notes.to !== 'viewer' || person === 'hana' || clip.startsWith('reunion')) continue;
    const { gazeX, gazeY } = aimOf(notes.looks[0],person), { lens } = marks[person];
    const there = Math.hypot(gazeX-lens.gazeX,gazeY-lens.gazeY)<1e-9;
    assert.equal(there,!Object.hasOwn(elsewhere,clip),`${clip} begins ${there ? 'at the player' : 'elsewhere'}`);
  }
});

test('whoever says “you” to the player looks at them', async () => {
  const { planLine } = await import('../../js/voidbound/delivery.mjs');
  const { marks } = await import('../../js/voidbound/poses.mjs');
  // Mara asks for a hand without a “you”.
  const asked = { 'inbound-1':['hand'] };
  // The last picture has no faces.
  const elsewhere = ['reunion-0'];
  const said = [];
  for (const { clip, person, notes, words } of await filmLines()) {
    if (notes.to !== 'viewer' || elsewhere.includes(clip)) continue;
    const named = [...['you','your',"you're","you'll"].filter(word => Object.hasOwn(words,word)),...asked[clip] ?? []];
    const { intent } = planLine({ clip, person, end:20 }), { lens } = marks[person];
    for (const word of named) {
      said.push(clip+' '+word);
      for (const after of [.15,.3]) {
        const { gazeX, gazeY } = intent(words[word]/100+after);
        assert.ok(Math.hypot(gazeX-lens.gazeX,gazeY-lens.gazeY)<.12,`${clip}: ${person} looks past the player on “${word}”`);
      }
    }
  }
  assert.ok(said.length>=8,said.join(', '));
});

test('a look at the player at the end of a line has time to arrive', async () => {
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  for (const { clip, notes, words } of await filmLines()) {
    const [word,look,delay = 0] = notes.looks.at(-1)?.slice?.() ?? [];
    if (look?.toward !== 'lens') continue;
    const i = +clip.split('-').at(-1), { starts, duration } = openingAudio[clip.replace(/-\d+$/,'')];
    const left = (starts[i+1] ?? duration)-starts[i]-words[word]/100-delay;
    // The head needs a second, and the player a moment to notice.
    assert.ok(left>=1.2,`${clip} looks at the player only ${left.toFixed(2)} s before it ends`);
  }
});

test('Minho’s worry for his people stays on his face', async () => {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { cut, pose } = (await portraits()).find(({ cut:{ lines } }) => lines[0]?.clip === 'air-loss-3');
  const counted = cut.start+openingPerformances['air-loss-3'][1].twenty/100;
  assert.ok(pose(counted-.3).inner<0,'he gives the order firmly');
  for (const t of framesIn(cut.end-.5,cut.end)) assert.ok(pose(t).inner>.17,`his inner brows are at ${pose(t).inner} at ${t}`);
});

test('the emergency is on the small faces of Malik and Mara, and only then', async () => {
  const faces = await portraits();
  const spoken = clip => {
    for (const { cut, pose } of faces) for (const { clip:said, phrases } of cut.lines) {
      if (said === clip) return framesIn(phrases[0][0]+.1,phrases.at(-1)[1]).map(pose);
    }
    throw new Error('nobody says '+clip);
  };
  const mean = (poses,key) => poses.reduce((sum,pose) => sum+pose[key],0)/poses.length;
  // Both were painted calm, with the corners of the mouth a little up. Lower
  // corners take the smile away, and inner brows that rise show the worry.
  for (const clip of ['arrival-dark-0','charter-0','kite-0','kite-1']) {
    const poses = spoken(clip);
    assert.ok(Math.max(...poses.map(({ smile }) => smile)) < -.25,`${clip}: there is a smile`);
    assert.ok(mean(poses,'inner') > .45,`${clip}: the inner brows are at ${mean(poses,'inner')}`);
  }
  // Mara has a little hope when she turns to Kite.
  const [doubt,asking] = ['kite-0','kite-1'].map(spoken);
  assert.ok(asking.at(-1).brow > mean(doubt,'brow') && asking.at(-1).smile > mean(doubt.slice(-60),'smile'),'no hope at Kite');
  // With the sunrise, and with her promise to the player, she is warm.
  for (const clip of ['preface-5','your-watch-1']) assert.ok(mean(spoken(clip),'smile') > .15,clip+' is not warm');
});

test('fear opens the eyes', async () => {
  const { planLine } = await import('../../js/voidbound/delivery.mjs');
  const { alarm, apprehensive, danger } = await import('../../js/voidbound/poses.mjs');
  let frights = 0;
  for (const { clip, person, hasFace, notes, words } of await filmLines()) {
    if (!hasFace) continue;
    const cued = notes.cues.filter(({ emotion }) => emotion === 'alarm')
      .map(({ at, offset = 0, attack = .34 }) => ({ from:words[at]/100+offset, to:words[at]/100+offset+attack+.05 }));
    const looked = notes.looks.slice(1).filter(([,look]) => [alarm,apprehensive,danger].includes(look.as ?? look))
      .map(([word,,delay = 0]) => ({ from:words[word]/100+delay-.2, to:words[word]/100+delay+.4 }));
    for (const { from, to } of [...cued,...looked]) {
      frights++;
      const { intent } = planLine({ clip, person, end:9 });
      // Eyes that are wide with curiosity already stay wide.
      assert.ok(intent(to).squint<Math.max(intent(from).squint-.05,-.2),
        `${clip}: the lids go from ${intent(from).squint} to ${intent(to).squint} at ${to}`);
    }
  }
  assert.ok(frights>=5,frights+' frights');
});

test('the film is not louder than its people', async () => {
  for (const { shot, cut, pose } of await portraits()) {
    const faces = framesIn(cut.start,cut.end).map(pose);
    for (const key of ['smile','inner','brow']) {
      const loud = faces.filter(face => Math.abs(face[key])>.75).length/faces.length;
      assert.ok(loud<.05,`${shot.id} ${cut.person} from ${cut.start}: ${key} is at its limit for ${100*loud} %`);
    }
  }
});

const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let watchBeats, heldBreath, createBodyTrack;
before(async () => {
  ({ watchBeats, heldBreath } = await import('../../js/face-engine/watching.mjs'));
  ({ createBodyTrack } = await import('../../js/face-engine/body-track.mjs'));
});

const seeds = Array.from({ length:40 },(_,i) => i);
const beats = Array.from({ length:11 },(_,i) => 2+.43*i);
const last = beats.at(-1), frame = 1/60;
const times = (from,to) => Array.from({ length:Math.round((to-from)/frame)+1 },(_,i) => from+i*frame);
const degrees = radians => radians*180/Math.PI;

test('the same moment shows the same answer after sampling elsewhere', () => {
  const watch = watchBeats({ beats, seed:3 });
  for (const t of [0,2.2,4.1,6.2,6.5,40]) {
    const first = watch(t);
    for (const elsewhere of [90,1,t+.01]) watch(elsewhere);
    assert.deepEqual(watch(t),first);
  }
});

test('about two of three events get a small answer, never the same one twice running', () => {
  // The answers alone, before anything builds up.
  const kinds = { squint:.05, jaw:.03, pitch:.005 };
  for (const seed of seeds) {
    const slowly = beats.map((_,i) => 3*i);
    const watch = watchBeats({ beats:slowly, seed, build:0 });
    const answers = slowly.map(at => {
      const seen = times(at,at+.7).map(watch);
      const given = Object.keys(kinds).filter(key => {
        const values = seen.map(face => face[key]);
        const highest = values.indexOf(Math.max(...values));
        return values[highest]>kinds[key] && values.at(-1)<values[highest]/2;
      });
      assert.ok(given.length<=1,`seed ${seed}: ${given} at once at ${at}`);
      return given[0];
    });
    const count = answers.filter(Boolean).length;
    assert.ok(count>=6 && count<=8,`seed ${seed}: ${count} answers`);
    answers.forEach((kind,i) => assert.ok(!kind || kind!==answers[i-1],`seed ${seed}: ${kind} twice running`));
  }
});

test('the brows draw together over the last third, and let go when it is over', () => {
  const watch = watchBeats({ beats, seed:5 });
  assert.ok(Math.abs(watch(beats[6]-.1).brow)<1e-9,'too early');
  const brows = times(beats[7],last).map(t => watch(t).brow);
  brows.slice(1).forEach((brow,i) => assert.ok(brow<=brows[i],'the brows go back up'));
  assert.ok(brows.at(-1)<-.08,'at '+brows.at(-1));
  assert.ok(watch(last).inner<-.06 && watch(last).press>.1);
});

test('nothing happens before the first event, and only the lips stay apart after the last', () => {
  for (const seed of seeds) {
    const watch = watchBeats({ beats, seed });
    for (const t of [-5,beats[0]]) for (const [key,value] of Object.entries(watch(t))) assert.equal(value,0,key);
    const { jaw, ...rest } = watch(last+.6);
    for (const [key,value] of Object.entries(rest)) assert.ok(Math.abs(value)<2e-3,`${key} is ${value}`);
    assert.ok(jaw>.06 && jaw<.12);
    assert.equal(watch(last+.1).jaw,0,'she has to see it end first');
  }
});

test('no answer is a twitch', () => {
  for (const seed of seeds) {
    const watch = watchBeats({ beats, seed });
    const faces = times(beats[0]-.5,last+1.5).map(watch);
    faces.slice(1).forEach((face,i) => {
      // Lips are quicker than the rest of a face.
      for (const key in face) assert.ok(Math.abs(face[key]-faces[i][key])<(key === 'jaw' ? .03 : .02),`seed ${seed}: ${key} jumps`);
      assert.ok(degrees(face.pitch)<1.4,'nods by '+degrees(face.pitch));
    });
  }
});

test('one event alone, or none, is no series', () => {
  for (const few of [[],[2]]) {
    const watch = watchBeats({ beats:few, seed:1 });
    for (const t of [1,2.2,9]) for (const value of Object.values(watch(t))) assert.ok(Number.isFinite(value));
  }
});

test('the breath is held over the last two events and then goes on', () => {
  const [from,to] = heldBreath(beats);
  assert.ok(from<=beats.at(-2) && to>last);
  const phrases = [[0,1],[last+.5,last+2]];
  const free = createBodyTrack({ seed:4, phrases }), holding = createBodyTrack({ seed:4, phrases, holds:[[from,to]] });
  const kept = holding(from).breath;
  for (const t of times(from,to-frame)) assert.ok(Math.abs(holding(t).breath-kept)<1e-9,'the chest moves at '+t);
  assert.ok(Math.abs(free(to).breath-kept)>.02,'without it the chest would move');
  for (const t of [from-.4,to+.45,9]) assert.deepEqual(holding(t),free(t));
  const chest = times(from-1,to+1).map(t => holding(t).breath);
  chest.slice(1).forEach((breath,i) => assert.ok(Math.abs(breath-chest[i])<.04,'a jump of the chest'));
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

// A film and a browser on one clock of their own, in milliseconds. The browser
// reports the position of a recording every `step`, as Firefox does with 48 ms.
async function show(t, id, { step = 48, startsAfter = 6, delay = 0, padding = 0, edit } = {}) {
  const { screening, timing } = await import('../../js/voidbound/edit.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  t.mock.timers.enable({ apis:['setTimeout'] });
  let now = 5000;
  t.mock.method(performance,'now',() => now);
  const duration = openingAudio[id].duration+padding;
  let sound = 0, wait = 0, reported = 0, sinceReport = 0;
  const audio = {
    paused:true, readyState:4, duration, stalled:false,
    get currentTime() { return reported; },
    set currentTime(value) { sound = reported = value; sinceReport = 0; },
    play() { this.paused = false; wait = startsAfter; },
    pause() { this.paused = true; },
  };
  let over = 0, ended;
  const playback = screening(id,audio,() => audio.play(),due => { over++; ended ??= due; },false,{ due:now, ...edit, delay:() => delay });
  function pass(ms) {
    for (let i=0; i<ms; i++) {
      now++;
      t.mock.timers.tick(1);
      if (audio.paused || audio.stalled || wait-- > 0) continue;
      sound = Math.min(duration,sound+.001);
      if (++sinceReport >= step || sound === duration) {
        reported = sound;
        sinceReport = 0;
      }
      if (sound === duration) {
        audio.paused = true;
        audio.onended();
      }
    }
  }
  return {
    audio, playback, pass, timing:timing(id),
    get over() { return over; },
    /** When the next scene should begin, and when this one should have begun. */
    get ended() { return ended; },
    began:now,
    get now() { return now; },
    get heard() { return sound-delay; },
    // The page wakes for every picture, but the recording's clock runs on alone.
    pictures(count, every = 16) {
      const seen = [];
      for (let i=0; i<count; i++) {
        pass(typeof every === 'function' ? every(i) : every);
        seen.push({ now, picture:playback.voiceTime(), heard:sound-delay });
      }
      return seen;
    },
  };
}

const steps = seen => seen.slice(1).map(({ now, picture },i) => ({ real:now-seen[i].now, shown:1000*(picture-seen[i].picture) }));

test('every picture of a line shows a new moment, as far on as the time that passed', async t => {
  const film = await show(t,'lost');
  film.playback.ready();
  film.pictures(100);
  for (const { real, shown } of steps(film.pictures(400))) {
    assert.ok(Math.abs(shown-real) < 3,`${shown.toFixed(1)} ms of the film in ${real} ms`);
  }
});

test('the lips stay within 20 ms of the sound that reaches the ear', async t => {
  for (const delay of [0,.022,.2]) {
    const film = await show(t,'lost',{ delay });
    film.playback.ready();
    film.pictures(60);
    // Pictures also come late now and then.
    for (const { picture, heard } of film.pictures(400,i => i%40 ? 16 : 180)) {
      assert.ok(Math.abs(picture-heard) < .02,`${(1000*(picture-heard)).toFixed(0)} ms apart with a delay of ${delay} s`);
    }
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

test('the picture never runs backwards or waits on the way from the lead through the line to the end', async t => {
  for (const [id,edit] of [['charter'],['distress',{ hold:40, continues:true }]]) {
    const film = await show(t,id,{ delay:.022, edit });
    film.playback.ready();
    const seen = [];
    while (!film.over) seen.push(...film.pictures(1));
    seen.pop();
    for (const { real, shown } of steps(seen)) {
      assert.ok(shown > .4*real && shown < 1.6*real,`${shown.toFixed(1)} ms of the film in ${real} ms`);
    }
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

test('the picture stands still while the recording does, and comes back to it', async t => {
  const film = await show(t,'lost');
  film.playback.ready();
  film.pictures(200);
  film.audio.stalled = true;
  film.pictures(20);
  const [first,...rest] = film.pictures(60);
  assert.ok(first.picture-first.heard < .22,'the picture ran on without the sound');
  for (const { picture } of rest) assert.equal(picture,first.picture);
  film.audio.stalled = false;
  const after = film.pictures(120);
  for (const { shown } of steps(after)) assert.ok(shown >= 0,'the picture ran backwards');
  assert.ok(Math.abs(after.at(-1).picture-after.at(-1).heard) < .02);
});

test('a recording that begins late, while the page hangs, does not turn the picture back', async t => {
  const film = await show(t,'charter',{ startsAfter:400 });
  film.playback.ready();
  film.pictures(1,film.timing.lead-10);
  const seen = film.pictures(150,i => i === 1 ? 480 : 16);
  for (const { real, shown } of steps(seen)) assert.ok(shown >= 0,`${shown.toFixed(1)} ms of the film in ${real} ms`);
  assert.ok(Math.abs(seen.at(-1).picture-seen.at(-1).heard) < .02);
});

test('a pause holds the picture, and the film goes on from there', async t => {
  const film = await show(t,'lost');
  film.playback.ready();
  film.pictures(200);
  film.playback.pause(true);
  const held = film.playback.voiceTime();
  for (const { picture } of film.pictures(50)) assert.equal(picture,held);
  film.playback.pause(false);
  const after = film.pictures(100);
  assert.ok(after[0].picture-held < .02,'the picture leapt after the pause');
  assert.ok(Math.abs(after.at(-1).picture-after.at(-1).heard) < .02);
});

test('a seek takes the picture along at once, forwards and back', async t => {
  const film = await show(t,'lost');
  film.playback.ready();
  film.pictures(100);
  for (const place of [20,6]) {
    film.audio.currentTime = place;
    const [first] = film.pictures(1,60);
    assert.ok(Math.abs(first.picture-place) < .1,`the picture is at ${first.picture} instead of ${place}`);
  }
});

test('a computer that slept finds the picture with the recording', async t => {
  const film = await show(t,'lost');
  film.playback.ready();
  film.pictures(100);
  film.audio.stalled = true;
  film.pass(600000);
  film.audio.stalled = false;
  for (const { picture, heard } of film.pictures(60)) assert.ok(Math.abs(picture-heard) < .1);
});

test('a recording that reports its end several times brings on the next scene once', async t => {
  const film = await show(t,'charter');
  film.playback.ready();
  while (!film.audio.paused || film.audio.currentTime < 1) film.pictures(1);
  // A browser under load can report it again a little later.
  for (let i=0; i<3; i++) {
    film.pass(30);
    film.audio.onended?.();
  }
  film.pass(film.timing.tail+200);
  assert.equal(film.over,1);
  film.playback.dispose();
  film.pass(1000);
  assert.equal(film.over,1);
});

test('a cut costs no time: the scene is as far on as its first picture came late', async t => {
  for (const late of [0,17,90,250]) {
    const film = await show(t,'charter');
    const { duration } = film.audio, { lead, tail } = film.timing, length = lead+1000*duration+tail;
    // The page draws the first picture of the scene. Its time runs already.
    film.pass(late);
    film.playback.ready();
    const [first] = film.pictures(1);
    assert.ok(Math.abs(1000*first.picture+lead-(film.now-film.began)) < 3,`${late} ms late: the picture shows ${(1000*first.picture+lead).toFixed(0)} ms`);
    while (!film.over) film.pictures(1,4);
    assert.ok(Math.abs(film.now-film.began-length) < 25,`${late} ms late: ${(film.now-film.began).toFixed(0)} ms instead of ${length.toFixed(0)} ms`);
    // The scene after it counts from the planned cut, not from a timer that woke late.
    assert.ok(Math.abs(film.ended-film.began-length) < 25);
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

// Some machines need sixty milliseconds from the request to the first sound.
test('a recording that begins late makes no scene longer than the edit says', async t => {
  for (const startsAfter of [5,65,140]) {
    const film = await show(t,'plates',{ startsAfter });
    film.playback.ready();
    while (!film.over) film.pass(1);
    const { lead, tail } = film.timing, planned = lead+1000*film.audio.duration+tail;
    assert.ok(Math.abs(film.ended-film.began-planned) < 3,`${(film.ended-film.began-planned).toFixed(0)} ms off after a start of ${startsAfter} ms`);
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

// An MP3 file goes on for some fifty milliseconds after its last sound.
test('the empty end of a file is no part of the scene', async t => {
  const film = await show(t,'plates',{ padding:.056 });
  film.playback.ready();
  while (!film.over) film.pass(1);
  const { lead, tail } = film.timing, planned = lead+1000*(film.audio.duration-.056)+tail;
  assert.ok(Math.abs(film.ended-film.began-planned) < 3,`${(film.ended-film.began-planned).toFixed(0)} ms off`);
});

test('a scene that began too late to make up for it in its lead pays it back in its last hold', async t => {
  const film = await show(t,'theories');
  film.pass(280);
  film.playback.ready();
  while (!film.over) film.pass(1);
  const { lead, tail } = film.timing, planned = lead+1000*film.audio.duration+tail;
  assert.ok(lead < 280,'the lead of this scene is shorter than that');
  assert.ok(Math.abs(film.ended-film.began-planned) < 12,`${(film.ended-film.began-planned).toFixed(0)} ms off`);
});

test('slow headphones do not teach the film that the machine is slow', async t => {
  const { punctuality } = await import('../../js/voidbound/edit.mjs');
  const habit = punctuality();
  const film = await show(t,'theories',{ delay:.25, edit:{ habit } });
  film.playback.ready();
  while (!film.over) film.pass(1);
  assert.ok(habit.late < 20,`it now expects ${habit.late.toFixed(0)} ms`);
});

test('a film that knows how late recordings begin asks for the next one earlier', async t => {
  const { punctuality } = await import('../../js/voidbound/edit.mjs');
  const habit = punctuality(), off = [];
  for (const id of ['plates','theories','two-cameras']) {
    const film = await show(t,id,{ startsAfter:65, edit:{ habit } });
    film.playback.ready();
    while (!film.heard) film.pass(1);
    off.push(film.now-film.began-film.timing.lead);
    while (!film.over) film.pass(1);
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
  assert.ok(off[0] > 50,`the first one cannot know: ${off[0]} ms`);
  assert.ok(Math.abs(off[2]) < 12,`the third one is heard ${off[2]} ms late`);
});

test('a pause in a line and a line that somebody moved leave the end of the scene its time', async t => {
  const film = await show(t,'plates');
  film.playback.ready();
  film.pass(2000);
  film.playback.pause(true);
  film.pass(3000);
  film.playback.pause(false);
  while (!film.over) film.pass(1);
  const { lead, tail } = film.timing, planned = lead+1000*film.audio.duration+tail+3000;
  assert.ok(Math.abs(film.ended-film.began-planned) < 12,`${(film.ended-film.began-planned).toFixed(0)} ms off`);
  t.mock.timers.reset();
  t.mock.restoreAll();
  const moved = await show(t,'plates');
  moved.playback.ready();
  moved.pass(3000);
  moved.audio.currentTime = moved.audio.duration-1;
  let over;
  while (!moved.over) {
    moved.pass(1);
    if (moved.audio.paused) over ??= moved.now;
  }
  assert.ok(Math.abs(moved.ended-over-tail) < 60,`${(moved.ended-over).toFixed(0)} ms after the last word instead of ${tail}`);
});

test('a scene that had to load for long keeps most of the time before its first word', async t => {
  const film = await show(t,'charter');
  film.pass(5000);
  const shown = film.now;
  film.playback.ready();
  while (film.audio.paused) film.pictures(1,4);
  const before = film.now-shown;
  assert.ok(before >= film.timing.lead-310 && before <= film.timing.lead,`the voice begins ${before} ms after the first picture`);
});

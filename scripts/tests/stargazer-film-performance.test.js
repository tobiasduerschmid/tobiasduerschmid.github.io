const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const schedule = require('../stargazer-english.json');

const directory = join(__dirname,'../../assets/voidbound/film');
const json = async file => JSON.parse(await readFile(file,'utf8'));
const load = name => import('../../js/voidbound/'+name+'.mjs');

test('Sophia narrates The Other Astronomers over the current English recording', async () => {
  // At the glass she reads silently. The voice-over has captions and a
  // recording, while her reaction is directed independently of the words.
  const { storyFilms } = await load('story-films');
  const { astrophysicist } = await load('voyage');
  const { recordings } = await load('film-recordings');
  const { lines, sound } = storyFilms['last-light'];
  const audio = await readFile(new URL(sound));
  assert.equal(createHash('sha256').update(audio).digest('hex'),recordings['other-astronomers']);
  assert.ok(lines.length > 0);
  for (const { speaker, words } of lines) assert.deepEqual(speaker,astrophysicist,words);
});

test('every on-camera speaking take follows its English recording and includes all facial controls', async () => {
  const { lines } = await load('first-word/first-word-lines');
  const { passageFilms } = await load('passage-films');
  const { openingAudio } = await load('opening-cues');
  const { filmControls } = await load('film-performance');
  async function check(film, turns) {
    const bank = await json(join(directory,film+'-faces.json'));
    assert.deepEqual([...bank.channels].sort(),[...filmControls].sort(),film);
    for (const [name,signature] of Object.entries(bank.sources)) {
      const audio = await readFile(join(directory,name+'.m4a'));
      assert.equal(createHash('sha256').update(audio).digest('hex'),signature,name);
    }
    assert.deepEqual(Object.keys(bank.clips).sort(),turns.map(t => t.clip).sort(),film);
    for (const { clip,seconds } of turns) {
      const { duration,data } = bank.clips[clip];
      assert.ok(Math.abs(duration-seconds) < .0001,clip+' duration');
      const count = Math.ceil(duration*bank.fps)+1;
      const bytes = Buffer.from(data,'base64');
      assert.equal(bytes.length,2*count*bank.channels.length,clip+' complete take');
      const jaw = bank.channels.indexOf('jawOpen')*count;
      const samples = Array.from({ length:count },(_,j) => bytes.readUInt16BE(2*(jaw+j)));
      assert.ok(Math.max(...samples)>Math.min(...samples),clip+' jaw moves');
    }
  }
  for (const [film,turns] of Object.entries(schedule)) {
    // Ren is the voice of Kite, the ship's coding agent.
    await check(film,turns.filter(turn => turn.voice !== 'drama3-ren'));
  }
  // The lines in the glass library were recorded after the last solve. There
  // the mouths follow the measured sounds, as they do without a download.
  const unsolved = lines.filter(line => line.n >= 62 && line.n <= 74);
  for (const { words,cue } of unsolved) assert.match(cue[2],/\d[AEIOU]/,words+' has measured sounds');
  await check('first-word',lines.filter(line => line.who !== 'kite' && !unsolved.includes(line)).map(line => ({
    clip:'first-word-'+line.n, seconds:line.lasts,
  })));
  await check('passages',Object.values(passageFilms).flatMap(({ reel }) => {
    const { shot } = reel.cuts[0], { starts,duration } = openingAudio[shot.id];
    return shot.lines.map((_,i) => ({ clip:shot.id+'-'+i,
      seconds:(i+1 === starts.length ? duration : starts[i+1]-shot.lines[i+1].pause)-starts[i] }));
  }));
});

test('the recording moves the lips, keeps the B sealed and gives the same pose after a seek', async () => {
  const { prepareFilmActing } = await load('film-performance');
  const { takeOf,takeWith } = await load('other-astronomers/library/first-word-acting');
  const { lineWith } = await load('other-astronomers/library/first-word-lines');
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  const text = 'They built it to be read';
  const { begins, lasts, cue } = lineWith(text), { pose } = takeOf(takeWith(text));
  const sounds = readSounds(cue[2],begins,begins+lasts);
  const seal = sounds.find(({ sound }) => sound === 'B.');
  const sample = t => pose(t).jaw;
  const times = Array.from({ length:Math.floor(30*lasts) },(_,i) => begins+i/30);
  const fallback = times.map(sample);
  assert.equal(await prepareFilmActing('first-word',async () => null),false);
  assert.deepEqual(times.map(sample),fallback);
  assert.equal(await prepareFilmActing('first-word',json),true);
  const acted = times.map(sample);
  assert.ok(acted.some((jaw,i) => Math.abs(jaw-fallback[i])>.04));
  assert.ok(sample((seal.at+seal.end)/2)<.02);
  assert.deepEqual(times.reverse().map(sample),acted.reverse());
});

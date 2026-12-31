// The contract of js/clip5-script.mjs, which makes the film out of a file of data: node --test tools/clip5-script.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { timelineOf } from '../js/clip5-script.mjs';

const near = (value, wanted, what) => assert.ok(Math.abs(value - wanted) < 1e-6, `${what ?? 'value'}: ${value}, expected ${wanted}`);
// Two scenes. The words of the first line were found in its recording, those of the others were not.
const board = () => ({ total:30, lines:[
  { n:1, scene:'The hall', start:2, length:4, speaker:'Sophia', text:'They did. It’s twenty-four of them.', timing:[['They', 0, .4], ['did.', .4, 1], ['It’s', 2, 2.3], ['twenty-four', 2.5, 3], ['of', 3, 3.2], ['them.', 3.4, 4]] },
  { n:2, scene:'The hall', start:8, length:2, speaker:'Sophia', text:'Nobody came back.' },
  { n:3, scene:'The garden', start:16, length:3, speaker:'Captain Minho', text:'Turn off your lamp.' },
] });
const film = (shots, more = {}) => timelineOf({ title:'A film', sound:'/voices.m4a', shots, ...more }, board());
const shot = (timeline, name) => timeline.scenes.find(one => one.name === name);

test('A shot begins with the words on which it hangs, or after them, or at a line, and an offset moves it', () => {
  const timeline = film([{ name:'number', at:'twenty-four of them' }, { name:'empty hall', after:'came back', offset:.5 }, { name:'lamp', at:3, offset:-1 }]);
  near(shot(timeline, 'empty hall').from, 10.5, 'after the last word of line 2');
  near(shot(timeline, 'lamp').from, 15, 'a second before line 3');
  near(film([{ name:'first', at:1 }, { name:'number', at:'twenty-four of them' }]).scenes[1].from, 4.5, 'at the word itself');
});

test('Capitals, points and the kind of apostrophe do not matter', () => {
  near(film([{ name:'first', at:1 }, { name:'found', at:"it's TWENTY four" }]).scenes[1].from, 4);
});

test('Short captions follow recorded words, keeping hyphens and punctuation in the text', () => {
  const { lines, problems } = film([{ at:1 }, { at:3 }], { captionBreaks:{ 1:["it's", "of them"] } });
  assert.deepEqual(problems, []);
  assert.deepEqual(lines.filter(l => l.at < 6), [
    { at:2, until:4, speaker:'Sophia', words:'They did.' },
    { at:4, until:5, speaker:'Sophia', words:'It’s twenty-four' },
    { at:5, until:6, speaker:'Sophia', words:'of them.' }
  ]);
});

test('An invalid caption break gives a diagnostic and leaves the whole line readable', () => {
  const shots = [{ at:1 }, { at:3 }];
  for (const breaks of [['missing'], ['four'], ['of them', 'did'], ['they']]) {
    const { lines, problems } = film(shots, { captionBreaks:{ 1:breaks } });
    assert.match(problems.join(), /Line 1.*caption/);
    assert.deepEqual(lines, film(shots).lines);
  }
});

test('A shot can hang on a moment that the board names, and counts for the scene in which that lies', () => {
  const named = { ...board(), moments:{ drums:12, end:29 } }, { scenes, problems } = timelineOf({ shots:[{ name:'hall', at:1 }, { name:'blow', at:'#drums', offset:.5 }, { name:'last', at:'#end' }, { name:'nothing', at:'#flute' }] }, named);
  assert.deepEqual(scenes.map(({ name, from }) => [name, from]), [['hall', 0], ['blow', 12.5], ['last', 29]]);
  assert.match(problems.join(), /“nothing”.*#flute/);
});

test('When a line moves, the shot moves along', () => {
  const later = board();
  later.lines[1].start += 3;
  const shots = [{ name:'first', at:1 }, { name:'nobody', at:'Nobody came' }];
  near(timelineOf({ shots }, later).scenes[1].from - timelineOf({ shots }, board()).scenes[1].from, 3);
});

test('Where the board has no times for words, they follow each other inside their line', () => {
  const starts = ['Turn off', 'off your', 'your lamp', 'lamp'].map(at => shot(film([{ name:'first', at:1 }, { name:'word', at }]), 'word').from);
  near(starts[0], 16, 'the first word begins with the line');
  assert.deepEqual(starts, [...new Set(starts)].sort((a, b) => a - b));
  assert.ok(starts.at(-1) < 19, 'the last word begins before the line is over');
});

test('The shots fill the film from its first second to the end of its tail', () => {
  const { scenes, length, recorded } = film([{ name:'late', at:2 }, { name:'lamp', at:3 }], { tail:4 });
  assert.equal(scenes[0].from, 0);
  scenes.forEach((one, i) => near(one.from + one.duration, scenes[i + 1]?.from ?? 34, one.name));
  assert.deepEqual([length, recorded], [34, 30]);
});

test('A shot whose words are missing or not clear is left out and named, and the film goes on without it', () => {
  const { scenes, problems } = film([{ name:'hall', at:1 }, { name:'gone', at:'Every way!' }, { name:'unclear', at:'lamp', cues:{ dark:{ at:'of' } } }, { name:'loose' }, { name:'wrong cue', at:3, cues:{ dark:{ at:'nowhere' } } }]);
  assert.deepEqual(scenes.map(({ name }) => name), ['hall', 'unclear']);
  assert.match(problems.join('\n'), /“gone”.*Every way!/);
  assert.match(problems.join('\n'), /“loose”/);
  assert.match(problems.join('\n'), /“wrong cue”.*“dark”.*nowhere/);
  const twice = board();
  twice.lines[2].text = 'Nobody came back.';
  assert.match(timelineOf({ shots:[{ name:'which', at:'Nobody came back' }] }, twice).problems.join(), /“which”.*2 times/);
});

test('A shot that the next one covers at once is left out', () => {
  const { scenes, problems } = film([{ name:'hall', at:1 }, { name:'covered', at:3, offset:-.1 }, { name:'lamp', at:3 }]);
  assert.deepEqual(scenes.map(({ name }) => name), ['hall', 'lamp']);
  assert.match(problems.join(), /“covered”/);
});

test('A scene on whose words no shot hangs gets an empty shot with its title, from the middle of the silence before it', () => {
  const { scenes, problems } = film([{ name:'hall', at:1 }]);
  assert.deepEqual(scenes.map(({ title, scene }) => [title, scene]), [[undefined, undefined], ['The garden', undefined]]);
  near(scenes[1].from, 13);
  assert.deepEqual(problems, []);
  assert.deepEqual(film([]).scenes.map(({ title }) => title), ['The hall', 'The garden']);
  // A shot that begins early, still in the scene before, is the shot of the scene on whose words it hangs.
  assert.deepEqual(film([{ name:'hall', at:1 }, { name:'early', at:3, offset:-5 }]).scenes.map(({ name }) => name), ['hall', 'early']);
});

test('Moments inside a shot come in seconds of the film, and everything else of a shot goes through', () => {
  const { cues, view, dissolve } = shot(film([{ name:'hall', at:1, view:'left', dissolve:2, cues:{ number:{ at:'twenty-four' }, over:{ after:2, offset:1 } } }]), 'hall');
  near(cues.number, 4.5);
  near(cues.over, 11);
  assert.deepEqual([view, dissolve], ['left', 2]);
});

test('A script that nobody has recorded yet can be played: each line takes its time, one after the other', () => {
  const lines = [{ scene:'One', speaker:'Sophia', text:'They did.' }, { scene:'One', speaker:'Sophia', text:'They started another one, and this time all of them went in before it closed.', pause:2 }, { scene:'Two', speaker:'Sophia', text:'Nobody came back.' }];
  const { lines:captions, recorded, length, scenes } = timelineOf({ title:'Draft', lines, shots:[{ name:'in', at:'all of them went in' }] });
  assert.equal(recorded, 0);
  assert.deepEqual(captions.map(({ words }) => words), lines.map(({ text }) => text));
  captions.forEach((caption, i) => { assert.ok(caption.until > caption.at); if (i) assert.ok(caption.at > captions[i - 1].until); });
  near(captions[2].at - captions[1].until, 2, 'the pause that the script asks for');
  assert.ok(captions[1].until - captions[1].at > 2*(captions[0].until - captions[0].at), 'more words take longer');
  assert.ok(length > captions[2].until);
  assert.deepEqual(scenes.map(({ name, title }) => name === 'in' ? name : title), ['in', 'Two']);
});

test('A long line becomes one caption for each sentence, each from its first word to the next', () => {
  const text = 'We found out who was counting, and nobody at home is going to believe a single word of it. So listen.';
  const { lines } = timelineOf({ shots:[] }, { total:20, lines:[{ n:1, start:5, length:10, speaker:'Sophia', text }] });
  assert.deepEqual(lines.map(({ words, speaker }) => [speaker, words]), [['Sophia', 'We found out who was counting, and nobody at home is going to believe a single word of it.'], ['Sophia', 'So listen.']]);
  assert.deepEqual([lines[0].at, lines[1].until], [5, 15]);
  assert.equal(lines[0].until, lines[1].at);
  assert.ok(lines[1].at > 12, 'the second sentence begins late in the line');
});

test('The script that the page plays fits the lines that are recorded', () => {
  const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')), script = read('../assets/clip5/script.json');
  assert.deepEqual(timelineOf(script, read('../..' + script.lines)).problems, []);
});

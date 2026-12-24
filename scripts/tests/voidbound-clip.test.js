const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

// The clip after the first exercise: a short film that is cut to its music.
const root = join(__dirname, '../..');
const load = name => import(`../../js/voidbound/${name}.mjs`);
const clip = async () => (await load('narrative')).interludes['dead-air'];

const near = (actual, expected, within, what) =>
  assert.ok(Math.abs(actual-expected) <= within, `${what}: ${actual.toFixed(3)} s instead of ${expected.toFixed(3)} s`);

// When a line ends, on the clock of the clip: where the silence after its last sound begins.
async function wordsEnd(id, line) {
  const [{ clipCues }, { openingPerformances }] = await Promise.all(['clip-clock', 'speech-cues'].map(load));
  return clipCues[id].lines[line] + Number(openingPerformances[`${id}-${line}`][0].match(/(\d+)SIL$/)[1])/100;
}

test('the pictures change with the music', async () => {
  const { clipCues, pieceBegins, phrase, blows } = await load('clip-clock');
  const beat = .6, bar = 4*beat;
  near(clipCues['all-clear'].start, phrase(0), .06, 'the hologram, on the first phrase');
  near(clipCues['far-from-home'].start, phrase(1)-2*bar, .06, 'the antenna, two bars before the music turns warm');
  near(clipCues.plates.start, phrase(2), .06, 'the star, on the third phrase');
  near(clipCues['buoy-away'].start, phrase(10), .06, 'the launch, on the hush');
  near(clipCues['past-the-rings'].start, blows[0], .06, 'the ringed world, on the first of the three blows');
  assert.ok(pieceBegins < clipCues['all-clear'].start, 'nothing but the fans is heard before the cabins open');
});

// A word dies away, so its end is only known to a tenth of a second.
test('the music begins when the captain has said “cabins”, and ends when he has said “dawn”', async () => {
  const { pieceBegins, lastChord } = await load('clip-clock');
  near(pieceBegins, await wordsEnd('cabins-open', 0), .1, 'the piece begins');
  near(lastChord, await wordsEnd('before-dawn', 2), .1, 'the last chord');
});

test('the engines of the buoy light on the big entry of the music, after the arm has let go', async () => {
  const [{ clipCues, entry }, { launchBeats }] = await Promise.all(['clip-clock', 'buoy-motion'].map(load));
  near(clipCues['buoy-away'].start+launchBeats.burns, entry, .06, 'the engines');
  assert.ok(launchBeats.free < launchBeats.burns);
});

test('the picture cuts to the lonely ship when the captain says “alone”', async () => {
  const [{ clipCues, phrase }, { leftAlone, orbitCamera }, { openingPerformances }] = await Promise.all(['clip-clock', 'orbit-shots', 'speech-cues'].map(load));
  const { start, lines } = clipCues['far-from-home'], cut = start+leftAlone;
  near(cut, lines[2]+openingPerformances['far-from-home-2'][1].alone/100, .02, 'the cut');
  assert.ok(orbitCamera('sweep', leftAlone-.02).torn && !orbitCamera('sweep', leftAlone+.02).torn);
  near(phrase(2)-cut, 5.4, .1, 'the cut, on a beat before the star');
});

// When the plates are shut furthest, on the clock of the clip.
async function deepestDims() {
  const [{ clipCues, clipEnd }, { dimming }, { timing }] = await Promise.all(['clip-clock', 'count', 'edit'].map(load));
  const shots = await clip(), step = .005, dims = [];
  const light = time => {
    const shot = shots.findLast(({ id }) => clipCues[id].start <= time);
    return dimming(shot, time-clipCues[shot.id].start-timing(shot.id).lead/1000);
  };
  for (let time = step; time < clipEnd; time += step) {
    const now = light(time);
    if (now > .5 && now > light(time-step) && now >= light(time+step)) dims.push(time);
  }
  return dims;
}

test('the star ends its group of 137 on the word “flies”, rests, and begins the next with the pulse that Mara hears', async () => {
  const [{ clipCues }, { clipRuns, beat }, { openingPerformances }, dims] =
    await Promise.all([load('clip-clock'), load('count'), load('speech-cues'), deepestDims()]);
  const [before, after] = clipRuns;
  assert.deepEqual([before.size, after.size], [137, 139]);
  const first = dims.filter(time => time < 100), second = dims.filter(time => time >= 100);
  const flies = clipCues.theories.lines[3] + openingPerformances['theories-3'][1].flies/100;
  near(first.at(-1), flies+.14, .02, 'the last dim of 137');
  assert.equal(first.length, 137);
  near(first.at(-1)-136*beat, before.start+.12, .01, 'the first dim of 137');
  near(second[0], after.start+.12, .01, 'the first dim of 139');
  const pulse = clipCues['past-the-rings'].lines[1] + openingPerformances['past-the-rings-1'][1].pulse/100;
  near(after.start, pulse, .15, 'the group of 139');
  assert.ok(second.length < 139, 'the clip is over before the group is');
  for (const group of [first, second]) group.slice(1).forEach((time, i) => near(time-group[i], beat, .011, 'the time between two dims'));
});

test('every shot has a place, a title, a description and a still picture', async () => {
  const { descriptions } = await load('descriptions');
  const styles = readFileSync(join(root, 'css/voidbound-workspace.css'), 'utf8');
  for (const { id, scene, location, title } of await clip()) {
    assert.ok(location.trim() && title.trim(), id);
    assert.ok(descriptions[id]?.length, `${id} has no description`);
    const still = styles.match(new RegExp(`^#prologue\\[data-scene=${scene}\\] \\{ --shot: url\\('\\.\\./(.+?)'\\)`, 'm'))?.[1];
    assert.ok(still, `The stylesheet names no still for the scene “${scene}” of ${id}`);
    assert.ok(existsSync(join(root, still)), `${still} is missing. Run scripts/render-voidbound-stills.mjs`);
  }
});

test('the lettering on the probe and on the window calls her a probe', () => {
  for (const file of ['buoy-finish', 'route-screen']) {
    const source = readFileSync(join(root, `js/voidbound/${file}.mjs`), 'utf8');
    assert.match(source, /SURVEY PROBE/, file);
    assert.doesNotMatch(source, /BUOY/, file);
  }
});

// In the story before, the crew had a decoder, a coastline below them and people on the ground.
test('nobody speaks of what only the old story had', async () => {
  const { descriptions } = await load('descriptions');
  const old = /\b(buoys?|coast(line)?s?|shores?|lakes?|seas?|pods?|samples?|researchers?|decoders?|life ?forms?|bottles?|survey (sites?|teams?)|your fix)\b/i;
  for (const { id, title, location, lines } of await clip()) {
    for (const words of [title, location, ...lines.map(line => line.words), ...descriptions[id].map(([, note]) => note)]) {
      assert.doesNotMatch(words, old, `${id}: ${words}`);
    }
  }
});

test('the effects and the music were mixed for the present cut', async () => {
  const [{ mixedFor }, { clipTimes, fingerprint }] = await Promise.all([load('foley'), import('../voidbound-clip-times.mjs')]);
  const again = { effects:'scripts/render_voidbound_clip_foley.py', music:'scripts/cut_voidbound_clip_music.py' };
  for (const [recording, script] of Object.entries(again)) {
    assert.equal(mixedFor[recording], fingerprint(clipTimes[recording]()), `The ${recording} belong to an older cut. Run ${script}`);
  }
});

test('the player asks for the effects that are there, not for older ones in a browser’s cache', () => {
  const revision = readFileSync(join(root, 'js/voidbound/foley.mjs'), 'utf8').match(/clipRevision = '\?mix=(\w+)'/)[1];
  const mixed = createHash('sha256').update(readFileSync(join(root, 'assets/voidbound/clip-1-foley.mp3'))).digest('hex');
  assert.equal(revision, mixed.slice(0, 16));
});

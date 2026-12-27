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
  near(clipCues['far-from-home'].start, phrase(1)-3*bar, .06, 'the antenna, three bars before the music turns warm');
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

test('the scanner picks out the ship on the accent under “ours” and leaves its name to read', async () => {
  const [{ inShot, clipCues }, { scanAt }] = await Promise.all(['clip-clock','holo-cues'].map(load));
  const signal = inShot('all-clear', 24.44), cut = inShot('all-clear', clipCues['far-from-home'].start);
  assert.ok(scanAt(signal-.2).lit < .1);
  assert.ok(scanAt(signal+.2).lit > .9);
  assert.ok(scanAt(cut-.6).name > .95, 'visible a beat before the cut');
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

// The moments at which the plates are shut furthest, and how far, on the clock of the clip.
async function deepestDims() {
  const [{ clipCues, clipEnd }, { dimming }, { timing }] = await Promise.all(['clip-clock', 'count', 'edit'].map(load));
  const shots = await clip(), step = .005, dims = [];
  const light = time => {
    const shot = shots.findLast(({ id }) => clipCues[id].start <= time);
    return dimming(shot, time-clipCues[shot.id].start-timing(shot.id).lead/1000);
  };
  for (let time = step; time < clipEnd; time += step) {
    const now = light(time);
    if (now > .01 && now > light(time-step) && now >= light(time+step)) dims.push({ time, depth:now });
  }
  return dims;
}

test('the star ends its group of 137 on the word “flies”, rests, and begins the next on the word “breakfast”', async () => {
  const [{ clipCues }, { clipRuns }, { openingPerformances }, dims] =
    await Promise.all([load('clip-clock'), load('count'), load('speech-cues'), deepestDims()]);
  const [before, after] = clipRuns;
  assert.deepEqual([before.size, after.size], [137, 139]);
  const flies = clipCues.theories.lines[3] + openingPerformances['theories-3'][1].flies/100;
  const breakfast = clipCues['past-the-rings'].lines[1] + openingPerformances['past-the-rings-1'][1].breakfast/100;
  const first = dims.filter(({ time }) => time < 100).map(({ time }) => time), second = dims.filter(({ time }) => time >= 100).map(({ time }) => time);
  near(first.at(-1), flies+.14, .02, 'the last dim of 137');
  assert.ok(before.start < 0 && first.length < 137, 'the group has been running since before the clip');
  near(after.start, breakfast, .01, 'the group of 139');
  assert.ok(second[0] > breakfast && second[0] < breakfast+.5, 'its first dim comes with the word');
  assert.ok(second.length < 139, 'the clip is over before the group is');
  const steps = [first, second].flatMap(group => group.slice(1).map((time, i) => time-group[i]));
  for (const step of steps) near(step, steps[0], .07, 'the time between two dims');
});

test('while people talk the star dims seldom, never near a cut, and it shuts all the way only where one looks at the plates and on “flies”', async () => {
  const [{ clipCues }, { beat }, { openingPerformances }, { leftAlone }, { closeFrom, closeTo }, dims] =
    await Promise.all([...['clip-clock', 'count', 'speech-cues', 'orbit-shots', 'cathedral-telescope'].map(load), deepestDims()]);
  const flies = clipCues.theories.lines[3] + openingPerformances['theories-3'][1].flies/100;
  const deep = dims.filter(({ depth }) => depth > .5), looksAt = ['plates', 'past-the-rings'];
  const inShot = time => Object.keys(clipCues).findLast(id => clipCues[id].start <= time), others = deep.filter(({ time }) => !looksAt.includes(inShot(time)));
  assert.equal(others.length, 1);
  near(others[0].time, flies+.14, .02, 'the other one that shuts');
  assert.ok(deep.length > 1 && deep.every(({ depth }) => depth > .99));
  for (const { time, depth } of dims) if (looksAt.includes(inShot(time))) assert.ok(depth > .99, `the plates stay ajar at ${time.toFixed(2)} s`);
  dims.slice(1).forEach(({ time }, i) => assert.ok(time-dims[i].time > 5.9*beat, `two dims at ${dims[i].time.toFixed(2)} and ${time.toFixed(2)} s`));
  const cuts = [...Object.values(clipCues).map(({ start }) => start), clipCues['far-from-home'].start+leftAlone, clipCues.plates.start+closeFrom, clipCues.plates.start+closeTo];
  for (const cut of cuts.filter(time => time > 0)) for (const { time } of dims) assert.ok(Math.abs(time-cut) > .6, `a dim at ${time.toFixed(2)} s beside the cut at ${cut.toFixed(2)} s`);
});

test('after “flies” the star stays dark while nobody speaks, and its light is back before Sophia does', async () => {
  const [{ clipCues }, { lightLoss }, { timing }, { openingPerformances }] = await Promise.all(['clip-clock', 'count', 'edit', 'speech-cues'].map(load));
  const shot = (await clip()).find(({ id }) => id === 'theories'), { lines, start } = clipCues.theories;
  const loss = time => lightLoss(shot, time-start-timing('theories').lead/1000);
  const flies = lines[3] + openingPerformances['theories-3'][1].flies/100;
  for (let time = flies+.15; time < flies+1; time += .05) assert.ok(loss(time) > .95, `${(time-flies).toFixed(2)} s after the word there is light`);
  assert.ok(loss(lines[4]-.3) < .02, 'full light before her line');
});

test('the star keeps its place and its size from the flight to the bridge', async () => {
  const [{ chasing }, { into }, { dawnWatch }, { bridgeSun }, { timing }] = await Promise.all(['buoy-chase', 'frames', 'film-angles', 'scene-sun', 'edit'].map(load));
  const { clipCues } = await load('clip-clock'), cut = clipCues['before-dawn'].start-clipCues['past-the-rings'].start, fades = timing('before-dawn').dissolve/1000;
  for (const share of [-.5, -.25, 0, .25, .5]) {
    const view = chasing(cut+share*fades), [x, y, z] = into(view.look, view.star), flight = [.5+view.focal*x/z/1600, .5+view.focal*y/z/900];
    const [cx, cy, zoom] = dawnWatch({ id:'before-dawn' }, share*fades-timing('before-dawn').lead/1000).framing;
    const bridge = [cx+(bridgeSun[0]/1600-cx)/zoom, cy+(bridgeSun[1]/900-cy)/zoom];
    flight.forEach((v, i) => near(v, bridge[i], .012, `${'xy'[i]} of the star, in shares of the picture`));
  }
});

test('the bridge pullback reaches its midpoint on the accent and settles on “dawn”', async () => {
  const [{ clipCues }, { dawnWatch }] = await Promise.all(['clip-clock','film-angles'].map(load));
  const id = 'before-dawn', { lines, start } = clipCues[id];
  const frame = at => dawnWatch({ id }, at-lines[0]).framing[2];
  const nearStar = frame(start), fullBridge = frame(lines[2]);
  assert.ok(fullBridge > nearStar);
  assert.ok(Math.abs(frame(163.03)-(nearStar+fullBridge)/2) < .01);
  assert.ok(Math.abs(frame(167.85)-fullBridge) < .001);
});

test('the stern clears the bottom of the frame on the hit after “find this”', async () => {
  const [{ orbitCamera }, { found, inShot }, { into }] = await Promise.all(['orbit-shots','clip-clock','frames'].map(load));
  const stern = at => {
    const { from, look, focal } = orbitCamera('orbit', inShot('theories', at));
    const [, y, z] = into(look, from.map(v => -v));
    return 450-focal*y/z;
  };
  assert.ok(stern(found-1.2) > 900, 'still outside the frame two beats before');
  assert.ok(stern(found) < 860, 'inside by the accent');
});

test('the captain looks up with the big hit, before he speaks', async () => {
  const [{ portraitCuts }, { portraitOpacity }, { clipCues, found }] = await Promise.all(['opening-acting', 'speaker-frame', 'clip-clock'].map(load));
  const cuts = portraitCuts((await clip()).find(({ id }) => id === 'theories')), voice = time => time-clipCues.theories.lines[0];
  const index = cuts.findIndex(({ person, start }) => person === 'captain' && start > 10);
  assert.equal(portraitOpacity(cuts, index, voice(found)-.5), 0);
  assert.ok(portraitOpacity(cuts, index, voice(found)) > .95);
  assert.ok(cuts[index].start-voice(found) > .5, 'he has not said a word yet');
});

// Skin looks ill in greenish light, and the ocean below the ship is green.
test('no light in the clip turns a face green', async () => {
  const [{ portraitLight }, { openingAudio }] = await Promise.all(['portrait-light', 'opening-cues'].map(load));
  const frame = { width:1600, height:900, inset:0, size:480, anchor:900, mirrored:false };
  for (const shot of await clip()) for (let time = 0; time < openingAudio[shot.id].duration; time += .5) {
    const { fill, rim } = portraitLight(shot, time, frame);
    for (const [what, [r, g, b]] of Object.entries({ fill, rim })) assert.ok(g <= .5*(r+b)+.012, `${shot.id}, ${time} s: ${what} ${[r, g, b].map(v => v.toFixed(2))}`);
  }
});

test('the camera follows the lens Sophia names, then frames both for the comparison', async () => {
  const [{ orbitCamera }, { onBuoy, cameraWords }, { lenses }, { into }, { inShot }] =
    await Promise.all(['orbit-shots','buoy-motion','buoy-parts','frames','clip-clock'].map(load));
  const offset = (seconds, lens) => {
    const { from, look, focal } = orbitCamera('hangar', seconds);
    const [x,, z] = into(look, onBuoy('hangar', seconds, lens).map((v, i) => v-from[i]));
    return focal*x/z;
  };
  assert.ok(Math.abs(offset(cameraWords.optical, lenses[0])) < 160);
  assert.ok(Math.abs(offset(cameraWords.heat, lenses[1])) < 160);
  for (const at of [119.84, 124.64]) {
    const [left, right] = lenses.map(lens => offset(inShot('two-cameras', at), lens));
    assert.ok(-320 < left && left < 0 && 0 < right && right < 320, `both lenses at ${at} s`);
  }
});

test('the camera goes from the lenses to the launch in one move, and nothing in the picture jumps', async () => {
  const [{ orbitCamera }, { buoyAt }, { clipCues }, { timing }] = await Promise.all(['orbit-shots', 'buoy-motion', 'clip-clock', 'edit'].map(load));
  assert.equal(timing('buoy-away').dissolve, 0, 'the same place would melt into itself');
  const lasts = clipCues['buoy-away'].start-clipCues['two-cameras'].start, moment = (scene, seconds) => {
    const { from, look, focal, star, clock } = orbitCamera(scene, seconds);
    return { from, look, focal:[focal/100], star, sky:[clock], parts:Object.values(buoyAt(scene, seconds).parts).flatMap(({ origin }) => origin) };
  };
  const furthest = (a, b) => Object.fromEntries(Object.keys(a).map(key => [key, Math.max(...a[key].map((v, i) => Math.abs(v-b[key][i])))]));
  for (const [what, off] of Object.entries(furthest(moment('hangar', lasts), moment('launch', 0)))) assert.ok(off < 1e-6, `${what} jumps by ${off}`);
  // As fast after it as before it.
  const step = .04, before = furthest(moment('hangar', lasts-step), moment('hangar', lasts)), after = furthest(moment('launch', 0), moment('launch', step));
  assert.ok(before.from > .5, 'the camera moves already while Sophia ends');
  near(after.from/before.from, 1, .1, 'the speed of the camera');
  near(after.look/before.look, 1, .25, 'the speed of its turn');
});

test('the launch goes over into the flight past the ringed planet without a jump, and the camera flies there instead of zooming', async () => {
  const [{ orbitCamera }, { onBuoy, buoyAt }, { into, outOf }, { joined, ringedWay }] = await Promise.all(['orbit-shots', 'buoy-motion', 'frames', 'buoy-chase'].map(load));
  const inPicture = ({ look, focal }, way) => { const [x, y, z] = into(look, way); return [focal*x/z, focal*y/z]; };
  for (const after of [0, .2, .4]) {
    const before = orbitCamera('launch', joined+after), now = orbitCamera('rings', after);
    const her = [inPicture(before, onBuoy('launch', joined+after).map((v, i) => v-before.from[i])), inPicture(now, now.buoy.from.map(v => -v))];
    const star = [before, now].map(view => inPicture(view, view.star));
    const nose = [[before, 'launch', joined+after], [now, 'rings', after]].map(([view, scene, at]) => into(view.look, outOf(buoyAt(scene, at).parts.hub.basis, [0, 0, 1])));
    for (const [what, [a, b], most] of [['the probe', her, .5], ['the star', star, .5], ['her heading', nose, .001]]) a.forEach((v, i) => near(v, b[i], most, `${what}, ${after} s after the change`));
    near(Math.hypot(...before.beside), Math.hypot(...now.from), .001, 'the distance of the planet');
  }
  const [before, now] = [orbitCamera('launch', joined), orbitCamera('rings', 0)];
  const planet = inPicture(now, now.planet);
  inPicture(before, outOf(before.skyward, before.beside.map(v => -v))).forEach((v, i) => near(v, planet[i], .5, 'the planet at the change'));
  inPicture(before, ringedWay).forEach((v, i) => near(v, planet[i], 5, 'the planet, where the bridge has it'));
  // From the engines to the night side: always nearer, through nearly the same lens.
  let last = Infinity;
  for (let clock = -4; clock < 3.3; clock += .1) {
    const view = clock < 0 ? orbitCamera('launch', joined+clock) : orbitCamera('rings', clock), away = Math.hypot(...(view.beside ?? view.from));
    assert.ok(away < last, `the planet comes nearer at ${clock.toFixed(1)}`);
    near(view.focal, 1305, 60, 'the lens');
    last = away;
  }
});

test('the course on the window of the bridge is the way that the film has shown', async () => {
  const [{ course }, { chase, ringedWay, skyward }, { outOf }, { bridgeSun }] = await Promise.all(['route-screen', 'buoy-chase', 'frames', 'scene-sun'].map(load));
  const line = Array.from({ length:401 }, (_, i) => course(i/100));
  // The flight as one sees it from the ship, which is fifteen radii away from the planet.
  for (let second = 5; second < 13; second += .5) {
    const way = outOf(skyward(-1), chase(second).from).map((v, i) => v+15*ringedWay[i]), seen = [800+1260*way[0]/way[2], 450+1260*way[1]/way[2]];
    near(Math.min(...line.map(spot => Math.hypot(spot[0]-seen[0], spot[1]-seen[1]))), 0, 25, `the course at second ${second} of the flight`);
  }
  const [x, y] = line.at(-1);
  assert.ok(x < bridgeSun[0]-158-30 && Math.abs(y-bridgeSun[1]) < 40, 'it ends left of the shell of the star, with room for her');
  // One sweep: it turns to the right all the way and never dips.
  const steps = line.slice(1).map((spot, i) => [spot[0]-line[i][0], spot[1]-line[i][1]]);
  steps.slice(1).forEach(([x, y], i) => assert.ok(steps[i][0]*y-steps[i][1]*x < .01, `it bends one way at ${i}`));
  assert.ok(steps.every(([, y]) => y > -.05), 'it never leads down');
});

test('her engine lights with the hit of the music and throws her ahead', async () => {
  const [{ launchBeats, buoyAt }, { orbitCamera }, { onBuoy }] = await Promise.all(['buoy-motion', 'orbit-shots', 'buoy-motion'].map(load)), { burns } = launchBeats;
  const thrust = seconds => buoyAt('launch', burns+seconds).thrust;
  const away = seconds => { const { from } = orbitCamera('launch', burns+seconds); return Math.hypot(...onBuoy('launch', burns+seconds).map((v, i) => v-from[i])); };
  assert.ok(thrust(-.05) < .2 && thrust(.05) > 1.5, 'dark before the hit, burning with it');
  assert.ok(thrust(.14) > 1.5*thrust(1.5), 'strongest with the bass of the hit');
  assert.ok(away(.6) > 2*away(0), 'in little more than half a second she is twice as far away');
});

test('the big hit of the music answers Malik, and only then the captain speaks', async () => {
  const { clipCues, phrase } = await load('clip-clock'), hit = phrase(6)+.04;
  near(hit-await wordsEnd('theories', 2), .1, .06, 'his last word, right before the hit');
  near(clipCues.theories.lines[3]-hit, .7, .15, 'the captain, a moment after it');
});

test('the music steps back under Sophia so slowly that nobody notices', async () => {
  const [{ clipCues }, { openingAudio }, { clipTimes }] = await Promise.all([load('clip-clock'), load('opening-cues'), import('../voidbound-clip-times.mjs')]);
  const marks = clipTimes.music().quieter;
  // The mix eases from mark to mark, half as fast again in the middle.
  const [[begins, full], [down, low], [rises], [back, whole]] = marks;
  assert.ok(1.5*(full-low)/(down-begins) < 1.4, 'it never falls by more than 1.4 dB a second');
  assert.deepEqual([full, whole], [0, 0]);
  const hush = clipCues['buoy-away'].start;
  assert.ok(rises < hush && back > hush && back < hush+4, 'it comes back while the piece itself falls into its hush');
  assert.ok(rises > clipCues['two-cameras'].lines[3]+openingAudio['two-cameras'].duration-openingAudio['two-cameras'].starts[3]-.05, 'and not before her last word');
  const { lines } = clipCues['two-cameras'];
  assert.ok(down < lines[2], 'it is down while she explains what the cameras tell');
});

test('the lines on the last climax stand above the music, and its hits keep all their weight', async () => {
  const [{ clipCues, blows, entry }, { openingPerformances }, { clipTimes }] = await Promise.all([load('clip-clock'), load('speech-cues'), import('../voidbound-clip-times.mjs')]);
  const marks = clipTimes.music().quieter;
  marks.slice(1).forEach(([time], i) => assert.ok(time > marks[i][0], 'one mark after the other'));
  const level = time => { const i = marks.findLastIndex(([at]) => at <= time), [[a, low], [b, high]] = [marks[i], marks[i+1] ?? marks[i]], t = b > a ? (time-a)/(b-a) : 0; return low+(high-low)*t*t*(3-2*t); };
  const word = (id, line, name) => clipCues[id].lines[line]+openingPerformances[`${id}-${line}`][1][name]/100;
  for (const [id, line, name] of [['past-the-rings', 0, 'answer'], ['past-the-rings', 1, 'breakfast'], ['before-dawn', 0, 'thirty'], ['before-dawn', 0, 'seven']]) assert.ok(level(word(id, line, name)) <= -4, name);
  for (const time of [entry, ...blows, clipCues['before-dawn'].start]) assert.ok(level(time) > -.2, `the hit at ${time.toFixed(1)} s`);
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

test('the effects, the music and the voices were put together for the present cut', async () => {
  const [{ mixedFor }, { clipTimes, fingerprint }] = await Promise.all([load('foley'), import('../voidbound-clip-times.mjs')]);
  const again = { effects:'scripts/render_voidbound_clip_foley.py', music:'scripts/cut_voidbound_clip_music.py', voices:'scripts/join_stargazer_english.py', openingVoices:'scripts/join_stargazer_english.py', openingEffects:'scripts/join_voidbound_tracks.py', passages:'scripts/join_voidbound_tracks.py' };
  for (const [recording, script] of Object.entries(again)) {
    assert.equal(mixedFor[recording], fingerprint(clipTimes[recording]()), `The ${recording} belong to an older cut. Run ${script}`);
  }
});

test('the player asks for the effects that are there, not for older ones in a browser’s cache', () => {
  const revision = readFileSync(join(root, 'js/voidbound/foley.mjs'), 'utf8').match(/clipRevision = '\?mix=(\w+)'/)[1];
  const mixed = createHash('sha256').update(readFileSync(join(root, 'assets/voidbound/clip-1-foley.mp3'))).digest('hex');
  assert.equal(revision, mixed.slice(0, 16));
});

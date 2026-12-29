// Uses the player of clip 5 as somebody in front of it does: presses its buttons, drags its slider, waits. The sound is muted, because a page without a click may only play like that.
// The picture server runs it, the answer comes back under "said":
//   curl 'http://127.0.0.1:4796/still?page=/lab/clip5-check.html?check=play&at=0&w=960&out=/absolute/path.jpg'      play, jump or end
const wait = seconds => new Promise(done => setTimeout(done, 1000*seconds));
/** Waits until something is so, and says what it is if that never happens. */
async function until(what, isSo, most = 25) {
  for (const began = performance.now(); performance.now() - began < 1000*most; await wait(.05)) if (isSo()) return;
  throw Error(`${what} (waited ${most} s)`);
}
const assert = (isSo, what) => { if (!isSo) throw Error(what); };

async function openPlayer(query = '') {
  const frame = Object.assign(document.createElement('iframe'), { src:'/lab/clip5.html' + query, width:960, height:680, allow:'fullscreen' });
  document.body.replaceChildren(frame);
  await until('The player gets ready', () => frame.contentWindow?.ready, 40);
  const page = frame.contentDocument, part = id => page.getElementById(id), sound = part('sound');
  sound.muted = true;
  const small = new OffscreenCanvas(48, 27).getContext('2d', { willReadFrequently:true });
  return {
    part, sound,
    press:id => part(id).click(),
    at:() => part('time').valueAsNumber,
    drag(to) { part('time').value = to; part('time').dispatchEvent(new Event('input', { bubbles:true })); },
    caption:() => part('caption').hidden ? '' : part('caption').textContent.trim().replace(/\s+/g, ' '),
    plays:() => part('play').textContent === 'Pause',
    /** The slider goes in steps of a tenth of a second. */
    isOver:() => part('play').textContent === 'Play' && part('time').max - part('time').valueAsNumber < .11,
    /** The picture on the screen, small. */
    look() { small.drawImage(page.querySelector('#film canvas'), 0, 0, 48, 27); return small.getImageData(0, 0, 48, 27).data; },
  };
}
const apart = (one, other) => one.reduce((sum, value, i) => sum + Math.abs(value - other[i]), 0)/one.length;

const checks = {
  /** The title page, Play, the words of whoever speaks, and Pause. */
  async play() {
    const player = await openPlayer(), { timeline } = player.part('film').ownerDocument.defaultView.live, [first] = timeline.lines;
    assert(!player.part('begin').hidden && player.caption() === '', 'The title page shows no words of the film');
    player.press('begin');
    await until('The first line has its caption with the name of the speaker', () => player.caption() === `${first.speaker} ${first.words}`);
    assert(Math.abs(player.at() - player.sound.currentTime) < .3, `The film is at ${player.at()}, the voice at ${player.sound.currentTime}`);
    assert(player.at() >= first.at && player.at() < first.until, 'The caption comes with its line');
    player.press('play');
    const stands = player.at();
    await wait(.6);
    assert(!player.plays() && player.at() === stands && player.sound.paused, 'Pause stops film and voice');
  },
  /** The slider goes to any second at once, also while the film runs, and reduced motion holds one picture for each shot. */
  async jump() {
    const player = await openPlayer('?at=2'), { timeline } = player.part('film').ownerDocument.defaultView.live, shot = name => timeline.scenes.find(one => one.name === name), city = shot('city'), ships = shot('ships');
    player.press('play');
    for (const to of [ships.from + 5, city.from + 1, city.from + 4]) player.drag(to);
    await until('It goes on from the last place to which one drags', () => player.plays() && player.at() > city.from + 4.4 && player.at() < city.from + 6);
    assert(Math.abs(player.at() - player.sound.currentTime) < .3, 'The voice jumps along');
    player.press('play');
    const settled = async to => { player.drag(to); await wait(.7); return player.look(); };
    const [one, other] = [await settled(city.from + 2), await settled(city.from + 6)];
    assert(apart(one, other) > 1, `Two seconds of a shot have two pictures (${apart(one, other).toFixed(2)} apart)`);
    player.press('motion');
    const [held, still] = [await settled(city.from + 2), await settled(city.from + 6)];
    assert(apart(held, still) < .1, `Without motion a shot has one picture (${apart(held, still).toFixed(2)} apart)`);
  },
  /** After the last word the film goes on without a voice, and stops at its end. A script without a recording runs on the same clock. */
  async end() {
    const lines = [{ scene:'One', speaker:'Sophia', text:'They did.' }, { scene:'Two', speaker:'Captain Minho', text:'Sophia. Turn off your lamp.' }];
    const player = await openPlayer('?script=' + encodeURIComponent('data:application/json,' + encodeURIComponent(JSON.stringify({ title:'Without a recording', lines, shots:[] }))));
    player.press('begin');
    await until('A script that nobody has recorded plays with its captions', () => player.caption() === 'Captain Minho Sophia. Turn off your lamp.');
    await until('It stops at its end', player.isOver);
    const recorded = await openPlayer('?at=435.6'), { timeline } = recorded.part('film').ownerDocument.defaultView.live;
    recorded.press('play');
    await until('The film goes on after the voice', () => recorded.at() > timeline.recorded + 1);
    await until('The film stops at the end of its tail', recorded.isOver);
  },
};

const name = new URLSearchParams(location.search).get('check') ?? 'play';
window.live = { async still() {
  const began = performance.now(), says = await checks[name]().then(() => 'works', error => 'DOES NOT WORK: ' + error.message);
  console.warn(`${name}: ${says} (${((performance.now() - began)/1000).toFixed(1)} s)`);
} };
window.ready = true;

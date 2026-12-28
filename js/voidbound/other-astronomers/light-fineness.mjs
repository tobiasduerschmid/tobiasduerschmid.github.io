// How finely this computer can draw: 2 as well as possible, 1 between, 0 for a small one without a graphics card of its own.
// It begins with a short measurement and only ever goes down, one rung at a time, where the film passes from one shot to the next.
// At 2 the picture inside is made smaller first and grows again when there is time: that needs no new shaders, which could hold the film up for seconds.
// Only the drawing itself counts: pictures beside which something was prepared say nothing about the card, and neither does a single long one.
import { canvas, pass } from './light-pass.mjs';

/** The fineness of the whole film now, for whatever is not told by its scene. The lens keeps it up to date. */
export const film = { fineness:2, moved:-1000, worked:-1000, quiet:false };
/** Says that something is being prepared beside the film. While film.quiet is set, preparation waits, because the drawing is being measured. */
export const atWork = () => { film.worked = performance.now(); };
/** Whether the film is running at this moment, so that work beside it has to be careful. */
export const running = () => performance.now() - film.moved < 300;

const rungs = [[2, 3840], [2, 3456], [2, 2880], [2, 2400], [2, 1920], [1, 1600], [0, 1280], [0, 960]];
const samples = [2, 4, 4], widest = [1280, 1600, rungs[0][1]];

const work = `
  in vec2 at; out vec4 light; uniform float shift;
  void main(){ vec3 p=vec3(at*9.,shift); float s=0.; for(int i=0;i<1400;i++){ p=abs(p)/dot(p,p)-vec3(.71,.52,.63); s+=exp(-3.*abs(p.x*p.y)); } light=vec4(s*.01); }`;

/** Milliseconds for a fixed piece of work. The best of a few, because other programs may use the card too. */
function measured(renderer) {
  const gl = renderer.getContext(), target = canvas(), labour = pass(work, { shift:0 }), pixel = new Uint16Array(4), times = [];
  target.setSize(1024, 576);
  // The Mac this film was made on needs about 3 ms, or 7 when it saves energy, the smallest one with the same kind of card about 15, a laptop without a card 60 and more.
  for (let i = 0; i < 7 && !(times.length > 2 && times.reduce((a, b) => a + b) > 160); i++) {
    const began = performance.now();
    labour.draw(renderer, target, { shift:.4 + i*.01 });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, pixel);
    if (i) times.push(performance.now() - began);
  }
  renderer.setRenderTarget(null);
  target.dispose(); labour.dispose();
  return Math.min(...times);
}

export function fineness(renderer) {
  const asked = new URLSearchParams(globalThis.location?.search).get('fine'), forced = asked !== null && ['0', '1', '2'].includes(asked);
  const took = forced ? 0 : measured(renderer), begin = forced ? +asked : took < 10 ? 2 : took < 24 ? 1 : 0;
  let rung = rungs.findIndex(([level]) => level === begin), before = 0, at = -1, playing = false, name, wanted = 1920, falls = 0;
  // The time between pictures: of all of late, and of those beside which nothing was prepared.
  // Calm pictures at 26 or more a second are better than coarse ones at 60, so only what is slower than that counts as slow.
  const slow = 38, all = [], clean = [];
  const eases = [1, .82, .68];
  let cleanFor = 0, eased = 0;
  const middle = gaps => [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  const drawn = i => rungs[i][0] + ' ' + Math.min(rungs[i][1], wanted);
  function down() {
    if (rungs[rung][0] === 2 && eased < eases.length - 1) { eased++; return; }
    eased = 0;
    let next = rung;
    while (next < rungs.length - 1 && drawn(next) === drawn(rung)) next++;
    rung = next;
  }
  function forget() { all.length = clean.length = cleanFor = 0; film.quiet = false; }
  function judge(gap, disturbed) {
    all.push(gap);
    if (all.length > 90) all.shift();
    if (!disturbed) {
      clean.push(gap); cleanFor += gap;
      if (clean.length > 90) cleanFor -= clean.shift();
    }
    // It looks slow: preparation waits for a moment, so that one sees whether the drawing alone is.
    if (!film.quiet && all.length >= 30 && middle(all) > slow) { film.quiet = true; clean.length = cleanFor = 0; }
    if (!film.quiet || clean.length < 25 || cleanFor < 3000) return;
    const usual = middle(clean);
    falls = usual > 3*slow ? 3 : usual > 1.6*slow ? 2 : usual > slow ? 1 : 0;
    forget();
  }
  return {
    took,
    get level() { return rungs[rung][0]; },
    get samples() { return samples[rungs[rung][0]]; },
    /** The part of its size at which a moving picture is made before it is printed. */
    get ease() { return playing ? eases[eased] : 1; },
    /** A picture that stands is drawn as finely as its level allows. */
    width(screen) { wanted = screen; return Math.min(screen, playing || forced ? rungs[rung][1] : widest[rungs[rung][0]]); },
    note(shot, time) {
      const now = performance.now(), gap = now - before, follows = time > at && time - at < .4 && gap < 1000;
      playing = follows;
      if (follows) { film.moved = now; if (!forced) judge(gap, film.worked >= before); } else forget();
      if (shot !== name && falls) { for (; falls; falls--) down(); forget(); }
      else if (shot !== name && eased && all.length === 90 && middle(all) < 18) { eased--; forget(); }
      before = now; at = time; name = shot;
    },
  };
}

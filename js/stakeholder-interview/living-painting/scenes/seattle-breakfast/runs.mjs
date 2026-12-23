/**
 * The drops that run down the glass. Each follows a script that is drawn by lot once per life, so a frame needs
 * nothing from the frame before it. Positions and radii are painting pixels.
 */

/** `share` is the running total of how many drops a pane gets. */
const PANES = [
  {left: 634, right: 2044, top: 0, bottom: 112, share: .08},
  {left: 634, right: 2044, top: 158, bottom: 1226, share: .5},
  {left: 2098, right: 3470, top: 118, bottom: 1222, share: 1},
];
const [, LEFT_PANE, RIGHT_PANE] = PANES;

/** Short runs all over the window. */
const TRICKLES = {
  slots: 60, life: 27, film: 1.6,
  starts: (slot, pace) => .4 + pace * slot / 60 * .8,
  radius: draw => draw() < .16 ? draw(7.5, 9.5) : draw(4.5, 7),
  hop: draw => draw(14, 60) + (draw() < .4 ? draw(60, 190) : 0),
  pause: draw => draw() < .55 ? draw(.05, .35) : draw(.5, 2.1),
  wander: draw => [draw(3, 9), draw(50, 120), draw(0, 7), draw(1.5, 4), draw(17, 34), draw(0, 7)],
};
/** A few heavy drops that run the height of a pane. They are what one sees first, so both panes have one at once. */
const STREAMS = {
  slots: 8, life: 15.5, film: 2.6,
  starts: slot => [.3, .75, 2.4, 3.6, 5.6, 7.4, 9.5, 11.6][slot],
  radius: draw => draw(9.5, 12),
  hop: draw => draw(60, 150) + (draw() < .5 ? draw(80, 220) : 0),
  pause: draw => draw() < .7 ? draw(.04, .25) : draw(.4, 1.1),
  wander: draw => [draw(6, 15), draw(90, 170), draw(0, 7), draw(2, 5), draw(24, 40), draw(0, 7)],
};
const WIPED = {full: 7, gone: 22};      // seconds until new beads begin to settle on a wiped track, and until all are back

/** A repeatable stream of random numbers for one life of one drop. */
export function lottery(slot, life) {
  let state = (slot * 7919 + life * 104729 + 12345) >>> 0;
  return (from = 0, to = 1) => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return from + (to - from) * (((t ^ t >>> 14) >>> 0) / 4294967296);
  };
}

export const ease = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export function pickPane(draw) {
  const lot = draw();
  return PANES.find(pane => lot <= pane.share);
}

/** A trickle lets go somewhere, runs a little way and stays. */
function placeTrickle(draw, radius) {
  const pane = pickPane(draw);
  const y = pane.top + (pane.bottom - pane.top) * draw(-.02, .62);
  return {
    x: draw(pane.left + 12, pane.right - 12), y,
    length: Math.min(draw(130, 300) + radius * draw(15, 60), pane.bottom + 14 - y),
    swell: draw(2.5, 6),
  };
}

/** A stream comes in under the frame, or gathers slowly on the glass, and leaves behind the sill. */
function placeStream(draw, radius, slot, life) {
  const pane = (slot + life) % 2 ? RIGHT_PANE : LEFT_PANE;
  const enters = life === 0 && slot < 2 || draw() < .55;
  const y = enters ? pane.top - 2 * radius : pane.top + (pane.bottom - pane.top) * draw(.05, .3);
  return {x: pane.left + (pane.right - pane.left) * draw(.08, .9), y, length: pane.bottom + 20 - y, enters, swell: enters ? 0 : draw(4, 6)};
}

function writeRun(kind, slot, life) {
  const draw = lottery(kind === STREAMS ? slot + 300 : slot, life);
  const radius = kind.radius(draw);
  const run = {radius, film: kind.film, ...(kind === STREAMS ? placeStream(draw, radius, slot, life) : placeTrickle(draw, radius))};
  run.hops = writeHops(run, kind, draw);
  const last = run.hops.at(-1);
  run.rests = last.time + last.takes;
  run.wander = kind.wander(draw);
  run.ends = run.rests + draw(4, 9);
  run.lot = draw();
  run.prey = writePrey(run, draw);
  run.beads = writeBeads(run, draw);
  return run;
}

/** Drops do not glide: they let go, rush, stick, and let go again. */
function writeHops({length, swell}, {hop, pause}, draw) {
  const hops = [];
  for (let at = 0, time = swell; at < length;) {
    const far = Math.min(length - at, hop(draw));
    const takes = far / (draw(90, 210) + far * 1.1);
    hops.push({time, takes, at, far});
    time += takes + pause(draw);
    at += far;
  }
  return hops;
}

/** Drops that hang in the way. The running one swallows each as it touches it, and grows by what it held. */
function writePrey(run, draw) {
  const prey = [];
  for (let at = draw(30, 70); at < run.length - 30; at += draw(38, 105)) {
    const radius = draw(2.4, 5) * Math.min(1, run.radius / 8);
    const touched = passedAt(run, Math.max(0, at - run.radius - radius));
    prey.push({x: pathX(run, at) + run.radius * draw(-.8, .8), y: run.y + at, radius, touched, landed: draw(-.2, .75) * touched, lot: draw()});
  }
  return prey;
}

/** The beads a drop leaves on its way, each with the piece of wet track above it. */
function writeBeads(run, draw) {
  const beads = [];
  let from = 0;
  for (let at = draw(8, 16); at < run.length - 6; at += draw(8, 13) + (draw() < .3 ? draw(6, 26) : 0)) {
    const middle = (from + at) / 2;
    beads.push({
      at, passed: passedAt(run, at), x: pathX(run, at) + draw(-1.4, 1.4), y: run.y + at,
      radius: Math.min(run.radius * .5, draw(1.5, 3.1)), life: draw(7, 15), lot: draw(),
      track: {x: pathX(run, middle), y: run.y + middle, half: (at - from) / 2, lean: (pathX(run, at) - pathX(run, from)) / (at - from)},
    });
    from = at;
  }
  return beads;
}

const pathX = ({x, wander: [a, b, c, d, e, f]}, at) => x + a * (Math.sin(at / b + c) - Math.sin(c)) + d * (Math.sin(at / e + f) - Math.sin(f));

function progress({hops}, since) {
  let at = 0;
  for (const hop of hops) {
    if (since < hop.time) break;
    at = hop.at + hop.far * ease((since - hop.time) / hop.takes);
  }
  return at;
}

/** When the drop came past this point of its way. */
function passedAt({hops}, at) {
  const hop = hops.find(({at: from, far}) => at <= from + far);
  return hop.time + hop.takes * (at - hop.at) / hop.far;
}

/** Water is neither made nor lost: a drop holds what it began with and swallowed, less what it left on its track. */
function heldRadius({radius, prey}, since, at) {
  let held = radius ** 3 - .1 * radius * at;
  for (const {radius: small, touched} of prey) held += small ** 3 * 1.6 * ease((since - touched) / .18);
  return Math.cbrt(Math.max(held, (radius * .62) ** 3));
}

const scripts = new Map([[TRICKLES, []], [STREAMS, []]]);

function script(kind, slot, life) {
  const known = scripts.get(kind);
  if (known[slot]?.life !== life) known[slot] = {...writeRun(kind, slot, life), life};
  return known[slot];
}

/** A track is narrower than its drop, and never even. */
const trackWidth = at => .47 + .12 * Math.sin(at / 47) + .08 * Math.sin(at / 19 + 2);

/** Calls `drop`, `film` and `wipe` for everything one running drop leaves on the glass now. */
function drawRun(run, since, leaves, {drop, film, wipe}) {
  const at = progress(run, since);
  const speed = (at - progress(run, since - .05)) / .05;
  // A drop at rest gathers from a bead. One that came to rest again dries.
  const gathered = run.enters ? 1 : Math.min(1, since * 4) * (.3 + .7 * ease(since / run.swell));
  const size = heldRadius(run, since, at) * gathered * (1 - ease((since - run.rests - 1) / (run.ends - run.rests)));
  const stretch = 1.12 + Math.min(.75, speed / 420);
  if (size > .4) drop(pathX(run, at), run.y + at, size / Math.sqrt(stretch), size * Math.sqrt(stretch) * 1.05, leaves, run.lot);
  if (at < 1 && !run.enters) wipe(run.x, run.y, size + 7, size + 7, ease(since / run.swell) * leaves);     // what it gathers was hanging around it
  for (const {x, y, radius, touched, landed, lot} of run.prey) {
    const hangs = radius * ease((since - landed) / .16);
    if (since < touched && hangs > .3) drop(x, y, hangs, hangs * 1.12, leaves, lot);
  }
  for (const {at: place, passed, x, y, radius, life, lot, track} of run.beads) {
    const from = place - 2 * track.half;
    if (from > at) break;
    if (place > at) {      // the piece the drop is on now
      const half = (at - from) / 2;
      film(pathX(run, from + half), run.y + from + half, run.radius * trackWidth(from), half + 4, leaves, track.lean);
      break;
    }
    const age = since - passed;
    const wet = 1 - ease(age / run.film);
    if (wet > .01) film(track.x, track.y, run.radius * trackWidth(from) * (.5 + .5 * wet), track.half + 4, wet * leaves, track.lean);
    const dry = 1 - ease((age - WIPED.full) / (WIPED.gone - WIPED.full));
    if (dry > .01) wipe(track.x, track.y, run.radius + 5, track.half + 3, dry * leaves);
    const bead = radius * ease((age - .12) / .5) * (1 - ease((age - life * .5) / (life * .5)));
    if (bead > .3) drop(x, y, bead, bead * 1.1, leaves, lot);
  }
}

/** Everything the running drops leave on the glass at this time: `drop`, `film` and `wipe` as in the rain's marks. */
export function runningDrops(time, marks) {
  for (const kind of [TRICKLES, STREAMS]) {
    for (let slot = 0; slot < kind.slots; slot++) {
      const pace = kind.life * (.85 + .3 * lottery(slot, -1)());
      const clock = time - kind.starts(slot, pace);
      if (clock < 0) continue;
      const life = Math.floor(clock / pace);
      const since = clock - life * pace;
      drawRun(script(kind, slot, life), since, 1 - ease((since - pace + 2.5) / 2.5), marks);
    }
  }
}

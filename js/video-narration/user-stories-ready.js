/*
 * Pictures for the last three INVEST letters of the User Stories video
 * narration, the scenes estimable, small, and testable (choreography entry:
 * js/video-narration/user-stories.js; styles:
 * css/video-narration-user-stories-ready.css).
 *
 * As in the other letter scenes (user-stories-invest.js), each scene is one
 * picture that keeps its definition plaque and the lamp row in place while
 * its cues change the rest, in three beats: what the criterion protects, a
 * card from Reunite's wall that misses it, and the fix. A cue's own pieces
 * leave at the end of the cue (`until`); a piece the next cue changes stays.
 * The letter's lamp gets its check on the fix that closes the scene.
 *
 *   Estimable  one estimate dial for the whole scene: it wanders in fog over
 *              a card nobody understands yet, and settles only after the
 *              unknown is cleared. Two unknowns, two fixes, in the same
 *              places: the users' work (ask the desk worker: 3 points) and
 *              the technology (a two-day spike: 8 points). A card that is
 *              simply too big is cut in two.
 *   Small      two sprints of the same length: three small stories done,
 *              and one giant story that fills the sprint and delivers
 *              nothing; then both edges of size: several stories in a trench
 *              coat (too big) and crumbs (too small) that merge into one.
 *   Testable   criteria written before the code pass one by one, against a
 *              card with none at a demo; then "quick and easy" means three
 *              different things to three users, until three Given / When /
 *              Then panels and a stopwatch turn it into a pass or fail.
 *
 * Pieces only this part needs are built here, with the ust- prefix:
 *   fog          a bank of fog in a piece, drifting until it lifts
 *   fogCard      a story card whose words are hidden in fog
 *   estimateDial the story kit's dial, painted with the stage's theme tokens
 *   unknownTag   names what is not understood: "Unknown: the technology"
 *   titleCard    a story's title on a wall card, wrapping at its width
 *   splitCard    an oversized card that is cut into two smaller cards
 *   stopwatch    the stopwatch art with a readout that counts and stops
 *   rowWords     wraps a few words of a card's row, to mark or strike them
 *   passMark     a Pass pill after one acceptance criterion's words
 *   doneMark     a Done check on a mini story card
 *   crumbPile    crumb-sized cards that drift together into one story
 *   coat         the story kit's trench coat, at the stage's type sizes
 */
(function () {
  'use strict';

  const { tween, fx, onFrame, EASE, progress } = window.Timeline;
  const kit = window.SongKit;
  const { el, place, icon } = kit;

  // ------------------------------------------------------------------
  // Pieces
  // ------------------------------------------------------------------

  /**
   * A bank of fog drawn inside `node`, over its contents, from `at`. With
   * `full` it hides the whole piece (only for a piece with no words under
   * it); otherwise it hangs around the piece's edges and leaves its words
   * clear. It drifts slowly while it lasts and lifts over a second at
   * `clearAt`. Returns the fog.
   */
  function fog(node, { at, clearAt, full = false }) {
    const layer = el('div', `ust-fog${full ? ' ust-fog--full' : ''} is-staged`, node);
    fx.fadeIn(layer, at, 0.8);
    const lasts = (clearAt ?? at + 20) + 1 - at;
    tween(layer, [{ translate: '-8px 0' }, { translate: '8px 0' }], at, lasts, EASE.linear);
    if (clearAt !== undefined) fx.fadeOut(layer, clearAt, 1);
    return layer;
  }

  /** A story card whose lines are only scribbles, hidden in fog from `fogAt`. Returns the card's node. */
  function fogCard(story, parent, { x, y, w, at, until, fogAt }) {
    const card = story.card(parent, { x, y, w, size: 'small', at, until });
    card.node.classList.add('ust-card', 'ust-fogcard');
    const body = card.node.querySelector('.us-card-body');
    [0.92, 0.7, 0.84, 0.48].forEach((length) => {
      el('span', 'ust-scribble', body).style.width = `${length * 100}%`;
    });
    fog(body, { at: fogAt, full: true });
    return card.node;
  }

  /**
   * The story kit's estimate dial (310 by 242) in the stage's theme colors,
   * its label at the type rule. `phases` = [{ at, fog: true } | { at, fog:
   * false, value }]: the needle wanders in fog, and settles on a value once
   * a phase clears it. While there is no estimate yet, only the fog's large
   * question mark asks; the readout under it stays empty. Returns the node.
   */
  function estimateDial(story, parent, { x, y, at, until, phases }) {
    const node = story.dial(parent, { x, y, at, until, phases });
    node.classList.add('ust-dial');
    // Runs after the kit's own frame update, so it reads the readout the kit just wrote.
    const readout = node.querySelector('.us-dial-readout');
    onFrame(() => node.classList.toggle('is-unsized', readout.textContent === '?'));
    return node;
  }

  /** What the team doesn't understand yet, on a gray paper tag: "Unknown: <text>". Returns the tag. */
  function unknownTag(wall, parent, { x, y, text, at, until }) {
    const node = wall.staged(parent, 'ust-unknown', x, y);
    node.append(icon('question'));
    el('b', null, node, 'Unknown:');
    el('span', null, node, text);
    return wall.show(node, at, until, 'rise');
  }

  /** A story's title on a mini story card `w` wide, wrapping onto a second line. Returns the card. */
  function titleCard(story, parent, { x, y, w, text, at, until, tilt = 0 }) {
    const node = story.miniCard(parent, { x, y, text, at, until, tilt });
    node.classList.add('ust-title-card');
    node.style.width = `${w}px`;
    return node;
  }

  /**
   * An oversized story card, `w` by `h`, that is cut across its middle at
   * `splitAt` into two smaller cards `gap` apart: a dashed cut runs across,
   * the halves part, and the lower half gains its own head. Its lines are
   * scribbles; the label beside it says what it is. Returns the piece.
   */
  function splitCard(wall, parent, { x, y, w, h, gap = 26, at, splitAt }) {
    const node = wall.staged(parent, 'ust-split', x, y);
    node.style.width = `${w}px`;
    node.style.height = `${h + gap}px`;
    const halves = ['top', 'bottom'].map((part, i) => {
      const half = place(el('div', `ust-split-half ust-split-half--${part}`, node), 0, (i * h) / 2);
      half.style.height = `${h / 2}px`;
      const head = el('div', 'ust-split-head', half);
      head.append(icon('card'));
      el('span', null, head, 'User story');
      [0.9, 0.66, 0.8].forEach((length) => { el('span', 'ust-scribble', half).style.width = `${length * 100 - 12}%`; });
      return { half, head };
    });
    // The lower half's head is drawn only once it is a card of its own.
    halves[1].head.classList.add('is-staged');
    fx.fadeIn(halves[1].head, splitAt + 0.35, 0.3);
    const cut = place(el('div', 'ust-split-cut is-staged', node), -10, h / 2 - 3);
    cut.style.width = `${w + 20}px`;
    cut.append(icon('scissors'));
    tween(cut, [{ opacity: 1, scale: '0 1' }, { opacity: 1, scale: '1 1' }], splitAt - 0.1, 0.35, EASE.out);
    fx.fadeOut(cut, splitAt + 0.35, 0.2);
    fx.moveTo(halves[0].half, splitAt + 0.3, 0, -2, 0.45);
    fx.moveTo(halves[1].half, splitAt + 0.3, 0, gap, 0.45);
    wall.track(node, 'is-', [{ at: splitAt + 0.3, state: 'split' }]);
    fx.pop(node, at, { from: 0.7 });
    return node;
  }

  /**
   * The stopwatch art, `w` wide, whose hand turns from `startAt` and stops at
   * `stopAt`, having counted `seconds`. With `readout` ({ x, y }) a digital
   * readout counts the same seconds (0:00 up to 0:24) and holds. Returns the
   * art's box.
   */
  function stopwatch(us, wall, parent, { x, y, w, at, until, startAt, stopAt, seconds, turns = seconds / 60, readout }) {
    const watch = us.art(parent, 'stopwatch', {
      x, y, w, at, until, how: 'pop',
      moves: [{ part: 'usa-stopwatch-hand', at: startAt, duration: stopAt - startAt, rotate: [0, turns * 360], easing: EASE.linear }],
    });
    if (readout) {
      const box = wall.staged(parent, 'ust-readout', readout.x, readout.y);
      const digits = el('span', null, box, '0:00');
      onFrame((t) => {
        const counted = Math.floor(progress(t, startAt, stopAt - startAt) * seconds + 1e-6);
        digits.textContent = `0:${String(counted).padStart(2, '0')}`;
      });
      wall.track(box, 'is-', [{ at: stopAt, state: 'stopped' }]);
      wall.show(box, at, until, 'pop');
    }
    return watch.node;
  }

  /** The words span of a card's row, found by its label ('I want'). */
  function rowValue(card, label) {
    const rows = [...card.node.querySelectorAll('.us-card-row')];
    const row = rows.find((each) => each.querySelector('.us-card-label')?.textContent === label);
    if (!row) throw new Error(`The card has no row "${label}".`);
    return row.querySelector('.us-card-value');
  }

  /**
   * Wraps `words` inside a card row's text in a span of their own, whose
   * `states` = [{ at, state: 'marked' | 'struck' }] mark them with a
   * highlighter or strike them out, so a few words are judged and not the
   * whole line. Returns the span.
   */
  function rowWords(wall, card, label, words, states) {
    const value = rowValue(card, label);
    const text = value.textContent;
    const start = text.indexOf(words);
    if (start < 0) throw new Error(`The row "${label}" has no words "${words}".`);
    value.textContent = text.slice(0, start);
    const span = el('span', 'ust-judged', value, words);
    value.append(text.slice(start + words.length));
    wall.track(span, 'is-', states);
    return span;
  }

  /**
   * A green Pass pill for acceptance criterion `index` of a story card, from
   * `at`. The pills of a card stand in one column at the right edge of their
   * rows, like a test report; each row keeps room for its pill from the start.
   */
  function passMark(card, index, at) {
    const row = card.node.querySelectorAll('.us-card-row--step')[index];
    row.classList.add('ust-tested');
    const pill = el('span', 'ust-pass is-staged', row);
    pill.append(icon('check'));
    el('span', null, pill, 'Pass');
    fx.pop(pill, at, { from: 0.4 });
    return pill;
  }

  /** A Done check at the end of a mini story card, from `at`. */
  function doneMark(mini, at) {
    const mark = el('span', 'ust-done is-staged', mini);
    mark.append(icon('check'));
    el('span', null, mark, 'Done');
    fx.pop(mark, at, { from: 0.4 });
    return mark;
  }

  /**
   * Crumb-sized cards, each { text, x, y, tilt, at } centered on (x, y), on
   * unpainted anchors so a crumb of any length is placed by its middle.
   * Returns the anchors.
   */
  function crumbPile(parent, { crumbs }) {
    return crumbs.map(({ text, x, y, tilt, at }) => {
      const anchor = place(el('div', 'ust-crumb-anchor', parent), x, y);
      const crumb = el('div', 'ust-crumb is-staged', anchor, text);
      crumb.style.rotate = `${tilt}deg`;
      fx.pop(crumb, at, { from: 0.5, rotate: tilt });
      return anchor;
    });
  }

  /**
   * The story kit's trench coat at (x, y) with its face story and the
   * stories hidden in it (`labels`), at the stage's type sizes: the cards are
   * COAT_CARD.stage wide (the stylesheet widens the kit's 150px cards). At
   * `splitAt` the face card, which only named the disguise, leaves; the empty
   * coat and hat step `aside` px to the right, where they stay as the
   * picture's reminder of the disguise; and the hidden stories walk out into
   * a row at `row` = { x, y, step } (stage pixels of the first card's
   * top-left, and the distance between cards). Each story's walk, `walks[i]`
   * = { wait, via }, starts `wait` s after the coat steps aside and passes the
   * stage points `via` (a card's top-left), so the walks can go around the
   * picture's words and one another. `bumps` = times at which the hidden
   * stories (in order) nudge as they are named. Returns { node, cards }.
   */
  const COAT_CARD = { kit: 150, stage: 180 };
  // Where the story kit hangs a hidden story in the coat (story-kit.js, trenchCoat).
  const COAT_KIT = { width: 220, reach: 147, top: 96, pitch: 54 };
  const WALK_LEG = 0.3;
  function coat(story, parent, { x, y, at, until, labels, splitAt, row, aside, walks, bumps = [] }) {
    const margin = (COAT_CARD.stage - COAT_CARD.kit) / 2;
    const dressed = story.trenchCoat(parent, { x, y, at, until, labels, splitAt, row: { x: row.x, y: row.y, gap: 0 } });
    dressed.node.classList.add('ust-coat');
    const [face, ...hidden] = dressed.cards;
    hidden.forEach((card, i) => { if (bumps[i] !== undefined) fx.bump(card, bumps[i], 0.1); });
    // In place of the kit's exit (the coat falls and the hat flies off), the
    // emptied coat and its hat step aside together and stay.
    const start = splitAt + 0.15;
    ['.us-coat-art', '.us-coat-hat-art'].forEach((selector) => {
      const part = dressed.node.querySelector(selector);
      tween(part, [{ opacity: 1, translate: '0 0', rotate: '0deg' }, { opacity: 1, translate: `${aside}px 0`, rotate: '0deg' }], start, 0.6, EASE.inOut);
    });
    fx.fadeOut(face, splitAt, 0.2);
    // In place of the kit's straight moves, which cross the story card's
    // words, each story walks its own path; this animation starts before the
    // kit's and, created later, wins over it from its first frame.
    hidden.forEach((card, i) => {
      const side = i % 2 ? 1 : -1;
      const from = [x + (COAT_KIT.width - COAT_CARD.kit) / 2 + side * COAT_KIT.reach - margin, y + COAT_KIT.top + i * COAT_KIT.pitch];
      const { wait = 0, via = [] } = walks[i] || {};
      const points = [from, ...via, [row.x + i * row.step, row.y]];
      const duration = wait + (points.length - 1) * WALK_LEG;
      const frames = points.map(([px, py], k) => ({
        offset: (wait + k * WALK_LEG) / duration,
        translate: `${px - from[0]}px ${py - from[1]}px`,
        rotate: `${k === 0 ? side * 4 : k === points.length - 1 ? (i % 2 ? 2 : -2) : 0}deg`,
      }));
      tween(card, [{ ...frames[0], offset: 0 }, ...frames], start, duration, EASE.linear);
    });
    // Out of the coat, the stories' names are centered like any card's.
    window.WallKit.track(dressed.node, 'is-', [{ at: splitAt, state: 'split' }]);
    return dressed;
  }

  // ------------------------------------------------------------------
  // The three scenes
  // ------------------------------------------------------------------

  window.UserStoriesScenes = window.UserStoriesScenes || {};
  window.UserStoriesScenes.ready = function ready(stage) {
    const { story, us, wall, at, begin, end, picture, sticker, stamp } = stage;

    /** The definition plaque and the lamp row that head every picture of a letter's scene. */
    function letterHead(body, { letter, done, first, name, passAt }) {
      us.criterion(body, { letter, at: at(first, 'stands') });
      return us.lamps(body, { at: begin(first), done, current: letter, currentAt: at(first, name), passAt });
    }

    // ----------------------------------------------------------------
    // Estimable: the dial settles once the unknown is cleared
    // ----------------------------------------------------------------

    function estimable() {
      const SIZE = 'estimable/size';
      const PROOF = 'estimable/proof';
      const SPIKE = 'estimable/spike';
      const body = picture(SIZE, SPIKE);
      // The lamp's check follows the scene's last fix: the oversized card cut in two.
      letterHead(body, { letter: 'E', done: ['I', 'N', 'V'], first: SIZE, name: 'estimable', passAt: at(SPIKE, 'split') + 0.6 });

      // One dial for the whole scene, in one place: whatever card stands
      // beside it, it settles only when that card's unknown is cleared.
      const DIAL = { x: 372, y: 96 };
      // The fog lifts as the narrator says "Now they can estimate it".
      const proofClear = at(PROOF, 'now');
      const spikeClear = at(SPIKE, 'estimate');
      estimateDial(story, body, {
        ...DIAL, at: at(SIZE, 'estimate'),
        phases: [
          { at: at(SIZE, 'estimate'), fog: true },
          { at: proofClear, fog: false, value: 3 },
          { at: at(SPIKE, 'matched'), fog: true },
          { at: spikeClear, fog: false, value: 8 },
        ],
      });
      const CARD = { x: 24, y: 104, w: 330 };
      const UNDER_DIAL = { x: 372, y: 360 };

      // Size: a card nobody can size hides something not understood yet.
      fogCard(story, body, { ...CARD, at: at(SIZE, 'story'), until: end(SIZE), fogAt: at(SIZE, 'nobody') });
      wall.label(body, { x: 36, y: 320, text: 'Not understood yet', muted: true, at: at(SIZE, 'understood'), until: end(SIZE) });
      wall.note(body, { x: 716, y: 120, w: 200, text: 'Roughly, not to the hour', at: at(SIZE, 'not'), until: end(SIZE) });
      wall.note(body, { x: 716, y: 230, w: 200, tilt: 1.5, text: 'Well enough to plan', at: at(SIZE, 'well'), until: end(SIZE) });
      sticker(body, "Worth it? Can't tell yet", { x: 380, y: 400, variant: 'gold', iconName: 'question', at: at(SIZE, 'weigh'), until: end(SIZE) });

      // Proof: the team doesn't know the users' work; the people who do clear it up.
      story.miniCard(body, { x: CARD.x, y: CARD.y + 20, text: 'Prove the ID is mine', iconName: 'card', at: begin(PROOF) + 0.3, until: at(PROOF, 'as') });
      const proof = us.storyCard(body, 'proof', {
        ...CARD, size: 'small', at: at(PROOF, 'as'), until: end(PROOF),
        fill: { role: at(PROOF, 'as') + 0.2, want: at(PROOF, 'want'), why: at(PROOF, 'owns') },
      });
      fog(proof.node, { at: at(PROOF, 'cannot'), clearAt: proofClear });
      unknownTag(wall, body, { ...UNDER_DIAL, text: "the users' work", at: at(PROOF, 'knowing'), until: end(PROOF) });
      wall.badge(body, { x: 24, y: 404, role: 'Developer', iconName: 'code', at: at(PROOF, 'counts') - 0.3, until: end(PROOF) });
      wall.speech(body, { x: 172, y: 414, w: 150, text: 'What counts as proof?', at: at(PROOF, 'counts'), until: end(PROOF) }).classList.add('ust-speech--from-left');
      us.person(body, { who: 'desk', x: 812, y: 226, tag: true, tagW: 160, at: at(PROOF, 'desk2'), until: end(PROOF) });
      wall.speech(body, { x: 704, y: 94, w: 200, text: "Name a detail the photo doesn't show", at: at(PROOF, 'rule'), until: end(PROOF) }).classList.add('ust-speech--tail-end');
      sticker(body, 'Ask the people who know', { x: 384, y: 424, variant: 'green', iconName: 'check', at: at(PROOF, 'show'), until: end(PROOF) });

      // Spike: the technology is unknown; a short, time-limited experiment clears it up.
      unknownTag(wall, body, { ...UNDER_DIAL, text: 'the technology', at: at(SPIKE, 'technical') });
      const match = titleCard(story, body, { ...CARD, y: CARD.y + 16, w: CARD.w, text: 'Match lost and found items by comparing photos', at: at(SPIKE, 'matched') });
      fog(match, { at: at(SPIKE, 'matched') + 0.2, clearAt: spikeClear });
      sticker(body, 'Nobody has built this', { x: 34, y: 214, variant: 'red', iconName: 'warning', at: at(SPIKE, 'photos') });
      wall.note(body, { x: 116, y: 318, w: 200, tone: 'green', text: 'Spike: 2 days, just to learn', at: at(SPIKE, 'spike') });
      // The timer turns once over the spike's time limit and stops.
      stopwatch(us, wall, body, { x: 24, y: 306, w: 74, at: at(SPIKE, 'spike'), startAt: at(SPIKE, 'time'), stopAt: at(SPIKE, 'learn'), seconds: 60 });

      // A card that is simply too big: cut it in two.
      wall.label(body, { x: 712, y: 100, text: 'Too big? Split it', at: at(SPIKE, 'too') });
      splitCard(wall, body, { x: 724, y: 148, w: 200, h: 300, at: at(SPIKE, 'card'), splitAt: at(SPIKE, 'split') });
    }

    // ----------------------------------------------------------------
    // Small: fits in a sprint, and still valuable
    // ----------------------------------------------------------------

    function small() {
      const FITS = 'small/fits';
      const MANAGE = 'small/manage';
      const CRUMBS = 'small/crumbs';
      const body = picture(FITS, CRUMBS);
      letterHead(body, { letter: 'S', done: ['I', 'N', 'V', 'E'], first: FITS, name: 'small', passAt: at(CRUMBS, 'value') });

      // Fits: the same sprint, three small stories done or one giant story not done.
      const SPRINT = { y: 120, w: 440, h: 296 };
      ['Report a found item', 'Get an alert', 'Pick a drop-off desk'].forEach((text, i) => {
        const mini = story.miniCard(body, { x: 52, y: SPRINT.y + 44 + i * 80, text, iconName: 'card', at: at(FITS, 'small2') + i * 0.15, until: end(FITS) });
        doneMark(mini, at(FITS, 'finished') + i * 0.2);
      });
      const done = story.sprintBox(body, { x: 24, ...SPRINT, label: 'One sprint: a few weeks', at: at(FITS, 'sprint'), until: end(FITS) });
      done.classList.add('ust-sprint');
      body.prepend(done);
      [
        { x: 24, w: 110, text: 'Finished', word: 'finished' },
        { x: 168, w: 110, text: 'Feedback sooner', word: 'feedback', tilt: 1.5 },
        { x: 312, w: 120, text: 'Easier to estimate', word: 'easier' },
      ].forEach(({ x, w, text, word, tilt }) => wall.note(body, { x, y: 438, w, tilt, text, at: at(FITS, word), until: end(FITS) }));
      // The same sprint again, filled by one giant story (the one the next cue opens up).
      const giant = story.sprintBox(body, { x: 496, ...SPRINT, label: 'One sprint', at: at(FITS, 'giant'), until: end(FITS) });
      giant.classList.add('ust-sprint');
      us.storyCard(body, 'manage', { x: 516, y: SPRINT.y + 24, w: 400, size: 'big', at: at(FITS, 'giant') + 0.2, until: end(FITS) });
      stamp(body, 'Nothing delivered', { x: 566, y: 440, small: true, at: at(FITS, 'deliver'), until: end(FITS) });

      // Manage: several stories in a trench coat; split it into stories that are each valuable.
      const manage = us.storyCard(body, 'manage', {
        x: 24, y: 104, w: 400, size: 'small', at: at(MANAGE, 'card'), until: end(MANAGE),
        fill: { role: at(MANAGE, 'as'), want: at(MANAGE, 'want'), why: at(MANAGE, 'box') },
      });
      rowWords(wall, manage, 'I want', 'manage', [{ at: at(MANAGE, 'manage2'), state: 'marked' }]);
      const STORIES = ['Log a found item', 'Mark an item as returned', 'See items held for 90 days'];
      const ROW = { x: 30, y: 350, step: 200 };
      // The stories walk out one at a time, the nearest first, through the
      // lane between the story card (bottom 258) and the row (top 350).
      coat(story, body, {
        x: 600, y: 92, at: at(MANAGE, 'manage'), until: end(MANAGE), splitAt: at(MANAGE, 'split'), aside: 120,
        labels: ['Manage the lost-and-found box', ...STORIES], row: ROW,
        walks: [
          { wait: 0.35, via: [[470, 282], [30, 290]] },
          { wait: 1.2, via: [[640, 270], [230, 270]] },
          { wait: 0.05 },
        ],
        bumps: [at(MANAGE, 'logging'), at(MANAGE, 'marking'), at(MANAGE, 'listing')],
      });
      // Under the coat, clear of every story's walk, so it stays to the end.
      sticker(body, 'Stories in a trench coat', { x: 560, y: 472, variant: 'pink', iconName: 'stack', at: at(MANAGE, 'trench'), until: end(MANAGE) });
      // Drawn once the stories stand in their row: from the empty coat to them.
      wall.arrow(body, { from: [708, 366], to: [624, 378], at: at(MANAGE, 'still'), until: end(MANAGE) });
      wall.label(body, { x: 630, y: 310, text: 'Split', at: at(MANAGE, 'still'), until: end(MANAGE) });
      STORIES.forEach((_, i) => {
        const tag = wall.staged(body, 'ust-valuable', ROW.x + i * ROW.step + 6, ROW.y + 74);
        tag.append(icon('check'));
        el('span', null, tag, 'Still valuable');
        wall.show(tag, at(MANAGE, 'valuable') + i * 0.2, end(MANAGE), 'pop');
      });

      // Crumbs: each too small to be worth a card; combined into one story that still gives value.
      wall.label(body, { x: 24, y: 110, text: 'Crumbs', at: at(CRUMBS, 'crumb') });
      crumbPile(body, {
        crumbs: [
          { text: 'Correct the color', x: 255, y: 124, tilt: -3, at: at(CRUMBS, 'correct') },
          { text: 'Correct the category', x: 510, y: 124, tilt: 2, at: at(CRUMBS, 'crumb') + 0.2 },
          { text: 'Replace the photo', x: 265, y: 186, tilt: 2, at: at(CRUMBS, 'crumb') + 0.4 },
          { text: 'Change the drop-off desk', x: 540, y: 186, tilt: -2, at: at(CRUMBS, 'crumb') + 0.6 },
        ],
      });
      wall.note(body, { x: 704, y: 104, w: 216, text: 'The card takes longer than the code', at: at(CRUMBS, 'longer') });
      // The mirror of the Split arrow in the cue before.
      wall.arrow(body, { from: [480, 222], to: [480, 282], at: at(CRUMBS, 'combine') });
      wall.label(body, { x: 498, y: 232, text: 'Combine', at: at(CRUMBS, 'combine') });
      story.card(body, {
        x: 200, y: 294, w: 560, size: 'small', title: 'User story', at: at(CRUMBS, 'combine') + 0.3,
        role: 'desk worker', want: 'to edit a found item’s details', why: 'its owner can recognize it',
      }).node.classList.add('ust-card');
      wall.bracket(body, { x: 160, y: 432, w: 640, under: true, text: 'The smallest story that still gives a user value', at: at(CRUMBS, 'smallest') });
    }

    // ----------------------------------------------------------------
    // Testable: a clear pass or fail
    // ----------------------------------------------------------------

    function testable() {
      const PASS = 'testable/pass_fail';
      const VIBE = 'testable/vibe';
      const NUMBER = 'testable/number';
      const body = picture(PASS, NUMBER);
      letterHead(body, { letter: 'T', done: ['I', 'N', 'V', 'E', 'S'], first: PASS, name: 'testable', passAt: at(NUMBER, 'pass') + 0.4 });

      // Pass or fail: criteria written first pass one by one; a card with none ends in an argument.
      const criteriaAt = at(PASS, 'criteria');
      const tested = us.storyCard(body, 'alert', {
        x: 24, y: 104, w: 560, size: 'small', at: at(PASS, 'story'), until: end(PASS),
        gwtAt: [criteriaAt, criteriaAt + 0.3, criteriaAt + 0.6],
      });
      [0, 1, 2].forEach((i) => passMark(tested, i, at(PASS, 'pass') + i * 0.25));
      sticker(body, 'Written before the code', { x: 30, y: 394, variant: 'cyan', iconName: 'pencil', at: at(PASS, 'written'), until: end(PASS) });
      stamp(body, 'Done', { x: 436, y: 392, color: 'green', small: true, at: at(PASS, 'fail') + 0.3, until: end(PASS) });
      const untested = us.storyCard(body, 'alert', { x: 600, y: 104, w: 336, size: 'small', gwt: false, at: at(PASS, 'without'), until: end(PASS) });
      [tested, untested].forEach((card) => card.node.classList.add('ust-tidy'));
      wall.note(body, { x: 600, y: 356, w: 220, text: 'No criteria. Done? Who can say?', at: at(PASS, 'nobody'), until: end(PASS) });
      us.person(body, { who: 'owner', x: 862, y: 366, h: 158, flip: true, at: at(PASS, 'demo'), until: end(PASS) });
      story.speech(body, { x: 600, y: 438, w: 200, from: 'user', tail: 'right', text: 'That’s not what I meant', at: at(PASS, 'thats'), until: end(PASS) }).classList.add('ust-speech--to-corner');

      // Vibe: "quick and easy" means something different to everyone.
      const quick = us.storyCard(body, 'quick', {
        x: 24, y: 104, w: 560, gwt: false, at: at(VIBE, 'story'),
        fill: { role: at(VIBE, 'as'), want: at(VIBE, 'want'), why: at(VIBE, 'so') },
      });
      rowWords(wall, quick, 'I want', 'quick and easy', [
        { at: at(VIBE, 'quick2'), state: 'marked' },
        { at: at(NUMBER, 'vague'), state: 'struck' },
      ]);
      const leave = begin(NUMBER) + 0.4;
      [
        { who: 'owner', x: 120, text: '10 seconds', word: 'different' },
        { who: 'finder', x: 430, text: '2 minutes', word: 'to2' },
        { who: 'desk', x: 740, text: 'No typing at all', word: 'person' },
      ].forEach(({ who, x, text, word }) => {
        us.person(body, { who, x, y: 330, h: 190, at: at(VIBE, 'easy2'), until: leave });
        // The bubble's tail (36px in from its left edge) points down at the speaker's head.
        wall.speech(body, { x: x + 8, y: 262, text, small: true, at: at(VIBE, word), until: leave });
      });
      // "Therefore, nobody can check whether this story is done": the consequence, before the verdict.
      wall.note(body, { x: 650, y: 96, w: 210, text: 'Nobody can check it', at: at(VIBE, 'nobody'), until: leave });
      stamp(body, 'Can’t test a vibe', { x: 612, y: 174, small: true, at: at(VIBE, 'vibe'), until: at(NUMBER, 'vague') });

      // Number: three criteria with an outcome and a number: pass or fail.
      story.gwt(body, {
        x: 24, y: 300, w: 912, at: at(NUMBER, 'given') - 0.1,
        // Non-breaking hyphens keep "drop-off" and "first-time" whole on a narrow panel.
        steps: us.STORIES.quickGwt.map((text, i) => {
          const [key, ...words] = text.split(' ');
          return { key, text: words.join(' ').replace(/-/g, '\u2011'), at: at(NUMBER, ['given', 'when', 'then'][i]) };
        }),
      });
      stopwatch(us, wall, body, {
        x: 626, y: 104, w: 100, at: at(NUMBER, 'posted'), startAt: at(NUMBER, 'posted') + 0.2, stopAt: at(NUMBER, 'screen2'), seconds: 24,
        readout: { x: 750, y: 116 },
      });
      stamp(body, 'Pass', { x: 760, y: 196, color: 'green', small: true, at: at(NUMBER, 'pass') });
    }

    estimable();
    small();
    testable();
  };
})();

/*
 * The User Stories narration's own stage pieces (window.UserStoriesKit),
 * built on the wall kit (js/video-narration/wall-kit.js), whose materials it
 * re-exports, the story kit (js/song-video/story-kit.js), and the lesson's
 * illustrations (js/video-narration/user-stories-art.js). Styles:
 * css/video-narration-user-stories.css. The lesson's visual language:
 *
 *   a user story is an index card (storyCard), always written from STORIES,
 *     so the alert story reads the same every time it returns; its labels
 *     and title are enlarged to the stage's type rule;
 *   the three users are people (person): the student who lost an item, the
 *     student who found one, and the desk worker, each with a paper name tag
 *     on request; a gray figure stands for "a user"; team members stay
 *     wall-kit badges, never people;
 *   Reunite, the campus lost-and-found app, runs on a phone whose screen
 *     changes: the old search list, the alert, the dropdown of desks, the
 *     nearest-desk suggestion, and the report form;
 *   INVEST is the row of six lamps (lamps), in the same place in every INVEST
 *     scene: letters already taught show a check, the current one is lit;
 *   a story's scope is a dashed frame named on its top edge (scope), and its
 *     goal is a flag on a pole (goalFlag);
 *   a requirements contract is a locked binder (contract), crossed out
 *     (crossOut, which crosses out any piece);
 *   places are signposts and doors with their names on paper plates
 *     (signpost, door), and the drop-off desks are DESKS.
 *
 * Every builder takes stage pixels (x, y) and narration seconds (at, until),
 * schedules its own motion on the Timeline, and returns its node, or an
 * object with its node and methods, as the wall kit's builders do. Every
 * pose is a pure function of narration time. Paper pieces (cards, tags,
 * plates, the phone) are the same in both themes and carry their own
 * contrast; frames, poles, and crosses paint with the --vn-* theme tokens.
 */
(function () {
  'use strict';

  const { tween, fx, onFrame, EASE } = window.Timeline;
  const kit = window.SongKit;
  const { el, svg, place, icon } = kit;
  const wall = window.WallKit;
  const story = window.StoryKit;

  // ------------------------------------------------------------------
  // The lesson's words: one source for every card, tag, and phone screen
  // ------------------------------------------------------------------

  /** The lesson's story texts, as StoryKit.card takes them (role follows "As a", want "I want", why "so that"). */
  const STORIES = {
    alert: {
      role: 'student who lost an item',
      want: 'to get an alert when someone turns it in',
      why: 'I can get it back as soon as possible',
      gwt: ['Given I reported my ID as lost', 'When someone turns in a matching ID', 'Then within 1 minute I get an alert that names the pickup desk'],
    },
    search: { role: 'student who lost an item', want: 'to search the found items' },
    report: { role: 'student who found an item', want: 'to report it with a photo and a drop-off desk', why: 'its owner can get it back' },
    dropdown: { role: 'student who found an item', want: 'to pick the drop-off desk from a dropdown list', why: 'the owner knows where to pick it up' },
    developer: { role: 'developer', want: 'a script that fills the app with sample items', why: 'I can test faster' },
    proof: { role: 'desk worker', want: 'to check that someone claiming an item really owns it', why: 'it goes to the right person' },
    manage: { role: 'desk worker', want: 'to manage the lost-and-found box', why: 'nothing piles up' },
    quick: { role: 'student who found an item', want: 'reporting it to be quick and easy', why: 'I’m not late for class' },
    quickGwt: ['Given I am a first-time finder on the report screen', 'When I add a photo, a category, and a drop-off desk', 'Then my item is posted, under 30 seconds after I opened the screen'],
  };

  /** The three users' names, as their name tags print them. */
  const ROLES = { owner: 'Student who lost an item', finder: 'Student who found an item', desk: 'Desk worker' };

  /** The campus's drop-off desks, in the order the phone's dropdown lists them. */
  const DESKS = ['Library front desk', 'Gym front desk', 'Student union desk', 'Engineering office', 'Dining hall desk', 'Music building desk', 'Housing office',
    'Science library desk', 'Recreation center desk', 'Medical center desk', 'Art building office', 'Law library desk', 'Parking office', 'Campus safety desk'];

  /** The places the first scene's student passes through. */
  const PLACES = { dining: 'Dining hall', library: 'Library', exam: 'Exam' };

  /** The found items the old search lists, with the item icon each row shows. */
  const FOUND_ITEMS = [
    { kind: 'bottle', name: 'Water bottle' },
    { kind: 'umbrella', name: 'Umbrella' },
    { kind: 'keys', name: 'Keys' },
    { kind: 'earbuds', name: 'Earbuds case' },
  ];

  /**
   * Pieces that sit over or against artwork on purpose, which the stage's
   * gap check leaves out: people stand at the desk and beside the lost box,
   * the desk is scenery that people and boxes stand on, footprints lie under
   * people's feet, and the lens moves over the cards it examines.
   */
  const STAGE_SKIPPED = '.ust-art--person, .ust-art--desk, .ust-art--footprints, .ust-art--lens';

  // ------------------------------------------------------------------
  // Illustrations: placed, posed, and revealed on the timeline
  // ------------------------------------------------------------------

  /** Each illustration's viewBox width and height, until UserStoriesArt.SIZES says otherwise. */
  const ART_SIZES = {
    person: [120, 260], idCard: [160, 100], backpack: [140, 150], lostBox: [220, 170], desk: [300, 130],
    item: [48, 48], footprints: [90, 50], lens: [200, 200], gavel: [140, 120], reportCard: [110, 140],
    stopwatch: [120, 140], chain: [120, 40], binder: [150, 170], door: [110, 190], trash: [90, 120],
    signpost: [60, 150],
  };

  /** The viewBox size [w, h] of illustration `name`. */
  function artSize(name) {
    const size = window.UserStoriesArt?.SIZES?.[name] || ART_SIZES[name];
    if (!size) throw new Error(`UserStoriesKit has no illustration "${name}".`);
    return size;
  }

  /**
   * Draws illustration `name` into `box` (which the caller sizes) and returns
   * its root <svg>. Until the art module defines it, a dashed box with the
   * illustration's name stands in, so scenes can be laid out before the art
   * lands; its root is an empty <svg>, so poses and reveals still apply.
   */
  function drawArt(box, name, options, label = name) {
    const draw = window.UserStoriesArt?.[name];
    if (typeof draw === 'function') return draw(box, options);
    const [vw, vh] = artSize(name);
    const stand = el('div', 'ust-art-placeholder', box);
    // A placeholder too narrow for its name (about 12px a letter at 20px)
    // stays a plain dashed box rather than breaking the name mid-word.
    const room = parseFloat(box.style.width) || 0;
    const longest = Math.max(...String(label).split(' ').map((word) => word.length));
    if (room >= longest * 12 + 14) el('span', null, stand, label);
    return svg('svg', { class: 'ust-art-stand', viewBox: `0 0 ${vw} ${vh}`, 'aria-hidden': 'true' }, stand);
  }

  /** The classes a pose entry sets: `state` names is-<state> classes, `pose` names classes outright. */
  function poseClasses(entry) {
    if (entry.pose) return entry.pose.split(' ').filter(Boolean);
    return (entry.state || '').split(' ').filter(Boolean).map((name) => `is-${name}`);
  }

  /**
   * Keeps one pose on `root` at a time: poses = [{ at, state }] (or { at,
   * pose: 'is-a has-b' }). Before the first entry, the art's own classes stay.
   */
  function pose(root, poses) {
    const sorted = poses.map((entry) => ({ at: entry.at, classes: poseClasses(entry) })).sort((a, b) => a.at - b.at);
    const every = [...new Set(sorted.flatMap((entry) => entry.classes))];
    let shown = null;
    const update = (t) => {
      const entry = sorted.filter((each) => each.at <= t).pop() || null;
      if (entry === shown) return;
      if (entry) every.forEach((name) => root.classList.toggle(name, entry.classes.includes(name)));
      shown = entry;
    };
    update(-Infinity);
    onFrame(update);
  }

  /**
   * Illustration `name` (window.UserStoriesArt) at (x, y), `w` wide (or `h`
   * tall); the other side follows its viewBox. Options:
   *   options    passed to the art function ({ kind }, { open }, ...)
   *   how        entrance: 'fade' (default), 'pop', 'rise', 'slide', 'drop', 'none'
   *   poses      [{ at, state }]: switches is-<state> classes on the art's root
   *   reveal     [{ part, at, duration }]: keeps the parts with class `part` hidden until `at`
   *   moves      [{ part, at, duration, from: [dx, dy], to, rotate: [from, to] }]:
   *              slides a part from an offset to its place (or turns it about its CSS pivot)
   *   className  extra classes on the box
   * Returns { node, root }: the sized box and the art's root <svg>.
   */
  function art(parent, name, { x, y, w, h, options, at, until, how = 'fade', poses = [], reveal = [], moves = [], className = '', label } = {}) {
    const [vw, vh] = artSize(name);
    const width = w ?? (h * vw) / vh;
    const node = place(el('div', `ust-art ust-art--${name}${className ? ` ${className}` : ''} is-staged`, parent), x, y);
    node.style.width = `${width.toFixed(1)}px`;
    node.style.height = `${((width * vh) / vw).toFixed(1)}px`;
    const root = drawArt(node, name, options, label);
    if (poses.length) pose(root, poses);
    reveal.forEach(({ part, at: partAt, duration = 0.35 }) => {
      root.querySelectorAll(`.${part}`).forEach((piece) => {
        piece.classList.add('is-staged');
        fx.fadeIn(piece, partAt, duration);
      });
    });
    moves.forEach(({ part, at: moveAt, duration = 0.6, from = [0, 0], to = [0, 0], rotate, easing = EASE.inOut }) => {
      const frames = rotate
        ? [{ rotate: `${rotate[0]}deg` }, { rotate: `${rotate[1]}deg` }]
        : [{ translate: `${from[0]}px ${from[1]}px` }, { translate: `${to[0]}px ${to[1]}px` }];
      root.querySelectorAll(`.${part}`).forEach((piece) => tween(piece, frames, moveAt, duration, easing));
    });
    wall.show(node, at, until, how);
    return { node, root };
  }

  /** The figure's width for a height: people are drawn 120 by 260. */
  const personWidth = (h) => (h * artSize('person')[0]) / artSize('person')[1];

  /**
   * One of the cast, standing with its feet at y + h. `who`: owner, finder,
   * desk, or anyone. `pose` is the first pose (owner: pat, run, stand,
   * relieved; finder: stand, hurry; desk: stand, hold, shrug), and `poses`
   * = [{ at, state }] the later ones. `flip` mirrors the figure. `tag: true`
   * hangs the role's paper name tag under the feet (`tag: 'words'` writes
   * other words), centered on the figure, `tagW` wide (180 by default).
   * Returns { node, root, tag }.
   */
  function person(parent, { who, x, y, h = 230, pose: first = 'stand', poses = [], at, until, how = 'fade', flip = false, tag, tagW = 180, tagAt }) {
    const w = personWidth(h);
    const figure = art(parent, 'person', {
      x, y, h, at, until, how,
      options: { who, pose: first },
      poses: [{ at: -Infinity, state: first }, ...poses],
      className: `ust-person ust-person--${who}${flip ? ' is-flipped' : ''}`,
      label: `${who} (${first})`,
    });
    let label;
    if (tag) {
      const text = typeof tag === 'string' ? tag : ROLES[who] || 'A user';
      label = place(el('div', `ust-tag ust-tag--${who} is-staged`, parent, text), x + w / 2 - tagW / 2, y + h + 8);
      label.style.width = `${tagW}px`;
      wall.show(label, tagAt ?? at + 0.15, until, 'rise');
    }
    return { node: figure.node, root: figure.root, tag: label };
  }

  // ------------------------------------------------------------------
  // Story cards from STORIES
  // ------------------------------------------------------------------

  /**
   * StoryKit.card filled from STORIES[key]. Options pass through (x, y, w,
   * size: 'small' | 'normal' | 'big', at, until, fill, gwtAt, title, tilt);
   * `lines` lists which of role / want / why to show (all by default);
   * `gwt: false` leaves the criteria off, and `gwt: [...]` writes other
   * criteria (a draft). `role`, `want`, `why` override a line's words for a
   * draft ("As a user"). Returns the story kit's card object (node,
   * highlight, strike, rewrite, stamp, check, disguise) with two changes:
   * `strike` dims the struck words with a state class that keeps 4.5:1, and
   * `stamp` lands below the card's words (place: 'below', the default) or,
   * with place: 'center', across the card as the story kit draws it. It adds
   * `addRow({ label, text, at })`, a line written onto the card under its
   * last line ("Depends on: Report a found item"), which returns the row.
   */
  function storyCard(parent, key, options = {}) {
    const source = STORIES[key];
    if (!source || Array.isArray(source)) throw new Error(`STORIES has no story "${key}".`);
    const { lines = ['role', 'want', 'why'], gwt, ...rest } = options;
    const texts = {};
    for (const slot of ['role', 'want', 'why']) {
      const text = options[slot] ?? source[slot];
      if (lines.includes(slot) && text !== undefined) texts[slot] = text;
    }
    const criteria = gwt === false ? [] : gwt || source.gwt || [];
    const card = story.card(parent, { ...rest, role: texts.role, want: texts.want, why: texts.why, gwt: criteria });
    card.node.classList.add('ust-card');
    const body = card.node.querySelector('.us-card-body');
    const storyStrike = card.strike.bind(card);
    card.strike = (rowKey, time) => {
      // The story kit fades struck words to 45% ink (below 4.5:1); they stay
      // readable here, in a gray ink that keeps 5.5:1 on the card's paper.
      const line = storyStrike(rowKey, time);
      tween(line.parentElement, { color: '#5d6478' }, time, 0.3);
      return line;
    };
    const storyStamp = card.stamp.bind(card);
    card.stamp = (text, { place: where = 'below', ...stampOptions }) => {
      const mark = storyStamp(text, stampOptions);
      if (where === 'below') mark.classList.add('ust-card-stamp--below');
      return mark;
    };
    card.addRow = ({ label, text, at: rowAt }) => {
      const row = el('div', 'us-card-row ust-card-row--added');
      if (label) el('span', 'us-card-label', row, label);
      const words = el('span', 'us-card-value', row, '');
      body.insertBefore(row, body.querySelector('.us-card-row--heading'));
      row.classList.add('is-staged');
      fx.rise(row, rowAt, { distance: 8, duration: 0.3 });
      kit.typewriter(words, text, rowAt + 0.1, 34);
      return row;
    };
    return card;
  }

  // ------------------------------------------------------------------
  // Crossing out
  // ------------------------------------------------------------------

  /**
   * Crosses out `node` at `at`: two red strokes over it, with its contents
   * dimmed (to 70%, so dimmed words keep 4.5:1). Works on a card, a tag, an
   * illustration's box, or a contract. Returns the cross.
   */
  function crossOut(node, at) {
    const contents = [...node.children];
    const cross = el('div', 'ust-cross', node);
    const art = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, cross);
    // Each stroke is the red ink over a casing in the wall's color, so it
    // reads over paper, artwork, and the wall in both themes.
    const strokes = [0, 1].map((i) => ['ust-cross-casing', 'ust-cross-ink'].map((part) => {
      const stroke = svg('path', { class: part, pathLength: 1 }, art);
      tween(stroke, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], at + i * 0.18, 0.25, EASE.out);
      return stroke;
    }));
    // The strokes run corner to corner in the piece's own pixels, so they
    // keep their width on a piece of any shape. The piece is measured once,
    // when the cross first shows (its size is settled by then).
    let measured = false;
    onFrame((t) => {
      if (measured || t < at) return;
      const w = node.offsetWidth;
      const h = node.offsetHeight;
      if (!w || !h) return;
      measured = true;
      const pad = 8;
      art.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const lines = [`M${pad} ${pad}L${w - pad} ${h - pad}`, `M${w - pad} ${pad}L${pad} ${h - pad}`];
      strokes.forEach((pair, i) => pair.forEach((stroke) => stroke.setAttribute('d', lines[i])));
    });
    contents.forEach((child) => tween(child, { opacity: 0.7 }, at, 0.3));
    wall.track(node, 'is-', [{ at, state: 'crossed' }]);
    return cross;
  }

  // ------------------------------------------------------------------
  // Reunite on a phone
  // ------------------------------------------------------------------

  /**
   * The Reunite app on a phone, 290 by 440 (times `scale`, which must stay
   * at least 1 for the type rule). Returns { node, screen, search, alert,
   * dropdown, suggest, report, clear }: each method shows its screen from
   * its `at` on, in place of the screen before, and returns that screen.
   */
  function phone(parent, { x, y, scale = 1, at, until, how = 'rise' }) {
    const node = place(el('div', 'ust-phone is-staged', parent), x, y);
    if (scale !== 1) node.style.scale = String(scale);
    const screen = el('div', 'ust-phone-screen', node);
    const head = el('div', 'ust-phone-head', screen);
    el('span', 'ust-phone-mark', head).append(icon('link'));
    el('b', null, head, 'Reunite');
    const views = [];
    onFrame((t) => {
      const current = views.filter((view) => view.at <= t).pop();
      views.forEach((view) => view.node.classList.toggle('is-current', view === current));
    });
    const view = (name, viewAt) => {
      const node = el('div', `ust-phone-view ust-phone-view--${name}`, screen);
      views.push({ at: viewAt, node });
      views.sort((a, b) => a.at - b.at);
      return node;
    };
    if (how === 'rise') fx.rise(node, at, { distance: 26, duration: 0.45 });
    else wall.show(node, at, undefined, how);
    if (until !== undefined) fx.fadeOut(node, until - 0.3, 0.3);

    return {
      node,
      screen,
      /**
       * The old search: a search box (its `query` typed in from `typeAt`),
       * the count, and found items as rows ({ kind, name }, FOUND_ITEMS by
       * default; at most four). `results` = [{ at, none }] switches the rows
       * to "No results" (none: true) and back.
       */
      search({ at: viewAt, query = '', typeAt = viewAt + 0.4, count = '200 found items', items = FOUND_ITEMS, results = [] }) {
        const screenNode = view('search', viewAt);
        const box = el('div', 'ust-phone-searchbox', screenNode);
        box.append(icon('search'));
        el('span', 'ust-phone-hint', box, 'Search found items');
        const typed = el('span', 'ust-phone-query', box, '');
        if (query) {
          kit.typewriter(typed, query, typeAt, 14);
          wall.track(box, 'is-', [{ at: typeAt, state: 'typed' }]);
        }
        el('p', 'ust-phone-count', screenNode, count);
        const list = el('div', 'ust-phone-list', screenNode);
        items.slice(0, 4).forEach(({ kind, name }) => {
          const row = el('div', 'ust-phone-row', list);
          const picture = el('span', 'ust-phone-row-art', row);
          drawArt(picture, 'item', { kind });
          el('span', null, row, name);
        });
        el('p', 'ust-phone-none', list, 'No results');
        wall.track(list, 'is-', results.map(({ at: resultAt, none = true }) => ({ at: resultAt, state: none ? 'none' : 'found' })));
        return screenNode;
      },
      /** A notification: its `title`, then its `detail` (from `detailAt`, or never when left out). */
      alert({ at: viewAt, title, detail, detailAt = viewAt + 0.6, when = 'now' }) {
        const screenNode = view('alert', viewAt);
        const card = el('div', 'ust-phone-alert is-staged', screenNode);
        const top = el('div', 'ust-phone-alert-top', card);
        el('span', 'ust-phone-mark ust-phone-mark--small', top).append(icon('link'));
        el('span', null, top, 'Reunite');
        el('span', 'ust-phone-alert-when', top, when);
        el('b', 'ust-phone-alert-title', card, title);
        if (detail) {
          const words = el('p', 'ust-phone-alert-detail is-staged', card, detail);
          fx.rise(words, detailAt, { distance: 8, duration: 0.3 });
        }
        fx.slideIn(card, viewAt + 0.1, { dx: 0, dy: -24, duration: 0.4 });
        return screenNode;
      },
      /**
       * A field `label` with a closed dropdown that opens at `openAt` into a
       * long list: the first five `options` (DESKS by default) and a last
       * row naming how many more there are.
       */
      dropdown({ at: viewAt, openAt, label = 'Drop-off desk', options = DESKS, shown = 5 }) {
        const screenNode = view('dropdown', viewAt);
        el('p', 'ust-phone-label', screenNode, label);
        const field = el('div', 'ust-phone-field', screenNode);
        el('span', null, field, 'Choose a desk');
        field.append(icon('arrowDown'));
        const list = el('div', 'ust-phone-options is-staged', screenNode);
        options.slice(0, shown).forEach((option) => el('div', 'ust-phone-option', list, option));
        const more = options.length - shown;
        if (more > 0) el('div', 'ust-phone-option ust-phone-option--more', list, `${more} more desks`);
        if (openAt !== undefined) {
          tween(list, [{ opacity: 0, translate: '0 -10px' }, { opacity: 1, translate: '0 0' }], openAt, 0.3);
          wall.track(field, 'is-', [{ at: openAt, state: 'open' }]);
        }
        return screenNode;
      },
      /** "Nearest desk" and the desk's name, with one Confirm button that reads Confirmed from `confirmAt`. */
      suggest({ at: viewAt, desk = DESKS[0], confirmAt }) {
        const screenNode = view('suggest', viewAt);
        el('p', 'ust-phone-label', screenNode, 'Nearest desk');
        const place = el('div', 'ust-phone-place is-staged', screenNode);
        place.append(icon('pin'));
        el('b', null, place, desk);
        fx.rise(place, viewAt + 0.2, { distance: 10, duration: 0.35 });
        const button = el('div', 'ust-phone-button is-staged', screenNode);
        button.append(icon('check'));
        const words = el('span', null, button, 'Confirm');
        fx.rise(button, viewAt + 0.4, { distance: 10, duration: 0.35 });
        if (confirmAt !== undefined) {
          wall.track(button, 'is-', [{ at: confirmAt, state: 'pressed', words: 'Confirmed' }], words);
          fx.bump(button, confirmAt, -0.06);
        }
        return screenNode;
      },
      /**
       * The report form: `fields` = [{ label, at }] each filled (checked) at
       * its time (Photo, Category, Drop-off desk by default), then a Post
       * button that reads Posted from `postedAt`.
       */
      report({ at: viewAt, title = 'Report a found item', fields, postedAt }) {
        const screenNode = view('report', viewAt);
        el('p', 'ust-phone-form-title', screenNode, title);
        const rows = fields || ['Photo', 'Category', 'Drop-off desk'].map((label, i) => ({ label, at: viewAt + 0.5 + i * 0.5 }));
        rows.forEach(({ label, at: fieldAt }) => {
          const row = el('div', 'ust-phone-input', screenNode);
          el('span', null, row, label);
          const box = el('span', 'ust-phone-input-box', row);
          box.append(icon('check'));
          if (fieldAt !== undefined) wall.track(row, 'is-', [{ at: fieldAt, state: 'filled' }]);
        });
        const button = el('div', 'ust-phone-button', screenNode);
        button.append(icon('check'));
        const words = el('span', null, button, 'Post');
        if (postedAt !== undefined) {
          wall.track(button, 'is-', [{ at: postedAt, state: 'pressed', words: 'Posted' }], words);
          fx.bump(button, postedAt, 0.08);
        }
        return screenNode;
      },
      /** An empty screen (only the app's header) from `at` on. */
      clear({ at: viewAt }) {
        return view('clear', viewAt);
      },
    };
  }

  // ------------------------------------------------------------------
  // INVEST: the six lamps
  // ------------------------------------------------------------------

  const letterIndex = (letter) => (typeof letter === 'number' ? letter : story.LETTERS.findIndex((entry) => entry.letter === letter));

  /**
   * The INVEST lamps (StoryKit.scanner), 398 by 65, in the same place in
   * every INVEST scene (top right, beside the scene's heading). Letters in
   * `done` (['I', 'N']) show a check from the start; `current` lights at
   * `currentAt` (default `at`), may show a cross from `failAt` or a warning
   * from `warnAt`, and shows a check from `passAt`. `terms: true` draws the
   * wide row (894 by 116) with each letter's name under it, revealed at
   * `termsAt` (one time, or one per letter); place it yourself. Returns the
   * scanner object: { node, lamps, light(i, at, state) }, state 'on',
   * 'pass', 'fail', 'warn', or 'off'.
   */
  function lamps(parent, { x = 548, y = 6, at, until, done = [], current, currentAt = at, passAt, failAt, warnAt, terms = false, termsAt }) {
    const scanner = story.scanner(parent, { x, y, at, until, compact: true, terms });
    scanner.node.classList.add('ust-lamps', terms ? 'ust-lamps--terms' : 'ust-lamps--row');
    // A warning is a third badge beside the story kit's check and cross.
    scanner.lamps.forEach((lamp) => lamp.querySelector('.us-lamp-badge').append(icon('warning', 'us-lamp-warn')));
    if (terms && termsAt !== undefined) {
      scanner.lamps.forEach((lamp, i) => {
        const term = lamp.querySelector('.us-lamp-term');
        term.classList.add('is-staged');
        fx.rise(term, Array.isArray(termsAt) ? termsAt[i] : termsAt, { distance: 8, duration: 0.3 });
      });
    }
    // Earlier letters are already checked as the row arrives (before it is visible).
    done.forEach((letter) => scanner.light(letterIndex(letter), at - 1, 'pass'));
    if (current !== undefined) {
      const i = letterIndex(current);
      scanner.light(i, currentAt, 'on');
      if (failAt !== undefined) scanner.light(i, failAt, 'fail');
      if (warnAt !== undefined) scanner.light(i, warnAt, 'warn');
      if (passAt !== undefined) scanner.light(i, passAt, 'pass');
    }
    return scanner;
  }

  /**
   * The six INVEST criteria in the lesson's words: one short line each, the
   * same in a letter's own scene and in the recap.
   */
  const CRITERIA = [
    { letter: 'I', name: 'Independent', line: 'Built in any order' },
    { letter: 'N', name: 'Negotiable', line: 'The need, not the design' },
    { letter: 'V', name: 'Valuable', line: 'Helps a user by itself' },
    { letter: 'E', name: 'Estimable', line: 'The team can size it' },
    { letter: 'S', name: 'Small', line: 'Fits in a sprint, still valuable' },
    { letter: 'T', name: 'Testable', line: 'A clear pass or fail' },
  ];

  /**
   * A criterion's definition: its letter on a tile, its name, and its one
   * line (CRITERIA), on a panel `w` wide and 71 tall. By default it sits top
   * left, beside the lamps, where it heads every picture of a letter's
   * scene. `checkAt` adds a check at its right edge (the recap). Returns
   * the node.
   */
  function criterion(parent, { letter, x = 24, y = 3, w = 500, at, until, checkAt }) {
    const entry = CRITERIA[letterIndex(letter)];
    const node = place(el('div', 'ust-criterion is-staged', parent), x, y);
    node.style.width = `${w}px`;
    el('span', 'ust-criterion-letter', node, entry.letter);
    const words = el('span', 'ust-criterion-words', node);
    el('b', 'ust-criterion-name', words, entry.name);
    el('span', 'ust-criterion-line', words, entry.line);
    if (checkAt !== undefined) {
      const check = el('span', 'ust-criterion-check is-staged', node);
      check.append(icon('check'));
      fx.pop(check, checkAt, { from: 0.3 });
    }
    fx.rise(node, at, { distance: 16, duration: 0.4 });
    if (until !== undefined) fx.fadeOut(node, until);
    return node;
  }

  // ------------------------------------------------------------------
  // Scope, goal, contract, and places
  // ------------------------------------------------------------------

  /**
   * The story's scope: a dashed frame, `w` by `h`, named on its top edge (in a
   * gap of the edge, so no line runs behind the words). It is put behind
   * everything already in `parent`, so it never covers the pieces it frames.
   * `growTo` = { w, h, at } stretches it later. Returns the frame.
   */
  function scope(parent, { x, y, w, h, label = 'Scope of this story', at, until, growTo }) {
    const node = place(el('div', 'ust-scope is-staged'), x, y);
    parent.prepend(node);
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    const edge = el('div', 'ust-scope-edge', node);
    el('span', 'ust-scope-label', edge, label);
    fx.fadeIn(node, at, 0.4);
    if (growTo) {
      tween(node, [{ width: `${w}px`, height: `${h}px` }, { width: `${growTo.w ?? w}px`, height: `${growTo.h ?? h}px` }], growTo.at, 0.8, EASE.inOut);
    }
    if (until !== undefined) fx.fadeOut(node, until - 0.3, 0.3);
    return node;
  }

  /**
   * The goal: a flag on a pole, the pole's top-left at (x, y) and `pole`
   * tall (150), with its word on a gold cloth at most `w` wide (220) that is
   * hoisted at `at`. Returns the cloth (the pole hangs from it).
   */
  function goalFlag(parent, { x, y, text = 'Goal', w = 220, pole = 150, at, until }) {
    const cloth = place(el('div', 'ust-goal is-staged', parent), x + 10, y + 6);
    cloth.style.maxWidth = `${w}px`;
    const stick = el('span', 'ust-goal-pole', cloth);
    stick.style.height = `${pole}px`;
    el('span', 'ust-goal-tip', cloth);
    el('span', 'ust-goal-words', cloth, text);
    tween(cloth, [{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }], at, 0.5, EASE.out);
    if (until !== undefined) fx.fadeOut(cloth, until - 0.3, 0.3);
    return cloth;
  }

  /**
   * A requirements contract: the locked binder, `w` wide (150), with its
   * `label` on a paper plate under it, crossed out at `crossedAt`. Returns
   * the piece.
   */
  function contract(parent, { x, y, w = 150, label = 'Contract', at, until, crossedAt, how = 'pop' }) {
    const node = place(el('div', 'ust-contract is-staged', parent), x, y);
    node.style.width = `${w}px`;
    const [vw, vh] = artSize('binder');
    const box = el('div', 'ust-contract-art', node);
    box.style.width = `${w}px`;
    box.style.height = `${((w * vh) / vw).toFixed(1)}px`;
    drawArt(box, 'binder');
    el('div', 'ust-plate', node, label);
    wall.show(node, at, until, how);
    if (crossedAt !== undefined) crossOut(node, crossedAt);
    return node;
  }

  /**
   * A place's sign: the signpost, `w` wide (80, 200 tall), with its `text`
   * on a paper plate over the board. Returns the piece.
   */
  function signpost(parent, { x, y, w = 80, text, at, until, how = 'fade' }) {
    const node = place(el('div', 'ust-sign is-staged', parent), x, y);
    const [vw, vh] = artSize('signpost');
    node.style.width = `${w}px`;
    node.style.height = `${((w * vh) / vw).toFixed(1)}px`;
    drawArt(node, 'signpost');
    el('div', 'ust-plate ust-sign-plate', node, text);
    wall.show(node, at, until, how);
    return node;
  }

  /** A door, `w` wide (110), with its `sign` on a paper plate above the frame. Returns the piece. */
  function door(parent, { x, y, w = 110, sign, at, until, how = 'fade' }) {
    const node = place(el('div', 'ust-door is-staged', parent), x, y);
    const [vw, vh] = artSize('door');
    node.style.width = `${w}px`;
    node.style.height = `${((w * vh) / vw).toFixed(1)}px`;
    drawArt(node, 'door');
    if (sign) el('div', 'ust-plate ust-door-plate', node, sign);
    wall.show(node, at, until, how);
    return node;
  }

  window.UserStoriesKit = {
    ...wall,
    STORIES, ROLES, CRITERIA, DESKS, PLACES, FOUND_ITEMS, STAGE_SKIPPED, ART_SIZES,
    artSize, art, pose, person, personWidth, storyCard, crossOut, phone, lamps, criterion, scope, goalFlag, contract,
    signpost, door,
  };
})();

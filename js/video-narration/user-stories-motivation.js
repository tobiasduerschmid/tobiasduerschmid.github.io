/*
 * Pictures of the lesson's first part, Motivation (choreography entry:
 * js/video-narration/user-stories.js; styles:
 * css/video-narration-user-stories-motivation.css). Two scenes:
 *
 *   intro  the viewer sits in the user's seat: a lost student ID forty
 *          minutes before a midterm, a search that finds nothing twice, the
 *          ID sitting at the library desk all along, and the thesis: the
 *          feature was built right, but it was not the right feature; then
 *          the "You" badge changes seats to the team, and the lesson's
 *          three parts are previewed.
 *   why    why teams write user stories: a feature list leaves out who and
 *          why, so everyone guesses; a user story is a small, informal card
 *          from the user's point of view (the index card is the hero); the
 *          card is a promise to talk, not a contract; and the three benefits.
 *
 * The small pieces below exist only in this part (a numbered feature list,
 * a timeline of marks, a blank index card, a dashed trail, thought bubbles,
 * and a stack of mini story cards that reorders). They use the `ust-` prefix
 * and are painted in the stylesheet; JavaScript sets only positions, sizes,
 * and times.
 */
(function () {
  'use strict';

  const { tween, fx, EASE } = window.Timeline;
  const { el, svg, place, icon } = window.SongKit;

  /** The old requirements, as the team wrote them: a numbered feature list. */
  const FEATURES = [
    { n: 5, text: 'Login' },
    { n: 6, text: 'Photo upload' },
    { n: 7, text: 'Item search' },
  ];
  /** The lesson's three parts, named as the rest of the lesson names them. */
  const PARTS = [
    { title: 'Motivation', text: 'Why teams use user stories', iconName: 'card' },
    { title: 'Anatomy', text: 'The parts of a story', iconName: 'user' },
    { title: 'INVEST', text: 'Six criteria: is it ready?', iconName: 'question' },
  ];

  /** Room kept free of the timeline's rule on each side of a mark's dot (its radius is 11). */
  const DOT_CLEAR = 20;

  // ------------------------------------------------------------------
  // Pieces only this part draws
  // ------------------------------------------------------------------

  /**
   * A paper feature list: a title and numbered lines ({ n, text, at }), each
   * rising in at its time (the list's `at` by default). `size: 'big'` sets
   * it at 24px words. Returns { node, row(n), mark(n, at), check(n, at) }:
   * `mark` underlays a line with the highlighter, `check` adds a green check
   * after its words.
   */
  function featureList(parent, { x, y, w, title = 'Feature list', lines, at, size = 'normal' }) {
    const node = place(el('div', `ust-features ust-features--${size} is-staged`, parent), x, y);
    node.style.width = `${w}px`;
    el('p', 'ust-features-title', node, title);
    const rows = new Map();
    lines.forEach(({ n, text, at: lineAt = at }) => {
      const row = el('div', 'ust-features-row is-staged', node);
      el('span', 'ust-features-number', row, String(n));
      el('span', 'ust-features-text', row, text);
      fx.rise(row, lineAt, { distance: 8, duration: 0.3 });
      rows.set(n, row);
    });
    fx.rise(node, at, { distance: 16, duration: 0.4 });
    return {
      node,
      row: (n) => rows.get(n),
      mark(n, markAt) {
        window.WallKit.track(rows.get(n), 'is-', [{ at: markAt, state: 'marked' }]);
      },
      check(n, checkAt) {
        const tick = el('span', 'ust-features-check is-staged', rows.get(n));
        tick.append(icon('check'));
        fx.pop(tick, checkAt, { from: 0.3 });
      },
    };
  }

  /**
   * A timeline: a rule `w` long from (x, y) and marks on it, marks = [{ dx,
   * time, text, at, tone }], each a dot at dx with its time and event in a
   * label centered under it. `tone: 'found'` paints the dot and time green.
   * Returns the mark labels.
   */
  function timeline(parent, { x, y, w, marks, at }) {
    // The rule runs in segments between the dots, so no dot sits on a line.
    const stops = [0, ...marks.map((mark) => mark.dx), w];
    stops.slice(1).forEach((stop, i) => {
      const from = i === 0 ? stops[0] : stops[i] + DOT_CLEAR;
      const to = i === stops.length - 2 ? stop : stop - DOT_CLEAR;
      const rule = place(el('div', 'ust-timeline is-staged', parent), x + from, y);
      rule.style.width = `${to - from}px`;
      tween(rule, [{ opacity: 0, scale: '0 1' }, { opacity: 1, scale: '1 1' }], at + i * 0.12, 0.4, EASE.out);
    });
    return marks.map(({ dx, time, text, at: markAt, tone }) => {
      const dot = place(el('div', `ust-timeline-dot${tone ? ` ust-timeline-dot--${tone}` : ''} is-staged`, parent), x + dx, y);
      fx.pop(dot, markAt, { from: 0.2 });
      // The rise moves the anchor; the label inside it is centered under the dot.
      const anchor = place(el('div', 'ust-timeline-anchor is-staged', parent), x + dx, y + 22);
      const label = el('div', `ust-timeline-mark${tone ? ` ust-timeline-mark--${tone}` : ''}`, anchor);
      el('b', null, label, time);
      el('span', null, label, text);
      fx.rise(anchor, markAt + 0.1, { distance: 8, duration: 0.3 });
      return label;
    });
  }

  /**
   * An index card with its title and `lines` empty ruled lines: the story
   * card before anything is written on it, drawn with the story kit's card
   * paper at a larger pitch (`big`) or the stage's normal one.
   */
  function blankCard(parent, { x, y, w, lines = 3, big = false, at, until }) {
    const node = place(el('div', `us-card ust-card ust-blank-card${big ? ' ust-blank-card--big' : ''} is-staged`, parent), x, y);
    node.style.width = `${w}px`;
    const head = el('div', 'us-card-head', node);
    el('span', 'us-card-pin', head);
    el('span', 'us-card-title', head, 'User story');
    const lined = el('div', 'us-card-body', node);
    for (let i = 0; i < lines; i += 1) el('div', 'us-card-row', lined, '\u00a0');
    fx.pop(node, at, { from: 0.7 });
    if (until !== undefined) fx.popOut(node, until);
    return node;
  }

  /**
   * A dashed trail on the ground, from its left end to its right end, that
   * unrolls from the left at `at`: the way the student walked. (x, y) is the
   * top-left of a box `w` by `h`; the trail waves through it.
   */
  function trail(parent, { x, y, w, h, at }) {
    const node = place(el('div', 'ust-trail is-staged', parent), x, y);
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    const drawing = svg('svg', { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, node);
    const mid = h / 2;
    svg('path', { d: `M4 ${mid}C${w * 0.25} ${h - 6} ${w * 0.4} 6 ${w * 0.55} ${mid}S${w * 0.85} ${h - 8} ${w - 4} ${mid}` }, drawing);
    tween(node, [{ opacity: 1, scale: '0 1' }, { opacity: 1, scale: '1 1' }], at, 1.1, EASE.inOut);
    return node;
  }

  /**
   * A thought bubble: an icon and a few words, with two small puffs trailing
   * down to the thinker below its left end.
   */
  function thought(parent, { x, y, text, iconName, at }) {
    const node = place(el('div', 'ust-thought is-staged', parent), x, y);
    node.append(icon(iconName));
    el('span', null, node, text);
    fx.pop(node, at, { from: 0.5 });
    return node;
  }

  /**
   * A paper chip naming one property of the card, led by an icon. Returns
   * the chip (a wall-kit card, so it measures like one).
   */
  function chip(wall, parent, { x, y, w, text, iconName, at }) {
    const node = wall.card(parent, { x, y, w, text, at });
    node.classList.add('ust-chip');
    node.prepend(icon(iconName));
    return node;
  }

  /**
   * A stack of mini story cards that can be reordered: `cards` = [{ text,
   * iconName, at }] (a card's `at` defaults to the stack's), `slots` the y of
   * each place from the top, and `moves` = [{ at, order }] the cards standing
   * in each slot (indices into `cards`) from `at` on; the first move's `at`
   * is -Infinity. In a move, a card left out of the order slides out to the
   * right and fades; a card that rises past one that sinks steps out to the
   * right (by `aside` px) on its way, so no two cards ever cross; the others
   * slide straight, after a dropped card has left.
   */
  function storyStack(story, parent, { x, slots, cards, moves, at, aside = 230 }) {
    const nodes = cards.map(({ text, iconName, at: cardAt = at }, i) => {
      // A card arrives in the slot the order in force at its arrival gives it.
      const order = moves.filter((move) => move.at <= cardAt).pop().order;
      const home = slots[order.indexOf(i)];
      return { node: story.miniCard(parent, { x, y: home, text, iconName, at: cardAt }), home, cardAt, slot: order.indexOf(i) };
    });
    moves.forEach(({ at: moveAt, order }) => {
      const present = nodes.filter((card) => card.cardAt < moveAt && card.slot >= 0);
      const next = new Map(present.map((card) => [card, order.indexOf(nodes.indexOf(card))]));
      const drops = present.some((card) => next.get(card) < 0);
      const sinks = present.some((card) => next.get(card) > card.slot);
      present.forEach((card) => {
        const slot = next.get(card);
        const y = slot < 0 ? 0 : slots[slot] - card.home;
        if (slot < 0) {
          tween(card.node, { opacity: 0, translate: `${aside}px ${slots[card.slot] - card.home}px` }, moveAt, 0.5, EASE.in);
        } else if (slot < card.slot && sinks) {
          const from = slots[card.slot] - card.home;
          tween(card.node, [
            { translate: `0 ${from}px` },
            { translate: `${aside}px ${from}px`, offset: 0.3 },
            { translate: `${aside}px ${y}px`, offset: 0.7 },
            { translate: `0 ${y}px` },
          ], moveAt, 1.1, EASE.inOut);
        } else if (slot !== card.slot) {
          tween(card.node, [{ translate: `0 ${slots[card.slot] - card.home}px` }, { translate: `0 ${y}px` }], moveAt + (drops ? 0.35 : 0.4), drops ? 0.5 : 0.4, EASE.inOut);
        }
        card.slot = slot;
      });
    });
    return nodes.map((card) => card.node);
  }

  // ------------------------------------------------------------------
  // The pictures
  // ------------------------------------------------------------------

  window.UserStoriesScenes = window.UserStoriesScenes || {};
  window.UserStoriesScenes.motivation = function motivation(stage) {
    const { wall, story, us, at, begin, picture, sticker, stamp, heading } = stage;

    // intro/lost: 9:20, the midterm at 10:00, an empty pocket and an empty
    // backpack, and the ID lying somewhere on the way from the dining hall.
    {
      const cue = 'intro/lost';
      const body = picture(cue);
      // The first sentence says what the opening story is for; its words stand alone until the story starts.
      heading(body, 'The problem that user stories solve', { x: 150, y: 220, w: 760, at: begin(cue) + 0.4, until: at(cue, 'imagine') });
      sticker(body, '9:20', { x: 40, y: 30, at: at(cue, 'nine'), variant: 'gold', iconName: 'timer' });
      wall.note(body, { x: 44, y: 100, w: 220, text: 'Midterm at 10:00: bring your student ID', at: at(cue, 'midterm') });
      // The story starts at "Imagine": the sentence before it names the lesson's problem.
      us.person(body, { who: 'owner', x: 380, y: 26, h: 320, pose: 'pat', at: at(cue, 'imagine') });
      sticker(body, 'Nothing', { x: 236, y: 214, at: at(cue, 'pocket') + 0.4, variant: 'white' });
      us.art(body, 'backpack', { x: 560, y: 206, w: 140, options: { open: true }, at: at(cue, 'backpack'), how: 'pop' });
      sticker(body, 'Nothing', { x: 716, y: 236, at: at(cue, 'backpack') + 0.5, variant: 'white' });
      us.signpost(body, { x: 44, y: 318, text: us.PLACES.dining, at: at(cue, 'dining') });
      us.signpost(body, { x: 836, y: 318, text: us.PLACES.library, at: at(cue, 'library') });
      trail(body, { x: 128, y: 452, w: 704, h: 60, at: at(cue, 'somewhere') });
      us.art(body, 'idCard', { x: 520, y: 430, w: 104, at: at(cue, 'gone'), how: 'drop' });
      sticker(body, 'Lost', { x: 640, y: 436, at: at(cue, 'lost'), variant: 'red' });
    }

    // intro/search: the phone is the subject. The query types in, No results;
    // five minutes later, still No results; the student runs to the exam.
    {
      const cue = 'intro/search';
      const body = picture(cue);
      const app = us.phone(body, { x: 330, y: 26, scale: 1.1, at: at(cue, 'campus') });
      app.clear({ at: at(cue, 'campus') });
      const screen = app.search({
        at: at(cue, 'search'),
        query: 'Student ID',
        typeAt: at(cue, 'search2') + 0.2,
        results: [{ at: at(cue, 'results'), none: true }],
      });
      // The second search, five minutes later: the box answers again, with the same nothing.
      fx.bump(screen.querySelector('.ust-phone-searchbox'), at(cue, 'later'), 0.06);
      sticker(body, '9:21', { x: 40, y: 150, at: at(cue, 'search2'), variant: 'gold', iconName: 'timer' });
      wall.skill(body, { x: 182, y: 156, text: 'No results', tone: 'none', at: at(cue, 'results') });
      sticker(body, '9:26', { x: 40, y: 240, at: at(cue, 'five'), variant: 'gold', iconName: 'timer' });
      wall.skill(body, { x: 182, y: 246, text: 'No results', tone: 'none', at: at(cue, 'still') });
      const runner = us.person(body, { who: 'owner', x: 672, y: 270, h: 230, pose: 'stand', poses: [{ at: at(cue, 'run'), state: 'run' }], at: at(cue, 'you') });
      fx.moveTo(runner.node, at(cue, 'run'), 28, 0, 1.0, EASE.out);
      us.door(body, { x: 830, y: 300, w: 100, sign: us.PLACES.exam, at: at(cue, 'run') - 0.3 });
    }

    // intro/twist: the timeline of the morning, the ID at the library desk,
    // the requirement that was met, and the lesson's thesis in two stamps.
    {
      const cue = 'intro/twist';
      const body = picture(cue);
      timeline(body, {
        x: 40, y: 30, w: 880, at: begin(cue) + 0.2,
        marks: [
          { dx: 90, time: '9:21', text: 'Search', at: begin(cue) + 0.3 },
          { dx: 290, time: '9:26', text: 'Search', at: begin(cue) + 0.6 },
          { dx: 720, time: '9:30', text: 'ID handed in', at: at(cue, 'nine'), tone: 'found' },
        ],
      });
      // The gap between the last search and the hand-in, named as it is said.
      const gap = place(el('div', 'ust-timeline-anchor is-staged', body), 40 + (290 + 720) / 2, 46);
      el('div', 'ust-timeline-gap', gap, '4 minutes later');
      fx.rise(gap, at(cue, 'four'), { distance: 8, duration: 0.3 });
      us.person(body, { who: 'desk', x: 712, y: 138, h: 230, pose: 'hold', at: at(cue, 'nine') + 0.3 });
      us.art(body, 'desk', { x: 610, y: 300, w: 300, at: at(cue, 'nine') + 0.3 });
      const plate = place(el('div', 'ust-plate ust-desk-plate is-staged', body, 'Library front desk'), 660, 352);
      fx.rise(plate, at(cue, 'library'), { distance: 8, duration: 0.3 });
      sticker(body, 'Sat there all day', { x: 452, y: 142, at: at(cue, 'all'), variant: 'pink' });
      const list = featureList(body, {
        x: 40, y: 140, w: 300, title: 'Requirements', at: at(cue, 'app'),
        lines: FEATURES.map((line, i) => ({ ...line, at: at(cue, 'app') + 0.2 + i * 0.15 })),
      });
      list.mark(7, at(cue, 'seven'));
      list.check(7, at(cue, 'item'));
      wall.skill(body, { x: 360, y: 268, text: 'Works as specified', tone: 'met', at: at(cue, 'item') + 0.2 });
      stamp(body, 'Built right', { x: 44, y: 372, at: at(cue, 'right'), color: 'green', rotate: -4 }).classList.add('ust-stamp');
      stamp(body, 'Not the right feature', { x: 44, y: 452, at: at(cue, 'not2'), color: 'red', rotate: -3 }).classList.add('ust-stamp');
    }

    // intro/seats: the "You" badge leaves the user's seat for the team's,
    // the question the team must answer, and the lesson's three parts.
    {
      const cue = 'intro/seats';
      const body = picture(cue);
      [
        wall.frame(body, { x: 20, y: 40, w: 340, h: 196, label: 'The person who lost an ID', at: begin(cue) }),
        wall.frame(body, { x: 376, y: 40, w: 562, h: 196, label: 'The team that builds Reunite', at: begin(cue) + 0.1 }),
      ].forEach((seat) => seat.classList.add('ust-seat'));
      us.person(body, { who: 'owner', x: 70, y: 62, h: 168, pose: 'stand', at: begin(cue) + 0.1 });
      ['Developer', 'Designer', 'Tester'].forEach((role, i) => {
        wall.badge(body, { x: 388 + i * 138, y: 106, role, iconName: i === 0 ? 'code' : i === 1 ? 'pencil' : 'check', at: begin(cue) + 0.3 + i * 0.1 });
      });
      // The viewer's own badge: it starts in the user's seat and changes
      // seats as the narrator says "work on a team", passing under the
      // team's badges rather than through them.
      const you = wall.badge(body, { x: 196, y: 106, role: 'You', iconName: 'user', variant: 'you', at: begin(cue) + 0.2 });
      you.classList.add('ust-you');
      const dx = 388 + 3 * 138 - 196;
      tween(you, [
        { translate: '0 0' },
        { translate: `${dx * 0.22}px 158px`, offset: 0.3 },
        { translate: `${dx * 0.8}px 158px`, offset: 0.72 },
        { translate: `${dx}px 0` },
      ], at(cue, 'team'), 1.4, EASE.inOut);
      heading(body, 'What do people need?', { x: 40, y: 262, at: at(cue, 'find') });
      sticker(body, 'Answer: user stories', { x: 520, y: 268, at: at(cue, 'user'), variant: 'gold', iconName: 'card' });
      const partAt = [at(cue, 'why'), at(cue, 'each'), at(cue, 'six')];
      PARTS.forEach((part, i) => {
        wall.listCard(body, { x: 24 + i * 311, y: 350, w: 290, title: part.title, text: part.text, iconName: part.iconName, at: partAt[i] });
      });
    }

    // why/feature_list: the same list, larger; no line says who or why, so
    // each developer pictures item search in a different way.
    {
      const cue = 'why/feature_list';
      const body = picture(cue);
      const list = featureList(body, {
        x: 30, y: 24, w: 380, size: 'big', title: 'Requirements', at: at(cue, 'requirements'),
        lines: [
          { ...FEATURES[0], at: at(cue, 'login') },
          { ...FEATURES[1], at: at(cue, 'photo') },
          { ...FEATURES[2], at: at(cue, 'item') },
        ],
      });
      list.mark(7, at(cue, 'no'));
      wall.label(body, { x: 444, y: 28, w: 480, text: 'Each line names a piece of the app', at: at(cue, 'names'), muted: true });
      wall.slot(body, { x: 444, y: 88, w: 270, h: 86, text: 'Who needs it?', at: at(cue, 'who') });
      wall.slot(body, { x: 732, y: 88, w: 180, h: 86, text: 'Why?', at: at(cue, 'why2') });
      const thinkers = [
        { text: 'A search box', iconName: 'search' },
        { text: 'A photo grid', iconName: 'image' },
        { text: 'A map of campus', iconName: 'pin' },
      ];
      const thinkAt = [at(cue, 'developer') + 0.4, at(cue, 'had') + 0.2, at(cue, 'guess')];
      const thoughts = thinkers.map((idea, i) => {
        const cx = 160 + i * 320;
        wall.badge(body, { x: cx - 64, y: 408, role: 'Developer', iconName: 'code', at: at(cue, 'developer') + i * 0.12 });
        return thought(body, { x: cx - 120, y: 272, text: idea.text, iconName: idea.iconName, at: thinkAt[i] });
      });
      sticker(body, 'Everyone guesses', { x: 600, y: 200, at: at(cue, 'and2'), variant: 'pink', iconName: 'question' });
      // The search box is the guess that got built: it is singled out as it is named.
      wall.track(thoughts[0], 'is-', [{ at: at(cue, 'search3'), state: 'chosen' }]);
      fx.bump(thoughts[0], at(cue, 'search3'), 0.08);
    }

    // why/definition: the index card is the hero; four properties arrive
    // around it as they are named, and a bracket measures it.
    {
      const cue = 'why/definition';
      const body = picture(cue);
      const card = { x: 230, y: 40, w: 460 };
      blankCard(body, { ...card, big: true, at: at(cue, 'user') });
      chip(wall, body, { x: 24, y: 60, w: 160, text: 'Small', iconName: 'scissors', at: at(cue, 'small') });
      chip(wall, body, { x: 24, y: 140, w: 160, text: 'Informal', iconName: 'pencil', at: at(cue, 'informal') });
      chip(wall, body, { x: 706, y: 60, w: 200, text: "From the user's point of view", iconName: 'user', at: at(cue, 'written') });
      wall.bracket(body, { x: card.x, y: 300, w: card.w, text: 'Fits on an index card', at: at(cue, 'index'), under: true });
      const definition = place(el('div', 'ust-definition is-staged', body), card.x + card.w / 2 - 350, 380);
      const name = el('b', 'is-staged', definition, 'One functional requirement');
      el('span', null, definition, 'One thing the software does for someone');
      fx.rise(definition, at(cue, 'one'), { distance: 12, duration: 0.4 });
      fx.rise(name, at(cue, 'functional'), { distance: 8, duration: 0.35 });
    }

    // why/conversation: the card between the user and the team, a promise
    // to talk; the details come from the conversation, not from a contract.
    {
      const cue = 'why/conversation';
      const body = picture(cue);
      us.person(body, { who: 'owner', x: 30, y: 116, h: 260, pose: 'stand', at: begin(cue) + 0.2 });
      wall.badge(body, { x: 660, y: 150, role: 'Developer', iconName: 'code', at: begin(cue) + 0.3 });
      wall.badge(body, { x: 796, y: 150, role: 'Designer', iconName: 'pencil', at: begin(cue) + 0.4 });
      blankCard(body, { x: 250, y: 150, w: 360, at: begin(cue) + 0.1 });
      sticker(body, 'A promise to talk', { x: 298, y: 238, at: at(cue, 'promise'), variant: 'gold', iconName: 'chat' });
      wall.note(body, { x: 200, y: 400, w: 200, text: 'Details come from the conversation', tone: 'cyan', at: at(cue, 'details') });
      wall.speech(body, { x: 420, y: 28, text: 'What should the alert say?', at: at(cue, 'conversation') }).classList.add('ust-speech--right');
      wall.speech(body, { x: 60, y: 28, text: 'Where can I pick it up?', at: at(cue, 'users') });
      wall.note(body, { x: 450, y: 400, w: 200, text: 'Shortly before building', tone: 'green', at: at(cue, 'before') });
      // The binder is crossed out; its label stays readable under it.
      const binder = us.contract(body, { x: 772, y: 270, w: 164, label: 'Locked in months ahead', at: at(cue, 'guess') });
      us.crossOut(binder.querySelector('.ust-contract-art'), at(cue, 'locked') + 0.2);
    }

    // why/benefits: three benefits, each with a small demonstration; the
    // whole picture is up before the knowledge check.
    {
      const cue = 'why/benefits';
      const body = picture(cue);
      const columns = [
        { title: "The user's view", text: 'Build what people actually need', iconName: 'user', at: at(cue, 'users') },
        { title: 'Flexibility', text: 'Add, reorder, or drop stories', iconName: 'loop', at: at(cue, 'flexible') },
        { title: 'A trail', text: 'Every task and commit points back to its story', iconName: 'link', at: at(cue, 'trail') },
      ];
      columns.forEach((column, i) => wall.listCard(body, { x: 24 + i * 311, y: 20, w: 290, ...column }));
      // 1: the user the team built for, relieved.
      us.person(body, { who: 'owner', x: 120, y: 200, h: 270, pose: 'relieved', at: at(cue, 'need') - 0.3 });
      // 2: the plan is a stack of cards: one is added, two swap, one is dropped.
      const left = 24 + 311;
      storyStack(story, body, {
        x: left + 10,
        slots: [196, 248, 300, 352],
        at: at(cue, 'stories2'),
        cards: [
          { text: 'Search found items' },
          { text: 'Get an alert' },
          { text: 'Report an item' },
          { text: 'Pick a desk', at: at(cue, 'add') },
        ],
        moves: [
          { at: -Infinity, order: [0, 1, 2] },
          { at: at(cue, 'add'), order: [0, 1, 2, 3] },
          { at: at(cue, 'reorder'), order: [1, 0, 3, 2] },
          // The drop waits for the swap to finish (it takes 1.1 s).
          { at: Math.max(at(cue, 'drop'), at(cue, 'reorder') + 1.2), order: [1, 3, 2] },
        ],
      });
      sticker(body, 'Not a contract', { x: left + 20, y: 414, at: at(cue, 'contract'), variant: 'pink' });
      // 3: a task and a commit, each pointing back to the story it serves.
      const right = 24 + 2 * 311;
      story.miniCard(body, { x: right + 40, y: 200, text: 'Get an alert', iconName: 'card', at: at(cue, 'trail') + 0.3 });
      wall.note(body, { x: right, y: 330, w: 120, text: 'Task: draw the alert screen', at: at(cue, 'task'), tilt: -2 });
      wall.note(body, { x: right + 160, y: 330, w: 100, text: 'Commit: send alert', tone: 'cyan', at: at(cue, 'commit'), tilt: 2 });
      wall.arrow(body, { from: [right + 72, 326], to: [right + 110, 252], at: at(cue, 'point') });
      wall.arrow(body, { from: [right + 210, 326], to: [right + 180, 252], at: at(cue, 'back') });
    }
  };
})();

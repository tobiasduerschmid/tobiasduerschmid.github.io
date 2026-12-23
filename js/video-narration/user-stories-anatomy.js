/*
 * Pictures of the User Stories narration's anatomy part (choreography:
 * js/video-narration/user-stories.js; styles:
 * css/video-narration-user-stories-anatomy.css): the scenes role, goal, and
 * criteria. This part writes the lesson's one story, the alert story, line by
 * line, so each scene keeps one story card in one place and grows it: a line
 * stays off the card (it takes no room) until the narrator writes it, then
 * types in. Each scene is one picture spanning its cues, so the card never
 * leaves while it grows.
 *
 *   role      the role line, "As a user", struck; the three users with their
 *             days; the line rewritten to one real user, for empathy
 *   goal      the action types in beside the old search on the phone; the
 *             goal (a flag) arrives, the search stops short of it, and the
 *             action is rewritten to the alert that reaches it; then a weak
 *             goal that loops back against a real one
 *   criteria  two builds the three lines allow, the scope frame drawn around
 *             the card, the criteria written onto the card (the frame grows
 *             with it), and what lies inside and outside the frame
 */
(function () {
  'use strict';

  const { tween, fx, onFrame, EASE } = window.Timeline;

  // The story card's place in the role and goal scenes (the same card, growing).
  const CARD = { x: 360, y: 64, w: 560, size: 'small' };
  // In the criteria scene the card moves left, so the scope frame and what
  // lies inside and outside it fit to its right.
  const CRITERIA_CARD = { x: 30, y: 140, w: 560, size: 'small' };
  // The role scene's people: one column each, a figure with its day beside it.
  // Each column's x is its figure's left edge; the day's note stands beside the figure.
  const PEOPLE = { y: 150, h: 200, columns: { owner: 60, finder: 360, desk: 660 } };
  const DAYS = {
    owner: { text: 'Stressed, on the move', tone: 'pink' },
    finder: { text: 'Between classes, has 30 seconds', tone: 'cyan' },
    desk: { text: '40 water bottles, a line of people' },
  };

  // ------------------------------------------------------------------
  // Pieces of this part
  // ------------------------------------------------------------------

  /** The rows of a story card, top to bottom: role, want, why, then the criteria heading and each criterion. */
  const cardRows = (card) => [...card.node.querySelectorAll('.us-card-row')];

  /** Keeps `row` off the card (taking no room) until `at`, so the card grows when the line is written. */
  function writtenAt(row, at) {
    window.WallKit.track(row, 'is-', [{ at: -1e9, state: 'unwritten' }, { at, state: 'written' }]);
  }

  /** Shows `row` on the card only from `from` until `to`: an empty line of the template, shown while it is named. */
  function shownBetween(row, from, to) {
    window.WallKit.track(row, 'is-', [{ at: -1e9, state: 'unwritten' }, { at: from, state: 'written' }, { at: to, state: 'unwritten' }]);
  }

  /** Types a card row's words in from `at`, `cps` characters a second. */
  function typeRow(row, at, cps = 30) {
    const value = row.querySelector('.us-card-value');
    window.SongKit.typewriter(value, value.textContent, at, cps);
  }

  /**
   * Keeps a frame `top` px above and `bottom` px below a growing card: the
   * frame's height follows the card's measured height on every frame.
   */
  function frameAround(frame, card, { top, bottom }) {
    let shown = 0;
    onFrame(() => {
      const h = card.node.offsetHeight;
      if (!h || h === shown) return;
      shown = h;
      frame.style.height = `${h + top + bottom}px`;
    });
  }

  /** One of the role scene's three users: the figure, and its name tag lowered to leave room for footprints. */
  function castMember(us, parent, who, { at, until, pose, poses }) {
    const member = us.person(parent, { who, x: PEOPLE.columns[who], y: PEOPLE.y, h: PEOPLE.h, pose, poses, tag: true, at, until });
    member.tag.style.top = `${PEOPLE.y + PEOPLE.h + 54}px`;
    return member;
  }

  /** A note marked In or Out of the story's scope: the mark is a word on a pill above the note's words. */
  function scopeNote(parent, { x, y, w, text, mark, tone, at, until }) {
    const node = window.WallKit.note(parent, { x, y, w, text, tone, at, until });
    node.classList.add('ust-scope-note');
    node.prepend(window.SongKit.el('span', `ust-scope-mark ust-scope-mark--${mark.toLowerCase()}`, null, mark));
    return node;
  }

  /** A line of code on paper, struck through at `strikeAt` (the words stay readable in gray). */
  function codeNote(parent, { x, y, text, at, strikeAt }) {
    const { el } = window.SongKit;
    const wall = window.WallKit;
    const node = wall.staged(parent, 'ust-code', x, y);
    const code = el('code', null, node, text);
    const line = el('span', 'ust-code-strike is-staged', code);
    tween(line, [{ opacity: 1, scale: '0 1' }, { opacity: 1, scale: '1 1' }], strikeAt, 0.3, EASE.out);
    wall.track(node, 'is-', [{ at: strikeAt, state: 'struck' }]);
    return wall.appear(node, at, undefined, { from: 0.6 });
  }

  /** A step's meaning beside its row on the card, edged in the step's color. */
  function meaning(parent, { x, y, step, text, at, until }) {
    const node = window.WallKit.staged(parent, `ust-meaning ust-meaning--${step}`, x, y, text);
    fx.rise(node, at, { distance: 10, duration: 0.3 });
    if (until !== undefined) fx.fadeOut(node, until);
    return node;
  }

  /** A story as a small card whose words wrap at `w` (the story kit's mini card is one line). */
  function smallStory(parent, { x, y, w, text, at }) {
    const node = window.StoryKit.miniCard(parent, { x, y, text, at });
    node.classList.add('ust-mini-wrap');
    node.style.width = `${w}px`;
    return node;
  }

  /**
   * An arrow that leaves a lower row of a card, turns, and comes back into
   * the row above it: a goal that only repeats its action. Drawn from `at`.
   */
  function loopBack(parent, { x, y, w, h, at }) {
    const { svg } = window.SongKit;
    const node = window.WallKit.staged(parent, 'ust-loop-back', x, y);
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    const art = svg('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }, node);
    const r = 12;
    const path = svg('path', {
      class: 'ust-loop-back-line',
      pathLength: 1,
      d: `M2 ${h - 6}H${w - 6 - r}Q${w - 6} ${h - 6} ${w - 6} ${h - 6 - r}V${6 + r}Q${w - 6} 6 ${w - 6 - r} 6H10`,
    }, art);
    const head = svg('path', { class: 'ust-loop-back-head is-staged', d: 'M20 -2L6 6L20 14' }, art);
    fx.fadeIn(node, at, 0.1);
    tween(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], at, 0.7, EASE.inOut);
    fx.fadeIn(head, at + 0.6, 0.15);
    return node;
  }

  // ------------------------------------------------------------------
  // role: As a ... whose shoes are you in?
  // ------------------------------------------------------------------

  function roleScene({ us, wall, story, at, begin, picture, sticker, heading }) {
    const WHO = 'role/who';
    const EMPATHY = 'role/empathy';
    const REAL = 'role/real_user';
    const body = picture(WHO, REAL);
    // The finder and the desk worker step back once the team picks one person.
    const othersLeave = at(REAL, 'student');

    // The whole template is named first (its three labels, still empty);
    // then the card keeps only the role, the part this scene writes.
    const card = us.storyCard(body, 'alert', {
      ...CARD, role: 'user', want: '', why: '', gwt: false, at: begin(WHO) + 0.2, fill: { role: at(WHO, 'user2') },
    });
    const [roleRow, wantRow, whyRow] = cardRows(card);
    writtenAt(roleRow, at(WHO, 'as'));
    shownBetween(wantRow, at(WHO, 'want'), at(WHO, 'first'));
    shownBetween(whyRow, at(WHO, 'so'), at(WHO, 'first'));
    wall.label(body, { x: CARD.x, y: 16, text: 'Part 1: the role', at: at(WHO, 'first') });
    card.strike('role', at(WHO, 'vague'));
    heading(body, 'Who is this for?', { x: 24, y: 40, at: at(WHO, 'who'), until: begin(EMPATHY) });
    heading(body, 'Step into their shoes', { x: 24, y: 24, w: 330, at: at(EMPATHY, 'step') });

    // "A user": a figure with no face, which gives way as the first real user arrives.
    const anyone = us.person(body, {
      who: 'anyone', x: PEOPLE.columns.finder, y: PEOPLE.y, h: PEOPLE.h, tag: true,
      at: at(WHO, 'user2'), until: at(WHO, 'students') + 0.4,
    });
    anyone.tag.style.top = `${PEOPLE.y + PEOPLE.h + 54}px`;

    // The three users, each on their own day: the owner hurries, the finder
    // checks the time, the desk worker shrugs at the pile.
    castMember(us, body, 'owner', { at: at(WHO, 'students'), pose: 'pat', poses: [{ at: at(EMPATHY, 'move'), state: 'run' }] });
    castMember(us, body, 'finder', { at: at(WHO, 'students2'), until: othersLeave, poses: [{ at: at(EMPATHY, 'seconds'), state: 'hurry' }] });
    castMember(us, body, 'desk', { at: at(WHO, 'desk'), until: othersLeave, poses: [{ at: at(EMPATHY, 'people'), state: 'shrug' }] });
    us.art(body, 'lostBox', { x: PEOPLE.columns.desk + 112, y: PEOPLE.y + PEOPLE.h - 77, w: 100, at: at(WHO, 'workers') + 0.2, until: othersLeave, how: 'pop' });

    const dayAt = { owner: at(EMPATHY, 'stressed'), finder: at(EMPATHY, 'thirty'), desk: at(EMPATHY, 'forty') };
    ['owner', 'finder', 'desk'].forEach((who, i) => {
      const column = PEOPLE.columns[who];
      const until = who === 'owner' ? undefined : othersLeave;
      us.art(body, 'footprints', { x: column + 6, y: PEOPLE.y + PEOPLE.h + 4, w: 80, at: at(EMPATHY, 'shoes') + i * 0.15, until });
      wall.note(body, { x: column + 104, y: PEOPLE.y - 4, w: 136, ...DAYS[who], at: dayAt[who], until });
    });
    sticker(body, 'One app, three different days', { x: 300, y: 476, variant: 'gold', at: at(EMPATHY, 'three'), until: begin(REAL) + 0.2 });

    // The role is for empathy: one real person, and the questions picturing them raises.
    card.rewrite('role', us.STORIES.alert.role, at(REAL, 'student'));
    card.check('role', at(REAL, 'item'));
    sticker(body, 'Empathy', { x: 380, y: 146, variant: 'green', at: at(REAL, 'empathy') });
    wall.note(body, { x: 344, y: 206, w: 200, text: 'What are they doing right now?', tone: 'pink', at: at(REAL, 'questions') });
    wall.note(body, { x: 344, y: 296, w: 200, text: 'What would help them first?', tone: 'pink', at: at(REAL, 'what') });
    wall.label(body, { x: 600, y: 150, w: 330, text: 'A real user or customer of the product', at: at(REAL, 'real') });
    // Each wrong role is rejected beside its tag, never across its name.
    [{ name: 'The system', y: 218, at: at(REAL, 'never'), rejectAt: at(REAL, 'system') + 0.3 },
      { name: 'The developer', y: 347, at: at(REAL, 'or2'), rejectAt: at(REAL, 'developer') + 0.3 }].forEach(({ name, y, at: shown, rejectAt }) => {
      // Wide enough for each name on one line, and level, so the two stack closely.
      story.nameTag(body, { x: 590, y, name, tilt: 0, at: shown }).classList.add('ust-wide-tag');
      sticker(body, 'No', { x: 830, y: y + 36, variant: 'red', iconName: 'cross', at: rejectAt });
    });
    wall.label(body, { x: 590, y: 477, text: 'Not users of the product', at: at(REAL, 'developer') + 0.6 }).classList.add('ust-reject-label');
  }

  // ------------------------------------------------------------------
  // goal: I want ..., so that ...
  // ------------------------------------------------------------------

  function goalScene({ us, wall, at, begin, picture, sticker, stamp }) {
    const WANT = 'goal/want';
    const SO_THAT = 'goal/so_that';
    const CIRCULAR = 'goal/circular';
    const body = picture(WANT, CIRCULAR);
    // The phone, the flag, and the arrows make way for the two goals.
    const cleared = at(CIRCULAR, 'weak') - 0.4;
    const rewrittenAt = at(SO_THAT, 'want');

    wall.label(body, { x: CARD.x, y: 16, text: 'Part 2: the action, the main requirement', at: begin(WANT) + 0.3, until: begin(SO_THAT) });
    wall.label(body, { x: CARD.x, y: 16, text: 'Part 3: the goal', at: at(SO_THAT, 'part') + 0.3 });
    const card = us.storyCard(body, 'alert', {
      ...CARD, gwt: false, want: us.STORIES.search.want, at: begin(WANT) + 0.2,
      fill: { want: at(WANT, 'want'), why: at(SO_THAT, 'so') },
    });
    const [, wantRow, whyRow] = cardRows(card);
    writtenAt(wantRow, at(WANT, 'want'));
    writtenAt(whyRow, at(SO_THAT, 'so'));
    typeRow(wantRow, at(WANT, 'want2'), 20);
    typeRow(whyRow, at(SO_THAT, 'so2'), 20);
    card.highlight('want', at(WANT, 'action'), { until: at(SO_THAT, 'part') });
    // The goal's line is gold like the flag it stands for.
    card.highlight('why', at(SO_THAT, 'possible') + 0.3);
    sticker(body, 'In the user’s own words', { x: 380, y: 206, at: at(WANT, 'own'), until: begin(SO_THAT) + 0.3 });

    // The old feature on the phone.
    const app = us.phone(body, { x: 24, y: 80, at: at(WANT, 'old'), until: cleared });
    app.search({ at: at(WANT, 'old'), query: 'Student ID', typeAt: at(WANT, 'search'), results: [{ at: at(SO_THAT, 'there'), none: true }] });
    app.alert({ at: at(SO_THAT, 'alert'), title: 'Your student ID was turned in' });
    sticker(body, 'The old feature', { x: 40, y: 20, variant: 'gold', at: at(WANT, 'feature'), until: at(SO_THAT, 'alert') });
    sticker(body, 'The new feature', { x: 40, y: 20, variant: 'green', at: at(SO_THAT, 'alert') + 0.3, until: cleared });

    // Test the action against the goal: the search stops short of the flag;
    // the alert, the rewritten action, reaches it.
    us.goalFlag(body, { x: 820, y: 250, pole: 200, at: at(SO_THAT, 'goal'), until: cleared });
    wall.label(body, { x: 350, y: 258, text: 'Search again', at: at(SO_THAT, 'searching'), until: cleared });
    wall.arrow(body, { from: [330, 300], to: [640, 300], at: at(SO_THAT, 'searching'), until: cleared }).classList.add('ust-arrow--short');
    stamp(body, 'Doesn’t get there', { x: 400, y: 322, small: true, rotate: -4, at: at(SO_THAT, 'cannot'), until: cleared });
    // The line the team rewrites is marked, then written over in green.
    card.highlight('want', at(SO_THAT, 'rewrites'), { tone: 'red', until: rewrittenAt });
    card.rewrite('want', us.STORIES.alert.want, rewrittenAt);
    wall.label(body, { x: 350, y: 394, text: 'Get an alert', at: at(SO_THAT, 'alert'), until: cleared });
    wall.arrow(body, { from: [330, 436], to: [816, 436], at: at(SO_THAT, 'turns'), until: cleared }).classList.add('ust-arrow--reach');

    // A weak goal only repeats the action; a real one says what matters.
    sticker(body, 'The goal changed what the team builds', { x: 380, y: 206, variant: 'gold', at: at(CIRCULAR, 'changed') });
    const weak = us.storyCard(body, 'alert', {
      x: 24, y: 300, w: 400, size: 'small', lines: ['want', 'why'], want: 'an alert', why: 'I am alerted', gwt: false,
      title: 'Weak goal', at: at(CIRCULAR, 'weak'), fill: { want: at(CIRCULAR, 'i'), why: at(CIRCULAR, 'so') },
    });
    loopBack(body, { x: 434, y: 330, w: 56, h: 60, at: at(CIRCULAR, 'alerted') });
    weak.stamp('Explains nothing', { at: at(CIRCULAR, 'alerted') + 0.6, rotate: -3 });
    us.storyCard(body, 'alert', { x: 520, y: 300, w: 420, size: 'small', lines: ['why'], gwt: false, title: 'Real goal', at: at(CIRCULAR, 'real') });
    wall.note(body, { x: 528, y: 416, w: 170, text: 'Tells the team what matters most', tone: 'green', at: at(CIRCULAR, 'tells') });
    wall.note(body, { x: 736, y: 416, w: 170, text: 'Helps decide what to build first', tone: 'cyan', at: at(CIRCULAR, 'which2') });
  }

  // ------------------------------------------------------------------
  // criteria: acceptance criteria draw the line
  // ------------------------------------------------------------------

  function criteriaScene({ us, wall, kit, at, begin, picture, sticker, heading }) {
    const BUILDS = 'criteria/two_builds';
    const SCOPE = 'criteria/scope';
    const GWT = 'criteria/given_when_then';
    const LINE = 'criteria/line';
    const body = picture(BUILDS, LINE);
    const steps = { given: at(GWT, 'given'), when: at(GWT, 'when'), then: at(GWT, 'then') };

    // The three-line card; its criteria are written onto it later in the scene.
    const card = us.storyCard(body, 'alert', { ...CRITERIA_CARD, at: begin(BUILDS) + 0.2, gwtAt: [steps.given, steps.when, steps.then] });
    const [, , , criteriaHead, givenRow, whenRow, thenRow] = cardRows(card);
    writtenAt(criteriaHead, steps.given);
    [[givenRow, steps.given, 'given2', 30], [whenRow, steps.when, 'when2', 30], [thenRow, steps.then, 'then2', 18]].forEach(([row, written, word, cps]) => {
      writtenAt(row, written);
      typeRow(row, at(GWT, word), cps);
    });

    // Predict: two builds that both fit the three lines.
    sticker(body, 'Predict', { x: 24, y: 22, variant: 'gold', at: at(BUILDS, 'which'), until: begin(SCOPE) + 0.2 });
    sticker(body, 'Pause and think', { x: 166, y: 26, variant: 'cyan', at: at(BUILDS, 'pause'), until: begin(SCOPE) + 0.2 });
    const builds = [
      { title: 'Teammate A', time: 'Next morning, 8:00', at: at(BUILDS, 'teammates'), timeAt: at(BUILDS, 'morning'), until: at(SCOPE, 'morning') },
      { title: 'Teammate B', time: 'After 1 minute', at: at(BUILDS, 'each'), timeAt: at(BUILDS, 'minute'), until: at(SCOPE, 'minute') },
    ];
    builds.forEach((build, i) => {
      wall.listCard(body, {
        x: 612, y: 112 + i * 160, w: 320, title: build.title, iconName: 'user', at: build.at, until: build.until,
        items: [{ text: 'Sends an alert', iconName: 'alarm', at: at(BUILDS, 'both') }, { text: build.time, iconName: 'timer', at: build.timeAt }],
      });
    });
    const slot = wall.slot(body, { x: 30, y: 290, w: 560, h: 80, text: 'Which one did the card ask for?', at: at(BUILDS, 'which'), until: begin(GWT) + 0.3 });
    wall.track(slot, 'is-', [{ at: at(SCOPE, 'both'), state: 'answered', words: 'Both can claim it' }], slot);

    // The answer: "as soon as possible" reads two ways.
    card.highlight('why', at(SCOPE, 'soon'), { until: steps.given });
    const readings = [
      { text: 'Next morning?', tone: 'pink', y: 130, word: 'morning', from: [646, 166], to: [614, 226] },
      { text: '1 minute?', tone: 'cyan', y: 300, word: 'minute', from: [646, 312], to: [614, 250] },
    ];
    readings.forEach(({ text, tone, y, word, from, to }) => {
      const shown = at(SCOPE, word) + 0.3;
      wall.note(body, { x: 650, y, w: 160, text, tone, at: shown, until: begin(GWT) + 0.2 });
      wall.arrow(body, { from, to, at: shown + 0.2, until: begin(GWT) + 0.1 });
    });
    heading(body, 'Acceptance criteria define the scope', { x: 24, y: 12, at: at(SCOPE, 'acceptance') });
    const subline = wall.label(body, { x: 24, y: 62, text: '', at: at(SCOPE, 'what2') });
    [['What is in,', 'what2'], [' what is out,', 'what3'], [' when it is done', 'when']].forEach(([words, word]) => {
      const part = kit.el('span', 'is-staged', subline, words);
      fx.fadeIn(part, at(SCOPE, word), 0.3);
    });

    // The scope frame, drawn around the card; it grows with the card's
    // criteria, then widens to take in what they decided.
    const frame = us.scope(body, { x: 14, y: 120, w: 592, h: 160, at: at(SCOPE, 'scope') });
    frameAround(frame, card, { top: 20, bottom: 14 });
    tween(frame, [{ width: '592px' }, { width: '780px' }], begin(LINE) + 0.4, 0.8, EASE.inOut);

    // Given, When, Then: what each step says, beside its line on the card.
    const leaveAt = begin(LINE) + 0.05;
    meaning(body, { x: 616, y: 278, step: 'given', text: 'The starting situation', at: at(GWT, 'starting'), until: leaveAt });
    meaning(body, { x: 616, y: 315, step: 'when', text: 'The action or event', at: at(GWT, 'action'), until: leaveAt });
    meaning(body, { x: 616, y: 352, step: 'then', text: 'What the user sees', at: at(GWT, 'see'), until: leaveAt });

    // In and out: what the criterion decided (its Then line, marked), and
    // what it left to another card.
    card.highlight(2, at(LINE, 'one2') - 0.2, { tone: 'green' });
    scopeNote(body, { x: 614, y: 150, w: 140, text: 'Alert within 1 minute', mark: 'In', tone: 'green', at: at(LINE, 'minute') });
    scopeNote(body, { x: 614, y: 290, w: 140, text: 'Names the pickup desk', mark: 'In', tone: 'green', at: at(LINE, 'desk') });
    scopeNote(body, { x: 810, y: 150, w: 108, text: 'Next morning', mark: 'Out', tone: 'red', at: at(LINE, 'morning') });
    smallStory(body, { x: 810, y: 356, w: 132, text: 'Prove the ID is mine', at: at(LINE, 'proving') });
    sticker(body, 'Its own card', { x: 740, y: 440, variant: 'gold', at: at(LINE, 'own') });
    wall.label(body, { x: 24, y: 446, text: 'Criteria describe what the user sees', at: at(LINE, 'describes') });
    codeNote(body, { x: 500, y: 440, text: 'sendPush(user)', at: at(LINE, 'how'), strikeAt: at(LINE, 'code') });
  }

  window.UserStoriesScenes = window.UserStoriesScenes || {};
  window.UserStoriesScenes.anatomy = function anatomy(stage) {
    roleScene(stage);
    goalScene(stage);
    criteriaScene(stage);
  };
})();

/*
 * Pictures for the INVEST part of the User Stories video narration, the
 * scenes invest, independent, negotiable, and valuable (choreography entry:
 * js/video-narration/user-stories.js; styles:
 * css/video-narration-user-stories-invest.css).
 *
 * Each letter scene is one picture that keeps its definition plaque and the
 * lamp row in place while its cues change the rest, in three beats: what the
 * criterion protects, a card from Reunite's wall that misses it, and the fix,
 * drawn as a change to that same card wherever the script allows. A cue's own
 * pieces leave at the end of the cue (`until`); a piece the next cue changes
 * stays. The lamp of the letter gets its check on the word of the fix.
 *
 * Pieces only this part needs are built here, with the ust- prefix:
 *   wallCard / vagueCard   mini story cards on the full wall (one with its words
 *                          drawn as wavy lines: too vague to read)
 *   chainPair              two cards tied by a chain: they must wait for each other
 *   hop                    moves a card between places along an arc, so cards that
 *                          trade places never cross each other's words
 *   rowWords               splits a story card's row into spans, so a few words can
 *                          be highlighted, struck, or followed by new words
 *   routes / block         three routes from a need to a solution, two of them
 *                          closed by a design decision written into the story
 *   rankedCard             a card ranked in the "Build first" column, with the user
 *                          it helps as a colored chip (or a "?" when it helps none)
 *   criterionNote          one acceptance criterion on paper, marked Pass, that can
 *                          gain words later
 *   answer                 the answer to a prediction, in the slot's place
 */
(function () {
  'use strict';

  const { tween, fx, EASE } = window.Timeline;
  const kit = window.SongKit;
  const { el, svg, icon } = kit;

  /** A paper card the size of a story's title, as cards hang on the team's wall. */
  function wallCard(story, parent, { x, y, text, at, until, tilt = 0 }) {
    const node = story.miniCard(parent, { x, y, text, at, until, tilt });
    node.classList.add('ust-wall-card');
    return node;
  }

  /** A story card whose words are only wavy lines: nobody can tell what it asks for. */
  function vagueCard(wall, parent, { x, y, w = 190, at, until, tilt = 2 }) {
    const node = wall.staged(parent, 'us-mini ust-wall-card ust-vague', x, y);
    node.style.width = `${w}px`;
    node.style.rotate = `${tilt}deg`;
    const art = svg('svg', { viewBox: '0 0 160 40', 'aria-hidden': 'true' }, node);
    svg('path', { d: 'M4 12q8-8 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0M4 30q8-8 16 0t16 0 16 0 16 0 16 0 16 0 16 0' }, art);
    fx.pop(node, at, { from: 0.6, rotate: tilt });
    if (until !== undefined) fx.popOut(node, until);
    return node;
  }

  /**
   * Two cards joined by a chain (the chain art between them), which therefore
   * wait for each other. Returns { left, chain, right }, each a node, so the
   * pair can move together.
   */
  function chainPair({ us, wall }, parent, { x, y, texts, w = [240, 270], at, until }) {
    const left = wall.card(parent, { x, y, w: w[0], text: texts[0], at, until });
    const chainX = x + w[0] + 24 + 10;
    const chain = us.art(parent, 'chain', { x: chainX, y: y + 12, w: 66, at: at + 0.25, until, how: 'pop' });
    const right = wall.card(parent, { x: chainX + 66 + 10, y, w: w[1], text: texts[1], at: at + 0.15, until });
    return { left, chain: chain.node, right };
  }

  /**
   * Moves `node` from offset `from` to offset `to` ([dx, dy] from its own
   * place) along an arc that rises `lift` px at its middle (negative is up),
   * so two cards that trade places pass above and below each other.
   */
  function hop(node, at, from, to, lift = 0, duration = 0.7) {
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + lift];
    tween(node, [
      { translate: `${from[0]}px ${from[1]}px` },
      { translate: `${mid[0]}px ${mid[1]}px`, offset: 0.5 },
      { translate: `${to[0]}px ${to[1]}px` },
    ], at, duration, EASE.inOut);
  }

  /**
   * Splits row `index` (0 role, 1 want, 2 why) of a story card into spans of
   * the given words, so some of them can be marked, struck, or followed by
   * new words. Returns the spans.
   */
  function rowWords(card, index, parts) {
    const value = card.node.querySelectorAll('.us-card-row')[index].querySelector('.us-card-value');
    value.textContent = '';
    return parts.map((text) => el('span', 'ust-words', value, text));
  }

  /**
   * Three routes from a need to a solution, as lines drawn in turn from `at`:
   * over the top, straight, and under the bottom, `w` by `h` from (x, y).
   * Routes listed in `blocked` dim from `blockAt`. Returns the routes.
   */
  function routes(wall, parent, { x, y, w, h, at, until, blocked = [], blockAt }) {
    const box = wall.staged(parent, 'ust-routes', x, y);
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
    const art = svg('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }, box);
    const mid = h / 2;
    const shapes = [
      `M0 ${mid}C${w * 0.25} 0 ${w * 0.75} 0 ${w} ${mid}`,
      `M0 ${mid}L${w} ${mid}`,
      `M0 ${mid}C${w * 0.25} ${h} ${w * 0.75} ${h} ${w} ${mid}`,
    ];
    const paths = shapes.map((d, i) => {
      const path = svg('path', { class: 'ust-route', d }, art);
      fx.draw(path, at + i * 0.3, 0.6);
      if (blocked.includes(i)) wall.track(path, 'is-', [{ at: blockAt, state: 'blocked' }]);
      return path;
    });
    fx.fadeIn(box, at, 0.2);
    if (until !== undefined) fx.fadeOut(box, until);
    return paths;
  }

  /** A barrier with its reason written on it, dropped across routes at `at`. */
  function block(wall, parent, { x, y, w, h, text, at, until }) {
    const node = wall.staged(parent, 'ust-block', x, y);
    node.style.width = `${w}px`;
    node.style.minHeight = `${h}px`;
    el('span', null, node, text);
    fx.slideIn(node, at, { dx: 0, dy: -30, duration: 0.4 });
    if (until !== undefined) fx.fadeOut(node, until);
    return node;
  }

  /** The user a ranked card helps, as a chip in that user's color ('none': a "?"). */
  const CHIP = { owner: 'user', finder: 'user', desk: 'user', none: 'question' };

  /**
   * A paper card with a rank that arrives at `rankAt` and a chip for the user
   * it helps (`who`: owner, finder, desk, or none). Returns the card.
   */
  function rankedCard(wall, parent, { x, y, w, text, rank, rankAt, who, at, until }) {
    const node = wall.card(parent, { x, y, w, text, rank, rankAt, at, until });
    node.classList.add('ust-ranked');
    const chip = el('span', `ust-user-chip ust-user-chip--${who}`, node);
    chip.append(icon(CHIP[who]));
    return node;
  }

  /**
   * One acceptance criterion on paper: its keyword, its words, and a Pass
   * mark from `passAt`. `extra` = { text, at } types more words in green.
   * Returns the note.
   */
  function criterionNote(wall, parent, { x, y, w, keyword, text, at, until, passAt, extra }) {
    const node = wall.staged(parent, 'ust-crit', x, y);
    node.style.width = `${w}px`;
    el('span', 'ust-crit-head', node, 'Acceptance criterion');
    const line = el('p', 'ust-crit-line', node);
    el('b', 'ust-crit-key', line, keyword);
    line.append(document.createTextNode(` ${text}`));
    if (extra) kit.typewriter(el('span', 'ust-crit-add', line, ''), ` ${extra.text}`, extra.at, 30);
    if (passAt !== undefined) {
      const pass = el('span', 'ust-crit-pass is-staged', node);
      pass.append(icon('check'));
      el('span', null, pass, 'Pass');
      fx.pop(pass, passAt, { from: 0.3 });
    }
    wall.show(node, at, until, 'pop');
    return node;
  }

  /** The answer to a prediction, written where its question's slot was. */
  function answer(wall, parent, { x, y, w, h, text, at, until }) {
    const node = wall.staged(parent, 'ust-answer', x, y);
    node.style.width = `${w}px`;
    node.style.minHeight = `${h}px`;
    el('span', null, node, text);
    wall.show(node, at, until, 'pop');
    return node;
  }

  // ------------------------------------------------------------------
  // invest: the full wall, then the six lamps
  // ------------------------------------------------------------------

  /** Cards on the full wall that are fine as they are. */
  const WALL = [
    { text: 'Search found items', x: 24, y: 226, tilt: -2 },
    { text: 'Get an alert', x: 290, y: 222, tilt: 1 },
    { text: 'Prove the ID is mine', x: 486, y: 228, tilt: -1 },
    { text: 'Log a found item', x: 744, y: 222, tilt: 2 },
    { text: 'Edit item details', x: 600, y: 456, tilt: -2 },
  ];

  function investScene(stage) {
    const { picture, at, end, heading, sticker, story, us, wall } = stage;
    const W = 'invest/wall';
    const S = 'invest/six';
    const body = picture(W, S);
    heading(body, 'Ready to build?', { at: at(W, 'ready') });

    // The wall fills, card by card, as the narrator says it is full.
    const until = end(W);
    WALL.forEach((card, i) => wallCard(story, body, { ...card, at: at(W, 'wall') + i * 0.16, until }));
    chainPair(stage, body, { x: 24, y: 304, texts: ['Build the report screen', 'Save reports to the database'], at: at(W, 'full'), until });
    const huge = wall.staged(body, 'us-mini ust-wall-card ust-huge', 24, 384);
    el('span', null, huge, 'Manage the lost-and-found box');
    fx.pop(huge, at(W, 'cards'), { from: 0.6, rotate: -1 });
    fx.popOut(huge, until);
    vagueCard(wall, body, { x: 600, y: 388, at: at(W, 'cards') + 0.2, until });
    // Three kinds of trouble, tagged as they are named.
    const tangled = sticker(body, 'Tangled', { x: 694, y: 310, at: at(W, 'tangled'), until, variant: 'pink', iconName: 'link' });
    const hugeTag = sticker(body, 'Huge', { x: 456, y: 404, at: at(W, 'huge'), until, variant: 'gold' });
    const vague = sticker(body, 'Vague', { x: 806, y: 392, at: at(W, 'vague'), until, variant: 'cyan' });
    // The problems to find early: the three tags pulse as they are summed up.
    [tangled, hugeTag, vague].forEach((tag, i) => fx.bump(tag, at(W, 'problems') + i * 0.15, 0.08));

    // The six lamps; in the next cue each lights as its name is spoken.
    const NAMES = ['independent', 'negotiable', 'valuable', 'estimable', 'small', 'testable'];
    const lamps = us.lamps(body, { x: 33, y: 80, at: at(W, 'six'), terms: true, termsAt: NAMES.map((name) => at(S, name)) });
    NAMES.forEach((name, i) => lamps.light(i, at(S, name), 'on'));

    // What each lamp protects, and what every letter's scene will show.
    wall.label(body, { x: 40, y: 250, w: 880, text: 'Each one protects what a team needs to plan and build', at: at(S, 'protects') });
    wall.label(body, { x: 40, y: 340, text: 'For every letter, you will see:', at: at(S, 'for'), muted: true });
    const PREVIEW = [['A card that breaks it', 'breaks'], ['What that costs the team', 'costs'], ['How to fix it', 'fix']];
    PREVIEW.forEach(([text, word], i) => wall.card(body, { x: 30 + i * 304, y: 396, w: 270, text, rank: i + 1, at: at(S, word) }).classList.add('ust-preview'));
  }

  // ------------------------------------------------------------------
  // Independent: any order; layers or a slice; a dependency written down
  // ------------------------------------------------------------------

  function independentScene(stage) {
    const { picture, at, begin, end, sticker, stamp, story, us, wall } = stage;
    const A = 'independent/any_order';
    const L = 'independent/layers';
    const D = 'independent/depends';
    const body = picture(A, D);
    us.criterion(body, { letter: 'I', at: at(A, 'stands') });
    us.lamps(body, { at: begin(A), current: 'I', currentAt: at(A, 'independent'), passAt: at(D, 'plan') });

    // Any order: three cards trade places, then the most valuable goes first.
    wall.label(body, { x: 40, y: 96, text: 'Any order', at: at(A, 'any'), until: end(A) });
    const SLOT = 260; // the row's spacing: card i starts in place i
    const ROW = { x: 40, y: 200 };
    const [report, search, proof] = ['Report a found item', 'Search found items', 'Prove the ID is mine']
      .map((text, i) => wall.card(body, { x: ROW.x + i * SLOT, y: ROW.y, w: 220, text, at: at(A, 'contained') + i * 0.2, until: end(A) }));
    // Places as offsets from each card's own place: one card passes above, the other below.
    hop(report, at(A, 'order'), [0, 0], [2 * SLOT, 0], -70);
    hop(proof, at(A, 'order'), [0, 0], [-2 * SLOT, 0], 70);
    hop(search, at(A, 'matters'), [0, 0], [-SLOT, 0], -70);
    hop(proof, at(A, 'matters'), [-2 * SLOT, 0], [-SLOT, 0], 70);
    // The most valuable card is lifted over the others to the front.
    sticker(body, 'Most valuable first', { x: 186, y: 284, at: at(A, 'most'), until: end(A), variant: 'gold', iconName: 'sparkle' });
    hop(report, at(A, 'valuable'), [2 * SLOT, 0], [0, 0], -80, 0.9);
    hop(search, at(A, 'valuable') + 0.15, [-SLOT, 0], [0, 0], 0, 0.6);
    hop(proof, at(A, 'valuable') + 0.15, [-SLOT, 0], [0, 0], 0, 0.6);
    report.classList.add('ust-first');
    wall.lit(report, [[at(A, 'valuable') + 0.9, end(A)]]);
    wall.arrow(body, { from: [ROW.x + 122, 330], to: [ROW.x + 122, 268], at: at(A, 'first'), until: end(A) });

    // Two cards that depend on each other: chained, they must wait.
    const pair = chainPair(stage, body, { x: 40, y: 400, texts: ['Build the report screen', 'Save reports to the database'], at: at(A, 'depend'), until: end(L) });
    const waitStamp = stamp(body, 'Must wait', { x: 700, y: 404, at: at(A, 'wait'), small: true, from: 1.6 });
    fx.fadeOut(waitStamp, end(A));

    // Layers: the chained pair are the screen layer and the database layer;
    // they stay up as the trap while the cake shows the fix beneath them.
    Object.values(pair).forEach((node) => fx.moveTo(node, at(L, 'mistake'), 0, -304, 0.6));
    fx.bump(pair.left, at(L, 'card'), 0.06);
    fx.bump(pair.right, at(L, 'saving'), 0.06);
    wall.skill(body, { x: 52, y: 172, text: 'Waits for the other', at: at(L, 'without'), until: end(L) });
    wall.skill(body, { x: 420, y: 172, text: 'Waits for the other', at: at(L, 'without') + 0.25, until: end(L) });
    // The cake: pulled apart into layers, then cut straight down.
    const cake = story.cake(body, { x: 40, y: 300, w: 300, at: at(L, 'split'), until: end(L), layers: ['Screen', 'Logic', 'Database'] });
    cake.node.classList.add('ust-cake');
    cake.split(at(L, 'layers'));
    cake.slice(at(L, 'slice'));
    wall.label(body, { x: 482, y: 424, w: 240, text: 'One thin slice, every layer', at: at(L, 'thin'), until: end(L) });
    // The slice is one story that runs through every layer.
    wall.arrow(body, { from: [470, 384], to: [516, 352], at: at(L, 'story2'), until: end(L) });
    us.storyCard(body, 'report', { x: 520, y: 250, w: 420, size: 'small', at: at(L, 'story2'), until: end(L) });
    sticker(body, 'Works by itself', { x: 650, y: 186, at: at(L, 'works2'), until: end(L), variant: 'green', iconName: 'check' });

    // An unavoidable dependency, written on the card that waits.
    sticker(body, "Can't be avoided", { x: 60, y: 300, at: at(D, 'avoided'), variant: 'pink' });
    const alert = us.storyCard(body, 'alert', { x: 452, y: 96, w: 484, size: 'small', gwt: false, at: at(D, 'alert') });
    const needed = wall.card(body, { x: 24, y: 160, w: 220, text: 'Report a found item', at: at(D, 'until') });
    wall.arrow(body, { from: [442, 186], to: [276, 186], at: at(D, 'found') });
    wall.label(body, { x: 280, y: 204, w: 164, text: 'Needs found items first', at: at(D, 'reported') });
    alert.addRow({ label: 'Depends on', text: 'Report a found item', at: at(D, 'write') });
    fx.bump(needed, at(D, 'report'), 0.06);
    sticker(body, 'Plan around it', { x: 600, y: 340, at: at(D, 'plan'), variant: 'gold', iconName: 'calendar' });
  }

  // ------------------------------------------------------------------
  // Negotiable: the need, not the design
  // ------------------------------------------------------------------

  function negotiableScene(stage) {
    const { picture, at, begin, end, sticker, us, wall } = stage;
    const N1 = 'negotiable/no_design';
    const N2 = 'negotiable/dropdown';
    const N3 = 'negotiable/better';
    const body = picture(N1, N3);
    us.criterion(body, { letter: 'N', at: at(N1, 'stands') });
    us.lamps(body, { at: begin(N1), done: ['I'], current: 'N', currentAt: at(N1, 'negotiable'), passAt: at(N3, 'outside') });

    // A promise to talk, not a contract.
    const talkUntil = end(N1);
    us.storyCard(body, 'alert', { x: 280, y: 96, w: 400, size: 'small', gwt: false, at: at(N1, 'story'), until: talkUntil });
    wall.speech(body, { x: 24, y: 112, w: 200, who: 'Student', text: 'I need my ID back fast', at: at(N1, 'needs'), until: talkUntil });
    wall.speech(body, { x: 704, y: 112, w: 200, who: 'Team', text: 'What would help most?', at: at(N1, 'talk'), until: talkUntil });
    sticker(body, 'A promise to talk', { x: 360, y: 300, at: at(N1, 'promise'), until: talkUntil, variant: 'gold', iconName: 'chat' });
    // Only the binder is crossed out, so its label stays readable.
    const contract = us.contract(body, { x: 790, y: 232, w: 100, at: at(N1, 'because'), until: talkUntil });
    us.crossOut(contract.querySelector('.ust-contract-art'), at(N1, 'contract'));
    // A design written into the story closes the other routes to the need.
    wall.note(body, { x: 40, y: 420, w: 130, text: 'The need', tone: 'pink', at: at(N1, 'written'), until: talkUntil });
    wall.note(body, { x: 730, y: 420, w: 140, text: 'A solution', tone: 'green', at: at(N1, 'written') + 0.9, until: talkUntil });
    routes(wall, body, { x: 228, y: 378, w: 484, h: 140, at: at(N1, 'written') + 0.2, until: talkUntil, blocked: [0, 1], blockAt: at(N1, 'blocks') });
    block(wall, body, { x: 370, y: 374, w: 200, h: 84, text: 'Design decision in the story', at: at(N1, 'blocks'), until: talkUntil });

    // A design decision on a card: the dropdown list.
    const card = us.storyCard(body, 'dropdown', {
      x: 24, y: 96, w: 440, size: 'small', at: at(N2, 'card'),
      fill: { role: at(N2, 'student'), want: at(N2, 'want'), why: at(N2, 'so') },
    });
    const [, how, list, better] = rowWords(card, 1, ['to ', 'pick the drop-off desk from a ', 'dropdown list', '']);
    wall.track(list, 'is-', [{ at: at(N2, 'dropdown2'), state: 'marked' }, { at: at(N3, 'how'), state: 'struck' }]);
    wall.track(how, 'is-', [{ at: at(N3, 'how'), state: 'struck' }]);
    const howStamp = card.stamp('How?', { at: at(N2, 'design'), color: 'red' });
    fx.fadeOut(howStamp, at(N3, 'better'));
    const app = us.phone(body, { x: 636, y: 84, at: at(N2, 'dropdown') });
    app.dropdown({ at: at(N2, 'dropdown'), openAt: at(N2, 'list') });
    // "It describes how the screen works": the screen it describes.
    fx.bump(app.node, at(N2, 'screen'), 0.03);
    wall.note(body, { x: 280, y: 380, w: 200, text: 'The need: say where I left it', tone: 'pink', at: at(N2, 'need'), until: at(N3, 'better') + 0.4 });

    // The fix: the need on the card, and a better way to meet it.
    better.classList.add('ust-words--new');
    kit.typewriter(better, ' say where I left it', at(N3, 'better'), 30);
    app.suggest({ at: at(N3, 'suggests'), confirmAt: at(N3, 'tap') });
    sticker(body, 'One tap', { x: 476, y: 250, at: at(N3, 'one'), variant: 'green', iconName: 'check' });
    wall.label(body, { x: 40, y: 340, text: 'All of that is how', at: at(N3, 'all') });
    [['Screen layout', 'screen', 40, 140], ['Database', 'databases', 226, 110], ['Algorithm', 'algorithms', 380, 110]]
      .forEach(([text, word, x, w]) => wall.note(body, { x, y: 390, w, text, at: at(N3, word) }));
    wall.note(body, { x: 40, y: 468, w: 280, text: 'Constraint: campus login', tone: 'cyan', tilt: 1, at: at(N3, 'campus') });
  }

  // ------------------------------------------------------------------
  // Valuable: helps a user by itself, and criteria that reach the goal
  // ------------------------------------------------------------------

  function valuableScene(stage) {
    const { picture, at, begin, end, sticker, us, wall } = stage;
    const V1 = 'valuable/value';
    const V2 = 'valuable/developer';
    const V3 = 'valuable/thin';
    const V4 = 'valuable/reach';
    const body = picture(V1, V4);
    us.criterion(body, { letter: 'V', at: at(V1, 'stands') });
    us.lamps(body, { at: begin(V1), done: ['I', 'N'], current: 'V', currentAt: at(V1, 'valuable'), failAt: at(V4, 'short'), passAt: at(V4, 'useful') });

    // Ranked by what helps users most; a card that helps no user can't be.
    const valueUntil = end(V1);
    wall.column(body, { x: 24, y: 96, w: 450, h: 292, title: 'Build first: what helps users most', at: at(V1, 'decides'), until: valueUntil });
    const RANKED = [['Get an alert', 'owner', 'value'], ['Report a found item', 'finder', 'user'], ['Prove the ID is mine', 'desk', 'useful']];
    const RANK_TIMES = [at(V1, 'helps'), at(V1, 'users'), at(V1, 'most')];
    RANKED.forEach(([text, who, word], i) => {
      const node = rankedCard(wall, body, { x: 520, y: 186 + i * 64, w: 370, text, who, rank: i + 1, rankAt: RANK_TIMES[i] + 0.5, at: at(V1, word), until: valueUntil });
      fx.moveTo(node, RANK_TIMES[i], 40 - 520, 0, 0.6);
    });
    rankedCard(wall, body, { x: 520, y: 186, w: 370, text: 'Sample data script', who: 'none', at: at(V1, 'card'), until: valueUntil });
    wall.slot(body, { x: 520, y: 266, w: 394, h: 86, text: 'Helps which user?', at: at(V1, 'ranked'), until: valueUntil });

    // A developer's card: would any user notice if it were dropped?
    const devUntil = end(V2);
    const dev = us.storyCard(body, 'developer', {
      x: 24, y: 96, w: 420, size: 'small', at: begin(V2) + 0.3, until: devUntil,
      fill: { role: at(V2, 'developer'), want: at(V2, 'want'), why: at(V2, 'so') },
    });
    wall.note(body, { x: 492, y: 100, w: 300, text: 'If we dropped it, would any user notice?', at: at(V2, 'would'), until: devUntil });
    ['owner', 'finder', 'desk'].forEach((who, i) => {
      const tag = wall.staged(body, `ust-tag ust-tag--${who}`, 500, 204 + i * 52, us.ROLES[who]);
      tag.style.width = '320px';
      wall.show(tag, at(V2, 'any') + i * 0.2, devUntil, 'rise');
      sticker(body, 'No', { x: 840, y: 204 + i * 52, at: at(V2, 'nobody') + i * 0.25, until: devUntil, variant: 'red', rotate: -4 });
    });
    dev.strike('role', at(V2, 'developers'));
    dev.stamp('Task', { at: at(V2, 'task'), color: 'red' });
    const host = us.storyCard(body, 'alert', { x: 24, y: 372, w: 450, size: 'small', gwt: false, lines: ['role', 'want'], at: at(V2, 'belongs'), until: devUntil });
    host.addRow({ label: 'Task', text: 'Sample data script', at: at(V2, 'needs') });
    sticker(body, 'Part of a story that needs it', { x: 496, y: 420, at: at(V2, 'story'), until: devUntil, variant: 'gold' });

    // A criterion that passes, and an alert that stops short of the goal.
    const app = us.phone(body, { x: 24, y: 84, at: at(V3, 'alert') });
    app.node.classList.add('ust-invest-phone');
    app.clear({ at: at(V3, 'alert') });
    const shown = app.alert({ at: at(V3, 'alert2'), title: 'Your item was found', detail: 'Pick up at: Library front desk', detailAt: at(V4, 'desk') });
    wall.track(shown.querySelector('.ust-phone-alert-detail'), 'is-', [{ at: at(V4, 'desk'), state: 'shown' }]);
    const criterion = criterionNote(wall, body, {
      // Below the scope frame's label, which straddles the frame's top edge (y 97 to 126).
      x: 348, y: 134, w: 272, keyword: 'Then', text: 'I get an alert that says “Your item was found”',
      at: at(V3, 'criterion'), passAt: at(V3, 'passes'), extra: { text: 'and names the pickup desk', at: at(V4, 'names') },
    });
    us.person(body, { who: 'owner', x: 352, y: 344, h: 176, pose: 'stand', at: at(V3, 'back'), poses: [{ at: at(V4, 'no'), state: 'pat' }, { at: at(V4, 'desk'), state: 'relieved' }] });
    sticker(body, '9:31', { x: 444, y: 372, at: at(V3, 'morning'), variant: 'white', iconName: 'timer' });
    const question = { x: 576, y: 420, w: 354, h: 90 };
    wall.slot(body, { ...question, text: 'Could you go and get your ID?', at: at(V3, 'go'), until: begin(V4) + 0.1 });
    sticker(body, 'Predict', { x: 640, y: 288, at: at(V3, 'go') + 0.3, until: begin(V4) + 0.1, variant: 'gold' });
    sticker(body, 'Pause and think', { x: 640, y: 350, at: at(V3, 'pause'), until: begin(V4) + 0.1, variant: 'cyan' });

    // The answer, and the scope that has to reach the goal.
    answer(wall, body, { ...question, text: 'No: the alert doesn’t say where', at: at(V4, 'no') + 0.3 });
    us.scope(body, { x: 334, y: 112, w: 300, h: 222, at: at(V4, 'scope'), growTo: { w: 604, at: at(V4, 'story2') } });
    const goal = us.goalFlag(body, { x: 740, y: 112, w: 150, text: 'Goal: get it back as soon as possible', at: at(V4, 'goal') });
    // The gap between the scope and the goal, until the scope grows across it.
    wall.arrow(body, { from: [646, 206], to: [730, 206], dashed: true, at: at(V4, 'stops'), until: at(V4, 'story2') });
    wall.label(body, { x: 644, y: 226, w: 90, text: 'Stops short', at: at(V4, 'short'), until: at(V4, 'story2') });
    // The alert says nothing about where; the criterion is what allowed that.
    fx.bump(app.node, at(V4, 'where'), 0.03);
    fx.bump(criterion, at(V4, 'acceptance'), 0.05);
    fx.bump(criterion, at(V4, 'criteria2'), 0.05);
    fx.bump(goal, at(V4, 'goal2'), 0.08);
    sticker(body, 'Useful by itself', { x: 600, y: 350, at: at(V4, 'useful'), variant: 'green', iconName: 'check' });
  }

  window.UserStoriesScenes = window.UserStoriesScenes || {};
  window.UserStoriesScenes.invest = function invest(stage) {
    investScene(stage);
    independentScene(stage);
    negotiableScene(stage);
    valuableScene(stage);
  };
})();

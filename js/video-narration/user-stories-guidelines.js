/*
 * Pictures for the last part of the User Stories video narration
 * (choreography: js/video-narration/user-stories.js; styles:
 * css/video-narration-user-stories-guidelines.css): the scenes
 * `guidelines` and `summary`.
 *
 * `guidelines` carries the lesson's third point, that INVEST is a set of
 * guidelines that help a team write better stories, not a law and not a
 * grade. Each of its ideas has one picture: a lens that passes over three
 * cards and finds where one might hurt the team (beside a gavel and a
 * report card, crossed out); context, the alert card unchanged while the
 * story it depends on has shipped; the trade-off, a balance between Smaller
 * and Still valuable while a card is cut into thinner and thinner slices;
 * and what to do with a card that misses a letter or two, ending on the
 * lesson's purpose, a team that builds the right thing.
 *
 * `summary` is for recall: it brings back the earlier pictures' objects (the
 * alert card with its three lines, its Given / When / Then panels inside the
 * scope frame, the six criteria as their definition plaques), so each idea
 * returns with the picture that taught it, and it ends on "Your turn!" and
 * the summary quiz's card, complete before the quiz opens over it.
 */
(function () {
  'use strict';

  const { fx, onFrame, progress, easeInOutCubic } = window.Timeline;

  window.UserStoriesScenes = window.UserStoriesScenes || {};
  window.UserStoriesScenes.guidelines = function guidelines(stage) {
    const { kit, wall, story, us, at, begin, picture, sticker, stamp, heading } = stage;
    const { el, place, icon } = kit;
    const ALL_LETTERS = us.CRITERIA.map((entry) => entry.letter);

    // ------------------------------------------------------------------
    // Pieces only this part draws
    // ------------------------------------------------------------------

    /**
     * An illustration with its name on a paper plate under it (the gavel,
     * "A law"), crossed out at `crossedAt`. `w` is the art's width. Returns
     * the piece.
     */
    function verdict(parent, name, { x, y, w, plateW = 130, label, at: when, crossedAt }) {
      const node = place(el('div', 'ust-verdict is-staged', parent), x, y);
      // As wide as the art or its plate, whichever is wider; the art is centered.
      node.style.width = `${Math.max(w, plateW)}px`;
      // The art sits in its own box inside the piece, so the piece (not the
      // art) is what the cross covers: the drawing and its plate together.
      us.art(node, name, { x: 0, y: 0, w, how: 'none' }).node.classList.add('ust-verdict-art');
      if (label) el('div', 'ust-plate ust-verdict-plate', node, label);
      wall.show(node, when, undefined, 'pop');
      if (crossedAt !== undefined) us.crossOut(node, crossedAt);
      return node;
    }

    /**
     * The lens, `w` wide: it glides through `path` = [{ at, x, y }] (its
     * box's top-left in body pixels), easing from each stop to the next over
     * `travel` seconds, and a paper plate naming it hangs on it at its last
     * stop. Drawn in an overlay, because it passes over the cards it
     * examines. Returns the piece.
     */
    function lens(parent, { w, label, path, travel = 0.7 }) {
      const node = place(el('div', 'ust-lens is-staged', parent), path[0].x, path[0].y);
      node.style.width = `${w}px`;
      us.art(node, 'lens', { x: 0, y: 0, w, how: 'none' });
      // The plate hangs on the lens once it has stopped, so no words cross the cards' words.
      const plate = el('div', 'ust-plate ust-lens-plate is-staged', node, label);
      fx.fadeIn(plate, path[path.length - 1].at + travel, 0.3);
      fx.fadeIn(node, path[0].at, 0.35);
      onFrame((t) => {
        let x = path[0].x;
        let y = path[0].y;
        for (let i = 1; i < path.length; i++) {
          const step = easeInOutCubic(progress(t, path[i].at, travel));
          x += (path[i].x - x) * step;
          y += (path[i].y - y) * step;
        }
        node.style.left = `${x.toFixed(1)}px`;
        node.style.top = `${y.toFixed(1)}px`;
      });
      return node;
    }

    /** A warning mark that the lens finds: a gold disc with the warning sign. */
    function warningMark(parent, { x, y, at: when }) {
      const node = place(el('div', 'ust-warn-mark is-staged', parent), x, y);
      node.append(icon('warning'));
      fx.pop(node, when, { from: 0.3 });
      return node;
    }

    /**
     * A prediction's answer, in its slot's place: the question again, and the
     * answer on a green chip. Returns the piece.
     */
    function answer(parent, { x, y, w, h, question, text, at: when }) {
      const node = place(el('div', 'ust-answer is-staged', parent), x, y);
      node.style.width = `${w}px`;
      node.style.minHeight = `${h}px`;
      el('span', 'ust-answer-question', node, question);
      el('b', 'ust-answer-chip', node, text);
      fx.pop(node, when, { from: 0.8 });
      return node;
    }

    /**
     * A story card cut into thinner and thinner slices: blank ruled paper
     * `h` tall, in strips `widths` wide that start as one card and part by
     * `gap` at each time in `cuts` (cut k opens between strip k and k + 1).
     * Returns { node, slices }.
     */
    function slicedCard(parent, { x, y, h, widths, gap = 14, at: when, cuts }) {
      const node = place(el('div', 'ust-sliced is-staged', parent), x, y);
      let left = 0;
      const slices = widths.map((w, i) => {
        const slice = place(el('div', `ust-slice${i === 0 ? ' ust-slice--first' : ''}${i === widths.length - 1 ? ' ust-slice--last' : ''}`, node), left, 0);
        slice.style.width = `${w}px`;
        slice.style.height = `${h}px`;
        // The pin stays on the strip where the whole card's middle was.
        if (i === 0) el('span', 'ust-slice-pin', slice);
        const home = left;
        left += w;
        return { slice, home };
      });
      const cutsAt = cuts.slice(0, widths.length - 1);
      onFrame((t) => {
        slices.forEach(({ slice, home }, i) => {
          let shift = 0;
          for (let k = 0; k < Math.min(i, cutsAt.length); k++) shift += gap * easeInOutCubic(progress(t, cutsAt[k], 0.4));
          slice.style.left = `${(home + shift).toFixed(1)}px`;
        });
      });
      node.style.width = `${left + gap * cutsAt.length}px`;
      node.style.height = `${h}px`;
      fx.pop(node, when, { from: 0.7 });
      return { node, slices: slices.map((entry) => entry.slice) };
    }

    /**
     * A gauge for a quality of the whole system: a dial with a needle that
     * swings to `value` (0 to 1) after `at`, and its name under it. `w` wide.
     * Returns the piece.
     */
    function gauge(parent, { x, y, w, label, value, at: when }) {
      const node = place(el('div', 'ust-gauge is-staged', parent), x, y);
      node.style.width = `${w}px`;
      const dial = kit.svg('svg', { class: 'ust-gauge-dial', viewBox: '0 0 160 92', 'aria-hidden': 'true' }, node);
      kit.svg('path', { class: 'ust-gauge-face', d: 'M10 84a70 70 0 0 1 140 0Z' }, dial);
      kit.svg('path', { class: 'ust-gauge-band ust-gauge-band--low', d: 'M22 84a58 58 0 0 1 17-41' }, dial);
      kit.svg('path', { class: 'ust-gauge-band ust-gauge-band--mid', d: 'M39 43a58 58 0 0 1 82 0' }, dial);
      kit.svg('path', { class: 'ust-gauge-band ust-gauge-band--high', d: 'M121 43a58 58 0 0 1 17 41' }, dial);
      const needle = kit.svg('path', { class: 'ust-gauge-needle', d: 'M77 84L80 30L83 84Z' }, dial);
      kit.svg('circle', { class: 'ust-gauge-hub', cx: 80, cy: 84, r: 8 }, dial);
      el('div', 'ust-gauge-label', node, label);
      onFrame((t) => {
        const turn = -80 + 160 * value * easeInOutCubic(progress(t, when + 0.3, 0.9));
        needle.style.rotate = `${turn.toFixed(1)}deg`;
      });
      fx.rise(node, when, { distance: 16, duration: 0.4 });
      return node;
    }

    /** Big words that invite the viewer in ("Your turn!"), centered in a box `w` wide at (x, y). */
    function bigWords(parent, { x, y, w, text, at: when }) {
      const node = place(el('div', 'ust-big-words is-staged', parent, text), x, y);
      node.style.width = `${w}px`;
      fx.slam(node, when, { from: 1.6, rotate: -2 });
      return node;
    }

    /** A line written onto a card that lights gold while the narrator names it. */
    function lightRow(row, from) {
      wall.track(row, 'ust-row--', [{ at: from, state: 'lit' }]);
    }

    // ------------------------------------------------------------------
    // guidelines/lens: a lens over the cards, not a gavel or a grade
    // ------------------------------------------------------------------
    {
      const cue = 'guidelines/lens';
      const body = picture(cue);
      us.lamps(body, { at: begin(cue) + 0.2, done: ALL_LETTERS });
      heading(body, 'A lens, not a law', { at: at(cue, 'guidelines') });
      // Three cards from the wall; the third one's action is vague.
      const CARDS = [
        { key: 'alert', x: 24, word: 'card' },
        { key: 'report', x: 334, word: 'six' },
        { key: 'quick', x: 644, word: 'criteria' },
      ];
      const cards = CARDS.map(({ key, x, word }) => us.storyCard(body, key, {
        x, y: 92, w: 292, size: 'small', lines: ['role', 'want'], gwt: false, at: at(cue, word),
      }));
      cards[2].highlight('want', at(cue, 'might'));
      warningMark(body, { x: 766, y: 350, at: at(cue, 'might') });
      wall.note(body, { x: 510, y: 352, w: 170, text: 'Might hurt the team later', tone: 'pink', at: at(cue, 'hurt') });
      verdict(body, 'gavel', { x: 24, y: 334, w: 120, label: 'A law', at: at(cue, 'not'), crossedAt: at(cue, 'law') + 0.2 });
      verdict(body, 'reportCard', { x: 172, y: 326, w: 92, label: 'A grade', at: at(cue, 'give'), crossedAt: at(cue, 'grade') + 0.2 });
      sticker(body, 'Depends on context', { x: 330, y: 466, variant: 'gold', iconName: 'eye', at: at(cue, 'context') });
      // The lens glides over each card in turn, stops on the third, and
      // settles over the warning it found.
      lens(us.overlay(body), {
        w: 150,
        label: 'INVEST',
        path: [
          { at: at(cue, 'lens'), x: 95, y: 110 },
          { at: at(cue, 'shows'), x: 405, y: 110 },
          { at: at(cue, 'story'), x: 715, y: 110 },
          { at: at(cue, 'later'), x: 730, y: 314 },
        ],
      });
    }

    // ------------------------------------------------------------------
    // guidelines/flip and tradeoff: same card, new situation; then the
    // balance between Smaller and Still valuable
    // ------------------------------------------------------------------
    {
      const flip = 'guidelines/flip';
      const trade = 'guidelines/tradeoff';
      const body = picture(flip, trade);
      const lamps = us.lamps(body, { at: begin(flip) + 0.2, done: ['N', 'V', 'E', 'S', 'T'] });
      // Lamp I is the question: lit while asked, checked only once answered.
      lamps.light(0, at(flip, 'independent'), 'on');
      lamps.light(0, at(trade, 'yes') + 0.3, 'pass');

      const leave = at(trade, 'you');
      const report = us.storyCard(body, 'report', { x: 24, y: 120, w: 400, title: 'Report a found item', at: at(flip, 'report'), until: leave });
      report.stamp('Shipped', { at: at(flip, 'shipped'), color: 'green', rotate: -4 });
      const alert = us.storyCard(body, 'alert', { x: 452, y: 150, w: 484, gwt: false, at: at(flip, 'alert'), until: leave });
      // The line the Independent scene wrote onto the card is already there.
      lightRow(alert.addRow({ label: 'Depends on', text: 'Report a found item', at: begin(flip) - 1.5 }), at(flip, 'depends'));
      wall.note(body, { x: 560, y: 86, w: 250, text: 'Not a word changed', at: at(flip, 'not'), until: at(trade, 'situation') });
      wall.slot(body, { x: 24, y: 8, w: 500, h: 66, text: 'Independent now?', at: at(flip, 'is'), until: at(trade, 'yes') });
      sticker(body, 'Predict', { x: 40, y: 452, variant: 'cyan', iconName: 'question', at: at(flip, 'pause'), until: at(trade, 'yes') });
      sticker(body, 'Pause and think', { x: 214, y: 452, variant: 'gold', at: at(flip, 'here'), until: at(trade, 'yes') });

      answer(body, { x: 24, y: 8, w: 500, h: 66, question: 'Independent now?', text: 'Yes', at: at(trade, 'yes') });
      wall.note(body, { x: 560, y: 86, w: 250, text: 'Same card, new situation', tone: 'green', at: at(trade, 'situation') });

      // The trade-off: slicing makes a story smaller until a slice stops
      // being valuable; the beam tips each way, then settles level.
      const scale = place(el('div', 'ust-balance', body), 0, 0);
      wall.balance(scale, {
        x: 680, y: 262, beam: 320, at: at(trade, 'criteria'),
        pans: [
          { w: 200, title: 'Smaller', text: 'Fits a sprint, feedback sooner', at: at(trade, 'pull') },
          { w: 200, title: 'Still valuable', text: 'Helps a user by itself', at: at(trade, 'pull') + 0.2 },
        ],
        tilts: [
          { at: at(trade, 'against'), angle: -5 },
          { at: at(trade, 'other'), angle: 5 },
          { at: at(trade, 'keep'), angle: 0 },
          { at: at(trade, 'smaller'), angle: -6 },
          { at: at(trade, 'no'), angle: -11 },
          { at: at(trade, 'balance'), angle: 0 },
        ],
      });
      wall.label(body, { x: 40, y: 186, text: 'Keep slicing', at: at(trade, 'keep') });
      slicedCard(body, {
        x: 40, y: 236, h: 112, widths: [130, 80, 48, 26], at: at(trade, 'keep'),
        cuts: [at(trade, 'slicing') + 0.2, at(trade, 'smaller'), at(trade, 'point')],
      });
      stamp(body, 'No value', { x: 196, y: 366, small: true, rotate: -4, at: at(trade, 'no') });
      wall.label(body, { x: 430, y: 176, w: 510, text: 'As small as possible, while still valuable', at: at(trade, 'small') });
    }

    // ------------------------------------------------------------------
    // guidelines/good_enough: keep the card, weigh the cost, write it down
    // ------------------------------------------------------------------
    {
      const cue = 'guidelines/good_enough';
      const body = picture(cue);
      const lamps = us.lamps(body, { at: begin(cue) + 0.2, done: ['N', 'V', 'E', 'T'] });
      lamps.light(0, at(cue, 'one'), 'warn');
      lamps.light(4, at(cue, 'two'), 'warn');
      const card = us.storyCard(body, 'alert', { x: 556, y: 90, w: 384, gwt: false, at: begin(cue) + 0.3 });
      lightRow(card.addRow({ label: 'Depends on', text: 'Report a found item', at: at(cue, 'down') }), at(cue, 'dependency'));
      heading(body, 'Don’t throw it out', { at: at(cue, 'do') });
      const bin = us.art(body, 'trash', { x: 440, y: 300, w: 90, how: 'pop', at: at(cue, 'throw') });
      us.crossOut(bin.node, at(cue, 'out') + 0.2);
      const STEPS = [
        { text: '1 What will it cost the team?', word: 'ask', tone: undefined },
        { text: '2 Fix what is cheap to fix', word: 'fix', tone: 'green' },
        { text: '3 Write down the rest', word: 'write', tone: 'cyan' },
      ];
      STEPS.forEach(({ text, word, tone }, i) => wall.note(body, { x: 24, y: 96 + i * 68, w: 380, text, tone, at: at(cue, word) }));
      sticker(body, 'Good enough to build', { x: 40, y: 340, variant: 'green', iconName: 'check', at: at(cue, 'perfect') });
      const goal = wall.banner(body, { x: 160, y: 436, w: 606, title: 'The goal', text: 'A team that builds the right thing', at: at(cue, 'but') });
      goal.classList.add('ust-goal-banner');
    }

    // ------------------------------------------------------------------
    // summary/recap_story: the alert story, its parts named
    // ------------------------------------------------------------------
    {
      const cue = 'summary/recap_story';
      const body = picture(cue);
      const card = us.storyCard(body, 'alert', { x: 24, y: 20, w: 560, gwt: false, at: begin(cue) + 0.3 });
      card.node.classList.add('ust-recap-card');
      // A tag beside each line as the narrator names it, on the line's own row.
      const PARTS = [
        { key: 'role', text: 'The role: step into their shoes', word: 'role' },
        { key: 'want', text: 'The action', word: 'action' },
        { key: 'why', text: 'The goal', word: 'goal' },
      ];
      PARTS.forEach(({ key, text, word }, i) => {
        card.highlight(key, at(cue, word));
        const tag = place(el('div', 'ust-part-tag is-staged', body, text), 604, 20 + 40 * (i + 1) + 4);
        fx.slideIn(tag, at(cue, word), { dx: 24, duration: 0.35 });
      });
      sticker(body, 'Small and informal: a promise to talk', { x: 24, y: 462, variant: 'gold', at: at(cue, 'informal') });
      us.scope(body, { x: 24, y: 226, w: 912, h: 180, at: at(cue, 'acceptance') });
      const criteria = us.STORIES.alert.gwt.map((line) => line.split(' '));
      story.gwt(body, {
        x: 40, y: 242, w: 880, at: at(cue, 'given') - 0.2,
        steps: criteria.map(([key, ...words], i) => ({ key, text: words.join(' '), at: at(cue, ['given', 'when', 'then'][i]) })),
      });
      wall.label(body, { x: 24, y: 418, text: 'Acceptance criteria define the scope', at: at(cue, 'define') });
    }

    // ------------------------------------------------------------------
    // summary/recap_invest: the six definition plaques, each checked
    // ------------------------------------------------------------------
    {
      const cue = 'summary/recap_invest';
      const body = picture(cue);
      heading(body, 'Six criteria', { at: begin(cue) + 0.2 });
      const lamps = us.lamps(body, { at: begin(cue) + 0.2 });
      sticker(body, 'Guidelines, weighed in context', { x: 260, y: 430, variant: 'gold', iconName: 'eye', at: at(cue, 'things') });
      // Each letter arrives on its name and is checked on its meaning's last word.
      const TIMES = [
        ['independent', 'order'], ['negotiable', 'design'], ['valuable', 'itself'],
        ['estimable', 'it4'], ['small', 'valuable2'], ['testable', 'fail'],
      ];
      ALL_LETTERS.forEach((letter, i) => {
        const [name, last] = TIMES[i];
        const column = Math.floor(i / 3);
        us.criterion(body, { letter, x: 24 + column * 468, y: 104 + (i % 3) * 100, w: 444, at: at(cue, name), checkAt: at(cue, last) });
        lamps.light(i, at(cue, name), 'on');
        lamps.light(i, at(cue, last), 'pass');
      });
    }

    // ------------------------------------------------------------------
    // summary/limits: what stories cannot carry, then the viewer's turn
    // ------------------------------------------------------------------
    {
      const cue = 'summary/limits';
      const body = picture(cue);
      const turn = at(cue, 'turn');
      // Left half: what stories carry, and what needs other kinds of
      // requirements. It stays to the end, so the still and the printed
      // notes keep it beside the invitation.
      const frame = wall.frame(body, { x: 24, y: 44, w: 500, h: 222, label: 'What the software does for a user', at: at(cue, 'software') });
      frame.classList.add('ust-limits-frame');
      us.storyCard(body, 'alert', { x: 54, y: 70, w: 440, size: 'small', gwt: false, at: begin(cue) + 0.2 });
      sticker(body, 'Other kinds of requirements', { x: 30, y: 284, variant: 'pink', at: at(cue, 'other') });
      const GAUGES = [
        { x: 24, label: 'Reliability', value: 0.85, word: 'reliability' },
        { x: 186, label: 'Performance under load', value: 0.6, word: 'performance' },
      ];
      GAUGES.forEach(({ x, label, value, word }) => gauge(body, { x, y: 346, w: 150, label, value, at: at(cue, word) }));
      wall.note(body, { x: 350, y: 350, w: 150, text: 'Exact logic of safety-critical systems', tone: 'pink', at: at(cue, 'exact') });

      // Right half, from "turn": the invitation and the summary quiz.
      bigWords(body, { x: 556, y: 40, w: 380, text: 'Your turn!', at: turn });
      wall.listCard(body, {
        x: 556, y: 156, w: 380, iconName: 'question', title: 'Summary quiz', text: 'A brand-new app: a campus gear desk',
        at: at(cue, 'summary'),
        items: [
          { text: 'New roles, new stories', at: at(cue, 'app'), iconName: 'card' },
          { text: 'Help its team build the right thing', at: at(cue, 'help'), iconName: 'flag' },
        ],
      });
      kit.confetti(wall.overlay(body), { x: 746, y: 110, at: turn + 0.1, count: 50, seed: 5 });
    }
  };
})();

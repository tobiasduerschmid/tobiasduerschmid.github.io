/*
 * Scenes of the Quality attribute scenarios video narration: use, summary
 * (what scenarios are for, and the recap). Entry point and helpers:
 * quality-scenarios.js; pieces: ScenarioKit (stage.scenario); illustrations:
 * ScenarioArt (stage.art); styles: the practice section of
 * css/video-narration-quality-scenarios-scenes.css.
 *
 *   use      scenarios at work: one scenario, then a collection of them
 *            under their qualities, each rated twice in words, and the
 *            utility tree that arranges the ratings, from its root down to
 *            them; and, in operation, a service level objective, a load
 *            test, and fault injection.
 *   summary  the recap, on the pictures the lesson built: the floor plan with
 *            its furniture and walls, a checklist that lights the part each
 *            check is about, and the ending: a quality word turned into
 *            ranked scenarios, and the opening's phone, now with confirmed
 *            seats.
 *
 * Local pieces, used only here (documented where they are built):
 * ratedScenario, sloChart, rankedChip, partTag.
 *
 * Layout: the 960x540 picture body; nothing readable within 12px of an edge.
 */
(function () {
  'use strict';

  const scenes = window.QualityScenarioScenes = window.QualityScenarioScenes || {};
  const { onFrame, progress } = window.Timeline;
  const { el, svg, place } = window.SongKit;
  const wall = window.WallKit;
  const scenario = window.ScenarioKit;

  /** The scenarios the lesson ranks: one per quality, as the utility tree rates them and the recap ranks them. */
  const BRANCHES = [
    { quality: 'Performance', iconName: 'hourglass', refinement: 'Buying at peak', scenario: 'Fans at peak', importance: 'High', difficulty: 'High' },
    { quality: 'Availability', iconName: 'shield', refinement: 'Service failures', scenario: 'Code service stops', importance: 'High', difficulty: 'Medium' },
    { quality: 'Modifiability', iconName: 'pencil', refinement: 'New ways to sell', scenario: 'Add a lottery sale', importance: 'Medium', difficulty: 'Medium' },
  ];
  /** A scenario chip's height (css .qs-chip), so pieces can stand under one. */
  const CHIP_H = 44;
  /** The SLO chart's measurements in its 100 x 60 box: they wander, always under the limit at y 26. */
  const SLO_READINGS = [[4, 48], [12, 44], [20, 47], [28, 40], [36, 45], [44, 38], [52, 43], [60, 36], [68, 42], [76, 39], [84, 44], [92, 37], [98, 41]];

  // ------------------------------------------------------------------
  // Local pieces
  // ------------------------------------------------------------------

  /**
   * A rated scenario, a utility tree's leaf: a scenario chip (`text`) at
   * (x, y), `w` wide, and under it a paper card with one row per rating
   * (ratings = [{ label, value, at }], value High or Medium, written in
   * words). `lit` outlines the whole leaf during [from, to).
   */
  function ratedScenario(parent, { x, y, w, text, ratings, at, lit }) {
    const node = place(el('div', 'qs-leaf', parent), x, y);
    node.style.width = `${w}px`;
    scenario.chip(node, { x: 0, y: 0, w, text, at });
    const card = el('div', 'qs-ratings is-staged', node);
    card.style.marginTop = `${CHIP_H + 10}px`;
    ratings.forEach(({ label, value, at: when }) => {
      const row = el('div', 'qs-rating is-staged', card);
      el('span', 'qs-rating-label', row, label);
      el('b', `qs-rating-value qs-rating-value--${value.toLowerCase()}`, row, value);
      wall.show(row, when, undefined, 'rise');
    });
    wall.show(card, ratings[0].at, undefined, 'rise');
    if (lit) wall.lit(node, [lit]);
    return node;
  }

  /**
   * A service level objective watched over time, at (x, y), `w` by `h`: a
   * dashed limit line labeled `limit`, and a line of measurements that keeps
   * drawing from `drawAt` for `drawFor` seconds, always under the limit.
   */
  function sloChart(parent, { x, y, w, h, limit, at, drawAt, drawFor }) {
    const node = wall.staged(parent, 'qs-slo', x, y);
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    el('span', 'qs-slo-limit', node, limit);
    const art = svg('svg', { class: 'qs-slo-art', viewBox: '0 0 100 60', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, node);
    svg('path', { class: 'qs-slo-axis', d: 'M1 4 V59 H100' }, art);
    svg('path', { class: 'qs-slo-threshold', d: 'M1 26 H100' }, art);
    const readings = svg('path', { class: 'qs-slo-line' }, art);
    let drawn;
    onFrame((t) => {
      // The line runs as far as the measurements have come: `reached` readings along.
      const reached = (SLO_READINGS.length - 1) * progress(t, drawAt, drawFor);
      if (reached === drawn) return;
      drawn = reached;
      const whole = Math.floor(reached);
      const points = SLO_READINGS.slice(0, whole + 1);
      const next = SLO_READINGS[whole + 1];
      if (next) {
        const [ax, ay] = SLO_READINGS[whole];
        const f = reached - whole;
        points.push([ax + (next[0] - ax) * f, ay + (next[1] - ay) * f]);
      }
      readings.setAttribute('d', `M${points.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join(' L')}`);
    });
    return wall.show(node, at, undefined, 'fade');
  }

  /** A scenario chip with its rank in a disk before it (`rankAt`: the rank pops in later). */
  function rankedChip(parent, { x, y, w, rank, text, at, rankAt }) {
    const disk = wall.staged(parent, 'qs-rank', x, y + 2, String(rank));
    wall.show(disk, rankAt, undefined, 'pop');
    return scenario.chip(parent, { x: x + 50, y, w: w - 50, text, at });
  }

  /** A part's name on its paper, `w` wide at (x, y), lit during `lit` intervals. */
  function partTag(parent, { x, y, w, part, at, lit }) {
    const node = wall.staged(parent, `qs-part-tag ${scenario.partClass(part)}`, x, y);
    node.style.width = `${w}px`;
    scenario.partName(node, part);
    if (lit) wall.lit(node, lit);
    return wall.show(node, at, undefined, 'rise');
  }

  // ------------------------------------------------------------------
  // Rank, then test in operation
  // ------------------------------------------------------------------

  scenes.use = function use({ picture, at, end, wall, arch, art, scenario, sticker }) {
    // Rank: one scenario, then the collection under its qualities, rated
    // twice each; then the utility tree grows from its root down to them.
    const prioritize = 'use/prioritize';
    const a = picture(prioritize);
    const COLUMNS = [168, 480, 792];
    const LEVEL = { root: 12, quality: 116, refinement: 210, leaf: 280 };
    const LEAF_W = 280;
    const line = (from, to, when) => arch.wire(a, { from, to, tone: 'line', head: false, at: when });
    const collection = at(prioritize, 'collection');
    const tree = at(prioritize, 'tree');
    arch.card(a, { x: 390, y: LEVEL.root, w: 180, title: 'Utility', iconName: 'target', at: at(prioritize, 'utility') });
    arch.tag(a, { x: 628, y: 30, text: 'A utility tree', tone: 'gold', at: at(prioritize, 'utility') });
    line([480, 78], [480, 96], tree);
    line([168, 96], [792, 96], tree + 0.1);
    BRANCHES.forEach((branch, i) => {
      const cx = COLUMNS[i];
      const quality = at(prioritize, 'quality') + i * 0.15;
      const branchAt = tree + 0.2 + i * 0.15;
      line([cx, 96], [cx, LEVEL.quality - 2], branchAt);
      arch.card(a, { x: cx - 130, y: LEVEL.quality, w: 260, title: branch.quality, iconName: branch.iconName, at: quality });
      line([cx, LEVEL.quality + 66], [cx, LEVEL.refinement - 2], branchAt);
      arch.tag(a, { x: cx - 120, y: LEVEL.refinement, w: 240, text: branch.refinement, at: branchAt }).classList.add('qs-tree-refinement');
      line([cx, LEVEL.refinement + 36], [cx, LEVEL.leaf - 2], branchAt);
      ratedScenario(a, {
        x: cx - LEAF_W / 2, y: LEVEL.leaf, w: LEAF_W, text: branch.scenario, at: i === 0 ? at(prioritize, 'scenario') : collection + (i - 1) * 0.15,
        ratings: [
          { label: 'Importance', value: branch.importance, at: at(prioritize, 'importance') + i * 0.15 },
          { label: 'Difficulty', value: branch.difficulty, at: at(prioritize, 'difficulty') + i * 0.15 },
        ],
        lit: i === 0 ? [at(prioritize, 'high'), end(prioritize)] : undefined,
      });
    });
    // The tree has room for one scenario per quality, so the tag says that more belong to each.
    arch.tag(a, { x: 372, y: 462, text: 'A quality is a collection of scenarios: one of each is shown', at: collection });
    sticker(a, 'Design here first', { x: 44, y: 456, at: at(prioritize, 'design'), variant: 'gold', iconName: 'target' });

    // In operation: a measure checked continuously, and stimuli made on purpose.
    const practice = 'use/practice';
    const b = picture(practice);
    const CARD = { y: 12, h: 398 };
    const slo = wall.listCard(b, {
      x: 16, w: 340, ...CARD, title: 'Service level objective (SLO)', iconName: 'chart', at: at(practice, 'service'),
      items: [
        { text: 'Under whatever load the live system meets', at: at(practice, 'whatever') },
        { text: '99% of requests within 100\u00a0ms', at: at(practice, 'ninety') },
      ],
    });
    // The measurements keep drawing until the last word of the speech.
    const checked = at(practice, 'checked');
    sloChart(slo, { x: 18, y: 224, w: 300, h: 92, limit: 'Limit: 100\u00a0ms', at: at(practice, 'measure'), drawAt: checked, drawFor: at(practice, 'servers') - checked });
    scenario.verdict(slo, { x: 18, y: 334, kind: 'pass', text: 'Meeting the objective', at: at(practice, 'milliseconds') });
    wall.banner(b, { x: 24, y: 428, w: 878, title: '', text: 'You can create a stimulus on purpose.', at: at(practice, 'create') });

    const simulated = at(practice, 'simulates');
    const load = wall.listCard(b, {
      x: 370, w: 280, ...CARD, title: 'Load test', iconName: 'team', at: at(practice, 'load2'),
      items: [{ text: 'Simulates the fans', at: simulated }],
    });
    art.crowd(load, { x: 20, y: 150, h: 84, groups: [{ kind: 'fan', count: 8, at: simulated }] });
    arch.queue(load, {
      x: 20, y: 318, slots: 4, size: 28, label: 'Queue', at: simulated,
      fills: [1, 2, 3, 4].map((count) => ({ at: simulated + 0.4 + count * 0.6, count })),
    });
    // Simulated fans stream down an arrow into the queue.
    wall.arrow(load, { from: [84, 246], to: [84, 310], at: simulated });
    arch.stream(load, { path: [[84, 246], [84, 302]], at: simulated + 0.2, until: at(practice, 'fault'), every: 0.45, size: 22, kind: 'event' });

    const faults = wall.listCard(b, {
      x: 664, w: 280, ...CARD, title: 'Fault injection', iconName: 'bolt', at: at(practice, 'fault'),
      items: [{ text: "Netflix's Chaos Monkey shuts down servers", at: at(practice, 'netflixs') }],
    });
    [0, 1, 2].forEach((i) => arch.card(faults, {
      x: 14, y: 172 + i * 74, w: 248, title: `Server ${i + 1}`, iconName: 'database', at: at(practice, 'chaos') + i * 0.12,
      states: [{ at: -Infinity, state: 'busy', sub: 'Serving' }, ...(i === 1 ? [{ at: at(practice, 'shuts'), state: 'down', sub: 'Shut down' }] : [])],
    }));
  };

  // ------------------------------------------------------------------
  // Recap
  // ------------------------------------------------------------------

  scenes.summary = function summary({ picture, at, begin, end, wall, arch, scenario, art, sticker }) {
    // Features are furniture; quality attributes are the load-bearing walls.
    const walls = 'summary/recap_walls';
    const a = picture(walls);
    const F = art.FURNITURE;
    const features = (i) => at(walls, 'features') + i * 0.2;
    const plan = art.floorPlan(a, {
      x: 290, y: 64, w: 380, at: begin(walls) + 0.1,
      furniture: [
        { ...F.table, label: 'Seat map', at: features(0) },
        { ...F.shelf, label: 'Cart', at: features(1) },
        { ...F.counter, label: 'Checkout', at: features(2) },
      ],
      lit: [['north', 'quality'], ['east', 'attributes'], ['west', 'load'], ['south', 'walls']].map(([name, word]) => ({ wall: name, at: at(walls, word) })),
    });
    /** How far along a vertical wall (0..1) a leader at stage height y meets it. */
    const alongAt = (y) => (y - plan.point(0, 24)[1]) / (372 * plan.scale);
    const north = plan.anchor('north', 0.3);
    const south = plan.anchor('south', 0.8);
    const LABEL_W = 230;
    art.wallLabel(a, plan, { wall: 'north', along: 0.3, x: 24, y: 22, w: LABEL_W, via: [[north[0], 44]], name: 'Performance', at: at(walls, 'quality') });
    art.wallLabel(a, plan, { wall: 'east', along: alongAt(152), x: 706, y: 130, w: LABEL_W, name: 'Availability', at: at(walls, 'attributes') });
    art.wallLabel(a, plan, { wall: 'west', along: alongAt(222), x: 24, y: 200, w: LABEL_W, name: 'Modifiability', at: at(walls, 'load') });
    art.wallLabel(a, plan, {
      wall: 'south', along: 0.8, x: 706, y: 270, w: LABEL_W, via: [[692, 292], [692, south[1] + 18], [south[0], south[1] + 18]], name: 'Security', at: at(walls, 'walls'),
    });
    arch.tag(a, { x: 24, y: 376, text: 'Features: furniture', at: at(walls, 'furniture') });
    arch.tag(a, { x: 264, y: 376, text: 'Qualities: load-bearing walls', tone: 'gold', at: at(walls, 'walls') });
    arch.tag(a, { x: 626, y: 376, text: 'Changed late: rebuilt', tone: 'red', at: at(walls, 'late') });
    wall.banner(a, { x: 24, y: 440, w: 878, title: '', text: 'Decide which qualities matter, and how much of each is enough, before the structure is built.', at: at(walls, 'decide') });

    // Seven checks, each lighting the part it is about.
    const check = 'summary/recap_check';
    const b = picture(check);
    const checks = [
      ['A named source', 'name', 'source'],
      ['One stimulus, with a number', 'one', 'stimulus'],
      ['An environment beyond the kindest one', 'environment', 'environment'],
      ['A specific artifact', 'artifact', 'artifact'],
      ['A response that states an outcome, not a solution', 'response', 'response'],
      ['A measure a test can check', 'test', 'measure'],
      ['Numbers the stakeholders agreed to', 'stakeholders', 'measure'],
    ].map(([text, word, part]) => ({ text, part, at: at(check, word) }));
    wall.checklist(b, {
      x: 24, y: 12, w: 572, title: 'Check each part of a scenario', at: at(check, 'scenario'),
      items: checks.map(({ text, at: when }) => ({ text, at: when, checkAt: when + 0.5 })),
    });
    scenario.PARTS.forEach(({ key }, i) => {
      const first = checks.findIndex((each) => each.part === key);
      const after = checks.slice(first).findIndex((each) => each.part !== key);
      const until = after < 0 ? end(check) : checks[first + after].at;
      partTag(b, { x: 664, y: 36 + i * 76, w: 272, part: key, at: at(check, 'part') + i * 0.08, lit: [[checks[first].at, until]] });
    });

    // The ending: a quality word turned into ranked scenarios, and the opening's phone, now confirmed.
    const next = 'summary/recap_next';
    const c = picture(next);
    art.person(c, { x: 40, y: 170, h: 220, kind: 'stakeholder', look: 1, at: at(next, 'someone') });
    wall.speech(c, { x: 24, y: 16, w: 290, text: 'The system must handle high demand.', at: at(next, 'system') });
    [['Be secure.', 'secure', 190], ['Easy to change.', 'easy', 270]].forEach(([text, word, top]) => {
      wall.speech(c, { x: 150, y: top, w: 160, text, small: true, at: at(next, word) }).classList.add('qs-speech--left');
    });
    sticker(c, 'Do not just nod', { x: 24, y: 432, at: at(next, 'nod'), variant: 'white', iconName: 'question' });
    wall.arrow(c, { from: [352, 58], to: [396, 58], at: at(next, 'ask') });
    arch.tag(c, { x: 404, y: 40, text: 'Ask the six questions', tone: 'gold', at: at(next, 'ask') });
    wall.arrow(c, { from: [530, 84], to: [530, 130], at: at(next, 'write') });
    BRANCHES.forEach(({ scenario: text }, i) => rankedChip(c, {
      x: 380, y: 142 + i * 58, w: 320, rank: i + 1, text, at: at(next, 'write') + 0.2 + i * 0.15, rankAt: at(next, 'rank') + i * 0.15,
    }));
    wall.arrow(c, { from: [530, 322], to: [530, 368], at: at(next, 'know') });
    wall.banner(c, { x: 380, y: 380, w: 300, title: 'Then you will', text: 'Know before the big morning, not during it', at: at(next, 'know') });
    art.phone(c, {
      x: 736, y: 20, w: 200, at: begin(next) + 0.2,
      screens: [{ at: begin(next) + 0.2, screen: 'queue' }, { at: at(next, 'morning'), screen: 'confirmed' }],
      queue: { from: 0.05, to: 0.9, slowAt: at(next, 'morning') },
    });
  };
})();

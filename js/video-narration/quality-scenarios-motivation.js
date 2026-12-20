/*
 * Scenes of the Quality attribute scenarios video narration: presale, walls
 * (the lesson's motivation). Entry point and helpers: quality-scenarios.js;
 * illustrations: quality-scenarios-art.js (stage.art).
 *
 *   presale  the lesson's purpose (a user story says what a system should
 *            do; this lesson asks how well); a fan's phone through the
 *            presale morning (queue, cart, lost cart); the company's own
 *            figures over a crowd of fans, bots, and fans without codes,
 *            ending on what went wrong; every feature checked, and what fell
 *            short defined as a quality attribute, with its stakeholders and
 *            four examples.
 *   walls    the building metaphor on one floor plan: a quality is harder to
 *            add later than a feature, because features are furniture that
 *            is carried in through the doors; quality attributes are the
 *            load-bearing walls, lit and named one by one with the structural
 *            decision each rests on; changing a quality late is rebuilding, a
 *            wall being moved (Twitter's before and after, in C&C views); and
 *            the qualities compete on a balance.
 *
 * Layout: the 960x540 picture body; nothing readable within 12px of an edge.
 */
(function () {
  'use strict';

  const scenes = window.QualityScenarioScenes = window.QualityScenarioScenes || {};

  // ------------------------------------------------------------------
  // The presale
  // ------------------------------------------------------------------

  scenes.presale = function presale({ picture, at, wall, arch, art, sticker, stamp, HEADINGS }) {
    // The lesson's purpose: a user story says what a system should do; this
    // lesson is about how well it does it. The opening frame, so it stays sparse.
    const purpose = 'presale/purpose';
    const o = picture(purpose, purpose, [HEADINGS.lesson]);
    arch.tag(o, { x: 24, y: 70, text: 'User story', at: at(purpose, 'user') });
    wall.card(o, { x: 24, y: 116, w: 360, text: 'As a fan, I want to buy tickets, so that I can see the show.', at: at(purpose, 'stories') });
    arch.tag(o, { x: 24, y: 196, text: 'What a system should do', tone: 'green', at: at(purpose, 'what') });
    wall.arrow(o, { from: [420, 156], to: [464, 156], at: at(purpose, 'how') });
    wall.listCard(o, { x: 476, y: 116, w: 460, title: 'How well must it do that?', iconName: 'question', at: at(purpose, 'how') });
    wall.note(o, { x: 492, y: 230, w: 170, text: 'Harder to write', at: at(purpose, 'harder') });
    wall.note(o, { x: 712, y: 230, w: 190, text: 'Shapes the architecture', tilt: 2, at: at(purpose, 'shape') });
    wall.banner(o, { x: 120, y: 384, w: 720, title: 'Goal', text: 'A requirement that a test can check.', at: at(purpose, 'end') });

    // The morning: a fan with a code, the phone, and the three steps beside it.
    const queue = 'presale/queue';
    const a = picture(queue);
    art.phone(a, {
      x: 316, y: 30, w: 252,
      screens: [
        { at: at(queue, 'opened'), screen: 'open' },
        { at: at(queue, 'joined'), screen: 'queue' },
        { at: at(queue, 'cart'), screen: 'cart' },
        { at: at(queue, 'lost'), screen: 'error' },
      ],
      queue: { from: 0.06, to: 0.22, slowAt: at(queue, 'waited') },
    });
    sticker(a, 'Presale morning', { x: 20, y: 30, at: at(queue, 'presale'), variant: 'gold', iconName: 'calendar' });
    art.person(a, { x: 86, y: 118, h: 284, kind: 'fan', look: 0, at: at(queue, 'fans') });
    arch.tag(a, { x: 52, y: 426, text: 'Presale code', tone: 'gold', at: at(queue, 'code') });
    const steps = [['Joined the queue', 'joined'], ['Seats in the cart', 'cart'], ['Cart lost', 'lost']];
    steps.forEach(([text, word], i) => wall.card(a, {
      x: 614, y: 106 + i * 118, w: 300, rank: i + 1, text, tone: i === 2 ? 'blocked' : undefined, at: at(queue, word),
    }));

    // The numbers: the company's own figures, who arrived, and the question
    // the next picture answers.
    const numbers = 'presale/numbers';
    const b = picture(numbers);
    [
      { label: 'Invited fans', value: '1.5 million', note: 'About, by the company’s count', word: 'invited' },
      { label: 'Total system requests', value: '3.5 billion', note: '4 times the previous peak', tone: 'warn', word: 'three' },
      { label: 'Interactions with issues', value: '15%', note: 'About, by its own estimate', tone: 'bad', word: 'fifteen' },
    ].forEach(({ word, ...figure }, i) => art.tally(b, { x: 16 + i * 312, y: 24, w: 304, ...figure, at: at(numbers, word) }));
    const crowd = art.crowd(b, {
      x: 36, y: 262, h: 152,
      groups: [
        { kind: 'fan', count: 10, at: at(numbers, 'fans') },
        { kind: 'bot', count: 12, at: at(numbers, 'bots') },
        { kind: 'uninvited', count: 8, at: at(numbers, 'without') },
      ],
    });
    [['Fans with codes', 'gold', 'fans'], ['Bots', 'red', 'bots'], ['Fans without codes', 'plain', 'without']].forEach(([text, tone, word], i) => {
      const group = crowd.groups[i];
      arch.tag(b, { x: group.x, y: 212, text, tone, at: at(numbers, word) });
    });
    arch.tag(b, { x: 548, y: 466, text: "Figures from the company's own report", at: at(numbers, 'company') });
    wall.listCard(b, { x: 24, y: 428, w: 500, title: 'What exactly went wrong?', iconName: 'question', at: at(numbers, 'what') });

    // Not a missing feature: every one existed; how well they worked is a
    // quality attribute, defined in the next cue with its four examples.
    const feature = 'presale/not_a_feature';
    const quality = 'presale/quality';
    const c = picture(feature, quality);
    wall.checklist(c, {
      x: 24, y: 20, w: 300, title: 'Features', at: at(feature, 'feature'),
      items: [['Queue', 'queue'], ['Seat map', 'seat'], ['Cart', 'cart'], ['Checkout', 'checkout']]
        .map(([text, word]) => ({ text, at: at(feature, word) - 0.2, checkAt: at(feature, word) + 0.2 })),
    });
    wall.note(c, { x: 40, y: 270, w: 240, text: 'Over 2 million tickets sold', tone: 'green', at: at(feature, 'two') });
    wall.listCard(c, { x: 384, y: 20, w: 556, title: 'How well did they work while that traffic poured in?', iconName: 'question', at: at(feature, 'how') });
    stamp(c, 'Not well enough', { x: 600, y: 160, at: at(feature, 'poured'), small: true, rotate: -5 });
    wall.banner(c, {
      x: 24, y: 358, w: 520, title: 'Quality attribute',
      text: 'A measurable property that indicates how well a system serves its stakeholders.',
      at: at(quality, 'quality'), typeAt: at(quality, 'measurable'),
    });
    [['Performance', 24], ['Availability', 188], ['Security', 336], ['Modifiability', 456]].forEach(([text, x]) => arch.tag(c, {
      x, y: 470, text, tone: 'gold', at: at(quality, text.toLowerCase()),
    }));
    arch.tag(c, { x: 694, y: 250, text: 'Stakeholders', at: at(quality, 'stakeholders') });
    ['fan', 'developer', 'stakeholder'].forEach((kind, i) => art.person(c, { x: 640 + i * 96, y: 296, h: 196, kind, look: i, at: at(quality, 'serves') + i * 0.15 }));
  };

  // ------------------------------------------------------------------
  // Furniture and load-bearing walls
  // ------------------------------------------------------------------

  scenes.walls = function walls({ picture, at, begin, wall, arch, uml, art, stamp }) {
    const F = art.FURNITURE;
    /** The sofa's final place in the living room, after it squeezes in through two doors. */
    const SOFA_HOME = [115, 200, 0];
    const SOFA_HALL = [180, 318, 0];

    // A quality is harder to add later than a feature. Features are
    // furniture: a new sofa is carried in later, and the same pieces fit one
    // giant room.
    const furniture = 'walls/furniture';
    const a = picture(furniture);
    const fade = (word, i) => at(furniture, word) + i * 0.25;
    /** The sofa's first move, through the front door into the hall; the second follows once it ends. */
    const SOFA_IN = { at: at(furniture, 'carry'), duration: 1.6 };
    wall.label(a, { x: 16, y: 14, text: 'A quality is much harder to add later than a feature', at: at(furniture, 'harder') });
    art.floorPlan(a, {
      x: 16, y: 62, w: 560, at: at(furniture, 'system'),
      furniture: [
        { ...F.table, label: 'Seat map', at: fade('features', 0) },
        { ...F.shelf, label: 'Cart', at: fade('features', 1) },
        { ...F.counter, label: 'Checkout', at: fade('features', 2) },
        { ...F.bed, at: fade('features', 3) },
        {
          kind: 'sofa', x: 108, y: 438, rot: 0, label: 'Gift tickets, new', side: 'above', tone: 'new', at: at(furniture, 'sofa'),
          moves: [
            { ...SOFA_IN, via: [[108, 438, 90], [108, 372, 90]], to: SOFA_HALL },
            { at: SOFA_IN.at + SOFA_IN.duration + 0.1, via: [[218, 300, 90], [218, 192, 90]], to: SOFA_HOME, duration: 2 },
          ],
        },
      ],
    });
    wall.listCard(a, { x: 604, y: 66, w: 336, title: 'Features are furniture', text: 'They can come in later.', iconName: 'house', at: at(furniture, 'furniture') });
    art.floorPlan(a, {
      x: 622, y: 232, w: 300, layout: 'open', at: at(furniture, 'one'),
      furniture: [F.table, F.shelf, F.counter, F.bed, { kind: 'sofa', x: SOFA_HOME[0], y: SOFA_HOME[1], rot: 0, tone: 'new' }],
    });
    arch.tag(a, { x: 630, y: 472, text: 'Same features, any structure', at: at(furniture, 'room') });

    // Quality attributes are the load-bearing walls: four lit and named in turn.
    const bearing = 'walls/bearing';
    const structure = 'walls/structure';
    const b = picture(bearing, structure);
    const plan = art.floorPlan(b, {
      x: 320, y: 118, w: 320, at: begin(bearing) + 0.1,
      furniture: [F.table, F.shelf, F.counter, F.bed, { kind: 'sofa', x: SOFA_HOME[0], y: SOFA_HOME[1], rot: 0 }]
        .map((piece) => ({ ...piece, dimAt: at(bearing, 'load') })),
      lit: [
        { wall: 'north', at: at(bearing, 'performance') },
        { wall: 'east', at: at(bearing, 'availability') },
        { wall: 'west', at: at(structure, 'modifiability') },
        { wall: 'south', at: at(structure, 'security') },
      ],
    });
    wall.label(b, { x: 246, y: 14, text: 'Quality attributes are load-bearing walls', at: at(bearing, 'load') });
    /** How far along a vertical wall (0..1) a leader at stage height y meets it. */
    const alongAt = (y) => (y - plan.point(0, 24)[1]) / (372 * plan.scale);
    const LEFT = 14;
    const RIGHT = 656;
    const W = 290;
    const north = plan.anchor('north', 0.22);
    const south = plan.anchor('south', 0.8);
    art.wallLabel(b, plan, {
      wall: 'north', along: 0.22, x: LEFT, y: 64, w: W, via: [[north[0], 86]], at: at(bearing, 'performance'),
      name: 'Performance',
      lines: [{ text: 'How quickly it answers', at: at(bearing, 'how') }, { text: 'How components communicate and share resources', at: at(bearing, 'components') }],
    });
    art.wallLabel(b, plan, {
      wall: 'east', along: alongAt(162), x: RIGHT, y: 140, w: W, at: at(bearing, 'availability'),
      name: 'Availability',
      lines: [{ text: 'Whether it keeps working', at: at(bearing, 'whether') }, { text: 'Which components have a spare', at: at(bearing, 'components2') }],
    });
    art.wallLabel(b, plan, {
      wall: 'west', along: alongAt(264), x: LEFT, y: 242, w: W, at: at(structure, 'modifiability'),
      name: 'Modifiability',
      lines: [{ text: 'How cheaply it changes', at: at(structure, 'how') }, { text: 'How responsibilities are divided', at: at(structure, 'responsibilities') }],
    });
    art.wallLabel(b, plan, {
      wall: 'south', along: 0.8, x: RIGHT, y: 290, w: W, via: [[646, 312], [646, south[1] + 18], [south[0], south[1] + 18]], at: at(structure, 'security'),
      name: 'Security',
      lines: [{ text: 'Who gets in', at: at(structure, 'security') + 0.4 }, { text: 'Which components may reach which data', at: at(structure, 'components') }],
    });
    wall.banner(b, {
      x: 300, y: 398, w: 306, title: 'Not features you add', text: 'Carried by the structure, which is architecture.',
      at: at(structure, 'none'), typeAt: at(structure, 'decision'),
    });

    // Changing a quality late means rebuilding (a wall being moved): Twitter's
    // same feature on a new structure of smaller services.
    const rebuild = 'walls/rebuild';
    const c = picture(rebuild);
    art.floorPlan(c, {
      x: 16, y: 14, w: 200, at: begin(rebuild) + 0.1,
      lit: [{ wall: 'spine', at: begin(rebuild) + 0.1 }], moving: { wall: 'spine', at: at(rebuild, 'rebuilding') },
    });
    wall.label(c, { x: 236, y: 22, text: 'Changing a quality late means rebuilding', at: at(rebuild, 'changing') });
    wall.card(c, { x: 236, y: 88, w: 300, text: 'Same feature: posting a tweet', at: at(rebuild, 'feature') });
    const KEY = [['component', 'component'], ['link', 'connector']];
    uml.frame(c, { view: 'cnc', fullName: true, x: 16, y: 176, w: 440, h: 348, key: KEY, keyAt: 'bottom', at: at(rebuild, 'during') });
    arch.tag(c, { x: 32, y: 220, text: 'Before', at: at(rebuild, 'during') });
    arch.readout(c, {
      x: 32, y: 404, label: 'World Cup: unstable', values: [{ at: -1, text: 'About 2,000 tweets per second', state: 'bad' }], at: at(rebuild, 'two'),
    });
    uml.component(c, {
      x: 36, y: 266, w: 206, h: 104, name: 'One large application', ports: [{ side: 'right', along: 0.5 }], at: at(rebuild, 'twitter'),
      states: [{ at: at(rebuild, 'unstable'), state: 'crashed', sub: 'Unstable' }],
    });
    uml.component(c, { x: 276, y: 282, w: 170, h: 72, name: 'Database', variant: 'compact', ports: [{ side: 'left', along: 0.5 }], at: at(rebuild, 'twitter') + 0.2 });
    uml.connector(c, { from: uml.portFace({ x: 36, y: 266, w: 206, h: 104 }, 'right'), to: uml.portFace({ x: 276, y: 282, w: 170, h: 72 }, 'left'), kind: 'link', at: at(rebuild, 'twitter') + 0.4 });
    wall.arrow(c, { from: [460, 330], to: [500, 330], at: at(rebuild, 'replaced') });
    uml.frame(c, { view: 'cnc', x: 504, y: 176, w: 440, h: 348, key: KEY, keyAt: 'bottom', at: at(rebuild, 'replaced') + 0.3 });
    arch.tag(c, { x: 520, y: 220, text: 'After: smaller services', at: at(rebuild, 'smaller') });
    const services = [
      { name: 'Tweets', box: { x: 524, y: 262, w: 170, h: 60 }, port: 'bottom' },
      { name: 'Users', box: { x: 754, y: 262, w: 170, h: 60 }, port: 'bottom' },
      { name: 'Timelines', box: { x: 624, y: 338, w: 200, h: 60 }, port: null },
    ];
    services.forEach(({ name, box, port }, i) => uml.component(c, {
      ...box, name, at: at(rebuild, 'smaller') + i * 0.2,
      ports: port ? [{ side: port, along: 0.5 }] : [{ side: 'left', along: 0.5 }, { side: 'right', along: 0.5 }],
    }));
    const [tweets, users, timelines] = services.map((s) => s.box);
    [[tweets, 'left'], [users, 'right']].forEach(([from, side]) => {
      const [sx, sy] = uml.portFace(from, 'bottom');
      const [ex, ey] = uml.portFace(timelines, side);
      uml.connector(c, { points: [[sx, sy], [sx, ey], [ex, ey]], kind: 'link', at: at(rebuild, 'services') });
    });
    arch.readout(c, {
      x: 520, y: 404, label: 'Three years later, peak: handled', values: [{ at: -1, text: '143,199 tweets per second', state: 'ok' }], at: at(rebuild, 'three'),
    });
    stamp(c, 'Rebuilt, not patched', { x: 610, y: 80, at: at(rebuild, 'services') + 0.3, color: 'green', small: true, rotate: -4 });

    // The qualities compete: each gain has its cost.
    const tradeoff = 'walls/tradeoff';
    const d = picture(tradeoff);
    arch.tradeoff(d, {
      x: 480, y: 36, beam: 440, h: 188, at: at(tradeoff, 'compete'),
      pans: [
        {
          w: 320, title: 'Gains', effect: 'promoted', at: at(tradeoff, 'second'),
          items: [
            { name: 'Availability', why: 'A second region', at: at(tradeoff, 'availability') },
            { name: 'Security', why: 'A check on every request', at: at(tradeoff, 'security') },
          ],
        },
        {
          w: 320, title: 'Costs', effect: 'inhibited', iconName: 'cash', at: at(tradeoff, 'costs'),
          items: [
            { name: 'Money and complexity', why: 'For the second region', at: at(tradeoff, 'money') },
            { name: 'Delay', why: 'On every request', at: at(tradeoff, 'delay') },
          ],
        },
      ],
    });
    wall.listCard(d, {
      x: 80, y: 384, w: 800, title: 'No design maximizes every quality', iconName: 'balance', columns: 2, at: at(tradeoff, 'no'),
      items: [
        { text: 'Which qualities matter most?', iconName: 'sortAsc', at: at(tradeoff, 'which') },
        { text: 'How much of each is enough?', iconName: 'target', at: at(tradeoff, 'how') },
      ],
    });
  };
})();

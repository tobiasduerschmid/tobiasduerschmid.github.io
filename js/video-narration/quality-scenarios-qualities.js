/*
 * Scenes of the Quality attribute scenarios video narration: faults, changes,
 * smells (entry point and helpers: quality-scenarios.js; pieces: ScenarioKit,
 * stage.scenario; illustrations: ScenarioArt, stage.art; styles of the local
 * pieces below: this module's section of
 * css/video-narration-quality-scenarios-scenes.css).
 *
 *   faults   one form for every quality: three vocabularies (an event, a
 *            fault, an attack) merge into the figure's Stimulus arrow; then
 *            one availability scenario of our own told over two cues: its
 *            first four rows fill as they are named, then its response, and its
 *            measure's conditions light one by one and are tagged with what
 *            each limits (Detection, Repair, Loss);
 *   changes  a development-time quality: a change request, the
 *            Modifiability card asking who responds, the system or the
 *            developers, answered and completed in the next cue (the
 *            promoter who asked is not the source); then the
 *            two families of qualities beside the floor plan's lit walls;
 *   smells   three common flaws, numbered in the heading as the narrator
 *            numbers them: three stimuli in one slip, split into three
 *            scenarios; a number without its situation, for which a tester's
 *            bench cannot be set up; a scenario taken for a feature.
 *
 * Local pieces, which only these scenes draw:
 *
 *   merge      lines from several points down to one rail, and an arrow from
 *              the rail into one target: several things that are one kind;
 *   server     a server rack on paper, the running system as a figure;
 *   splitCard  a narrow scenario for one stimulus: its Stimulus written in,
 *              and empty dashed places for its own Response and Response
 *              measure;
 *   lineTag    a short uppercase tag at the end of a scenario card's line,
 *              naming what kind of thing the line is (A fault, Detection).
 *
 * Layout: the 960x540 picture body; nothing readable within 12px of an edge.
 */
(function () {
  'use strict';

  const scenes = window.QualityScenarioScenes = window.QualityScenarioScenes || {};
  const { el, svg } = window.SongKit;
  const { staged, show, lit: light } = window.WallKit;
  const { shape, wire } = window.ArchKit;
  const { PART, partName, partClass } = window.ScenarioKit;

  // ------------------------------------------------------------------
  // Local pieces
  // ------------------------------------------------------------------

  /**
   * Lines from each point in `from` ([x, y], each from its own time in
   * `at`) down to a rail at height `rail`, along the rail, and an arrow from
   * the rail down into `to` ([x, y]) from `joinAt`. Drawn in the sheet's
   * line ink, as plain connectors on the stage.
   */
  function merge(parent, { from, to, rail, at, joinAt }) {
    from.forEach(([x, y], i) => wire(parent, { from: [x, y], to: [x, rail + 2], tone: 'line', head: false, at: at[i] }));
    const xs = [...from.map(([x]) => x), to[0]];
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    wire(parent, { from: [left - 2, rail], to: [right + 2, rail], tone: 'line', head: false, at: joinAt });
    wire(parent, { from: [to[0], rail - 2], to, tone: 'line', at: joinAt + 0.2 });
  }

  /** A server rack's three units, its drive slots, and its lights, in a 60 x 84 box. */
  const RACK = {
    body: [0, 1, 2].map((i) => `M4 ${4 + i * 26} h52 a4 4 0 0 1 4 4 v16 a4 4 0 0 1 -4 4 h-52 a4 4 0 0 1 -4 -4 v-16 a4 4 0 0 1 4 -4 Z`).join(' '),
    slots: [0, 1, 2].map((i) => `M10 ${14 + i * 26} h26 M10 ${20 + i * 26} h26`).join(' '),
    lights: [0, 1, 2].map((i) => shape.circle(48, 16 + i * 26, 3.5)).join(' '),
  };

  /**
   * The running system as a figure: a server rack on paper at (x, y), `h`
   * tall (and h * 60 / 84 wide), the same in both modes.
   */
  function server(parent, { x, y, h = 120, at, until, how = 'rise' }) {
    const node = staged(parent, 'qs-server', x, y);
    node.style.width = `${Math.round((h * 60) / 84)}px`;
    node.style.height = `${h}px`;
    const art = svg('svg', { class: 'qs-server-art', viewBox: '0 0 60 84', 'aria-hidden': 'true' }, node);
    svg('path', { class: 'qs-server-body', d: RACK.body }, art);
    svg('path', { class: 'qs-server-slots', d: RACK.slots }, art);
    svg('path', { class: 'qs-server-lights', d: RACK.lights }, art);
    return show(node, at, until, how);
  }

  /**
   * A narrow scenario for one stimulus at (x, y), `w` wide: the Stimulus's
   * name and its words (`stimulus`), then the Response and the Response
   * measure, each over an empty dashed place that asks the part's question.
   * lit = { response: [from, to], measure: [from, to] } lights each place
   * while the narrator names it; at rest, both are plain dashed places.
   */
  function splitCard(parent, { x, y, w, stimulus, lit = {}, at }) {
    const node = staged(parent, 'qs-split', x, y);
    node.style.width = `${w}px`;
    const head = el('div', 'qs-split-part', node);
    partName(el('span', `qs-card-tag ${partClass('stimulus')}`, head), 'stimulus');
    el('span', 'qs-split-words', head, stimulus);
    ['response', 'measure'].forEach((key) => {
      const row = el('div', 'qs-split-part', node);
      partName(el('span', `qs-card-tag ${partClass(key)}`, row), key);
      const empty = el('span', 'qs-split-empty', row, PART[key].question);
      if (lit[key]) light(empty, [lit[key]]);
    });
    return show(node, at, undefined, 'rise');
  }

  /**
   * A short uppercase tag at the end of a scenario card's line (one of the
   * lines ScenarioKit.card returns), from `at`: what kind of thing the line
   * is, such as A fault, or what a measure's condition limits, such as
   * Detection.
   */
  function lineTag(line, { text, at }) {
    return show(el('span', 'qs-line-tag is-staged', line, text), at, undefined, 'pop');
  }

  /** The smells' headings: the scene's kind, numbered as the narrator numbers each flaw. */
  const flawHeading = (TOPICS, name) => [{ ...TOPICS.smells, name }];

  // ------------------------------------------------------------------
  // One form for every quality: an availability scenario
  // ------------------------------------------------------------------

  scenes.faults = function faults({ picture, at, begin, end, wall, arch, art, scenario, TOPICS }) {
    // Three vocabularies, one part: each card drops a line into the Stimulus arrow.
    const form = 'faults/same_form';
    const a = picture(form, form, [{ ...TOPICS.faults, name: 'One form for every quality' }]);
    const figure = scenario.figure(a, {
      x: 24, y: 156, slots: false, at: at(form, 'six') - 0.2, step: 0.08,
      parts: { stimulus: { lit: [at(form, 'stimulus'), end(form)] } },
    });
    const words = [
      { title: 'Performance', sub: 'an event', iconName: 'timer', word: 'performance2', named: 'events' },
      { title: 'Availability', sub: 'a fault', iconName: 'shield', word: 'availability', named: 'faults' },
      { title: 'Security', sub: 'an attack', iconName: 'lock', word: 'security', named: 'attacks' },
    ];
    words.forEach(({ title, iconName, sub, word }, i) => arch.card(a, { x: 24 + i * 316, y: 12, w: 280, title, sub, iconName, at: at(form, word) }));
    // The arrow ends on the Stimulus arrow's body, left of the Environment band.
    // The three words join once the last is said; only then does the tag sum them up.
    const [, stimulusTop] = figure.parts.stimulus.anchor.top;
    const joined = at(form, 'attacks') + 0.3;
    merge(a, {
      from: words.map((_, i) => [164 + i * 316, 84]), rail: 112, to: [200, stimulusTop + 14],
      at: words.map(({ named }) => at(form, named)), joinAt: joined,
    });
    arch.tag(a, { x: 224, y: 122, text: 'All are stimuli', tone: 'gold', at: joined + 0.4 });
    // Which quality owns a flood of bots? The question is struck; the requirement stays.
    arch.card(a, { x: 24, y: 318, w: 268, title: 'A flood of bots', iconName: 'warning', at: at(form, 'flood') });
    art.crowd(a, { x: 92, y: 414, h: 92, groups: [{ kind: 'bot', count: 8, at: at(form, 'flood') + 0.2 }] });
    wall.arrow(a, { from: [302, 384], to: [340, 384], at: at(form, 'security2') });
    scenario.slip(a, { x: 348, y: 318, w: 300, text: 'Security problem?', at: at(form, 'security2'), strikeAt: at(form, 'write') });
    scenario.slip(a, { x: 348, y: 392, w: 300, text: 'Performance problem?', at: at(form, 'performance3'), strikeAt: at(form, 'write') });
    wall.arrow(a, { from: [658, 384], to: [696, 384], at: at(form, 'write') });
    wall.banner(a, { x: 704, y: 344, w: 204, title: 'Instead', text: 'Write what must happen.', at: at(form, 'write') });

    // Availability, told over two cues on one card: first the stimulus, a
    // fault inside our own system, and its context; then the response and
    // its measure, whose conditions limit detection, repair, and loss.
    const availability = 'faults/availability';
    const measured = 'faults/availability_measure';
    const b = picture(availability, measured);
    const ask = (part) => PART[part].question;
    // Each condition of the measure: the word that names it, and the word that names what it limits.
    const conditions = [
      { said: 'alert', text: 'Alerted within 10 seconds', limits: 'detection', tag: 'Detection' },
      { said: 'service', text: 'Checking codes again within 1 minute', limits: 'repair', tag: 'Repair' },
      { said: 'no', text: 'No cart lost', limits: 'loss', tag: 'Loss' },
    ];
    // Each condition lights while it is named, and again while its tag is.
    const litUntil = (word) => (word ? at(measured, word) : end(measured));
    const card = scenario.card(b, {
      x: 24, y: 12, w: 880, title: 'Availability', iconName: 'shield', at: at(availability, 'availability'),
      // Our own design, not what failed in the real presale: the tag waits for "of our own".
      aside: 'Our design, for illustration', asideAt: at(availability, 'own'),
      rows: [
        { part: 'source', text: 'A component of our own system', ask: ask('source'), fillAt: at(availability, 'source') },
        { part: 'stimulus', lines: ['The code-checking service stops answering'], ask: ask('stimulus'), fillAt: at(availability, 'service') },
        { part: 'environment', text: 'Mid-sale, with seats in carts', ask: ask('environment'), fillAt: at(availability, 'environment') },
        { part: 'artifact', text: 'The checkout', ask: ask('artifact'), fillAt: at(availability, 'artifact') },
        {
          part: 'response', ask: ask('response'), fillAt: at(measured, 'response'),
          lines: [['operators', 'Operators are alerted'], ['every', 'Every cart is kept'], ['checkout', 'The checkout recovers']]
            .map(([word, text]) => ({ text, at: at(measured, word) })),
        },
        {
          part: 'measure', ask: ask('measure'), fillAt: at(measured, 'measure'),
          lines: conditions.map(({ said, text, limits }, i) => ({
            text, at: at(measured, said),
            lit: [[at(measured, said), litUntil(conditions[i + 1]?.said ?? 'detection')], [at(measured, limits), litUntil(conditions[i + 1]?.limits)]],
          })),
        },
      ],
    });
    lineTag(card.lines.stimulus[0], { text: 'A fault', at: at(availability, 'fault') });
    conditions.forEach(({ limits, tag }, i) => lineTag(card.lines.measure[i], { text: tag, at: at(measured, limits) }));
  };

  // ------------------------------------------------------------------
  // A development-time quality: the developers respond
  // ------------------------------------------------------------------

  scenes.changes = function changes({ picture, at, begin, wall, arch, art, scenario, TOPICS, HEADINGS }) {
    const predict = 'changes/predict_who';
    const answer = 'changes/developers';
    const a = picture(predict, answer, [HEADINGS.predict, { ...TOPICS.changes, at: begin(answer) }]);
    wall.listCard(a, {
      x: 24, y: 12, w: 380, title: 'Change request', iconName: 'envelope', at: at(predict, 'before'),
      text: 'From the promoter: sell by lottery among invited fans, instead of a queue, before next month’s sale.',
    });
    const fill = (word) => at(answer, word);
    const named = at(predict, 'modifiability');
    scenario.card(a, {
      x: 428, y: 12, w: 508, title: 'Modifiability', iconName: 'pencil', at: named,
      rows: [
        { part: 'source', text: 'The developer who makes the change', ask: PART.source.question, fillAt: fill('source') },
        // The cue's "this request" comes before the card's title: the row arrives with the card.
        { part: 'stimulus', text: 'A request for change: add a lottery sale', at: named + 0.3 },
        { part: 'environment', text: 'Design time', ask: PART.environment.question, fillAt: fill('design') },
        // The narrator does not name the artifact: it fills quietly after the environment.
        { part: 'artifact', text: 'The code that decides who may buy', ask: PART.artifact.question, fillAt: fill('time') + 0.4 },
        {
          part: 'response', ask: 'Who responds?', fillAt: fill('make'), lit: [[at(predict, 'who'), begin(answer)]],
          lines: [['make', 'Make the change'], ['test', 'Test it'], ['deploy', 'Deploy it']].map(([word, text]) => ({ text, at: fill(word) })),
        },
        {
          part: 'measure', ask: PART.measure.question, fillAt: fill('cost'),
          lines: [{ text: 'Within 2 developer-weeks', at: fill('two') }, { text: 'No change to the cart or checkout', at: fill('no') }],
        },
      ],
    });
    // The promoter who asked, under the request, is not the source.
    scenario.verdict(a, { x: 24, y: 190, kind: 'cross', text: 'The promoter: not the source', at: fill('promoter') });
    // Two candidates for the response, neither marked until the answer.
    server(a, { x: 34, y: 238, h: 90, at: at(predict, 'carries') });
    arch.tag(a, { x: 128, y: 244, text: 'The system?', at: at(predict, 'carries') });
    scenario.verdict(a, { x: 128, y: 288, kind: 'cross', text: 'Not the running system', at: fill('running') });
    art.person(a, { x: 46, y: 342, h: 150, kind: 'developer', look: 2, at: at(predict, 'response') });
    arch.tag(a, { x: 128, y: 382, text: 'The developers?', at: at(predict, 'response') });
    scenario.verdict(a, { x: 128, y: 426, kind: 'check', text: 'They respond', at: fill('developers') });

    // Two families of qualities, both load-bearing walls.
    const families = 'changes/two_families';
    const b = picture(families, families, [{ ...TOPICS.changes, name: 'Two families of qualities', iconName: 'list' }]);
    [
      {
        x: 24, title: 'Run-time qualities', iconName: 'user', word: 'run',
        items: [['Performance, availability, security', 'list', 'performance'], ['Felt by users', 'user', 'users'], ['The system responds', 'gear', 'system']],
      },
      {
        x: 496, title: 'Development-time qualities', iconName: 'team', word: 'development',
        items: [['Modifiability, testability', 'list', 'modifiability'], ['Felt by the team', 'team', 'team'], ['The developers respond', 'pencil', 'changes']],
      },
    ].forEach(({ x, title, iconName, word, items }) => wall.listCard(b, {
      x, y: 12, w: 440, h: 184, title, iconName, at: at(families, word),
      items: items.map(([text, itemIcon, said]) => ({ text, iconName: itemIcon, at: at(families, said) })),
    }));
    const load = at(families, 'load');
    wall.arrow(b, { from: [244, 208], to: [328, 262], at: load });
    wall.arrow(b, { from: [716, 208], to: [632, 262], at: load });
    art.floorPlan(b, {
      x: 340, y: 226, w: 280, at: at(families, 'both'),
      lit: ['north', 'east', 'south', 'west', 'spine'].map((name) => ({ wall: name, at: load })),
    });
    wall.banner(b, { x: 230, y: 456, w: 472, title: 'Both are load-bearing', text: 'Same six parts.', at: at(families, 'same') });
  };

  // ------------------------------------------------------------------
  // Pitfalls: three common flaws
  // ------------------------------------------------------------------

  scenes.smells = function smells({ picture, at, wall, arch, scenario, TOPICS }) {
    // First: three stimuli in one requirement, split into three scenarios.
    const three = 'smells/three_in_one';
    const a = picture(three, three, [
      TOPICS.smells,
      { ...TOPICS.smells, name: 'First: three stimuli in one', at: at(three, 'first') },
    ]);
    scenario.slip(a, {
      x: 24, y: 12, w: 912, at: at(three, 'requirement'),
      text: 'When the database crashes, the network slows down, or traffic doubles, the site keeps working.',
      flaws: [['the database crashes', 'database'], ['the network slows down', 'network'], ['traffic doubles', 'traffic']]
        .map(([words, word]) => ({ words, at: at(three, word) })),
    });
    const split = at(three, 'three2');
    const named = (word, next) => [at(three, word), at(three, next)];
    ['The database crashes', 'The network slows down', 'Traffic doubles'].forEach((stimulus, i) => {
      const left = 24 + i * 316;
      wall.arrow(a, { from: [left + 140, 116], to: [left + 140, 156], at: split + i * 0.15 });
      splitCard(a, { x: left, y: 166, w: 280, stimulus, at: split + 0.1 + i * 0.15, lit: { response: named('response', 'measure'), measure: named('measure', 'split') } });
    });
    arch.tag(a, { x: 344, y: 470, text: 'One stimulus per scenario', tone: 'gold', at: at(three, 'split') });

    // Second: a number without its situation, which a tester cannot test.
    const number = 'smells/number_alone';
    const b = picture(number, number, flawHeading(TOPICS, 'Second: a number without a situation'));
    scenario.slip(b, {
      x: 150, y: 12, big: true, text: 'Every page loads within 2 seconds', at: at(number, 'every'),
      flaws: [{
        words: 'Every page loads', at: at(number, 'but'),
        tags: [['Which load?', 'which'], ['Which environment?', 'which2'], ['Which requests?', 'which3']]
          .map(([text, word], i) => ({ text, at: at(number, word), x: 40, y: 22 + i * 48, w: 230 })),
      }],
    });
    // The number itself is fine: a check under it, in words.
    scenario.verdict(b, { x: 620, y: 100, kind: 'check', text: 'A number', at: at(number, 'number2') });
    // The tester's bench, as in the whole scenario's test: its stations cannot be set up.
    arch.tag(b, { x: 24, y: 300, text: 'A tester’s bench', at: at(number, 'tester') });
    [
      { x: 24, key: 'stimulus', label: 'Load generator', text: 'Generate what?', iconName: 'team', word: 'generate' },
      { x: 496, key: 'artifact', label: 'Probe', text: 'Look where?', iconName: 'search', word: 'look' },
    ].forEach(({ x, key, label, text, iconName, word }) => scenario.station(b, {
      x, y: 352, w: 440, h: 60, part: key, label, text, iconName, at: at(number, word),
    }));
    scenario.verdict(b, { x: 24, y: 440, kind: 'fail', text: 'Cannot be tested', at: at(number, 'look') + 0.4 });

    // Third: a scenario is not one more feature; it qualifies one.
    const story = 'smells/not_a_story';
    const c = picture(story, story, flawHeading(TOPICS, 'Third: a scenario is not a feature'));
    wall.note(c, { x: 560, y: 52, w: 300, text: 'A scenario is one more feature?', tone: 'pink', at: at(story, 'feature'), until: at(story, 'scenario2') });
    arch.tag(c, { x: 24, y: 16, text: 'User story', at: at(story, 'user') });
    wall.card(c, { x: 24, y: 62, w: 372, text: 'As a fan, I want to buy tickets, so that I can see the show.', at: at(story, 'user') + 0.2 });
    arch.tag(c, { x: 24, y: 164, text: 'A feature: it stays', tone: 'green', at: at(story, 'replace') });
    wall.arrow(c, { from: [490, 100], to: [432, 100], at: at(story, 'says2') });
    scenario.card(c, {
      x: 496, y: 24, w: 440, title: 'The scenario qualifies it', iconName: 'list', at: at(story, 'scenario2'),
      rows: [
        { part: 'environment', text: 'Under which conditions?', at: at(story, 'conditions') },
        { part: 'measure', text: 'How well?', at: at(story, 'how') },
      ],
    });
    scenario.slip(c, { x: 290, y: 290, text: 'Non-functional requirement', at: at(story, 'non'), strikeAt: at(story, 'misleading') });
    wall.arrow(c, { from: [480, 350], to: [480, 390], at: at(story, 'most') });
    scenario.slip(c, { x: 85, y: 400, tone: 'fix', text: 'Quality attribute requirement: it qualifies a function', at: at(story, 'most') });
  };
})();

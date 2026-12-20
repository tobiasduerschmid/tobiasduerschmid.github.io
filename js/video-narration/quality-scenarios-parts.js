/*
 * Scenes of the Quality attribute scenarios video narration: words, parts,
 * trigger, context, outcome, whole (entry point and helpers:
 * quality-scenarios.js; pieces: ScenarioKit, stage.scenario). The segment
 * runs on one thread: a vague first draft of our scenario, its six parts
 * named on the draft's phrases, then one part sharpened at a time, and the
 * sharpened sentence replacing the draft. From `trigger` on, the six-part
 * figure is the map of where we are: at the top of the picture, full width,
 * its unsharpened slots still holding the draft's phrases (DRAFT), with each
 * part's definition card and examples below it. A flawed requirement is a
 * slip whose flaw is underlined and named in tags, and its repair is a slip
 * on green paper.
 *
 *   words    "The site must handle high demand", read three ways by the
 *            stakeholders asked, then flagged as untestable; the quality
 *            attribute scenario, and the two problems it solves.
 *   parts    the requirement retold as a first draft, phrase by phrase, on a
 *            card in two rows (something happens; the system reacts); each
 *            phrase then tagged with its part, four for the situation and
 *            two for the outcome.
 *   trigger  the stimulus, flagged as not testable yet and then given a
 *            number; its source, ending on why a scenario needs it; three
 *            sources sending requests, treated three ways.
 *   context  the environment, its draft "busy" questioned and sharpened; a
 *            night test against the morning of the sale (a prediction, then
 *            its answer); the artifact on a component-and-connector map.
 *   outcome  the response, judged on four phones (what counts as an
 *            answer); a teammate's response that names a design, and the
 *            designs the scenario should leave open; the response measure
 *            beside the response; two weak measures, one with a bar chart
 *            of what an average hides, then a third whose numbers wait for
 *            the stakeholders to agree.
 *   whole    the struck first draft above the sharpened scenario card, read
 *            as one sentence, row by row; the same card as a test, each part
 *            joined to a station of a test bench.
 */
(function () {
  'use strict';
  const scenes = window.QualityScenarioScenes = window.QualityScenarioScenes || {};
  /**
   * The worked scenario's values, as the figure's slots write them; each
   * part's later value replaces its earlier one.
   */
  const VALUES = {
    source: 'Invited fans with presale codes',
    stimulus: 'Fans ask to buy tickets',
    stimulusNumber: '1.5 million fans join within 1 hour, half in the first 5 minutes',
    environment: 'Daily peak: all other events on sale, all services healthy',
    artifact: 'Purchase path',
    response: 'Every request gets an answer',
    measureShare: '95% of requests answered within 2 seconds',
    measureAll: 'Every request within 30 seconds',
    measureCart: 'No cart lost to an error',
  };
  /**
   * The first draft's phrase for each part, which the figure's slots show,
   * in a provisional look, until the part is sharpened.
   */
  const DRAFT = {
    source: 'Fans',
    stimulus: 'Request tickets',
    environment: 'A busy morning',
    artifact: 'The site',
    response: 'The site answers them',
    measure: 'Quickly',
  };
  /**
   * The same scenario as the scenario card reads it whole, in shorter
   * words: one row per part, the measure's three conditions on three lines.
   */
  const CARD = {
    source: 'Invited fans with presale codes',
    stimulus: '1.5 million join within 1 hour, half in the first 5 minutes',
    environment: 'Daily peak, all services healthy',
    artifact: 'Purchase path',
    response: 'Every request gets an answer: a place in line, a seat, or sold out',
    measure: ['95% within 2 seconds', 'All within 30 seconds', 'No cart lost to an error'],
  };
  /** The compact scenario card's width, beside the test bench. */
  const CARD_W = 490;
  /** The compact card's row heights, so the bench's stations line up with its rows. */
  const ROW_H = { source: 64, stimulus: 90, environment: 70, artifact: 70, response: 70, measure: 104 };

  /**
   * The six rows of the compact scenario card (its response without the
   * examples the whole card lists), each lit during lit[part] ([from, to],
   * when given).
   */
  function compactRows(lit) {
    return [
      { part: 'source', text: CARD.source },
      { part: 'stimulus', text: CARD.stimulus },
      { part: 'environment', text: CARD.environment },
      { part: 'artifact', text: CARD.artifact },
      { part: 'response', text: VALUES.response },
      { part: 'measure', lines: CARD.measure },
    ].map((row) => (lit[row.part] ? { ...row, lit: lit[row.part] } : row));
  }

  // ------------------------------------------------------------------
  // A quality word: one sentence, three meanings, no test
  // ------------------------------------------------------------------

  scenes.words = function words({ picture, at, begin, sticker, stamp, wall, arch, scenario, art }) {
    const fast = 'words/fast';
    const untestable = 'words/untestable';
    const a = picture(fast, untestable);
    scenario.slip(a, {
      x: 168, y: 24, big: true, text: 'The site must handle high demand', at: at(fast, 'site'),
      flaws: [
        {
          words: 'handle', at: at(untestable, 'handle') - 0.2,
          tags: [
            { text: 'An answer within 2 seconds?', at: at(untestable, 'answer'), x: -322, y: 26, w: 310 },
            { text: 'Or only staying up?', at: at(untestable, 'only'), x: -322, y: 76, w: 310 },
          ],
        },
        {
          words: 'high demand', at: at(untestable, 'high'),
          tags: [
            { text: 'The usual 40%, 600,000 fans?', at: at(untestable, 'forty'), x: 40, y: 26, w: 336 },
            { text: 'All invited, 1.5 million?', at: at(untestable, 'all'), x: 40, y: 76, w: 336 },
            { text: 'Bots too, billions of requests?', at: at(untestable, 'billions'), x: 40, y: 126, w: 336 },
          ],
        },
      ],
    });
    // The stakeholders who are asked read the same sentence three ways; they
    // leave as the sentence is put to the test.
    const leave = begin(untestable) + 0.3;
    sticker(a, 'Everyone agrees', { x: 640, y: 110, at: at(fast, 'everyone'), until: leave, variant: 'gold', iconName: 'check' });
    [
      ['Fan', 'fan', 'Tickets without errors', 'fan'],
      ['Engineer', 'developer', 'The servers stay up', 'engineer'],
      ['Promoter', 'stakeholder', 'Sold out within the hour', 'promoter'],
    ].forEach(([role, kind, words, word], i) => {
      const left = 48 + i * 304;
      const asked = at(fast, 'stakeholders') + i * 0.15;
      art.person(a, { x: left, y: 296, h: 180, kind, look: i, at: asked, until: leave });
      arch.tag(a, { x: left, y: 484, text: role, at: asked, until: leave });
      wall.speech(a, { x: left - 4, y: 196, w: 232, text: words, at: at(fast, word), until: leave });
    });
    stamp(a, 'Nobody can test this', { x: 250, y: 330, at: at(untestable, 'nobody') + 0.3, rotate: -5 });

    // The scenario solves both problems: one situation everyone pictures,
    // and an outcome a test can check.
    const scenarioCue = 'words/scenario';
    const b = picture(scenarioCue);
    scenario.slip(b, { x: 24, y: 34, text: 'The site must handle high demand', at: begin(scenarioCue) + 0.1, strikeAt: at(scenarioCue, 'solves') });
    wall.arrow(b, { from: [494, 62], to: [540, 62], at: at(scenarioCue, 'solves') + 0.3 });
    wall.banner(b, { x: 548, y: 14, w: 360, title: 'Quality attribute scenario', text: 'One concrete situation, plus the measurable outcome we expect in it', at: at(scenarioCue, 'scenario') });
    [['Everyone pictures the same situation', 'pictures', 24], ['A test can check the outcome', 'check', 496]].forEach(([title, word, x]) => {
      wall.listCard(b, { x, y: 196, w: 440, title, iconName: 'check', tone: 'fix', at: at(scenarioCue, word) });
    });
    wall.card(b, { x: 250, y: 352, w: 436, text: 'Our own ticket site: the design and the numbers are ours.', at: at(scenarioCue, 'own') });
  };

  // ------------------------------------------------------------------
  // Six parts, named on a first draft of our scenario
  // ------------------------------------------------------------------

  /**
   * The first draft of our scenario on a paper card at (x, y), `w` wide,
   * shown from `at`, with a dashed tag (`tag` = { text, at }). rows = [{
   * label: [{ at, text }], phrases: [{ text, at, part, namedAt, why }] }]:
   * each row is one line of the draft under a small label, renamed by its
   * later entries; each phrase appears on its own word, and when its part is
   * named (`namedAt`) it takes that part's paper and a tag with the part's
   * icon and name appears under it, followed by the narrator's few words
   * about it (`why` = { text, at }). Every phrase keeps the room under it
   * from the start, so nothing moves as the tags arrive.
   */
  function draftCard(parent, { scenario, wall, fx, x, y, w, tag, rows, at }) {
    const { el } = window.SongKit;
    const node = wall.staged(parent, 'qs-draft', x, y);
    node.style.width = `${w}px`;
    fx.pop(el('span', 'qs-draft-tag is-staged', node, tag.text), tag.at, { from: 0.6 });
    rows.forEach(({ label, phrases }) => {
      const row = el('div', 'qs-draft-row', node);
      const name = el('span', 'qs-draft-label is-staged', row, label[0].text);
      fx.fadeIn(name, label[0].at, 0.3);
      wall.track(name, 'is-', label.slice(1).map(({ at: when, text }) => ({ at: when, state: 'renamed', words: text })), name);
      const units = el('div', 'qs-draft-units', row);
      phrases.forEach(({ text, at: when, part: key, namedAt, why }) => {
        const unit = el('div', 'qs-draft-unit', units);
        const phrase = el('span', `qs-draft-phrase ${scenario.partClass(key)} is-staged`, unit, text);
        fx.fadeIn(phrase, when, 0.35);
        wall.track(phrase, 'is-', [{ at: namedAt, state: 'named' }]);
        const badge = el('span', `qs-card-tag qs-draft-part ${scenario.partClass(key)} is-staged`, unit);
        scenario.partName(badge, key);
        fx.pop(badge, namedAt, { from: 0.6 });
        fx.fadeIn(el('span', 'qs-draft-why is-staged', unit, why.text), why.at, 0.35);
      });
    });
    wall.show(node, at, undefined, 'fade');
    return node;
  }

  scenes.parts = function parts({ picture, at, fx, sticker, wall, arch, scenario }) {
    const draft = 'parts/draft';
    const situation = 'parts/situation';
    const expectation = 'parts/expectation';
    const a = picture(draft, expectation);
    // The vague requirement, retold as a story: the draft card holds its two
    // halves, then the draft itself, phrase by phrase.
    scenario.slip(a, { x: 24, y: 12, big: true, text: 'The site must handle high demand', at: at(draft, 'start') });
    wall.arrow(a, { from: [120, 90], to: [120, 130], at: at(draft, 'retells') });
    arch.tag(a, { x: 140, y: 92, text: 'Retold as a story', at: at(draft, 'retells') + 0.2 });
    draftCard(a, {
      scenario, wall, fx, x: 24, y: 138, w: 912, at: at(draft, 'retells') + 0.4,
      tag: { text: 'First draft: still vague', at: at(draft, 'first') },
      rows: [
        {
          label: [{ at: at(draft, 'something'), text: 'Something happens' }, { at: at(situation, 'four'), text: 'Situation: four parts' }],
          phrases: [
            { text: 'On a busy morning,', at: at(draft, 'on'), part: 'environment', namedAt: at(situation, 'environment'), why: { text: 'the state the system is in', at: at(situation, 'state') } },
            { text: 'fans', at: at(draft, 'fans'), part: 'source', namedAt: at(situation, 'source'), why: { text: 'causes the event', at: at(situation, 'cause') } },
            { text: 'request tickets', at: at(draft, 'request'), part: 'stimulus', namedAt: at(situation, 'stimulus'), why: { text: 'the event itself', at: at(situation, 'itself') } },
            { text: 'from the site,', at: at(draft, 'from2'), part: 'artifact', namedAt: at(situation, 'artifact'), why: { text: 'what the requirement applies to', at: at(situation, 'applies') } },
          ],
        },
        {
          label: [{ at: at(draft, 'reacts'), text: 'The system reacts' }, { at: at(expectation, 'two'), text: 'Outcome: two parts' }],
          phrases: [
            { text: 'and the site answers them', at: at(draft, 'and2'), part: 'response', namedAt: at(expectation, 'response'), why: { text: 'what the system does', at: at(expectation, 'does') } },
            { text: 'quickly.', at: at(draft, 'quickly'), part: 'measure', namedAt: at(expectation, 'response2'), why: { text: 'how good it must be', at: at(expectation, 'good') } },
          ],
        },
      ],
    });
    wall.note(a, { x: 712, y: 384, w: 196, text: 'Each part answers a question the vague requirement left open.', at: at(expectation, 'question') });
    sticker(a, 'Sharpen one part at a time', { x: 540, y: 76, at: at(expectation, 'sharpen'), variant: 'gold', iconName: 'pencil' });
  };

  // ------------------------------------------------------------------
  // The stimulus and its source
  // ------------------------------------------------------------------

  scenes.trigger = function trigger({ picture, at, begin, end, fx, wall, arch, scenario, art, HEADINGS }) {
    // The stimulus, then its number, then its source: one figure across three cues.
    const stimulus = 'trigger/stimulus';
    const number = 'trigger/stimulus_number';
    const source = 'trigger/source';
    const b = picture(stimulus, source, [HEADINGS.stimulus, { ...HEADINGS.source, at: begin(source) }]);
    scenario.figure(b, {
      x: 24, y: 12, at: begin(stimulus) + 0.1, drafts: DRAFT,
      parts: {
        stimulus: {
          lit: [at(stimulus, 'stimulus'), end(number)],
          values: [{ at: at(stimulus, 'fans'), text: VALUES.stimulus }, { at: at(number, 'join'), text: VALUES.stimulusNumber }],
        },
        source: { lit: [at(source, 'source'), end(source)], values: [{ at: at(source, 'invited'), text: VALUES.source }] },
      },
    });
    const leaveStimulus = begin(number) + 0.3;
    scenario.define(b, {
      x: 24, y: 352, w: 912, part: 'stimulus', text: 'The event the system must respond to', at: at(stimulus, 'stimulus2'), until: leaveStimulus,
      examples: [['a user’s request', 'users'], ['a fault', 'fault'], ['an attack', 'attack'], ['a request for a change', 'change']].map(([text, word]) => ({ text, at: at(stimulus, word) })),
    });
    // The stimulus so far is flagged as not testable, with the two questions
    // a testable one answers; the harder of two counts answers them, in a
    // number a load test can generate.
    const leaveNumber = begin(source) + 0.3;
    scenario.slip(b, {
      x: 24, y: 352, text: 'Stimulus:\nfans ask to buy tickets', at: begin(number) + 0.1, until: leaveNumber,
      flaws: [{ words: 'fans ask to buy tickets', at: at(number, 'not'), tags: [{ text: 'Not testable yet', at: at(number, 'testable'), x: -18, y: 22, w: 196 }] }],
    });
    wall.note(b, { x: 236, y: 452, w: 136, text: 'How many? How fast?', at: at(number, 'many'), until: leaveNumber });
    arch.card(b, { x: 412, y: 348, w: 290, title: 'History suggests', sub: '600,000 fans', iconName: 'chart', at: at(number, 'history'), until: leaveNumber });
    const harder = arch.card(b, { x: 412, y: 434, w: 290, title: 'The harder case', sub: 'All 1.5 million', iconName: 'team', at: at(number, 'harder'), until: leaveNumber });
    wall.lit(harder, [[at(number, 'all'), leaveNumber]]);
    wall.listCard(b, { x: 722, y: 356, w: 214, title: 'Load test', text: 'Generate exactly this.', iconName: 'gear', at: at(number, 'load'), until: leaveNumber });
    // The source, and the question the next cue answers.
    scenario.define(b, {
      x: 24, y: 352, w: 656, part: 'source', title: 'Source of stimulus', text: 'Whoever or whatever causes the stimulus', at: at(source, 'source'),
      examples: [['a user', 'user'], ['another system', 'another'], ['an attacker', 'attacker'], ['a component', 'component']].map(([text, word]) => ({ text, at: at(source, word) })),
    });
    wall.card(b, { x: 696, y: 400, w: 216, text: 'Why does a scenario need this part?', at: at(source, 'why') });

    // The same request from three sources, and three treatments.
    const matters = 'trigger/source_matters';
    const c = picture(matters, matters, [HEADINGS.source]);
    arch.card(c, { x: 744, y: 40, w: 192, h: 390, title: 'Purchase path', iconName: 'door', at: begin(matters) + 0.2 });
    wall.banner(c, { x: 24, y: 466, w: 878, title: '', text: 'The source changes how the system treats a request.', at: at(matters, 'changes') });
    [
      { role: 'Invited fan', kind: 'fan', word: 'invited', stop: 770, wire: 734, verdict: 'pass', text: 'Serve', judged: 'served' },
      { role: 'Fan, no code', kind: 'uninvited', word: 'fans', stop: 556, wire: 734, verdict: 'notCounts', text: 'Turn away politely', judged: 'politely' },
      { role: 'Bot', kind: 'bot', word: 'bots', stop: 104, wire: 330, verdict: 'notCounts', text: 'Turn away early', judged: 'early' },
    ].forEach(({ role, kind, word, stop, wire, verdict, text, judged }, i) => {
      const lane = 120 + i * 140;
      const shown = at(matters, word);
      // Each source sends its request once it is on the stage and the
      // narrator says the others "sent requests too".
      const sent = Math.max(shown, at(matters, 'sent')) + 0.2;
      art.person(c, { x: 28, y: lane - 72, h: 124, kind, at: shown });
      arch.tag(c, { x: 84, y: lane + 12, text: role, at: shown });
      arch.wire(c, { from: [84, lane], to: [wire, lane], at: sent });
      // Each request travels until its source's treatment stops it: into the
      // purchase path, at its door, or right away.
      const request = arch.tag(c, { x: 104, y: lane - 48, text: 'Buy tickets', at: sent + 0.2 });
      if (stop > 104) fx.moveTo(request, Math.max(at(matters, judged) - 0.9, sent + 0.5), stop - 104, 0, 0.8);
      if (verdict !== 'pass') arch.cross(c, { x: wire < 700 ? wire + 22 : 712, y: lane - (wire < 700 ? 0 : 30), size: 36, at: at(matters, judged) });
      const place = verdict === 'pass' ? [774, lane - 4] : [wire < 700 ? 240 : 470, lane + 12];
      scenario.verdict(c, { x: place[0], y: place[1], kind: verdict, text, at: at(matters, judged) });
    });
    // Bots are turned away so early that they need a scenario of their own.
    arch.tag(c, { x: 466, y: 412, text: 'A scenario of their own', tone: 'gold', at: at(matters, 'scenario') });
  };

  // ------------------------------------------------------------------
  // Six parts: the environment and the artifact
  // ------------------------------------------------------------------

  scenes.context = function context({ picture, at, begin, end, wall, uml, scenario, HEADINGS }) {
    // The environment: the draft's "busy" is questioned, set against the
    // stimulus, and sharpened into what else is true.
    const environment = 'context/environment';
    const a = picture(environment, environment, [HEADINGS.environment]);
    scenario.figure(a, {
      x: 24, y: 12, at: begin(environment) + 0.1,
      drafts: { ...DRAFT, environment: [{ text: DRAFT.environment }, { at: at(environment, 'with'), text: 'Busy with what?', flag: true }] },
      parts: {
        source: { values: [{ text: VALUES.source }] },
        stimulus: { lit: [at(environment, 'stimulus2'), at(environment, 'every')], values: [{ text: VALUES.stimulusNumber }] },
        environment: { lit: [at(environment, 'environment'), end(environment)], values: [{ at: at(environment, 'every'), text: VALUES.environment }] },
      },
    });
    // The narrator names no example states now: the five chips come with the card.
    scenario.define(a, {
      x: 24, y: 352, w: 912, part: 'environment', text: 'The state the system is already in when the stimulus arrives', at: at(environment, 'environment') + 0.2,
      examples: ['normal operation', 'peak load', 'degraded', 'overload', 'startup'].map((text) => ({ text, at: at(environment, 'environment') + 0.5 })),
    });

    // The same stimulus in two environments: a night test, and the morning.
    const predict = 'context/predict_environment';
    const answer = 'context/environment_answer';
    const b = picture(predict, answer, [HEADINGS.predict, { ...HEADINGS.environment, at: begin(answer) }]);
    scenario.card(b, {
      x: 24, y: 12, w: 440, title: 'Night test', iconName: 'terminal', at: at(predict, 'night'),
      rows: [
        { part: 'stimulus', text: '1.5 million simulated fans', at: at(predict, 'simulates') },
        { part: 'environment', text: 'Nothing else running', at: at(predict, 'nothing') },
      ],
    });
    scenario.gauge(b, {
      x: 24, y: 222, w: 440, label: 'Every answer fast', at: at(predict, 'every'),
      readings: [
        { at: at(predict, 'answered'), value: 0.3, kind: 'pass' },
        { at: at(answer, 'right'), value: 0.3, kind: 'pass', note: 'Right stimulus, kindest environment' },
      ],
    });
    scenario.card(b, {
      x: 496, y: 12, w: 440, title: 'Morning of the sale', iconName: 'cart', at: at(predict, 'real'),
      rows: [
        { part: 'stimulus', text: '1.5 million fans', at: at(predict, 'real') + 0.2 },
        { part: 'environment', text: 'All other events on sale', at: at(predict, 'real') + 0.4 },
      ],
    });
    // The morning's result: not tested, and the only test that would count.
    wall.slot(b, { x: 496, y: 222, w: 440, h: 76, at: at(predict, 'real') + 0.6, until: at(answer, 'daily') });
    scenario.gauge(b, {
      x: 496, y: 222, w: 440, label: 'Every answer fast', at: at(answer, 'daily'),
      readings: [{ at: at(answer, 'daily'), kind: 'untested' }, { at: at(answer, 'counts'), kind: 'untested', note: 'A test counts only in this environment' }],
    });
    wall.listCard(b, {
      x: 24, y: 344, w: 440, title: 'What does this result tell you about the real morning?', iconName: 'question', at: at(predict, 'predict'),
      items: [{ text: 'Less than you might hope', at: at(answer, 'less'), iconName: 'warning' }],
    });
    scenario.slip(b, {
      x: 496, y: 344, text: 'Environment: missing', at: at(answer, 'without'),
      flaws: [{ words: 'missing', at: at(answer, 'stated'), tags: [{ text: 'Tested only in the kindest one', at: at(answer, 'kindest2'), x: -160, y: 14, w: 320 }] }],
    });
    scenario.chips(b, {
      x: 496, y: 448, w: 440, part: 'environment', label: 'Where systems break', at: at(answer, 'systems'),
      items: [['at peak', 'peak2'], ['during failures', 'failures'], ['during deployments', 'deployments']].map(([text, word]) => ({ text, at: at(answer, word) })),
    });

    // The artifact: the piece of the system the stimulus hits.
    const artifact = 'context/artifact';
    const c = picture(artifact, artifact, [HEADINGS.artifact]);
    scenario.figure(c, {
      x: 24, y: 12, slots: ['artifact'], slotBottom: 52, at: begin(artifact) + 0.1, drafts: { artifact: DRAFT.artifact },
      parts: { artifact: { lit: [at(artifact, 'artifact'), end(artifact)], values: [{ at: at(artifact, 'purchase'), text: VALUES.artifact }] } },
    });
    const mapAt = at(artifact, 'purchase');
    uml.frame(c, { view: 'cnc', fullName: true, x: 24, y: 222, w: 684, h: 300, keyAt: 'bottom', key: [['component', 'component'], ['flow', 'request']], at: mapAt - 0.1 });
    uml.boundary(c, { x: 40, y: 262, w: 424, h: 214, name: 'Purchase path', at: mapAt });
    const comp = (name, left, top, w, when, states) => uml.component(c, { x: left, y: top, w, h: 56, name, states, at: when });
    // The path fills in from the queue to the checkout, in the order a fan buys.
    const queueAt = at(artifact, 'queue');
    const checkoutAt = Math.max(at(artifact, 'checkout'), queueAt + 0.6);
    comp('Queue', 52, 304, 180, queueAt);
    comp('Seat map', 268, 304, 180, queueAt + 0.2);
    comp('Cart', 268, 404, 180, queueAt + 0.4);
    comp('Checkout', 52, 404, 180, checkoutAt);
    uml.connector(c, { points: [[232, 332], [268, 332]], ends: 'both', at: queueAt + 0.2 });
    uml.connector(c, { points: [[358, 360], [358, 404]], ends: 'both', at: queueAt + 0.4 });
    uml.connector(c, { points: [[268, 432], [232, 432]], ends: 'both', at: checkoutAt });
    comp('Help pages', 480, 304, 216, at(artifact, 'site'), [{ at: at(artifact, 'help'), state: 'lit' }]);
    comp('Artist pages', 480, 404, 216, at(artifact, 'site'));
    scenario.aside(c, { x: 36, y: 486, at: mapAt + 0.4 });
    scenario.slip(c, { x: 720, y: 226, w: 216, text: 'Artifact: the whole site', at: at(artifact, 'naming'), strikeAt: at(artifact, 'would') });
    wall.note(c, { x: 722, y: 330, w: 188, text: 'Same speed for the help pages?', tone: 'pink', at: at(artifact, 'help') });
    wall.note(c, { x: 722, y: 432, w: 188, text: 'Hides where the design must change', tone: 'pink', at: at(artifact, 'hide') });
  };

  // ------------------------------------------------------------------
  // Six parts: the response and the response measure
  // ------------------------------------------------------------------

  scenes.outcome = function outcome({ picture, at, begin, end, sticker, wall, arch, scenario, art, HEADINGS }) {
    const response = 'outcome/response';
    const a = picture(response, response, [HEADINGS.response]);
    // The first four parts (the situation) light together, then the last two
    // (the outcome), then the response alone; its slot keeps the draft's
    // phrase until the narrator sharpens it.
    const situation = { lit: [at(response, 'situation'), at(response, 'outcome')] };
    scenario.figure(a, {
      x: 24, y: 12, slots: ['response'], slotTop: 60, at: begin(response) + 0.1, drafts: { response: DRAFT.response },
      parts: {
        source: situation, stimulus: situation, environment: situation, artifact: situation,
        measure: { lit: [at(response, 'outcome'), at(response, 'response')] },
        response: { lit: [at(response, 'outcome'), end(response)], values: [{ at: at(response, 'every'), text: VALUES.response }] },
      },
    });
    // What the fan's phone may show, seen from outside: three answers that
    // count, and, set apart, a frozen page that does not. The phones arrive
    // on "observe" at the presale's start screen and show each answer as it
    // is named, judged just after. Each verdict is centered under its phone
    // (half its pill's width to the left).
    [
      { screen: 'line', word: 'place', x: 24, kind: 'counts', half: 56, judged: at(response, 'place') + 0.4 },
      { screen: 'confirmed', word: 'seat', x: 186, kind: 'counts', half: 56, judged: at(response, 'seat') + 0.4 },
      { screen: 'soldout', word: 'sold', x: 348, kind: 'counts', half: 56, judged: at(response, 'sold') + 0.4 },
      { screen: 'frozen', word: 'frozen', x: 528, kind: 'notCounts', half: 92, judged: at(response, 'not') },
    ].forEach(({ screen, word, x, kind, half, judged }, i) => {
      const shown = at(response, 'observe') + i * 0.12;
      art.phone(a, { x, y: 222, w: 150, h: 246, screens: [{ at: shown, screen: 'open' }, { at: at(response, word), screen }] });
      scenario.verdict(a, { x: x + 75 - half, y: 480, kind, at: judged });
    });
    scenario.define(a, { x: 702, y: 222, w: 234, part: 'response', text: 'What the system does, seen from outside', at: at(response, 'does') });

    // A teammate's more specific response, and what is wrong with it. Ours
    // arrives on "more specific", the teammate's as its words are read.
    const predict = 'outcome/predict_design';
    const answer = 'outcome/design_answer';
    const b = picture(predict, answer, [HEADINGS.predict, { ...HEADINGS.response, at: begin(answer) }]);
    arch.tag(b, { x: 24, y: 12, text: 'Ours', at: at(predict, 'more') });
    scenario.slip(b, { x: 24, y: 52, text: `Response: ${VALUES.response.toLowerCase()}`, at: at(predict, 'more') + 0.1 });
    arch.tag(b, { x: 24, y: 118, text: 'A teammate’s', at: at(predict, 'teammate') });
    scenario.slip(b, {
      x: 24, y: 158, text: 'Response: the system\nadds servers under load and serves the seat map from a cache', at: at(predict, 'the'),
      flaws: [
        { words: 'adds servers', at: at(answer, 'adding'), tags: [{ text: 'Design decision', at: at(answer, 'servers'), x: -6, y: 16, w: 190 }] },
        { words: 'from a cache', at: at(answer, 'caching'), tags: [{ text: 'Design decision', at: at(answer, 'caching') + 0.3, x: -6, y: 16, w: 190 }] },
      ],
    });
    sticker(b, 'More precise?', { x: 700, y: 112, at: at(predict, 'precise'), until: at(answer, 'solution'), variant: 'gold', iconName: 'search' });
    wall.slot(b, { x: 24, y: 312, w: 912, h: 120, text: 'What is wrong with writing this into the scenario?', at: at(predict, 'predict'), until: at(answer, 'solution') });
    // The answer: the trap and its fix side by side, then the designs the scenario leaves open.
    wall.listCard(b, { x: 24, y: 306, w: 440, title: 'A solution instead of an outcome', iconName: 'warning', tone: 'trap', at: at(answer, 'solution') });
    wall.listCard(b, { x: 496, y: 306, w: 440, title: 'Response: what an outside observer sees', iconName: 'eye', tone: 'fix', at: at(answer, 'outside') });
    // Naming one design in the response rules out the others.
    sticker(b, 'Rules out the others', { x: 572, y: 102, at: at(answer, 'rules'), variant: 'pink', iconName: 'warning' });
    wall.label(b, { x: 24, y: 412, text: 'A scenario should let you compare these', at: at(answer, 'compare') });
    [
      ['Add servers', 'stack', 24, 220, at(answer, 'compare') + 0.2],
      ['Cache the seat map', 'database', 268, 304, at(answer, 'decisions2')],
      ['Admit fans in small groups', 'team', 596, 340, at(answer, 'small')],
    ].forEach(([title, iconName, x, w, when]) => arch.card(b, { x, y: 452, w, title, iconName, at: when }));

    // The response measure: how well, as a number or a condition a test can check.
    const measure = 'outcome/measure';
    const c = picture(measure, measure, [HEADINGS.measure]);
    scenario.figure(c, {
      x: 24, y: 12, slots: ['response', 'measure'], slotBottom: 146, at: begin(measure) + 0.1, drafts: { measure: DRAFT.measure },
      parts: {
        response: { lit: [at(measure, 'response'), at(measure, 'response2')], values: [{ text: VALUES.response }] },
        measure: {
          lit: [at(measure, 'response2'), end(measure)],
          values: [{ at: at(measure, 'ninety'), text: [['measureShare', 'ninety'], ['measureAll', 'every'], ['measureCart', 'no']].map(([key, word]) => ({ text: VALUES[key], at: at(measure, word) })) }],
        },
      },
    });
    scenario.card(c, { x: 24, y: 18, w: 580, rows: [{ part: 'response', text: 'What happens' }], at: at(measure, 'response') + 0.1 });
    scenario.card(c, { x: 24, y: 264, w: 580, rows: [{ part: 'measure', text: 'How well, as a number or condition a test can check' }], at: at(measure, 'how') });
    // The last condition's reason: an arrow points at it, then names it.
    wall.arrow(c, { from: [788, 448], to: [788, 404], at: at(measure, 'because') });
    arch.tag(c, { x: 670, y: 454, text: 'Real fans lost theirs', tone: 'red', at: at(measure, 'real') });

    // Two weaknesses of a measure, then the question of who sets its numbers
    // (the next cue): one picture, each weak slip flagged and repaired.
    const mistake = 'outcome/measure_mistake';
    const agreed = 'outcome/agreed';
    const d = picture(mistake, agreed, [HEADINGS.measure]);
    // One row per weakness: the weak slip (shown on `shown`), its flaw
    // underlined on `word` and named in tags below it, and its repair on
    // green paper in a column on the right (from `fixAt`). The first slip's
    // word is our draft's own: one tag names it as such, left of the branch,
    // the other names the flaw, right of it.
    const FIX_X = 580;
    [
      {
        cue: mistake, y: 16, text: 'Answers quickly', flaw: 'quickly', shown: 'weaknesses', word: 'quickly', fix: CARD.measure[0], fixAt: at(mistake, 'wish') + 0.6,
        tags: [{ text: 'From our draft', word: 'draft', x: 28, w: 176 }, { text: 'A wish', word: 'wish', x: -108, w: 100 }],
      },
      {
        cue: mistake, y: 134, text: 'Average of 2 seconds', flaw: 'Average', shown: 'other', word: 'average', fix: 'A percentile, and a\nlimit for the slowest', fixAt: at(mistake, 'percentile'),
        tags: [{ text: 'Still under 2 seconds', word: 'still', x: -10, w: 250 }],
      },
      {
        cue: agreed, y: 418, text: 'Within 2 seconds', flaw: '2 seconds', shown: 'where', word: 'numbers', fix: 'A proposal, until the\nstakeholders agree', fixAt: at(agreed, 'until'),
        tags: [{ text: 'Who agreed?', word: 'from', x: -10, w: 150 }],
      },
    ].forEach(({ cue, y, text, flaw, shown, word, fix, fixAt, tags }) => {
      scenario.slip(d, {
        x: 24, y, text, at: at(cue, shown),
        flaws: [{ words: flaw, at: at(cue, word), tags: tags.map((tag) => ({ text: tag.text, at: at(cue, tag.word), x: tag.x, y: 22, w: tag.w })) }],
      });
      wall.arrow(d, { from: [352, y + 27], to: [FIX_X - 10, y + 27], at: fixAt - 0.3 });
      scenario.slip(d, { x: FIX_X, y, w: 356, tone: 'fix', text: fix, at: fixAt });
    });
    // The numbers' owners: the stakeholders, under why they must agree.
    wall.note(d, { x: 604, y: 228, w: 250, text: 'A stricter measure costs more to build', at: at(agreed, 'stricter') });
    [0, 1, 2].forEach((i) => art.person(d, { x: 612 + i * 52, y: 312, h: 96, kind: 'stakeholder', look: i, at: at(agreed, 'stakeholders') + i * 0.15 }));
    arch.tag(d, { x: 768, y: 344, text: 'Stakeholders', at: at(agreed, 'stakeholders') + 0.3 });
    // Ninety-nine requests of one second and one of a minute (cut at the
    // top): their average stays under two seconds, just above the short bars.
    const FAST = 99;
    const chart = scenario.bars(d, {
      x: 24, y: 252, w: 536, h: 154, title: '99 requests: 1 second', top: 6, slow: 30, at: at(mistake, 'ninety') - 0.3,
      values: [...Array(FAST).fill(1), 60],
      times: [...Array.from({ length: FAST }, (_, i) => at(mistake, 'ninety') + i * 0.012), at(mistake, 'takes')],
      notes: [{ bar: FAST, text: '1 request: a minute', at: at(mistake, 'minute') }],
      mean: { label: 'Average: under 2 seconds', at: at(mistake, 'average2') },
    });
    chart.classList.add('qs-parts-average');
  };

  // ------------------------------------------------------------------
  // The whole scenario: one sentence, and the same sentence as a test
  // ------------------------------------------------------------------

  scenes.whole = function whole({ picture, at, begin, end, sticker, arch, scenario }) {
    const sentence = 'whole/sentence';
    const a = picture(sentence);
    // The first draft, struck as the sharpened sentence replaces it.
    arch.tag(a, { x: 24, y: 24, text: 'First draft', at: begin(sentence) + 0.1 });
    scenario.slip(a, {
      x: 176, y: 12, w: 760, text: 'On a busy morning, fans request tickets from the site,\nand the site answers them quickly.',
      at: begin(sentence) + 0.1, strikeAt: at(sentence, 'sharpened'),
    });
    // Each row lights while the sentence reads its part: the stimulus and
    // its source together, then the environment, the artifact, the response,
    // and the measure's three conditions one by one.
    const lit = (from, to) => [at(sentence, from), to === undefined ? end(sentence) : at(sentence, to)];
    scenario.card(a, {
      x: 24, y: 112, w: 912, title: 'Our presale scenario', iconName: 'cart', at: at(sentence, 'sharpened'),
      rows: [
        { part: 'source', text: CARD.source, lit: lit('invited', 'while') },
        { part: 'stimulus', text: CARD.stimulus, lit: lit('one', 'while') },
        { part: 'environment', text: CARD.environment, lit: lit('while', 'the4') },
        { part: 'artifact', text: CARD.artifact, lit: lit('the4', 'answers') },
        { part: 'response', text: CARD.response, lit: lit('answers', 'ninety') },
        { part: 'measure', lines: [{ text: CARD.measure[0], lit: lit('ninety', 'all') }, { text: CARD.measure[1], lit: lit('all', 'and2') }, { text: CARD.measure[2], lit: lit('no') }] },
      ],
    });

    // The sentence as a test: each part supplies one station of the bench.
    const test = 'whole/test';
    const b = picture(test);
    const shown = (word) => at(test, word);
    const rows = compactRows({
      source: [shown('source'), shown('environment')],
      stimulus: [shown('source'), shown('environment')],
      environment: [shown('environment'), shown('artifact')],
      artifact: [shown('artifact'), shown('response')],
      response: [shown('response'), shown('response2')],
      measure: [shown('response2'), shown('you')],
    });
    const { anchors } = scenario.card(b, { x: 24, y: 24, w: CARD_W, rows: rows.map((row) => ({ ...row, h: ROW_H[row.part] })), at: begin(test) + 0.1 });
    // Each station stands level with the middle of the rows it comes from,
    // appears as the narrator names them, and is joined to each by a line.
    const BENCH = { x: 562, w: 374, h: 60 };
    const middleOf = (parts) => {
      const last = anchors[parts[parts.length - 1]];
      return (anchors[parts[0]].top + last.top + last.h) / 2;
    };
    const join = (parts, when) => parts.forEach((key, i) => arch.wire(b, {
      from: anchors[key].right, to: [BENCH.x - 6, middleOf(parts) + (parts.length > 1 ? (i - 0.5) * 20 : 0)], tone: 'line', at: when + 0.3 + i * 0.3,
    }));
    [
      { parts: ['source', 'stimulus'], key: 'stimulus', label: 'Load generator', text: '1.5 million simulated fans', iconName: 'team', word: 'source' },
      { parts: ['environment'], key: 'environment', label: 'Conditions', text: 'The site at its daily peak', word: 'environment' },
      { parts: ['artifact'], key: 'artifact', label: 'Probe', text: 'On the purchase path', iconName: 'search', word: 'artifact' },
      { parts: ['response'], key: 'response', label: 'Look for', text: 'An answer to every request', iconName: 'eye', word: 'response' },
    ].forEach(({ parts, key, label, text, iconName, word }) => {
      scenario.station(b, { x: BENCH.x, y: middleOf(parts) - BENCH.h / 2, w: BENCH.w, h: BENCH.h, part: key, label, text, iconName, at: shown(word) });
      join(parts, shown(word));
    });
    const GAUGE_H = 76;
    scenario.gauge(b, { x: BENCH.x, y: middleOf(['measure']) - GAUGE_H / 2, w: BENCH.w, label: 'The line between pass and fail', at: shown('response2') });
    join(['measure'], shown('response2'));
    sticker(b, 'Weeks before the sale', { x: 588, y: 14, at: shown('weeks'), variant: 'gold', iconName: 'calendar' });
  };
})();

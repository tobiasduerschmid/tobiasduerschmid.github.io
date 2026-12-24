/*
 * Kite's concept pictures for Stargazer exercise 1, Dead Air: nine short
 * animations on the SE Book's narration stage (the drafting-room blueprint),
 * drawn with the shared kits and nothing copied from them: WallKit, UmlKit,
 * ArchKit and ScenarioKit. The stage page (games/stargazer/concepts.html,
 * js/video-narration/stargazer-concepts-page.js) hands the pictures over as
 * a narration: each picture a scene, each of its steps a cue. Data:
 * _data/stargazer_concepts.yml; a picture's `art` picks its drawing below,
 * so Kite's id for a picture can change without touching this file.
 *
 * The teaching rule: each picture shows its idea happening on the ship's own
 * example, after the student has seen it on the ship, and settles into a
 * still that makes sense by itself. Labels sit on or beside what they name
 * (tie() records which, for the tests); no sentence is written in a picture,
 * since Kite's words and the description sit beside it; a state is written in
 * words as well as color. Numbers are the game's own (the data's `facts`,
 * checked against the game by scripts/tests/stargazer-concepts.test.js).
 *
 * What the kits lack is added here as the tick strip: a row of cells, one per
 * tick, like the game's air instrument, on which commands, heartbeats and
 * states are marked. Layout: the 960x540 picture body; nothing readable
 * within 8px of an edge. Styles: css/voidbound-concepts.css.
 */
(function () {
  'use strict';

  /** The stage's line id for each step ('picture/step' to 'picture-n'). */
  function lineIds(pictures) {
    const ids = {};
    pictures.forEach((picture) => picture.steps.forEach((step, i) => { ids[`${picture.id}/${step.id}`] = `${picture.id}-${i + 1}`; }));
    return ids;
  }

  window.SongChoreographies = window.SongChoreographies || {};
  window.SongChoreographies['stargazer-concepts'] = function choreograph({ song, kit, layers }) {
    const { fx, tween, EASE } = window.Timeline;
    const { el } = kit;
    const wall = window.WallKit;
    const uml = window.UmlKit;
    const arch = window.ArchKit;
    const scenario = window.ScenarioKit;
    const { pictures } = JSON.parse(document.getElementById('concept-pictures').textContent);
    const ids = lineIds(pictures);
    const { content } = layers;

    /** Records that `label` names `object` (data-label-of / data-object), so a test can check it sits beside it. */
    let ties = 0;
    function tie(label, object) {
      const key = object.dataset.object || `o${++ties}`;
      object.dataset.object = key;
      label.dataset.labelOf = key;
      return label;
    }

    /**
     * A Deployment view: the UML kit's allocation frame, whose tab names the
     * deployment style of allocation view by its own name, as the game's
     * console and the SE Book's views section do.
     */
    function deploymentFrame(parent, { title, ...options }) {
      const node = uml.frame(parent, { ...options, view: 'allocation' });
      node.querySelector('.uk-frame-name').textContent = title ? `Deployment view: ${title}` : 'Deployment view';
      return node;
    }

    /**
     * A tick strip at (x, y): one cell per tick from `from` to `to`, `cell`
     * pixels apart, `h` high. Returns { node, cells, center(tick), left(tick) };
     * a cell's state is a class (WallKit.track), and mark() puts a command,
     * heartbeat or count into it from a time.
     */
    function strip(parent, { x, y, from, to, cell, h = 40, at, className = '' }) {
      const node = wall.staged(parent, `sgc-strip${className ? ` ${className}` : ''}`, x, y);
      const cells = {};
      for (let tick = from; tick <= to; tick += 1) {
        const box = el('span', 'sgc-cell', node);
        box.style.width = `${cell - 4}px`;
        box.style.height = `${h}px`;
        cells[tick] = box;
      }
      wall.show(node, at, undefined, 'fade');
      return { node, cells, center: (tick) => x + (tick - from) * cell + cell / 2, left: (tick) => x + (tick - from) * cell, top: y, bottom: y + h };
    }
    /** Marks a cell from `at`: a command (a bar), a heartbeat (a pulse), or words such as a count. */
    function mark(cellNode, { kind, text, at }) {
      const node = el('span', `sgc-mark sgc-mark--${kind} is-staged`, cellNode, text);
      fx.pop(node, at, { from: 0.4 });
      return node;
    }
    /** The ticks' numbers under a strip, every `every` ticks, each on a label. */
    function tickNumbers(parent, { row, from, to, every = 1, y, at }) {
      for (let tick = from; tick <= to; tick += every) {
        const number = wall.staged(parent, 'sgc-tick', row.center(tick), y, String(tick));
        wall.show(number, at, undefined, 'fade');
      }
    }
    /** A vertical line at a moment, such as the fault, from y to y + h. */
    function marker(parent, { x, y, h, at }) {
      const node = wall.staged(parent, 'sgc-marker', x - 2, y);
      node.style.height = `${h}px`;
      return wall.show(node, at, undefined, 'fade');
    }
    /**
     * Repaints an ArchKit card with a state class and rewrites its line in words, without the kit's corner badge,
     * whose icons (an hourglass for down, a pencil for changed) would say waiting or editing where the picture
     * means no power or an open breaker.
     */
    function cardState(card, states) {
      wall.track(card, 'is-', states.map(({ at, state, sub }) => ({ at, state, words: sub })), card.querySelector('.ak-card-sub'));
      return card;
    }
    /** A row's name, on its label, at (x, y). */
    const rowName = (parent, x, y, text, at) => arch.tag(parent, { x, y, text, at, how: 'fade' });
    /** A WallKit bracket in the strips' size, so a short span can carry its name. */
    function span(parent, options) {
      const node = wall.bracket(parent, options);
      node.classList.add('sgc-bracket');
      return node;
    }

    // ----------------------------------------------------------------
    // P1. The scenario: six parts from the alarm card, and its limit
    // ----------------------------------------------------------------

    function drawScenario(a, { facts }, t) {
      const order = ['source', 'stimulus', 'environment', 'artifact', 'response', 'measure'];
      const parts = Object.fromEntries(order.map((key, i) => {
        const when = t('parts') + 0.3 + i * 0.85;
        return [key, { at: when, values: [{ at: when + 0.3, text: facts.parts[key] }] }];
      }));
      scenario.figure(a, { x: 24, y: 4, w: 912, slotTop: 88, slotBottom: 88, at: t('parts') + 0.1, parts });

      // The count a test makes: from the fans' last command up to the limit.
      const from = 0;
      const to = 12;
      const row = strip(a, { x: 64, y: 412, from, to, cell: 64, h: 44, at: t('count') });
      mark(row.cells[0], { kind: 'command', at: t('count') + 0.2 });
      for (let tick = 1; tick <= facts.limitTicks; tick += 1) {
        const when = t('count') + 0.5 + (tick - 1) * 0.26;
        mark(row.cells[tick], { kind: 'count', text: String(tick), at: when });
        wall.track(row.cells[tick], 'is-', [{ at: when, state: 'counted' }]);
      }
      const lastCommand = arch.tag(a, { x: 24, y: 368, text: 'Fans’ last command', at: t('count') + 0.2, how: 'fade' });
      tie(lastCommand, row.cells[0]);
      const limitX = row.left(facts.limitTicks + 1) - 2;
      const limit = marker(a, { x: limitX, y: 404, h: 60, at: t('count') + 0.5 + (facts.limitTicks - 1) * 0.26 });
      limit.classList.add('sgc-marker--limit');
      const limitTag = arch.tag(a, { x: limitX - 96, y: 362, text: `Limit: ${facts.limitTicks} ticks`, tone: 'red', at: t('count') + 0.6 + (facts.limitTicks - 1) * 0.26, how: 'fade' });
      tie(limitTag, limit);
    }

    // ----------------------------------------------------------------
    // P2. Views: the same three parts by where they run and by who talks to whom
    // ----------------------------------------------------------------

    function drawViews(a, picture, t) {
      const deployed = t('deployment');
      deploymentFrame(a, { x: 8, y: 8, w: 456, h: 516, key: [['node', 'node'], ['component', 'component']], keyAt: 'bottom', at: deployed + 0.1 });
      uml.node(a, { x: 32, y: 84, w: 400, h: 170, name: 'Reserve', stereotype: 'device', at: deployed + 0.4 });
      uml.node(a, { x: 32, y: 300, w: 400, h: 150, name: 'Rail A computer', stereotype: 'device', at: deployed + 1.4 });

      const cnc = t('connectors');
      uml.frame(a, { x: 496, y: 8, w: 456, h: 516, view: 'cnc', fullName: true, key: [['component', 'component'], ['port', 'port'], ['flow', 'connector']], keyAt: 'bottom', at: cnc });
      // Each part in the Deployment view, and its twin in the C&C view: both lit as the twin arrives.
      const parts = [
        { name: 'Air sensor', home: [52, 164, 180], chain: [634, 80, 180], ports: [{ side: 'bottom' }], at: deployed + 0.8 },
        { name: 'Fan drive', home: [244, 164, 180], chain: [634, 360, 180], ports: [{ side: 'top' }], at: deployed + 1.1 },
        { name: 'Oxygen controller', home: [92, 366, 280], chain: [584, 220, 280], ports: [{ side: 'top' }, { side: 'bottom' }], at: deployed + 1.8 },
      ];
      const arrivals = [cnc + 0.4, cnc + 1.6, cnc + 1.0];
      const chain = {};
      parts.forEach(({ name, home: [hx, hy, hw], chain: [cx, cy, cw], ports, at: when }, i) => {
        const lit = [{ at: arrivals[i], state: 'lit' }, { at: arrivals[i] + 1.3, state: '' }];
        const variant = hw < 200 ? 'compact' : undefined;
        uml.component(a, { x: hx, y: hy, w: hw, h: 64, name, variant, at: when, states: lit });
        chain[name] = uml.component(a, { x: cx, y: cy, w: cw, h: 64, name, variant, ports, at: arrivals[i], states: lit });
      });
      const flows = t('flows');
      const sensor = chain['Air sensor'].box;
      const controller = chain['Oxygen controller'].box;
      const fans = chain['Fan drive'].box;
      const readings = uml.connector(a, { from: uml.portFace(sensor, 'bottom'), to: uml.portFace(controller, 'top'), at: flows });
      const commands = uml.connector(a, { from: uml.portFace(controller, 'bottom'), to: uml.portFace(fans, 'top'), at: flows + 0.5 });
      tie(uml.label(a, { x: 742, y: 164, text: 'readings', stereotype: false, at: flows + 0.2 }), readings);
      tie(uml.label(a, { x: 742, y: 304, text: 'commands', stereotype: false, at: flows + 0.7 }), commands);
    }

    // ----------------------------------------------------------------
    // P3. Process control: the cabin air loop, and the loop opened
    // ----------------------------------------------------------------

    function drawProcessControl(a, { facts }, t) {
      const drawn = t('loop');
      const cut = t('cut');
      uml.frame(a, { x: 8, y: 8, w: 944, h: 524, view: 'cnc', fullName: true, key: [['component', 'component'], ['port', 'port'], ['flow', 'connector']], keyAt: 'bottom', at: drawn });
      const box = (x, y) => ({ x, y, w: 260, h: 104 });
      const S = box(60, 80);
      const C = box(640, 80);
      const F = box(640, 372);
      const P = box(60, 372);
      uml.component(a, { ...S, name: 'Air sensor', stereotype: 'sensor', ports: [{ side: 'right' }, { side: 'bottom' }], at: drawn + 0.2 });
      uml.component(a, {
        ...C, name: 'Oxygen controller', stereotype: 'controller', ports: [{ side: 'left' }, { side: 'bottom' }], at: drawn + 0.4,
        states: [{ at: cut, state: 'down', sub: 'No power' }],
      });
      // The count runs one tick every 0.18 s, so the fans' whole coast is counted before the picture settles.
      const tickStep = 0.18;
      const coastEnd = cut + 0.3 + facts.coastTicks * tickStep;
      const fans = uml.component(a, {
        ...F, name: 'Fan drive', stereotype: 'actuator', ports: [{ side: 'top' }, { side: 'left' }], at: drawn + 0.6,
        states: [{ at: drawn + 0.6, state: 'busy', sub: 'Turning' }, { at: cut + 0.3, state: 'idle', sub: 'Coasting' }, { at: coastEnd, state: 'down', sub: 'Stopped' }],
      });
      uml.component(a, { ...P, name: 'Cabin air', stereotype: 'plant', ports: [{ side: 'right' }, { side: 'top' }], at: drawn + 0.8 });
      const legs = [
        { from: uml.portFace(S, 'right'), to: uml.portFace(C, 'left'), label: [440, 84, 'reading'] },
        { from: uml.portFace(C, 'bottom'), to: uml.portFace(F, 'top'), label: [786, 300, 'command'] },
        { from: uml.portFace(F, 'left'), to: uml.portFace(P, 'right'), label: [436, 440, 'airflow'] },
        { from: uml.portFace(P, 'top'), to: uml.portFace(S, 'bottom'), label: [206, 262, 'oxygen level'] },
      ];
      legs.forEach((leg, i) => {
        const line = uml.connector(a, { from: leg.from, to: leg.to, at: drawn + 1 + i * 0.15 });
        const [lx, ly, words] = leg.label;
        tie(uml.label(a, { x: lx, y: ly, text: words, stereotype: false, at: drawn + 1.1 + i * 0.15 }), line);
      });
      // Two turns of the loop: each leg carries its token in turn, the next starting as one arrives.
      const hop = 0.42;
      for (let turn = 0; turn < 2; turn += 1) {
        legs.forEach((leg, i) => {
          const when = drawn + 1.5 + turn * 4 * hop * 1.05 + i * hop * 1.05;
          if (when + hop > cut) return;
          arch.token(a, { path: [leg.from, leg.to], at: when, duration: hop, until: when + hop + 0.05, size: 24, kind: 'event' });
        });
      }
      // The loop opens where the controller's commands no longer reach the fans.
      const cross = arch.cross(a, { x: 770, y: 222, size: 44, at: cut + 0.2 });
      tie(arch.tag(a, { x: 632, y: 204, text: 'Loop open', tone: 'red', at: cut + 0.3 }), cross);
      // Ticks since the fans' last command, while they coast and then stop.
      const counted = Array.from({ length: facts.coastTicks + 1 }, (_, n) => ({
        at: cut + 0.3 + n * tickStep, text: `${n} ${n === 1 ? 'tick' : 'ticks'}`, state: n === facts.coastTicks ? 'bad' : 'warn',
      }));
      tie(arch.readout(a, { x: 340, y: 300, w: 294, label: 'Since last command', values: counted, at: cut + 0.3, iconName: 'timer' }), fans);
    }

    // ----------------------------------------------------------------
    // P4. A shared cause: one rail feeds both controllers and the watchdog
    // ----------------------------------------------------------------

    function drawSharedCause(a, picture, t) {
      const fed = t('feed');
      const trip = t('trip');
      const down = trip + 0.6;
      cardState(arch.card(a, { x: 40, y: 202, w: 260, title: 'Rail A', sub: 'Breaker closed', iconName: 'bolt', at: fed + 0.1 }),
        [{ at: trip, state: 'changed', sub: 'Breaker open' }]);
      [['Primary controller', 'Deciding', 72], ['Spare controller', 'Standing by', 202], ['Watchdog', 'Listening', 332]].forEach(([title, sub, y], i) => cardState(
        arch.card(a, { x: 600, y, w: 320, title, sub, iconName: 'chip', at: fed + 0.6 + i * 0.3 }),
        [{ at: down, state: 'down', sub: 'No power' }],
      ));
      // The rail's power: gold while it flows, a dashed grey line once the breaker is open.
      const legs = [
        { from: [300, 240], to: [470, 240], head: false },
        { from: [470, 110], to: [470, 370], head: false },
        { from: [470, 110], to: [600, 110], head: true },
        { from: [470, 240], to: [600, 240], head: true },
        { from: [470, 370], to: [600, 370], head: true },
      ];
      let trunk;
      legs.forEach((leg, i) => {
        arch.wire(a, { ...leg, tone: 'gold', at: fed + 0.3 + i * 0.15, until: trip + 0.25 });
        const off = arch.wire(a, { ...leg, tone: 'line', dashed: true, at: trip });
        if (i === 0) trunk = off;
      });
      tie(arch.tag(a, { x: 318, y: 190, text: 'One cause', tone: 'red', at: t('cause') + 0.1 }), trunk);
    }

    // ----------------------------------------------------------------
    // P5. Active and passive redundancy, under one rail A cut
    // ----------------------------------------------------------------

    function drawRedundancy(a, { facts }, t) {
      const from = 4;
      const to = 20;
      const cell = 40;
      const x = 200;
      // Tick k is drawn at tickAt(k): the commands go out as the strip fills.
      const tickAt = (tick) => t('cycles') + 0.3 + (tick - from) * ((t('fault') - t('cycles') - 0.3) / (facts.faultTick - from));
      const lanes = [
        { y: 0, title: 'Active redundancy', summary: 'Two at work', active: true },
        { y: 170, title: 'Passive redundancy', summary: 'One at work, one idle', active: false },
      ];
      for (const lane of lanes) {
        const top = lane.y;
        arch.tag(a, { x: 24, y: top + 6, text: lane.title, tone: 'gold', at: t('cycles') + 0.1, how: 'fade' });
        rowName(a, 24, top + 56, 'Primary', t('cycles') + 0.1);
        rowName(a, 24, top + 108, lane.active ? 'Second' : 'Warm spare', t('cycles') + 0.1);
        const primary = strip(a, { x, y: top + 52, from, to, cell, at: t('cycles') + 0.1 });
        const second = strip(a, { x, y: top + 104, from, to, cell, at: t('cycles') + 0.1 });
        if (!lane.active) tickNumbers(a, { row: primary, from, to, every: 2, y: top + 214, at: t('cycles') + 0.1 });
        const firstSpare = facts.faultTick + facts.passiveWait - facts.activeWait;
        for (let tick = from; tick <= to; tick += 1) {
          const when = tickAt(tick);
          const cycle = tick % 2 === 0;
          if (tick < facts.faultTick) {
            if (cycle) mark(primary.cells[tick], { kind: 'command', at: when });
          } else wall.track(primary.cells[tick], 'is-', [{ at: when, state: 'off' }]);
          if (lane.active) {
            if (cycle) mark(second.cells[tick], { kind: 'command', at: when });
          } else if (tick >= firstSpare) {
            if (cycle) mark(second.cells[tick], { kind: 'command', at: when });
            wall.track(second.cells[tick], 'is-', [{ at: when, state: 'serving' }]);
          } else wall.track(second.cells[tick], 'is-', [{ at: when, state: 'standby' }]);
        }
        const fault = marker(a, { x: primary.left(facts.faultTick), y: top + 44, h: 104, at: t('fault') });
        tie(arch.tag(a, { x: primary.left(facts.faultTick) + 10, y: top + 6, text: 'Rail A fails', tone: 'red', at: t('fault'), how: 'fade' }), fault);
        arch.cross(a, { x: primary.center(facts.faultTick), y: top + 72, size: 34, at: t('fault') + 0.1 });
        tie(arch.tag(a, { x: 676, y: top + 6, text: lane.summary, at: t('compare') + 0.2, how: 'fade' }), primary.node);
        if (!lane.active) {
          // The wait the fans have: from the last command before the cut to the spare's first. It carries no number:
          // the student's own scenarios measured the longest wait over many moments, and this is one of them.
          const lastCommand = facts.faultTick - facts.activeWait;
          const gap = span(a, {
            x: primary.center(lastCommand), y: top + 148, w: primary.center(lastCommand + facts.passiveWait) - primary.center(lastCommand),
            text: 'The wait for a command', under: true, at: t('compare'),
          });
          tie(gap, second.node);
        }
      }
    }

    // ----------------------------------------------------------------
    // P6. The heartbeat: pulses stop, the watchdog waits, the spare starts
    // ----------------------------------------------------------------

    function drawHeartbeat(a, { facts }, t) {
      const from = 6;
      const to = 18;
      const cell = 70;
      const x = 24;
      const lastBeat = facts.faultTick - facts.heartbeatEvery;
      const starts = lastBeat + facts.timeout;
      const serves = starts + facts.startup;
      // Ticks before the cut pass quickly; the silent ticks slowly, one a second; the takeover at the end.
      const tickAt = (tick) => {
        if (tick < facts.faultTick) return t('beats') + 0.4 + (tick - from) * 0.7;
        if (tick <= starts) return t('silence') + (tick - facts.faultTick) * 0.95;
        return t('takeover') + (tick - starts - 1) * 0.55;
      };
      rowName(a, x, 4, 'Heartbeat', t('beats'));
      const beats = strip(a, { x, y: 40, from, to, cell, at: t('beats') });
      rowName(a, x, 112, 'Watchdog', t('beats'));
      const watchdog = strip(a, { x, y: 150, from, to, cell, at: t('beats') });
      rowName(a, x, 206, 'Spare', t('beats'));
      const spare = strip(a, { x, y: 242, from, to, cell, at: t('beats') });
      rowName(a, x, 334, 'Fan command', t('beats'));
      const commands = strip(a, { x, y: 370, from, to, cell, at: t('beats') });
      tickNumbers(a, { row: commands, from, to, y: 418, at: t('beats') });

      for (let tick = from; tick <= to; tick += 1) {
        const when = tickAt(tick);
        if (tick % facts.heartbeatEvery === 0 && tick <= lastBeat) mark(beats.cells[tick], { kind: 'beat', at: when });
        if (tick > lastBeat && tick <= starts) {
          mark(watchdog.cells[tick], { kind: 'count', text: String(tick - lastBeat), at: when });
          wall.track(watchdog.cells[tick], 'is-', [{ at: when, state: tick === starts ? 'over' : 'counted' }]);
        }
        const state = tick <= starts ? 'standby' : tick < serves ? 'starting' : 'serving';
        wall.track(spare.cells[tick], 'is-', [{ at: when, state }]);
        if (tick % 2 === 0 && (tick < facts.faultTick || tick >= facts.firstCommand)) mark(commands.cells[tick], { kind: 'command', at: when });
      }
      const fault = marker(a, { x: beats.left(facts.faultTick), y: 32, h: 426, at: tickAt(facts.faultTick) });
      tie(arch.tag(a, { x: beats.left(facts.faultTick) - 72, y: 464, text: 'Rail A fails', tone: 'red', at: tickAt(facts.faultTick), how: 'fade' }), fault);
      tie(arch.tag(a, { x: beats.center(lastBeat) - 82, y: 4, text: 'Last heartbeat', at: tickAt(facts.faultTick), how: 'fade' }), beats.cells[lastBeat]);
      tie(span(a, {
        x: watchdog.center(lastBeat), y: 108, w: watchdog.center(starts) - watchdog.center(lastBeat),
        text: `Timeout: ${facts.timeout} ticks`, at: tickAt(starts) + 0.3,
      }), watchdog.node);
      tie(span(a, {
        x: spare.center(starts), y: 286, w: spare.center(serves) - spare.center(starts),
        text: `Startup: ${facts.startup}`, under: true, at: tickAt(serves),
      }), spare.node);
      tie(arch.tag(a, { x: commands.center(facts.firstCommand) - 60, y: 332, text: 'First command', tone: 'gold', at: tickAt(facts.firstCommand) + 0.1, how: 'fade' }), commands.cells[facts.firstCommand]);
    }

    // ----------------------------------------------------------------
    // P7. The trade-off: the fans' wait against the controllers' power
    // ----------------------------------------------------------------

    function drawTradeOff(a, { facts }, t) {
      // The waits carry no number: the student measured their own, the longest over many moments (design section 40).
      const { active, passive } = facts;
      const pans = arch.tradeoff(a, {
        x: 480, y: 96, beam: 560, h: 150, at: t('balance') + 0.1,
        pans: [
          { w: 380, title: 'Availability', effect: 'neutral', iconName: 'timer', at: t('balance') + 0.3, items: [
            { name: 'Active: shorter wait', at: t('active') },
            { name: 'Warm spare: longer wait', at: t('passive') },
          ] },
          { w: 380, title: 'Power', effect: 'neutral', iconName: 'bolt', at: t('balance') + 0.5, items: [
            { name: `Active: ${active.powerW} W`, at: t('active') + 0.3 },
            { name: `Warm spare: ${passive.powerW} W`, at: t('passive') + 0.3 },
          ] },
        ],
        // A negative angle lowers the left pan: each design leans to the quality it favors.
        tilts: [{ at: t('active') + 0.6, angle: -7 }, { at: t('passive') + 0.6, angle: 7 }],
      });
      const [waits, watts] = pans.map((pan) => [...pan.querySelectorAll('.ak-pan-item')]);
      wall.lit(waits[0], [[t('active'), t('passive')]]);
      wall.lit(watts[0], [[t('active') + 0.3, t('passive')]]);
      wall.lit(waits[1], [[t('passive')]]);
      wall.lit(watts[1], [[t('passive') + 0.3]]);
      const sensitivity = arch.tag(a, { x: 40, y: 272, text: 'Sensitivity point: heartbeat timeout', tone: 'gold', at: t('sensitivity') + 0.1 });
      tie(sensitivity, pans[0]);
      fx.bump(waits[1], t('sensitivity') + 0.5, 0.06);
    }

    // ----------------------------------------------------------------
    // P8. The decision record, and the event that would reverse it
    // ----------------------------------------------------------------

    function drawDecisionRecord(a, picture, t) {
      const lines = [
        ['Driver', 'Air moves when either rail fails'],
        ['Decision', 'Controllers on different rails'],
        ['Mechanism', 'No rail shared by both'],
        ['Alternative', 'The other readiness that passes'],
        ['Cost', 'Wait or power, with its number'],
        ['Evidence', 'A rail cut of this design'],
        ['Reverse it if', 'Both rails fail together'],
      ];
      const record = wall.listCard(a, {
        x: 24, y: 8, w: 560, title: 'Decision record', iconName: 'file', at: t('lines') + 0.1,
        items: lines.map(([text, why], i) => ({ text, why, at: t('lines') + 0.4 + i * 0.7 })),
      });
      // The last line's middle, from the card's own layout, so the line to the event leaves level with it.
      const last = record.querySelector('.sk-list-item:last-child');
      let middle = 8 + last.offsetTop + last.offsetHeight / 2;
      for (let n = last.offsetParent; n && n !== record; n = n.offsetParent) middle += n.offsetTop;
      const reverse = t('reverse');
      const event = arch.card(a, { x: 650, y: middle - 36, w: 290, title: 'Both rails fail', sub: 'Later, on the ship', iconName: 'warning', at: reverse + 0.4 });
      const link = arch.wire(a, { from: [584, middle], to: [650, middle], tone: 'gold', at: reverse });
      tie(event, link);
      tie(kit.stamp(a, 'Decide again', { x: 640, y: middle - 96, at: reverse + 1.1, color: 'gold', rotate: -4, small: true, shake: false, from: 1.8 }), event);
    }

    // ----------------------------------------------------------------
    // P9. Design as decided and software as built, under each rail cut
    // ----------------------------------------------------------------

    function drawAsBuilt(a, picture, t) {
      const drawn = t('drawings');
      const patch = t('patch');
      const cutB = t('cut-b');
      const cutA = t('cut-a');
      [{ x: 8, title: 'as decided', built: false }, { x: 496, title: 'as built', built: true }].forEach(({ x, title, built }) => {
        const view = deploymentFrame(a, { x, y: 8, w: 456, h: 452, title, key: [['node', 'node'], ['component', 'component']], keyAt: 'bottom', at: drawn + 0.1 });
        uml.node(a, { x: x + 20, y: 64, w: 412, h: 158, name: 'Rail A computer', stereotype: 'device', at: drawn + 0.3 });
        uml.node(a, { x: x + 20, y: 244, w: 412, h: 158, name: 'Rail B computer', stereotype: 'device', at: drawn + 0.5 });
        const onA = [{ at: cutA, state: 'down', sub: 'No power' }];
        uml.component(a, { x: x + 32, y: 144, w: 190, h: 64, name: 'Primary', sub: 'Serving', at: drawn + 0.7, states: [{ at: drawn, state: '', sub: 'Serving' }, ...onA] });
        const second = uml.component(a, {
          x: x + 32, y: 324, w: 190, h: 64, name: 'Second', sub: 'Standing by', at: drawn + 0.9,
          states: [{ at: drawn, state: '', sub: 'Standing by' }, ...(built ? onA : [{ at: cutB, state: 'down', sub: 'No power' }, { at: cutA, state: 'busy', sub: 'Serving' }])],
        });
        if (built) {
          // Kite's patch: along the Rail B computer, then up onto the Rail A computer.
          second.classList.add('sgc-moving');
          tween(second, [{ translate: '0px 0px' }, { translate: '198px 0px', offset: 0.5 }, { translate: '198px -180px' }], patch, 1.4, EASE.inOut);
          tie(arch.tag(a, { x: x + 318, y: 100, text: 'Changed', tone: 'red', at: patch + 1.5, how: 'fade' }), second);
        }
        const verdict = scenario.verdict(a, {
          x: x + 6, y: 476,
          states: [
            { at: cutB + 0.6, kind: 'pass', text: 'Rail B cut: air holds' },
            { at: cutA + 0.6, kind: built ? 'fail' : 'pass', text: built ? 'Rail A cut: air stops' : 'Rail A cut: air holds' },
          ],
          at: cutB + 0.6,
        });
        tie(verdict, view);
      });
    }

    const DRAWINGS = {
      scenario: drawScenario,
      views: drawViews,
      'process-control': drawProcessControl,
      'shared-cause': drawSharedCause,
      redundancy: drawRedundancy,
      heartbeat: drawHeartbeat,
      'trade-off': drawTradeOff,
      'decision-record': drawDecisionRecord,
      'as-built': drawAsBuilt,
    };

    for (const picture of pictures) {
      const draw = DRAWINGS[picture.art];
      if (!draw) throw new Error(`No drawing for "${picture.art}"`);
      const line = (step) => {
        const id = ids[`${picture.id}/${step}`];
        if (!id) throw new Error(`Unknown step ${picture.id}/${step}`);
        return id;
      };
      const node = kit.scene(content, picture.start, picture.end, { exit: 'fade' });
      wall.topicTag(node, { kind: picture.heading.kind, name: picture.heading.name, iconName: picture.heading.icon, at: picture.start + 0.15 });
      draw(wall.body(node), picture, (step) => song.line(line(step)).start);
    }
  };
})();

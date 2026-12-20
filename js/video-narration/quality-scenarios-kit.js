/*
 * Shared pieces of the Quality attribute scenarios video narration
 * (window.ScenarioKit, reached in scenes as stage.scenario; styles:
 * css/video-narration-quality-scenarios.css). Built on the wall kit; scenes
 * add the architecture kit, the UML kit, and the lesson's illustrations
 * (ScenarioArt) around these pieces.
 *
 * The lesson teaches one notation, so every piece draws the same six parts
 * (PARTS) in the same order, with the same names, icons, and colors. The
 * parts come in three pairs, and each pair is printed on its own paper:
 *
 *   trigger (gold):   Source, who or what causes it; Stimulus, what arrives;
 *   context (violet): Environment, under which conditions; Artifact, which
 *                     piece is hit;
 *   outcome (cyan):   Response, what happens; Response measure, how do we
 *                     judge it.
 *
 * Within a pair the parts differ by shape and icon, so color is never the
 * only cue. The pieces:
 *
 *   figure   the six-part figure, after Bass, Clements, and Kazman's Figure
 *            4.1: a Source box, a Stimulus arrow into an Artifact box that
 *            stands in an Environment band, a Response arrow out of it, and a
 *            Response measure dial. Each part's value is written in a slot
 *            joined to its shape by a short leader: each pair's first part
 *            above the shapes, its second below, so every slot is a pair
 *            wide. A slot is a dashed place (empty, asking the part's
 *            question, or holding a draft's phrase still to be sharpened)
 *            until a value is written in, on the part's paper;
 *   card     a scenario card: the same six parts as labeled rows, for reading
 *            a whole scenario; a row can be a dashed question until it is
 *            answered, hold several lines that light one by one, and carry a
 *            design note pinned beside it;
 *   chip     a scenario chip: one scenario by name, with an optional check or
 *            cross, on paper whose spine shows the three pairs' colors;
 *   slip     a requirement as someone wrote it, typed on a cream slip: its
 *            flawed words get a red wavy underline that branches into named
 *            tags, and the slip can be struck through; a repair is a slip in
 *            tone 'fix';
 *   gauge    a response measure put to a test: a dial with a threshold and a
 *            verdict written in words (Pass, Fail, Not tested);
 *   verdict  a small mark with an icon and a word (Counts, Does not count...);
 *   chips    a row of example values, on one part's paper;
 *   define   a part's definition card (WallKit.listCard) in the part's colors,
 *            with optional example chips inside;
 *   aside    a small dashed tag that qualifies a picture, such as Our design,
 *            for illustration;
 *   station  one station of a test bench (Load generator, Probe...), on the
 *            paper of the part it comes from, so a scenario reads as a test;
 *   bars     response times as a bar chart on paper, with the bars' average
 *            as a dashed line: what an average hides.
 *
 * Every builder schedules its own motion on the Timeline, and every pose is a
 * pure function of narration time. A state that changes over time is a class
 * (is-lit, is-filled, is-asked, is-flagged, is-struck, is-good, is-bad),
 * never an inline color. Coordinates are CSS pixels inside the picture's
 * 960x540 body.
 */
(function () {
  'use strict';

  const { fx, onFrame, progress, easeInOutCubic } = window.Timeline;
  const kit = window.SongKit;
  const { el, svg, icon } = kit;
  const wall = window.WallKit;
  const { staged, show, lit, latest, track } = wall;

  // ------------------------------------------------------------------
  // The six parts
  // ------------------------------------------------------------------

  /**
   * The six parts in their canonical order: key, name, the question each
   * answers, its icon (the same as the lesson's heading for that part), its
   * pair (the paper it is printed on), and where its slot sits in the figure
   * (above or below the shapes).
   */
  const PARTS = [
    { key: 'source', name: 'Source', question: 'Who or what causes it?', iconName: 'user', pair: 'trigger', row: 'top' },
    { key: 'stimulus', name: 'Stimulus', question: 'What arrives?', iconName: 'bolt', pair: 'trigger', row: 'bottom' },
    { key: 'environment', name: 'Environment', question: 'Under which conditions?', iconName: 'cloud', pair: 'context', row: 'top' },
    { key: 'artifact', name: 'Artifact', question: 'Where does it apply?', iconName: 'box', pair: 'context', row: 'bottom' },
    { key: 'response', name: 'Response', question: 'What happens?', iconName: 'forward', pair: 'outcome', row: 'top' },
    { key: 'measure', name: 'Response measure', question: 'How well?', iconName: 'timer', pair: 'outcome', row: 'bottom' },
  ];
  const PART = Object.fromEntries(PARTS.map((each) => [each.key, each]));
  const PAIRS = ['trigger', 'context', 'outcome'];

  function part(key) {
    if (!PART[key]) throw new Error(`ScenarioKit has no part "${key}"`);
    return PART[key];
  }

  /** The classes that print a piece on its part's paper (css: --qs-paper, --qs-edge). */
  const partClass = (key) => `qs-part qs-part--${key} qs-pair--${part(key).pair}`;

  /** A part's icon and name in dark ink, side by side or `stacked`. */
  function partName(parent, key, { stacked = false, className = '' } = {}) {
    const node = el('span', `qs-name${stacked ? ' qs-name--stacked' : ''}${className ? ` ${className}` : ''}`, parent);
    node.append(icon(part(key).iconName));
    el('b', null, node, part(key).name);
    return node;
  }

  /** Lit intervals [[from, to], ...] from a spec's `lit`, which may be a single [from, to]. */
  const intervals = (spec) => (!spec ? [] : Array.isArray(spec[0]) ? spec : [spec]);

  // ------------------------------------------------------------------
  // The six-part figure
  // ------------------------------------------------------------------

  /**
   * The figure's layout in pixels: the columns' gap, the default heights of
   * the slots above and below the shapes (three lines of 20px words each),
   * the shapes' row, the space between the rows, and the block arrows'
   * half-heights and tip. Every height stays the same at any width.
   */
  const FIGURE = { gap: 12, slotTop: 88, slotBottom: 88, row: 124, between: 12, arrowBody: 20, arrowHead: 32, arrowTip: 28 };

  /** A block arrow's outline from x0 to x1 around the center line cy. */
  function blockArrow(x0, x1, cy) {
    const { arrowBody: b, arrowHead: h, arrowTip: tip } = FIGURE;
    const neck = x1 - tip;
    return `M${x0} ${cy - b} H${neck} V${cy - h} L${x1} ${cy} L${neck} ${cy + h} V${cy + b} H${x0} Z`;
  }

  /**
   * The response measure's dial: an arc that passes up to `threshold` and
   * fails beyond it, a threshold tick, and a needle at `value` (0 to 1;
   * hidden when undefined). Returns the svg, its needle, and aim(value).
   */
  function dialArt(parent, { threshold = 0.7, value } = {}) {
    const art = svg('svg', { class: 'qs-dial', viewBox: '0 0 100 58', 'aria-hidden': 'true' }, parent);
    const point = (p, r) => {
      const angle = Math.PI * (1 - p);
      return [50 + r * Math.cos(angle), 52 - r * Math.sin(angle)].map((v) => +v.toFixed(2));
    };
    const arc = (from, to, r) => {
      const [ax, ay] = point(from, r);
      const [bx, by] = point(to, r);
      return `M${ax} ${ay} A${r} ${r} 0 0 1 ${bx} ${by}`;
    };
    svg('path', { class: 'qs-dial-pass', d: arc(0, threshold, 40) }, art);
    svg('path', { class: 'qs-dial-fail', d: arc(threshold, 1, 40) }, art);
    const [t1x, t1y] = point(threshold, 30);
    const [t2x, t2y] = point(threshold, 50);
    svg('path', { class: 'qs-dial-tick', d: `M${t1x} ${t1y} L${t2x} ${t2y}` }, art);
    const needle = svg('g', { class: 'qs-dial-needle' }, art);
    svg('path', { d: 'M50 52 L50 18' }, needle);
    svg('circle', { cx: 50, cy: 52, r: 5 }, needle);
    const aim = (p) => needle.setAttribute('transform', `rotate(${(-90 + 180 * p).toFixed(1)} 50 52)`);
    aim(value ?? 0);
    if (value === undefined) needle.classList.add('is-hidden');
    return { art, needle, aim };
  }

  /**
   * Writes a slot's values over time: entries = [{ at, text }], text a string
   * or an array of lines; each new value replaces the last and fades in; an
   * entry without `at` is there from the start. A line may be { text, at }:
   * it keeps its place from the value's start and fades in on its own at
   * `at`, so the conditions of a measure arrive one by one while the lines
   * already written stay still. Until its first value, the slot asks its
   * question from `questionAt`; `prompts` = [{ at, text, flag }] replaces the
   * question's words over time (a draft's phrase, then perhaps a question
   * about it), and a prompt with `flag` marks the slot as questioned.
   */
  function writeSlot(slot, words, question, entries, questionAt, prompts = []) {
    const sorted = entries.map((entry) => ({ ...entry, at: entry.at ?? -Infinity })).sort((a, b) => a.at - b.at);
    const asks = prompts.map((prompt) => ({ ...prompt, at: prompt.at ?? -Infinity })).sort((a, b) => a.at - b.at);
    let shown = null;
    let lines = [];
    let prompted = null;
    onFrame((t) => {
      if (asks.length) {
        const prompt = latest(asks, t);
        if (prompt !== prompted) {
          question.textContent = prompt.text;
          slot.classList.toggle('is-flagged', Boolean(prompt.flag));
          prompted = prompt;
        }
      }
      let entry = null;
      for (const each of sorted) if (each.at <= t) entry = each;
      if (entry !== shown) {
        lines = [].concat(entry ? entry.text : [])
          .map((line) => (typeof line === 'string' ? { text: line } : line))
          .map(({ text, at: when }) => ({ node: el('span', 'qs-slot-line', null, text), at: when }));
        words.replaceChildren(...lines.map((line) => line.node));
        slot.classList.toggle('is-filled', Boolean(entry));
        shown = entry;
      }
      lines.forEach(({ node, at: when }) => {
        if (when !== undefined) node.style.opacity = String(progress(t, when, 0.35));
      });
      words.style.opacity = entry && Number.isFinite(entry.at) ? String(progress(t, entry.at, 0.35)) : '1';
      const asked = questionAt !== undefined && t >= questionAt;
      slot.classList.toggle('is-asked', asked);
      question.style.opacity = asked && Number.isFinite(questionAt) ? String(progress(t, questionAt, 0.35)) : '1';
    });
  }

  /**
   * The six-part figure at (x, y), `w` wide: 912 fills the picture; below
   * about 820 the arrows' names no longer fit their columns. `slots`: true
   * draws all six slots, false none (the compact figure, FIGURE.row high),
   * or an array of part keys draws only those. With all slots it is 324 high
   * (figure.h); `slotTop` and `slotBottom` (default 88, three lines of
   * words) make room for longer values: a measure of three conditions (five
   * lines) needs slotBottom 146, which makes the figure 382 high.
   *
   * parts = { [key]: { at, values: [{ at, text }], questionAt, lit } }: when
   * the part appears (default: one after another from `at`), the values
   * written into its slot (text a string, or an array of lines such as a
   * measure's conditions, each a string or { text, at } to arrive on its
   * own; a later value replaces an earlier one), when its
   * question shows in its empty slot (`questions: true` shows every
   * question from the start), and when it is lit ([from, to] or a list).
   *
   * drafts = { [key]: text | [{ at, text, flag }] } (default {}: every empty
   * slot asks its part's question): the words an unfilled slot shows in
   * place of its question, in the same dashed, italic look, from the start:
   * a first draft's phrase for the part, not yet sharpened. A list changes
   * the words over time (an entry without `at` shows from the start); an
   * entry with `flag: true` marks the slot as questioned, in red
   * (is-flagged), for a question asked about the draft's phrase.
   *
   * Returns { node, h, parts }: parts[key] = { shape, slot, box, slotBox,
   * anchor }, boxes { x, y, w, h } and anchor points [x, y] (top, bottom,
   * left, right, center of the shape) in the parent's coordinates, so a
   * scene can point a tag or an arrow at a part.
   */
  function figure(parent, {
    x, y, w = 912, slots = true, slotTop = FIGURE.slotTop, slotBottom = FIGURE.slotBottom,
    questions = false, drafts = {}, parts = {}, at, until, how = 'fade', step = 0.12,
  }) {
    const drawn = PARTS.filter((each) => slots === true || (Array.isArray(slots) && slots.includes(each.key)));
    const hasTop = drawn.some((each) => each.row === 'top');
    const hasBottom = drawn.some((each) => each.row === 'bottom');
    const { gap, row, between, arrowBody, arrowHead } = FIGURE;
    const col = (w - 5 * gap) / 6;
    const colX = (i) => i * (col + gap);
    const pairW = 2 * col + gap;
    const r = hasTop ? slotTop + between : 0;
    const h = r + row + (hasBottom ? between + slotBottom : 0);
    const node = staged(parent, 'qs-figure', x, y);
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    const place = (piece, box) => {
      Object.assign(piece.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
      return piece;
    };

    // The shapes, in the figure's own coordinates; cy is the arrows' center line.
    const cy = r + 80;
    const boxes = {
      source: { x: colX(0), y: r + 30, w: col, h: row - 30 },
      environment: { x: colX(2), y: r, w: pairW, h: row },
      artifact: { x: colX(3) + 2, y: r + 46, w: col - 22, h: row - 54 },
      measure: { x: colX(5), y: r, w: col, h: row },
    };
    const arrowBox = (from, to) => ({ x: from, y: cy - arrowHead, w: to - from, h: 2 * arrowHead });
    boxes.stimulus = arrowBox(boxes.source.x + col + 6, boxes.artifact.x - 6);
    boxes.response = arrowBox(boxes.artifact.x + boxes.artifact.w + 6, colX(5) - 6);

    const shapes = {};
    // The band first, so the stimulus arrow and the artifact lie on it.
    shapes.environment = place(el('div', `qs-band ${partClass('environment')} is-staged`, node), boxes.environment);
    partName(shapes.environment, 'environment', { className: 'qs-band-name' });
    shapes.source = place(el('div', `qs-box ${partClass('source')} is-staged`, node), boxes.source);
    partName(shapes.source, 'source', { stacked: true });
    shapes.artifact = place(el('div', `qs-box ${partClass('artifact')} is-staged`, node), boxes.artifact);
    partName(shapes.artifact, 'artifact', { stacked: true });
    shapes.measure = place(el('div', `qs-box qs-box--measure ${partClass('measure')} is-staged`, node), boxes.measure);
    dialArt(shapes.measure, { value: 0.38 });
    el('b', 'qs-box-name', shapes.measure, part('measure').name);
    // An arrow is an outline in its part's paper, its name on the same paper
    // over its body: the stimulus's in the column it owns, the response's
    // just past the band.
    [['stimulus', colX(1) + 4], ['response', boxes.response.x + 10]].forEach(([key, nameX]) => {
      const box = boxes[key];
      const arrow = place(el('div', `qs-arrow ${partClass(key)} is-staged`, node), box);
      const art = svg('svg', { class: 'qs-arrow-art', viewBox: `0 0 ${box.w} ${box.h}`, 'aria-hidden': 'true' }, arrow);
      const d = blockArrow(2, box.w - 2, box.h / 2);
      svg('path', { class: 'qs-arrow-glow', d }, art);
      svg('path', { class: 'qs-arrow-body', d }, art);
      partName(arrow, key, { className: 'qs-arrow-name' }).style.left = `${nameX - box.x}px`;
      shapes[key] = arrow;
    });

    // The slots: each pair's first part above, its second below, a pair
    // wide, each joined to its shape by a leader at the shape's middle.
    const leaderX = {
      source: colX(0) + col / 2, environment: colX(2) + pairW / 2, response: colX(4) + col / 2,
      stimulus: colX(1) + col / 2, artifact: boxes.artifact.x + boxes.artifact.w / 2, measure: colX(5) + col / 2,
    };
    const shapeTop = { source: boxes.source.y, environment: r, response: cy - arrowBody };
    const shapeBottom = { stimulus: cy + arrowBody, artifact: boxes.artifact.y + boxes.artifact.h, measure: r + row };
    const slotNodes = {};
    const slotBoxes = {};
    const leaders = {};
    drawn.forEach((each) => {
      const top = each.row === 'top';
      const box = { x: colX(2 * PAIRS.indexOf(each.pair)), y: top ? 0 : r + row + between, w: pairW, h: top ? slotTop : slotBottom };
      const slot = place(el('div', `qs-slot ${partClass(each.key)} is-staged`, node), box);
      const question = el('span', 'qs-slot-question', slot, each.question);
      const words = el('span', 'qs-slot-words', slot);
      const [from, to] = top ? [box.h, shapeTop[each.key]] : [shapeBottom[each.key], box.y];
      leaders[each.key] = place(el('span', `qs-leader ${partClass(each.key)} is-staged`, node), { x: leaderX[each.key] - 1.5, y: from, w: 3, h: to - from });
      const spec = parts[each.key] || {};
      const draft = drafts[each.key];
      const prompts = draft === undefined ? [] : typeof draft === 'string' ? [{ text: draft }] : draft;
      writeSlot(slot, words, question, spec.values || [], spec.questionAt ?? (questions || prompts.length ? -Infinity : undefined), prompts);
      slotNodes[each.key] = slot;
      slotBoxes[each.key] = box;
    });

    const inParent = (box) => box && { x: x + box.x, y: y + box.y, w: box.w, h: box.h };
    const result = {};
    PARTS.forEach((each, i) => {
      const spec = parts[each.key] || {};
      const when = spec.at ?? at + 0.15 + i * step;
      [shapes[each.key], slotNodes[each.key], leaders[each.key]].filter(Boolean)
        .forEach((piece) => fx.rise(piece, when, { distance: 12, duration: 0.35 }));
      if (spec.lit) [shapes[each.key], slotNodes[each.key]].filter(Boolean).forEach((piece) => lit(piece, intervals(spec.lit)));
      const box = inParent(boxes[each.key]);
      result[each.key] = {
        shape: shapes[each.key], slot: slotNodes[each.key], box, slotBox: inParent(slotBoxes[each.key]),
        anchor: {
          top: [box.x + box.w / 2, box.y], bottom: [box.x + box.w / 2, box.y + box.h],
          left: [box.x, box.y + box.h / 2], right: [box.x + box.w, box.y + box.h / 2], center: [box.x + box.w / 2, box.y + box.h / 2],
        },
      };
    });
    show(node, at, until, how);
    return { node, h, parts: result };
  }

  // ------------------------------------------------------------------
  // Verdicts
  // ------------------------------------------------------------------

  /** Each verdict's word, icon, and tone (good, bad, or open): a state is never color alone. */
  const VERDICTS = {
    pass: { text: 'Pass', iconName: 'check', tone: 'good' },
    fail: { text: 'Fail', iconName: 'cross', tone: 'bad' },
    held: { text: 'Held', iconName: 'check', tone: 'good' },
    notHeld: { text: 'Not held', iconName: 'cross', tone: 'bad' },
    counts: { text: 'Counts', iconName: 'check', tone: 'good' },
    notCounts: { text: 'Does not count', iconName: 'cross', tone: 'bad' },
    untested: { text: 'Not tested', iconName: 'question', tone: 'open' },
    missing: { text: 'Missing', iconName: 'warning', tone: 'bad' },
    // A scenario chip's bare marks: the icon's shape, not its color, tells them apart.
    check: { text: '', iconName: 'check', tone: 'good' },
    cross: { text: '', iconName: 'cross', tone: 'bad' },
  };

  /**
   * A verdict mark inside `parent` that changes over time: states = [{ at,
   * kind, text }], kind one of VERDICTS, `text` replacing its word (Serve,
   * Turn away). It takes no room before its first state.
   */
  function verdictMark(parent, states) {
    const node = el('span', 'qs-verdict is-empty', parent);
    const mark = el('span', 'qs-verdict-icon', node);
    const word = el('b', 'qs-verdict-word', node);
    const sorted = states.map((state) => ({ ...state, at: state.at ?? -Infinity })).sort((a, b) => a.at - b.at);
    sorted.forEach((state) => {
      if (!VERDICTS[state.kind]) throw new Error(`ScenarioKit has no verdict "${state.kind}"`);
    });
    let shown;
    onFrame((t) => {
      const entry = sorted.length && sorted[0].at <= t ? latest(sorted, t) : null;
      if (entry === shown) return;
      const kind = entry && VERDICTS[entry.kind];
      node.classList.toggle('is-empty', !kind);
      ['good', 'bad', 'open'].forEach((tone) => node.classList.toggle(`is-${tone}`, Boolean(kind) && kind.tone === tone));
      mark.replaceChildren(...(kind ? [icon(kind.iconName)] : []));
      word.textContent = kind ? entry.text || kind.text : '';
      shown = entry;
    });
    return node;
  }

  /**
   * A verdict set beside a piece at (x, y): `kind` (and `text`) from `at`,
   * or states = [{ at, kind, text }] that change it later.
   */
  function verdict(parent, { x, y, kind, text, states, at, until, how = 'pop' }) {
    const node = staged(parent, 'qs-verdict-piece', x, y);
    verdictMark(node, states || [{ at, kind, text }]);
    return show(node, at, until, how);
  }

  // ------------------------------------------------------------------
  // The scenario card, the scenario chip, and asides
  // ------------------------------------------------------------------

  /**
   * A small dashed tag that qualifies a picture (default: Our design, for
   * illustration), set straight on the sheet at (x, y).
   */
  function aside(parent, { x, y, text = 'Our design, for illustration', at, until, how = 'fade' }) {
    return show(staged(parent, 'qs-aside', x, y, text), at, until, how);
  }

  /** The card's padding above its rows, and its title row with the space under it (css .qs-card, .qs-card--large). */
  const CARD = { pad: 12, head: 48, large: { pad: 16, head: 58 } };

  /** One line of a row's words, which may appear and be lit on its own. */
  function cardLine(parent, spec) {
    const { text, at, lit: when } = typeof spec === 'string' ? { text: spec } : spec;
    const line = el('span', `qs-card-line${at !== undefined ? ' is-staged' : ''}`, parent, text);
    if (at !== undefined) fx.rise(line, at, { distance: 8, duration: 0.3 });
    if (when) lit(line, intervals(when));
    return line;
  }

  /**
   * A scenario card at (x, y), `w` wide: about 880 fills the picture, and
   * 440 fits two side by side (`compact`, the default below 600, sets each
   * part's name on two lines where it needs them). `title` (with `iconName`)
   * heads it, such as Availability; `aside` adds a small dashed tag to the
   * title row (Our design, for illustration), which arrives with the card
   * or, given `asideAt`, fades in then. `large` sets its words a size up
   * (24px), for a card that fills a picture on its own.
   *
   * rows = [{ part, text, lines, at, lit, ask, fillAt, note, h }], in PARTS
   * order: `text` is the row's words; `lines` instead lists separate lines
   * (strings, or { text, at, lit }) that appear and light one by one, such
   * as a measure's conditions; `ask` shows a dashed question in place of the
   * words until `fillAt`, when they fade in (plan for the taller of the
   * two); `note` = { text, at, w } pins a yellow design note beside the row,
   * outside the card's right edge (leave w + 40 px free there); `h` fixes
   * the row's height (words centered in it), so pieces beside the card can
   * line up with it.
   * Returns { node, rows, lines, anchors }: rows[part] and lines[part] (its
   * lines); when every row has an `h`, anchors[part] = { left, right, top,
   * h } gives the row's middle on each edge ([x, y] in the parent's
   * coordinates), its top, and its height, where a line to the row ends.
   */
  function card(parent, { x, y, w = 880, title, iconName, aside: qualifier, asideAt, rows = [], compact = w < 600, large = false, at, until, how = 'rise' }) {
    const node = staged(parent, `qs-card${compact ? ' qs-card--compact' : ''}${large ? ' qs-card--large' : ''}`, x, y);
    node.style.width = `${w}px`;
    if (title) {
      const head = el('div', 'qs-card-head', node);
      if (iconName) el('span', 'qs-card-icon', head).append(icon(iconName));
      el('b', 'qs-card-title', head, title);
      if (qualifier) {
        const tag = el('span', `qs-aside qs-aside--inline${asideAt === undefined ? '' : ' is-staged'}`, head, qualifier);
        if (asideAt !== undefined) show(tag, asideAt, undefined, 'fade');
      }
    }
    const rowNodes = {};
    const lineNodes = {};
    rows.forEach((spec) => {
      const row = el('div', `qs-card-row${spec.at !== undefined ? ' is-staged' : ''}`, node);
      partName(el('span', `qs-card-tag ${partClass(spec.part)}`, row), spec.part);
      const body = el('div', 'qs-card-body', row);
      const words = el('div', 'qs-card-words', body);
      if (spec.lines) lineNodes[spec.part] = spec.lines.map((line) => cardLine(words, line));
      else el('span', 'qs-card-text', words, spec.text);
      if (spec.ask) {
        el('span', 'qs-card-ask', body, spec.ask);
        onFrame((t) => {
          const answered = spec.fillAt !== undefined && t >= spec.fillAt;
          row.classList.toggle('is-asking', !answered);
          words.style.opacity = answered ? String(progress(t, spec.fillAt, 0.35)) : '1';
        });
      }
      if (spec.note) {
        const note = el('span', 'qs-card-note is-staged', row, spec.note.text);
        if (spec.note.w) note.style.width = `${spec.note.w}px`;
        fx.pop(note, spec.note.at, { from: 0.5 });
      }
      if (spec.h) {
        row.classList.add('qs-card-row--fixed');
        row.style.minHeight = `${spec.h}px`;
      }
      if (spec.at !== undefined) fx.rise(row, spec.at, { distance: 10, duration: 0.3 });
      if (spec.lit) lit(row, intervals(spec.lit));
      rowNodes[spec.part] = row;
    });
    // Rows of fixed height put each row in a known place.
    const anchors = {};
    if (rows.length && rows.every((spec) => spec.h)) {
      const { pad, head } = large ? CARD.large : CARD;
      let top = y + pad + (title ? head : 0);
      rows.forEach((spec) => {
        const middle = top + spec.h / 2;
        anchors[spec.part] = { left: [x, middle], right: [x + w, middle], top, h: spec.h };
        top += spec.h;
      });
    }
    show(node, at, until, how);
    return { node, rows: rowNodes, lines: lineNodes, anchors };
  }

  /**
   * A scenario chip: one scenario by name on paper whose spine shows the
   * three pairs' colors, with an optional mark (`mark`: a VERDICTS kind,
   * from `markAt`; or marks = [{ at, kind, text }] that change it). `w`
   * fixes its width, so a column of chips lines up.
   */
  function chip(parent, { x, y, w, text, mark, markAt, marks, at, until, how = 'pop', lit: when }) {
    const node = staged(parent, 'qs-chip', x, y);
    if (w) node.style.width = `${w}px`;
    el('span', 'qs-chip-spine', node);
    el('span', 'qs-chip-text', node, text);
    const states = marks || (mark ? [{ at: markAt ?? at, kind: mark }] : []);
    if (states.length) verdictMark(node, states);
    if (when) lit(node, intervals(when));
    return show(node, at, until, how);
  }

  // ------------------------------------------------------------------
  // Requirement slips
  // ------------------------------------------------------------------

  /** A flaw tag's height (css .qs-flaw-tag), so its branch meets its middle. */
  const TAG_H = 40;
  /** Where every branch leaves its underline: this far right of the flaw's left edge. */
  const BRANCH_X = 14;

  /**
   * A requirement slip: `text` typed on cream paper as someone wrote it
   * (`big` for one that heads a picture), `w` wide or as wide as its words.
   * flaws = [{ words, at, tags }] underlines `words` (as they occur in the
   * text, on one line) with a red wavy line from `at`; each tag { text, at,
   * x, y, w } hangs below the flaw on a branch from its underline, x right
   * of the flaw's left edge (negative: to the left) and y below its words,
   * `w` wide (always give it: the branch meets the tag's nearer edge, or
   * its top when the tag spans the branch, 14 px right of the flaw's left). `strikeAt` strikes the slip through; tone 'fix' prints a
   * repair on green paper with a check. Returns the slip; slip.flaws holds
   * the flawed words' nodes.
   */
  function slip(parent, { x, y, w, text, big = false, tone, flaws = [], strikeAt, at, until, how = 'rise' }) {
    const node = staged(parent, `qs-slip${big ? ' qs-slip--big' : ''}${tone ? ` qs-slip--${tone}` : ''}`, x, y);
    if (w) node.style.width = `${w}px`;
    if (tone === 'fix') el('span', 'qs-slip-mark', node).append(icon('check'));
    const words = el('span', 'qs-slip-text', node);
    // The text, cut around each flaw in the order the flaws occur.
    const found = flaws.map((flaw) => ({ flaw, index: text.indexOf(flaw.words) })).sort((a, b) => a.index - b.index);
    let rest = 0;
    node.flaws = found.map(({ flaw, index }) => {
      if (index < rest) throw new Error(`Slip flaw "${flaw.words}" is not in "${text}"`);
      words.append(document.createTextNode(text.slice(rest, index)));
      const span = el('span', 'qs-flaw', words, flaw.words);
      track(span, 'is-', [{ at: flaw.at, state: 'flagged' }]);
      (flaw.tags || []).forEach((tag) => flawTag(span, tag));
      rest = index + flaw.words.length;
      return span;
    });
    words.append(document.createTextNode(text.slice(rest)));
    if (strikeAt !== undefined) track(node, 'is-', [{ at: strikeAt, state: 'struck' }]);
    return show(node, at, until, how);
  }

  /** One reading of a flawed word: a tag hung below it on a branch from its underline. */
  function flawTag(flaw, { text, at, x = 0, y = 18, w }) {
    const tag = el('span', 'qs-flaw-tag is-staged', flaw, text);
    tag.style.left = `${x}px`;
    tag.style.top = `calc(100% + ${y}px)`;
    if (w) tag.style.width = `${w}px`;
    // The branch: down from the underline to the top of a tag hung straight
    // below it, or down and then across to the nearer edge of a tag beside it.
    const under = x < BRANCH_X && x + w > BRANCH_X;
    const edge = under ? BRANCH_X : x >= BRANCH_X ? x : x + w;
    const end = under ? y : y + TAG_H / 2;
    const left = Math.min(BRANCH_X, edge) - 3;
    const width = Math.abs(edge - BRANCH_X) + 6;
    const branch = svg('svg', { class: 'qs-flaw-branch is-staged', viewBox: `0 0 ${width} ${end + 3}`, 'aria-hidden': 'true' }, flaw);
    Object.assign(branch.style, { left: `${left}px`, width: `${width}px`, height: `${end + 3}px` });
    svg('path', { d: `M${BRANCH_X - left} 2 V${end}${under ? '' : ` H${edge - left}`}` }, branch);
    fx.fadeIn(branch, at - 0.15, 0.25);
    fx.pop(tag, at, { from: 0.5 });
    return tag;
  }

  // ------------------------------------------------------------------
  // Gauges, example chips, definitions
  // ------------------------------------------------------------------

  /**
   * A response measure put to a test, at (x, y), `w` wide: a dial with its
   * threshold, the measure in words (`label`), and a verdict that follows
   * the readings = [{ at, value, kind, text, note }]: the needle glides to
   * `value` (0 to 1; `threshold` divides pass from fail), `kind` names the
   * verdict in words (VERDICTS), a reading without a value hides the needle
   * (kind 'untested'), and `note` writes a line under the verdict.
   */
  function gauge(parent, { x, y, w = 300, label, threshold = 0.7, readings = [], at, until, how = 'pop' }) {
    const node = staged(parent, 'qs-gauge', x, y);
    node.style.width = `${w}px`;
    const { needle, aim } = dialArt(node, { threshold });
    const words = el('div', 'qs-gauge-words', node);
    if (label) el('b', 'qs-gauge-label', words, label);
    verdictMark(words, readings.map(({ at: when, kind, text }) => ({ at: when, kind, text })));
    const note = el('span', 'qs-gauge-note', node);
    const sorted = readings.map((reading) => ({ ...reading, at: reading.at ?? -Infinity })).sort((a, b) => a.at - b.at);
    onFrame((t) => {
      const index = sorted.findLastIndex((reading) => reading.at <= t);
      const now = sorted[index];
      needle.classList.toggle('is-hidden', !now || now.value === undefined);
      if (now && now.value !== undefined) {
        const before = sorted[index - 1];
        const from = before && before.value !== undefined ? before.value : 0;
        aim(Number.isFinite(now.at) ? from + (now.value - from) * easeInOutCubic(progress(t, now.at, 0.8)) : now.value);
      }
      const text = (now && now.note) || '';
      if (note.textContent !== text) note.textContent = text;
      note.classList.toggle('is-empty', !text);
    });
    return show(node, at, until, how);
  }

  /** Example values as pills on a part's paper, each popping in as it is named. */
  function exampleChips(parent, { key, label, items, at }) {
    const row = el('div', 'qs-chips-row', parent);
    if (label) fx.pop(el('span', 'qs-chips-label is-staged', row, label), at, { from: 0.6 });
    items.forEach(({ text, at: when = at }) => fx.pop(el('span', `qs-example ${key ? partClass(key) : 'qs-example--plain'} is-staged`, row, text), when, { from: 0.4 }));
    return row;
  }

  /**
   * A row of example values at (x, y), wrapping within `w`, on one part's
   * paper (`part`; plain paper without one): items = [{ text, at }]. An
   * optional `label` leads the row on the sheet.
   */
  function chips(parent, { x, y, w, part: key, label, items, at, until }) {
    const node = staged(parent, 'qs-chips', x, y);
    if (w) node.style.width = `${w}px`;
    exampleChips(node, { key, label, items, at });
    return show(node, at, until, 'none');
  }

  /**
   * A part's definition card at (x, y), `w` wide: WallKit.listCard with the
   * part's icon on its paper and an edge in its color, titled by the part's
   * name (or `title`, such as Source of stimulus), the definition in `text`,
   * and example values (`examples` = [{ text, at }]) as chips inside it.
   */
  function define(parent, { x, y, w, part: key, title, text, examples = [], at, until, lit: when }) {
    const node = wall.listCard(parent, { x, y, w, title: title || part(key).name, text, iconName: part(key).iconName, at, until, lit: when && intervals(when) });
    node.classList.add('qs-define', ...partClass(key).split(' '));
    if (examples.length) exampleChips(node, { key, items: examples, at });
    return node;
  }

  // ------------------------------------------------------------------
  // A scenario as a test: bench stations and response times
  // ------------------------------------------------------------------

  /**
   * One station of a test bench at (x, y), `w` wide and at least `h` tall
   * (to line up with a card row): an icon disk and a stripe on the paper of
   * the part it comes from (`part`; the icon defaults to the part's), an
   * uppercase `label` (Load generator), and its `text` (1.5 million
   * simulated fans). `lit` outlines it during [from, to] or a list of them.
   */
  function station(parent, { x, y, w, h, part: key, label, text, iconName, at, until, how = 'rise', lit: when }) {
    const node = staged(parent, `qs-station ${partClass(key)}`, x, y);
    node.style.width = `${w}px`;
    if (h) node.style.minHeight = `${h}px`;
    el('span', 'qs-station-icon', node).append(icon(iconName || part(key).iconName));
    const words = el('div', 'qs-station-words', node);
    el('b', 'qs-station-label', words, label);
    el('span', 'qs-station-text', words, text);
    if (when) lit(node, intervals(when));
    return show(node, at, until, how);
  }

  /**
   * The chart's inner layout: its padding; the band above the plot, which
   * holds the title on the left and a note over a full-height bar; the room
   * right of the bars for the average's name; and the gap between bars, as
   * a share of each bar's pitch.
   */
  const BARS = { pad: 14, top: 32, right: 104, gap: 0.3 };

  /**
   * Response times as a bar chart on paper at (x, y), `w` x `h`: one bar
   * per value in `values` (seconds, all on one scale), each growing from
   * `times[i]` or, without `times`, one after another `step` apart from just
   * after the chart appears (`at`). The plot's top stands for `top` seconds
   * (default: the longest bar); a longer bar is cut there under a break
   * mark, so short bars stay readable beside a very long one. Bars of
   * `slow` seconds or more are painted as slow. `title` heads it
   * (Twenty requests); notes = [{ bar, text, at }] write a word above a
   * bar; mean = { label, at } draws a dashed line at the bars' average,
   * named on its right: low beside one very slow bar. Returns the node.
   */
  function bars(parent, { x, y, w, h, title, values, top = Math.max(...values), at, times, step = 0.06, slow = Infinity, notes = [], mean, until, how = 'fade' }) {
    const node = staged(parent, 'qs-bars', x, y);
    Object.assign(node.style, { width: `${w}px`, height: `${h}px` });
    if (title) el('b', 'qs-bars-title', node, title);
    const plot = { x: BARS.pad, y: BARS.pad + BARS.top, w: w - 2 * BARS.pad - BARS.right, h: h - 2 * BARS.pad - BARS.top };
    const art = svg('svg', { class: 'qs-bars-art', viewBox: `0 0 ${plot.w} ${plot.h}`, 'aria-hidden': 'true' }, node);
    Object.assign(art.style, { left: `${plot.x}px`, top: `${plot.y}px`, width: `${plot.w}px`, height: `${plot.h}px` });
    const pitch = plot.w / values.length;
    const barW = pitch * (1 - BARS.gap);
    const left = (i) => i * pitch + (pitch - barW) / 2;
    // The plot's top is `top` seconds: a longer bar is cut there, under a break mark.
    const tall = (value) => Math.min(1, value / top) * plot.h;
    const rects = values.map((value, i) => svg('rect', {
      class: `qs-bar${value >= slow ? ' is-slow' : ''}`, x: left(i).toFixed(2), width: barW.toFixed(2), y: plot.h, height: 0,
    }, art));
    svg('path', { class: 'qs-bars-base', d: `M0 ${plot.h} H${plot.w}` }, art);
    const starts = times || values.map((_, i) => at + 0.3 + i * step);
    values.forEach((value, i) => {
      if (value <= top) return;
      const zig = (yy) => `M${(left(i) - 4).toFixed(2)} ${yy + 4} L${(left(i) + barW + 4).toFixed(2)} ${yy - 4}`;
      const mark = svg('path', { class: 'qs-bar-break is-staged', d: `${zig(plot.h * 0.3)} ${zig(plot.h * 0.3 + 9)}` }, art);
      fx.fadeIn(mark, starts[i] + 0.3, 0.2);
    });
    onFrame((t) => rects.forEach((rect, i) => {
      const height = tall(values[i]) * easeInOutCubic(progress(t, starts[i], 0.35));
      rect.setAttribute('y', (plot.h - height).toFixed(2));
      rect.setAttribute('height', height.toFixed(2));
    }));
    notes.forEach(({ bar, text, at: when }) => {
      const label = el('span', 'qs-bars-note is-staged', node, text);
      Object.assign(label.style, { left: `${plot.x + (bar + 0.5) * pitch}px`, top: `${plot.y + plot.h - tall(values[bar]) - 6}px` });
      fx.pop(label, when, { from: 0.5 });
    });
    if (mean) {
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      const line = plot.y + plot.h - tall(average);
      const rule = el('span', 'qs-bars-mean is-staged', node);
      Object.assign(rule.style, { left: `${plot.x}px`, top: `${line}px`, width: `${plot.w + 8}px` });
      const label = el('span', 'qs-bars-mean-label is-staged', node, mean.label);
      Object.assign(label.style, { left: `${plot.x + plot.w + 14}px`, top: `${line}px` });
      fx.fadeIn(rule, mean.at, 0.35);
      fx.pop(label, mean.at + 0.1, { from: 0.5 });
    }
    return show(node, at, until, how);
  }

  window.ScenarioKit = {
    PARTS, PART, FIGURE, VERDICTS, partClass, partName,
    figure, card, chip, slip, gauge, verdict, chips, define, aside, dialArt,
    station, bars,
  };
})();

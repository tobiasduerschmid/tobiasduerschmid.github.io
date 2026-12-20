/*
 * Illustrations of the Quality attribute scenarios video narration
 * (window.ScenarioArt, reached in a scene as stage.art; styles:
 * css/video-narration-quality-scenarios-art.css). The running example is a
 * ticket presale, and the lesson's one metaphor is a building: features are
 * furniture, quality attributes are load-bearing walls. Every picture is a
 * finished illustration on the 960x540 picture body, placed at (x, y) in CSS
 * pixels, shown from `at` with `how` (WallKit.show: pop, rise, fade, slide,
 * drop) and hidden again at `until`:
 *
 *   phone(parent, { x, y, w = 240, h = w * 1.8, screens, queue, place, at, until, how })
 *     What the fan sees: a phone showing a generic ticket site (no brand),
 *     shown from `at` (by default, its first screen's time).
 *     screens = [{ at, screen }] switches its screen, one at a time:
 *       open       "Presale" and a button, Join the queue
 *       queue      "Presale queue", a line of people, and a progress bar that creeps:
 *                  queue = { from, to, slowAt } fills the bar from `from` to
 *                  `to` (fractions) between the screen's start and `slowAt`,
 *                  then barely moves; from `slowAt` a "Waiting…" chip says
 *                  so, which a still image shows too
 *       cart       "Your cart:" and "2 seats", with two seats
 *       error      a red message, "Code not valid", above "Your cart is empty"
 *       line       "Your place in line" and `place` (a string, such as "#1,204")
 *       soldout    "Sold out", with a crossed ticket
 *       frozen     a loading circle and "Not responding" (a still reads frozen)
 *       confirmed  a green check and "Your seats are confirmed"
 *     It reads at w 240 and down to w 150, no narrower (a phone under 200
 *     wide drops the extras, never the words, which stay at least 20px). The screen is paper with dark
 *     ink in both modes. Classes: is-<screen> on the root, has-waiting.
 *
 *   person(parent, { x, y, h = 160, kind = 'fan', look = 0, at, until, how })
 *     One adult figure (about 7.5 heads tall, front view, light from the
 *     upper left), (h * 64 / 176) wide. kind: fan (a lanyard badge with a
 *     ticket code), uninvited (a fan without a badge), bot (a robot),
 *     developer (hoodie, glasses, an open laptop held in front), stakeholder
 *     (a blazer). `look` (0, 1, 2, ...) varies skin tone, hair, and colors.
 *
 *   crowd(parent, { x, y, h = 90, groups, gap = 28, until })
 *     Rows of small flat figures, two deep: groups = [{ kind, count, at,
 *     how = 'slide' }], kind fan, uninvited, or bot, laid out left to right,
 *     each arriving at its `at` (fans first, then the others join). Every
 *     group is one SVG with one path per paint. Returns the node;
 *     node.groups[i] = { x, w, y } gives each group's extent on the stage
 *     (y is its top), so a scene can label it.
 *
 *   floorPlan(parent, { x, y, w = 560, layout = 'rooms', furniture, lit, moving, at, until, how })
 *     A small building in plan, drawn as an architect draws one, in the
 *     sheet's own ink (it follows the mode): load-bearing walls are solid
 *     poché (the exterior walls north, south, west, east, and the interior
 *     spine), partitions thin double lines, doors leaves with their swings,
 *     windows thin panes. Its units are 560 x 420 (PLAN), so it is w * 0.75
 *     tall; it reads at about 560 x 420 and as a thumbnail at 300 x 225.
 *     layout 'open' draws the same footprint as one giant room: exterior
 *     walls and the front door only.
 *     furniture = [{ kind, x, y, rot, label, side, tone, at, dimAt, moves }]
 *       in plan units (FURNITURE holds the standard pieces): kind sofa,
 *       table, counter, bed, shelf, armchair, desk; `label` an HTML tag
 *       `side` above, below, left, or right of it; tone 'new' paints it and
 *       its tag yellow; from `dimAt` it fades back and its tag leaves;
 *       moves = [{ at, to: [x, y, rot], via: [[x, y, rot], ...], duration }]
 *       slide it (through `via`) to `to`, as a sofa comes in at a door.
 *     lit = [{ wall, at, until }] lights a load-bearing wall gold (is-lit).
 *     moving = { wall, at, dx = 40 } shows that wall being moved: it shifts
 *       dx units, a dashed outline keeps its old place, cracks open where it
 *       met the walls it joined, and the ceiling beam it carried is marked as
 *       a red dashed line (overhead, as a plan marks it): moving a wall means
 *       rebuilding, readable in a still image.
 *     Returns { node, scale, point(ux, uy), anchor(wall, along, face) }:
 *     point maps plan units to stage pixels; anchor gives the stage point on
 *     a wall's face (`along` 0..1 from its top or left end; face 'out' for an
 *     exterior wall by default, 'left' or 'right' for the spine), where a
 *     wall label's leader ends.
 *
 *   wallLabel(parent, plan, { wall, along, face, x, y, w = 240, name, lines, via, edge, at, until })
 *     Names a lit wall: a paper label with the quality's `name` and one or
 *     two short `lines` (the second, the structural decision, set off by a
 *     rule; a line may be { text, at } to arrive later), and a gold leader from the label's `edge` (left, right, or top;
 *     by default the side facing the wall), level with its name, through
 *     `via` points to a dot on the wall. Draw it after the plan.
 *
 *   tally(parent, { x, y, w, label, value, note, tone, iconName, at, until, how })
 *     A big figure on paper, read top down: the `value` in display type, a
 *     small uppercase `label` (with an optional icon) under it, and a
 *     `note`; values in a row of tallies line up however their labels wrap. tone: warn (amber) or
 *     bad (pink) repaints the paper.
 *
 * Paint is by class only. Phones, people, labels, and tallies are the same
 * in both modes (paper and bright fills with dark ink); the plan and the
 * leaders use the sheet's ink tokens, so they follow the mode. There is no
 * text in the SVG (all words are HTML on their own surface), and no ids,
 * gradients, filters, or clip paths, because the notes page copies the stage
 * once per cue; every shape of one paint in one picture is one path. Every
 * pose is a pure function of narration time.
 */
(function () {
  'use strict';

  const { fx, onFrame, progress, easeInOutCubic, hash01 } = window.Timeline;
  const { el, svg, icon } = window.SongKit;
  const { staged, show, track } = window.WallKit;
  const { shape } = window.ArchKit;

  // ------------------------------------------------------------------
  // Path data
  // ------------------------------------------------------------------

  const num = shape.round;
  const pt = (x, y) => `${num(x)} ${num(y)}`;
  /** Rectangle in absolute commands, so move() and mirror() can place it. */
  const box = (x, y, w, h) => `M${pt(x, y)} L${pt(x + w, y)} L${pt(x + w, y + h)} L${pt(x, y + h)} Z`;
  const line = (x1, y1, x2, y2) => `M${pt(x1, y1)} L${pt(x2, y2)}`;

  /** Ellipse as two arcs. */
  const ellipse = (cx, cy, rx, ry) => `M${pt(cx - rx, cy)} A${num(rx)} ${num(ry)} 0 1 0 ${pt(cx + rx, cy)} A${num(rx)} ${num(ry)} 0 1 0 ${pt(cx - rx, cy)} Z`;

  /** Circle in absolute arcs, so move() and mirror() can place it. */
  const circle = (cx, cy, r) => ellipse(cx, cy, r, r);

  /** Rectangle with rounded corners. */
  function roundRect(x, y, w, h, r) {
    const a = `A${num(r)} ${num(r)} 0 0 1`;
    return `M${pt(x + r, y)} L${pt(x + w - r, y)} ${a} ${pt(x + w, y + r)} L${pt(x + w, y + h - r)} ${a} ${pt(x + w - r, y + h)} `
      + `L${pt(x + r, y + h)} ${a} ${pt(x, y + h - r)} L${pt(x, y + r)} ${a} ${pt(x + r, y)} Z`;
  }

  /** Polygon (or open polyline) through [x, y] points. */
  const poly = (points, closed = true) => `M${points.map(([x, y]) => pt(x, y)).join(' L')}${closed ? ' Z' : ''}`;

  /** Mirrors absolute path data (M L C Q A Z) about the vertical line x = axis. */
  function mirror(d, axis) {
    const tokens = d.match(/[MLCQAZ]|-?[\d.]+/g);
    const pairs = { M: 1, L: 1, Q: 2, C: 3 };
    let out = '';
    for (let i = 0; i < tokens.length;) {
      const command = tokens[i++];
      if (command === 'Z') { out += 'Z '; continue; }
      if (command === 'A') {
        const [rx, ry, rot, large, sweep, x, y] = tokens.slice(i, i + 7).map(Number);
        i += 7;
        out += `A${rx} ${ry} ${-rot} ${large} ${1 - sweep} ${pt(2 * axis - x, y)} `;
        continue;
      }
      const points = [];
      for (let k = 0; k < pairs[command]; k += 1, i += 2) points.push(pt(2 * axis - Number(tokens[i]), Number(tokens[i + 1])));
      out += `${command}${points.join(' ')} `;
    }
    return out.trim();
  }

  /** Moves absolute path data (M L C Q A Z): scale by `s`, then translate. */
  function move(d, tx, ty, s = 1) {
    const tokens = d.match(/[MLCQAZ]|-?[\d.]+/g);
    const pairs = { M: 1, L: 1, Q: 2, C: 3 };
    let out = '';
    for (let i = 0; i < tokens.length;) {
      const command = tokens[i++];
      if (command === 'Z') { out += 'Z '; continue; }
      if (command === 'A') {
        const [rx, ry, rot, large, sweep, x, y] = tokens.slice(i, i + 7).map(Number);
        i += 7;
        out += `A${num(rx * s)} ${num(ry * s)} ${rot} ${large} ${sweep} ${pt(tx + x * s, ty + y * s)} `;
        continue;
      }
      const points = [];
      for (let k = 0; k < pairs[command]; k += 1, i += 2) points.push(pt(tx + Number(tokens[i]) * s, ty + Number(tokens[i + 1]) * s));
      out += `${command}${points.join(' ')} `;
    }
    return out.trim();
  }

  /**
   * Collects path data per paint and writes one <path> per paint, in the
   * order given; a key's "#suffix" lets one class paint at two depths.
   */
  function paints(parent, keys) {
    const data = new Map(keys.map((key) => [key, []]));
    return {
      add(key, ...parts) { data.get(key).push(...parts.filter(Boolean)); },
      flush() {
        for (const [key, parts] of data) {
          if (parts.length) svg('path', { d: parts.join(' '), class: key.split('#')[0] }, parent);
        }
      },
    };
  }

  // ------------------------------------------------------------------
  // The phone
  // ------------------------------------------------------------------

  /** Phones narrower than this drop their extras (icons, seats), never their words. */
  const SMALL_PHONE = 200;

  /** A ticket, the site's own mark (no brand), drawn in the app bar's ink. */
  function ticketGlyph(parent, className = 'sa-phone-ticket') {
    const art = svg('svg', { class: className, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, parent);
    svg('path', { d: 'M3 7 H21 V10 A2 2 0 0 0 21 14 V17 H3 V14 A2 2 0 0 0 3 10 Z', class: 'sa-ticket-body' }, art);
    svg('path', { d: 'M15 7.5 V9 M15 11.2 V12.8 M15 15 V16.5', class: 'sa-ticket-perf' }, art);
    return art;
  }

  /** A round badge holding one icon (cart, check, cross, warning). */
  function disk(parent, iconName, tone) {
    const node = el('span', `sa-phone-disk sa-phone-disk--${tone} sa-phone-extra`, parent);
    node.append(icon(iconName));
    return node;
  }

  /** Two seats, seen from the front: the cart's contents. */
  function seatsArt(parent) {
    const art = svg('svg', { class: 'sa-phone-seats sa-phone-extra', viewBox: '0 0 64 28', 'aria-hidden': 'true' }, parent);
    const seat = (x) => `${roundRect(x + 4, 2, 20, 14, 3)} ${roundRect(x, 12, 28, 9, 3)} ${box(x + 3, 21, 3, 6)} ${box(x + 22, 21, 3, 6)}`;
    svg('path', { d: `${seat(2)} ${seat(34)}`, class: 'sa-seat' }, art);
    return art;
  }

  /** A line of people seen from behind, the fan last and marked: what a queue screen shows. */
  function lineArt(parent) {
    const art = svg('svg', { class: 'sa-phone-line sa-phone-extra', viewBox: '0 0 150 32', 'aria-hidden': 'true' }, parent);
    const figure = (x) => `${circle(x, 9, 5.5)} M${pt(x - 9, 31)} C${pt(x - 9, 20)} ${pt(x - 5, 16.5)} ${pt(x, 16.5)} C${pt(x + 5, 16.5)} ${pt(x + 9, 20)} ${pt(x + 9, 31)} Z`;
    svg('path', { d: [12, 33, 54, 75, 96, 117].map(figure).join(' '), class: 'sa-queue-person' }, art);
    svg('path', { d: figure(139), class: 'sa-queue-you' }, art);
    return art;
  }

  /** The loading circle: a track and an arc that stays where it stopped. */
  function spinnerArt(parent) {
    const art = svg('svg', { class: 'sa-phone-spinner', viewBox: '0 0 48 48', 'aria-hidden': 'true' }, parent);
    svg('path', { d: circle(24, 24, 17), class: 'sa-spinner-track' }, art);
    svg('path', { d: 'M24 7 A17 17 0 0 1 41 24', class: 'sa-spinner-arc' }, art);
    return art;
  }

  /** The words and pieces of each screen, drawn into its view. */
  const SCREENS = {
    open(view) {
      el('p', 'sa-phone-title', view, 'Presale');
      el('p', 'sa-phone-text sa-phone-extra', view, 'Open now');
      el('span', 'sa-phone-button', view, 'Join the queue');
    },
    queue(view) {
      el('p', 'sa-phone-title', view, 'Presale queue');
      lineArt(view);
      const track = el('span', 'sa-phone-track', view);
      const fill = el('span', 'sa-phone-fill', track);
      const chip = el('span', 'sa-phone-chip', view);
      chip.append(icon('hourglass'));
      el('span', null, chip, 'Waiting…');
      return { fill };
    },
    cart(view) {
      disk(view, 'cart', 'plain');
      el('p', 'sa-phone-text', view, 'Your cart:');
      el('p', 'sa-phone-big', view, '2 seats');
      seatsArt(view);
    },
    error(view) {
      const alert = el('p', 'sa-phone-alert', view);
      alert.append(icon('warning'));
      el('span', null, alert, 'Code not valid');
      disk(view, 'cart', 'plain');
      el('p', 'sa-phone-text', view, 'Your cart is empty');
    },
    line(view, { place }) {
      el('p', 'sa-phone-text', view, 'Your place in line');
      el('p', 'sa-phone-big', view, place || '');
    },
    soldout(view) {
      disk(view, 'cross', 'grey');
      el('p', 'sa-phone-big', view, 'Sold out');
    },
    frozen(view) {
      spinnerArt(view);
      el('p', 'sa-phone-text', view, 'Not responding');
    },
    confirmed(view) {
      const check = el('span', 'sa-phone-disk sa-phone-disk--ok', view);
      check.append(icon('check'));
      el('p', 'sa-phone-text', view, 'Your seats are confirmed');
    },
  };

  /**
   * A phone showing a generic ticket site; its screens change over time
   * (screens = [{ at, screen }]). See the header for the screens and `queue`.
   */
  function phone(parent, { x, y, w = 240, h = Math.round(w * 1.8), screens, queue = {}, place, at = screens[0].at, until, how = 'pop' }) {
    const node = staged(parent, `sa-phone${w < SMALL_PHONE ? ' sa-phone--small' : ''}`, x, y);
    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    node.style.setProperty('--sa-phone-w', `${w}px`);
    el('span', 'sa-phone-button-side', node);
    const screen = el('div', 'sa-phone-screen', node);
    el('span', 'sa-phone-island', screen);
    const bar = el('div', 'sa-phone-bar', screen);
    ticketGlyph(bar);
    el('span', null, bar, 'Tickets');
    const views = el('div', 'sa-phone-views', screen);
    const parts = {};
    [...new Set(screens.map((entry) => entry.screen))].forEach((name) => {
      parts[name] = SCREENS[name](el('div', `sa-phone-view sa-phone-view--${name}`, views), { place }) || {};
    });
    track(node, 'is-', screens.map(({ at: when, screen: name }) => ({ at: when, state: name })));
    if (parts.queue) {
      // The bar fills while the line moves, then creeps: still moving, barely.
      const start = screens.find((entry) => entry.screen === 'queue').at;
      const { from = 0.08, to = 0.3, slowAt = start + 2, creep = 0.004 } = queue;
      onFrame((t) => {
        const fast = from + (to - from) * easeInOutCubic(progress(t, start, Math.max(0.1, slowAt - start)));
        const slow = t > slowAt ? Math.min(0.12, (t - slowAt) * creep) : 0;
        parts.queue.fill.style.width = `${(100 * Math.min(1, fast + slow)).toFixed(2)}%`;
      });
      track(node, 'has-', [{ at: slowAt, state: 'waiting' }]);
    }
    return show(node, at, until, how);
  }

  // ------------------------------------------------------------------
  // People
  // ------------------------------------------------------------------

  /*
   * One adult in front view in a 64 x 176 box (viewBox 0 -6 64 176, the
   * head's top at y 1.4 and the soles at 165, about 7.5 heads tall), lit from
   * the upper left: the right side of each part carries a shade. Parts are
   * drawn back to front, each fill outlined in ink, so an arm over the
   * torso keeps its edge; the face is drawn last.
   */
  const FIGURE_BOX = { w: 64, h: 176, top: -6 };
  const LEFT_ARM = 'M14.2 40 C12.4 52 11.4 66 11.2 78 C10.8 86 10.6 92 11 97 C11.4 102.4 15.8 102.4 16.2 97 C16.6 92 16.8 86 17.2 78 C17.6 68 18.6 54 19.2 44 Z';
  const BODY = {
    neck: 'M28 20 L28 32 Q32 34.6 36 32 L36 20 Z',
    head: ellipse(32, 13, 9.6, 11.6),
    shirt: 'M26.5 31 C21 32 16 33.5 13.6 36.5 C12.4 40 11.8 46 11.6 52 L18.4 53.5 L18.6 60 C18.2 70 18 80 18.4 92 L45.6 92 C46 80 45.8 70 45.4 60 L45.6 53.5 L52.4 52 C52.2 46 51.6 40 50.4 36.5 C48 33.5 43 32 37.5 31 C35.5 34.2 28.5 34.2 26.5 31 Z',
    collar: 'M26.5 31 C28.5 34.6 35.5 34.6 37.5 31',
    shirtShade: 'M40.6 32.2 C45 33.2 48.6 34.6 50.4 36.5 C51.6 40 52.2 46 52.4 52 L45.6 53.5 L45.4 60 C45.8 70 46 80 45.6 92 L40.2 92 C40.8 76 41 56 40.6 32.2 Z',
    pants: 'M18.2 90 L45.8 90 L46.6 156 L35.4 156 L33 104 L31 104 L28.6 156 L17.4 156 Z',
    pantsShade: 'M40.4 92 L45.8 92 L46.6 156 L41.6 156 Z',
    shoes: 'M16.8 155 L29 155 L29.4 162.5 C25 165 18 165 14.4 163.4 C14 160 15 156.5 16.8 155 Z M35 155 L47.2 155 C49 156.5 50 160 49.6 163.4 C46 165 39 165 34.6 162.5 Z',
    faceShade: 'M37.6 4.2 C41.2 6.6 42 12.4 41.4 16.6 C40.6 21.4 37.6 24 34 24.6 C37.4 21.4 38.8 17 38.6 12.6 C38.4 9.4 38.2 6.4 37.6 4.2 Z',
    eyes: `${circle(28.4, 13.6, 1.2)} ${circle(35.6, 13.6, 1.2)}`,
    face: 'M26.6 10.4 Q28.4 9.4 30.2 10.2 M33.8 10.2 Q35.6 9.4 37.4 10.4 M32 14.6 L31.3 16.8 L32.7 17 M29.6 19 Q32 21 34.4 19',
  };
  const ARMS = `${LEFT_ARM} ${mirror(LEFT_ARM, 32)}`;
  const ARM_SHADE = 'M47.6 46 C48.2 58 48.4 70 48 82 C47.8 88 48 94 48.6 99 C50.4 98.6 51.2 97.6 51.4 96 C51.8 88 51.6 66 49.8 42 Z';
  /** Hair styles: [front part, part behind the head and neck (or '')]. */
  const HAIR = {
    short: ['M22.4 14 C21 4.4 26 0.6 32 0.6 C38.4 0.6 43.4 4.4 41.6 14 C40.6 9.4 38 7.4 33.6 7.6 C30 6.2 25.6 7.4 22.4 14 Z', ''],
    long: ['M22.2 15.4 C20.8 4.4 26 0.4 32 0.4 C38 0.4 43.2 4.4 41.8 15.4 C40.2 8.4 36 6.6 32 7.2 C28 6.6 23.8 8.4 22.2 15.4 Z',
      'M21.2 12 C20.2 2 26 -0.6 32 -0.6 C38 -0.6 43.8 2 42.8 12 C43.4 22 45 30 44 39 L20 39 C19 30 20.6 22 21.2 12 Z'],
    bun: ['M22.4 14.6 C21 4.4 26 0.8 32 0.8 C38 0.8 43 4.4 41.6 14.6 C40.4 9 37 7.2 32 7.6 C27 7.2 23.6 9 22.4 14.6 Z', ''],
  };
  const BUN = circle(32, -1.6, 4.6);
  const HAIR_LIGHT = 'M25.6 6.4 C27.6 3.8 30.4 2.8 33.2 2.9';
  /** Skin tones, hair colors and styles, and clothes, cycled by `look`. */
  const LOOKS = [
    { skin: 1, hair: 0, style: 'long', shirt: 0, pants: 0 },
    { skin: 3, hair: 3, style: 'short', shirt: 1, pants: 1 },
    { skin: 2, hair: 1, style: 'bun', shirt: 2, pants: 2 },
    { skin: 0, hair: 2, style: 'short', shirt: 3, pants: 0 },
    { skin: 4, hair: 3, style: 'bun', shirt: 4, pants: 1 },
  ];

  /** The parts every human kind shares; `torso` draws the clothes over the arms. */
  function human(p, look, { torso, arms = ARMS, armShade = ARM_SHADE }) {
    const skin = `sa-p-skin sa-skin-${look.skin}`;
    const hair = `sa-p-hair sa-hair-${look.hair}`;
    const [front, back] = HAIR[look.style];
    if (back) p.add(`${hair}#back`, back);
    p.add(`${skin}#arms`, arms);
    p.add('sa-p-shade#arms', armShade);
    p.add(`${skin}#neck`, BODY.neck);
    p.add(`sa-p-pants sa-pants-${look.pants}`, BODY.pants);
    p.add('sa-p-shade#pants', BODY.pantsShade);
    p.add('sa-p-shoes', BODY.shoes);
    torso(p);
    p.add(`${skin}#head`, BODY.head);
    p.add('sa-p-shade#face', BODY.faceShade);
    p.add(hair, front, ...(look.style === 'bun' ? [BUN] : []));
    p.add('sa-p-light', HAIR_LIGHT);
    p.add('sa-p-eyes', BODY.eyes);
    p.add('sa-p-face', BODY.face);
  }

  /** The paints of a human figure, back to front. */
  const HUMAN_LAYERS = (look) => {
    const skin = `sa-p-skin sa-skin-${look.skin}`;
    const hair = `sa-p-hair sa-hair-${look.hair}`;
    return [`${hair}#back`, `${skin}#arms`, 'sa-p-shade#arms', `${skin}#neck`, `sa-p-pants sa-pants-${look.pants}`, 'sa-p-shade#pants',
      'sa-p-shoes', 'sa-p-hood', `sa-p-shirt sa-shirt-${look.shirt}`, 'sa-p-undershirt', 'sa-p-blazer', 'sa-p-shade#shirt', 'sa-p-line',
      `${skin}#hands`, 'sa-p-lanyard', 'sa-p-badge', 'sa-p-badge-mark', 'sa-p-laptop', 'sa-p-laptop-base', 'sa-p-sticker',
      `${skin}#head`, 'sa-p-shade#face', hair, 'sa-p-light', 'sa-p-glasses', 'sa-p-eyes', 'sa-p-face'];
  };

  /** A t-shirt over the arms; the fan's badge hangs on a lanyard over it. */
  function tShirt(p, look) {
    p.add(`sa-p-shirt sa-shirt-${look.shirt}`, BODY.shirt);
    p.add('sa-p-shade#shirt', BODY.shirtShade);
    p.add('sa-p-line', BODY.collar);
  }

  /*
   * The developer's arms bend at the elbow, so the hands meet in front of the
   * waist, where the laptop's base hides them; the lid faces the developer,
   * so the viewer sees its back, with one sticker on it.
   */
  const DEV_UPPER_ARM = 'M13.6 36.5 C12 46 11.4 58 12.2 70 L19 72 C18.8 62 19 52 19.2 44 Z';
  const DEV_FOREARM = 'M12.2 68 C13 76 17 84 21.5 89.5 L26.4 85.6 C22.8 81 19.6 75 19 69 Z';
  const DEV_HAND = ellipse(24.8, 89, 3.4, 2.8);
  const DEVELOPER = {
    hood: 'M21.6 34 C21.4 27.6 25.8 24.4 32 24.4 C38.2 24.4 42.6 27.6 42.4 34 C38 36.4 26 36.4 21.6 34 Z',
    hoodie: `${BODY.shirt} ${DEV_UPPER_ARM} ${mirror(DEV_UPPER_ARM, 32)} ${DEV_FOREARM} ${mirror(DEV_FOREARM, 32)}`,
    strings: 'M29.8 33.6 L29.4 44 M34.2 33.6 L34.6 44',
    hands: `${DEV_HAND} ${mirror(DEV_HAND, 32)}`,
    lid: roundRect(17, 63.5, 30, 25, 2.2),
    base: 'M14.4 88 L49.6 88 L47.6 94.6 L16.4 94.6 Z',
    sticker: roundRect(35.4, 67.4, 7.4, 5.4, 1.6),
    glasses: `${roundRect(25.6, 11.6, 5.6, 4.4, 1.4)} ${roundRect(32.8, 11.6, 5.6, 4.4, 1.4)} M31.2 13.4 L32.8 13.4`,
  };
  /** The stakeholder's blazer: two fronts over a pale shirt, long sleeves to the wrists. */
  const BLAZER_HALF = 'M26.5 31 C21 32 16 33.5 13.6 36.5 C12 46 11.2 70 10.8 95 L16.4 95.6 C16.8 80 17.6 64 18.6 56 C18.4 70 18.2 82 18.4 94 L31.4 94 L31 62 Z';
  const BLAZER = {
    shirt: 'M26.5 31 L37.5 31 L33.2 62 L30.8 62 Z',
    jacket: `${BLAZER_HALF} ${mirror(BLAZER_HALF, 32)}`,
    lines: 'M26.5 31 L29.6 44 L31 62 M37.5 31 L34.4 44 L33 62 M32 70 L32 92',
    buttons: `${circle(33.8, 72, 0.9)} ${circle(33.8, 82, 0.9)}`,
    hands: `${ellipse(13.6, 98.4, 2.8, 3.4)} ${ellipse(50.4, 98.4, 2.8, 3.4)}`,
  };

  /** Each human kind's clothes and gear, drawn by human() around the body. */
  const HUMANS = {
    fan: (p, look) => human(p, look, {
      torso: () => {
        tShirt(p, look);
        p.add('sa-p-lanyard', 'M27.6 32.6 L30.4 48.6 M36.4 32.6 L33.6 48.6');
        p.add('sa-p-badge', roundRect(25, 48.4, 14, 15, 1.6));
        p.add('sa-p-badge-mark', `${box(27.4, 50.8, 9.2, 4)} M27.6 58.4 L36.4 58.4 M27.6 61 L33 61`);
      },
    }),
    uninvited: (p, look) => human(p, look, { torso: () => tShirt(p, look) }),
    developer: (p, look) => human(p, look, {
      arms: '',
      armShade: '',
      torso: () => {
        p.add('sa-p-hood', DEVELOPER.hood);
        p.add(`sa-p-shirt sa-shirt-${look.shirt}`, DEVELOPER.hoodie);
        p.add('sa-p-shade#shirt', 'M40.6 32.2 C45 33.2 48.6 34.6 50.4 36.5 C52 46 52.6 58 51.8 70 L45 72 L45.4 60 C45.8 70 46 80 45.6 92 L40.2 92 C40.8 76 41 56 40.6 32.2 Z');
        p.add('sa-p-line', `${BODY.collar} ${DEVELOPER.strings}`);
        p.add(`sa-p-skin sa-skin-${look.skin}#hands`, DEVELOPER.hands);
        p.add('sa-p-laptop', DEVELOPER.lid);
        p.add('sa-p-sticker', DEVELOPER.sticker);
        p.add('sa-p-laptop-base', DEVELOPER.base);
        p.add('sa-p-glasses', DEVELOPER.glasses);
      },
    }),
    stakeholder: (p, look) => human(p, look, {
      arms: '',
      armShade: '',
      torso: () => {
        p.add('sa-p-undershirt', BLAZER.shirt);
        p.add('sa-p-blazer', BLAZER.jacket);
        p.add('sa-p-shade#shirt', 'M37.5 31 C43 32 48 33.5 50.4 36.5 C52 46 52.8 70 53.2 95 L48 95.6 C47.4 80 46.4 64 45.4 56 C45.6 70 45.8 82 45.6 94 L40.2 94 C40.6 70 40.4 50 37.5 31 Z');
        p.add('sa-p-line', `${BLAZER.lines} ${BLAZER.buttons}`);
        p.add(`sa-p-skin sa-skin-${look.skin}#hands`, BLAZER.hands);
      },
    }),
  };

  /*
   * The bot: a robot on the same frame, steel lit from the upper left. A
   * rounded head with an antenna and a visor with two eyes, a boxy torso
   * with a chest panel of three lights, jointed arms, and legs on flat feet.
   */
  const BOT_ARM = `${roundRect(7, 35, 7.4, 25, 3.6)} ${roundRect(7, 63, 7.4, 22, 3.6)}`;
  const BOT = {
    steel: `${roundRect(19, 4, 26, 24, 5)} ${roundRect(14, 33, 36, 56, 6)} ${BOT_ARM} ${mirror(BOT_ARM, 32)} ${roundRect(19, 95, 10.4, 58, 3)} ${roundRect(34.6, 95, 10.4, 58, 3)}`,
    shade: `${roundRect(40, 6, 4, 20, 2)} ${box(43, 36, 5, 50)} ${box(51, 37, 3, 22)} ${box(51, 65, 3, 18)} ${box(41.2, 97, 3, 54)}`,
    dark: `${box(28, 27.6, 8, 5.8)} ${box(17.6, 88.6, 28.8, 6.8)} ${roundRect(21, 42, 22, 17, 2)} ${box(16.8, 12, 2.4, 8)} ${box(44.8, 12, 2.4, 8)} `
      + `${circle(10.7, 61.6, 3.2)} ${circle(53.3, 61.6, 3.2)} ${roundRect(6.4, 85, 8.6, 7, 2)} ${roundRect(49, 85, 8.6, 7, 2)} ${roundRect(16, 152, 15.4, 8.4, 3)} ${roundRect(32.6, 152, 15.4, 8.4, 3)}`,
    visor: roundRect(22, 10, 20, 10.4, 4),
    eyes: `${circle(27.4, 15.2, 2.3)} ${circle(36.6, 15.2, 2.3)}`,
    antenna: 'M32 4 L32 -1.4',
    lights: [circle(26, 50.5, 2.2), circle(32, 50.5, 2.2), circle(38, 50.5, 2.2)],
    ball: circle(32, -2.8, 2.3),
    grille: 'M26 23.6 L38 23.6 M24.6 104 L28.6 104 M35.4 104 L39.4 104',
  };
  function bot(p) {
    p.add('sa-b-antenna', BOT.antenna);
    p.add('sa-b-ball', BOT.ball);
    p.add('sa-b-steel', BOT.steel);
    p.add('sa-p-shade#bot', BOT.shade);
    p.add('sa-b-dark', BOT.dark);
    p.add('sa-b-visor', BOT.visor);
    p.add('sa-b-eyes', BOT.eyes);
    p.add('sa-b-light-red', BOT.lights[0]);
    p.add('sa-b-light-gold', BOT.lights[1]);
    p.add('sa-b-light-green', BOT.lights[2]);
    p.add('sa-b-line', BOT.grille);
  }
  const BOT_LAYERS = ['sa-b-antenna', 'sa-b-ball', 'sa-b-steel', 'sa-p-shade#bot', 'sa-b-dark', 'sa-b-visor', 'sa-b-eyes', 'sa-b-light-red', 'sa-b-light-gold', 'sa-b-light-green', 'sa-b-line'];

  /** One figure (kind fan, uninvited, bot, developer, stakeholder), h pixels tall. */
  function person(parent, { x, y, h = 160, kind = 'fan', look = 0, at, until, how = 'rise' }) {
    const node = staged(parent, `sa-person sa-person--${kind}`, x, y);
    node.style.width = `${num((h * FIGURE_BOX.w) / FIGURE_BOX.h)}px`;
    node.style.height = `${h}px`;
    const art = svg('svg', { class: 'sa-person-art', viewBox: `0 ${FIGURE_BOX.top} ${FIGURE_BOX.w} ${FIGURE_BOX.h}`, 'aria-hidden': 'true' }, node);
    if (kind === 'bot') {
      const p = paints(art, BOT_LAYERS);
      bot(p);
      p.flush();
    } else {
      const style = LOOKS[look % LOOKS.length];
      const p = paints(art, HUMAN_LAYERS(style));
      HUMANS[kind](p, style);
      p.flush();
    }
    return show(node, at, until, how);
  }

  // ------------------------------------------------------------------
  // The crowd: small flat figures, one path per paint
  // ------------------------------------------------------------------

  /*
   * A small figure in a 24 x 62 box (y from -4 for the antenna), drawn flat:
   * skin, hair, shirt, trousers, and, for a fan, a yellow badge.
   */
  const SMALL = {
    head: ellipse(12, 7.2, 5, 6),
    hands: `${circle(4.7, 33.2, 1.7)} ${circle(19.3, 33.2, 1.7)}`,
    shirt: 'M5.2 16.6 C6 14.4 8.4 13 10.2 13 L13.8 13 C15.6 13 18 14.4 18.8 16.6 L20.6 32 L18 32.4 L17.2 22 L17 37 L7 37 L6.8 22 L6 32.4 L3.4 32 Z',
    pants: 'M7 36 L17 36 L17.4 58.6 L13.2 58.6 L12.4 42 L11.6 42 L10.8 58.6 L6.6 58.6 Z',
    shoes: 'M6.2 58.2 L11 58.2 L11.4 61 L5.2 61 Z M13 58.2 L17.8 58.2 L18.8 61 L12.6 61 Z',
    hair: 'M6.8 7.4 C6.4 2.6 9 0.8 12 0.8 C15 0.8 17.6 2.6 17.2 7.4 C16.2 4.8 14.4 4 12 4.2 C9.6 4 7.8 4.8 6.8 7.4 Z',
    hairLong: 'M6.2 7.6 C5.8 2.4 8.8 0.6 12 0.6 C15.2 0.6 18.2 2.4 17.8 7.6 C18.4 12 18.6 16 18.2 19.6 L5.8 19.6 C5.4 16 5.6 12 6.2 7.6 Z',
    bun: circle(12, 0.4, 2.4),
    badge: roundRect(9.4, 19.6, 5.2, 6.4, 0.8),
    lanyard: 'M10 13.6 L10.9 19.6 M14 13.6 L13.1 19.6',
  };
  const SMALL_BOT = {
    steel: `${roundRect(6.4, 1.4, 11.2, 10.4, 2.2)} ${roundRect(5.4, 13.4, 13.2, 22.6, 2.4)} ${roundRect(2.2, 14.4, 2.8, 17.6, 1.4)} ${roundRect(19, 14.4, 2.8, 17.6, 1.4)} ${roundRect(7, 36, 4, 22.6, 1.2)} ${roundRect(13, 36, 4, 22.6, 1.2)}`,
    dark: `${box(10.4, 11.6, 3.2, 2)} ${roundRect(6.2, 58.2, 5.6, 2.8, 1)} ${roundRect(12.2, 58.2, 5.6, 2.8, 1)} ${roundRect(8, 4, 8, 4.4, 1.4)}`,
    eyes: `${circle(10.2, 6.2, 0.9)} ${circle(13.8, 6.2, 0.9)} ${circle(12, 20, 1.5)}`,
    antenna: 'M12 1.4 L12 -1.6',
    ball: circle(12, -2.2, 1.2),
  };
  /** Horizontal pitch of the figures in a row, and how far the back row stands raised and shifted. */
  const PITCH = 26;
  const BACK = { dx: 13, dy: -10 };
  const CROWD_UNITS = { top: -15, h: 77 };
  /** Paints of one row of small figures. */
  const ROW_LAYERS = ['sa-c-hair#back', 'sa-c-skin sa-skin-0', 'sa-c-skin sa-skin-1', 'sa-c-skin sa-skin-2', 'sa-c-skin sa-skin-3', 'sa-c-pants', 'sa-c-shoes',
    'sa-c-shirt sa-shirt-0', 'sa-c-shirt sa-shirt-1', 'sa-c-shirt sa-shirt-2', 'sa-c-shirt sa-shirt-5', 'sa-c-shirt sa-shirt-6',
    'sa-c-lanyard', 'sa-c-badge', 'sa-c-hair', 'sa-c-antenna', 'sa-c-ball', 'sa-c-steel', 'sa-c-dark', 'sa-c-eyes'];

  /** Draws one small figure of `kind` at (ox, oy) in crowd units; `seed` varies its look. */
  function smallFigure(p, kind, ox, oy, seed) {
    const put = (d) => move(d, ox, oy);
    if (kind === 'bot') {
      p.add('sa-c-antenna', put(SMALL_BOT.antenna));
      p.add('sa-c-ball', put(SMALL_BOT.ball));
      p.add('sa-c-steel', put(SMALL_BOT.steel));
      p.add('sa-c-dark', put(SMALL_BOT.dark));
      p.add('sa-c-eyes', put(SMALL_BOT.eyes));
      return;
    }
    const skin = `sa-c-skin sa-skin-${Math.floor(hash01(seed) * 4)}`;
    const shirts = kind === 'fan' ? [0, 1, 2] : [5, 6];
    const shirt = shirts[Math.floor(hash01(seed + 7) * shirts.length)];
    const style = hash01(seed + 13);
    if (style < 0.35) p.add('sa-c-hair#back', put(SMALL.hairLong));
    p.add(skin, put(SMALL.hands));
    p.add('sa-c-pants', put(SMALL.pants));
    p.add('sa-c-shoes', put(SMALL.shoes));
    p.add(`sa-c-shirt sa-shirt-${shirt}`, put(SMALL.shirt));
    if (kind === 'fan') {
      p.add('sa-c-lanyard', put(SMALL.lanyard));
      p.add('sa-c-badge', put(SMALL.badge));
    }
    p.add(skin, put(SMALL.head));
    p.add('sa-c-hair', put(SMALL.hair), ...(style > 0.75 ? [put(SMALL.bun)] : []));
  }

  /**
   * Rows of small figures, group after group, each group arriving at its
   * `at`. See the header; node.groups gives each group's extent.
   */
  function crowd(parent, { x, y, h = 90, groups, gap = 28, until }) {
    const node = staged(parent, 'sa-crowd', x, y);
    node.classList.remove('is-staged');
    const scale = h / CROWD_UNITS.h;
    let left = 0;
    node.groups = groups.map(({ kind, count, at, how = 'slide' }, g) => {
      const front = Math.ceil(count / 2);
      const back = count - front;
      const width = Math.max((front - 1) * PITCH + 24, back ? (back - 1) * PITCH + BACK.dx + 24 : 0);
      const art = svg('svg', {
        class: `sa-crowd-group sa-crowd-group--${kind} is-staged`,
        viewBox: `0 ${CROWD_UNITS.top} ${width} ${CROWD_UNITS.h}`,
        'aria-hidden': 'true',
      }, node);
      art.style.left = `${num(left)}px`;
      art.style.width = `${num(width * scale)}px`;
      art.style.height = `${num(h)}px`;
      // Back row first, so the front row stands in front of it.
      [[back, BACK.dx, BACK.dy], [front, 0, 0]].forEach(([n, dx, dy], row) => {
        const p = paints(art, ROW_LAYERS);
        for (let i = 0; i < n; i += 1) smallFigure(p, kind, dx + i * PITCH, dy, g * 97 + row * 31 + i * 7);
        p.flush();
      });
      show(art, at, until, how);
      const extent = { x: x + left, w: width * scale, y };
      left += width * scale + gap;
      return extent;
    });
    node.style.width = `${num(left - gap)}px`;
    node.style.height = `${num(h)}px`;
    return node;
  }

  // ------------------------------------------------------------------
  // The floor plan: load-bearing walls and furniture
  // ------------------------------------------------------------------

  /** The plan's units: a 560 x 420 sheet. */
  const PLAN = { w: 560, h: 420 };
  /** Exterior walls 14 units thick, the spine 12; their inner faces. */
  const IN = { left: 24, right: 536, top: 24, bottom: 396 };
  const SPINE = { x: 296, w: 12 };
  /*
   * Load-bearing walls: each a list of solid segments (with gaps where a
   * door or window opens), its extent for anchors, and which way it faces
   * out. North and south carry the corners.
   */
  const WALLS = {
    north: { box: [10, 10, 540, 14], cuts: [[110, 190], [390, 470]], axis: 'x', out: 'top' },
    south: { box: [10, 396, 540, 14], cuts: [[80, 136], [380, 460]], axis: 'x', out: 'bottom' },
    west: { box: [10, 24, 14, 372], cuts: [[280, 340]], axis: 'y', out: 'left' },
    east: { box: [536, 24, 14, 372], cuts: [[250, 330]], axis: 'y', out: 'right' },
    spine: { box: [SPINE.x, 24, SPINE.w, 372], cuts: [[96, 140], [312, 356]], axis: 'y', out: 'left' },
  };
  /** Which cuts are windows (the rest are doors). */
  const WINDOWS = { north: [0, 1], south: [1], west: [0], east: [0], spine: [] };
  /** Partitions: [x, y, w, h] in units, with a door gap [from, to] along x. */
  const PARTITIONS = [
    { box: [IN.left, 228, SPINE.x - IN.left, 5], cut: [196, 240] },
    { box: [SPINE.x + SPINE.w, 178, IN.right - SPINE.x - SPINE.w, 5], cut: [328, 370] },
  ];
  /** Door leaves and swings: hinge, leaf end, and the swing's start. */
  const DOORS = {
    front: { hinge: [80, 396], leaf: [80, 340], from: [136, 396] },
    living: { hinge: [308, 96], leaf: [352, 96], from: [308, 140] },
    hall: { hinge: [296, 356], leaf: [252, 356], from: [296, 312] },
    left: { hinge: [196, 228], leaf: [196, 184], from: [240, 228] },
    right: { hinge: [370, 183], leaf: [370, 225], from: [328, 183] },
  };

  /** The solid segments of a wall [x, y, w, h], cut where its doors and windows open. */
  function segments(spec) {
    const [x, y, w, h] = spec.box;
    const [start, end] = spec.axis === 'x' ? [x, x + w] : [y, y + h];
    const pieces = [];
    let from = start;
    for (const [a, b] of spec.cuts) {
      pieces.push([from, a]);
      from = b;
    }
    pieces.push([from, end]);
    return pieces.map(([a, b]) => (spec.axis === 'x' ? [a, y, b - a, h] : [x, a, w, b - a]));
  }

  /** A window in a wall's cut: the two wall faces' sill lines and the pane between. */
  function windowPath(spec, [a, b]) {
    const [x, y, w, h] = spec.box;
    if (spec.axis === 'x') return `${box(a, y, b - a, h)} ${line(a, y + h / 2, b, y + h / 2)}`;
    return `${box(x, a, w, b - a)} ${line(x + w / 2, a, x + w / 2, b)}`;
  }

  /*
   * Furniture in plan, each centered on (0, 0) before rotation: [width,
   * depth] and paths for its fill (outlined) and its thin detail lines.
   */
  const PIECES = {
    sofa: { size: [96, 38], fill: `${roundRect(-48, -19, 96, 38, 5)}`, detail: `${box(-48, 7, 96, 12)} ${box(-48, -19, 10, 26)} ${box(38, -19, 10, 26)} ${line(-13, -19, -13, 7)} ${line(13, -19, 13, 7)}` },
    armchair: { size: [44, 42], fill: roundRect(-22, -21, 44, 42, 5), detail: `${box(-22, 9, 44, 12)} ${box(-22, -21, 8, 30)} ${box(14, -21, 8, 30)}` },
    table: {
      size: [92, 96],
      under: [-28, 0, 28].flatMap((cx) => [roundRect(cx - 9, -46, 18, 15, 3), roundRect(cx - 9, 31, 18, 15, 3)]).join(' '),
      fill: roundRect(-44, -28, 88, 56, 4),
      detail: `${circle(0, 0, 9)}`,
    },
    counter: { size: [200, 32], fill: box(-100, -16, 200, 32), detail: `${roundRect(-74, -10, 40, 20, 4)} ${circle(-54, 0, 2.5)} ${circle(34, -6, 6)} ${circle(54, -6, 6)} ${circle(34, 8, 5)} ${circle(54, 8, 5)}` },
    bed: { size: [84, 104], fill: box(-42, -52, 84, 104), detail: `${box(-42, -52, 84, 8)} ${roundRect(-36, -40, 32, 16, 4)} ${roundRect(4, -40, 32, 16, 4)} ${line(-42, -16, 42, -16)} ${poly([[-42, -16], [-26, 2], [42, 2]], false)}` },
    shelf: { size: [120, 20], fill: box(-60, -10, 120, 20), detail: [-36, -12, 12, 36].map((sx) => line(sx, -10, sx, 10)).join(' ') },
    desk: { size: [70, 58], under: roundRect(-13, 12, 26, 20, 4), fill: box(-35, -29, 70, 38), detail: `${roundRect(-14, -24, 28, 18, 2)}` },
  };

  /**
   * The standard furniture of the plan, one piece a room: the scenes add
   * feature names as labels ({ ...FURNITURE.table, label: 'Seat map' }).
   */
  const FURNITURE = {
    table: { kind: 'table', x: 222, y: 96, rot: 0, side: 'left' },
    counter: { kind: 'counter', x: 422, y: 44, rot: 0, side: 'below' },
    bed: { kind: 'bed', x: 474, y: 290, rot: 90, side: 'above' },
    shelf: { kind: 'shelf', x: 324, y: 246, rot: 90, side: 'right' },
    armchair: { kind: 'armchair', x: 60, y: 300, rot: 90, side: 'right' },
  };

  /** The rotated half-extents of a piece: how far it reaches across and down. */
  function halfExtent(kind, rot) {
    const [w, d] = PIECES[kind].size;
    const r = (rot * Math.PI) / 180;
    return [Math.abs((w / 2) * Math.cos(r)) + Math.abs((d / 2) * Math.sin(r)), Math.abs((w / 2) * Math.sin(r)) + Math.abs((d / 2) * Math.cos(r))];
  }

  /** The pose [x, y, rot] of a moving piece at time t: each move eases along its waypoints. */
  function poseAt(start, moves, t) {
    let pose = start;
    for (const { at, to, via = [], duration = 1.2 } of moves) {
      if (t <= at) break;
      const points = [pose, ...via, to];
      const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]) + Math.abs(p[2] - points[i][2]) * 0.4);
      const total = lengths.reduce((a, b) => a + b, 0) || 1;
      let rest = total * easeInOutCubic(progress(t, at, duration));
      let i = 0;
      while (i < lengths.length - 1 && rest > lengths[i]) { rest -= lengths[i]; i += 1; }
      const f = lengths[i] ? Math.min(1, rest / lengths[i]) : 1;
      pose = points[i].map((v, k) => v + (points[i + 1][k] - v) * f);
    }
    return pose;
  }

  /** One piece of furniture inside the plan: its art, its tag, and its motion. */
  function furniturePiece(layer, scale, { kind, x, y, rot = 0, label, side = 'below', tone, at, dimAt, moves = [] }) {
    const piece = PIECES[kind];
    const item = el('div', `sa-plan-item${tone ? ` sa-plan-item--${tone}` : ''}`, layer);
    const [w, d] = piece.size;
    const art = svg('svg', { class: 'sa-plan-piece', viewBox: `${-w / 2 - 2} ${-d / 2 - 2} ${w + 4} ${d + 4}`, 'aria-hidden': 'true' }, item);
    art.style.width = `${num((w + 4) * scale)}px`;
    art.style.height = `${num((d + 4) * scale)}px`;
    art.style.left = `${num((-w / 2 - 2) * scale)}px`;
    art.style.top = `${num((-d / 2 - 2) * scale)}px`;
    if (piece.under) svg('path', { d: piece.under, class: 'sa-plan-furniture' }, art);
    svg('path', { d: piece.fill, class: 'sa-plan-furniture' }, art);
    svg('path', { d: piece.detail, class: 'sa-plan-detail' }, art);
    const tag = label ? el('span', `sa-plan-tag sa-plan-tag--${side}`, item, label) : null;
    let shown = '';
    const place = ([px, py, pr]) => {
      const key = `${num(px)} ${num(py)} ${num(pr)}`;
      if (key === shown) return;
      shown = key;
      item.style.left = `${num(px * scale)}px`;
      item.style.top = `${num(py * scale)}px`;
      art.style.rotate = `${num(pr)}deg`;
      if (tag) {
        // The tag keeps clear of the piece however it is turned.
        const [hx, hy] = halfExtent(kind, pr).map((v) => v * scale + 6);
        tag.style.setProperty('--sa-tag-dx', `${num(hx)}px`);
        tag.style.setProperty('--sa-tag-dy', `${num(hy)}px`);
      }
    };
    place([x, y, rot]);
    if (moves.length) onFrame((t) => place(poseAt([x, y, rot], moves, t)));
    if (at !== undefined) {
      item.classList.add('is-staged');
      fx.fadeIn(item, at, 0.4);
    }
    if (dimAt !== undefined) {
      track(item, 'is-', [{ at: dimAt, state: 'dim' }]);
      if (tag) fx.fadeOut(tag, dimAt, 0.4);
    }
    return item;
  }

  /** The plan's structure: walls, partitions, doors, windows, and the moving-wall marks. */
  function planArt(node, { layout, lit, moving }) {
    const art = svg('svg', { class: 'sa-plan-art', viewBox: `0 0 ${PLAN.w} ${PLAN.h}`, 'aria-hidden': 'true' }, node);
    const open = layout === 'open';
    const walls = open ? ['north', 'south', 'west', 'east'] : Object.keys(WALLS);
    const doors = open ? ['front'] : Object.keys(DOORS);
    // The floor: a film over the sheet, so the drafting room's tools stay out of the rooms.
    svg('path', { d: box(IN.left, IN.top, IN.right - IN.left, IN.bottom - IN.top), class: 'sa-plan-floor' }, art);
    // Partitions: thin double lines with door gaps.
    if (!open) {
      const parts = PARTITIONS.map(({ box: [x, y, w, h], cut: [a, b] }) => `${box(x, y, a - x, h)} ${box(b, y, x + w - b, h)}`);
      svg('path', { d: parts.join(' '), class: 'sa-plan-partition' }, art);
    }
    // Doors: the leaf and the arc of its swing.
    svg('path', {
      d: doors.map((name) => {
        const { hinge: [hx, hy], leaf: [lx, ly], from: [fx0, fy0] } = DOORS[name];
        const r = Math.hypot(lx - hx, ly - hy);
        const sweep = (fx0 - hx) * (ly - hy) - (fy0 - hy) * (lx - hx) > 0 ? 1 : 0;
        return `M${pt(fx0, fy0)} A${num(r)} ${num(r)} 0 0 ${sweep} ${pt(lx, ly)}`;
      }).join(' '),
      class: 'sa-plan-swing',
    }, art);
    svg('path', { d: doors.map((name) => line(...DOORS[name].hinge, ...DOORS[name].leaf)).join(' '), class: 'sa-plan-leaf' }, art);
    // Windows: thin panes in the exterior walls.
    svg('path', { d: walls.flatMap((name) => WINDOWS[name].map((i) => windowPath(WALLS[name], WALLS[name].cuts[i]))).join(' '), class: 'sa-plan-window' }, art);
    // Load-bearing walls: one path each, so each can be lit.
    const wallNodes = {};
    for (const name of walls) {
      const spec = WALLS[name];
      const d = segments(spec).map((s) => box(...s)).join(' ');
      wallNodes[name] = svg('path', { d, class: `sa-plan-wall sa-plan-wall--${name}` }, art);
    }
    lit.forEach(({ wall, at, until }) => track(wallNodes[wall], 'is-', [{ at, state: 'lit' }, ...(until !== undefined ? [{ at: until, state: '' }] : [])]));
    if (moving) movingMarks(art, wallNodes, moving);
    return art;
  }

  /*
   * A wall being moved: it slides dx units; a dashed outline keeps its old
   * place; the ceiling beam it carried is a red dashed line over that place
   * (overhead, as a plan marks it), struck with a cross at each end; and
   * cracks open in the walls it was tied into.
   */
  function movingMarks(art, wallNodes, { wall, at, dx = 40 }) {
    const spec = WALLS[wall];
    const [x, y, w, h] = spec.box;
    const marks = svg('g', { class: 'sa-plan-moving' }, art);
    svg('path', { d: box(x, y, w, h), class: 'sa-plan-ghost' }, marks);
    const beam = spec.axis === 'y' ? line(x + w / 2, y + 6, x + w / 2, y + h - 6) : line(x + 6, y + h / 2, x + w - 6, y + h / 2);
    svg('path', { d: beam, class: 'sa-plan-beam-case' }, marks);
    svg('path', { d: beam, class: 'sa-plan-beam' }, marks);
    // Cracks where the wall met the walls across its ends.
    const zig = (cx, cy, dir) => poly([[cx - 6, cy], [cx - 1, cy + dir * 4], [cx + 3, cy + dir * 1], [cx + 8, cy + dir * 7], [cx + 4, cy + dir * 10], [cx + 9, cy + dir * 14]], false);
    const cracks = spec.axis === 'y'
      ? `${zig(x + w / 2, y - 14, 1)} ${zig(x + w / 2, y + h + 14, -1)}`
      : `${zig(x - 10, y + h / 2 - 7, 1)} ${zig(x + w + 4, y + h / 2 - 7, 1)}`;
    svg('path', { d: cracks, class: 'sa-plan-crack-case' }, marks);
    svg('path', { d: cracks, class: 'sa-plan-crack' }, marks);
    track(marks, 'is-', [{ at, state: 'shown' }]);
    const target = wallNodes[wall];
    onFrame((t) => {
      const shift = dx * easeInOutCubic(progress(t, at, 0.8));
      target.setAttribute('transform', spec.axis === 'y' ? `translate(${num(shift)} 0)` : `translate(0 ${num(shift)})`);
    });
    track(target, 'is-', [{ at, state: 'moving' }]);
  }

  /** A small building in plan, its walls lit and moved over time. See the header. */
  function floorPlan(parent, { x, y, w = PLAN.w, layout = 'rooms', furniture = [], lit = [], moving, at, until, how = 'fade' }) {
    const scale = w / PLAN.w;
    const node = staged(parent, `sa-plan sa-plan--${layout}`, x, y);
    node.style.width = `${num(w)}px`;
    node.style.height = `${num(PLAN.h * scale)}px`;
    planArt(node, { layout, lit, moving });
    const layer = el('div', 'sa-plan-items', node);
    furniture.forEach((spec) => furniturePiece(layer, scale, spec));
    show(node, at, until, how);
    const point = (ux, uy) => [num(x + ux * scale), num(y + uy * scale)];
    /** The stage point on a wall's face, `along` (0..1) from its top or left end. */
    const anchor = (wall, along = 0.5, face) => {
      const spec = WALLS[wall];
      const [bx, by, bw, bh] = spec.box;
      const side = face && face !== 'out' ? face : spec.out;
      if (spec.axis === 'x') return point(bx + bw * along, side === 'top' ? by : by + bh);
      return point(side === 'left' ? bx : bx + bw, by + bh * along);
    };
    return { node, scale, point, anchor };
  }

  // ------------------------------------------------------------------
  // Wall labels and tallies
  // ------------------------------------------------------------------

  /** How far below a wall label's top its leader starts: level with the name. */
  const LEADER_Y = 22;

  /** A gold leader along [x, y] stage points, ending in a dot. */
  function leader(parent, points, at, until) {
    const pad = 8;
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const left = Math.min(...xs) - pad;
    const top = Math.min(...ys) - pad;
    const node = staged(parent, 'sa-leader', num(left), num(top));
    node.style.width = `${num(Math.max(...xs) + pad - left)}px`;
    node.style.height = `${num(Math.max(...ys) + pad - top)}px`;
    const art = svg('svg', { class: 'sa-leader-art', viewBox: `0 0 ${num(Math.max(...xs) + pad - left)} ${num(Math.max(...ys) + pad - top)}`, 'aria-hidden': 'true' }, node);
    const d = poly(points.map(([px, py]) => [px - left, py - top]), false);
    const [ex, ey] = points[points.length - 1];
    const dot = circle(ex - left, ey - top, 5);
    svg('path', { d, class: 'sa-leader-case' }, art);
    svg('path', { d: circle(ex - left, ey - top, 8), class: 'sa-leader-dot-case' }, art);
    svg('path', { d, class: 'sa-leader-line' }, art);
    svg('path', { d: dot, class: 'sa-leader-dot' }, art);
    return show(node, at, until, 'fade');
  }

  /**
   * A lit wall's name on paper, with one or two short lines (the second set
   * off by a rule), and a leader from the label to the wall. See the header.
   */
  function wallLabel(parent, plan, { wall, along = 0.5, face, x, y, w = 240, name, lines = [], via = [], edge, at, until }) {
    const end = plan.anchor(wall, along, face);
    const [tx] = via[0] || end;
    const side = edge || (tx > x + w ? 'right' : tx < x ? 'left' : 'top');
    const start = side === 'top' ? [Math.min(Math.max(tx, x + 16), x + w - 16), y] : [side === 'right' ? x + w : x, y + LEADER_Y];
    // The leader first, so the label lies over its start.
    leader(parent, [start, ...via, end], at + 0.2, until);
    const node = staged(parent, 'sa-wall-label', x, y);
    node.style.width = `${w}px`;
    el('b', 'sa-wall-label-name', node, name);
    lines.forEach((entry, i) => {
      const { text, at: lineAt } = typeof entry === 'string' ? { text: entry } : entry;
      const row = el('span', `sa-wall-label-line${i ? ' sa-wall-label-line--decision' : ''}`, node, text);
      if (lineAt !== undefined) {
        row.classList.add('is-staged');
        fx.rise(row, lineAt, { distance: 8, duration: 0.3 });
      }
    });
    return show(node, at, until, 'pop');
  }

  /** A big figure on paper: value, label, and a note, read top down. */
  function tally(parent, { x, y, w, label, value, note, tone, iconName, at, until, how = 'pop' }) {
    const node = staged(parent, `sa-tally${tone ? ` sa-tally--${tone}` : ''}`, x, y);
    if (w) node.style.width = `${w}px`;
    el('b', 'sa-tally-value', node, value);
    const head = el('span', 'sa-tally-head', node);
    if (iconName) el('span', 'sa-tally-icon', head).append(icon(iconName));
    el('small', null, head, label);
    if (note) el('span', 'sa-tally-note', node, note);
    return show(node, at, until, how);
  }

  window.ScenarioArt = { PLAN, FURNITURE, phone, person, crowd, floorPlan, wallLabel, tally };
})();

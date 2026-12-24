/**
 * The ship's blueprint behind the Deployment view (design section 34): the hull's midsection, bow up, with the computers
 * in three bays, a power rail down the port and the starboard side, each through a breaker into its bay, and the reserve
 * battery under the core. It says where "rail A" is; the diagram on it stays the Studio's.
 *
 * mountBlueprint(ctx, bays) → { update(states), dispose() }
 * - `bays` = { port, core, starboard }, each { host, signal, label: [side, name] }: the computer that stands in it
 *   (`host`, a Studio host id), the ship signal that says whether it has power, and its words.
 * - `update(states)` takes the ship's signals (board-signals.mjs); a rail without power is drawn dark and dashed, its
 *   breaker open, and its label says "off".
 *
 * The drawing lives inside the Studio's viewport, first in it, so it lies behind every card, line and label. It is
 * drawn in the diagram's own units and takes the camera's pan and zoom from the viewport's custom properties, as the
 * diagram does, so the two never part; only the labels keep their size. It is drawn again when a computer moves or
 * grows. Decorative for assistive technology: the stage's text alternative says where each part runs.
 */
const SVG = 'http://www.w3.org/2000/svg';
/** Distances from the computers, in the diagram's units. */
const HULL = 86;
const SKIN = 8;
const BUS = 34;
const BREAKER_AT = 34;
const LABEL_AT = 118;
const REACH = 1400;
/** The Studio draws the cable between the outer two computers this far under the lowest of the three. */
const CABLE = 20;
/** In pixels: the room a rail's label needs beside its computer, and a label's place under Mara's tag. */
const SIDE_ROOM = 84;
const UNDER_TAG = 34;
const LABEL_HEIGHT = 24;
/** Half of what a rail's label is wide under its computer, in pixels. */
const HALF_LABEL = 64;
/** The share of that room from which a label still shows whole: the rest is air around it. */
const WHOLE = .9;
/** The Studio's Fit: the margin it keeps around the diagram, in pixels, and the closest it goes. */
const FIT = { across: 50, down: 34, closest: 1.2 };

const line = (...points) => 'M' + points.map(([x, y]) => `${x} ${y}`).join(' L');

/**
 * Where the labels go in a canvas of `width` by `height` pixels, so that a fitted diagram shows them whole: beside their
 * computers while the fit leaves room there, else under them (`below`) if there is more of the room they need. With too
 * little room in both places the rails' labels are left out (`rails` false): they would be cut off, and the computers
 * carry the rails' names. The core's is under its computer, or under the cable when that runs too close (`coreAt`, in
 * pixels under the computer). It depends on the canvas and the computers, never on the camera, so no label jumps while
 * the student pans or zooms. Pure.
 */
export function labelPlaces({ port, core, starboard }, { width, height }) {
  const boxes = [port, core, starboard];
  const across = starboard.x + starboard.width - port.x;
  const bottom = Math.max(...boxes.map(box => box.y + box.height));
  const tall = bottom + CABLE - Math.min(...boxes.map(box => box.y));
  const scale = Math.min((width - FIT.across) / across, (height - FIT.down) / tall, FIT.closest);
  // The share each place has of what a rail's label needs.
  const beside = (width - across * scale) / 2 / SIDE_ROOM;
  const lowestRail = Math.max(port.y + port.height, starboard.y + starboard.height);
  // Under the starboard computer, the shorter one, the core's computer stands beside the label.
  const clear = (starboard.x + starboard.width / 2 - core.x - core.width) * scale >= HALF_LABEL || starboard.y + starboard.height >= core.y + core.height;
  const under = !clear ? 0 : ((height - tall * scale) / 2 + (bottom + CABLE - lowestRail) * scale) / (UNDER_TAG + LABEL_HEIGHT);
  const toCable = (bottom + CABLE - core.y - core.height) * scale;
  return { below: beside < Math.min(1, under), rails: Math.max(beside, under) >= WHOLE, coreAt: toCable >= UNDER_TAG + LABEL_HEIGHT ? UNDER_TAG : Math.round(Math.max(toCable, UNDER_TAG) + 5) };
}

/**
 * The drawing for the three computers' boxes `{ x, y, width, height }` in the diagram's units: paths by what they are,
 * and where each label is anchored. Pure.
 */
export function blueprintOf({ port, core, starboard }) {
  const left = port.x;
  const right = starboard.x + starboard.width;
  const top = Math.min(port.y, core.y, starboard.y);
  const bottom = Math.max(...[port, core, starboard].map(box => box.y + box.height));
  const [up, down] = [top - REACH, bottom + REACH];
  // The sides run straight past the bays and lean in towards the bow, far above them.
  const wall = (x, inwards) => `M${x} ${down} V${top - 180} Q${x} ${top - 620} ${x + inwards * 260} ${up}`;
  const ribs = [];
  for (let y = top - 160; y < bottom + 160; y += 32) ribs.push(line([left - HULL, y], [left - HULL + SKIN, y]), line([right + HULL - SKIN, y], [right + HULL, y]));
  const between = (first, second) => (first.x + first.width + second.x) / 2;
  const rail = (box, side) => {
    const edge = side < 0 ? box.x : box.x + box.width;
    const [bus, y] = [edge + side * BUS, box.y + BREAKER_AT];
    // Two contacts and the lever between them; open, the lever stands away from the far contact.
    const [near, far] = [edge + side * 7, bus - side * 6];
    return {
      bus: line([bus, up], [bus, down]),
      feed: line([bus, y], [far, y]) + ' ' + line([near, y], [edge, y]),
      closed: line([far, y], [near, y]), open: line([far, y], [near + side * 5, y - 15]),
      contacts: [[far, y], [near, y]],
      label: { x: edge + side * 10, y: box.y + LABEL_AT },
      under: { x: box.x + box.width / 2, y: box.y + box.height },
    };
  };
  return {
    hull: [wall(left - HULL, 1), wall(left - HULL + SKIN, 1), wall(right + HULL, -1), wall(right + HULL - SKIN, -1)].join(' '),
    ribs: ribs.join(' '),
    bulkheads: [between(port, core), between(core, starboard)].map(x => line([x - 3, up], [x - 3, down]) + ' ' + line([x + 3, up], [x + 3, down])).join(' '),
    port: rail(port, -1), starboard: rail(starboard, 1),
    core: { label: { x: core.x + core.width / 2, y: core.y + core.height } },
    // Between the hull and the port rail, under the stage's own key in that corner ("Whole diagram").
    bow: { x: left - (HULL - SKIN + BUS) / 2, y: top + 24 },
  };
}

function shape(document, name, attributes) {
  const item = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
  return item;
}

/** The layer's elements for `drawing`, in the frame's document. */
function render(document, drawing, bays, places) {
  const svg = shape(document, 'svg', { class: 'board-blueprint-lines', focusable: 'false' });
  svg.append(shape(document, 'path', { class: 'blueprint-bulkheads', d: drawing.bulkheads }), shape(document, 'path', { class: 'blueprint-ribs', d: drawing.ribs }),
    shape(document, 'path', { class: 'blueprint-hull', d: drawing.hull }));
  const label = (kind, at, words) => {
    const item = document.createElement('div');
    item.className = 'blueprint-label blueprint-label--' + kind;
    item.style.setProperty('--x', at.x + 'px');
    item.style.setProperty('--y', at.y + 'px');
    item.append(...words.map(text => Object.assign(document.createElement('span'), { textContent: text })));
    return item;
  };
  const core = label('core', drawing.core.label, bays.core.label);
  core.style.setProperty('--under', places.coreAt + 'px');
  // With no room beside the computers the bow's mark would be cut off; the labels' port and starboard say it too.
  const labels = places.below || !places.rails ? [core] : [label('bow', drawing.bow, ['Bow']), core];
  for (const side of ['port', 'starboard']) {
    const { bus, feed, closed, open, contacts, label: beside, under } = drawing[side];
    const rail = shape(document, 'g', { class: 'blueprint-rail', 'data-signal': bays[side].signal });
    rail.append(shape(document, 'path', { class: 'blueprint-bus', d: bus }), shape(document, 'path', { class: 'blueprint-feed', d: feed }),
      shape(document, 'path', { class: 'blueprint-lever blueprint-lever--closed', d: closed }), shape(document, 'path', { class: 'blueprint-lever blueprint-lever--open', d: open }),
      ...contacts.map(([cx, cy]) => shape(document, 'circle', { class: 'blueprint-contact', cx, cy, r: 3.2 })));
    svg.append(rail);
    if (!places.rails) continue;
    const words = label(side, places.below ? under : beside, bays[side].label);
    words.classList.toggle('blueprint-label--below', places.below);
    words.dataset.signal = bays[side].signal;
    words.append(Object.assign(document.createElement('span'), { className: 'blueprint-off', textContent: 'off' }));
    labels.push(words);
  }
  return [svg, ...labels];
}

export function mountBlueprint(ctx, bays) {
  let states = {};
  let watched = null;
  let observer = null;
  let resizing = null;
  let layer = null;
  let drawn = '';

  const nodeOf = (doc, host) => [...doc.querySelectorAll(`[data-diagram-node="host:${host}"]`)].find(node => node.getClientRects().length);
  /** The computers' boxes in the diagram's units, or null while the open view draws none (another view). */
  function boxes(doc) {
    const nodes = Object.fromEntries(Object.entries(bays).map(([side, bay]) => [side, nodeOf(doc, bay.host)]));
    if (!Object.values(nodes).every(Boolean)) return null;
    const viewport = nodes.core.closest('.studio-diagram-viewport');
    if (!viewport) return null;
    const style = doc.defaultView.getComputedStyle(viewport);
    const read = (name, fallback) => parseFloat(style.getPropertyValue(name)) || fallback;
    const [scale, panX, panY] = [read('--diagram-scale', 1), read('--diagram-pan-x', 0), read('--diagram-pan-y', 0)];
    const origin = viewport.getBoundingClientRect();
    const inUnits = node => {
      const box = node.getBoundingClientRect();
      return { x: Math.round((box.left - origin.left - viewport.clientLeft - panX) / scale), y: Math.round((box.top - origin.top - viewport.clientTop - panY) / scale),
        width: Math.round(box.width / scale), height: Math.round(box.height / scale) };
    };
    return { viewport, sides: Object.fromEntries(Object.entries(nodes).map(([side, node]) => [side, inUnits(node)])) };
  }

  function showPower() {
    for (const item of layer?.querySelectorAll('[data-signal]') ?? []) item.dataset.power = states[item.dataset.signal]?.tone === 'off' ? 'off' : 'on';
  }
  function place() {
    const found = watched && boxes(watched);
    // Every view is drawn on the one canvas: the ship leaves it with its computers.
    if (!found) { layer?.remove(); return; }
    // Without what a scrollbar takes: a label can bring one up, and would then leave for want of the room it took.
    const { viewport } = found;
    const places = labelPlaces(found.sides, { width: viewport.offsetWidth - 2 * viewport.clientLeft, height: viewport.offsetHeight - 2 * viewport.clientTop });
    const now = JSON.stringify([found.sides, places]);
    if (layer?.isConnected && layer.parentElement === found.viewport && now === drawn) return;
    drawn = now;
    layer ??= watched.createElement('div');
    layer.className = 'board-blueprint';
    layer.setAttribute('aria-hidden', 'true');
    layer.replaceChildren(...render(watched, blueprintOf(found.sides), bays, places));
    if (found.viewport.firstChild !== layer) found.viewport.prepend(layer);
    showPower();
    // What was just drawn is no news: a layer that answered itself could keep the page busy for good.
    observer?.takeRecords();
  }
  /** A new frame document (the Studio mounted again) gets a watch on what it draws; its styles are the look's (dressFrame). */
  function follow() {
    const doc = ctx.studio.frameDocument();
    if (!doc?.body || doc === watched || !doc.querySelector('.studio-diagram-viewport')) return;
    watched = doc;
    layer = null;
    observer?.disconnect();
    observer = new doc.defaultView.MutationObserver(place);
    resizing?.disconnect();
    resizing = new doc.defaultView.ResizeObserver(place);
    resizing.observe(doc.querySelector('.studio-diagram-viewport'));
    observer.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    place();
  }
  const timer = setInterval(follow, 400);
  ctx.studio.ready().then(follow);
  follow();
  return {
    update(next) { states = next; showPower(); },
    dispose() { clearInterval(timer); observer?.disconnect(); resizing?.disconnect(); layer?.remove(); },
  };
}

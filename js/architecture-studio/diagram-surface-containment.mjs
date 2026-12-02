import { diagramButton } from './diagram-surface-markup.mjs';

const insideGap = 20;
/** A site frame holds devices; a device or host role holds execution occurrences. */
const containerNotations = ['site', 'device', 'host-role'];
const isOccurrenceHost = entry => entry.contents && entry.node.notation !== 'site';
const depth = item => (item.parent ? 1 + depth(item.parent) : 0);

/** Resolve the painted device, including drops over one of its contained occurrences. */
export function deploymentDropHost(document, event, cards, moving) {
  let original;
  for (const element of document.elementsFromPoint(event.clientX, event.clientY)) {
    const painted = element.closest('[data-diagram-node]');
    const entry = cards.get(painted?.dataset.diagramNode);
    if (!entry || entry.card !== painted) continue;
    const device = isOccurrenceHost(entry) ? entry : entry.parent;
    if (!device || !isOccurrenceHost(device)) continue;
    if (device !== moving.parent) return device;
    original = device;
  }
  return original;
}

export function hostLocalPlacement(host, deviceBox, point, snap) {
  const local = snap({ x: point.x - deviceBox.x - host.card.clientLeft,
    y: point.y - deviceBox.y - host.card.clientTop });
  return { x: Math.max(insideGap, local.x), y: Math.max(host.header.offsetHeight + insideGap, local.y) };
}

/** A singly allocated execution occurrence belongs inside its host; a spanning assembly has role references. */
export function containDeploymentItems(document, cards) {
  for (const item of cards.values()) {
    if (!containerNotations.includes(item.node.notation)) continue;
    const header = document.createElement('div');
    header.append(...item.card.childNodes);
    const contents = document.createElement('div');
    contents.className = 'studio-uml-host-contents';
    item.card.append(header, contents);
    Object.assign(item, { header, contents, contained: [] });
  }
  for (const item of cards.values()) {
    const bindings = (item.node.containers ?? []).filter(binding => cards.get(binding.host)?.contents);
    const hosts = new Set(bindings.map(binding => binding.host));
    if (hosts.size === 1) {
      const host = cards.get(bindings[0].host);
      item.parent = host;
      host.contained.push(item);
      host.contents.append(item.card);
    } else if (hosts.size > 1) {
      for (const { host, role } of bindings) {
        const label = role ? `${item.node.label} · ${role}` : item.node.label;
        const reference = diagramButton(document, 'studio-uml-contained-reference', label);
        reference.dataset.diagramSelectNode = item.node.id;
        cards.get(host).compartment.append(reference);
      }
    }
  }
}

function gridSize(children) {
  const columns = children.length > 2 ? 2 : 1;
  return {
    columns,
    cellWidth: Math.max(...children.map(item => item.card.offsetWidth)) + insideGap,
    cellHeight: Math.max(...children.map(item => item.card.offsetHeight)) + insideGap,
  };
}

export function layoutDeploymentContents(cards, positions) {
  const contents = new Map();
  // Inner containers first, so a site measures devices that already hold their occurrences.
  for (const host of [...cards].sort((a, b) => depth(b) - depth(a))) {
    if (!host.contained?.length) {
      // Custom properties inherit: an empty device inside a site must not take the site's measured size.
      if (host.contents) for (const size of ['--diagram-host-width', '--diagram-host-height']) host.card.style.setProperty(size, 'initial');
      continue;
    }
    const { columns, cellWidth, cellHeight } = gridSize(host.contained);
    const headerDepth = host.header.offsetHeight + insideGap;
    const rows = Math.ceil(host.contained.length / columns);
    let right = 0;
    let bottom = 0;
    const members = host.contained.map(({ node, card }, index) => {
      const saved = Object.hasOwn(positions, node.id) && positions[node.id];
      // Earlier drafts could store coordinates from a drop far outside the assigned device.
      // Allow generous manual spacing; bring extreme outliers back into the assigned host
      // on screen without rewriting the imported document.
      const local = saved && saved.x <= (columns + 2) * cellWidth && saved.y <= headerDepth + (rows + 2) * cellHeight;
      return { node, card, index, saved: local ? saved : null };
    });
    const placed = [];
    const slot = index => ({ x: insideGap + index % columns * cellWidth, y: headerDepth + Math.floor(index / columns) * cellHeight });
    // Honor local manual positions first. A new allocation dropped on top of an occupant
    // uses a free slot, so both controls remain visible and independently selectable.
    members.sort((a, b) => Number(Boolean(b.saved)) - Number(Boolean(a.saved)));
    for (const { node, card, index, saved } of members) {
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      let { x, y } = saved ? { x: Math.max(insideGap, saved.x), y: Math.max(headerDepth, saved.y) } : slot(index);
      let next = 0;
      while (placed.some(box => x < box.x + box.width + 3 && x + width + 3 > box.x &&
          y < box.y + box.height + 3 && y + height + 3 > box.y)) {
        ({ x, y } = slot(next++));
      }
      const box = { x, y, width, height };
      placed.push(box);
      contents.set(node.id, box);
      right = Math.max(right, x + card.offsetWidth + insideGap);
      bottom = Math.max(bottom, y + card.offsetHeight + insideGap);
    }
    host.card.style.setProperty('--diagram-host-width', `${right + host.card.clientLeft * 2}px`);
    host.card.style.setProperty('--diagram-host-height', `${bottom + host.card.clientTop * 2}px`);
  }
  return contents;
}

/** Outer containers first, so each nested box can be placed relative to its already placed parent. */
export const outerFirst = cards => [...cards].sort((a, b) => depth(a) - depth(b));

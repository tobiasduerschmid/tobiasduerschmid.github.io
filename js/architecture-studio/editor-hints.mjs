const topics = {
  diagram: ['diagram connections',
    'Select the + on an output, then a compatible input port. Select an existing wire to move its source or destination.'],
  run: ['simulation',
    'Run the workloads against this deployment. Reuse the same seed and workload when comparing changes. Results include measured delays, observed outputs, and a trace from the first run.'],
  network: ['physical link timing',
    'Transmitting 1,000 bytes at 1 Mbps takes 8 ms. Each hop also adds its propagation delay and any waiting behind other traffic. Both devices need a route in the direction of travel.'],
  deadline: ['completion deadlines',
    'The deadline runs from the original arrival to the first observed completion. Arrivals too close to the horizon for a full deadline window are counted separately.'],
  dsl: ['DSL suggestions',
    'Suggest lists keywords and model names that fit at the cursor. Choose a suggestion to insert it. Apply text checks the draft and updates the model shown in Diagram.'],
  style: ['style checks',
    'Assign the model’s components and connectors to the style’s roles. Check style identifies wiring that breaks the selected rules.'],
  tactic: ['tactic experiments',
    'Preview shows which settings or connections the tactic changes. Compare tactic runs the before and after designs on the same workload. Apply tactic keeps the change.'],
  compare: ['comparing designs',
    'Capture the open design before an edit, then compare it with the revised design. Use the same workload and measurement windows to compare delivery to each output.'],
  review: ['architecture review records',
    'A quality scenario can link a stakeholder’s target to a measured output. A decision records a choice and its tradeoffs. A static module records source dependencies and their intended layers.'],
};

export function studioHint(topic) {
  const [label, message] = topics[topic];
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'studio-hint-button';
  button.textContent = '?';
  button.setAttribute('aria-label', `Help with ${label}`);
  button.dataset.tooltipHelp = '';
  button.dataset.originalTitle = message;
  return button;
}

/** Keep the hint adjacent to its label without making it activate the input. */
export function addFieldHint(field, topic) {
  const label = field.wrapper.querySelector('label');
  const header = document.createElement('div');
  header.className = 'studio-hint-label';
  label.replaceWith(header);
  header.append(label, studioHint(topic));
}

// Bootstrap owns showing, dismissal and aria-describedby. Keep its bubble next to
// the anchor inside the visible screen when the page scrolls, resizes or zooms.
function positionOpenHint(root) {
  let anchor;
  let frame;
  function place() {
    frame = 0;
    if (!anchor?.isConnected) return;
    const tip = document.getElementById(anchor.getAttribute('aria-describedby'));
    if (!tip?.isConnected) return;
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? document.documentElement.clientWidth;
    const height = viewport?.height ?? window.innerHeight;
    const inset = 8;
    tip.classList.add('studio-hint-popup');
    tip.style.setProperty('--studio-help-max-width', `${width - 2 * inset}px`);
    tip.style.setProperty('--studio-help-max-height', `${height - 3 * inset}px`);
    const target = anchor.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    const above = target.top - top - inset;
    const below = top + height - inset - target.bottom;
    const placeAbove = below < box.height && above > below;
    const x = Math.max(left + inset, Math.min(target.left + (target.width - box.width) / 2, left + width - box.width - inset));
    const y = Math.max(top + inset, Math.min(placeAbove ? target.top - box.height : target.bottom, top + height - box.height - inset));
    tip.classList.toggle('top', placeAbove);
    tip.classList.toggle('bottom', !placeAbove);
    tip.style.setProperty('--studio-help-x', `${x}px`);
    tip.style.setProperty('--studio-help-y', `${y}px`);
    const arrowX = Math.max(inset, Math.min(target.left + target.width / 2 - x, box.width - inset));
    tip.style.setProperty('--studio-help-arrow-x', `${arrowX}px`);
  }
  function schedule() {
    if (anchor && !frame) frame = requestAnimationFrame(place);
  }
  window.jQuery(root)
    .on('show.bs.tooltip', '.studio-hint-button', event => { anchor = event.currentTarget; schedule(); })
    .on('hide.bs.tooltip', '.studio-hint-button', event => { if (anchor === event.currentTarget) anchor = null; });
  root.addEventListener('focusin', event => {
    if (!anchor || anchor === event.target) return;
    const tip = document.getElementById(anchor.getAttribute('aria-describedby'));
    if (!tip || tip.contains(event.target)) return;
    if (tip.matches(':hover')) {
      const box = tip.getBoundingClientRect();
      const focus = event.target.getBoundingClientRect();
      if (focus.right <= box.left || focus.left >= box.right || focus.bottom <= box.top || focus.top >= box.bottom) return;
    }
    // The hover grace period allows pointer travel into a hint. A new keyboard
    // focus target must become visible immediately, including during rapid Tab.
    tip.classList.remove('fade');
    window.jQuery(anchor).tooltip('hide');
  }, true);
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('scroll', schedule, { capture: true, passive: true });
  window.visualViewport?.addEventListener('scroll', schedule, { passive: true });
  window.visualViewport?.addEventListener('resize', schedule, { passive: true });
}

export function mountStudioHints(root) {
  if (window.jQuery) positionOpenHint(root);
  for (const slot of root.querySelectorAll('[data-studio-hint]')) {
    slot.replaceChildren(studioHint(slot.dataset.studioHint));
  }
}

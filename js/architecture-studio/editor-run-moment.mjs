/**
 * Draws a run at a moment on the diagram (run-moment.mjs): each host and component card in a state carries its words
 * ("No power", "Stopped", "On duty"…) in its header and a state class that dims a part without power or stopped
 * (css/architecture-studio-mission.css). The moment stays until the page shows another or clears it, through redraws
 * and other views.
 */
import { momentWords, runMoment } from './run-moment.mjs';

const stateClasses = Object.keys(momentWords).map(state => `studio-run-${state}`);

export function mountRunMoment() {
  let moment = null;

  /** Mark the cards under `viewport` with the moment's states, taking away any earlier marks. */
  function decorate(viewport) {
    if (!viewport) return;
    for (const badge of viewport.querySelectorAll('.studio-run-moment')) badge.remove();
    for (const card of viewport.querySelectorAll('[data-diagram-node]')) {
      card.classList.remove(...stateClasses);
      if (!moment) continue;
      const [kind, id] = card.dataset.diagramNode.split(':');
      const state = kind === 'host' ? moment.hosts.get(id) : ['instance', 'replica'].includes(kind) ? moment.components.get(id) : undefined;
      if (!state) continue;
      card.classList.add(`studio-run-${state}`);
      const badge = card.ownerDocument.createElement('span');
      badge.className = 'studio-run-moment';
      badge.textContent = momentWords[state];
      // The card's own header, not one of a card it contains (a device holds its components' cards).
      [...card.querySelectorAll('.studio-diagram-node-header')].find(header => header.closest('[data-diagram-node]') === card)?.append(badge);
    }
  }

  return {
    decorate,
    /** Show `result` (a run of `model`) at `timeMs`, or nothing with `timeMs` null; returns whether a moment shows. */
    show(model, result, timeMs, viewport) {
      moment = timeMs === null || timeMs === undefined || !result ? null : runMoment(model, result, timeMs);
      decorate(viewport);
      return Boolean(moment);
    },
  };
}

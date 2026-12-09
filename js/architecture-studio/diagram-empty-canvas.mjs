import { isAvailabilityView } from './monitoring-filter.mjs';

// Settings cards (a deployment's network settings, a workload's experiment) are always drawn; they are not content.
const isContent = item => item.presentation !== 'settings' && item.kind !== 'experiment';

/**
 * The card an empty diagram view shows on its canvas: the view's description, and on the top-level Architecture the
 * calls to action that start a design (its Availability keeps the title and description only). A view with content, or with neither a description nor a
 * call to action, shows no card. The description stays readable while the card is hidden, for *About this view*.
 * The card sits in the middle of the part of the canvas the floating panels leave free.
 */
export function mountEmptyCanvas(root) {
  const card = root.querySelector('[data-studio-empty-canvas]');
  const title = card.querySelector('[data-studio-empty-canvas-title]');
  const description = card.querySelector('[data-studio-diagram-description]');
  const start = card.querySelector('[data-studio-start]');
  return {
    show(graph, view) {
      description.textContent = graph.description ?? '';
      const startsDesign = graph.key === 'topology';
      title.textContent = startsDesign ? 'Start your architecture' : graph.title;
      // The calls to action start the work in Architecture; Availability's card only describes its view.
      start.hidden = !startsDesign || isAvailabilityView(view);
      card.hidden = graph.nodes.some(isContent) || !(graph.description || startsDesign);
    },
    description: () => description.textContent,
    shown: () => !card.hidden,
    /**
     * Centre the card in `free`, the part of the canvas no panel covers, given as distances from the board's edges in
     * CSS px (css/architecture-studio-guide.css reads them).
     */
    placeIn(free) {
      for (const side of ['top', 'right', 'bottom', 'left']) card.style.setProperty(`--studio-free-${side}`, `${free[side]}px`);
    },
  };
}

/**
 * Tags the board draws on the stage over the Studio's diagram, each on a part the Studio draws: Mara's pins under her
 * computers, the parts a student picked on theirs. The Studio has no badge of the page's own on a part, so the board
 * draws them over the frame and keeps them on their parts in the same frame as the diagram moves.
 *
 * mountStageTags(ctx, { tags() → [{ node, text, kind, below }], className }) → { update(), dispose() }
 * - `node` is the Studio's node id (`host:RailA`, `instance:primary`, `replica:spare`); a node the open view does not
 *   draw, or draws outside the frame, gets no tag.
 * - With `below` the tag goes under the node's box, where no part of the diagram is drawn (Mara's pins under her
 *   computers); otherwise it sits on the box's top edge at its end, so a stack of parts keeps every tag readable.
 * - `kind` is a class modifier (`board-stage-tag--{kind}`) for the tag's look.
 * The tags are decorative for assistive technology: what they mark is said in words where the student acts.
 */
import { element } from './board-dom.mjs';

export function mountStageTags(ctx, { tags: tagsNow, className = '' }) {
  const layer = element('div', '', 'board-pin-tags ' + className);
  layer.setAttribute('aria-hidden', 'true');
  ctx.stage?.append(layer);

  function place() {
    layer.replaceChildren();
    const doc = ctx.studio.frameDocument();
    const frame = ctx.stage?.querySelector('iframe');
    if (!doc || !frame || ctx.cover?.shown()) return;
    const origin = frame.getBoundingClientRect();
    const stage = ctx.stage.getBoundingClientRect();
    for (const { node, text, kind, below = false } of tagsNow()) {
      const drawn = doc.querySelector(`[data-diagram-node="${node}"]`)?.getBoundingClientRect();
      if (!drawn?.width) continue;
      if (drawn.right < 0 || drawn.left > origin.width || drawn.bottom < 0 || drawn.bottom > origin.height) continue;
      const tag = element('span', text, 'board-pin-tag' + (kind ? ` board-stage-tag--${kind}` : ''));
      if (below) {
        tag.style.insetBlockStart = (origin.top - stage.top + drawn.bottom + 4) + 'px';
        tag.style.insetInlineStart = (origin.left - stage.left + drawn.left) + 'px';
      } else {
        tag.style.insetBlockStart = (origin.top - stage.top + drawn.top) + 'px';
        tag.style.insetInlineEnd = (stage.right - origin.left - drawn.right + 4) + 'px';
        tag.classList.add('board-stage-tag--on-part');
      }
      layer.append(tag);
    }
  }

  // The tags move with the diagram in the same frame: whatever the Studio draws anew (its camera's pan and zoom on the
  // viewport, a view opened, a part laid out again) is an attribute change in the frame's document, observed here and
  // answered before the frame paints. The stage's own size is observed too. A new frame document (the Studio mounted
  // again) is looked for every 600 ms.
  let watched = null;
  const drawing = new MutationObserver(place);
  const follow = () => {
    const doc = ctx.studio.frameDocument();
    if (!doc?.body || doc === watched) return;
    watched = doc;
    drawing.disconnect();
    drawing.observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['style', 'viewBox', 'class', 'hidden', 'transform'] });
    place();
  };
  const resizing = new ResizeObserver(place);
  if (ctx.stage) resizing.observe(ctx.stage);
  const timer = setInterval(follow, 600);
  follow();
  return { update: place, dispose: () => { clearInterval(timer); drawing.disconnect(); resizing.disconnect(); layer.remove(); } };
}

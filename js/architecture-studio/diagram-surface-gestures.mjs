const dragThreshold = 5;

/** Start a gesture on a control, while preserving its ordinary click until the pointer moves. */
export function createDiagramPointerDriver(document) {
  let current;
  let suppressClick = false;

  function matches(event) {
    return current?.id === event.pointerId;
  }

  function cancel() {
    const gesture = current;
    current = null;
    if (!gesture?.moved) return;
    suppressClick = true;
    gesture.cancel?.();
  }

  document.addEventListener('pointerdown', () => { suppressClick = false; }, true);
  document.addEventListener('pointermove', event => {
    if (!matches(event)) return;
    const gesture = current;
    if (!gesture.moved) {
      if (Math.hypot(event.clientX - gesture.start.x, event.clientY - gesture.start.y) < dragThreshold) return;
      gesture.moved = true;
      if (gesture.control.isConnected) gesture.control.setPointerCapture(event.pointerId);
      gesture.begin?.();
    }
    gesture.move(event);
  });
  document.addEventListener('pointerup', event => {
    if (!matches(event)) return;
    const gesture = current;
    current = null;
    if (!gesture.moved) return;
    suppressClick = true;
    gesture.finish(event);
  });
  document.addEventListener('pointercancel', event => {
    if (matches(event)) cancel();
  });
  document.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  function start(event, handlers) {
    if (!event.isPrimary || event.button !== 0) return;
    cancel();
    current = {
      ...handlers,
      id: event.pointerId,
      control: event.target,
      start: { x: event.clientX, y: event.clientY },
      moved: false,
    };
  }

  return { start, cancel, isDragging: () => Boolean(current?.moved) };
}

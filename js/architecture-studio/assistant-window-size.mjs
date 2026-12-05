/** Resize from the upper left while the lower-right corner stays anchored to the toolbar.
 * The workspace holds the user's preferred sizes for this tab. CSS constrains them to the
 * available room independently, so rotating a phone does not erase a chosen desktop size. */
export function mountAssistantWindowSize(root) {
  const workspace = root.querySelector('[data-studio-workspace]');
  const chat = workspace.querySelector('[data-assistant-chat]');
  const handle = chat.querySelector('[data-chat-resize]');
  const controls = chat.querySelector('[data-chat-size-controls]');
  const sliders = [...controls.querySelectorAll('[data-chat-dimension]')];
  const window = root.ownerDocument.defaultView;
  let drag;
  let dragged = false;

  function updateSliders() {
    if (chat.hidden || controls.hidden) return;
    const style = window.getComputedStyle(chat);
    const box = chat.getBoundingClientRect();
    for (const slider of sliders) {
      const axis = slider.dataset.chatDimension;
      slider.min = Math.ceil(parseFloat(style.getPropertyValue('min-' + axis)));
      slider.max = Math.max(Number(slider.min), Math.floor(parseFloat(style.getPropertyValue('max-' + axis))));
      slider.value = Math.round(box[axis]);
      slider.setAttribute('aria-valuetext', slider.value + ' pixels');
    }
  }

  function setSize(axis, pixels) {
    const style = window.getComputedStyle(chat);
    const min = parseFloat(style.getPropertyValue('min-' + axis));
    const max = parseFloat(style.getPropertyValue('max-' + axis));
    const clamped = Math.min(max, Math.max(min, pixels));
    workspace.style.setProperty('--chat-preferred-' + axis, Math.round(clamped) + 'px');
  }

  function setControls(open, focus = false) {
    controls.hidden = !open;
    handle.setAttribute('aria-expanded', String(open));
    updateSliders();
    if (focus) (open ? sliders[0] : handle).focus({ preventScroll: true });
  }

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const box = chat.getBoundingClientRect();
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, width: box.width, height: box.height };
    dragged = false;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.pointer) return;
    const dx = drag.x - event.clientX, dy = drag.y - event.clientY;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    if (!dragged) setControls(false);
    dragged = true;
    setSize('width', drag.width + dx);
    setSize('height', drag.height + dy);
  });
  handle.addEventListener('lostpointercapture', () => { drag = undefined; });
  handle.addEventListener('click', event => {
    if (!dragged || event.detail === 0) setControls(controls.hidden, true);
    dragged = false;
  });

  for (const slider of sliders) {
    slider.addEventListener('input', () => {
      setSize(slider.dataset.chatDimension, Number(slider.value));
      updateSliders();
    });
  }
  controls.querySelector('[data-chat-size-reset]').addEventListener('click', () => {
    for (const slider of sliders) workspace.style.removeProperty('--chat-preferred-' + slider.dataset.chatDimension);
    updateSliders();
  });
  controls.querySelector('[data-chat-size-done]').addEventListener('click', () => setControls(false, true));
  function dismissWithEscape(event) {
    if (controls.hidden || event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    setControls(false, true);
  }
  controls.addEventListener('keydown', dismissWithEscape);
  handle.addEventListener('keydown', dismissWithEscape);
  root.ownerDocument.addEventListener('pointerdown', event => {
    if (!controls.hidden && !controls.contains(event.target) && !handle.contains(event.target)) setControls(false);
  });
  new window.MutationObserver(() => {
    if (chat.hidden) setControls(false);
  }).observe(chat, { attributes: true, attributeFilter: ['hidden'] });
  const observer = new window.ResizeObserver(updateSliders);
  observer.observe(chat);
  observer.observe(workspace);
}

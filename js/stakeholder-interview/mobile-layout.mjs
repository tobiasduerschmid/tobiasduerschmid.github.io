// A rotated phone needs the same compact controls as a narrow one.
export function bindMobileLayout(part) {
  const compact = matchMedia('(max-width: 41em), (max-height: 32.99em)');
  const panel = part('compact-panel');
  function setPanel() {
    panel.open = !compact.matches;
  }
  compact.addEventListener('change', setPanel);
  setPanel();

  // Reserve the actual height of the bottom caption, including wrapping,
  // reader-selected text size, manual navigation and the device's safe area.
  const captions = part('stage-subtitles');
  const root = part('interview-workspace').parentElement;
  const briefing = part('opening-script')?.parentElement;
  const mobile = matchMedia('(max-width: 60.99em), (max-height: 32.99em)');
  let frame;
  function measure() {
    const height = captions.getBoundingClientRect().height;
    if (briefing) {
      if (briefing.scrollHeight > briefing.clientHeight) briefing.tabIndex = 0;
      else briefing.removeAttribute('tabindex');
    }
    root.style.setProperty('--interview-caption-height', height + 'px');
  }
  // A taller subtitle can resize the landscape scene. Finish the current
  // resize delivery before changing the space allocated to the scene.
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  });
  function observeLayout() {
    if (mobile.matches) {
      observer.observe(captions, {box:'border-box'});
      if (briefing) observer.observe(briefing);
    } else {
      observer.disconnect();
      cancelAnimationFrame(frame);
      briefing?.removeAttribute('tabindex');
      root.style.removeProperty('--interview-caption-height');
    }
  }
  mobile.addEventListener('change', observeLayout);
  observeLayout();
}

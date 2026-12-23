export function deviceHints() {
  return {
    mobile: matchMedia('(pointer: coarse), (max-width: 48em)').matches,
    memory: navigator.deviceMemory,
    saveData: navigator.connection?.saveData,
  };
}

export function constrainedDevice({ mobile, memory, saveData } = deviceHints()) {
  return Boolean(mobile || memory <= 4 || saveData);
}

export function filmLimit(hints = deviceHints()) {
  if (hints.memory <= 2 || hints.saveData) return 1280;
  return constrainedDevice(hints) ? 1920 : 4096;
}

// The gate is wider than the visible screen in portrait. Bound the full
// 16:9 target, including its depth and multisample attachments, before
// scaling any individual shader pass. Floor limits to whole film pixels.
export function renderBudget({ texture, buffer, viewport, mobile, memory, saveData, fixedWidth }) {
  const constrained = !fixedWidth && constrainedDevice({mobile, memory, saveData});
  const ceiling = fixedWidth || filmLimit({mobile,memory,saveData});
  const available = Math.min(ceiling, texture, buffer, viewport[0], viewport[1] * 16 / 9);
  const width = Math.floor(available / 16) * 16;
  if (width < 640 || fixedWidth && width !== fixedWidth) throw new Error('Unsupported render target');
  return {
    width,
    texture: Math.min(texture, fixedWidth ? 8192 : constrained ? 2048 : 4096),
    // What the graphics card can hold at most, for the few pictures that need it.
    card: texture,
    constrained,
  };
}

export function filmWidth(budget, width, height, density) {
  const physical = Math.max(width, height * 16 / 9) * density;
  return Math.min(budget.width, Math.max(640, 16 * Math.ceil(physical / 16)));
}

// Observe the browser before skipping idle frames. A 33 ms draw interval
// can be a perfect 30 Hz frame, a quiet bridge, or a missed film frame.
export function lightingScale() {
  const shots = new Map();
  let previous, quick = 0;
  function refresh(now) {
    const interval = now - previous;
    previous = now;
    // A tab can wake on a slower panel or in a battery-saving mode.
    if (interval > 500) quick = 0;
    if (quick >= 4) return;
    quick = interval > 0 && interval < 21 ? quick+1 : 0;
  }
  function sample(scene, elapsed, cadence) {
    if (!shots.has(scene)) shots.set(scene, { scale: 1, late: 0, steady: 0 });
    const shot = shots.get(scene);
    // Ignore camera changes, asset loads and time spent in a background tab.
    if (!(elapsed > 0 && elapsed < 200)) return shot.scale;
    const period = Math.max(quick >= 4 ? 1000/60 : 1000/30, cadence);
    // Alternating one good and one missed frame is still sustained
    // overload. Ignore isolated misses and restore detail more slowly.
    shot.late = Math.max(0, shot.late + (elapsed > period + 6 ? 1 : -.35));
    shot.steady = Math.max(0, shot.steady + (elapsed < period + 2 ? elapsed : -3*period));
    if (shot.late >= 8 || shot.steady >= 1000) {
      const step = shot.late >= 8 ? -.18 : .12;
      shot.scale = Math.min(1, Math.max(.32, shot.scale + step));
      shot.late = shot.steady = 0;
    }
    return shot.scale;
  }
  sample.refresh = refresh;
  return sample;
}

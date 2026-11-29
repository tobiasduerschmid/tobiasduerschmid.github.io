function reducedMotion() {
  return document.documentElement.classList.contains('prm-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function loadStill(image, source) {
  // Finish this request before assigning the fallback. Firefox can reject decode()
  // while the failed request still has a pending error event.
  const loaded = await new Promise(resolve => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = source;
  });
  image.onload = image.onerror = null;
  if (loaded) {
    // A successfully loaded SVG can still be displayed if the browser cannot predecode it.
    await image.decode().catch(() => {});
  }
  return loaded;
}

async function preparePainting(camera, image) {
  if (await loadStill(image, image.dataset.openingSrc ?? image.src)) return;
  // The motion is traced on the painting. The separately drawn fallback has its own composition.
  camera.querySelector('template[data-scenery-layer]')?.remove();
  const fallback = image.dataset.openingFallback;
  if (!fallback || !await loadStill(image, fallback)) image.remove();
}

/** Keep one complete shot on screen while the next painting decodes. */
export function createOpeningArt(scene, shots, showScenery) {
  let revision = 0;
  let dissolve;

  function clear() {
    revision++;
    dissolve?.cancel();
    scene.replaceChildren();
  }

  function present(content, camera) {
    dissolve?.cancel();
    scene.querySelector('.interview-opening__outgoing')?.remove();
    const previous = scene.querySelector('.interview-opening__camera');
    const last = previous?.querySelector('.interview-opening__set');
    const next = camera?.querySelector('.interview-opening__set');
    if (!last || !next || last.currentSrc === next.currentSrc || !scene.classList.contains('is-moving') || reducedMotion()) {
      scene.replaceChildren(content);
      showScenery(scene);
      return;
    }

    // Keep the outgoing atmosphere in its own camera until the dissolve completes.
    const transform = getComputedStyle(previous).transform;
    previous.className = 'interview-opening__outgoing';
    previous.style.transform = transform;
    last.classList.remove('interview-opening__set');
    scene.append(content);
    dissolve = previous.animate([{opacity:1}, {opacity:0}], {duration:420, easing:'ease-in-out', fill:'forwards'});
    dissolve.finished.then(() => {
      previous.remove();
      if (scene.contains(camera)) showScenery(scene);
    }, () => { /* A later cut or the interview handoff has already replaced this shot. */ });
  }

  async function show(beat) {
    const request = ++revision;
    // Import into the active document so the image can decode without exposing a partial frame.
    const content = scene.ownerDocument.importNode(shots.get(beat.id).content, true);
    const image = content.querySelector('.interview-opening__set');
    const camera = content.querySelector('.interview-opening__camera');
    if (camera) {
      if (!scene.firstElementChild) showScenery(scene);
      const [x, y] = beat.focus ?? [50, 50];
      camera.style.setProperty('--opening-focus', `${x}% ${y}%`);
      await preparePainting(camera, image);
    } else if (image?.dataset.openingSrc) {
      image.src = image.dataset.openingSrc;
    }
    if (request === revision) present(content, camera);
  }

  return { show, clear };
}

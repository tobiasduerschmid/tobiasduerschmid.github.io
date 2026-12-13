import {loadSceneImage, loadSettingImages, withArtworkTimeout} from './scene-image.mjs';

function reducedMotion() {
  return document.documentElement.classList.contains('prm-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function preparePainting(camera, beat, priority) {
  const [x, y] = beat.focus ?? [50, 50];
  camera.style.setProperty('--scenery-x', `${x}%`);
  camera.style.setProperty('--scenery-y', `${y}%`);
  camera.style.setProperty('--focus-y', y);
  if (beat.move) camera.dataset.move = beat.move;

  const image = camera.querySelector('.interview-opening__set');
  image.fetchPriority = priority;
  // Reserve the last two seconds of the artwork budget for the smaller vector fallback.
  if (await loadSceneImage(image, image.dataset.openingSrc ?? image.src, 6000)) return;
  // A skip or replay can cancel the load. Only a genuine failure needs the fallback.
  if (!image.hasAttribute('src')) return;
  // The motion is traced on the painting. The separately drawn fallback has its own composition.
  camera.querySelector('template[data-scenery-layer]')?.remove();
  const fallback = image.dataset.openingFallback;
  if (!fallback || !await loadSceneImage(image, fallback, 2000)) image.remove();
}

/** Keep one complete shot on screen while the next painting decodes. */
export function createOpeningArt(scene, shots, showScenery) {
  let revision = 0;
  let dissolve;
  let pending;
  const motion = new MutationObserver(() => {
    if (!scene.classList.contains('is-moving')) endDissolve();
  });
  const cameraSize = new ResizeObserver(([entry]) => {
    const image = entry.target;
    const width = entry.contentRect.width * window.devicePixelRatio;
    const height = entry.contentRect.height * window.devicePixelRatio;
    if (!width || !height) return;
    // With object-fit: cover, the first dimension to exhaust its source pixels limits the zoom.
    const nativeScale = Math.min(image.naturalWidth / width, image.naturalHeight / height);
    image.parentElement?.style.setProperty('--opening-native-scale', nativeScale);
  });

  function clear() {
    revision++;
    discardPending();
    cameraSize.disconnect();
    endDissolve();
    scene.replaceChildren();
    delete scene.dataset.loading;
  }

  function endDissolve() {
    motion.disconnect();
    dissolve?.cancel();
    dissolve = undefined;
    scene.querySelector('.interview-opening__outgoing')?.remove();
  }

  async function present({content, camera}) {
    const previous = scene.querySelector('.interview-opening__camera');
    const last = previous?.querySelector('.interview-opening__set');
    const next = camera?.querySelector('.interview-opening__set');
    cameraSize.disconnect();
    if (next?.currentSrc && new URL(next.currentSrc).pathname.endsWith('.webp')) {
      // The pan margin sizes the image itself. Set it before observing that size.
      camera.style.setProperty('--opening-native-height', next.naturalHeight / window.devicePixelRatio + 'px');
      const box = 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype ? 'device-pixel-content-box' : 'content-box';
      cameraSize.observe(next, {box});
    }
    if (!last || !next || last.currentSrc === next.currentSrc || !scene.classList.contains('is-moving') || reducedMotion()) {
      scene.replaceChildren(content);
      void showScenery(scene);
      return;
    }
    await dissolveFrom(previous, last, content);
  }

  async function dissolveFrom(previous, last, content) {
    // Keep the outgoing atmosphere in its own camera until the dissolve completes.
    const {transform, translate} = getComputedStyle(previous);
    previous.className = 'interview-opening__outgoing';
    previous.style.transform = transform;
    previous.style.translate = translate;
    last.classList.remove('interview-opening__set');
    previous.querySelector('template[data-scenery-layer]')?.remove();
    scene.append(content);
    // The incoming motion loads beneath the outgoing shot, so the dissolve uncovers a complete picture.
    motion.observe(scene, {attributes:true, attributeFilter:['class']});
    await withArtworkTimeout(showScenery(scene, {keepPrevious:true}), 1200);
    if (!scene.contains(previous)) return;
    dissolve = previous.animate([{opacity:1}, {opacity:0}], {duration:420, easing:'ease-in-out', fill:'forwards'});
    await dissolve.finished.then(endDissolve, () => { /* A later cut or pause ended this dissolve. */ });
  }

  function discardPending() {
    if (!pending) return;
    for (const image of pending.content.querySelectorAll('img')) image.removeAttribute('src');
    pending = undefined;
  }

  function prepare(beat, priority) {
    if (pending?.beat === beat) return pending;
    discardPending();
    // Import into the active document so the image can decode without exposing a partial frame.
    const content = scene.ownerDocument.importNode(shots.get(beat.id).content, true);
    const camera = content.querySelector('.interview-opening__camera');
    const ready = camera ? preparePainting(camera, beat, priority) : loadSettingImages(content, priority);
    pending = {beat, content, camera, ready};
    return pending;
  }

  async function show(beat, nextBeat) {
    const request = ++revision;
    endDissolve();
    if (!scene.firstElementChild) {
      scene.dataset.loading = '';
      void showScenery(scene);
    }
    const shot = prepare(beat, 'high');
    await shot.ready;
    if (request !== revision) return;
    pending = undefined;
    delete scene.dataset.loading;
    await present(shot);
    // Each decoded 4K picture costs about 32 MiB. Warm just the next one after the outgoing shot leaves.
    if (request === revision && nextBeat && !navigator.connection?.saveData) prepare(nextBeat, 'low');
  }

  return { show, clear };
}

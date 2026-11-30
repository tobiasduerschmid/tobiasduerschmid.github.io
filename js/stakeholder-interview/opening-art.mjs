import {loadSceneImage, loadSettingImages} from './scene-image.mjs';

function reducedMotion() {
  return document.documentElement.classList.contains('prm-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function preparePainting(camera, image) {
  if (await loadSceneImage(image, image.dataset.openingSrc ?? image.src)) return;
  // The motion is traced on the painting. The separately drawn fallback has its own composition.
  camera.querySelector('template[data-scenery-layer]')?.remove();
  const fallback = image.dataset.openingFallback;
  if (!fallback || !await loadSceneImage(image, fallback)) image.remove();
}

/** Keep one complete shot on screen while the next painting decodes. */
export function createOpeningArt(scene, shots, showScenery) {
  let revision = 0;
  let dissolve;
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
    cameraSize.disconnect();
    dissolve?.cancel();
    scene.replaceChildren();
  }

  function present(content, camera) {
    dissolve?.cancel();
    scene.querySelector('.interview-opening__outgoing')?.remove();
    const previous = scene.querySelector('.interview-opening__camera');
    const last = previous?.querySelector('.interview-opening__set');
    const next = camera?.querySelector('.interview-opening__set');
    cameraSize.disconnect();
    if (next?.currentSrc && new URL(next.currentSrc).pathname.endsWith('.webp')) {
      const box = 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype ? 'device-pixel-content-box' : 'content-box';
      cameraSize.observe(next, {box});
    }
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
      camera.style.setProperty('--scenery-x', `${x}%`);
      camera.style.setProperty('--scenery-y', `${y}%`);
      await preparePainting(camera, image);
    } else {
      await loadSettingImages(content, 'auto');
    }
    if (request === revision) present(content, camera);
  }

  return { show, clear };
}

import {loadSceneImage, loadSettingImages} from './scene-image.mjs';

function reducedMotion() {
  return document.documentElement.classList.contains('prm-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function preparePainting(camera, image) {
  // Fetched now, decoded when its turn is near: five decoded 4K paintings would not fit a phone's memory.
  if (await loadSceneImage(image, image.dataset.openingSrc ?? image.src, {decode:false})) return;
  // The motion is traced on the painting. The separately drawn fallback has its own composition.
  camera.querySelector('template[data-scenery-layer]')?.remove();
  const fallback = image.dataset.openingFallback;
  if (!fallback || !await loadSceneImage(image, fallback)) image.remove();
}

// A moving layer that is slow to arrive must not hold a finished painting back for long.
function soon(painted) {
  return Promise.race([painted, new Promise(resolve => setTimeout(resolve, 1200))]);
}

/** Keep one complete shot on screen while the next painting decodes. */
export function createOpeningArt(scene, shots, showScenery) {
  let revision = 0;
  let dissolve;
  // Shots fetched ahead of their turn, each used once, and the order they play in.
  const prepared = new Map();
  let order = [];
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
    // Paintings that were never shown are released with the briefing.
    prepared.clear();
  }

  async function present(content, camera) {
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
      // Reveal the painting and its moving layer in the same frame.
      camera?.classList.add('is-arriving');
      await soon(showScenery(scene));
      camera?.classList.remove('is-arriving');
      return;
    }

    // Keep the outgoing atmosphere in its own camera until the dissolve completes.
    const {transform, translate} = getComputedStyle(previous);
    previous.className = 'interview-opening__outgoing';
    previous.style.transform = transform;
    previous.style.translate = translate;
    last.classList.remove('interview-opening__set');
    previous.querySelector('template[data-scenery-layer]')?.remove();
    scene.append(content);
    // The incoming motion loads beneath the outgoing shot, so the dissolve uncovers a complete picture.
    const shot = revision;
    await soon(showScenery(scene, {keepPrevious:true}));
    if (shot !== revision || !scene.contains(previous)) return;
    dissolve = previous.animate([{opacity:1}, {opacity:0}], {duration:420, easing:'ease-in-out', fill:'forwards'});
    dissolve.finished.then(() => previous.remove(), () => { /* A later cut or the interview handoff has already replaced this shot. */ });
  }

  function prepare(beat) {
    if (!prepared.has(beat.id)) prepared.set(beat.id, build(beat));
    return prepared.get(beat.id);
  }

  /** Start loading every shot now, so a change of scene never waits for the network. */
  function preload(beats) {
    order = beats;
    for (const beat of beats) void prepare(beat);
  }

  // Decode a painting off screen, so that it appears whole. Only the one showing and the one after
  // it are ever decoded at once.
  async function decoded(beat) {
    const shot = await prepare(beat);
    await shot.content.querySelector('img.interview-opening__set')?.decode?.()?.catch(() => { /* It decodes when painted. */ });
    return shot;
  }

  async function build(beat) {
    // Import into the active document so the image can decode without exposing a partial frame.
    const content = scene.ownerDocument.importNode(shots.get(beat.id).content, true);
    const image = content.querySelector('.interview-opening__set');
    const camera = content.querySelector('.interview-opening__camera');
    if (camera) {
      const [x, y] = beat.focus ?? [50, 50];
      camera.style.setProperty('--scenery-x', `${x}%`);
      camera.style.setProperty('--scenery-y', `${y}%`);
      camera.style.setProperty('--focus-y', y);
      if (beat.move) camera.dataset.move = beat.move;
      await preparePainting(camera, image);
    } else {
      await loadSettingImages(content, 'auto');
    }
    return {content, camera};
  }

  async function show(beat) {
    const request = ++revision;
    if (!scene.firstElementChild) {
      scene.dataset.loading = '';
      showScenery(scene);
    }
    const {content, camera} = await decoded(beat);
    if (request !== revision) return;
    prepared.delete(beat.id);
    await present(content, camera);
    delete scene.dataset.loading;
    const next = order[order.findIndex(({id}) => id === beat.id) + 1];
    if (next && order.includes(beat)) void decoded(next);
  }

  return { show, preload, clear };
}

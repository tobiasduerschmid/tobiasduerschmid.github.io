// An unresponsive asset server must not indefinitely lock out a text conversation. Where nothing waits for the
// picture, pass Infinity: a slow line or a busy computer is no failure.
export async function withArtworkTimeout(loading, milliseconds = 8000) {
  if (milliseconds === Infinity) return loading;
  let timer;
  const deadline = new Promise(resolve => { timer = setTimeout(resolve, milliseconds); });
  try {
    return await Promise.race([loading, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Load and decode the actual image node before inserting it. */
export async function loadSceneImage(image, source, milliseconds) {
  const loaded = await withArtworkTimeout(new Promise(resolve => {
    image.onload = () => {
      // Some browsers reject decode() for a drawable SVG.
      if (!image.decode) return resolve(true);
      image.decode().then(() => resolve(true), () => resolve(image.complete && image.naturalWidth > 0));
    };
    image.onerror = () => resolve(false);
    image.src = source;
  }), milliseconds);
  image.onload = image.onerror = null;
  return Boolean(loaded);
}

/** Only a complete, registered pair can carry motion or be cached for a return visit. */
export async function loadSettingImages(fragment, priority) {
  const images = Array.from(fragment.querySelectorAll('img[data-stage-src]'));
  const loaded = await Promise.all(images.map(image => {
    image.fetchPriority = priority;
    return loadSceneImage(image, image.dataset.stageSrc, 6000);
  }));
  if (loaded.every(Boolean)) return true;
  fragment.querySelector('template[data-scenery-layer]')?.remove();
  const still = fragment.querySelector('[data-stage-fallback]');
  for (const image of images) {
    if (image !== still) image.remove();
  }
  if (still?.hasAttribute('src')) {
    still.removeAttribute('data-scenery-art');
    if (!await loadSceneImage(still, still.dataset.stageFallback, 2000)) still.remove();
  }
  return false;
}

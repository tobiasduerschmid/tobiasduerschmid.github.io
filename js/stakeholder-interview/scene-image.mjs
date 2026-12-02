/**
 * Load a scene image before inserting it and, where supported, decode it too. A picture fetched
 * well ahead of its turn can skip the decoding (`decode: false`): the file is small, and its
 * decoded pixels are not.
 */
export async function loadSceneImage(image, source, { decode = true } = {}) {
  const loaded = await new Promise(resolve => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = source;
  });
  image.onload = image.onerror = null;
  if (!loaded || !decode || !image.decode) return loaded;
  return image.decode().then(() => true, () => false);
}

/** Prepare the actual image nodes that will be painted, including any terrain behind the vector set. */
export async function loadSettingImages(fragment, priority) {
  const images = Array.from(fragment.querySelectorAll('img[data-stage-src]'));
  const loaded = await Promise.all(images.map(image => {
    image.fetchPriority = priority;
    return loadSceneImage(image, image.dataset.stageSrc);
  }));
  if (loaded.every(Boolean)) return true;
  for (const image of images) image.remove();
  fragment.querySelector('template[data-scenery-layer]')?.remove();
  return false;
}

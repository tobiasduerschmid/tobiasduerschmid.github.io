/** Load and, where supported, decode a scene image before inserting it. */
export async function loadSceneImage(image, source) {
  const loaded = await new Promise(resolve => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = source;
  });
  image.onload = image.onerror = null;
  // A successfully loaded SVG can still be displayed if decoding is unsupported.
  if (loaded) await image.decode().catch(() => {});
  return loaded;
}

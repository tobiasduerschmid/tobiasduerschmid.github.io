// While the camera still loads, a painted still of the shot stands in for it.
// The stylesheet names one for every shot. A page that merely switches to it
// shows nothing until it has arrived, so load it first and then change.
const named = /url\(\s*['"]?(.+?)['"]?\s*\)/;

/** `arrived` is called whenever a still has come in. */
export function createStandIn(stage, arrived) {
  const pictures = new Map();
  let shown;

  function wanted() {
    const file = getComputedStyle(stage).getPropertyValue('--shot').match(named)?.[1];
    // Some browsers resolve the address and others leave it as the stylesheet has it.
    return file && new URL(file, new URL('../../css/', import.meta.url)).href;
  }

  function fetch(url) {
    if (pictures.has(url)) return pictures.get(url);
    const picture = { ready:false };
    pictures.set(url, picture);
    const image = new Image();
    image.fetchPriority = 'high';
    image.src = url;
    image.decode().then(() => {
      picture.image = image;
      picture.ready = true;
      arrived();
    }).catch(() => {
      // Ask for it again, but not on every frame.
      setTimeout(() => pictures.delete(url), 2000);
    });
    return picture;
  }

  return {
    /** Asks for a still that will be needed. */
    fetch,
    /** Whether the still of the present shot has arrived. Asks for it if nobody has yet. */
    ready() {
      const url = wanted();
      return !!url && fetch(url).ready;
    },
    /** The still that arrived last for this shot as a canvas, or undefined if it is `shown` already. */
    take() {
      const url = wanted();
      const { image } = pictures.get(url) ?? {};
      if (!image || shown?.isConnected && shown.dataset.still === url) return;
      const still = document.createElement('canvas');
      still.width = image.naturalWidth;
      still.height = image.naturalHeight;
      still.dataset.still = url;
      const context = still.getContext('2d', { alpha:false });
      if (!context) return;
      context.drawImage(image, 0, 0);
      shown = still;
      return still;
    },
  };
}

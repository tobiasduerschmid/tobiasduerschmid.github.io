// Without motion the stylesheet names one still for every moment of the film, in
// --shot. A page that merely switches to it shows black until it has arrived
// and is decoded. So keep the last still on the stage until the next is ready.
const named = /url\(\s*['"]?(.+?)['"]?\s*\)/;

export function createStillStage(stage) {
  const pictures = new Map();
  let shown;

  function wanted() {
    const file = getComputedStyle(stage).getPropertyValue('--shot').match(named)?.[1];
    // Some browsers resolve the address and others leave it as the stylesheet has it.
    return file && new URL(file, new URL('../../css/', import.meta.url)).href;
  }

  function fetch(url) {
    if (!pictures.has(url)) {
      const image = new Image();
      image.src = url;
      pictures.set(url, image.decode().then(() => image).catch(() => {
        // Let it be asked for again. Until then the last still is better than none.
        pictures.delete(url);
        return new Promise(resolve => setTimeout(resolve, 2000)).then(() => fetch(url));
      }));
    }
    return pictures.get(url);
  }

  return {
    /** Asks for a still that will be needed. */
    fetch,
    /** Call this in the same task as a change of the scene, before the page is painted. */
    update() {
      stage.style.removeProperty('--shot');
      const url = wanted();
      if (!url || url === shown) return;
      if (shown) stage.style.setProperty('--shot', `url("${shown}")`);
      else shown = url;
      fetch(url).then(() => {
        if (shown === undefined) return;
        stage.style.removeProperty('--shot');
        if (wanted() === url) shown = url;
        else stage.style.setProperty('--shot', `url("${shown}")`);
      });
    },
    /** The moving film needs none of this. */
    release() {
      shown = undefined;
      stage.style.removeProperty('--shot');
    },
  };
}

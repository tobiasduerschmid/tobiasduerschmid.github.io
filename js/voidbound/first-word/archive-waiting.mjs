// How far the scene in the archive is loaded, as a bar over the picture that stands meanwhile. The player says in words that it is loading, also to a screen reader, so this is only for the eyes.
export function createWaiting(host) {
  const bar = Object.assign(document.createElement('progress'), { className:'film-loading', max:1, value:0, hidden:true });
  host.append(bar);
  return {
    /** SHARE of the work that is done, 0 to 1. */
    tell(share) { bar.value = share; },
    show(shown) { bar.hidden = !shown; },
    dispose() { bar.remove(); },
  };
}

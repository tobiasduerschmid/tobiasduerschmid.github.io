/**
 * The camera of a shot, for a picture that draws the move itself. Browsers slide a box from one whole screen pixel to
 * the next, which looks shaky when the move is slow; a picture can be drawn anywhere in between. The move is the one
 * that the opening's stylesheet describes, on the same clock, so it can take over from the still at any moment.
 */

/** `ease-in-out`: how far a move has come after this share of its time. */
export function eased(share) {
  // The curve is cubic-bezier(.42, 0, .58, 1). Find the point of the curve that belongs to this time.
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) {
    const at = (low + high) / 2, rest = 1 - at;
    if (3 * rest * rest * at * .42 + 3 * rest * at * at * .58 + at ** 3 < share) low = at; else high = at;
  }
  return low * low * (3 - 2 * low);
}

const between = (from, to, share) => from + (to - from) * share;
const clamp = (value, least, most) => Math.max(least, Math.min(value, most));

/** Reads the camera's move from its element. `pose()` tells the zoom, its centre, and the shift in CSS pixels. */
export function createCamera(element) {
  const animations = new Map(element.getAnimations?.().map(animation => [animation.animationName, animation]));
  const style = getComputedStyle(element);
  const read = name => parseFloat(style.getPropertyValue(name));
  const share = name => eased(animations.get(name)?.effect.getComputedTiming().progress ?? 0);
  const [centreX, centreY] = [read('--scenery-x') / 100, read('--scenery-y') / 100];
  const focus = parseFloat(style.getPropertyValue('--focus-y') || 50);
  const move = {
    pan: [read('--pan-from'), read('--pan-to')].map(place => Number.isNaN(place) ? focus : place),
    zoom: [read('--zoom-from') || 1, read('--zoom-to') || 1],
  };
  let last = {zoom: 1, x: 0, y: 0, centreX, centreY};

  return {
    pose() {
      // Without its animations the shot is fading out, or motion is off: the camera stays where it is.
      if (!element.isConnected || !element.matches('.interview-opening__camera') || !animations.size) return last;
      const stage = element.parentElement;
      const largest = parseFloat(element.style.getPropertyValue('--opening-native-scale')) || Infinity;
      const zoom = between(...move.zoom.map(value => clamp(value, 1, Math.max(1, largest))), share('opening-camera-zoom'));
      const pan = between(...move.pan, share('opening-camera-pan'));
      last = {
        zoom, centreX, centreY,
        x: (element.clientWidth - stage.clientWidth) * (50 - pan) / 100,
        y: (element.clientHeight - stage.clientHeight) * (focus - pan) / 100,
      };
      return last;
    },
  };
}

/** The view of a picture `width` by `height` CSS pixels large as this camera sees it. */
export function throughCamera([scaleX, scaleY, left, top], {zoom, centreX, centreY, x, y}, width, height) {
  return [
    scaleX * zoom, scaleY * zoom,
    zoom * (left + 1) - 1 + 2 * ((1 - zoom) * centreX + x / width),
    1 - zoom * (1 - top) - 2 * ((1 - zoom) * centreY + y / height),
  ];
}

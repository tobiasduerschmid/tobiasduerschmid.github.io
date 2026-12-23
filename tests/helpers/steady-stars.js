// Follows single stars through consecutive pictures and tells how much the
// light of each changes. A star is a small bright spot with dark sky around it.

/** Runs in the page. `paint(i)` draws picture I and returns its canvas. */
function installStarTracker() {
  const linear = Float64Array.from({ length: 256 }, (_, v) => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  const mean = list => list.reduce((a, b) => a+b, 0)/list.length;
  const reach = 7;

  // The light of the spot above the sky around it, and its middle.
  function measure(at, x, y) {
    const around = [], inner = [];
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const away = Math.hypot(i, j);
      if (away > 5.5 && away <= reach) around.push(at(x+i, y+j));
      else if (away <= 5) inner.push([i, j]);
    }
    const sky = around.sort((a, b) => a-b)[around.length >> 1];
    let light = 0, mx = 0, my = 0;
    for (const [i, j] of inner) {
      const v = at(x+i, y+j)-sky;
      light += v; mx += v*i; my += v*j;
    }
    return { light, x: x+mx/light, y: y+my/light };
  }

  /**
   * One entry for each star that stays in the box: `light` is the mean change
   * of its light from picture to picture, as a share, `peak` the same for its
   * brightest pixel, `uneven` how far its steps differ, in pixels.
   */
  window.followStars = async (pictures, [left, top, width, height], paint, faintest = .012) => {
    const frames = [];
    for (let f = 0; f < pictures; f++) {
      const { data } = (await paint(f)).getContext('2d').getImageData(left, top, width, height);
      frames.push(Float32Array.from({ length: width*height }, (_, i) =>
        .2126*linear[data[4*i]]+.7152*linear[data[4*i+1]]+.0722*linear[data[4*i+2]]));
    }
    const reader = frame => (x, y) => frame[y*width+x];
    const brightest = (at, x, y, r) => {
      let best = [x, y, -1];
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const v = at(x+i, y+j);
        if (v > best[2]) best = [x+i, y+j, v];
      }
      return best;
    };
    // Slow changes are part of the scene. A flicker is what remains.
    const flicker = list => Math.sqrt(mean(list.map((v, i) =>
      (v/mean(list.slice(Math.max(0, i-4), i+5))-1)**2)));
    const stars = [], first = reader(frames[0]), edge = 16;
    for (let y = edge; y < height-edge; y++) for (let x = edge; x < width-edge; x++) {
      if (first(x, y) < faintest) continue;
      const [bx, by] = brightest(first, x, y, 9);
      if (bx !== x || by !== y) continue;
      let spot = [x, y];
      const light = [], peak = [], path = [];
      for (const frame of frames) {
        const at = reader(frame), [nx, ny, v] = brightest(at, spot[0], spot[1], 2);
        if (nx < edge || ny < edge || nx >= width-edge || ny >= height-edge) break;
        spot = [nx, ny];
        const seen = measure(at, nx, ny);
        light.push(seen.light); peak.push(v); path.push(seen);
      }
      if (path.length < pictures) continue;
      const steps = path.slice(1).map((p, i) => [p.x-path[i].x, p.y-path[i].y]);
      const move = [mean(steps.map(s => s[0])), mean(steps.map(s => s[1]))];
      stars.push({ light: flicker(light), peak: flicker(peak), move,
        uneven: Math.sqrt(mean(steps.map(s => (s[0]-move[0])**2+(s[1]-move[1])**2))) });
    }
    return stars;
  };
}

/** The value of KEY below which SHARE of the stars lie. */
function quantile(stars, key, share) {
  const values = stars.map(star => star[key]).sort((a, b) => a-b);
  return values[Math.floor(share*(values.length-1))];
}

module.exports = { installStarTracker, quantile };

// Finds the general flashes of WCAG 2.3.1 in moving pictures: more than three
// times in a second an area of more than a quarter of a 10° field turns bright
// and dark again as one. It uses the grid, the field and the limits of
// scripts/video-tools/check-flashes.swift. That screen counts every spot for
// itself, so type that glides past a spot counts there as well. Here an area
// counts, and only by what swings the same way at the same time.

/** Runs in the page. `paint(time)` draws a moment and returns the canvas or image with it. */
function installAreaFlashScreen() {
  const [cols, rows, fieldCols, fieldRows, fps] = [480, 270, 160, 120, 60];
  // Three pictures. The parts of a large area do not all reach the limit in one.
  const together = 3, share = .25, step = 8, block = 40;
  const cells = cols * rows;
  const linear = Float32Array.from({ length: 256 }, (_, v) => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  const fields = [];
  for (let y = 0; y + fieldRows <= rows; y += step) for (let x = 0; x + fieldCols <= cols; x += step) fields.push([x, y]);

  // The share of each field that lately turned brighter as one, and darker. A
  // block in which as much turns the one way as the other has not changed as
  // one: type glides through it. Blocks are 2.5° wide.
  function areas([down, up], now) {
    const row = cols + 1, sums = new Int32Array(row * (rows + 1));
    for (let y = 0; y < rows; y++) for (let x = 0, line = 0; x < cols; x++) {
      const c = y * cols + x;
      line += (up[c] > now - together) - (down[c] > now - together);
      sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + line;
    }
    return fields.map(([left, top]) => {
      const shares = [0, 0];
      for (let y = top; y < top + fieldRows; y += block) for (let x = left; x < left + fieldCols; x += block) {
        const net = sums[(y + block) * row + x + block] - sums[y * row + x + block] - sums[(y + block) * row + x] + sums[y * row + x];
        shares[net > 0 ? 1 : 0] += Math.abs(net) / (fieldCols * fieldRows);
      }
      return shares;
    });
  }

  /**
   * `flashes`: the most pairs of opposite swings of a common area in a second.
   * `area`: the largest common area, as a share of a field.
   */
  window.areaFlashes = async (from, to, paint) => {
    const small = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
    const pen = small.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    // Brightness, and in and out of saturated red. Each has a way up and one down.
    const channels = [0, 1].map(() => ({ swung: [0, 1].map(() => new Int32Array(cells).fill(-1000)), fields: fields.map(() => ({ way: -1, turns: [] })) }));
    const low = new Float32Array(cells), high = new Float32Array(cells), way = new Int8Array(cells), wasRed = new Uint8Array(cells);
    let area = 0, at = 0, turns = 0;
    for (let f = 0; f <= (to - from) * fps; f++) {
      pen.drawImage(await paint(from + f / fps), 0, 0, cols, rows);
      const { data } = pen.getImageData(0, 0, cols, rows);
      const [light, redness] = channels;
      for (let c = 0; c < cells; c++) {
        const r = data[4 * c], g = data[4 * c + 1], b = data[4 * c + 2];
        const v = .2126 * linear[r] + .7152 * linear[g] + .0722 * linear[b];
        const red = r > 60 && r * 5 >= (r + g + b) * 4 ? 1 : 0;
        if (!f) { low[c] = high[c] = v; wasRed[c] = red; continue; }
        low[c] = Math.min(low[c], v);
        high[c] = Math.max(high[c], v);
        const rises = way[c] <= 0 && v - low[c] >= .1 && low[c] < .8;
        const falls = !rises && way[c] >= 0 && high[c] - v >= .1 && v < .8;
        if (rises || falls) { way[c] = rises ? 1 : -1; low[c] = high[c] = v; light.swung[rises ? 1 : 0][c] = f; }
        if (red !== wasRed[c]) redness.swung[red][c] = f;
        wasRed[c] = red;
      }
      for (const channel of channels) areas(channel.swung, f).forEach((shares, i) => shares.forEach((part, up) => {
        if (part > area) [area, at] = [part, from + f / fps];
        const field = channel.fields[i];
        if (part <= share || field.way === up) return;
        field.way = up;
        field.turns = [...field.turns.filter(turn => turn > f - fps), f];
        turns = Math.max(turns, field.turns.length);
      }));
    }
    return { flashes: turns / 2, area, at };
  };
}

/** WCAG allows three flashes in a second. */
const flashesAllowed = 3;

module.exports = { installAreaFlashScreen, flashesAllowed };

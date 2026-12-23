// Screens moving pictures for flashes with the grid, the 10° field and the
// definitions of scripts/video-tools/check-flashes.swift, at the 60 pictures
// a second a viewer gets. The checker rejects a quarter of the field. Larger
// pictures than the test draws flash a little more, so keep a margin.
const flashLimit = .15;

/** Runs in the page. `paint(time)` draws a moment and returns the canvas or image with it. */
function installFlashScreen() {
  const [cols, rows, fieldCols, fieldRows, fps] = [480, 270, 160, 120, 60];
  const cells = cols*rows;
  const linear = Float32Array.from({ length: 256 }, (_, v) =>
    v <= 10 ? v/3294.6 : ((v/255+.055)/1.055)**2.4);

  // Cells with more than three flashes in a second, in the fullest field.
  function fullest(turns) {
    const row = cols+1, sums = new Int32Array(row*(rows+1));
    for (let y = 0; y < rows; y++) for (let x = 0, line = 0; x < cols; x++) {
      line += turns[y*cols+x] > 6 ? 1 : 0;
      sums[(y+1)*row+x+1] = sums[y*row+x+1]+line;
    }
    let most = 0;
    for (let y = fieldRows; y <= rows; y += 2) for (let x = fieldCols; x <= cols; x += 2) {
      most = Math.max(most, sums[y*row+x]-sums[(y-fieldRows)*row+x]
        -sums[y*row+x-fieldCols]+sums[(y-fieldRows)*row+x-fieldCols]);
    }
    return most/(fieldCols*fieldRows);
  }

  window.busiestFlashingField = async (from, to, paint) => {
    const small = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
    const pen = small.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    const low = new Float32Array(cells), high = new Float32Array(cells), way = new Int8Array(cells);
    const wasRed = new Uint8Array(cells), turns = new Int16Array(cells), recent = [];
    let worst = 0;
    for (let f = 0; f <= (to-from)*fps; f++) {
      pen.drawImage(await paint(from+f/fps), 0, 0, cols, rows);
      const { data } = pen.getImageData(0, 0, cols, rows);
      const turned = new Uint8Array(cells);
      for (let c = 0; c < cells; c++) {
        const r = data[4*c], g = data[4*c+1], b = data[4*c+2];
        const v = .2126*linear[r]+.7152*linear[g]+.0722*linear[b];
        const red = r > 60 && r*5 >= (r+g+b)*4 ? 1 : 0;
        if (!f) { low[c] = high[c] = v; wasRed[c] = red; continue; }
        low[c] = Math.min(low[c], v);
        high[c] = Math.max(high[c], v);
        const rises = way[c] <= 0 && v-low[c] >= .1 && low[c] < .8;
        const falls = !rises && way[c] >= 0 && high[c]-v >= .1 && v < .8;
        if (rises || falls) { way[c] = rises ? 1 : -1; low[c] = high[c] = v; }
        if (rises || falls || red !== wasRed[c]) turned[c] = 1;
        wasRed[c] = red;
        turns[c] += turned[c];
      }
      recent.push(turned);
      if (recent.length > fps) recent.shift().forEach((t, c) => { turns[c] -= t; });
      if (f >= fps && f % 4 === 0) worst = Math.max(worst, fullest(turns));
    }
    return worst;
  };
}

module.exports = { installFlashScreen, flashLimit };

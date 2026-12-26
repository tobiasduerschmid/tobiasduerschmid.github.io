// How finely a film that is drawn live draws its scenery: a weaker graphics card gets fewer pixels. One would see a picture
// get coarser or finer in the middle of a shot, so that happens at the cuts. Only when the film falters it happens at once.
// Sharpness comes first: a computer that was only busy for a moment draws as finely as before after a cut or two.

const finest = 1, coarsest = .32, notch = .82;
// Milliseconds from one picture to the next. A film looks right with thirty pictures a second, and finer ones are worth more than more of them.
// The slowest computers need half a second for a fine one. Only what takes longer was a pause.
const aim = 26, thirty = 34, smooth = 36, falters = 60, pause = 1000;
// So many pictures tell how a shot runs, and the middle one of them counts: a single hiccup says nothing.
const enough = 12;
const middle = list => [...list].sort((a, b) => a-b)[list.length>>1];
const bounded = scale => Math.min(finest, Math.max(coarsest, scale));

export function createFineness() {
  let scale = finest, shot, came = [], worked = [];
  // Fewer pixels only help where the graphics card holds up the film, and not the page itself.
  const cardIsSlow = limit => came.length === enough && middle(came) > limit && middle(worked) < .6*middle(came);
  const startAnew = () => { came = []; worked = []; };

  function atCut() {
    if (cardIsSlow(smooth)) scale = bounded(scale*notch);
    // A picture never costs more than the time in which it came, so that time tells how many pixels still come thirty times a second.
    else if (came.length === enough && middle(came) < aim) scale = bounded(scale*Math.sqrt(thirty/middle(came)));
  }
  return {
    /** The share of all pixels in a row for the next picture of a shot. ELAPSED is how long the last one of the same shot took to come, and OWN how much of that the page itself needed. */
    next(name, elapsed, own) {
      if (name !== shot) {
        atCut();
        shot = name;
        startAnew();
      } else if (elapsed > 0 && elapsed < pause) {
        came = [...came, elapsed].slice(-enough);
        worked = [...worked, own].slice(-enough);
        if (cardIsSlow(falters)) {
          scale = bounded(scale*notch**2);
          startAnew();
        }
      }
      return scale;
    },
    /** Before the film begins: a picture at the present size takes so many MILLISECONDS. */
    expect(milliseconds) { scale = bounded(scale*Math.sqrt(aim/milliseconds)); },
  };
}

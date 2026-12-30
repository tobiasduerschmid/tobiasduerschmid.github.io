import { curve, mixed, soft } from './library-cameras.mjs';
import { lazily } from './library-swimming.mjs';
import { said, shot } from './first-word-times.mjs';
import { middleOf, onBack, tallOf } from './library-valley-places.mjs';
import { light } from './library-wall-shots.mjs';

// The other side of the reading wall, where the star never shines. On the first monolith behind the end of the wall stands what Kite has promised, on the second the big one swims away, and
// on the third the little one is alone. One lamp goes over them, and then it goes off, and the stone shines by itself. Its small pictures are higher up on the same monolith.

/** The lamp, which Mara moves by hand. It wanders, it goes back a little, and it is never quite still. At last she opens it, and goes on along the wall. */
const lamp = lazily(() => {
  const { from:goesOn } = shot('11-it-does-not-come-back'), { from:off } = shot('13-what-the-stone-keeps');
  const only = said('I only see one'), climbs = said('Give me a moment'), there = said('There it is'), read = said('Kite, you can read'), away = said('The big one swims away'), sign = said('This time it doesn’t'), alone = said('It’ll come back');
  const [a, b, c] = [0, 1, 2].map(middleOf);
  // Second, along, up, and the radius of the circle.
  const path = curve([
    [only-2.6, a-.22, .24, .125], [only-1.3, a-.10, .36, .125], [only-.1, a-.01, .47, .13], [climbs+.2, a+.01, .47, .13], [climbs+1.9, a+.14, .60, .125], [climbs+3.2, a+.06, .69, .125], [climbs+4.8, a+.16, .82, .125], [there-1.6, a+.12, .84, .125],
    [there-.25, a+.13, .96, .13], [there+.9, a+.08, 1.10, .15], [read+.8, a+.06, 1.06, .22], [read+2.7, a+.03, .84, .60], [goesOn+.2, a+.08, .84, .60], [away+.4, b-.02, 1.04, .52], [sign-.4, b-.02, .90, .56], [sign+1.0, b, .52, .50], [alone-1.6, b, .55, .50], [alone+.6, c, .51, .43], [off, c, .50, .41],
  ]);
  const hand = time => mixed(1, .25, soft(time, alone, alone+2)), from = (([x, y, z]) => [x-3.4, y+5.6, z-6.4])(onBack(a, 0));
  return {
    circle:path(off), off,
    at:time => { const [along, up, wide] = path(time), k = hand(time); return [...onBack(along+k*(.010*Math.sin(2.1*time)+.006*Math.sin(5.3*time+1)), up+k*(.008*Math.sin(1.7*time+2)+.005*Math.sin(4.7*time))), wide]; },
    // It comes on when we come round the end of the wall. Opened wide it is weaker. Its light falls from the same side wherever it goes.
    from:time => [...from, mixed(.74, .72, soft(time, read+.4, read+2.7))*soft(time, only-2.6, only-2.0)*(1-soft(time, off-.02, off+.10))],
  };
});

/** The ship over the library, small and dark, with her warm windows. */
const overThem = { at:[-14.0, 10.0, -4.0], bow:[.62, .02, .78], awake:1, gold:0, below:[.004, .018, .045] };
/** So many digits stand in a line and so many lines on a face. They look like the numbers in the corners of the small pictures, because one has to see that they are the same. */
const dense = [40, 80];
/** The light that the stone gives back. For a moment there is nothing. Then it shines where the circle was, evenly, as if the lamp were still on, the marks come out of that, and in the end the whole face is full of them. */
const keeps = lazily(() => {
  const { off, circle:[, up, wide] } = lamp(), still = said('Mara, your lamp is still on'), no = said('No, it isn’t'), glass = said('The inside is glass'), list = said('Then there has to be'), corners = said('The corners!'), whole = said('It’s a dictionary');
  // The writing has a fixed number of lines on every face. The circle begins somewhere below the top of the stone, and the lines come from there.
  const tall = tallOf(2, -1), lineAt = height => dense[1]*(.955-height/tall)/.90, from = lineAt(up+1.15*wide), to = lineAt(up-1.2*wide);
  const run = time => Math.min(1, Math.max(0, (time-said('I store my words'))/3.2));
  return time => {
    const shines = soft(time, off+.55, still+.5), marks = soft(time, no+.3, glass+.6), clears = soft(time, glass-.75, glass+.15), opens = soft(time, list+1.6, corners-.5), stays = 1-soft(time, whole+.7, whole+2.6);
    return {
      // Its even light is there again before we come up to it, see storeys in inside-storeys.mjs.
      kept:[stays*(time < list ? .60*shines*(1-.92*marks) : .24), stays*1.0*soft(time, no, no+2.4)*(1-.93*opens), mixed(mixed(from-3, to+3, soft(time, no, glass+1.2)), 200, opens)], keptWide:mixed(1, 4.5, soft(time, glass-.9, glass+.3)),
      cornersGlow:.92*stays*soft(time, list+3.5, corners+.1), pageLit:[99, 99, 0, 1],
      // Close to the glass one looks past the carving. When we come out again the small pictures stand dark before the light.
      through:time < list ? soft(time, no+2.4, glass+.45) : 0, dense,
      // While we are in the glass its glow comes apart into digits. Once light goes out from us through all storeys, as if the stone still remembered the flash.
      cleared:clears*(1-opens), wave:[mixed(-.15, .75, run(time)), .9],
      // All others have kept their light, too. One sees it as soon as we are high enough.
      glow:[3.35*soft(time, whole+.5, whole+3), mixed(0, 420, soft(time, whole+.5, whole+4.4)), .014, 7], glowFrom:onBack(middleOf(2), 0).filter((_, i) => i !== 1), ship:overThem,
    };
  };
});

/** What stands on the dark side at a second of take 3. */
export function darkAt(time) {
  const { at, from, off } = lamp();
  return { ...light()(time), side:-1, backPage:2, lamp:at(Math.min(time, off)), lampFrom:from(time), ...(time > off ? { night:mixed(mixed(.62, .10, soft(time, off, off+.25)), .42, soft(time, off+.4, off+7)), ...keeps()(time) } : {}) };
}
/** All shots of the dark side are parts of take 3 now, see reading-shots.mjs. */
export const darkShots = {};

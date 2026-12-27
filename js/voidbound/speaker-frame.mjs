const shoulder = .82;
// The square of a portrait begins a little outside the picture, so that the
// outer edge of the hair keeps its distance.
const insetRatio = -.003;
// Everybody leaves this share of their square empty on the inner side. It may
// lie under the words or reach over the middle of an upright screen.
const spare = 1/6;

// Measure once at layout time. Normalised bounds let the GPU buffer and the
// still player share the same camera even at different pixel densities.
export function measureSpeakers(film, caption) {
  const frame = film.getBoundingClientRect();
  const copy = caption.getBoundingClientRect();
  const { width, height } = frame;
  if (!width || !height) return { floor:0, limit:0 };
  const margin = Math.min(copy.left-frame.left,frame.right-copy.right)/width;
  const beside = width > height && margin >= .21;
  const room = beside ? height : Math.max(0,copy.top-frame.top);
  const controls = film.parentElement.querySelector('.opening-tools');
  const label = caption.parentElement.querySelector('.crew-name');
  // Leave a two-line nameplate above the tallest listener. Reserve it for
  // the entire shot so the faces never change scale between introductions.
  const headroom = controls.getBoundingClientRect().bottom-frame.top
    + (label ? 4.5*parseFloat(getComputedStyle(label).fontSize) : 0);
  const available = Math.max(0,room-headroom)/(shoulder*width);
  const layout = { floor:room/height, limit:Math.min(available,(beside ? margin-insetRatio : .49)/(1-spare)) };
  if (label) {
    const { top } = speakerFrame(width,height,layout);
    label.style.setProperty('--portrait-rise', (copy.top-frame.top-top)+'px');
  }
  return layout;
}

// Midpoints of the two eyes in each 724-unit portrait, before acting.
// Meet Mara's eyeline by cropping a little more shoulder at the floor.
const rollCallEyes = { captain:204, pilot:206, engineer:219 };

export function speakerFrame(width, height, { floor = 1, limit = 1 } = {}, cut) {
  // Crop into the shoulders at the edge of the frame. Leaving the entire
  // feathered texture visible against the sky makes it look suspended.
  const room = height*floor;
  const upright = width <= height;
  const size = upright ? Math.min(.588*width,.67*room,limit*width)
    : Math.min(.3*width,.612*height,.744*room,limit*width);
  const eye = cut?.listening ? rollCallEyes[cut.person] : undefined;
  const drop = (rollCallEyes.engineer-(eye ?? rollCallEyes.engineer))/724;
  const visible = size*(shoulder-drop);
  const top = room-visible;
  return { top, size, visible, inset:width*insetRatio, anchor:top+size*.91 };
}

function ease(x) {
  const t = Math.min(1, Math.max(0, x));
  return t*t*(3-2*t);
}

// The caption of the next shot can leave more or less room for a face that
// stays through the cut. `share` runs from 0 at the cut to 1.
export function changeLayout(before, after, share) {
  const settled = ease(share);
  const between = key => before[key]+settled*(after[key]-before[key]);
  return { floor:between('floor'), limit:between('limit') };
}

const fadeIn = .46, fadeOut = .38;

// When two speakers share a corner, finish the outgoing fade before
// revealing the next face. Leave enough lead to see each person named
// in the roll call, even when the names have no pause between them.
function handoff(cuts, index, step) {
  // During introductions the opposite corner may change several times.
  let other = index+step;
  while (cuts[other] && cuts[other].placement !== cuts[index].placement) other += step;
  if (!cuts[other]) return;
  const from = cuts[Math.min(index,other)], to = cuts[Math.max(index,other)];
  const pause = to.start-from.end;
  if (pause >= fadeIn+fadeOut) return;
  // On a quick reply, use the silence inside the takes too. The Captain
  // can finish “Who built this?” before Mara comes in on her first word.
  if (pause < .18) {
    const last = from.lines?.at(-1)?.phrases?.at(-1)?.[1];
    const first = to.lines?.[0]?.phrases?.[0]?.[0];
    if (first > last) return { at:Math.min((last+first)/2,first-.15), ready:first };
  }
  return { at:to.start-Math.max(.18, pause*fadeIn/(fadeIn+fadeOut)), ready:to.start };
}

// Whoever stays between two turns is drawn by the first turn until the
// second begins, or until the cut. `joined` says that the shot before was
// just on screen. Otherwise nobody was there to stay.
export function portraitOpacity(cuts, index, time, joined = false) {
  return entrance(cuts,index,time,joined)*exit(cuts,index,time);
}

function entrance(cuts, index, time, joined) {
  const cut = cuts[index];
  if (cut.arrival && !cut.arrival.acrossCut) return time < cut.start ? 0 : 1;
  if (cut.arrival && joined) return 1;
  // Somebody can be there before their first word, and then takes over from nobody.
  const change = cut.appears === undefined ? handoff(cuts,index,-1) : undefined;
  const there = cut.appears ?? change?.ready ?? cut.start;
  const enter = change?.at ?? there-fadeIn;
  return ease((time-enter)/(there-enter));
}

function exit(cuts, index, time) {
  const cut = cuts[index];
  if (cut.departure) return time < cut.departure.to ? 1 : 0;
  const gone = cut.fadeBy ?? handoff(cuts,index,1)?.at ?? cut.end+fadeOut;
  const leave = cut.fadeBy ? gone-fadeOut : Math.min(cut.end,gone-.18);
  return ease((gone-time)/(gone-leave));
}

// The receiver is already visible in the wide shot, including its still plate.
export function inPicture(shot, cut) {
  return shot.scene === 'blackout' && cut.person === 'engineer'
    || shot.scene === 'signal' && cut.person === 'captain';
}

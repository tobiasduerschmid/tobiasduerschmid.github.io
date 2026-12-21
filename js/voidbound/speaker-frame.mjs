// Use the same framing for the animated camera and the software player.
// On a wide screen the subtitles leave room on both sides. Otherwise the
// picture ends at the top of the captions, including when text is zoomed.
export function speakerFloor(frame, caption) {
  if (!frame.height) return 0;
  const margin = Math.min(caption.left-frame.left,frame.right-caption.right);
  if (frame.width > frame.height && margin >= frame.width*.21) return 1;
  return Math.max(0,(caption.top-frame.top)/frame.height);
}

// Midpoints of the two eyes in each 724-unit portrait, before acting.
// Meet Mara's eyeline by cropping a little more shoulder at the floor.
const rollCallEyes = { captain:204, pilot:206, engineer:219 };

export function speakerFrame(width, height, floor = 1, cut) {
  // Crop into the shoulders at the edge of the frame. Leaving the entire
  // feathered texture visible against the sky makes it look suspended.
  const room = height*floor;
  const upright = width <= height;
  const size = upright ? Math.min(.46*width,.48*room)
    : Math.min(.215*width,.44*height,.56*room);
  const eye = cut?.listening ? rollCallEyes[cut.person] : undefined;
  const drop = (rollCallEyes.engineer-(eye ?? rollCallEyes.engineer))/724;
  const visible = size*(.82-drop);
  const top = room-visible;
  return { top, size, visible, inset:width*.005, anchor:top+size*.91 };
}

function ease(x) {
  const t = Math.min(1, Math.max(0, x));
  return t*t*(3-2*t);
}

const fadeIn = .46, fadeOut = .38;

// When two speakers share a corner, finish the outgoing fade before
// revealing the next face. Leave enough lead to see each person named
// in the roll call, even when the names have no pause between them.
function handoff(from, to) {
  if (!from || !to || from.placement !== to.placement) return;
  const pause = to.start-from.end;
  if (pause >= fadeIn+fadeOut) return;
  return to.start-Math.max(.18, pause*fadeIn/(fadeIn+fadeOut));
}

export function portraitOpacity(cuts, index, time) {
  const cut = cuts[index];
  const enter = handoff(cuts[index-1],cut) ?? cut.start-fadeIn;
  const exit = cut.fadeBy ?? handoff(cut,cuts[index+1]) ?? cut.end+fadeOut;
  const leave = cut.fadeBy ? exit-fadeOut : Math.min(cut.end,exit-.18);
  return ease((time-enter)/(cut.start-enter))*ease((exit-time)/(exit-leave));
}

// The receiver is already visible in the wide shot, including its still plate.
export function inPicture(shot, cut) {
  return shot.scene === 'blackout' && cut.person === 'engineer'
    || shot.scene === 'signal' && cut.person === 'captain';
}

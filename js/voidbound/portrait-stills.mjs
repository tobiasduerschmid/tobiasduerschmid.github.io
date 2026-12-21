import { portraitCuts } from './opening-acting.mjs';
import { inPicture, speakerFloor, speakerFrame } from './speaker-frame.mjs';

// Use the film's actual cuts, including the silent listeners during roll call.
// No animation frames, facial track downloads or canvas context are required.
export function portraitStills(film, caption) {
  const images = new Map();
  const scenes = new WeakMap();
  let timer;

  function portrait(person) {
    if (!images.has(person)) {
      const image = new Image();
      image.alt = '';
      image.className = 'flight';
      image.setAttribute('aria-hidden','true');
      image.src = new URL('../../assets/voidbound/portraits/'+person+'.webp', import.meta.url).href;
      images.set(person,image);
    }
    return images.get(person);
  }

  function show(shot, playback) {
    clearTimeout(timer);
    if (!shot?.lines) {
      for (const image of images.values()) image.remove();
      return;
    }
    if (!scenes.has(shot)) scenes.set(shot,portraitCuts(shot));
    const cuts = scenes.get(shot);
    // Hold the first portrait through the lead-in and for silent readers.
    const time = Math.max(cuts[0]?.start ?? 0, playback?.voiceTime() ?? 0);
    const active = cuts.filter(c => time >= c.start && time < c.end && !inPicture(shot,c));
    const next = cuts.find(c => c.start > time);
    for (const [person,image] of images) {
      if (!active.some(c => c.person === person)) image.remove();
    }
    for (const cut of active) {
      const image = portrait(cut.person);
      // Preserve the primary subject of the cut while the narrator
      // shares the frame. Sophia takes over again after the roll call.
      if (!cut.listening && active.some(c => c.listening)) {
        image.removeAttribute('data-speaker');
        image.dataset.narrator = cut.person;
      } else {
        image.removeAttribute('data-narrator');
        image.dataset.speaker = cut.person;
      }
      const frame = film.getBoundingClientRect();
      const floor = speakerFloor(frame,caption.getBoundingClientRect());
      const { size, inset, top, visible:height } = speakerFrame(frame.width,frame.height,floor,cut);
      const mirror = cut.placement === 'right';
      if (size < 1) image.remove();
      else {
        image.style.width = size+'px';
        image.style.height = height+'px';
        image.style.left = (mirror ? frame.width-inset-size : inset)+'px';
        image.style.top = top+'px';
        image.style.transform = mirror ? 'scaleX(-1)' : '';
        if (!image.isConnected) film.after(image);
      }
    }
    if (!playback || playback.paused) return;
    if (next && !inPicture(shot,next) && !navigator.connection?.saveData) portrait(next.person);
    const change = Math.min(next?.start ?? Infinity,...active.map(c => c.end));
    if (Number.isFinite(change)) {
      // Re-read audio time on wake. Buffering and the lead-in can delay a cut.
      const delay = Math.max(16,1000*(change-playback.voiceTime()));
      timer = setTimeout(() => show(shot,playback),delay);
    }
  }
  return show;
}

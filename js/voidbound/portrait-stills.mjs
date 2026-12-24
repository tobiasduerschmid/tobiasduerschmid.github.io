import { filmAngle } from './film-angles.mjs';
import { portraitCuts } from './opening-acting.mjs';
import { inPicture, measureSpeakers, speakerFrame } from './speaker-frame.mjs';

// Use the film's actual cuts, including the silent listeners during roll call.
// No animation frames, facial track downloads or canvas context are required.
export function portraitStills(film, caption) {
  const images = new Map();
  const scenes = new WeakMap();
  const memory = new Image();
  memory.className = 'flight memory-frame';
  memory.alt = '';
  memory.setAttribute('aria-hidden','true');
  // The stage behind it already shows the hill. Cover it only with a picture.
  memory.decoding = 'sync';
  memory.onload = placeMemory;
  let timer, remembering = false;

  function placeMemory() {
    if (remembering && !memory.isConnected && memory.complete && memory.naturalWidth) film.after(memory);
  }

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
    const view = playback && shot && filmAngle(shot,playback.voiceTime());
    remembering = !!view && shot.id === 'lost';
    if (remembering) {
      for (const image of images.values()) image.remove();
      const file = view.shot === 'eyes' ? 'wonder' : 'flight/'+view.shot;
      if (memory.dataset.shot !== file) {
        memory.dataset.shot = file;
        memory.dataset.speaker = 'hana';
        memory.src = new URL('../../assets/voidbound/'+file+'.webp',import.meta.url).href;
      }
      // Give the still the full stage down to the caption strip.
      const { top } = film.getBoundingClientRect();
      memory.style.height = Math.max(0,caption.getBoundingClientRect().top-top)+'px';
      placeMemory();
      if (!playback.paused && Number.isFinite(view.until)) {
        timer=setTimeout(()=>show(shot,playback),Math.max(16,1000*(view.until-playback.voiceTime())));
      }
      return;
    }
    memory.remove();
    if (!shot?.lines || view?.shot === 'study' || view?.shot === 'telescope') {
      for (const image of images.values()) image.remove();
      if (view && !playback.paused) timer=setTimeout(()=>show(shot,playback), Math.max(16,1000*(view.until-playback.voiceTime())));
      return;
    }
    if (!scenes.has(shot)) scenes.set(shot,portraitCuts(shot));
    const cuts = scenes.get(shot);
    // Hold the first portrait through the lead-in and for silent readers. Somebody who only
    // speaks after a narrated line waits for that.
    const first = cuts[0]?.listening || cuts[0]?.indices.includes(0) || !playback ? cuts[0]?.start : undefined;
    const time = Math.max(first ?? -Infinity, playback?.voiceTime() ?? 0);
    // Whoever is back in a moment stays, as in the film.
    const leaves = c => c.departure?.to ?? c.end;
    const active = cuts.filter(c => time >= c.start && time < leaves(c) && !inPicture(shot,c));
    const next = cuts.find(c => c.start > time);
    for (const [person,image] of images) {
      if (!active.some(c => c.person === person)) image.remove();
    }
    const frame = film.getBoundingClientRect();
    const layout = measureSpeakers(film,caption);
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
      const { size, inset, top, visible:height } = speakerFrame(frame.width,frame.height,layout,cut);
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
    const change = Math.min(view?.until ?? Infinity,next?.start ?? Infinity,...active.map(leaves));
    if (Number.isFinite(change)) {
      // Re-read audio time on wake. Buffering and the lead-in can delay a cut.
      const delay = Math.max(16,1000*(change-playback.voiceTime()));
      timer = setTimeout(() => show(shot,playback),delay);
    }
  }
  return show;
}

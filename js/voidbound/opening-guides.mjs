import { importPatiently } from './patient-loading.mjs';
import { dims, dimLength } from './count.mjs';
import { captain, engineer, pilot } from './voyage.mjs';

const crew = { captain, engineer, pilot };

// Keep identification separate from the live subtitle. The voice still
// belongs to Sophia while the camera shows the person she is describing.
function introduce(label, shot, playback) {
  let listeners = [];
  let current;
  function update(time) {
    const cut = listeners.find(c => time >= c.start && time < c.end);
    if (current === cut) return;
    current = cut;
    label.hidden = !cut;
    if (!cut) return;
    const { name, role } = crew[cut.person];
    const title = document.createElement('strong');
    title.textContent = name;
    label.dataset.side = cut.placement;
    label.replaceChildren(title, ' ', role);
  }
  // The camera module is optional on the software player. Don't pull in
  // the face rig at startup or leave an old label after a quick scene skip.
  importPatiently(new URL('./opening-acting.mjs',import.meta.url).href).then(({ coverage }) => {
    if (!label.isConnected) return;
    listeners = coverage(shot).filter(cut => cut.listening);
    update(playback.voiceTime());
  }).catch(() => { /* The spoken introductions are also captioned. */ });
  return update;
}

// The caption already spells out the group for screen readers. Build a
// visual history of completed groups and count the current one as it happens.
function counting(strip, shot) {
  strip.setAttribute('aria-hidden', 'true');
  strip.append('Dims');
  const times = dims(shot);
  let offset = 0;
  const groups = [];
  for (const size of shot.count) {
    const starts = times.slice(offset, offset + size);
    if (!starts.length) break;
    const number = document.createElement('span');
    number.hidden = true;
    strip.append(number);
    groups.push({ starts, number });
    offset += size;
  }
  return time => {
    const still = document.documentElement.classList.contains('still');
    for (const { starts, number } of groups) {
      const count = time < starts[0] ? 0 : still ? starts.length
        : starts.filter(start => time >= start + dimLength / 2).length;
      if (number.textContent === String(count)) continue;
      number.hidden = !count;
      number.textContent = String(count);
      number.style.setProperty('--dims', count);
    }
    const hidden = !groups.length || groups[0].number.hidden;
    if (strip.hidden !== hidden) strip.hidden = hidden;
  };
}

export function openingGuide(story, shot, playback) {
  const copy = story.closest('.opening-copy');
  const stage = copy.closest('.opening');
  stage.querySelector('.film-guide')?.remove();
  const counted = shot.count && !shot.unspoken;
  if (!playback || (!counted && shot.id !== 'preface')) return;
  const label = document.createElement('span');
  label.hidden = true;
  if (counted) {
    const frame = document.createElement('span');
    frame.className = 'film-guide star-frame';
    label.className = 'dim-history';
    frame.append(label);
    stage.prepend(frame);
    return counting(label, shot);
  }
  label.className = 'film-guide crew-name';
  copy.prepend(label);
  return introduce(label, shot, playback);
}

import { filmPortraits } from './opening-acting.mjs';
import { dims, dimLength } from './count.mjs';
import { portraitOpacity } from './speaker-frame.mjs';
import { captain, engineer, pilot } from './voyage.mjs';

const crew = { captain, engineer, pilot };

// The portrait camera has already loaded the acting. Resolve the name on
// the first frame, even if a paused seek is the only draw of this shot.
function introducing(label, shot) {
  // The continuous film and the individual takes have different marks.
  // The outgoing face also leaves a little before the next name is said.
  const portraits = filmPortraits(shot);
  let current;
  return time => {
    const cut = portraits.findLast((c, i) => c.listening && time >= c.start && time < c.end
      && portraitOpacity(portraits, i, time) >= .5);
    label.hidden = !cut;
    if (current === cut || !cut) return;
    current = cut;
    const { name, role } = crew[cut.person], title = document.createElement('strong');
    title.textContent = name;
    label.dataset.side = cut.placement;
    label.replaceChildren(title, ' ', role);
  };
}

// The caption already spells out the group for screen readers. Build a
// visual history of completed groups and count the current one as it happens.
function counting(strip, shot) {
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

/**
 * What stands in the picture beside the captions of the opening: the count of the star, and the names of the crew as they are introduced. Returns
 * update(shot, time), by the clock of the shot's recording. Without a shot nothing stands there.
 */
export function createGuide(host) {
  const label = document.createElement('p');
  label.setAttribute('aria-hidden', 'true');
  host.append(label);
  let told, update;
  function guide(shot, time) {
    if (shot !== told) {
      told = shot;
      const counted = shot?.count && !shot.unspoken;
      label.className = counted ? 'dim-history' : 'crew-name';
      label.dataset.scene = shot?.scene;
      label.hidden = true;
      label.replaceChildren();
      update = counted ? counting(label, shot) : shot?.id === 'preface' ? introducing(label, shot) : undefined;
    }
    update?.(time);
  }
  guide.remove = () => label.remove();
  return guide;
}

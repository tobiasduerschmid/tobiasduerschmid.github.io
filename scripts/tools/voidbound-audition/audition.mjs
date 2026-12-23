import { emotions } from '/js/face-engine/index.mjs';
import { openingPerformances, performances } from '/js/voidbound/speech-cues.mjs';
import { deliveries } from '/js/voidbound/delivery-cues.mjs';
import { createPlayer } from './player.mjs';

const recordings = new Map(await (await fetch('./catalog.json')).json());
const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
let section;
for (const [id, {label, group}] of recordings) {
  if (section?.label !== group) {
    section = document.createElement('optgroup');
    section.label = group;
    $('line').append(section);
  }
  section.append(new Option(label, id));
}
$('line').value = 'drill';
const percent = n => Math.round(100 * n) + '%';
const seconds = n => n.toFixed(2) + ' s';
const sliders = [];
const drafts = new Map();
const maxCues = 8;
let clip, words, line, settings, cue;

function slider(group, key, name, min, max, format) {
  const label = document.createElement('label');
  label.className = 'slider';
  const input = document.createElement('input');
  Object.assign(input, { type:'range', min, max, step:.01 });
  const output = document.createElement('span');
  output.setAttribute('aria-hidden', 'true');
  label.append(name, input, output);
  $(group).append(label);
  const target = () => group === 'speech' ? settings.speech : cue;
  sliders.push(() => {
    if (!target()) return;
    if (key === 'hold') input.max = Math.max(max, target().hold);
    input.value = target()[key];
    output.textContent = input.ariaValueText = format(input.valueAsNumber);
  });
  input.oninput = () => {
    target()[key] = input.valueAsNumber;
    update();
  };
}
slider('expression','intensity','Intensity',0,1,percent);
slider('expression','offset','Offset',-.6,.6,seconds);
slider('expression','attack','Rise',.04,1,seconds);
slider('expression','hold','Hold',0,2,seconds);
slider('expression','release','Release',.04,1.5,seconds);
slider('speech','jaw','Jaw',.7,1.3,percent);
slider('speech','lips','Lips',.7,1.3,percent);
slider('speech','lead','Lead',-.08,.08,seconds);

const player = createPlayer(canvas, (time, playing) => {
  const action = playing ? 'Pause' : 'Play';
  if ($('play').textContent !== action) $('play').textContent = action;
  $('seek').value = time;
  $('seek').ariaValueText = seconds(time);
  $('time').textContent = time.toFixed(2) + ' / ' + seconds(line.duration);
});
const anchor = () => typeof cue.at === 'number' ? cue.at : words[cue.at]/100;
function update() {
  for (const sync of sliders) sync();
  const start = cue && anchor() + cue.offset;
  $('feedback').textContent = cue && (start >= line.duration || start + cue.attack + cue.hold + cue.release <= 0)
    ? 'This cue is outside the recording. Move the start or adjust the offset.' : '';
  $('settings').textContent = JSON.stringify(settings, null, 2);
  line.update(settings);
}
function chooseCue() {
  cue = settings.cues[$('cue').selectedIndex];
  $('cue-fields').hidden = $('inspect').disabled = $('remove').disabled = !cue;
  $('empty').hidden = !!cue;
  if (!cue) return update();
  const pinned = typeof cue.at === 'number';
  const options = Object.keys(words).map(word => new Option(word, word));
  if (pinned) options.unshift(new Option(seconds(cue.at), 'pinned'));
  $('at').replaceChildren(...options, new Option('Use playhead', 'playhead'));
  $('at').value = pinned ? 'pinned' : cue.at;
  $('emotion').querySelector('[value=custom]')?.remove();
  if (typeof cue.emotion === 'object') {
    const custom = new Option('Custom expression', 'custom');
    custom.disabled = true;
    $('emotion').add(custom);
    $('emotion').value = 'custom';
  } else $('emotion').value = cue.emotion;
  update();
}
function showCues(index) {
  const count = settings.cues.length;
  $('cue').replaceChildren(...settings.cues.map((item, i) => new Option('Cue ' + (i+1) + ' of ' + count)));
  $('cue').selectedIndex = Math.min(index, count - 1);
  $('cue').disabled = count <= 1;
  $('cue').hidden = count === 0;
  $('add').disabled = count >= maxCues;
  chooseCue();
}
const defaults = { intensity:1, offset:0, attack:.34, hold:.45, release:.62 };
function original() {
  const { cues=[], speech } = deliveries[clip] ?? {};
  return {
    cues:cues.map(({until, ...item}) => {
      const edit = { ...defaults, ...item };
      // Turn a word-bounded hold into its equivalent length for the slider.
      const time = at => typeof at === 'number' ? at : words[at]/100;
      // A feeling that stays lasts as long as the recording.
      const last = until != null ? time(until) : edit.hold === Infinity ? line.duration : null;
      if (last != null) edit.hold = Math.max(0, last - time(edit.at) - edit.offset - edit.attack);
      return edit;
    }),
    speech:{ jaw:1, lips:1, lead:0, ...speech },
  };
}
function fail(error) {
  $('message').textContent = error.message + ' Reload to try again.';
  $('transport').disabled = $('editor').disabled = true;
}
async function load() {
  clip = $('line').value;
  const actor = recordings.get(clip);
  const focused = document.activeElement === $('line');
  $('line').disabled = $('transport').disabled = $('editor').disabled = true;
  $('message').textContent = 'Loading performance…';
  try {
    line = await player.load(clip, actor);
    $('seek').max = line.duration;
    canvas.setAttribute('aria-label', $('line').selectedOptions[0].text + ' performance');
    $('transcript').textContent = actor.transcript;
    words = (performances[clip] ?? openingPerformances[clip])[1];
    $('transport').disabled = $('editor').disabled = false;
    $('message').textContent = '';
    settings = drafts.get(clip) ?? original();
    drafts.set(clip, settings);
    showCues(0);
  } catch (error) {
    fail(error);
  } finally {
    $('line').disabled = false;
    if (focused && document.activeElement === document.body) $('line').focus();
  }
}

for (const name of Object.keys(emotions)) $('emotion').add(new Option(name[0].toUpperCase() + name.slice(1), name));
$('line').onchange = load;
$('cue').onchange = chooseCue;
$('emotion').onchange = () => { cue.emotion = $('emotion').value; update(); };
$('at').onchange = () => {
  cue.at = $('at').value === 'playhead' ? $('seek').valueAsNumber : $('at').value;
  chooseCue();
};
$('inspect').onclick = () => player.pause(anchor() + cue.offset + cue.attack + cue.hold/2);
$('add').onclick = () => {
  const distance = word => Math.abs(words[word]/100 - $('seek').valueAsNumber);
  const at = Object.keys(words).reduce((a, b) => distance(a) <= distance(b) ? a : b);
  settings.cues.push({ ...defaults, emotion:'interest', intensity:.55, ...cue, at });
  showCues(settings.cues.length - 1);
  $('feedback').textContent = 'Added a cue at “' + at + '”, the word nearest the playhead.';
};
$('remove').onclick = () => {
  const index = $('cue').selectedIndex;
  settings.cues.splice(index, 1);
  showCues(index);
  $('feedback').textContent = 'Removed cue ' + (index + 1) + '.';
};
$('reset').onclick = () => {
  settings = original();
  drafts.set(clip, settings);
  showCues(0);
  $('feedback').textContent = 'Restored this recording’s original settings.';
};
$('play').onclick = async () => {
  try { await player.toggle(); } catch (error) { fail(error); }
};
$('seek').oninput = () => player.pause($('seek').valueAsNumber);
$('rewind').onclick = () => player.pause(0);
$('sound').onchange = () => player.sound($('sound').checked);
document.onvisibilitychange = () => { if (document.hidden) player.pause(); };
canvas.addEventListener('webglcontextlost', () => {
  player.pause();
  fail(new Error('The graphics context was lost.'));
});
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('settings').textContent);
    $('feedback').textContent = 'Copied settings for ' + clip + '.';
  } catch {
    document.querySelector('details').open = true;
    $('feedback').textContent = 'Clipboard unavailable. Select and copy the settings above.';
  }
};
$('theme').onclick = () => {
  $('theme').textContent = document.documentElement.classList.toggle('dark-mode') ? 'Light mode' : 'Dark mode';
};
const details = document.querySelector('details');
const print = matchMedia('print');
let wasOpen;
function printSettings(printing) {
  if (printing) {
    wasOpen ??= details.open;
    details.open = true;
  } else if (wasOpen !== undefined) {
    details.open = wasOpen;
    wasOpen = undefined;
  }
}
window.onbeforeprint = () => printSettings(true);
window.onafterprint = () => printSettings(false);
print.onchange = () => printSettings(print.matches);
printSettings(print.matches);
load();

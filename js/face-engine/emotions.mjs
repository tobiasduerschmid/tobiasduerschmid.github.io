// Destinations in actor space, before each face's response curve. The
// shoulders, gaze, blink and speech articulators have their own drivers.
export const emotions = Object.freeze({
  interest:   { brow:.34, inner:.09, tilt:.19, squint:-.24, smile:.29, incline:.25, lean:.34 },
  joy:        { brow:.19, inner:.13, squint:.28, smile:.68, asymmetry:.12, press:0, nod:-.06 },
  concern:    { brow:-.17, inner:.62, arch:.29, squint:-.09, smile:-.28, press:.39, incline:-.18 },
  alarm:      { brow:.44, inner:.46, squint:-.49, smile:-.27, press:.21, nod:-.14, lean:-.46 },
  regret:     { brow:-.27, inner:.69, arch:.36, squint:.14, smile:-.38, press:.56, nod:.21, incline:-.36 },
  relief:     { brow:.12, inner:.31, squint:.19, smile:.46, press:.04, nod:.11, lean:-.14 },
  resolve:    { brow:-.32, inner:-.3, arch:-.16, squint:.21, smile:-.16, press:.47, nod:.11, incline:.03 },
  affection:  { brow:.11, inner:.28, squint:.16, smile:.42, asymmetry:.09, press:.05, incline:-.34 },
  longing:    { brow:.06, inner:.42, squint:.05, smile:.1, incline:-.2 },
  strain:     { brow:-.14, inner:.12, squint:.12, smile:-.08, press:.3 },
  // Concern and strain for a face that was painted calm, with a faint smile.
  // They are as strong as they can be without a mask.
  worry:      { brow:-.2, inner:.78, arch:.5, squint:-.45, smile:-.78, press:.3, incline:-.1 },
  tension:    { brow:-.44, inner:.8, arch:.5, squint:-1, smile:-.8, press:.4 },
  hope:       { brow:.15, inner:.28, squint:-.06, smile:.14, incline:.1 },
});
for (const pose of Object.values(emotions)) Object.freeze(pose);

// The eyes register the change before the corners of the mouth. The
// head follows last. Keep the delays short on a sudden intake of breath.
const lag = { brow:0, inner:0, arch:0, tilt:0, squint:.042, smile:.085,
  asymmetry:.085, press:.072, nod:.11, incline:.13, lean:.16 };
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);

function range(name,value,low,high=Infinity) {
  if (!Number.isFinite(value) || value<low || value>high) throw new RangeError('Invalid '+name);
  return value;
}

// The destination of an emotion, by its name or as an object of controls.
function targetOf(emotion) {
  const target=typeof emotion==='string' ? emotions[emotion] : emotion;
  if (!target || typeof target!=='object') throw new TypeError('Unknown emotion '+emotion);
  for (const [key,value] of Object.entries(target)) {
    if (!Object.hasOwn(lag,key)) throw new TypeError('Emotion cannot control '+key);
    range(key,value,key==='press'?0:-1,1);
  }
  return target;
}

// A cue with its times in seconds.
function feelingOf(cue,words) {
  const { emotion, offset=0, attack=.34, hold=.45, release=.62 }=cue;
  const target=targetOf(emotion);
  const level=range('cue intensity',cue.intensity ?? 1,0,1);
  range('attack',attack,.04);
  if (hold!==Infinity) range('hold',hold,0);
  range('release',release,.04);
  const seconds=anchor=>range('cue time',typeof anchor==='string' ? words[anchor] : anchor,0);
  const begin=seconds(cue.at)+range('offset',offset,-Infinity);
  const relax=cue.until==null ? begin+attack+hold : Math.max(begin+attack,seconds(cue.until));
  return { target, level, begin, attack, relax, release };
}

// A mood has always been there. It takes this long to leave the face.
const moodRelease = .9; // seconds
function moodUnder([emotion,level],feelings) {
  const over=feelings.length ? Math.max(...feelings.map(({ relax, release })=>relax+release)) : Infinity;
  return { target:targetOf(emotion), level:range('mood',level,0,1),
    begin:-Infinity, attack:1, relax:over, release:moodRelease };
}

// Resolve the word marks once. A missing word after an edit cancels just
// that cue. Timings and all anchors in this public API are in seconds.
//
// A cue holds for `hold` seconds, or for good with Infinity. `mood` is an
// emotion and its level, 0..1, that is there from before the line begins. Where
// a cue moves the same control, the two are averaged by their levels. With `end` 'hold' the last cue and the mood stay on the face. With
// 'ease' the mood leaves after the last cue. Without a cue it stays.
//
// The sampler lists the words it did not find as `missing`, and the moments
// at which its cues set in as `changes`.
export function createEmotionTrack({ words={}, cues=[], intensity=1, mood, end='ease' }={}) {
  range('intensity',intensity,0,1);
  const missing=[];
  const feelings=[];
  for (const cue of cues) {
    const absent=[cue.at,cue.until].filter(anchor=>typeof anchor==='string' && !Object.hasOwn(words,anchor));
    if (absent.length) missing.push(...absent);
    else feelings.push(feelingOf(cue,words));
  }
  const cueTimes=feelings.map(({ begin })=>begin);
  if (end==='hold' && feelings.length) {
    feelings.reduce((last,feeling)=>feeling.begin>=last.begin ? feeling : last).relax=Infinity;
  }
  if (mood) feelings.push(moodUnder(mood,feelings));

  const curves=new Map();
  for (const { target, level, begin, attack, relax, release } of feelings) {
    for (const [key,value] of Object.entries(target)) {
      if (!curves.has(key)) curves.set(key,[]);
      const delay=lag[key]*Math.min(1,attack/.32);
      curves.get(key).push({ begin:begin+delay, attack, relax:relax+delay, release, value, weight:intensity*level });
    }
  }

  // Normalize overlapping targets independently for each muscle. This
  // preserves the base performance on channels a cue doesn't address.
  function sample(seconds,base={}) {
    const pose={...base};
    for (const [key,keys] of curves) {
      let total=0, weighted=0, remaining=1;
      for (const {begin,attack,relax,release,value,weight} of keys) {
        if (seconds<=begin || seconds>=relax+release) continue;
        const amount=weight*smooth((seconds-begin)/attack)*smooth(1-(seconds-relax)/release);
        weighted+=value*amount;
        total+=amount;
        remaining*=1-amount;
      }
      if (total) pose[key]=(base[key] ?? 0)*remaining+(1-remaining)*weighted/total;
    }
    return pose;
  }
  sample.missing=missing;
  sample.changes=cueTimes;
  return sample;
}

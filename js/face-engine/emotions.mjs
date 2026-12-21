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

// Resolve the word marks once. A missing word after an edit cancels just
// that cue. Timings and all anchors in this public API are in seconds.
export function createEmotionTrack({ words={}, cues=[], intensity=1 }={}) {
  range('intensity',intensity,0,1);
  const curves=new Map();
  const missing=[];
  for (const cue of cues) {
    const { at, emotion, offset=0, attack=.34, hold=.45, release=.62 }=cue;
    const target=typeof emotion==='string' ? emotions[emotion] : emotion;
    if (!target || typeof target!=='object') throw new TypeError('Unknown emotion '+emotion);
    const weight=intensity*range('cue intensity',cue.intensity ?? 1,0,1);
    range('attack',attack,.04);
    range('hold',hold,0);
    range('release',release,.04);
    const anchors=[at,cue.until].filter(t=>typeof t==='string' && !Object.hasOwn(words,t));
    if (anchors.length) {
      missing.push(...anchors);
      continue;
    }
    const seconds=key=>range('cue time',typeof key==='string' ? words[key] : key,0);
    const start=seconds(at)+range('offset',offset,-Infinity);
    const relax=cue.until==null ? start+attack+hold : Math.max(start+attack,seconds(cue.until));
    for (const [key,value] of Object.entries(target)) {
      if (!Object.hasOwn(lag,key)) throw new TypeError('Emotion cannot control '+key);
      range(key,value,key==='press'?0:-1,1);
      if (!curves.has(key)) curves.set(key,[]);
      const delay=lag[key]*Math.min(1,attack/.32);
      curves.get(key).push({ begin:start+delay, attack, relax:relax+delay, release, value, weight });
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
  return sample;
}

// Interpolate the solved 30 Hz motion at display time. A monotone cubic
// keeps velocity continuous between samples, stops at local extrema and
// never pulls a closed mouth open during a held consonant.
function tangent(a,b) {
  return a*b > 0 ? 2*a*b/(a+b) : 0;
}

export function sampleCurve(values,i,t) {
  if (!values) return 0;
  const a = values[i], b = values[i+1] ?? a;
  const d = b-a;
  if (i === 0 || i+2 >= values.length || d === 0) return a+t*d;
  const start = tangent(a-values[i-1],d);
  const end = tangent(d,values[i+2]-b);
  return a+t*d+t*(1-t)*((1-t)*(start-d)+t*(d-end));
}

export function facialControls(track, seconds) {
  const { channels, duration, fps } = track;
  const cursor = Math.max(0, Math.min(seconds, duration)) * fps;
  const i = Math.floor(cursor);
  const value = key => sampleCurve(channels[key],i,cursor-i);

  // A closed mouth and a raised jaw are independent. The lower lip can
  // reach up to the upper one during a B even with the jaw still lowered.
  const clamp = v => Math.min(1, Math.max(0, v));
  const mandible = value('jawOpen');
  const raise = value('mouthUpperLipRaise');
  const depress = value('mouthLowerLipDepress');
  const seal = clamp(2.65 * value('mouthClose') + .45 * value('mouthPress'));
  const jaw = clamp(mandible + .32 * depress + .46 * raise) * (1 - seal);
  const result = { jaw, mandible, raise, depress };
  if (channels.mouthStretch) result.wide = clamp(1.67 * value('mouthStretch') + .52 * value('mouthDimple'));
  if (channels.mouthPucker || channels.mouthFunnel) {
    // Both vowels project the lips. Only a pucker closes in from the sides.
    result.pucker = value('mouthPucker');
    result.funnel = value('mouthFunnel');
    result.round = clamp(1.03 * result.pucker + .64 * result.funnel);
  }
  if (channels.mouthDimple) result.dimple = value('mouthDimple');
  if (channels.mouthClose) result.compression = seal;
  if (channels.eyeBlink) result.blink = value('eyeBlink');
  if (channels.eyeWiden) result.squint = value('eyeSquint') - value('eyeWiden');
  if (channels.jawLeft) result.lateral = value('jawLeft') - value('jawRight');
  if (channels.jawFwd) result.forward = value('jawFwd') - value('jawBack');
  if (channels.tongueTipUp) result.tongue = value('tongueTipUp');
  if (channels.browRaiseInL) {
    const inner = (value('browRaiseInL') + value('browRaiseInR')) / 2;
    const outer = (value('browRaiseOuterL') + value('browRaiseOuterR')) / 2;
    result.brow = (inner + outer) / 2 - value('browDown');
    result.arch = inner - outer;
    result.tilt = value('browRaiseOuterL') - value('browRaiseOuterR');
  }
  if (channels.mouthCornerPullL) {
    const left = value('mouthCornerPullL') - value('mouthCornerDepressL');
    const right = value('mouthCornerPullR') - value('mouthCornerDepressR');
    result.smile = (left + right) / 2;
    result.asymmetry = left - right;
  }
  return result;
}
// Filter the solve once, before fitting the curve tangents. Otherwise
// every little reversal of the raw 30 Hz keys leaves a hitch in the
// interpolated motion. Widths are in frames, independent of display rate.
// The jaw has inertia, the lips lead, and expressions develop over more
// than one phoneme. Exact closures and blinks stay on their own clocks.
const response = {
  mandible:1.53, lateral:1.66, forward:1.66, raise:1.38, depress:1.52,
  jaw:1.47, wide:1.78, round:1.73, funnel:1.76, pucker:1.73, compression:1.42,
  dimple:1.6, smile:2.3, asymmetry:2.1, squint:1.8, brow:2.6, tilt:2.6, arch:2.6,
};
const takes = new WeakMap();

function smoothChannel(frames, key, width = .82) {
  const radius = Math.ceil(2.5*width);
  const weights = Array.from({ length:radius+1 }, (_, i) => Math.exp(-.5*(i/width)**2));
  return Float32Array.from(frames, (frame, i) => {
    let sum = frame[key], mass = 1;
    for (let j=1; j<=radius; j++) {
      const before = frames[Math.max(0,i-j)], after = frames[Math.min(frames.length-1,i+j)];
      sum += weights[j]*(before[key]+after[key]);
      mass += 2*weights[j];
    }
    return sum/mass;
  });
}

function prepareTake(track) {
  const frames = track.channels.jawOpen.map((_, i) => facialControls(track, i/track.fps));
  return Object.keys(frames[0]).map(key =>
    [key, key === 'blink' ? track.channels.eyeBlink : smoothChannel(frames,key,(response[key] ?? .82)*track.fps/30)]);
}

const levels = new WeakMap();

/**
 * Where the brows and lids of a take rest on average. A loud voice makes the solver hold the brows up
 * for the whole take. That is no feeling, so a performance only wants what moves around it.
 */
export function restingLevel(track) {
  if (!levels.has(track)) {
    const frames = track.channels.jawOpen.map((_, i) => facialControls(track,i/track.fps));
    const mean = key => frames.reduce((sum,frame) => sum+(frame[key] ?? 0),0)/frames.length;
    levels.set(track,{ brow:mean('brow'), arch:mean('arch'), tilt:mean('tilt'), squint:mean('squint') });
  }
  return levels.get(track);
}

export function solvedPose(track, seconds) {
  if (track.channels.jawOpen.length < 5) return facialControls(track, seconds);
  if (!takes.has(track)) takes.set(track,prepareTake(track));
  const cursor = Math.max(0,Math.min(seconds,track.duration))*track.fps;
  const i = Math.floor(cursor);
  const pose = {};
  for (const [key, values] of takes.get(track)) pose[key] = sampleCurve(values,i,cursor-i);
  return pose;
}

import { timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';

// The light of the engine bay after the jump. The room, its air, the torn
// cable and Mara all read it, so that they stand in one light. Times are
// seconds since the picture began.

// Six beats per breath. The first crest catches the accent at 182.67 s
// and the last at 197.07 s. Delay carries the light from the back of the
// bay to Mara. Let it fade slowly between crests.
const breath = { seconds:3.6, lit:.125, fading:.21, dark:.86 };
export const alarmLight = `
const vec3 lampRed = vec3(1.,.08,.05);
float bayAlarm(float t, float delay) {
  float u = fract((t-delay)/${breath.seconds});
  return smoothstep(0.,${breath.lit},u)*(1.-smoothstep(${breath.fading},${breath.dark},u));
}
`;
// The same light for the picture without a graphics card.
export function alarm(seconds) {
  const u = seconds/breath.seconds-Math.floor(seconds/breath.seconds);
  const ramp = (from,to) => { const x = Math.max(0,Math.min(1,(u-from)/(to-from))); return x*x*(3-2*x); };
  return ramp(0,breath.lit)*(1-ramp(breath.fading,breath.dark));
}

// How deep the star dims in the view from the window. 1 is a dim as on the
// bridge. People talk in front of this window, so one should see the count only
// when one looks for it: the planet loses an eighth of its light.
export const windowDepth = .2;

// When the torn cable spits, and how hard. The strongest bursts belong to the
// crackle one hears at the cut. The others wait until she is silent. In between
// single drops fall, so that the cable is never dead for long. More than three
// bursts within a second would be a flicker (WCAG 2.2, 2.3.1). One hears each of
// them: render scripts/voidbound-opening-effects/render.py again after a change.
const { starts } = openingAudio['air-loss'];
const line = n => timing('air-loss').lead/1000+starts[n];
export const bursts = [
  [.05,1], [.27,.62], [.53,.95],
  [line(1)-.6,.5], [line(1)-.42,.3], [line(1)+.5,.24],
  [line(3)+.62,.55], [line(3)+.8,.3], [line(3)+2.2,.22], [line(3)+2.95,.5], [line(3)+3.16,.36],
].map(([at,size]) => ({ at, size }));
const drips = Array.from({ length:27 },(_,i) => {
  const by = step => (i*step)%1;
  return { at:1.02+.57*i+.5*by(.618), size:.012+.03*by(.755) };
});
export const pops = [...bursts,...drips];

// Where the wires of the cable end while it hangs still, in units of the camera
// in cabin-materials.mjs.
export const wireEnd = [781,148];

// GLSL. How far a burst knocks the end of the cable aside, in the pixels of its
// swing.
export const cableTwitch = `
float twitch(float t) {
  float sum=0.;
${bursts.map(({ at, size }) => `  if (t>${at.toFixed(3)}) sum+=${size.toFixed(2)}*exp(-6.*(t-${at.toFixed(3)}))*sin(36.*(t-${at.toFixed(3)}));`).join('\n')}
  return 7.*sum;
}`;

// The light it throws: a flash with every pop, then the glow of the hot end.
export function arcLight(seconds) {
  return pops.reduce((light,{ at, size }) => {
    const age = seconds-at;
    // After five seconds nothing of it is left.
    if (age <= 0 || age > 5) return light;
    const rise = Math.min(1,age/.035);
    return light+size*rise*(.85*Math.exp(-8*age)+.22*Math.exp(-1.5*age));
  },0);
}

import { study, question } from './reaction-cues.mjs';
import { dockSun } from './scene-sun.mjs';

const printScale = 492/1672;
const deskLens = .654;
const trackLength = 5;
// One bar on the desk before moving into the photograph at 45.88 s.
const dollyStart = study+2.4;
// Enlarged this much, the photograph has no edges left in the picture. From
// then on the camera is in the place that the photograph shows.
export const paperGone = 1.17;
export const paperGoneAt = dollyStart+trackLength*(1-printScale/deskLens/paperGone);

// The clipping and the board share one camera. After the desk opens up it
// makes a single dolly at constant speed towards the telescope photograph
// and on through the paper, past the instrument. Dividing by the distance
// left makes near things grow and leave the frame the way they do on a
// real track. "That star" is the vanishing point. It comes to rest where
// the Sun stands over the shipyard in the next shot.
export const boardView = `
const float start=${study.toFixed(3)};
const vec2 target=vec2(1095.,444.);
const float printScale=${printScale};
const float deskLens=${deskLens};
const float roll=-.067;
const vec2 starAt=vec2(${dockSun.map(v => v.toFixed(1)).join(',')})-vec2(836.,470.5);
const float trackLength=${trackLength.toFixed(1)};
mat2 aim(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float ease(float x,float width) { return width*log(1.+exp(x/width)); }
// Seconds of travel left before the instrument is level with the lens.
float track(float t) { return trackLength-ease(t-${dollyStart.toFixed(3)},.4); }
vec4 cameraAt(float t) {
  float settle=smoothstep(${question.toFixed(3)},start-.85,t);
  float wide=smoothstep(start-1.25,start+.87,t);
  float turn=smoothstep(start+.55,start+4.7,t);
  vec2 axis=mix(vec2(650.,226.),vec2(646.,427.),wide);
  float lens=mix(.534-.035*settle,deskLens,wide);
  float angle=.058*(1.-wide);
  vec2 star=target+aim(roll)*starAt*printScale;
  vec2 seen=mix(aim(-angle)*(star-axis)/lens,starAt,turn);
  lens*=(.3+ease(track(t)-.3,.12))/trackLength;
  angle=mix(angle,roll,turn);
  return vec4(star-aim(angle)*seen*lens,lens,angle);
}
`;

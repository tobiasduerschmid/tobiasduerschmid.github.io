import { restingLevel, solvedPose } from './speech.mjs';

const ease=x=>x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const signed=x=>Math.max(-1,Math.min(1,x));
const lipShape=['wide','round','pucker','funnel','dimple'];
const jawShape=['jaw','mandible','raise','depress'];
const jawAxes=['mandible','forward','lateral'];
const mouthKeys=[...jawShape,...lipShape,'dental','tongue','compression','lateral','forward'];

// Gain preserves both endpoints. A stronger vowel still releases to a
// closed M, and tightening the lips never raises the whole mandible.
function shape(x,gain) {
  return x+(gain-1)*x*(1-x);
}

function gain(name,value) {
  if (!Number.isFinite(value) || value<.7 || value>1.3) throw new RangeError('Invalid '+name+' gain');
  return value;
}

// Captured mouth spread can read as a smile. Attenuate that signal on
// serious lines. Keep the same solver influence in every camera.
// Brows and lids only play around `level`, the average of the recording, so
// that a feeling given in the pose stays on the face.
function inflection(face,solved,weight,level) {
  const smile=face.smile ?? 0;
  const pull=solved.smile ?? 0;
  const restraint=pull>0 ? ease(-smile/.12) : 0;
  face.smile=signed(smile+weight*pull*(.46-.38*restraint));
  face.brow=signed((face.brow ?? 0)+weight*.43*((solved.brow ?? level.brow)-level.brow));
  face.arch=signed((face.arch ?? 0)+weight*.55*((solved.arch ?? level.arch)-level.arch));
  face.tilt=signed((face.tilt ?? 0)+weight*.62*((solved.tilt ?? level.tilt)-level.tilt));
  face.squint=signed((face.squint ?? 0)+weight*.57*((solved.squint ?? level.squint)-level.squint));
  face.asymmetry=signed((face.asymmetry ?? 0)+weight*(solved.asymmetry ?? 0));
  face.blink ??= solved.blink ?? 0;
}

// Compile once per recording. The optional articulator can supplement
// sparse solves or supply the entire mouth from aligned phonemes.
export function createSpeechTrack({track, duration=track?.duration, articulate, speech={}, preRoll=0}) {
  const jaw=gain('jaw',speech.jaw ?? 1);
  const lips=gain('lips',speech.lips ?? 1);
  const lead=speech.lead ?? 0;
  if (!Number.isFinite(lead) || Math.abs(lead)>.08) throw new RangeError('Invalid speech lead');
  if (!(duration>0) || !Number.isFinite(duration)) throw new RangeError('Invalid line duration');
  if (!Number.isFinite(preRoll) || preRoll<0) throw new RangeError('Invalid pre-roll');
  const attack=Math.min(.115+preRoll*.27,duration/2);
  const release=Math.min(.11,duration/2);
  // Some solves already carry a wide vowel on frame zero. At a cold
  // start the mandible takes longer to leave rest than the lips.
  // Move the three axes together to preserve the captured jaw path.
  const jawAttack=Math.min(.14,duration/2);
  const level=track && restingLevel(track);
  return (seconds,base={})=>{
    const face={...base};
    const t=seconds+lead;
    // A calibration offset moves the viseme within the take. It cannot
    // extend across a cut or override a neighbouring speaker.
    const onset=seconds+preRoll;
    const tail=ease((duration-seconds)/release);
    const weight=ease(onset/attack)*tail;
    const solve=track && weight ? solvedPose(track,t) : null;
    const mouth=articulate ? articulate(t,solve) : solve;
    for (const key of mouthKeys) face[key]=weight*(mouth?.[key] ?? 0);
    if (onset<jawAttack) {
      const bone=ease(onset/jawAttack)*tail;
      for (const key of jawAxes) face[key]=bone*(mouth?.[key] ?? 0);
    }
    if (jaw!==1) for (const key of jawShape) face[key]=shape(face[key],jaw);
    if (lips!==1) for (const key of lipShape) face[key]=shape(face[key],lips);
    if (solve) inflection(face,solve,ease((seconds+preRoll)/.32)*ease((duration-seconds)/.29),level);
    return face;
  };
}

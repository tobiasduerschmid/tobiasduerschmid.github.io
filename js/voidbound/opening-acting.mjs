import { findLast, findLastIndex } from '../stakeholder-interview/reverse-search.mjs';
import { faces } from './crew-geometry.mjs';
import { playable } from './meta-performance.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingSources } from './opening-sources.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { accentTimes, direction, speakingSmile, subtext } from './acting.mjs';
import { speakingEyes, watchListener } from './attention.mjs';
import { lidFollow } from './eye-motion.mjs';
import { articulation, solvedPose, speechPauses } from './articulation.mjs';

function ease(x) {
  const t = Math.min(1, Math.max(0, x));
  return t*t*(3-2*t);
}

const channels = [
  'jawOpen','mouthClose','mouthStretch','mouthFunnel','mouthPucker','mouthPress',
  'mouthUpperLipRaise','mouthLowerLipDepress','eyeBlink','jawLeft','jawRight',
  'jawBack','jawFwd','eyeWiden','eyeSquint','tongueTipUp','mouthDimple','browDown',
  'browRaiseInL','browRaiseInR','browRaiseOuterL','browRaiseOuterR',
  'mouthCornerPullL','mouthCornerPullR','mouthCornerDepressL','mouthCornerDepressR',
];

function lineEnd(shot,i) {
  const { starts, duration } = openingAudio[shot.id];
  return i+1 < starts.length ? starts[i+1]-shot.lines[i+1].pause : duration;
}

// A cached cue sheet may still describe the previous cut. Once a
// line is added or removed, its neighbours' indices are unsafe too.
function matchesCut(shot) {
  return openingAudio[shot.id]?.starts.length === shot.lines.length;
}

// Validate against the actual edit, including removed silences. A stale
// recording should fall back for that line alone, never stretch to fit.
export function openingTracks(shot, bundle) {
  const tracks = new Map();
  if (!matchesCut(shot)) return tracks;
  // The publisher verifies the master. Only the individual take and
  // its length determine whether this performance still fits the edit.
  const hashes = openingSources[shot.id]?.lines;
  if (!hashes) return tracks;
  for (const [i,start] of openingAudio[shot.id].starts.entries()) {
    const id = shot.id+'-'+i;
    const track = bundle?.[id];
    if (track && hashes[id] && track.sourceSha256 === hashes[id] &&
        Math.abs(lineEnd(shot,i)-start-track.duration) <= .002 &&
        playable(track,id) && channels.every(key => Array.isArray(track.channels[key]))) {
      tracks.set(id,track);
    }
  }
  return tracks;
}

// The speaker is on camera for every line, narration included, except where
// the picture is the point: the jump's count and the impact, and the roll
// call, which shows each person as Sophia names them.
const introductions = [
  { person:'engineer', names:['mara','engineer'], beat:'curious' },
  { person:'pilot', names:['malik','pilot'], beat:'shown' },
  { person:'captain', names:['captain','minho'], beat:'danger' },
];

function placement(shot, person) {
  // The star shines in the upper left of the first shot.
  if (shot.id === 'lost') return 'right';
  if (shot.scene === 'signal') return 'left';
  if (shot.scene === 'blackout') return person === 'engineer' ? 'right' : 'left';
  return person === 'captain' || person === 'hana' ? 'left' : 'right';
}

function side(shot, i) {
  const { person } = shot.lines[i];
  if (!faces[person] || shot.scene === 'reunion' || (shot.id === 'crossing' && (i===3 || i===4))) return;
  return placement(shot, person);
}

// The spoken name leads the cut. The three introductions can share a
// recording or occupy separate lines. Only Sophia introduces the crew.
function listeners(shot) {
  if (shot.id !== 'preface') return [];
  const { starts } = openingAudio[shot.id];
  const marks = [];
  for (const [line, part] of shot.lines.entries()) {
    if (!part.narration || marks.length === introductions.length) break;
    const words = openingPerformances['preface-'+line]?.[1];
    for (const {person, names, beat} of introductions) {
      const name = names.find(word => Number.isFinite(words?.[word]));
      if (!name || marks.some(mark => mark.person === person)) continue;
      const start = starts[line] + words[name]/100;
      const reaction = person === 'captain' && Number.isFinite(words.father)
        ? starts[line] + words.father/100 : start;
      const thought = Number.isFinite(words[beat]) ? starts[line]+words[beat]/100 : Infinity;
      marks.push({ person, line, start, reaction, thought });
    }
  }
  marks.sort((a,b) => a.start-b.start);
  return marks.map((mark,i) => {
    const end = marks[i+1]?.start ?? lineEnd(shot,mark.line);
    const at = mark.thought-mark.start;
    const focus = t => {
      // The pilot leaves his instruments, then seeks the horizon. Mara
      // looks to the other officer while she considers a first contact.
      const window = mark.person === 'pilot' ? ease((t-at+.17)/.13) : 0;
      const panel = mark.person === 'pilot' ? 1-ease(t/.12) : 0;
      const colleague = mark.person === 'engineer' ? ease((t-at+.11)/.1)-ease((t-at-1.17)/.15) : 0;
      return { look:-.09+.43*window+.37*colleague, down:.035+.4*panel-.24*window };
    };
    const eyes = watchListener(mark.person,i,focus,[mark.reaction-mark.start,at]);
    // Sophia owns the left corner. Everyone she introduces shares the right.
    return { ...mark, end, placement: 'right', indices: [], lines: [],
      listening: true, eyes };
  });
}

// Shoot adjacent sentences as one continuous take. Do not drift a face
// through a long pause just because the next line has the same speaker.
export function coverage(shot, tracks = new Map()) {
  return compose(shot,tracks,false);
}

// The primary camera cuts to each listener. The portrait overlay keeps
// Sophia's narration continuous in the opposite corner through the cuts.
export function portraitCuts(shot, tracks = new Map()) {
  return compose(shot,tracks,true);
}

function compose(shot,tracks,includeNarrator) {
  if (!matchesCut(shot)) return [];
  const { starts } = openingAudio[shot.id];
  const rollCall = listeners(shot);
  const cuts = [];
  for (const [i, { person, pause }] of shot.lines.entries()) {
    if (!includeNarrator && rollCall.some(cut => cut.line === i)) continue;
    const placement = side(shot,i);
    if (!placement) continue;
    const end = lineEnd(shot,i);
    // Stay on Sophia watching the light between her counts. Leave the
    // mouth at rest in the gap.
    const holdReaction = !!shot.count;
    const previous = holdReaction ? findLast(cuts, cut => cut.person === person) : cuts.at(-1);
    // The private answer and the public command share a recording,
    // but the camera leaves Minho's console between them.
    const cutAway = shot.id === 'crossing' && i === 1;
    if (!cutAway && previous?.person === person && (holdReaction || previous.indices.at(-1) === i-1 && pause < 1.4)) {
      previous.indices.push(i);
      previous.end = end;
    } else {
      cuts.push({ person, placement, indices:[i], start:starts[i], end });
    }
  }
  // The channel has no outgoing dissolve. Let Sophia leave the frame
  // during the tail of her question, before the voice reel turns over.
  if (shot.id === 'distress' && cuts.length) cuts.at(-1).fadeBy = openingAudio.distress.duration;
  cuts.push(...rollCall);
  cuts.sort((x, y) => x.start - y.start);
  for (const cut of cuts) {
    if (cut.listening) continue;
    cut.lines = cut.indices.map(i => {
      const clip = shot.id+'-'+i;
      const track = tracks.get(clip);
      const start = starts[i], end = lineEnd(shot,i);
      return { clip, track, start, end, narration:shot.lines[i].narration, pauses:speechPauses(clip,start,end),
        accents:accentTimes(clip, openingPerformances[clip]?.[1]) };
    });
    cut.breaths = breathMarks(cut);
    cut.eyes = speakingEyes(cut.person,cut.lines,time => intent(shot,cut,time));
  }
  return cuts;
}

// Use the recorded pauses for breaths, including gaps between consecutive lines.
function breathMarks(cut) {
  const marks = [];
  for (const [index,line] of cut.lines.entries()) {
    for (const { from:start, to, last } of line.pauses) {
      const end = last ? cut.lines[index+1]?.start ?? cut.end : to;
      if (end-start < .26 || start < cut.start+.4) continue;
      const at = start + Math.min(.16, (end-start)*.18);
      marks.push(at);
    }
  }
  return marks;
}

// Hold a reaction beyond the accented syllable, including the silence
// before a reply. The marks are relative to the recorded word onsets.
function reaction(pose, clip, seconds, marks) {
  const after = (word, offset, span) => Number.isFinite(marks[word])
    ? ease((seconds-marks[word]/100-offset)/span) : 0;
  if (clip === 'lost-0') {
    // This memory begins fondly. She is serious by the end of it.
    const change = after('changed',-.24,.83);
    pose.smile -= .24*change;
    pose.inner += .32*change;
    pose.press += .22*change;
  } else if (clip === 'shipyard-3') {
    const fear = after('scared',-.24,.5)-after('built',-.29,.71);
    // Hold the worry in the inner brows as she steadies her voice.
    // The head straightens before the resolve in “we built”.
    pose.inner += .54*fear;
    pose.squint -= .11*fear;
    pose.incline -= .51*fear;
    pose.press += .20*fear;
  } else if (clip === 'distress-1') {
    // Half a lifetime of watching softens her, then the open question worries her.
    pose.smile += .09*(after('half',-.05,.6)-after('not',-.1,.56));
    pose.inner += .13*after('what',-.08,.55);
  } else if (clip === 'crossing-0') {
    const answer = after("let's",.08,.46);
    pose.incline -= .33*answer;
    pose.smile += .13*answer;
    pose.lean += .31*after('out',-.11,.57);
  } else if (clip === 'arrival-dark-3') {
    // The count has come out right. Hold the breath through “eleven”
    // and let it go only once she can tell her father.
    // Her eyes return to the window as the distance sinks in.
    const release = after('finally',-.11,.73)-after('but',-.18,.48);
    pose.smile += .12*release;
    pose.inner += .23*release;
    pose.press *= 1.-release;
    pose.lean -= .33*release;
  } else if (clip === 'air-loss-2') {
    const doubt = after('yesterday',-.21,.66);
    pose.inner += .17*doubt;
    pose.press += .23*after('myself',.09,.41);
  }
}

function expression(id, i, time) {
  const clip = id+'-'+i;
  const { starts, duration } = openingAudio[id];
  const keys = openingPerformances[clip]?.[1];
  const t = time - starts[i];
  const pose = {
    ...direction(clip, t, (starts[i+1] ?? duration)-starts[i], keys),
    ...subtext(clip, t, keys),
  };
  if (keys) reaction(pose,clip,t,keys);
  return pose;
}

function posture(shot, cut, time, pose) {
  const beat = time-cut.start;
  const phase = faces[cut.person].column*.43 + cut.indices[0]*.59;
  const breath = .46+.12*Math.sin(beat*1.31+phase);
  let inhale = 0;
  for (const mark of cut.breaths) {
    const age = time-mark;
    inhale = Math.max(inhale, ease((age+.23)/.51)*(1-ease((age-.28)/1.27)));
  }
  // The eyes lead, the neck takes up the turn, then the head settles.
  // Sample a short interval of the authored motion so a seek, a slow
  // frame and a replay all land on the same pose. Keep the breathing
  // motion vertical to avoid sweeping the nose back and forth at rest.
  const trailing = intent(shot,cut,time-.115);
  const yaw = .58*pose.turn+.42*trailing.turn;
  const pitch = .68*pose.nod+.32*trailing.nod;
  return {
    breath:breath+.36*inhale, nod:1.08*pitch+.05*(.5-breath)-.034*inhale,
    turn:1.19*yaw,
    squint:pose.squint+.08*Math.max(0,-pose.brow)+.16*Math.max(0,pose.smile)+.09*pose.press,
    arch:pose.arch+pose.inner*.22, tilt:pose.tilt+pose.incline*.16,
  };
}

// The solver often begins mid-vowel and ends with a relaxed, open jaw.
// Prepare the lips just ahead of the sound and release them into the pause.
// Use time on the recording throughout, including after seeking or replay.
function speak(face, line, time) {
  const { clip, start, end, track } = line;
  const t = time-start;
  const weight = ease((t+.09)/.14)*ease((end-time)/.11);
  const solved = track && weight ? solvedPose(track,t) : null;
  const mouth = articulation(clip,t,.8,solved,end-start);
  for (const key in mouth) face[key] = weight*mouth[key];
  if (!solved) return;

  // Keep the authored emotion. The audio model's raised brow at rest
  // would otherwise make even a quiet line sound like a question.
  const expression = ease((t+.09)/.32)*ease((end-time)/.29);
  face.brow += expression*.43*(solved.brow-.35);
  face.arch += expression*.55*solved.arch;
  face.tilt += expression*.62*solved.tilt;
  face.squint += expression*.57*solved.squint;
  face.smile = speakingSmile(face.smile, solved.smile, expression);
  face.asymmetry += expression*solved.asymmetry;
}

function intent(shot, cut, time) {
  const index = Math.max(0, findLastIndex(cut.lines,line => time >= line.start));
  const next = cut.lines[index+1];
  const pose = expression(shot.id, cut.indices[index], time);
  if (next) {
    const following = cut.indices[index+1];
    const target = expression(shot.id, following, next.start);
    const pause = Math.max(.01,shot.lines[following].pause);
    const handoff = span => ease(1+(time-next.start)/span);
    const mix = handoff(pause);
    // A returning brow takes longer than the shortest edit between two
    // thoughts. Let it settle during the last word without moving the gaze.
    const settle = handoff(Math.max(.38,pause));
    for (const key in pose) {
      const weight = ['brow','arch','tilt','inner'].includes(key) ? settle : mix;
      pose[key] += weight*(target[key]-pose[key]);
    }
  }
  return pose;
}

// Mara acknowledges the introduction, the pilot lifts his eyes from the
// controls, and Minho lets his guard down when Sophia says “my father”.
function introduction(person, age, thought) {
  const register = ease((age+.06)/.43);
  const settle = ease((age-.08)/.62);
  const nod = ease((age-.14)/.27)-ease((age-.41)/.44);
  const respond = ease((thought+.04)/.61);
  if (person === 'captain') {
    return { brow:-.11+.19*register-.17*respond, inner:.23*register+.18*respond,
      smile:.32*settle-.21*respond, squint:.16*settle-.08*respond,
      incline:-.29*settle+.24*respond, nod:.12*nod+.11*respond, turn:-.08*settle };
  }
  if (person === 'pilot') {
    return { brow:.16*register+.13*respond, tilt:.19*register, smile:.16*settle+.15*respond,
      squint:.07*settle-.19*respond, nod:.15-.24*settle-.15*respond, turn:.11*settle+.16*respond };
  }
  const glance = respond-ease((thought-1.32)/.54);
  return { brow:.17*(register-settle)+.21*glance, tilt:.19*glance,
    asymmetry:.18*settle, smile:.22*settle+.19*respond,
    squint:.14*settle+.11*respond, incline:.17*settle, nod:.14*nod, turn:-.06*settle+.18*glance };
}

function listeningFace(cut, time) {
  const elapsed = time-cut.start;
  const { look, down, blink } = cut.eyes(elapsed);
  const age = time-cut.reaction;
  return { ...direction(null), ...articulation(null,0,0), ...introduction(cut.person,age,time-cut.thought),
    gazeX:look, gazeY:down, follow:lidFollow(cut.eyes,elapsed,down), blink, press:.1,
    breath:.46+.12*Math.sin(elapsed*1.31) };
}

export function performanceAt(shot, cut, time) {
  if (cut.listening) return listeningFace(cut, time);
  const pose = intent(shot,cut,time);
  const face = { ...pose, ...posture(shot,cut,time,pose), ...cut.eyes(time) };
  const line = findLast(cut.lines,item => time >= item.start-.09) ?? cut.lines[0];
  speak(face, line, time);
  return face;
}

// Cross the recording splice while holding the same head and eyeline.
// Pick up the new expression during the intake of breath. The mouth is
// already at its measured speaking pose when the first syllable lands.
export function privateReply(shot, cuts, time) {
  const take = cuts.find(cut => cut.indices.includes(0) && cut.person === 'captain');
  if (!take) return;
  const face = performanceAt(shot,take,time);
  const reply = ease((time-take.start+.16)/.21);
  const settle = ease((time-take.start+.06)/.39);
  for (const key of ['brow','arch','tilt','inner','squint','smile','nod','incline']) {
    face[key] *= settle;
  }
  return { ...face, reply };
}

// Mara stays in frame through the captain's replies. Carry the feeling
// into the silence, but let speak() release the lips on the last sound.
export function engineeringPose(shot, cuts, time) {
  const take = cuts.find(cut => cut.person === 'engineer' &&
    time > cut.start-.54 && time < cut.end+.62);
  if (!take) return;
  const face = performanceAt(shot,take,time);
  const weight = ease((time-take.start+.54)/.48)*ease((take.end+.62-time)/.62);
  for (const key of ['brow','arch','tilt','inner','squint','smile','asymmetry','nod','incline','press']) {
    face[key] *= weight;
  }
  face.speech = ease((time-take.start+.32)/.26)*ease((take.end+.39-time)/.39);
  return face;
}

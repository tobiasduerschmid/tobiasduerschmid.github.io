import { findLast, findLastIndex } from '../stakeholder-interview/reverse-search.mjs';
import { faces } from './crew-geometry.mjs';
import { playable } from './meta-performance.mjs';
import { answeringNods, createBodyTrack, nodDelay } from '../face-engine/body-track.mjs';
import { createHeldFeeling } from '../face-engine/held-feeling.mjs';
import { createSilentLips } from '../face-engine/resting-mouth.mjs';
import { arrived } from '../face-engine/soft-move.mjs';
import { heldBreath, watchBeats } from '../face-engine/watching.mjs';
import { dims } from './count.mjs';
import { openingAudio } from './opening-cues.mjs';
import { found, inShot } from './clip-clock.mjs';
import { timing } from './edit.mjs';
import { openingSources } from './opening-sources.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { readings } from './film-readings.mjs';
import { direction, subtext } from './acting.mjs';
import { filmScore, rollCall as introductions } from './film-score.mjs';
import { listenerMark } from './poses.mjs';
import { withinPainting } from './portrait-range.mjs';
import { cast } from './crew-cast.mjs';
import { headRadians } from '../face-engine/pose-units.mjs';
import { bodyPose, placed, planLine, speakCloseup, speakerBody, speakerFeeling, speakerMouth, trail } from './delivery.mjs';
import { applyFilmActing, filmControls } from './film-performance.mjs';
import { longestRest, planLooks, speakingEyes, turnsOf, watchListener } from './attention.mjs';
import { lidFollow } from './eye-motion.mjs';
import { articulation } from './articulation.mjs';
import { planTurns } from './head-turn.mjs';
import { linkReturns, poseBetween, returned } from './portrait-return.mjs';
import { seedOf } from './seed.mjs';

function ease(x) {
  const t = Math.min(1, Math.max(0, x));
  return t*t*(3-2*t);
}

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
        playable(track,id) && filmControls.every(key => Array.isArray(track.channels[key]))) {
      tracks.set(id,track);
    }
  }
  return tracks;
}

// Sophia wants to go closer, and her father decides. One sees both, so she takes the other
// corner, and keeps it in the hangar. There she would hide the name of a camera on the left.
const facingFather = new Set(['theories','two-cameras']);
// Who is there before the first word, and from when on the clock of the recording: the captain
// looks up with the big hit.
const appears = { 'theories-3':inShot('theories',found)-timing('theories').lead/1000 };

function placement(shot, person) {
  if (person === 'hana' && facingFather.has(shot.id)) return 'right';
  if (shot.scene === 'signal') return 'left';
  if (shot.scene === 'blackout') return person === 'engineer' ? 'right' : 'left';
  // Keep Mara's headset and the soot on her cheek on the same side as in the bay.
  return person === 'pilot' ? 'right' : 'left';
}

// The speaker is on camera for every line, narration included, except where
// the picture is the point: the jump's count and the impact, the ship alone in
// the dark, the star behind the ringed planet, and the roll call, which shows
// each person as Sophia names them.
function side(shot, i) {
  const { person } = shot.lines[i];
  if (!faces[person] || shot.scene === 'reunion' || shot.scene === 'sweep' && i === 2 || shot.scene === 'rings' && i === 0 || (shot.id === 'crossing' && (i===3 || i===4))) return;
  return placement(shot, person);
}

// The spoken name leads the cut. The three introductions can share a
// recording or occupy separate lines. Only Sophia introduces the crew.
function listeners(shot, recordings) {
  if (shot.id !== 'preface') return [];
  const { starts } = openingAudio[shot.id];
  const marks = [];
  for (const [line, part] of shot.lines.entries()) {
    if (!part.narration || marks.length === introductions.length) break;
    const words = recordings['preface-'+line]?.[1];
    for (const {person, names, beat, echo} of introductions) {
      const name = names.find(word => Number.isFinite(words?.[word]));
      if (!name || marks.some(mark => mark.person === person)) continue;
      const start = starts[line] + words[name]/100;
      const reaction = person === 'captain' && Number.isFinite(words.father)
        ? starts[line] + words.father/100 : start;
      const said = word => Number.isFinite(words[word]) ? starts[line]+words[word]/100 : Infinity;
      marks.push({ person, line, start, reaction, thought:said(beat), echo:said(echo) });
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
      const { gazeX:x, gazeY:y } = listenerMark;
      // Mara listens from the far side without reversing the portrait.
      const look = mark.person === 'engineer' ? -.59-.46*colleague : x+(.34-x)*window;
      return { look,
        down:y+(.435-y)*panel-(.205+y)*window };
    };
    const watch = nods => watchListener(mark.person,i,focus,
      { accents:[mark.reaction-mark.start,at], busy:nods, longest:longestRest });
    // Sophia owns the left corner. Everyone she introduces shares the right.
    return { ...mark, end, placement: 'right', indices: [], lines: [],
      listening: true, watch };
  });
}

// Shoot adjacent sentences as one continuous take. Do not drift a face
// through a long pause just because the next line has the same speaker.
export function coverage(shot, tracks = new Map()) {
  return compose(shot,tracks,false);
}

// The primary camera cuts to each listener. The portrait overlay keeps
// Sophia's narration continuous in the opposite corner through the cuts.
export function portraitCuts(shot, tracks = new Map(), settings) {
  return compose(shot,tracks,true,settings);
}

/** The continuous English mix has its own acting times. Single-scene
 * passages and standalone auditions still follow their original tracks. */
export function filmPortraits(shot, tracks = new Map()) {
  return compose(shot,tracks,true,undefined,readings);
}

// A listener follows whoever speaks over the cut and nods at the end of
// some of their phrases. The film clock drives both bodies. An authored
// reaction is a gesture of its own: no nod begins within 1.5 s of it. A nod
// also needs time before the cut.
function listenerBody(cut, seed, speaker) {
  const ends = speaker.lines.flatMap(line => line.phrases).map(([,end]) => end)
    .filter(end => end >= cut.start && end < cut.end-1.3 &&
      [cut.reaction,cut.thought].every(acted => Math.abs(end+nodDelay-acted) >= 1.5));
  const body = createBodyTrack({ seed, period:cast[cut.person].period, follow:speaker.body, nods:ends });
  // No blink on the way down. One that began before is over by then.
  const eyes = cut.watch(answeringNods(seed,ends)
    .map(({ begins, lowest }) => [begins-.2-cut.start,lowest-cut.start]));
  return { body, eyes };
}

// Who is on camera from when to when, before anybody acts.
function turns(shot, includeNarrator, recordings = readings) {
  if (!matchesCut(shot)) return [];
  const { starts } = openingAudio[shot.id];
  const rollCall = listeners(shot,recordings);
  const cuts = [];
  for (const [i, { person, pause }] of shot.lines.entries()) {
    if (!includeNarrator && rollCall.some(cut => cut.line === i)) continue;
    const placement = side(shot,i);
    if (!placement) continue;
    const end = lineEnd(shot,i);
    // Stay on somebody who follows something in silence before the line.
    const holdReaction = !!filmScore[shot.id+'-'+i]?.before;
    const previous = holdReaction ? findLast(cuts, cut => cut.person === person) : cuts.at(-1);
    if (previous?.person === person && (holdReaction || previous.indices.at(-1) === i-1 && pause < 1.4)) {
      previous.indices.push(i);
      previous.end = end;
      previous.listens = !!filmScore[shot.id+'-'+i]?.listens;
    } else {
      cuts.push({ person, placement, indices:[i], start:starts[i], end, appears:appears[shot.id+'-'+i],
        listens:!!filmScore[shot.id+'-'+i]?.listens });
    }
  }
  // The channel has no outgoing dissolve. Let Sophia leave the frame
  // during the tail of her question, before the voice reel turns over.
  if (shot.id === 'distress' && cuts.length) cuts.at(-1).fadeBy = openingAudio.distress.duration;
  cuts.push(...rollCall);
  return cuts.sort((x, y) => x.start - y.start);
}

// What the silence before a line is about, by the word in the score: the moments
// of a shot at which something happens.
const followed = { count:dims };

// The series of events that somebody follows before one of their lines.
function watchedSeries(shot, cut) {
  return cut.lines.flatMap((line,i) => {
    if (!i || !line.follows) return [];
    const beats = followed[line.follows](shot).filter(at => at > cut.lines[i-1].end && at < line.start);
    return beats.length ? [{ beats, until:line.phrases[0]?.[0] ?? line.start }] : [];
  });
}

// This draw suits the count on the bridge: Sophia forms four numbers, her chin
// dips three times at uneven distances, and she grows still towards the end.
const watchingSeed = 12;

// What a person does while they follow something, to be added to their pose. The
// lips stay apart until the word takes over.
function watching(series) {
  const parts = series.map(({ beats, until }) => ({ watch:watchBeats({ beats, seed:watchingSeed }), until }));
  return time => {
    const sum = { squint:0, press:0, brow:0, inner:0, pitch:0, jaw:0 };
    for (const { watch, until } of parts) {
      const face = watch(time);
      face.jaw *= 1-ease((time-until)/.08);
      for (const key in sum) sum[key] += face[key];
    }
    return sum;
  };
}

function compose(shot,tracks,includeNarrator,settings,recordings) {
  const turnsFor = other => turns(other,includeNarrator,recordings ?? openingPerformances);
  const cuts = turnsFor(shot);
  if (includeNarrator) linkReturns(shot,cuts,turnsFor);
  const rollCall = cuts.filter(cut => cut.listening);
  const { starts } = openingAudio[shot.id] ?? {};
  for (const cut of cuts) {
    if (cut.listening) continue;
    cut.lines = cut.indices.map(i => {
      const clip = shot.id+'-'+i;
      const track = tracks.get(clip);
      const start = starts[i], end = lineEnd(shot,i);
      const line = planLine({ clip, person:cut.person, track, start, end, reading:recordings?.[clip],
        narration:shot.lines[i].narration },settings?.[clip]);
      line.motion = shot.lines[i].motion ?? (recordings && clip);
      return line;
    });
    // A face can be on screen before its first word and after its last one.
    cut.seen = shot.seen;
    if (cut.lines.every(({ aims }) => aims)) cut.turning = planTurns(aimsOf(shot,cut));
    // Everybody moves in their own way, and not the same way in every shot.
    // With this divisor nobody's movements add up to more than a portrait can
    // show. The breath keeps its place in the lines.
    const seed = seedOf([shot.id,cut.person,cut.indices[0]].join(' '))/56;
    const target = time => intent(shot,cut,time);
    // Whoever stays through a cut has been in the picture since the last turn.
    cut.looks = planLooks(cut.person,cut.lines,target,cut.arrival?.from,{ seen:cut.seen, turning:cut.turning });
    const breathSeed = faces[cut.person].column*.43 + cut.indices[0]*.59;
    const series = watchedSeries(shot,cut);
    if (series.length) cut.watching = watching(series);
    // The feeling of a further line comes up with the hand-over before it.
    cut.feeling = speakerFeeling(cut.lines,breathSeed+.11,cut.lines.slice(1).map(line => line.start-handover.brow));
    cut.body = speakerBody(cut.lines,seed,cast[cut.person],
      { breathSeed, turns:turnsOf(cut.looks), holds:series.map(({ beats }) => heldBreath(beats)),
        feltBrow:time => cut.feeling(time,target(time)).brow });
    cut.eyes = speakingEyes(cut.person,cut.lines,target,cut.looks);
    cut.mouth = speakerMouth(cut.lines,time => speakingLine(cut,time));
  }
  if (rollCall.length) {
    // The camera on a listener leaves the narrator out of its own list.
    const spoken = includeNarrator ? cuts : portraitCuts(shot,tracks,settings);
    rollCall.forEach((cut,i) => {
      const narrator = spoken.find(({indices}) => indices.includes(cut.line));
      Object.assign(cut,listenerBody(cut,i+.37,narrator));
      // The word that moves them once more also freshens what they feel.
      cut.feeling = createHeldFeeling({ seed:i+.48, changes:[cut.start,cut.reaction,cut.thought],
        beats:[{ at:cut.echo+answerDelay, size:1 }] });
      cut.lips = createSilentLips(i+.71);
    });
  }
  return cuts;
}

// How far the head moves on screen for each unit the acting asks for.
export const headGain = { turn:1.19, nod:1.08 };

function posture(cut, time, pose, trailing) {
  // The eyes lead, the neck takes up the turn, then the head settles.
  // Sample a short interval of the authored motion so a seek, a slow
  // frame and a replay all land on the same pose.
  const yaw = .58*pose.turn+.42*trailing.turn;
  const pitch = .68*pose.nod+.32*trailing.nod;
  const body = bodyPose(cut.body(time));
  return {
    breath:body.breath, nod:headGain.nod*pitch+body.nod, turn:headGain.turn*yaw+body.turn,
    incline:pose.incline+body.incline, lean:pose.lean+body.lean, brow:pose.brow+body.brow,
    squint:pose.squint+.08*Math.max(0,-pose.brow)+.16*Math.max(0,pose.smile)+.09*pose.press,
    arch:pose.arch+pose.inner*.22,
  };
}

// Seconds in which the face changes from the feeling of one line to that of the
// next, however short the pause: the old smile begins to leave during the last
// word, the lids follow and the brows change with the breath. Everything else
// takes the pause.
const handover = { smile:.8, asymmetry:.8, press:.8, squint:.57, brow:.38, arch:.38, tilt:.38, inner:.38 };
const longestHandover = Math.max(...Object.values(handover));

// The pose a line begins with. Every frame of a hand-over needs it.
const firstPoses = new WeakMap();
function firstPose(line) {
  if (!firstPoses.has(line)) firstPoses.set(line,(line.expression ?? line.intent)(line.start));
  return firstPoses.get(line);
}

// Whoever goes on to another line turns to its first look in the pause before it, or `turns` seconds
// before its first word if the notes of the line say so.
const setsOut = pause => Math.min(.5,Math.max(.2,.75*pause));

// Where the eyes and the head go through all lines of a cut. `glances` of a shot are looks in the
// silence around the lines, as { at, aim }.
function aimsOf(shot, cut) {
  const aims = cut.lines.flatMap((line,i) => {
    if (!i) return line.aims;
    const [first,...others] = line.aims, notes = filmScore[line.clip];
    return [{ ...first, at:line.start-(notes?.turns ?? setsOut(line.start-cut.lines[i-1].end)) },...others];
  });
  const glances = (shot.glances ?? []).filter(({ at }) => at >= (cut.seen?.[0] ?? cut.start));
  return [aims[0],...[...aims.slice(1),...glances].sort((a,b) => a.at-b.at)];
}

function intent(shot, cut, time) {
  const face = expressionAt(shot,cut,time);
  return cut.turning ? placed(face,cut.turning(time)) : face;
}

// The feeling on the face, with its share in the head, through all lines of a cut. Without a plan of the turns
// the places of the eyes and the head are in it, too.
function expressionAt(shot, cut, time) {
  const index = Math.max(0, findLastIndex(cut.lines,line => time >= line.start));
  const next = cut.lines[index+1];
  const line = cut.lines[index], pose = (line.expression ?? line.intent)(time);
  if (next) {
    const following = cut.indices[index+1];
    const pause = Math.max(.01,shot.lines[following].pause);
    if (time<=next.start-Math.max(longestHandover,pause)) return pose;
    const target = firstPose(next);
    for (const key in pose) {
      const span = Math.max(handover[key] ?? 0,pause);
      pose[key] += ease(1+(time-next.start)/span)*(target[key]-pose[key]);
    }
  }
  return pose;
}

// The shares of each control as lists, because every frame goes through them.
const reactions = Object.fromEntries(introductions.map(({ person, reactions:controls }) =>
  [person,Object.entries(controls).map(([control,shares]) => [control,Object.entries(shares)])]));

// The held feeling eases every reaction, and the next one makes it fresh again.
// Of the first reaction only two thirds may come back with the second. `age` is
// its age in seconds.
const easing = age => 1-.34*arrived((age-1)/.35);

// Seconds from a word to the middle of the answer to it.
const answerDelay = .5;

// The second answer: a third of the first, a moment after its word, and gone
// again within two and a half seconds.
const secondAnswer = age => .35*arrived((age-.25)/.08)*(1-ease((age-.9)/1.5));

// `age` counts from the name, `thought` from the word that moves them, `echo`
// from the later word that moves them once more.
function introduction(person, { age, thought, echo }) {
  const respond = ease((thought+.04)/.61);
  const stages = {
    constant:1,
    register:ease((age+.06)/.43),
    settle:ease((age-.08)/.62)*easing(age),
    nod:ease((age-.14)/.27)-ease((age-.41)/.44),
    respond:respond+secondAnswer(echo),
    glance:respond-ease((thought-1.32)/.54),
  };
  const face = {};
  for (const [control,shares] of reactions[person]) {
    face[control] = 0;
    for (const [stage,share] of shares) face[control] += share*stages[stage];
  }
  return face;
}

// Somebody who listens without a word keeps the lips lightly together.
const silentFace = { ...direction(null), ...subtext(null), ...articulation(null,0,0), press:.1 };

function listeningFace(cut, time) {
  const elapsed = time-cut.start;
  const { look, down, blink } = cut.eyes(elapsed);
  const authored = t => ({ ...silentFace,
    ...introduction(cut.person,{ age:t-cut.reaction, thought:t-cut.thought, echo:t-cut.echo }) });
  const pose = cut.feeling(time,authored(time),{ pose:authored(time-trail), ago:trail });
  const body = bodyPose(cut.body(time));
  return withinPainting({ ...pose, press:pose.press+cut.lips(elapsed),
    gazeX:look, gazeY:down, follow:lidFollow(cut.eyes,elapsed,down), blink,
    breath:body.breath, lean:body.lean, brow:pose.brow+body.brow,
    nod:pose.nod+body.nod, turn:pose.turn+body.turn, incline:pose.incline+body.incline },cut.person);
}

function speakingLine(cut,time) {
  return findLast(cut.lines,item => time >= item.start-.09) ?? cut.lines[0];
}

// The cheek rises after the lip corner and holds a little of the smile
// as the mouth relaxes. A stressed vowel alone never lifts the brows.
function crewExpression(pose, authored, trailing, person) {
  const lift = Math.max(0,authored.smile)-Math.max(0,trailing.smile);
  const notice = authored.brow-trailing.brow;
  // Sophia and the pilot lead a smile from opposite sides.
  pose.asymmetry -= (person==='hana' ? .34 : person==='pilot' ? -.23 : .12)*lift;
  pose.squint -= .31*lift;
  pose.arch += .19*notice;
  pose.incline += .12*lift;
}

// On the way from a rounded vowel to a spread one the cheeks resist
// the pull, then catch up. The jaw and consonant contacts belong to
// the recorded performance. All delays come from that same clock.
function crewSpeech(face, person) {
  const { wide, round, cheekPull, jaw, mandible, compression, dental, tongue } = face;
  const free = ease((jaw-.025)/.21)*(1-Math.max(compression,dental,tongue));
  const spread = wide*(1-round)-.48*round;
  const pull = free*(spread-cheekPull);
  const opening = free*(jaw-mandible);
  // Gather the corners early on an O. Sophia's smile holds them further
  // apart at rest so the movement has farther to go.
  const gather = free*round*(1-round)*(person==='hana' ? 1 : .56);
  face.round += .72*gather;
  face.wide *= 1-.52*free*round;
  face.pucker += .48*gather*(1-face.pucker);
  face.funnel += .41*gather*(1-face.funnel);
  face.asymmetry -= .12*pull+.052*opening;
  face.dimple = Math.max(0,face.dimple-.11*pull+.052*free*Math.max(0,cheekPull));
  face.raise = Math.max(0,Math.min(1,face.raise+free*.068*wide*(1-round)-.055*opening));
  face.depress = Math.max(0,Math.min(1,face.depress+.11*opening));
  face.forward += free*.09*round;
}

export function performanceAt(shot, cut, time) {
  if (cut.listening) return listeningFace(cut, time);
  const line = speakingLine(cut,time);
  const authored = intent(shot,cut,time);
  const trailing = intent(shot,cut,time-trail);
  const pose = cut.feeling(time,authored,{ pose:trailing, ago:trail });
  let base = { ...pose, ...posture(cut,time,pose,trailing), ...cut.eyes(time) };
  if (line.motion) crewExpression(base,authored,trailing,cut.person);
  const seen = cut.watching?.(time);
  if (seen) {
    for (const key of ['squint','press','brow','inner']) base[key] += seen[key];
    base.nod += seen.pitch/headRadians.nod;
  }
  // Now and then somebody who listens swallows: the lips press, the larynx goes up and comes back.
  const age = time-(findLast(shot.swallows ?? [],at => time >= at) ?? -Infinity);
  if (age < .95) {
    const strong = ease(age/.16)*(1-ease((age-.62)/.33));
    base.swallow = [strong,ease((age-.10)/.24)*(1-ease((age-.46)/.40))];
    base.press = Math.max(base.press ?? 0,.34*strong);
    base.nod -= .035*strong;
  }
  base = withinPainting(base,cut.person);
  if (cut.turning) {
    // The muscles that knit the brows follow the feeling alone. They are slow, and know nothing of syllables or blinks.
    base.frown = Math.max(0,-pose.brow);
    // The muscle that shuts the lids draws the brows down with them, softer and a little longer than the lids.
    const drawn = [-.09,-.06,-.03,0,.03,.06].reduce((sum,at) => sum+cut.eyes(time+at).blink,0)/6;
    base.brow -= .6*drawn*(.12+.34*Math.max(0,base.brow));
  }
  const face = cut.mouth(time,speakCloseup(line,time,base));
  if (line.motion) applyFilmActing(face,line,time);
  if (line.motion && line.sounds) crewSpeech(face,cut.person);
  // The wider opening counts: the breath before the word takes over. Lips that
  // only part show no gap. The lower one has to come along.
  if (seen?.jaw) {
    for (const [key,share] of [['jaw',1],['mandible',.75],['depress',.9]]) face[key] = Math.max(face[key],share*seen.jaw);
  }
  return face;
}

/** Whether somebody on camera in the shot before stays in the corner through the cut. */
export function staysThroughCut(shot) {
  // The menu picture is a shot without lines.
  if (!shot.lines) return false;
  const cuts = turns(shot,true);
  linkReturns(shot,cuts,other => turns(other,true));
  return cuts.some(({ arrival }) => arrival?.acrossCut);
}

// Following the gaze and choosing a blink sample both turns at several
// neighbouring instants. A speaking turn can give just the eyes at those
// instants without solving all the speech and body movement again.
function turnAt(shot, cut, ahead = 0) {
  const pose = t => performanceAt(shot,cut,t-ahead);
  const eyes = cut.listening ? pose : t => cut.eyes(t-ahead);
  return { pose, eyes };
}

/**
 * The face in the corner at a time, also in the pause before or after its turn. `cutsOf` gives
 * the portrait cuts of a shot. `joined` says that the shot before was just on screen.
 */
export function portraitPose(cutsOf, shot, cut, time, joined) {
  const { arrival, departure } = cut;
  const leaving = departure && time > departure.from;
  const arriving = arrival && (joined || !arrival.acrossCut) && time < returned(arrival);
  if (!leaving && !arriving) return performanceAt(shot,cut,time);
  const pause = leaving ? departure : arrival;
  const { shot:other, index, ahead } = pause.neighbour;
  const own = turnAt(shot,cut), neighbour = turnAt(other,cutsOf(other)[index],ahead);
  const [first,second] = leaving ? [own,neighbour] : [neighbour,own];
  return poseBetween(first.pose,second.pose,pause,time,first.eyes,second.eyes);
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
// into the silence and release the lips on the last sound.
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
  // The recording includes a small resting gap and pressure even in
  // silence. Crossfade these with the breath in the engine bay.
  for (const key of ['jaw','mandible','compression']) face[key] *= face.speech;
  return face;
}

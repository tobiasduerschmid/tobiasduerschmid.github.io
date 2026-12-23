import { drawLayers } from '../face-engine/hair-layers.mjs';
import { surfaceAtlas, surfacePixels } from './character-layers.mjs';
import { facing, receiverRig } from './receiver-rig.mjs';
import { receiverMesh, receiverStride } from './receiver-geometry.mjs';
import { receiverVertex, receiverFragment } from './receiver-skin.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { sceneTime, shotTime, timing } from './edit.mjs';
import { channelGaze } from './eye-motion.mjs';
import { characterMaterial } from './character-material.mjs';
import { faces } from './crew-geometry.mjs';
import { expressivePose } from '../face-engine/expression.mjs';
import { gazeArc, raisedTravel, sightline } from '../face-engine/pose-units.mjs';
import { createBodyTrack } from '../face-engine/body-track.mjs';
import { speechPhrases, speechStresses } from './articulation.mjs';
import { cast } from './crew-cast.mjs';

// The blocking and the voice can recruit the same muscle. Apply only
// the available travel when they agree. Opposing actions cancel normally.
function combine(a,b) {
  return a+b*(a*b>0 ? 1-Math.abs(a) : 1);
}

function ramp(t, from, to) {
  if (to <= from) return t >= from ? 1 : 0;
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

function blink(t, start, duration = .24) {
  const u = (t-start)/duration;
  return ramp(u,0,.285)*(1-ramp(u,.39,1));
}

function hold(t, begin, arrive, release, end) {
  return ramp(t,begin,arrive)-ramp(t,release,end);
}

// Malik tells the captain his daughter is calling. He checks the private
// channel, then listens to Sophia.
export function captain(t) {
  const down = hold(t,1.22,1.36,5.97,6.13);
  const listen = hold(t,.31,1.51,5.97,7.86);
  // With his finger already planted, the eyes can scan the display
  // without the wrist following every change of attention. Hold one
  // inclination until her voice draws him back up.
  const bow = hold(t,1.51,2.71,6.26,7.78);
  // He was expecting a routine call. The word “daughter” stops the
  // downward turn, then he presses the earpiece to listen in private.
  const name = hold(t,2.59,2.92,3.21,3.84);
  const brace = hold(t,3.69,4.24,5.73,6.46);
  const grip = hold(t,2.89,3.59,6.66,8.23);
  // He checks the channel as Malik names it. The voice he recognises
  // comes in on “Watching this star”, before he looks up from the display.
  const scan = hold(t,3.68,3.78,5.16,5.25);
  const strain = hold(t,4.03,4.51,5.83,6.40);
  const catchBreath = hold(t,5.88,6.64,7.34,9.35);
  // Catch her voice on the blink. The slower head lift follows it.
  const find = ramp(t,5.99,6.13);
  const recognize = ramp(t,6.08,7.01);
  const search = hold(t,6.34,6.46,7.37,7.56);
  const sigh = ramp(t,7.34,8.82);
  const inhale = .3*hold(t,-.4,1.08,1.42,3.78)+.81*catchBreath+.26*name
    -.25*sigh+.43*hold(t,9.63,10.65,11.36,12.84)+.61*hold(t,13.04,13.66,13.78,15.15);
  // A held gaze while she asks, then a small nod as he decides.
  // He meets Sophia on the camera side of the display as he answers.
  const locate = hold(t,8.33,8.46,10.74,10.88);
  const relief = hold(t,7.35,8.07,8.58,9.61);
  const question = ramp(t,11.06,11.86);
  const weigh = hold(t,9.48,10.54,10.99,11.90);
  const nod = hold(t,13.23,13.66,13.71,14.45);
  const answer = ramp(t,13.37,14.14);
  const meet = ramp(t,13.25,13.39);
  // The early part of the camera move runs faster than real time.
  const lids = blink(t,1.33,.32)+blink(t,5.92,.263)+blink(t,10.69,.265);
  return {
    head: [-.028*bow+.014*recognize-.009*weigh-.015*nod+.005*answer,
      .019*bow-.014*recognize+.009*question,
      .009*listen-.006*recognize+.008*question, .39*inhale],
    eyes: [-.39*down-.13*scan+.26*find+.09*search-.14*locate-.15*question+.91*meet,
      .48*down+.05*scan-.31*find+.08*sigh+.13*locate+.12*question-.09*meet,
      lids, .38*recognize-.10*listen+.21*name-.12*strain-.24*sigh+.07*relief-.09*question+.1*answer],
    action: [.21*listen+.52*grip+.16*question,
      .03-.73*brace+.11*catchBreath-.45*weigh-.31*question,
      -.05*listen+.04*sigh+.19*relief-.08*weigh-.12*question+.15*answer, recognize],
    emotion: [.35*name+.23*recognize+.39*weigh+.48*question-.43*answer, .21*search-.15*question,
      .24*strain+.36*relief+.22*weigh-.14*catchBreath+.11*answer, .22*recognize-.17*answer],
  };
}

// When the fans restart, Minho listens to the pulse beneath the static.
// The same set appears in two scenes, but he only hears Sophia in the first.
export function restored(t) {
  const release = hold(t,3.92,5.12,8.83,9.48);
  const relief = hold(t,6.24,7.09,8.68,9.34);
  const pulse = ramp(t,9.42,10.12);
  const seek = ramp(t,9.26,9.37);
  const focus = ramp(t,11.61,11.74);
  const breath = -.31*release+.33*pulse;
  return {
    head: [-.028+.042*release-.054*pulse, .024*pulse, .017*relief-.019*pulse, breath],
    eyes: [-.15-.37*seek+.29*focus, .08-.25*release+.42*seek-.38*focus,
      blink(t,1.48)+blink(t,4.07,.29)+blink(t,6.83,.20)+blink(t,9.18,.22)+blink(t,12.57),
      .23*relief-.25*pulse+.34*focus],
    action: [.38-.32*release+.63*pulse, .04+.12*focus, .36*relief-.19*pulse, pulse],
  };
}

// Map the two speakers' recorded beats onto the camera once. A retake
// can shift a look or a breath without changing the length of a blink.
function engineeringMarks() {
  const id = 'air-loss';
  const lead = timing(id).lead/1000;
  const {starts,duration} = openingAudio[id];
  // Keep repeated words local to their line. If a retake loses an
  // alignment, keep that beat at its relative place within the take.
  const cues = [
    {jump:.04, breaker:.23, we:.45, oxygen:.6},
    {backup:.14},
    {no:.01, it:.22, yesterday:.31, i:.55, myself:.68},
    {cabins:.03, twenty:.36, reserve:.68},
  ];
  const marks = {};
  for (const [i,line] of cues.entries()) {
    const start = starts[i] ?? duration;
    const length = (starts[i+1] ?? duration)-start;
    const words = openingPerformances[id+'-'+i]?.[1];
    for (const [word,fraction] of Object.entries(line)) {
      const offset = words?.[word] == null ? fraction*length : words[word]/100;
      marks[word] = sceneTime(id,lead+start+offset);
    }
  }
  return marks;
}

const reportMarks = engineeringMarks();

export function engineeringPose(t) {
  const { jump, breaker, we, oxygen, backup, no, it, yesterday, i, myself,
    cabins, twenty, reserve } = reportMarks;
  // Read the breaker below her left hand. Her eyes lead the head to
  // the dial, then come back up before the second part of the report.
  const check = hold(t,jump-.64,jump-.52,we-.23,we-.1);
  const readout = hold(t,breaker-.35,breaker-.25,we-.45,we-.34);
  const turn = hold(t,jump-.48,breaker-.39,we-.09,we+.71);
  const listen = hold(t,jump-.84,jump+.19,oxygen+.46,backup-.29);
  const brace = hold(t,oxygen-.14,oxygen+.34,oxygen+.9,backup-.48);
  // Verify the backup on the other bank. She already knows the answer
  // by the time she looks back. A single small shake accompanies “No”.
  const glance = hold(t,backup-.34,backup-.22,no-.91,no-.78);
  const failure = hold(t,backup-.13,backup+.58,no-.46,no+.37);
  const question = hold(t,backup-.12,backup+.25,backup+.95,no-.44);
  const refuse = hold(t,no-.28,no+.09,no+.12,no+.55)
    -.65*hold(t,no+.11,no+.56,no+.58,it+.12);
  const steady = hold(t,no-.56,no-.08,it-.32,it+.22);
  // She remembers the test, then has to say who ran it. Keep the
  // glance down through “myself”, returning to the captain in the gap.
  const doubt = hold(t,it-.12,yesterday-.03,i-.41,i+.44);
  const log = hold(t,i-.58,i-.43,myself+.62,myself+.76);
  const recall = hold(t,i-.34,i+.33,myself+.63,cabins-.24);
  const resolve = ramp(t,myself+.74,cabins-.19);
  const count = hold(t,twenty-.19,twenty+.25,reserve-.03,reserve+.42);
  // Finish on the reserve gauge. It stays there through the dissolve.
  const gauge = ramp(t,reserve-.12,reserve+.03);
  // Her raised eyeline meets the camera between instrument checks.
  const contact = (1-check)*(1-glance)*(1-log)*(1-gauge);
  const sink = ramp(t,reserve+.09,reserve+.8);
  const press = ramp(t,reserve+.03,reserve+.6);
  const report = .66*hold(t,-.4,jump-.2,jump,breaker+.63)
    +.46*hold(t,we-.37,we-.04,we+.06,backup-.51);
  const answer = .66*hold(t,backup-.21,backup+.89,no-.29,no+.61)
    +.37*hold(t,it-.47,it-.04,it+.08,i-.62)
    +.36*hold(t,i-.59,i-.08,i+.04,myself+.91);
  const breath = report+answer+.49*hold(t,cabins-.8,twenty-.18,reserve,reserve+1.78)-.28;
  const blinkAt = blink(t,we-.37,.215)+blink(t,no-.71,.235)
    +blink(t,i-.69,.26)+blink(t,reserve-.23,.22);
  return {
    head: [-.078*turn+.018*listen-.012*brace-.047*failure+.019*steady+.008*breath
        -.054*recall+.016*resolve+.019*count-.075*sink,
      .072*turn-.045*failure+.051*refuse+.028*recall+.046*sink,
      -.026*listen+.021*failure-.012*refuse+.016*recall, breath],
    eyes: [-.87*check+.22*readout+.68*glance-.12*steady-.66*log+.13*resolve-.79*gauge+.44*contact,
      1.07*check+.9*glance-.09*listen+.91*log-.13*count+1.02*gauge+.22*contact,
      blinkAt, .15*listen-.26*brace-.26*failure+.17*steady+.29*count-.26*sink+.22*question],
    action: [listen+.1*brace+.48*failure+.32*resolve-.21*sink, .07-.25*brace+.23*failure+.12*breath-.16*steady,
      -.12*brace-.16*failure-.11*doubt-.23*sink,press],
    // The question lands while she checks the gauge. The inner brows
    // lift as she remembers the test, then settle into concentration.
    emotion: [.33*question+.29*doubt+.24*recall+.31*count+.53*sink,
      .24*question-.17*doubt+.12*recall+.13*count,
      .17*brace+.26*failure+.13*doubt+.16*steady-.25*count+.17*sink,
      -.16*failure+.16*recall-.18*sink],
  };
}

// What the authored cues leave out: a resting breath and the small movements
// of a head between two cues. Both run on real time since the picture
// began, because the scene clock is up to one and a half times as fast.
// The voice clock would jump at the splice before Minho's reply.

// The lines this person speaks in a picture. Others keep them silent.
function speakingBody({ phase, period, energy }, id, lines) {
  const lead = timing(id).lead/1000;
  const { starts, duration } = openingAudio[id];
  const spoken = lines.map(i => [id+'-'+i,lead+starts[i],lead+(starts[i+1] ?? duration)]);
  return createBodyTrack({ seed:phase, period, energy,
    phrases:spoken.flatMap(line => speechPhrases(...line)),
    beats:spoken.flatMap(line => speechStresses(...line)) });
}

// This seed starts his resting breath in step with the breaths authored for
// him. Half a breath later the two cancel and his chest stands still.
const { period, energy } = cast.captain;
const listeningCaptain = createBodyTrack({ seed:3.09, period, energy });
const acts = {
  distress:{ pose:captain, seed:cast.captain.phase, body:listeningCaptain },
  restored:{ pose:restored, seed:cast.captain.phase, body:listeningCaptain },
  'air-loss':{ pose:engineeringPose, seed:cast.engineer.phase,
    body:speakingBody(cast.engineer,'air-loss',[0,2]) },
};
function pictureOf(scene, restored) {
  if (scene !== 'signal') return 'air-loss';
  return restored ? 'restored' : 'distress';
}

export function receiverLife(scene, sceneSeconds, restored = false) {
  const id = pictureOf(scene,restored);
  const { breath, pitch, yaw, roll, brow } = acts[id].body(shotTime(id,sceneSeconds));
  return { breath, pitch, yaw, roll, brow };
}

// The eyes rest and leap in real time as well.
export function receiverGaze(scene, restored = false) {
  const id = pictureOf(scene,restored);
  const { pose, seed } = acts[id];
  const gaze = channelGaze(time => pose(sceneTime(id,time)),{ seed });
  return sceneSeconds => gaze(shotTime(id,sceneSeconds));
}

// The authored cues and the life between them, before the voice.
export function receiverPerformance(scene, sceneSeconds, restored = false) {
  const performance = acts[pictureOf(scene,restored)].pose(sceneSeconds);
  const life = receiverLife(scene,sceneSeconds,restored);
  const [pitch,yaw,roll,breath] = performance.head;
  // The rig lifts the chin and turns to the left of the picture for a
  // positive angle, the body track does the opposite. The shot is a tight
  // three-quarter view with both hands engaged, so keep the large turn in
  // the eye line and let the neck follow it. An authored breath takes over
  // from the resting one.
  performance.head = [.72*(pitch-life.pitch),.64*(yaw-life.yaw),.80*(roll+life.roll),
    breath+2*(life.breath-.5)*(1-Math.min(1,Math.abs(breath)))];
  performance.eyes[3] = combine(performance.eyes[3],life.brow);
  return performance;
}

function upload(gl, scene, prepared, compact) {
  const { actor, points, indices, hairCount, axes } = prepared ?? receiverMesh(scene,compact);
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
  for (const [index,width,offset] of [[0,4,0],[1,4,4],[2,4,8],[3,4,12],[4,1,16],[5,4,17]]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,width,gl.FLOAT,false,receiverStride*4,offset*4);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  const layers=surfaceAtlas(gl,prepared?.pixels ?? surfacePixels(scene,document.createElement('canvas')));
  return { actor, axes, layers, rig:receiverRig(actor), array, hairCount, count:indices.length,
    type:indices.BYTES_PER_ELEMENT===4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
}

export function createReceiver(gl, compile, compact=false) {
  const material=characterMaterial(gl,compact);
  const pass = compile(gl,receiverFragment,receiverVertex);
  if (!pass) throw new Error('Listening performance program unavailable');
  let uniforms;
  const models = new Map();
  const gazes = { signal:receiverGaze('signal'), restored:receiverGaze('signal',true), blackout:receiverGaze('blackout') };
  function prepare(scene, prepared) {
    if (scene !== 'signal' && scene !== 'blackout') return;
    if (!models.has(scene)) models.set(scene,upload(gl,scene,prepared,compact));
    return models.get(scene);
  }
  function draw(seconds, textures, scene='signal', speech) {
    const model = prepare(scene);
    if (!model) return;
    // Query uniforms only after preloading has had a chance to link the program.
    const u = pass.uniforms;
    if (!uniforms) {
      uniforms = {};
      for (const name of ['bindings','eyes','action','anatomy','nose','speaking','chestBone',
          'skull','handBone','forearm','sleeve','upperBrace','lowerBrace',
          'lips','tissue','mandible','dental','tongue','posture','emotion','shaping','lidTarget','headTurn']) {
        uniforms[name] = gl.getUniformLocation(pass.program,name);
      }
    }
    const { actor, array, count } = model;
    const isCaptain = scene === 'signal';
    const afterRepair = isCaptain && !!speech?.restored;
    const performance = receiverPerformance(scene,seconds,afterRepair);
    gl.useProgram(pass.program);
    material(pass.program,scene);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,model.layers);
    gl.uniform1i(uniforms.bindings,1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(scene));
    gl.uniform1i(u.plate,0);
    // Speech uses the sound clock. The hand, eyes and weight bearing
    // arm keep following the shot's slower camera choreography.
    const response=faces[isCaptain ? 'captain' : 'engineer'].response;
    const face = expressivePose({...speech,blink:performance.eyes[2]},response);
    // Retain the eyeline and blinks of the wide shot. Let the recorded
    // phrase colour the expression without moving the whole body.
    if (!isCaptain || face.reply) {
      performance.eyes[3] = combine(performance.eyes[3],.67*face.brow);
      if (!isCaptain) performance.action[3] = combine(performance.action[3],face.press);
      // Leave the portrait's nods out. Mara's own body track already marks
      // her words, and the private reply has its own decision nod.
    }
    const bones=model.rig(performance.head,performance.action[0]);
    gl.uniformMatrix4fv(uniforms.chestBone,false,bones.chest);
    gl.uniformMatrix4fv(uniforms.handBone,false,bones.hand);
    for (const key of ['skull','sleeve','forearm','upperBrace','lowerBrace']) {
      if (bones[key]) gl.uniformMatrix4fv(uniforms[key],false,bones[key]);
    }
    gl.uniform1f(uniforms.speaking,isCaptain ? face.reply ?? 0 : 1);
    // Counter the head movement after the eyes have acquired a point in
    // the cabin. Ask the skull, because the chest under it turns as well.
    const gazeAt = gazes[afterRepair ? 'restored' : scene];
    const lidArc = gazeArc.receiverY*(isCaptain ? 1 : raisedTravel);
    const gaze = sightline(gazeAt(seconds),facing(bones.skull),lidArc);
    performance.eyes.splice(0,2,...gaze.look);
    gl.uniform2fv(uniforms.headTurn,gaze.counter);
    gl.uniform1f(uniforms.lidTarget,gaze.lid);
    const [inner,tilt,squint,arch]=performance.emotion ?? [0,0,0,0];
    gl.uniform4f(uniforms.emotion,combine(inner,face.inner),combine(tilt,face.tilt),
      combine(squint,face.squint),combine(arch,face.arch ?? 0));
    gl.uniform4f(uniforms.shaping,face.pucker ?? 0,face.funnel ?? 0,face.compression ?? 0,face.dimple ?? 0);
    // The oblique lens foreshortens small openings. Preserve contact
    // and the full-open pose while recovering the softer syllables.
    // At rest the engineer breathes through slightly parted lips.
    // Hand control back to the phonemes before a word can start.
    const listen = isCaptain ? 0 : 1-(face.speech ?? 0);
    const rest = listen*(1-Math.min(1,performance.action[3]))*
      (.135+.045*performance.head[3]+.18*Math.max(0,performance.action[1]));
    const gap = (face.jaw ?? 0)+rest;
    // The engineering plate is already parted. Keep the recorded
    // aperture close to the solve even on strongly rounded vowels.
    const round = face.round ?? 0;
    const opening = isCaptain ? .36 : .14+.18*round*round;
    gl.uniform4f(uniforms.lips,gap*(1+opening*(1-gap)),face.wide ?? 0,round,face.smile ?? 0);
    gl.uniform4f(uniforms.tissue,face.raise ?? 0,face.depress ?? 0,face.asymmetry ?? 0,face.cheekPull ?? 0);
    gl.uniform3f(uniforms.mandible,(face.mandible ?? 0)+rest*.72,face.lateral ?? 0,face.forward ?? 0);
    gl.uniform3f(uniforms.posture,performance.head[0],performance.head[1],performance.head[3]);
    gl.uniform1f(uniforms.dental,face.dental ?? 0);
    gl.uniform1f(uniforms.tongue,face.tongue ?? 0);
    gl.uniform4fv(uniforms.nose,actor.nose);
    gl.uniform1f(u.time,seconds);
    gl.uniform1f(u.phase,isCaptain ? 0 : 1);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.uniformMatrix3fv(uniforms.anatomy,false,model.axes);
    for (const key of ['eyes','action']) gl.uniform4fv(uniforms[key],performance[key]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(array);
    drawLayers(gl,count,model.hairCount,model.type);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE,gl.ZERO);
  }
  draw.prepare = prepare;
  draw.ready = scene => models.has(scene);
  return draw;
}

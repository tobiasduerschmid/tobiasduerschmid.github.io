import { surfaceAtlas, surfacePixels } from './character-layers.mjs';
import { receiverRig } from './receiver-rig.mjs';
import { receiverMesh, receiverStride } from './receiver-geometry.mjs';
import { receiverVertex, receiverFragment } from './receiver-skin.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { sceneTime, timing } from './edit.mjs';
import { channelGaze } from './eye-motion.mjs';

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
function captain(t) {
  const down = hold(t,1.22,1.36,5.97,6.13);
  const listen = hold(t,.31,1.51,5.97,7.86);
  const bow = hold(t,1.48,2.38,6.22,7.55);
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
  // His eyes lead the upward turn into the reply.
  const locate = hold(t,8.33,8.46,10.74,10.88);
  const relief = hold(t,7.35,8.07,8.58,9.61);
  const question = ramp(t,11.06,11.86);
  const weigh = hold(t,9.48,10.54,10.99,11.90);
  const nod = hold(t,13.18,13.52,13.55,14.16);
  const answer = ramp(t,13.37,14.14);
  const meet = ramp(t,13.25,13.39);
  const lids = blink(t,1.33,.203)+blink(t,5.92,.225)+blink(t,10.69,.265);
  return {
    head: [-.066*bow+.021*name-.014*brace+.052*recognize-.031*sigh+.006*inhale+.014*relief-.039*weigh-.023*nod+.014*answer,
      .045*bow+.012*grip-.041*recognize+.024*weigh+.017*question,
      .019*listen+.018*strain-.012*recognize+.019*relief+.014*question, inhale+.29*relief],
    eyes: [-.46*down-.16*scan+.32*find+.14*search-.19*locate-.23*question-.14*meet,
      .63*down+.06*scan-.47*find+.15*sigh+.18*locate+.17*question-.27*meet,
      lids, .48*recognize-.14*listen+.34*name-.15*strain-.29*sigh+.12*relief-.12*question+.14*answer],
    action: [.43*listen+.68*grip+.18*strain+.25*catchBreath+.21*relief+.26*question,
      .03+.19*name-1.08*brace+.40*catchBreath+.09*sigh-.47*relief-.99*weigh-.32*question,
      -.07*listen+.05*sigh+.31*relief-.15*weigh-.18*question+.22*answer, recognize],
    emotion: [.25*name+.21*recognize+.32*weigh+.41*question-.24*answer, .18*search-.11*question,
      .18*strain+.29*relief+.18*weigh-.1*catchBreath, .14*recognize],
  };
}

// When the fans restart, Minho listens to the pulse beneath the static.
// The same set appears in two scenes, but he only hears Sophia in the first.
function restored(t) {
  const release = hold(t,3.92,5.12,8.83,9.48);
  const relief = hold(t,6.24,7.09,8.68,9.34);
  const pulse = ramp(t,9.42,10.12);
  const seek = ramp(t,9.26,9.37);
  const focus = ramp(t,11.61,11.74);
  const breath = .37*Math.sin(1.19*t)-.31*release+.33*pulse;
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
    eyes: [-.87*check+.22*readout+.68*glance-.12*steady-.66*log+.13*resolve-.79*gauge,
      1.07*check+.9*glance-.09*listen+.91*log-.13*count+1.02*gauge,
      blinkAt, .15*listen-.26*brace-.26*failure+.17*steady+.29*count-.26*sink+.22*question],
    action: [listen+.1*brace+.48*failure+.32*resolve-.21*sink, .07-.25*brace+.23*failure+.12*breath-.16*steady,
      -.12*brace-.16*failure-.11*doubt-.23*sink,press],
    emotion: [.21*question+.16*doubt+.26*count+.49*sink, .18*question-.11*doubt+.13*count,
      .12*brace+.17*failure+.09*doubt+.1*steady-.21*count+.16*sink, -.11*failure-.14*sink],
  };
}

function upload(gl, scene, prepared) {
  const { actor, points, indices } = prepared ?? receiverMesh(scene);
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
  for (const [index,width,offset] of [[0,4,0],[1,4,4],[2,4,8],[3,4,12],[4,1,16]]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,width,gl.FLOAT,false,receiverStride*4,offset*4);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  const layers=surfaceAtlas(gl,prepared?.pixels ?? surfacePixels(scene,document.createElement('canvas')));
  return { actor, layers, rig:receiverRig(actor), array, count:indices.length };
}

export function createReceiver(gl, compile) {
  const pass = compile(gl,receiverFragment,receiverVertex);
  if (!pass) throw new Error('Listening performance program unavailable');
  let uniforms;
  const models = new Map();
  const sightlines = new Map([captain, restored, engineeringPose].map(act => [act, channelGaze(act)]));
  function prepare(scene, prepared) {
    if (scene !== 'signal' && scene !== 'blackout') return;
    if (!models.has(scene)) models.set(scene,upload(gl,scene,prepared));
    return models.get(scene);
  }
  function draw(seconds, textures, scene='signal', speech) {
    const model = prepare(scene);
    if (!model) return;
    // Query uniforms only after preloading has had a chance to link the program.
    const u = pass.uniforms;
    if (!uniforms) {
      uniforms = {};
      for (const name of ['bindings','eyes','action','joint','nose','speaking','chestBone',
          'skull','handBone','forearm','sleeve','upperBrace','lowerBrace',
          'lips','tissue','mandible','dental','tongue','posture','emotion','shaping','lidTarget']) {
        uniforms[name] = gl.getUniformLocation(pass.program,name);
      }
    }
    const { actor, array, count } = model;
    const isCaptain = scene === 'signal';
    const act = !isCaptain ? engineeringPose : speech?.restored ? restored : captain;
    const performance = act(seconds);
    gl.useProgram(pass.program);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,model.layers);
    gl.uniform1i(uniforms.bindings,1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(scene));
    gl.uniform1i(u.plate,0);
    // Speech uses the sound clock. The hand, eyes and weight bearing
    // arm keep following the shot's slower camera choreography.
    const face = speech ?? {};
    // Retain the eyeline and blinks of the wide shot. Let the recorded
    // phrase colour the expression without moving the whole body.
    if (!isCaptain || face.reply) {
      performance.eyes[3] += .67*(face.brow ?? 0);
      if (!isCaptain) performance.action[3] += face.press ?? 0;
      performance.head[0] -= .046*(face.nod ?? 0);
      performance.head[2] += .021*(face.incline ?? 0);
    }
    // The shot is a tight three-quarter view with both hands engaged.
    // Keep the large turn in the eye line and let the neck follow it.
    performance.head[0] *= .72;
    performance.head[1] *= .64;
    performance.head[2] *= .80;
    const bones=model.rig(performance.head,performance.action[0]);
    gl.uniformMatrix4fv(uniforms.chestBone,false,bones.chest);
    gl.uniformMatrix4fv(uniforms.handBone,false,bones.hand);
    for (const key of ['skull','sleeve','forearm','upperBrace','lowerBrace']) {
      if (bones[key]) gl.uniformMatrix4fv(uniforms[key],false,bones[key]);
    }
    gl.uniform1f(uniforms.speaking,isCaptain ? face.reply ?? 0 : 1);
    // The receiver cameras use signed rotation in radians. Counter the
    // head movement after the eyes have acquired a point in the cabin.
    const gaze = sightlines.get(act)(seconds);
    const pitch = 3.86*performance.head[0];
    performance.eyes[0] = gaze.look+3.25*performance.head[1];
    performance.eyes[1] = gaze.down+pitch;
    gl.uniform1f(uniforms.lidTarget,gaze.follow+pitch);
    const [inner,tilt,squint,arch]=performance.emotion ?? [0,0,0,0];
    gl.uniform4f(uniforms.emotion,inner+(face.inner ?? 0),tilt+(face.tilt ?? 0),
      squint+(face.squint ?? 0),arch+(face.arch ?? 0));
    gl.uniform4f(uniforms.shaping,face.pucker ?? 0,face.funnel ?? 0,face.compression ?? 0,face.dimple ?? 0);
    // The oblique lens foreshortens small openings. Preserve contact
    // and the full-open pose while recovering the softer syllables.
    // At rest the engineer breathes through slightly parted lips.
    // Hand control back to the phonemes before a word can start.
    const listen = isCaptain ? 0 : 1-(face.speech ?? 0);
    const rest = listen*(1-Math.min(1,performance.action[3]))*
      (.135+.045*performance.head[3]+.18*Math.max(0,performance.action[1]));
    const gap = (face.jaw ?? 0)+rest;
    // Preserve both contact and full gape. The narrower projected
    // vowel in the engineering camera needs more vertical clearance.
    const round = face.round ?? 0;
    const opening = isCaptain ? .36 : .48+.49*round*round;
    gl.uniform4f(uniforms.lips,gap*(1+opening*(1-gap)),face.wide ?? 0,round,face.smile ?? 0);
    gl.uniform3f(uniforms.tissue,face.raise ?? 0,face.depress ?? 0,face.asymmetry ?? 0);
    gl.uniform3f(uniforms.mandible,(face.mandible ?? 0)+rest*.72,face.lateral ?? 0,face.forward ?? 0);
    gl.uniform3f(uniforms.posture,performance.head[0],performance.head[1],performance.head[3]);
    gl.uniform1f(uniforms.dental,face.dental ?? 0);
    gl.uniform1f(uniforms.tongue,face.tongue ?? 0);
    gl.uniform4fv(uniforms.nose,actor.nose);
    gl.uniform1f(u.time,seconds);
    gl.uniform1f(u.phase,isCaptain ? 0 : 1);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.uniform3fv(uniforms.joint,actor.joint);
    for (const key of ['eyes','action']) gl.uniform4fv(uniforms[key],performance[key]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(array);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  }
  draw.prepare = prepare;
  draw.ready = scene => models.has(scene);
  return draw;
}

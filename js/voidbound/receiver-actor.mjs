import { drawLayers } from '../face-engine/hair-layers.mjs';
import { surfaceAtlas, surfacePixels } from './character-layers.mjs';
import { facing } from '../face-engine/neck.mjs';
import { receiverRig } from './receiver-rig.mjs';
import { receiverMesh, receiverStride } from './receiver-geometry.mjs';
import { receiverVertex, receiverFragment } from './receiver-skin.mjs';
import { openingAudio } from './opening-cues.mjs';
import { sceneTime, shotTime, timing } from './edit.mjs';
import { channelGaze } from './eye-motion.mjs';
import { characterMaterial } from './character-material.mjs';
import { faces } from './crew-geometry.mjs';
import { expressivePose } from '../face-engine/expression.mjs';
import { gazeArc, globeRadius, raisedTravel, sightline } from '../face-engine/pose-units.mjs';
import { createBodyTrack } from '../face-engine/body-track.mjs';
import { followed } from '../face-engine/soft-move.mjs';
import { speechPhrases } from './articulation.mjs';
import { cast } from './crew-cast.mjs';
import { reportBlink, reportBody, reportFace, reportLook } from './engineer-report.mjs';
import { arcLight } from './bay-light.mjs';
import { surfaces, width, height } from './receiver-surfaces.mjs';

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

// What the authored cues leave out: a resting breath and the small movements
// of a head between two cues. Both run on real time since the picture
// began, because the scene clock is up to one and a half times as fast.
// The voice clock would jump at the splice before Minho's reply.

// This seed starts his resting breath in step with the breaths authored for
// him. Half a breath later the two cancel and his chest stands still.
const { captain:minho, engineer:mara } = cast;
const listening = createBodyTrack({ seed:3.09, period:minho.period, energy:minho.energy });

// Mara takes a new place with each phrase of her own two lines. Her report
// already marks the words.
const lines = [0,2].flatMap(line => {
  const { starts } = openingAudio['air-loss'], lead = timing('air-loss').lead/1000;
  return speechPhrases('air-loss-'+line,lead+starts[line],lead+starts[line+1]);
});
const reporting = createBodyTrack({ seed:mara.phase, period:mara.period, energy:mara.energy, phrases:lines });

// Minho's cues turn the head the other way round. The shot is a tight
// three-quarter view with his hand on the earpiece, so keep the large turn in
// the eye line and let the neck follow a part of it. The small movements in
// between may be larger, or he would sit still. An authored breath takes over
// from the resting one.
function listens(cues) {
  return (sceneSeconds,life) => {
    const { head:[lift,left,tilt,breath], eyes, action, emotion = [0,0,0,0] } = cues(sceneSeconds);
    const body = { nod:.8*life.pitch-.42*lift, turn:.7*life.yaw-.42*left, tilt:.8*life.roll+.6*tilt,
      breath:breath+2*(life.breath-.5)*(1-Math.min(1,Math.abs(breath))), press:action[0] };
    return { body, curls:body, eyes, action, emotion };
  };
}

// The restless part of Mara's body passes through the same muscles as the
// acted one, so that nothing in her starts with a jerk. `late` is as far as her
// raised arm has followed the head.
function engineerBody(seconds) {
  const body = reportBody(seconds), life = followed(reporting,seconds,.045);
  const alive = pose => ({ ...pose, nod:pose.nod+life.pitch, turn:pose.turn+life.yaw, tilt:pose.tilt+life.roll });
  return { ...alive(body), late:alive(body.late) };
}
function reports(seconds) {
  const { brow, inner, tilt, lids, corners, press, part } = reportFace(seconds);
  return { body:engineerBody(seconds), curls:engineerBody(seconds-.09),
    eyes:[...reportLook(seconds),reportBlink(seconds),brow],
    action:[0,part,corners,press], emotion:[inner,tilt,lids,0] };
}

// `eyes` starts with the point somebody looks at, `explore` is how far their
// eyes move about on it.
const acts = {
  distress:{ perform:listens(captain), eyes:t => captain(t).eyes, life:listening, seed:minho.phase, explore:1 },
  restored:{ perform:listens(restored), eyes:t => restored(t).eyes, life:listening, seed:minho.phase, explore:1 },
  'air-loss':{ perform:reports, eyes:reportLook, life:reporting, seed:mara.phase, explore:1.8 },
};
function pictureOf(scene, restored) {
  if (scene !== 'signal') return 'air-loss';
  return restored ? 'restored' : 'distress';
}

/** Real seconds since the picture began. The scene clock follows the words. */
export function receiverSeconds(scene, sceneSeconds, restored = false) {
  return shotTime(pictureOf(scene,restored),sceneSeconds);
}

export function receiverLife(scene, sceneSeconds, restored = false) {
  return acts[pictureOf(scene,restored)].life(receiverSeconds(scene,sceneSeconds,restored));
}

// The eyes rest and leap in real time as well.
export function receiverGaze(scene, restored = false) {
  const id = pictureOf(scene,restored);
  const { eyes, seed, explore } = acts[id];
  const gaze = channelGaze(time => ({ eyes:eyes(sceneTime(id,time)) }),{ seed, explore });
  return sceneSeconds => gaze(shotTime(id,sceneSeconds));
}

// The authored cues and the life between them, before the voice. `body` is a
// pose for the rig, `curls` the one that her loose hair has reached so far.
export function receiverPerformance(scene, sceneSeconds, restored = false) {
  const life = receiverLife(scene,sceneSeconds,restored);
  const performance = acts[pictureOf(scene,restored)].perform(sceneSeconds,life);
  performance.eyes[3] = combine(performance.eyes[3],life.brow);
  return performance;
}

// Where a look puts the iris: in its own radii right of and below the place
// that it has in the photograph. The instruments of the engine bay lie below
// Mara's hands, far under the direction in which she was photographed.
function aimOf(scene, [look,down]) {
  let low = down*(gazeArc.receiverY+.16*Math.max(0,down));
  if (scene === 'blackout') low = .04+raisedTravel*low+.16*ramp(down,.38,.94);
  return [gazeArc.receiverX*look,low];
}

// When Mara reads what lies in front of her, the edge of her upper lid keeps its
// height on the iris: it comes down by .54 of the opening for each radius that
// the iris sinks. The shader lets a lid follow the gaze by a third of the opening
// at most, and lids meet after .92 of it. This is the share of a blink that
// brings the edge the rest of the way.
function lidOver(aim, turned, lid) {
  const sunk = globeRadius*Math.sin(Math.asin(aim/globeRadius)-turned);
  const down = .54*Math.max(0,sunk), follows = Math.max(0,Math.min(.34,.26*lid));
  return Math.max(0,(down-follows)/(.92-follows));
}

// The eyes on a head that has turned: `look` names the point in the cabin and
// `aim` where the iris then stands. `counter` is what the turn of the skull
// takes back, `lid` how far the upper lid follows, and `shut` how far both
// lids have closed.
export function receiverEyes(scene, restored = false) {
  const gaze = receiverGaze(scene,restored), raised = scene === 'blackout';
  const arc = gazeArc.receiverY*(raised ? raisedTravel : 1);
  return (sceneSeconds, skull, blink) => {
    // Ask the skull, because the chest under it turns as well.
    const { look, counter, lid } = sightline(gaze(sceneSeconds),facing(skull.slice(8,11)),arc);
    const aim = aimOf(scene,look), lowered = raised ? lidOver(aim[1],counter[1],lid) : 0;
    return { look, aim, counter, lid, shut:1-(1-blink)*(1-lowered) };
  };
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
  const eyes = { signal:receiverEyes('signal'), restored:receiverEyes('signal',true), blackout:receiverEyes('blackout') };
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
      for (const name of ['bindings','room','arc','frown','frownReach','cheek','eyes','action','anatomy','nose','speaking',
          'chestBone','neckBone','skull','trailingSkull','handBone','forearm','sleeve','upperBrace','lowerBrace',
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
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(scene+'-empty'));
    gl.uniform1i(uniforms.room,9);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(uniforms.arc,isCaptain ? 0 : arcLight(seconds));
    const { frown:{ top, foot, reach }, cheek = [width,height,height] } = surfaces(scene);
    gl.uniform4f(uniforms.frown,...top,...foot);
    gl.uniform1f(uniforms.frownReach,reach);
    gl.uniform3f(uniforms.cheek,...cheek);
    // Speech uses the sound clock. The hand, eyes and weight bearing
    // arm keep following the shot's slower camera choreography.
    const response=faces[isCaptain ? 'captain' : 'engineer'].response;
    const face = expressivePose({...speech,blink:performance.eyes[2]},response);
    // Mara's large face is acted for this picture. The portrait that speaks
    // the same line lends her its mouth, and only a trace of its own mood.
    if (!isCaptain) for (const key of ['brow','inner','tilt','squint','arch']) face[key] = .2*(face[key] ?? 0);
    // Retain the eyeline and blinks of the wide shot. Let the recorded
    // phrase colour the expression without moving the whole body.
    if (!isCaptain || face.reply) {
      performance.eyes[3] = combine(performance.eyes[3],.67*face.brow);
      if (!isCaptain) performance.action[3] = combine(performance.action[3],face.press);
      // Leave the portrait's nods out. Mara's report already marks her words,
      // and the private reply has its own decision nod.
    }
    const { body, curls } = performance;
    const bones=model.rig(body);
    gl.uniformMatrix4fv(uniforms.chestBone,false,bones.chest);
    gl.uniformMatrix4fv(uniforms.neckBone,false,bones.neck);
    gl.uniformMatrix4fv(uniforms.handBone,false,bones.hand);
    gl.uniformMatrix4fv(uniforms.trailingSkull,false,model.rig(curls).skull);
    for (const key of ['skull','sleeve','forearm','upperBrace','lowerBrace']) {
      if (bones[key]) gl.uniformMatrix4fv(uniforms[key],false,bones[key]);
    }
    gl.uniform1f(uniforms.speaking,isCaptain ? face.reply ?? 0 : 1);
    const sight = eyes[afterRepair ? 'restored' : scene](seconds,bones.skull,performance.eyes[2]);
    performance.eyes.splice(0,3,...sight.aim,sight.shut);
    gl.uniform2fv(uniforms.headTurn,sight.counter);
    gl.uniform1f(uniforms.lidTarget,sight.lid);
    const [inner,tilt,squint,arch]=performance.emotion;
    gl.uniform4f(uniforms.emotion,combine(inner,face.inner),combine(tilt,face.tilt),
      combine(squint,face.squint),combine(arch,face.arch ?? 0));
    gl.uniform4f(uniforms.shaping,face.pucker ?? 0,face.funnel ?? 0,face.compression ?? 0,face.dimple ?? 0);
    // The oblique lens foreshortens small openings. Preserve contact
    // and the full-open pose while recovering the softer syllables.
    // At rest the engineer breathes through slightly parted lips.
    // Hand control back to the phonemes before a word can start.
    const listen = isCaptain ? 0 : 1-(face.speech ?? 0);
    const rest = listen*(1-Math.min(1,performance.action[3]))*
      (.135+.045*body.breath+.18*Math.max(0,performance.action[1]));
    const gap = (face.jaw ?? 0)+rest;
    // The engineering plate is already parted. Keep the recorded
    // aperture close to the solve even on strongly rounded vowels.
    const round = face.round ?? 0;
    const opening = isCaptain ? .36 : .14+.18*round*round;
    gl.uniform4f(uniforms.lips,gap*(1+opening*(1-gap)),face.wide ?? 0,round,face.smile ?? 0);
    gl.uniform4f(uniforms.tissue,face.raise ?? 0,face.depress ?? 0,face.asymmetry ?? 0,face.cheekPull ?? 0);
    gl.uniform3f(uniforms.mandible,(face.mandible ?? 0)+rest*.72,face.lateral ?? 0,face.forward ?? 0);
    gl.uniform3f(uniforms.posture,-body.nod,-body.turn,body.breath);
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

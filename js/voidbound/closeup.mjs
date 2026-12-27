import { recordingRevision } from './interviewer.mjs';
import { flightClock } from './flight-clock.mjs';
import { changeLayout, speakerFrame, inPicture, portraitOpacity } from './speaker-frame.mjs';
import { portraitLight } from './portrait-light.mjs';
import { portraitCamera } from './crew-actor.mjs';
import { preparePrograms } from '../face-engine/portrait-pass.mjs';
import { prepareCharacterMaps } from './character-material.mjs';
import { crewRevision } from './crew-shaders.mjs';
import { faces } from './crew-geometry.mjs';
import { portraitCuts, engineeringPose, openingTracks, portraitPose, privateReply, staysThroughCut } from './opening-acting.mjs';
import { direction } from './acting.mjs';
import { articulation } from './articulation.mjs';
import { timing } from './edit.mjs';
import { constrainedDevice } from './render-budget.mjs';
import { laterShots } from './narrative.mjs';
import { betweenFrames } from './between-pictures.mjs';
import { fetchPatiently } from './patient-loading.mjs';
import { decodeImage, download } from './picture-files.mjs';
import { retouched } from './portrait-sheet.mjs';
import { createHairStrands } from './hair-strands.mjs';
import { hasHairStrands } from './loose-hair.mjs';

async function recordings(name) {
  const url = new URL('../../assets/voidbound/opening-'+name+'.json'+recordingRevision,import.meta.url);
  url.searchParams.set('crew',crewRevision);
  return JSON.parse(await (await fetchPatiently(url.href)).text());
}

async function plate(name, lifelike) {
  const file = await download(name);
  // A browser without bitmap or worker support can still show the original portrait.
  return lifelike ? retouched(file, name, betweenFrames).catch(() => decodeImage(file)) : decodeImage(file);
}

// One private drawing buffer serves both sets of fitted meshes. Load and
// warm the geometry before the flight recording so it never pops into a shot.
// `quiet` resolves when the picture can stand still for a moment.
export async function createCloseups(firstShot, quiet = () => {}) {
  // The compact portraits keep their painted hairline. Both film
  // shader variants trim it to make room for the separate strand pass.
  const compact = constrainedDevice(), lifelike = compact ? undefined : true;
  const canvas = document.createElement('canvas');
  // The full-size camera already samples twice in each direction. Avoid a
  // second multisample pass over the dense skin and lid meshes.
  const gl = canvas.getContext('webgl2',{alpha:true,depth:true,antialias:compact});
  if (!gl) return;
  void prepareCharacterMaps(compact);
  // A save can resume directly at a repair. Warm the reel that is
  // actually playing first, then prepare the other one in the background.
  const later = laterShots.some(shot => shot.id===firstShot?.id);
  const available = {};
  const arrives = name => recordings(name).then(tracks => { Object.assign(available,tracks); })
    .catch(() => { /* The faces speak from the phonemes alone. */ });
  const [crew, hana] = await Promise.all([
    plate('crew',lifelike).catch(() => null),
    plate('hana',lifelike).catch(() => null),
    // The faces do not wait long for their recorded acting. It then begins with
    // the next shot, because a shot keeps the acting that it began with.
    Promise.race([arrives(later ? 'cutaways' : 'performances'), new Promise(resolve => setTimeout(resolve,2800))]),
  ]);
  let actors, scientist, hair;
  const draw = person => person === 'hana' ? scientist : actors;
  function portrait(person, pose, light, radio, share) {
    draw(person)(faces[person],pose,light,radio,share);
    if (hair && hasHairStrands(person)) hair.draw(person,pose,light);
  }
  function setUp() {
    if (gl.isContextLost()) return;
    actors = crew && portraitCamera(gl,crew,true,compact,lifelike);
    scientist = hana && portraitCamera(gl,hana,true,compact,lifelike);
    hair = lifelike && createHairStrands(gl);
  }
  function restore() {
    setUp();
    rehearse();
  }
  const largest = compact ? 768 : 1536;
  function rehearse() {
    // To make room for a picture of this size can hold up a busy card.
    canvas.width = canvas.height = largest;
    const neutral = { ...direction(null), ...articulation(null,0,0), blink:0, breath:0 };
    const light = { direction:[0,-1], key:[0,0,0], fill:[0,0,0] };
    for (const person of Object.keys(faces)) if (draw(person)) {
      if (hair && hasHairStrands(person)) hair.prepare(person);
      portrait(person,neutral,light);
    }
  }
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', restore);
  await preparePrograms(gl,betweenFrames,lifelike);
  await quiet();
  setUp();
  for (const [person,face] of Object.entries(faces)) {
    for (const _ of draw(person)?.prepare(face) ?? []) {
      await betweenFrames();
      await quiet();
    }
    if (hair && draw(person) && hasHairStrands(person)) {
      hair.prepare(person);
      await betweenFrames();
      await quiet();
    }
  }
  rehearse();
  const marks = new WeakMap();
  void arrives(later ? 'performances' : 'cutaways');
  function cuts(shot) {
    if (!marks.has(shot)) {
      marks.set(shot, portraitCuts(shot, openingTracks(shot,available)));
    }
    return marks.get(shot);
  }
  // Only the movie owns a transparent overlay. Standalone renders may
  // composite into an existing picture and must never erase its pixels.
  // `before` is the layout of the shot that was on screen until this one
  // began. Without it nobody stays from there.
  const damage = [];
  function paint(ctx, shot, time, bounds, overlay = false, weight = 1, before = undefined) {
    if (overlay) {
      for (const [x,y,w,h] of damage) ctx.clearRect(Math.floor(x)-1,Math.floor(y)-1,Math.ceil(w)+3,Math.ceil(h)+3);
      damage.length = 0;
    }
    if (!weight || !shot.lines || gl.isContextLost()) return;
    const { width, height } = ctx.canvas;
    if (shot.id === 'crossing') {
      const clock = flightClock(ctx,time);
      if (overlay && clock) damage.push(clock);
    }
    // Standalone renders can specify just the top of the caption strip.
    const layout = typeof bounds === 'number' ? { floor:bounds } : bounds;
    const sequence = cuts(shot);
    for (const [index,cut] of sequence.entries()) {
      if (inPicture(shot,cut)) continue;
      const opacity = portraitOpacity(sequence,index,time,!!before);
      const actor = draw(cut.person);
      if (!opacity || !actor) continue;
      const { top, anchor, size, inset, visible } = speakerFrame(width,height,
        before && cut.arrival ? changeLayout(before,layout,1+time*1000/timing(shot.id).lead) : layout,cut);
      if (size < 1) return;
      const radio = shot.id === 'distress' && cut.person === 'hana';
      // Retain oversampling for eyelids and consonants on small screens.
      // On low-memory devices avoid a second full 2x multisample pass.
      const density = compact ? 1.32 : 2;
      const pixels = Math.ceil(Math.min(largest,density*size));
      if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels;
      const right = cut.placement === 'right';
      const left = right ? width-inset-size : inset;
      const mirrored = right && cut.person !== 'engineer';
      const origin = mirrored ? inset : left;
      const light = portraitLight(shot,time,{
        width, height, inset:origin, size, anchor, mirrored,
      },!!(before && cut.arrival?.acrossCut));
      const pose = portraitPose(cuts,shot,cut,time,!!before);
      portrait(cut.person,{ ...pose, clock:time },light,radio,visible/size);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = opacity*weight;
      if (mirrored) {
        ctx.translate(width,0);
        ctx.scale(-1,1);
      }
      ctx.drawImage(canvas, 0, 0, pixels, pixels*visible/size, origin, top, size, visible);
      ctx.restore();
      if (overlay) damage.push([left,top,size,visible]);
    }
  }
  paint.receiver = (shot, time) => {
    if (!shot.lines) return;
    if (shot.id === 'crossing' && shot.scene === 'signal') return privateReply(shot,cuts(shot),time);
    if (shot.scene !== 'blackout') return;
    return engineeringPose(shot,cuts(shot),time);
  };
  paint.staysThroughCut = staysThroughCut;
  // Free the large multisampled color and depth buffers between movies.
  // Keep the warmed geometry and programs for the next crew transmission.
  paint.park = () => { damage.length = 0; canvas.width = canvas.height = 1; };
  return paint;
}

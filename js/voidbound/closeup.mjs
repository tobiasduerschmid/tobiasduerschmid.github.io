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
import { passages } from './narrative.mjs';
import { betweenFrames } from './between-pictures.mjs';
import { fetchPatiently } from './patient-loading.mjs';
import { decodeImage, download } from './picture-files.mjs';

async function recordings(name) {
  const url = new URL('../../assets/voidbound/opening-'+name+'.json'+recordingRevision,import.meta.url);
  url.searchParams.set('crew',crewRevision);
  return JSON.parse(await (await fetchPatiently(url.href)).text());
}

const plate = async name => decodeImage(await download(name));

// One private drawing buffer serves both sets of fitted meshes. Load and
// warm the geometry before the flight recording so it never pops into a shot.
// `quiet` resolves when the picture can stand still for a moment.
export async function createCloseups(firstShot, quiet = () => {}) {
  const compact = constrainedDevice();
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
  if (!gl) return;
  void prepareCharacterMaps(compact);
  // A save can resume directly at a repair. Warm the reel that is
  // actually playing first, then prepare the other one in the background.
  const later = Object.values(passages).some(shot => shot.id===firstShot?.id);
  const available = {};
  const arrives = name => recordings(name).then(tracks => { Object.assign(available,tracks); })
    .catch(() => { /* The faces speak from the phonemes alone. */ });
  const [crew, hana] = await Promise.all([
    plate('crew').catch(() => null),
    plate('hana').catch(() => null),
    // The faces do not wait long for their recorded acting. It then begins with
    // the next shot, because a shot keeps the acting that it began with.
    Promise.race([arrives(later ? 'cutaways' : 'performances'), new Promise(resolve => setTimeout(resolve,2800))]),
  ]);
  let actors, scientist;
  const draw = person => person === 'hana' ? scientist : actors;
  function setUp() {
    if (gl.isContextLost()) return;
    actors = crew && portraitCamera(gl,crew,true,compact);
    scientist = hana && portraitCamera(gl,hana,true,compact);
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
    for (const [person,face] of Object.entries(faces)) draw(person)?.(face,neutral);
  }
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', restore);
  await preparePrograms(gl,betweenFrames);
  await quiet();
  setUp();
  for (const [person,face] of Object.entries(faces)) {
    for (const _ of draw(person)?.prepare(face) ?? []) {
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
      const light = portraitLight(shot,time,{
        width, height, inset, size, anchor, mirrored:cut.placement === 'right',
      },!!(before && cut.arrival?.acrossCut));
      actor(faces[cut.person],portraitPose(cuts,shot,cut,time,!!before),light,radio,visible/size);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = opacity*weight;
      if (cut.placement === 'right') {
        ctx.translate(width,0);
        ctx.scale(-1,1);
      }
      ctx.drawImage(canvas, 0, 0, pixels, pixels*visible/size, inset, top, size, visible);
      ctx.restore();
      if (overlay) damage.push([cut.placement === 'right' ? width-inset-size : inset,top,size,visible]);
    }
  }
  paint.receiver = (shot, time) => {
    if (shot.id === 'restored') return { restored:true };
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

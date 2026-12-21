import { recordingRevision } from './interviewer.mjs';
import { flightClock } from './flight-clock.mjs';
import { speakerFrame, inPicture, portraitOpacity } from './speaker-frame.mjs';
import { portraitLight } from './portrait-light.mjs';
import { createRig } from './crew-actor.mjs';
import { crewRevision } from './crew-shaders.mjs';
import { faces, depthBytes } from './crew-geometry.mjs';
import { portraitCuts, engineeringPose, openingTracks, performanceAt, privateReply } from './opening-acting.mjs';
import { direction } from './acting.mjs';
import { articulation } from './articulation.mjs';
import { constrainedDevice } from './render-budget.mjs';

// Pin the selected animation for an entire scene. A late or missing
// download must never replace a speaking face in the middle of a word.
async function recordings(name) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  const url = new URL('../../assets/voidbound/opening-'+name+'.json'+recordingRevision,import.meta.url);
  url.searchParams.set('crew',crewRevision);
  try {
    const response = await fetch(url,{ signal:controller.signal });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function plates(name, bytes, signal) {
  const image = new Image();
  image.src = new URL('../../assets/voidbound/'+name+'.webp',import.meta.url).href;
  signal.addEventListener('abort', () => { image.removeAttribute('src'); }, { once:true });
  const buffer = fetch(new URL('../../assets/voidbound/'+name+'-depth.bin',import.meta.url),{ signal })
    .then(response => response.ok ? response.arrayBuffer() : null);
  const [depth] = await Promise.all([buffer,image.decode()]);
  if (depth?.byteLength !== bytes) throw new Error('Missing depth for '+name);
  return [image,new DataView(depth)];
}

// One private drawing buffer serves both sets of fitted meshes. Load and
// warm the geometry before the flight recording so it never pops into a shot.
export async function createCloseups() {
  const compact = constrainedDevice();
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
  if (!gl) return;
  // A stalled optional portrait must never block the flight recording.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const [crew, hana, bundle] = await Promise.all([
    plates('crew',depthBytes,controller.signal).catch(() => null),
    plates('hana',depthBytes/3,controller.signal).catch(() => null),
    recordings('performances'),
  ]).finally(() => clearTimeout(timer));
  let actors, scientist;
  const draw = person => person === 'hana' ? scientist : actors;
  function restore() {
    if (gl.isContextLost()) return;
    actors = crew && createRig(gl,...crew,true,compact);
    scientist = hana && createRig(gl,...hana,true,compact);
    const neutral = { ...direction(null), ...articulation(null,0,0), blink:0, breath:0 };
    for (const [person,face] of Object.entries(faces)) draw(person)?.(face,neutral);
  }
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', restore);
  restore();
  const marks = new WeakMap();
  let narration;
  recordings('cutaways').then(tracks => { narration = tracks; });
  function cuts(shot) {
    if (!marks.has(shot)) {
      const tracks = shot.id === 'preface' ? {...bundle,...narration} : bundle;
      marks.set(shot, portraitCuts(shot, openingTracks(shot,tracks)));
    }
    return marks.get(shot);
  }
  // Only the movie owns a transparent overlay. Standalone renders may
  // composite into an existing picture and must never erase its pixels.
  const damage = [];
  function paint(ctx, shot, time, floor = 1, overlay = false) {
    if (overlay) {
      for (const [x,y,w,h] of damage) ctx.clearRect(Math.floor(x)-1,Math.floor(y)-1,Math.ceil(w)+3,Math.ceil(h)+3);
      damage.length = 0;
    }
    if (!shot.lines || gl.isContextLost()) return;
    const { width, height } = ctx.canvas;
    if (shot.id === 'crossing') {
      const clock = flightClock(ctx,time);
      if (overlay && clock) damage.push(clock);
    }
    const sequence = cuts(shot);
    for (const [index,cut] of sequence.entries()) {
      if (inPicture(shot,cut)) continue;
      const opacity = portraitOpacity(sequence,index,time);
      const actor = draw(cut.person);
      if (!opacity || !actor) continue;
      const { top, anchor, size, inset, visible } = speakerFrame(width,height,floor,cut);
      if (size < 1) return;
      const radio = shot.id === 'distress' && cut.person === 'hana';
      // Retain oversampling for eyelids and consonants on small screens.
      // On low-memory devices avoid a second full 2x multisample pass.
      const density = compact ? 1.25 : 2;
      const pixels = Math.ceil(Math.min(1024,Math.max(size,Math.min(512,density*size))));
      if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels;
      const light = portraitLight(shot,time,{
        width, height, inset, size, anchor, mirrored:cut.placement === 'right',
      });
      actor(faces[cut.person],performanceAt(shot,cut,time),light,radio);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = opacity;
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
  // Free the large multisampled color and depth buffers between movies.
  // Keep the warmed geometry and programs for the next crew transmission.
  paint.park = () => { damage.length = 0; canvas.width = canvas.height = 1; };
  return paint;
}

// The recorder drives the same show/open lifecycle as the film player.
// Imported only in the isolated Chromium process.
import { captureStill } from './frame-stream.mjs';
import { readbackCheck } from './readback-check.mjs';
import { setGentle } from '../../js/voidbound/gentle-light.mjs';

// A 32×18 RGBA16F map carries the limiter across frames. Save the exact
// half-floats without a round-trip through the 8-bit display image.
function lightCheckpoints(lens,draw) {
  const { renderer } = lens;
  const gl = renderer.getContext();
  function checkTransfer() {
    if (gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw Error('Failed to transfer light history.');
  }
  function saveLight() {
    const target = lens.lightHistory;
    const values = new Uint16Array(target.width*target.height*4);
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,values);
    checkTransfer();
    return btoa(String.fromCharCode(...new Uint8Array(values.buffer)));
  }
  async function restoreLight(time,light) {
    // Re-open the last recorded set at the exact time of its final frame.
    // The limiter can then distinguish a hard cut from a dissolve as usual.
    await draw(time);
    const { DataTexture } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
    const { width,height,texture } = lens.lightHistory;
    const bytes = Uint8Array.from(atob(light),c => c.charCodeAt(0));
    if (bytes.length!==width*height*8) throw Error('Incorrect light history size.');
    const saved = new DataTexture(new Uint16Array(bytes.buffer),width,height,texture.format,texture.type);
    renderer.copyTextureToTexture(saved,texture);
    saved.dispose();
    checkTransfer();
  }
  return { saveLight,restoreLight };
}

async function underwater(host,job) {
  const { mountModels } = await import('../../js/voidbound/other-astronomers/assets.mjs');
  mountModels('/master/');
  const { exposure } = await import('./exposure.mjs');
  const { createFilm } = await import('../../js/voidbound/other-astronomers/film.mjs');
  const { plan } = await import('../../js/voidbound/other-astronomers/edit.mjs');
  const { timeline } = await import('../../js/voidbound/other-astronomers/times.mjs');
  const scenes = plan(timeline).map(shot => ({ ...shot,at:shot.from }));
  const options = exposure(job);
  const film = createFilm(host,{ ...timeline,scenes },options);
  const { renderer } = film.lens;
  options.install(renderer);
  const gl = renderer.getContext();
  if (Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))<job.width) {
    throw Error('Frame exceeds the rendering device limits.');
  }
  const image = renderer.domElement;
  async function draw(time) {
    if (!film.show(time)) {
      if (!await film.still(time)) throw Error('Film has no frame at '+time);
    }
    // A dissolve keeps two sets only until the outgoing picture disappears.
    film.discard(time);
    if (gl.isContextLost()) throw Error('The GPU context was lost at '+time);
  }
  async function prints() {
    const { printArchive } = await import('../voidbound-other-astronomers/print-archive.mjs');
    await printArchive(film,captureStill);
  }
  return { film,image,draw,prints,...job.gentle && lightCheckpoints(film.lens,draw),dispose:film.dispose,report:() => ({
    ...options.counts, calls:renderer.info.render.calls, triangles:renderer.info.render.triangles,
  }) };
}

// The glass library uses the same HDR lens as The Other Astronomers.
// For an insert within it, sample the real poses before the lens pass.
// A render spanning either cut still needs the whole film's layered stage.
async function glassInsert(host,job) {
  if (job.id!=='keep-watching' || job.mode==='shots') return;
  const { archive } = await import('../../js/voidbound/first-word/glass-scenes.mjs');
  if (job.from<archive.from || job.from>=archive.to ||
      job.mode!=='png' && job.from+job.duration>archive.to+1e-8) return;
  const { createArchiveStage } = await import('../../js/voidbound/first-word/archive-stage.mjs');
  const { readHeads } = await import('../../js/voidbound/first-word/crew-heads.mjs');
  const { exposure } = await import('./exposure.mjs');
  await readHeads(['captain','engineer','hana','pilot']);
  const capture = exposure(job);
  const film = createArchiveStage(host,{ capture });
  const { renderer } = film.lens;
  await film.prepare();
  async function draw(time) {
    if (!film.show(time)) throw Error('Missing glass library frame at '+time);
  }
  // Only fixed-time draws can be replayed. A second exposure would
  // advance the optional brightness limiter's history twice.
  const captureState = job.gentle ? lightCheckpoints(film.lens,draw)
    : { checkReadback:readbackCheck(job.width,job.height) };
  return { film, image:renderer.domElement, draw, dispose:film.dispose, ...captureState,
    report:()=>({ calls:renderer.info.render.calls, triangles:renderer.info.render.triangles }) };
}

export async function prepare(job) {
  setGentle(job.gentle);
  const host = document.createElement('main');
  host.className = 'film-picture';
  document.body.replaceChildren(host);
  // The older cameras need a target at least 640 pixels wide. For smaller
  // exports, resolve the smallest whole grid that clears that limit.
  const side = job.id === 'last-light' ? 1 : Math.max(Math.sqrt(job.samples),Math.ceil(640/job.width));
  host.style.width = job.width*side+'px';
  host.style.height = job.height*side+'px';
  const stage = job.id === 'last-light' ? await underwater(host,job) :
    await glassInsert(host,job) ??
    await (await import('./layers.mjs')).layers(host,{...job,samples:side*side});
  const { image } = stage;
  async function draw(time) {
    await stage.draw(time);
    if (image.width !== job.width || image.height !== job.height) throw Error('Incorrect output size');
  }
  async function still(time) {
    await draw(time);
    const frame = await captureStill(image);
    return { data:frame.toDataURL('image/png').split(',')[1],...stage.report() };
  }
  return { ...stage,draw,still };
}

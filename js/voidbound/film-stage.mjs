// The stage of a film that is put together live from several pictures: views of the game's engine, painters that belong to the
// film, and people in front of them. Four sheets lie over each other: the scenery (WebGL), the last picture of the shot before
// while one shot melts into the next, and two for people (2D), so that one of them can be out of focus. The browser puts the
// sheets together, which costs next to nothing.
import { createCathedralSheet } from './cathedral-sheet.mjs';
import { limitOf, meetCard } from '../face-engine/card.mjs';
import { cardIsFree } from './between-pictures.mjs';
import { decodeBitmap } from './bitmaps.mjs';
import { createFineness } from './film-fineness.mjs';
import { configureFilmDetail, filmDetailLevel, fineSky } from './film-detail.mjs';
import { filmPlayback } from './film-playback.mjs';
import { createFirstDraws } from './first-draws.mjs';
import { uploadInBands } from './gentle-upload.mjs';
import { createLaunch } from './launch-uniforms.mjs';
import { launchAt } from './launch.mjs';
import { optics } from './optics.mjs';
import { fetchPatiently } from './patient-loading.mjs';
import { download, textureSize } from './picture-files.mjs';
import { createSampledSheet } from './sampled-sheet.mjs';
import { compile, preloadPass } from './shader-program.mjs';

/** Films are laid out on a sheet of this size, whatever size the screen has. */
export const layout = { width:1600, height:900 };
// Finer than this nobody sees a difference in the scenery, and coarser than this everybody does.
const finest = 3840, coarsest = 640;
// These paintings are materials that go on beyond their edges.
const tiled = new Set(['alloy','basalt','clouds','machinery','hull','collector']);

// In a shot that takes the card all of its time the page never has a moment to spare. The next shot has to get ready all the same.
const mostWait = 12;

const unpacked = { imageOrientation:'flipY', premultiplyAlpha:'none' };

/** BITMAP, or a smaller one if a side of it is longer than MOST. Some pictures keep depth in alpha, so it must not be multiplied into the colours here either. */
export async function fitting(bitmap, most) {
  const { w, h, resizeWidth, resizeHeight } = textureSize(most, bitmap);
  if (w === resizeWidth && h === resizeHeight) return bitmap;
  const smaller = await createImageBitmap(bitmap, { premultiplyAlpha:unpacked.premultiplyAlpha, resizeWidth, resizeHeight, resizeQuality:'high' });
  bitmap.close();
  return smaller;
}

/** Marks the error of a file that did not come. It can come later, so nobody has to give up the film for it. */
export const missing = error => { throw Object.assign(new Error('A file of the film did not come: '+(error?.message ?? error)), { missing:true }); };

/**
 * Lets the context GL remember its viewport. Painters ask for it to put it back, and Chrome does not know the answer: it waits
 * until the graphics card has done all its work, up to 30 ms, each time.
 */
function rememberViewport(gl) {
  const { viewport, getParameter } = gl;
  let now = getParameter.call(gl, gl.VIEWPORT);
  gl.viewport = (...sides) => {
    now = Int32Array.from(sides);
    viewport.apply(gl, sides);
  };
  gl.getParameter = name => name === gl.VIEWPORT ? now.slice() : getParameter.call(gl, name);
}

// What painters use beyond the standard. Asking a card for one of these the first time stops the film until all its work is done.
const extras = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'KHR_parallel_shader_compile'];

const sheet = className => Object.assign(document.createElement('canvas'), { className });
const smoothed = pen => Object.assign(pen, { imageSmoothingEnabled:true, imageSmoothingQuality:'high' });

/**
 * createFilmStage(host, painters, { view, faces, small, adapts }) with PAINTERS: name → { make, load }, `load` brings the module, `make` picks
 * its creator, as in { rooms:{ load:() => import('./face-rooms.mjs'), make:module => module.createFaceRooms } }. With `edges` a painter
 * draws the edges of solid things right on the scenery and gets a sheet that smooths them, see sampled-sheet.mjs.
 * VIEW is the game's engine, see vista.mjs, and FACES are those of film-faces.mjs, for whoever draws a shot. SMALL is for computers with little memory. ADAPTS is off for single pictures that
 * have to be as fine as possible, however long they take. RECORDWIDTH fixes every layer at the requested width for off-line recording.
 */
export function createFilmStage(host, painters, { view, faces, recordWidth = view?.recordWidth, profile, small = false, adapts = true, fine = false }) {
  const scenery = sheet('film-scenery'), before = sheet('film-before'), people = [sheet('film-people'), sheet('film-people')];
  // The engine draws where nobody sees it, but in the size of the picture.
  const engineRoom = Object.assign(document.createElement('div'), { className:'film-engine' });
  host.replaceChildren(engineRoom, scenery, before, ...people);
  before.hidden = true;
  const gl = scenery.getContext('webgl2', { alpha:false, antialias:false, depth:true, preserveDrawingBuffer:!!recordWidth });
  if (!gl) throw new Error('This browser cannot draw the film');
  rememberViewport(gl);
  const firstDraws = createFirstDraws(gl);
  for (const name of extras) gl.getExtension(name);
  meetCard(gl);
  if (fine) configureFilmDetail(gl,{ fixedWidth:recordWidth, constrained:small, card:limitOf(gl,gl.MAX_TEXTURE_SIZE) });
  const textures = new Map(), drawings = new Map(), made = new Map();
  let given = new Map(), lasting = new Map();
  const pens = people.map(canvas => canvas.getContext('2d')), drawn = new Set(), kept = before.getContext('2d', { alpha:false });
  const howFine = createFineness();
  const screen = () => Math.max(host.clientWidth,host.clientHeight*16/9)*Math.min(devicePixelRatio,2);
  const playback = adapts && !recordWidth && profile
    ? filmPlayback(() => ({gl,width:screen()}),profile,small ? 1 : 2)
    : undefined;
  const filmLevel = () => fine ? playback?.level ?? 2 : 0;
  const stationary = launchAt('bridge',0,{});
  let surfaceDetail;
  // A painter can be prepared long before its shot. Its recurring
  // passes follow the same live decision as the material shaders.
  const fineFrame = () => surfaceDetail > 0;
  let lens, edgeSheet, launched, frame = { size:1, x:0, y:0 }, gone = false, shown, drawnFor, last = 0, busy = 0;

  // --- What the painters share -----------------------------------------------------------------------------------------
  async function available(stop) {
    // A held picture has no live fence. Wait for its own commands to finish
    // before touching the same card, including on a jump to another shot.
    if (!playback?.playing) await cardIsFree(gl,stop,mostWait);
    if (stop()) return false;
    if (playback && (playback.playing || document.hidden)) return playback.idle(stop);
    return true;
  }
  /** Brings a painting: unpacked by a worker, and handed to the graphics card in bands, so that the running film does not falter. */
  async function picture(name, stop, patient) {
    if (textures.has(name)) return;
    // A painting of the game goes by its name, any other picture by its address.
    const most = Math.min(limitOf(gl,gl.MAX_TEXTURE_SIZE), recordWidth ? Infinity : small ? 2048 : 4096);
    async function read(key) {
      const file = await (/^(\/|https?:)/.test(key) ? fetchPatiently(key) : download(key));
      return fitting(await decodeBitmap(file,unpacked),most);
    }
    const edition = name === 'space' && fineSky(gl,filmLevel());
    const bitmap = await (edition ? read(edition).catch(() => read(name)) : read(name)).catch(missing);
    const next = () => patient ? available(stop) : !stop();
    // Two shots can ask for the same painting.
    if (!stop() && (!patient || !playback || await available(stop)) && !textures.has(name)) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(Math.max(bitmap.width, bitmap.height))), gl.RGBA8, bitmap.width, bitmap.height);
      sampled(tiled.has(name));
      if (await uploadInBands(gl, texture, bitmap, next) && !textures.has(name)) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.generateMipmap(gl.TEXTURE_2D);
        textures.set(name, texture);
      } else gl.deleteTexture(texture);
    }
    bitmap.close();
  }
  /** Brings a small picture for the pens of the people's sheets, by its address. */
  async function drawing(address) {
    if (drawings.has(address)) return;
    const bitmap = await decodeBitmap(await fetchPatiently(address).catch(missing));
    if (gone || drawings.has(address)) bitmap.close();
    else drawings.set(address, bitmap);
  }
  /** How the texture that is bound is read. */
  function sampled(repeat) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  }

  /** Gives a picture to the graphics card, its first row at the bottom. */
  function hand(name, source) {
    // A photograph has a size of its own for good, and takes no other picture.
    const earlier = given.get(name), known = earlier && !earlier.wide, texture = known ? earlier : gl.createTexture();
    if (earlier && !known) gl.deleteTexture(earlier);
    given.set(name, texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (!known) sampled(false);
    return texture;
  }

  function blank() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    for (const ability of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST]) gl.disable(ability);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
  }

  // --- Getting ready ---------------------------------------------------------------------------------------------------
  const stopped = signal => () => gone || signal?.aborted || gl.isContextLost();
  function shared() {
    if (launched) return;
    launched = createLaunch(gl);
    surfaceDetail = filmDetailLevel(gl,filmLevel());
    launched(stationary,surfaceDetail);
    lens = optics(gl, compile);
    edgeSheet = createSampledSheet(gl, compile);
  }

  // The driver builds the programs of a painter side by side, and nobody waits for them in the middle of a picture.
  // Asking for one that is not finished stops the film until it is, up to a second for a visitor whose computer has never seen it.
  // So each painter has a list of its own, and goes on once all on it are there.
  function createBuilder() {
    let building = [];
    return {
      get busy() { return building.length > 0; },
      compile(...sources) {
        const pass = preloadPass(...sources);
        building.push(pass.settled);
        return pass;
      },
      async done() {
        while (building.length) await Promise.all(building.splice(0));
      },
    };
  }

  /**
   * Prepares a painter in small steps between two pictures of the film. PATIENT waits for the graphics card before each,
   * so that a running film does not falter. Somebody who has jumped sees nothing yet and wants it done at once.
   */
  async function preparePainter(name, signal, patient) {
    const stop = stopped(signal);
    const slice = patient ? (playback ? 2 : 3) : 30;
    if (!made.has(name)) made.set(name, { steps:Promise.resolve() });
    const one = made.get(name);
    // Two shots can want the same painter at the same time. What has failed once, for want of a file, is tried again.
    one.steps = one.steps.catch(() => {}).then(async () => {
      if (one.ready || stop()) return;
      const { load, make } = painters[name], module = one.module ??= await load().catch(missing);
      if (stop() || (patient && playback && !await available(stop))) return;
      shared();
      const builder = one.builder ??= createBuilder();
      // The canvas may still be blank, or sized for the outgoing shot.
      // Let a one-time bake use the intended resolution of the film.
      const targetWidth = recordWidth ?? Math.min(playback?.width ?? finest,screen());
      one.painter ??= await make(module)(gl, builder.compile, { small, fineFrame,
        targetWidth:filmDetailLevel(gl,filmLevel()) ? targetWidth : undefined });
      await Promise.all((one.painter.pictures ?? []).map(name => picture(name, stop, patient)));
      while (!stop()) {
        await builder.done();
        // Somebody else can be at work for this painter, for instance a worker, and has to get a word in.
        if (patient) { if (!await available(stop)) return; }
        else await new Promise(resolve => setTimeout(resolve));
        if (stop() || made.get(name) !== one) return;
        const began = performance.now(), { drawn:drawnBefore } = firstDraws;
        let done;
        // Most steps are much shorter than the time between two pictures. But the card does not get two new programs at once.
        do done = firstDraws.offTheSheet(() => one.painter.advance?.(textures) ?? true);
        while (!done && !builder.busy && (!patient || firstDraws.drawn === drawnBefore) && performance.now()-began < slice);
        blank();
        await builder.done();
        if (done) { one.ready = true; return; }
      }
    });
    await one.steps;
    return one.ready;
  }

  /**
   * NEEDS of a shot: { engine:scene, mirrors:false if the plates of the star do not look like mirrors yet, painters:[names], pictures:[names], drawings:[addresses] }. Resolves with whether everything is there. The
   * engine has room for one scene beside the one that is shown, so ask it only for the very next one.
   */
  async function prepare(needs, { signal, patient = true, engine:wanted = true } = {}) {
    const stop = stopped(signal);
    const idle = patient && playback ? stale => playback.idle(() => stop() || stale()) : undefined;
    if (needs.engine && wanted && !stop()) await view.prepare(needs.engine, { standpoint:{}, outlook:{}, mirrors:needs.mirrors ?? true, simple:small, shell:createCathedralSheet, filmLevel:filmLevel() },idle);
    if (stop()) return false;
    await Promise.all([...(needs.pictures ?? []).map(name => picture(name, stopped(signal), patient)), ...(needs.drawings ?? []).map(drawing)]);
    const all = [];
    for (const name of needs.painters ?? []) all.push(await preparePainter(name, signal, patient));
    return all.every(Boolean);
  }
  const ready = needs => (needs.painters ?? []).every(name => made.get(name)?.ready) && (needs.pictures ?? []).every(name => textures.has(name)) && (needs.drawings ?? []).every(name => drawings.has(name));

  /** Gives back everything that shots with other NEEDS had. */
  function keepOnly(needs) {
    const names = new Set(needs.flatMap(({ painters = [] }) => painters)), paintings = new Set(needs.flatMap(({ pictures = [] }) => pictures));
    for (const [name, one] of made) if (one.ready && !names.has(name)) {
      one.painter.release?.();
      made.delete(name);
    }
    if (![...names].some(name => painters[name].edges)) edgeSheet?.release();
    // Paintings come back in later shots, so only a small computer gives them away.
    if (!small) return;
    for (const { painter } of made.values()) for (const name of painter?.pictures ?? []) paintings.add(name);
    for (const [name, texture] of textures) if (!paintings.has(name)) {
      gl.deleteTexture(texture);
      textures.delete(name);
    }
  }

  // --- One picture -----------------------------------------------------------------------------------------------------
  /** Only actual film frames contribute measurements, never a rehearsal or held exposure. */
  function present(name, time, draw) {
    return playback ? playback.show(name,time,draw) : draw(time);
  }
  function resize(shot, now, share) {
    if (!host.clientWidth && !recordWidth) return false;
    const wide = screen();
    const scale = playback ? Math.min(1,(playback.width ?? wide)/wide)
      : adapts && !recordWidth ? howFine.next(shot, now-last, busy) : 1;
    last = now;
    shown = shot;
    faces?.ease(scale);
    const width = recordWidth ?? 16*Math.ceil(Math.min(finest, Math.max(coarsest, wide*scale*share))/16);
    if (scenery.width !== width) Object.assign(scenery, { width, height:width*9/16 });
    const clear = recordWidth ?? 16*Math.ceil(Math.min(wide, small ? 1920 : 4096)/16);
    if (before.width !== clear) for (const canvas of [before, ...people]) Object.assign(canvas, { width:clear, height:clear*9/16 });
    return true;
  }

  /** Begins the picture of a shot. False as long as the page has no place for it. SHARE is how much of the screen's fineness its scenery needs: less than 1 if all of it is out of focus. */
  function begin(shot, share = 1, now = performance.now()) {
    if (shown !== shot) {
      lasting.clear();
      place();
      for (const which of [0, 1]) focus(which);
    }
    if (!resize(shot, now, share)) return false;
    const next = filmDetailLevel(gl,filmLevel());
    if (launched && next !== surfaceDetail) {
      surfaceDetail = next;
      launched(stationary,next);
    }
    for (const pen of drawn) pen.reset();
    drawn.clear();
    return true;
  }

  /** A view of the engine, handed to the painters as the texture NAME. Undefined while the engine still loads. A view that will be far out of focus needs only so many pixels in a row as MOST says, and one of which only a part will be seen is drawn FINER. */
  function engine(name, { finer = 1, most = Infinity, scene, seconds, voice, speech, from, window:glass, plates = 0, light = plates, mirrors = true }) {
    // On the bridge of this clip the moon hangs in every window, see bothOf in vista.mjs.
    if (view.needsFallback()) throw new Error('The camera of the game cannot draw');
    engineRoom.style.width = engineRoom.style.height = `${100*Math.min(finer, most/(host.clientWidth*devicePixelRatio))}%`;
    // And the star stands in the shell of cathedral.mjs, see cathedral-sheet.mjs.
    // Keep the extra detail in the area that will be enlarged by a crop.
    const filmWidth = playback?.width && 16*Math.ceil(playback.width*finer/16);
    const count = { simple:small, shell:createCathedralSheet, plates, light, mirrors, standpoint:from, outlook:scene === 'bridge' ? glass ?? {} : undefined, filmWidth, filmLevel:filmLevel() };
    if (view(engineRoom, scene, seconds, count, undefined, speech, undefined, voice)) {
      drawnFor = shown;
      return hand(name, engineRoom.querySelector('canvas'));
    }
    // It can miss something in the middle of a shot, for instance a finer painting. Its last picture is better than a film that stops.
    if (drawnFor === shown && !given.get(name)?.wide) return given.get(name);
  }

  /** A texture that is made for the first picture of a shot and stays for the others. */
  function once(name, make) {
    if (!lasting.has(name)) {
      const texture = make();
      if (!texture) return;
      lasting.set(name, texture);
    }
    return lasting.get(name);
  }

  /** Lets a painter paint the whole scenery, or a smaller picture, WIDE pixels wide, in its lower left corner. */
  function paint(name, seconds, state = {}, { glow = true, wide } = {}) {
    const one = made.get(name);
    if (!one?.ready) return false;
    blank();
    const detail = profile?.detail?.[name]?.[playback?.level];
    const draw = () => one.painter.draw(seconds, textures, detail ? {...state, detail:detail*(state.detail ?? 1)} : state);
    if (wide) gl.viewport(0, 0, wide, Math.round(wide*9/16));
    if (painters[name].edges) edgeSheet.fill(draw, wide);
    else draw();
    blank();
    if (glow) lens('bridge', seconds, true);
    blank();
    return true;
  }
  const module = name => made.get(name)?.module;
  /** What has been painted so far, as a texture for another painter: all of it, or only the lower left part of it, WIDE pixels wide. */
  function photograph(name, wide = gl.drawingBufferWidth) {
    const known = given.get(name), high = Math.round(wide*9/16);
    gl.activeTexture(gl.TEXTURE0);
    if (known?.wide !== wide) {
      if (known) gl.deleteTexture(known);
      const texture = Object.assign(gl.createTexture(), { wide });
      given.set(name, texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      // The sheet has no alpha, and a texture that has one could not take its picture.
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(wide))+1, gl.RGB8, wide, high);
      sampled(false);
    } else gl.bindTexture(gl.TEXTURE_2D, known);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, wide, high);
    gl.generateMipmap(gl.TEXTURE_2D);
    return given.get(name);
  }

  /** Shows the scenery SIZE times as large, so that the place AT of it stands at TO. */
  function place(size = 1, at = [0, 0], to = at) {
    const next = { size, x:to[0]-at[0]*size, y:to[1]-at[1]*size };
    if (next.size === frame.size && next.x === frame.x && next.y === frame.y) return;
    frame = next;
    scenery.style.transform = size === 1 && !frame.x && !frame.y ? '' : `translate(${100*frame.x/layout.width}%, ${100*frame.y/layout.height}%) scale(${size})`;
  }

  /** Keeps the picture that has just been painted, to melt it into the next one. SHARE is how much of it covers what was kept before. */
  function keep(share = 1) {
    if (hidden) return;
    kept.setTransform(before.width/layout.width, 0, 0, before.width/layout.width, 0, 0);
    kept.globalAlpha = share;
    smoothed(kept).drawImage(scenery, frame.x, frame.y, layout.width*frame.size, layout.height*frame.size);
    kept.globalAlpha = 1;
  }
  /** How much of the kept picture still lies over the new one. */
  function melt(share) {
    if (hidden) return;
    before.hidden = share <= 0;
    before.style.opacity = share;
  }
  /** The film stands still. The picture that has just been painted, as one sees it, lies over the scenery, because what is prepared meanwhile is painted on the same sheet. */
  function cover() {
    keep(before.hidden ? 1 : 1-before.style.opacity);
    melt(1);
  }
  let hidden = false;
  /** Only the graphics card sees the pictures that follow, until this ends. The last one, which has just been painted, stands over them. */
  function hide(all) {
    if (all === hidden) return;
    if (all) {
      keep();
      kept.setTransform(1, 0, 0, 1, 0, 0);
      for (const sheet of people) kept.drawImage(sheet, 0, 0);
      melt(1);
    }
    hidden = all;
    for (const sheet of people) sheet.style.visibility = all ? 'hidden' : '';
    if (!all) melt(0);
  }
  /** The picture is complete. */
  function end() { busy = performance.now()-last; }
  /** Finds out before the film begins how long this computer needs for a picture, and chooses how fine it will be. DRAW draws one. */
  function rehearse(draw) {
    if (!adapts || recordWidth || playback) return;
    const pixel = new Uint8Array(4), finished = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel), times = [];
    finished();
    for (let i = 0; i < 4; i++) {
      const began = performance.now();
      draw();
      finished();
      times.push(performance.now()-began);
    }
    // Other work only ever makes a picture slower.
    howFine.expect(Math.min(...times));
    draw();
  }

  /** A sheet of the people, on the layout of the film. The second one lies over the first. */
  function foreground(which = 0) {
    const pen = pens[which];
    if (!drawn.has(pen)) {
      drawn.add(pen);
      pen.setTransform(before.width/layout.width, 0, 0, before.width/layout.width, 0, 0);
      smoothed(pen);
    }
    return pen;
  }
  /** How far a sheet of the people is out of focus, in units of the layout, how bright it is, and how much WIDER than the picture. Beyond its edge there is nothing, and that must not blur into the picture. */
  function focus(which, blur = 0, bright = 1, wider = 1) {
    const fits = people[which].clientWidth/layout.width;
    people[which].style.filter = blur || bright !== 1 ? `blur(${(blur*fits).toFixed(2)}px) brightness(${bright.toFixed(3)})` : '';
    people[which].style.transform = wider === 1 ? '' : `scale(${wider})`;
  }

  // --- Shots that are not on yet ---------------------------------------------------------------------------------------
  const sparePen = sheet('').getContext('2d'), nothing = () => {};
  let noPicture;
  /**
   * Lets the card translate all that a shot needs, one program with each picture of the film, see first-draws.mjs. DRAW is the shot's own, and TIMES are
   * moments of it that look different. The painters of the shot have to be ready. COVERED says that nobody sees the sheet, so nothing has to wait for a picture. True once all is done.
   */
  async function translate(draw, times, signal, covered = false) {
    if (playback && !covered) return false;
    const stop = stopped(signal), aside = createAside();
    // The people have cards of their own, and so has the engine.
    const stage = { ...aside.stage, engine:() => noPicture };
    for (const time of times) for (let more = true; more;) {
      await cardIsFree(gl, stop, mostWait);
      if (stop()) break;
      const work = () => aside.run(() => firstDraws.oneOf(() => draw(stage, time)));
      more = covered ? work() : await withPicture(work, signal);
    }
    aside.release();
    for (const { painter } of made.values()) painter?.forget?.();
    return !stop();
  }
  // The sheet of the scenery is empty once the browser has shown it. Whoever draws a single point there at any other time than right before a picture shows an
  // empty sheet with that point.
  let waiting = [];
  /** Does some WORK right before the next picture of the film. */
  const withPicture = (work, signal) => new Promise((resolve, reject) => {
    const mine = () => { try { resolve(work()); } catch (error) { reject(error); } };
    waiting.push(mine);
    signal.addEventListener('abort', () => {
      waiting = waiting.filter(one => one !== mine);
      resolve(false);
    }, { once:true });
  });
  const beforePicture = () => waiting.shift()?.();
  /** Draws the engine's part of a shot once, as DRAW asks for it at this TIME, where nobody sees it. */
  async function translateEngine({ engine:scene }, draw, time, { signal } = {}) {
    const stop = stopped(signal), aside = createAside();
    await view.prepare(scene, { standpoint:{}, outlook:{}, simple:small, shell:createCathedralSheet, filmLevel:filmLevel() });
    let there = false;
    const stage = { ...aside.stage, paint:() => true, photograph:() => noPicture, engine:(name, asked) => { there = Boolean(engine(name, asked)); return noPicture; } };
    for (let tries = 0; !there && tries < 200 && !stop(); tries++) {
      await new Promise(resolve => setTimeout(resolve, 8));
      if (!stop()) aside.run(() => draw(stage, time));
    }
    aside.release();
  }
  /** What a shot needs to draw while another one is on: a stage without people, with pictures of its own. */
  function createAside() {
    const own = [given, lasting, drawnFor], spare = [new Map(), new Map()];
    noPicture ??= hand('no picture', sparePen.canvas);
    return {
      stage:{ ...film, faces:{ draw:nothing }, foreground:() => sparePen, focus:nothing, place:nothing },
      run(work) {
        [given, lasting] = spare;
        try {
          return work();
        } finally {
          [given, lasting, drawnFor] = own;
          blank();
        }
      },
      release() {
        for (const texture of new Set(spare.flatMap(kept => [...kept.values()]))) if (texture !== noPicture) gl.deleteTexture(texture);
      },
    };
  }

  function dispose() {
    gone = true;
    playback?.dispose();
    for (const { painter } of made.values()) painter?.release?.();
    made.clear();
    for (const bitmap of drawings.values()) bitmap.close();
    drawings.clear();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    host.replaceChildren();
  }

  const film = { faces, prepare, translate, translateEngine, ready, keepOnly, present, begin, beforePicture, engine, hand, texture:name => textures.get(name), drawing:address => drawings.get(address), paint, module, photograph, place, once, keep, melt, cover, hide, end, rehearse, foreground, focus, dispose, scenery, get fineness() { return before.width/layout.width; }, get lost() { return gl.isContextLost(); } };
  return film;
}

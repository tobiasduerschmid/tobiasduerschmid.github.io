import { inspectionDeck } from './yard-watch.mjs';
import { createVent } from './air-vent.mjs';
import { chairBack, glassOutline, shutterCrops } from './scene-sun.mjs';
import { renderBudget, deviceHints, filmWidth, lightingScale } from './render-budget.mjs';
import { compile, preloadPass } from './shader-program.mjs';
import { createReceiver } from './receiver-actor.mjs';
import { prepareCharacterMaps } from './character-material.mjs';
import { createRescue } from './rescue-webgl.mjs';
import { createCabin } from './cabin-effects.mjs';
import { planetShader } from './planet.mjs';
import { optics } from './optics.mjs';
import { earthShader } from './earth.mjs';
import { aimAtEarth } from './earth-globe.mjs';
import { earthMap, earthMaps } from './earth-views.mjs';
import { decodeLayer, drawLayer, earthLayers, isLayer, layerUniforms } from './earth-layers.mjs';
import { fetchMap } from './earth-files.mjs';
import { decodeImage, download, textureSize } from './picture-files.mjs';
import { memoryPlates, memoryExposure, closeUpStart } from './discovery.mjs';
import { reactionPlates, deskTextures, createReaction } from './world-reaction.mjs';
import { firstRecord, recordOf, boardEnd, pullBack } from './reaction-cues.mjs';
import { observation, observationKey, observationPhoto, showsPapers } from './observation-photo.mjs';
import { observationCamera, recordFits, recordTexture } from './stellar-record.mjs';
import { actorAtlas, actorTexture } from './ridge-atlas.mjs';
import { createObserver } from './ridge-actor.mjs';
import { deepSpace } from './deep-space.mjs';
import { orbitPictures, orbitPlates } from './orbit-plates.mjs';
import { nightBackdrop } from './night-backdrop.mjs';
import { nightPlates } from './night-view.mjs';
import { exposeRidge, ridgeLooks } from './night-camera.mjs';
import { cruiseVertex } from './departure.mjs';
import { createWanderer, uploadShip } from './wanderer.mjs';
import { shipSampling } from './wanderer-sampling.mjs';
import { coreShader } from './core.mjs';
import { composite, exposeCrop, lightingBuffer, sampleLighting } from './retina.mjs';
import { interiorShader } from './interiors.mjs';
import { bayPlates, engineBay } from './engine-bay.mjs';
import { smokeAtlas } from './bay-smoke.mjs';
import { createJumpDebris } from './jump-debris.mjs';
import { jumpShader } from './vortex.mjs';
import { jumpTime } from './flight-time.mjs';
import { launchAt, takeOver } from './launch.mjs';
import { createLaunch } from './launch-uniforms.mjs';
import { createBerth } from './yard-arms.mjs';
import { yardShader } from './yard.mjs';
import { driftFragment, driftVertex, debrisField } from './drift.mjs';

export { compile };

// All shots share a 16:9 gate. Object-fit crops it exactly like the underlying still.
// Only the glass admits the sky, orbital instruments and their light.
export function glassMatte(windowOnly = false) {
  const mask = document.createElement('canvas');
  mask.width = 1672;
  mask.height = 941;
  const ctx = mask.getContext('2d');
  if (windowOnly) {
    ctx.fillRect(0, 0, mask.width, mask.height);
    return mask;
  }
  const edge = new Path2D(glassOutline);
  ctx.filter = 'blur(3px)';
  ctx.fill(edge);
  // The chair is the nearest thing in the picture, so its rim is sharper.
  ctx.clearRect(...chairBack);
  ctx.beginPath();
  ctx.rect(...chairBack);
  ctx.clip();
  ctx.filter = 'blur(1.5px)';
  ctx.fill(edge);
  return mask;
}

function texture(gl, image, key) {
  const source = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, source);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const wrapping = key === 'collector' || passageTextures.includes(key) ? gl.REPEAT
    : materials.includes(key) || surfaces.includes(key) || key === 'ridge' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, earthMap(key) ? gl.REPEAT : wrapping);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapping);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  // At a grazing angle one pixel can span many bolts along the plate but
  // less than a single seam across it. Filter the two axes independently.
  if (surfaces.includes(key) || passageTextures.includes(key) || memoryPlates.includes(key) || materials.includes(key) || reactionPlates.includes(key)) {
    const filter = gl.getExtension('EXT_texture_filter_anisotropic');
    if (filter) {
      const samples = Math.min(passageTextures.includes(key) ? 8 : 4, gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
      gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, samples);
    }
  }
  const cutout = actorTexture(key);
  const pixels = cutout ? actorAtlas(key,image) : image;
  // Filter coverage and radiance together down the whole mip chain.
  if (cutout) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  } finally {
    if (cutout) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  }
  gl.generateMipmap(gl.TEXTURE_2D);
  return source;
}

// Program, source artwork, story phase and surface treatment. A close-up
// starts from the room without the person, who is drawn on top of it. The
// engine bay brings its own programs.
// Compile each interior with a constant phase so mobile GPUs can drop the unused lighting paths.
const interior = phase => interiorShader.replace('uniform float phase;', 'const float phase = ' + phase + '.;');
const scenes = {
  bridge: [planetShader, 'bridge', 0, 4],
  pioneer: [planetShader, 'bridge', 1, 4],
  orders: [planetShader, 'bridge', 2, 4],
  departure: [earthShader, 'departure', 0],
  lost: [earthShader, 'departure', -1],
  jump: [jumpShader, 'passage-walls', 2],
  yard: [yardShader, 'yard', 0],
  core: [coreShader, 'core', 0, 0],
  signal: [interior(0), 'signal-empty', 0, 0],
  blackout: [undefined, 'blackout-empty'],
  reunion: [interior(2), 'reunion', 2, 0],
  rescue: [planetShader, 'rescue', 3],
};

const cabinScenes = new Set(['signal','blackout','reunion','orders']);
const rescueScenes = new Set(['rescue','pioneer']);
// What stands behind the glass of the bridge is light enough to be drawn as
// fine as the screen at any load. Only a weak device may draw it coarser.
const glazedScenes = new Set(['bridge','pioneer','orders']);
const flightScenes = new Set(['departure','jump','rescue']);
const receivers = new Set(['signal','blackout']);
// These look at what lies outside the ship on her first orbit.
const seesOrbit = scene => scenes[scene][0] === planetShader || scene === 'blackout';
const atmospheric = ['space', 'cyclone'];
const materials = ['alloy', 'basalt', 'clouds'];
const surfaces = ['machinery', 'hull'];
const passageTextures = ['passage-walls', 'passage-net'];
const space = [...materials, ...surfaces];
function textureKeys(scene) {
  const [source, key] = scenes[scene];
  if (source === planetShader) {
    const windows = ['glass'];
    if (scene === 'rescue') windows.push('yard');
    const props = scene === 'bridge' ? ['collector'] : surfaces;
    return [key, ...windows, ...materials, ...atmospheric, ...props];
  }
  if (source === jumpShader) return [key, 'passage-net', 'yard', 'clouds', 'alloy', ...surfaces];
  if (scene === 'lost') return [key, 'space', ...materials, ...earthLayers(scene), ...memoryPlates];
  if (source === earthShader) return [key, 'yard', 'space', ...space, ...earthLayers(scene)];
  if (scene === 'yard') return [key, ...earthMaps(scene), ...earthMaps('photograph'), ...space, ...reactionPlates];
  if (scene === 'blackout') return [key, scene, smokeAtlas, ...materials, ...atmospheric, 'collector', ...surfaces];
  if (scene === 'core') return [key, 'alloy'];
  return [key, ...(receivers.has(scene) ? [scene] : []), 'alloy', ...surfaces];
}

const sceneKeys = new Map(Object.keys(scenes).map(name => [name, textureKeys(name)]));
// What the last observation is made of. A jump to the newspapers fetches it.
const observationKeys = sceneKeys.get(observation.scene).filter(key => !memoryPlates.includes(key));

const resolveFrame = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
${sampleLighting}
void main() { color = lighting(); }`;
const noCrop = [0, 0, 0, 0];

// Give the decoder the compressed file. Passing an already decoded HTML
// image to createImageBitmap can synchronously decode it a second time
// on the main thread, interrupting the line before each cut.
async function decode(key, { texture: limit, card, constrained }) {
  if (isLayer(key)) return decodeLayer(key, { limit, card, constrained });
  const map = earthMap(key);
  if (map) return fetchMap(map, limit);
  // The keepsake uses the original picture, independent of the layered
  // actor atlas in the childhood close-up.
  const blob = await download(key === 'childPrint' ? 'wonder' : key);
  if (window.createImageBitmap) {
    let original;
    try {
      // Bitmap uploads ignore UNPACK_FLIP_Y_WEBGL. Flip once, while
      // decoding, even when the device also needs a smaller texture.
      original = await createImageBitmap(blob,{ imageOrientation:'flipY' });
      const { w,h,resizeWidth,resizeHeight } = textureSize(limit,original);
      if (w === resizeWidth && h === resizeHeight) return original;
      const pixels = await createImageBitmap(original, 0, 0, w, h, { resizeWidth, resizeHeight });
      original.close();
      if (pixels.width === resizeWidth && pixels.height === resizeHeight) return pixels;
      pixels.close();
    } catch {
      original?.close();
    }
  }
  // Some browsers support images but lack bitmap cropping or resizing.
  const image = await decodeImage(blob);
  const { w,h,resizeWidth,resizeHeight } = textureSize(limit,image);
  if (w === resizeWidth && h === resizeHeight) return image;
  const crop = document.createElement('canvas');
  crop.width = resizeWidth;
  crop.height = resizeHeight;
  crop.getContext('2d').drawImage(image, 0, 0, w, h, 0, 0, resizeWidth, resizeHeight);
  return crop;
}

function betweenFrames() {
  return new Promise(resolve => {
    if (window.requestIdleCallback) window.requestIdleCallback(resolve, { timeout: 150 });
    else window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
  });
}

// These models need no canvas in their worker.
const plainMeshes = new Set(['ship', 'telescope']);

// Optional warm-up. The normal synchronous constructors still work for
// direct seeks, blocked module workers, and browsers without OffscreenCanvas.
// A model that a scene cannot do without gets `limit` milliseconds.
function prepareModel(name, signal, compact, limit = 8000) {
  if (!name || !window.Worker || !plainMeshes.has(name) && !window.OffscreenCanvas) return;
  return new Promise(resolve => {
    const worker = new Worker(new URL('./model-worker.mjs',import.meta.url),{ type:'module' });
    const cancel = () => finish();
    const timeout = limit && setTimeout(cancel, limit);
    function finish(data) {
      clearTimeout(timeout);
      signal.removeEventListener('abort',cancel);
      worker.terminate();
      resolve(data);
    }
    signal.addEventListener('abort',cancel,{ once:true });
    worker.onmessage = event => finish(event.data);
    worker.onmessageerror = cancel;
    worker.onerror = event => { event.preventDefault(); cancel(); };
    worker.postMessage({ scene:name, compact });
  }).catch(() => undefined);
}

// One shared context for the film and the playable bridge. No GPU readback in the frame loop.
export function createVista(refresh, fixedWidth, { idleDock = false, painted = false, windowOnly = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'orbital-view';
  canvas.setAttribute('aria-hidden', 'true');
  const assets = new Map();
  const decoding = new Map();
  const textures = new Map();
  const programs = new Map();
  let gl;
  let drift;
  let lens;
  let docked, lookout;
  let launch;
  // The dock that was last in the picture, and what the orbit continues of it.
  let lastDock, dock;
  let observer, night, heavens, orbit, bay, reaction, trace;
  let photograph, papersShown = false;
  // The pictures of Earth are still there after a jump fetched them for it.
  let photographMade = false;
  let ship;
  let drawHull;
  let cruising;
  let debris;
  let receiver;
  let cabin, vent;
  let rescue;
  let budget;
  let preparing;
  // The shot that was prepared last, until it plays.
  let awaited;
  let preparation;
  let requested;
  let buffer;
  let focus;
  let active;
  let retainedScene;
  let last;
  const sampleScale = lightingScale();
  const ridgeGaze = ridgeLooks();
  let scale = 1;
  let disabled = false;
  let failedScene;

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    active = retainedScene = failedScene = undefined;
    textures.clear();
    programs.clear();
    observer = night = heavens = orbit = bay = reaction = trace = photograph = undefined;
    preparation?.abort();
    drift = lens = buffer = focus = ship = drawHull = docked = lookout = cruising = receiver = cabin = vent = rescue = debris = launch = undefined;
    canvas.hidden = true;
    refresh();
  });
  canvas.addEventListener('webglcontextrestored', refresh);

  function needed(key) {
    return papersShown && observationKeys.includes(key)
      || [requested, retainedScene, preparing].some(scene => sceneKeys.get(scene)?.includes(key));
  }

  function asset(key) {
    if (textures.has(key)) return true;
    if (!assets.has(key)) {
      if (key === 'glass') assets.set(key, glassMatte(windowOnly));
      else {
        assets.set(key, null);
        // The two editions use the same coordinates. Fetch only one and
        // keep the compact print available if the larger file is missing.
        const source = key === 'press' && budget.texture >= 4096
          ? decode('retina/press', budget).catch(() => decode(key, budget))
          : decode(key, budget);
        const ready = source.then(image => {
          if (needed(key)) assets.set(key, image);
          else {
            image.close?.();
            assets.delete(key);
          }
        }).catch(() => {
          assets.set(key, false);
        }).finally(() => {
          decoding.delete(key);
          if (papersShown || sceneKeys.get(requested)?.includes(key)) refresh();
        });
        decoding.set(key, ready);
      }
    }
    return assets.get(key);
  }

  function upload(key) {
    if (textures.has(key)) return;
    const pixels = assets.get(key);
    if (isLayer(key)) {
      upload('clouds');
      textures.set(key, drawLayer(gl, compile, key, pixels, textures.get('clouds')));
    } else textures.set(key, texture(gl, pixels, key));
    // The GPU owns its own copy. Re-decode from the browser cache only
    // when revisiting a discarded scene or recovering a lost context.
    pixels.close?.();
    assets.delete(key);
  }

  // Asks for what the photograph is made of. False while some of it is missing.
  function observationReady() {
    return observationKeys.map(asset).every(pixels => pixels !== null);
  }

  // The last picture of the count over Earth, drawn as its own shot draws it.
  // STATE is the launch of the shot on screen, which comes back afterwards.
  function photographObservation(state) {
    const { scene, seconds, count } = observation;
    photographMade = true;
    if (observationKeys.some(key => asset(key) === false)) return photograph.take(textures);
    for (const key of observationKeys) upload(key);
    heavens ??= deepSpace(gl,compile,budget.constrained);
    while (!heavens.advance(textures) || heavens.unfinished);
    photograph.take(textures, width => {
      launch(launchAt(scene,seconds,{}));
      backdrop(scene,program(scenes[scene][0]),width,seconds,count);
      lens(scene,seconds);
      launch(state);
    });
  }

  // The newspaper keeps the drawing of the first record, the bridge its own.
  function drawTrace(record, voiceTime) {
    trace ??= observationCamera(gl,compile);
    trace(record,voiceTime,textures.get(record === firstRecord ? 'notes' : 'tally'));
  }

  function bind(key, slot, location) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    upload(key);
    gl.bindTexture(gl.TEXTURE_2D, textures.get(key));
    gl.uniform1i(location, slot);
  }

  function program(source) {
    if (!programs.has(source)) programs.set(source, compile(gl, source));
    return programs.get(source);
  }

  // A resized window keeps the old picture until the new one is done, also
  // while the film is paused. A cut that nothing prepared cannot wait: the
  // software player would show through, so paint all of it now.
  function paintNext(plates) {
    while (!plates.advance(textures));
    // This runs inside the player's draw, which asks for the next frame when
    // it returns. Asking earlier would start a second loop beside it.
    if (plates.unfinished) queueMicrotask(refresh);
  }

  // Preloading and a direct jump to a shot use the same model constructors.
  // Never draw into the visible frame during preparation.
  function models(scene, buildPass = compile, prepared) {
    const sailing = flightScenes.has(scene);
    if (sailing || scene === 'yard') {
      ship ??= uploadShip(gl,prepared);
      drawHull ??= shipSampling(gl, buildPass, () => budget.constrained || !fixedWidth && scale < .6);
    }
    if (sailing) cruising ??= createWanderer(gl, buildPass, drawHull, {ship, vertexSource: cruiseVertex});
    if (scene === 'lost') {
      observer ??= createObserver(gl,buildPass,budget.constrained);
      night ??= nightBackdrop(gl,buildPass,budget.constrained);
    }
    if (sceneKeys.get(scene).includes('space')) heavens ??= deepSpace(gl,buildPass,budget.constrained);
    if (seesOrbit(scene)) orbit ??= orbitPlates(gl,buildPass,budget.constrained);
    if (scene === 'blackout') bay ??= engineBay(gl,buildPass,budget.constrained);
    if (scene === 'yard') {
      if (!idleDock) {
        reaction ??= createReaction(gl,buildPass,{ compact:budget.constrained,
          // The film copes with a late telescope, but not with building it here.
          loadModel:signal => prepareModel('telescope',signal,budget.constrained,0) });
        lookout ??= inspectionDeck(gl,buildPass);
      }
      docked ??= createWanderer(gl, buildPass, drawHull, {ship, berth: createBerth(gl,buildPass,idleDock,budget.texture)});
    }
    if (scene === 'orders') vent ??= createVent(gl,buildPass);
    if (scene === 'jump') debris ??= createJumpDebris(gl, buildPass);
    if (scene === 'bridge' && !windowOnly) drift ??= debrisField(gl, buildPass(gl, driftFragment, driftVertex));
    if (receivers.has(scene)) {
      receiver ??= createReceiver(gl, buildPass, budget.constrained);
      receiver.prepare(scene,prepared);
    }
    if (cabinScenes.has(scene)) cabin ??= createCabin(gl, buildPass);
    if (rescueScenes.has(scene)) rescue ??= createRescue(gl, buildPass);
  }

  // Keep the back buffer at display density. A cut, decode or resize isn't overload.
  function resize(scene, outgoing, cadence, shared) {
    const now = performance.now();
    // Two shots in one frame say nothing about what the next one will cost.
    const elapsed = !shared && !outgoing && active === scene ? now - last : 0;
    scale = fixedWidth ? 1 : shared ?? sampleScale(scene, elapsed, cadence);
    if (!outgoing) last = now;
    // Cover cropping can make the uncropped film wider than the display.
    const width = fixedWidth ?? filmWidth(budget, canvas.clientWidth, canvas.clientHeight, devicePixelRatio);
    // The bridge header takes a little height from the final shot. Reuse
    // the film buffer for that small crop instead of reallocating at handoff.
    // On a phone the camera's strip gets lower while it leaves the last
    // observation. There the first buffer serves until the papers are gone.
    const keepFilm = !fixedWidth && width < canvas.width
      && (scene === 'bridge' && width >= .9 * canvas.width || papersShown);
    if (width !== canvas.width && !keepFilm) {
      canvas.width = width;
      canvas.height = width * 9 / 16;
    }
    if (fixedWidth || glazedScenes.has(scene) && !budget.constrained) return canvas.width;
    return Math.max(640, 16 * Math.ceil(canvas.width * scale / 16));
  }

  function trimTextures(scene, keep) {
    const keys = new Set([...sceneKeys.get(scene), ...materials]);
    if (awaited === scene) awaited = undefined;
    // The next shot may have its plates already while the last dissolve ends.
    const near = [scene, keep, preparing, awaited].filter(Boolean);
    if (scene !== 'yard' && keep !== 'yard') reaction?.release();
    if (scene === 'lost' || scene === 'yard') keys.add('notes');
    if (scene === 'bridge') keys.add('tally');
    if (near.includes('lost')) for (const name of nightPlates) keys.add(name);
    else night?.release(textures);
    if (near.some(name => sceneKeys.get(name).includes('space'))) keys.add('nebula');
    else heavens?.release(textures);
    if (near.some(seesOrbit)) for (const name of orbitPictures) keys.add(name);
    else orbit?.release(textures);
    if (near.includes('blackout')) for (const name of bayPlates) keys.add(name);
    else bay?.release(textures);
    if (scene === 'yard') for (const name of deskTextures) keys.add(name);
    if (scene === 'yard' || keep === 'yard') keys.add(observationKey);
    if (keep) for (const name of sceneKeys.get(keep)) keys.add(name);
    // When the dissolve ends, drop only the outgoing set. The next
    // shot may already be uploading its own textures in the background.
    const candidates = active === scene && retainedScene ? sceneKeys.get(retainedScene) : textures.keys();
    for (const name of candidates) {
      if (keys.has(name) || !textures.has(name)) continue;
      gl.deleteTexture(textures.get(name));
      textures.delete(name);
    }
    for (const [name, pixels] of assets) {
      if (pixels && !keys.has(name) && !needed(name)) {
        pixels.close?.();
        assets.delete(name);
      }
    }
    retainedScene = keep;
  }

  // Both the lunar dock and the desk photograph use this sky, with the
  // same lighting but different shutter times and views of Earth.
  function backdrop(scene,pass,pixels,seconds,count,view=scene) {
    const [source,key,phase] = scenes[scene];
    const planet = source === planetShader;
    const earth = source === earthShader;
    gl.useProgram(pass.program);
    const u = pass.uniforms;
    if (planet || earth) gl.uniform1f(u.count ??= gl.getUniformLocation(pass.program, 'count'), count);
    if (planet) {
      bind('glass', 0, u.glass);
      bind('clouds', 1, u.clouds);
      bind('basalt', 2, u.basalt);
      bind('nebula', 3, u.nebula);
      bind('cyclone', 4, u.cyclone);
      orbitPictures.forEach((name, i) => {
        bind(name, 7 + i, u[name] ??= gl.getUniformLocation(pass.program, name));
      });
      gl.uniform1i(u.compact ??= gl.getUniformLocation(pass.program, 'compact'), budget.constrained);
      if (scene === 'bridge') {
        bind('collector', 5, u.collector ??= gl.getUniformLocation(pass.program, 'collector'));
      }
    } else {
      bind(key, 0, u.plate);
      if (source === jumpShader) {
        bind('clouds', 1, u.clouds);
        bind('passage-net', 2, u.net ??= gl.getUniformLocation(pass.program, 'net'));
      }
      else if (earth || scene === 'yard') {
        bind('clouds', 1, u.clouds);
        if (!earth) bind('basalt', 2, u.basalt);
        if (earth) {
          bind('nebula', 2, u.nebula);
          earthLayers(view).forEach((layer, i) => {
            const uniform = layerUniforms[i];
            bind(layer, i + 3, u[uniform] ??= gl.getUniformLocation(pass.program, uniform));
          });
        } else {
          const [day, night] = earthMaps(view);
          bind(day, 3, u.dayMap);
          bind(night, 4, u.nightMap);
        }
        aimAtEarth(gl, pass, view);
      }
    }
    gl.uniform1f(u.time, seconds);
    gl.uniform1f(u.phase, phase);
    gl.uniform2f(u.resolution, pixels, pixels * 9 / 16);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw(target, scene, elapsed, count, outgoing, speech, cadence, voiceTime, plain, shared) {
    if (!gl) gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true });
    if (!gl) { disabled = true; return false; }
    if (gl.isContextLost()) return false;
    budget ??= renderBudget({
      texture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      buffer: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      viewport: gl.getParameter(gl.MAX_VIEWPORT_DIMS),
      ...deviceHints(), fixedWidth,
    });
    const [source, key, phase, material] = scenes[scene];
    const earth = source === earthShader;
    const warp = source === jumpShader;
    const seconds = warp ? jumpTime(elapsed) : elapsed;
    const docking = scene === 'rescue';
    const flight = earth || warp || docking;
    const keys = sceneKeys.get(scene);
    papersShown = scene === 'yard' && !idleDock && voiceTime != null && showsPapers(voiceTime);
    photograph ??= observationPhoto(gl);
    if (scene === 'yard' && !papersShown) photograph.discard(textures);
    if (!receiver && receivers.has(scene) && requested!==active) void prepareCharacterMaps(budget.constrained);
    let pending = false;
    for (const name of keys) {
      if (idleDock && reactionPlates.includes(name)) continue;
      const pixels = asset(name);
      // A missing flashback should still leave the count over Earth.
      if (pixels === false && (memoryPlates.includes(name) || reactionPlates.includes(name))) continue;
      if (pixels === false) throw new Error('Scene texture unavailable');
      if (!pixels) pending = true;
    }
    if (papersShown && photograph.missing(textures) && !observationReady()) pending = true;
    if (pending) {
      // The title has no previous shot to prepare its shader. Let the
      // driver link it while the camera waits for the source images.
      if (source && !programs.has(source)) programs.set(source, preloadPass(gl, source));
      return false;
    }
    // A layer has a frame of its own. Draw it before the picture's is open.
    for (const name of keys) if (isLayer(name)) upload(name);
    const pass = source && program(source);
    const memory = scene === 'lost' && memoryPlates.every(asset) ? memoryExposure(voiceTime) : 0;
    const yard = source === yardShader;
    const montage = yard && !idleDock && voiceTime != null && voiceTime < boardEnd && reactionPlates.every(asset);
    const finish = program(flight || yard ? resolveFrame : composite);
    if (source && !pass || !finish) throw new Error('Scene program unavailable');
    if (canvas.parentElement !== target) target.prepend(canvas);
    canvas.hidden = false;
    // Without a narrator there is no cue to launch on. The dock stands idle.
    const berthed = yard && voiceTime == null;
    // The orbit keeps the pose in which the dock really showed the ship.
    if (scene === 'departure' && lastDock) dock = takeOver(lastDock,seconds,dock);
    const state = launchAt(scene,seconds,{ berthed, painted:plain, dock });
    if (yard) {
      lastDock = state;
      if (!outgoing) dock = undefined;
    }
    launch ??= createLaunch(gl);
    launch(state);
    const size = resize(scene, outgoing, cadence, shared);
    if (!outgoing && active !== scene) models(scene);
    if (scene === 'orders' && voiceTime != null) {
      lens ??= optics(gl,compile);
      gl.viewport(0,0,canvas.width,canvas.height);
      vent(voiceTime,bind);
      lens('vent',seconds);
      return true;
    }
    if (scene === 'blackout') {
      for (const name of keys) upload(name);
      paintNext(heavens);
      paintNext(orbit);
      paintNext(bay);
      bay.draw(seconds,textures,count);
      // The torn cable and its sparks are behind her.
      cabin(scene,seconds,textures);
      bay.sparks(seconds);
      receiver(seconds,textures,scene,speech);
      return true;
    }
    // Smaller views keep the live text strip when the crop omits a dip.
    // Every size needs the completed trace for the first edition.
    const traced = fixedWidth || (canvas.clientWidth >= 800 && canvas.clientWidth >= 1.4 * canvas.clientHeight);
    const observed = recordOf(scene, seconds, voiceTime);
    const fits = observed === firstRecord ? traced : observed && (fixedWidth || recordFits(observed, canvas));
    const record = fits && voiceTime >= observed.start && observed;
    if ((record === firstRecord || montage && papersShown) && !textures.has('notes')) {
      textures.set('notes', recordTexture(gl,budget.texture));
    }
    if (record && record !== firstRecord && !textures.has('tally')) {
      textures.set('tally', recordTexture(gl,budget.texture,record));
    }
    if (montage) {
      lens ??= optics(gl,compile);
      for (const name of reactionPlates) upload(name);
      upload('clouds');
      upload('basalt');
      gl.viewport(0,0,canvas.width,canvas.height);
      if (papersShown && photograph.coarse(textures) && observationReady()) {
        photographObservation(state);
        // Until the camera moves, the picture is the one just taken. Leave it
        // at that, so that the cut costs no more than the shot before it.
        if (pullBack(voiceTime) === 0) {
          if (traced) drawTrace(firstRecord,observation.voiceTime);
          return true;
        }
      }
      const seen = fixedWidth ? 1 : Math.min(1, canvas.clientWidth/canvas.clientHeight*9/16);
      const complete = reaction.draw(voiceTime,textures,lens,width=>{
        upload('alloy');
        backdrop(scene,pass,width,0,0,'photograph');
      },{ seen, penned:traced ? 1 : 0 });
      // A paused player draws only when asked. Come back for the next step.
      if (!complete || reaction.overdue()) requestAnimationFrame(refresh);
      return complete;
    }
    if (memory) {
      lens ??= optics(gl, compile);
      for (const name of memoryPlates) upload(name);
      for (const name of materials) upload(name);
      paintNext(night);
      if (memory === 1) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        const wide = voiceTime < closeUpStart;
        if (!wide || !outgoing && active !== scene) ridgeGaze.cut();
        const looks = wide ? ridgeGaze.next(canvas.width, scale, budget.constrained) : [[0,0]];
        exposeRidge(lens, looks, (aside, again) => observer(voiceTime, seconds, count, textures, aside, again));
        // A single look still has stair steps for the lens to soften.
        lens('ridge', seconds, looks.length > 1);
        // Orbit follows without a cut. Paint its sky meanwhile, a part a frame.
        if (!night.unfinished && (!textures.has('nebula') || heavens.unfinished)) {
          upload('space');
          heavens.advance(textures);
        }
        return true;
      }
    }
    if (keys.includes('space')) {
      upload('space');
      paintNext(heavens);
    }
    if (source === planetShader) paintNext(orbit);
    // Preserve display density on the limb and the rotating cloud layers.
    const direct = (yard || flight) && size === canvas.width;
    if (direct) gl.viewport(0, 0, canvas.width, canvas.height);
    else {
      buffer ??= lightingBuffer(gl);
      buffer.begin(size);
    }
    const pixels = direct ? canvas.width : size;
    backdrop(scene,pass,pixels,seconds,count);

    if (!direct) {
      let rect = noCrop;
      if (pixels < canvas.width && shutterCrops[scene]) {
        // Leave the scene's six input textures bound. Use the same shader,
        // time and shutter position, before drawing foreground objects.
        gl.activeTexture(gl.TEXTURE6);
        focus ??= lightingBuffer(gl);
        rect = exposeCrop(gl, focus, shutterCrops[scene], pass.uniforms.resolution);
        gl.bindTexture(gl.TEXTURE_2D, focus.image);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(finish.program);
      const output = finish.uniforms;
      if (!flight && !yard) {
        bind(key, 0, output.plate);
        bind('alloy', 1, output.alloy);
        gl.uniform1f(output.count ??= gl.getUniformLocation(finish.program, 'count'), count);
        gl.uniform1f(output.phase, material);
        gl.uniform1f(output.time, seconds);
        gl.uniform2f(output.resolution, canvas.width, canvas.height);
      }
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, buffer.image);
      gl.uniform1i(output.frame, 2);
      gl.uniform1i(output.focus ??= gl.getUniformLocation(finish.program, 'focus'), rect === noCrop ? 2 : 6);
      gl.uniform4fv(output.focusRect ??= gl.getUniformLocation(finish.program, 'focusRect'), rect);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (memory) lens.insert(memory, () => observer(voiceTime, seconds, count, textures));
    if (keys.includes('hull')) {
      bind('alloy', 1, null);
      bind('machinery', 2, null);
      bind('hull', 3, null);
      if (cabinScenes.has(scene)) {
        if (receivers.has(scene)) {
          upload(scene);
          receiver(seconds, textures, scene, speech);
        }
        cabin(scene, seconds, textures);
      } else if (rescueScenes.has(scene)) {
        if (docking) {
          bind('yard', 0, null);
          bind('rescue', 4, null);
          cruising(seconds, textures, phase);
        }
        rescue(scene, seconds, textures);
      } else {
        bind('yard', 0, null);
        if (warp) debris(seconds, false);
        const drawShip = flight ? cruising : docked;
        drawShip(seconds, textures, phase, berthed);
        if (yard && voiceTime != null && !idleDock) lookout(seconds,voiceTime,bind);
        if (warp) debris(seconds, true);
      }
    }
    if (scene === 'bridge' && !windowOnly) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures.get('glass'));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures.get('basalt'));
      drift(seconds, count);
    }
    if (flight || yard || scene === 'bridge') {
      lens ??= optics(gl, compile);
      lens(scene, seconds);
      if (record) drawTrace(record, voiceTime);
      if (!outgoing) canvas.classList.toggle('shows-trace', !!record);
    }
    return true;
  }

  // A `plain` dock has no Earth in its sky, see launchAt.
  function paint(target, scene, seconds, count = 0, outgoing, speech, cadence = 1000 / 60, voiceTime, plain = painted) {
    if (scene !== requested) {
      if (requested !== 'yard' || scene !== 'departure') lastDock = dock = undefined;
      preparation?.abort();
      failedScene = undefined;
      for (const [key, image] of assets) if (image === false) assets.delete(key);
      // Reduced motion can be selected mid-film. Release the uploaded
      // scenes and multisampled window when the user switches to stills.
      if (!scene && gl) {
        preparing = retainedScene = undefined;
        reaction?.release();
        night?.release(textures);
        heavens?.release(textures);
        orbit?.release(textures);
        bay?.release(textures);
        for (const source of textures.values()) gl.deleteTexture(source);
        textures.clear();
        for (const [key, image] of assets) {
          if (!image) continue;
          image.close?.();
          assets.delete(key);
        }
        canvas.width = canvas.height = 1;
      }
      requested = scene;
    }
    let shown = false;
    if (!disabled && scenes[scene] && failedScene !== scene) {
      try {
        // Keep both shots moving through the dissolve. Under pressure they
        // share the coarser of their two light passes, because a framebuffer
        // that changes its size twice a frame costs more than it saves. Small
        // devices reuse the complete exposure that the transition holds.
        const live = outgoing && paint.overlaps()
          && (active === outgoing.scene || retainedScene === outgoing.scene);
        const shared = live ? Math.min(sampleScale(outgoing.scene,0),sampleScale(scene,0)) : undefined;
        if (live && draw(target, outgoing.scene, outgoing.seconds, outgoing.count, true,
          outgoing.receiver, cadence, outgoing.voiceTime, plain, shared)) {
          const ctx = outgoing.context;
          ctx.globalCompositeOperation = 'copy';
          ctx.drawImage(canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
        }
        shown = draw(target, scene, seconds, count, false, speech, cadence, voiceTime, plain, shared);
        const keep = live ? outgoing.scene : undefined;
        if (shown && (active !== scene || retainedScene !== keep || photographMade)) {
          trimTextures(scene, keep);
          photographMade = false;
        }
      } catch {
        // A missing image should affect this shot only. Reset bindings
        // before the next camera takes over from the software renderer.
        failedScene = scene;
        gl?.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
    active = shown ? scene : undefined;
    canvas.hidden = !shown;
    return shown;
  }
  paint.refresh = sampleScale.refresh;
  /** Whether this device can draw two shots at once. */
  paint.overlaps = () => !budget?.constrained;
  // A crew interview borrows this context. Move it back before the interview
  // document is discarded, including when the next stop is Architecture Studio.
  paint.park = target => {
    canvas.hidden = true;
    target.prepend(canvas);
  };
  // Decode in parallel, then spread GPU work across idle periods. Cancel
  // speculative uploads if the viewer skips ahead or leaves the intro.
  paint.prepare = async scene => {
    if (!budget || disabled || !scenes[scene] || gl.isContextLost()) return;
    preparation?.abort();
    const job = preparation = new AbortController();
    preparing = scene;
    const from = active;
    const stale = () => job.signal.aborted || active !== from || disabled || gl.isContextLost();
    const shipNeeded = !ship && (flightScenes.has(scene) || scene === 'yard');
    const actorNeeded = receivers.has(scene) && !receiver?.ready(scene);
    if (actorNeeded) void prepareCharacterMaps(budget.constrained);
    const model = prepareModel(shipNeeded ? 'ship' : actorNeeded ? scene : null,job.signal,budget.constrained);
    const keys = sceneKeys.get(scene).filter(key => !textures.has(key));
    keys.forEach(asset);
    const [source] = scenes[scene];
    const finish = source === earthShader || source === jumpShader || source === yardShader || scene === 'rescue' ? resolveFrame : composite;
    try {
      for (const shader of [source, finish]) {
        if (!shader || programs.has(shader)) continue;
        await betweenFrames();
        if (stale()) return;
        if (!programs.has(shader)) programs.set(shader, preloadPass(gl, shader));
      }
      for (const key of keys) {
        await decoding.get(key);
        await betweenFrames();
        if (stale()) return;
        if (assets.get(key)) upload(key);
      }
      const prepared = await model;
      await betweenFrames();
      if (stale()) return;
      models(scene, preloadPass, prepared);
      awaited = scene;
      // Each of these reads the pictures of the ones before it.
      const plates = [sceneKeys.get(scene).includes('space') && heavens, seesOrbit(scene) && orbit,
        scene === 'blackout' && bay].filter(Boolean);
      if (!plates.length) return;
      // Two painters at once would cost the running film a frame.
      await reaction?.settled();
      if (stale()) return;
      for (const plate of plates) while (!plate.advance(textures) || plate.unfinished) {
        await betweenFrames();
        if (stale()) return;
      }
    } catch {
      // Leave the current shot running. The normal draw path retries on demand.
    } finally {
      job.abort();
      if (preparation === job) preparation = preparing = undefined;
    }
  };
  paint.needsFallback = () => disabled || !!failedScene || !!gl?.isContextLost();
  return paint;
}

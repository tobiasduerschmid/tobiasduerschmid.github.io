import { inspectionDeck } from './yard-watch.mjs';
import { createVent } from './air-vent.mjs';
import { glassOutline, shutterCrops } from './scene-sun.mjs';
import { renderBudget, deviceHints, filmWidth, lightingScale } from './render-budget.mjs';
import { compile, preloadPass } from './shader-program.mjs';
import { createReceiver } from './receiver-actor.mjs';
import { prepareCharacterMaps } from './character-material.mjs';
import { createRescue } from './rescue-webgl.mjs';
import { createCabin } from './cabin-effects.mjs';
import { planetShader } from './planet.mjs';
import { optics } from './optics.mjs';
import { earthShader } from './earth.mjs';
import { memoryPlates, memoryExposure } from './discovery.mjs';
import { reactionPlates, deskTextures, createReaction } from './world-reaction.mjs';
import { traceStart, study, dissolve, boardEnd } from './reaction-cues.mjs';
import { observationCamera, recordTexture } from './stellar-record.mjs';
import { actorAtlas, actorTexture } from './ridge-atlas.mjs';
import { createObserver } from './ridge-actor.mjs';
import { cruiseVertex } from './departure.mjs';
import { createWanderer, uploadShip } from './wanderer.mjs';
import { shipSampling } from './wanderer-sampling.mjs';
import { coreShader } from './core.mjs';
import { composite, exposeCrop, lightingBuffer, sampleLighting } from './retina.mjs';
import { interiorShader } from './interiors.mjs';
import { createJumpDebris } from './jump-debris.mjs';
import { jumpShader } from './vortex.mjs';
import { jumpTime } from './flight-time.mjs';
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
  return mask;
}

function texture(gl, image, key) {
  const source = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, source);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const wrapping = key === 'collector' ? gl.REPEAT
    : materials.includes(key) || surfaces.includes(key) || key === 'ridge' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, key.startsWith('earth-') ? gl.REPEAT : wrapping);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapping);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  // At a grazing angle one pixel can span many bolts along the plate but
  // less than a single seam across it. Filter the two axes independently.
  if (surfaces.includes(key) || memoryPlates.includes(key) || materials.includes(key) || reactionPlates.includes(key)) {
    const filter = gl.getExtension('EXT_texture_filter_anisotropic');
    if (filter) {
      const samples = Math.min(4, gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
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

// Program, source artwork, story phase and surface treatment.
// Compile each interior with a constant phase so mobile GPUs can drop the unused lighting paths.
const interior = phase => interiorShader.replace('uniform float phase;', 'const float phase = ' + phase + '.;');
const scenes = {
  bridge: [planetShader, 'bridge', 0, 4],
  pioneer: [planetShader, 'bridge', 1, 4],
  orders: [planetShader, 'bridge', 2, 4],
  departure: [earthShader, 'departure', 0],
  lost: [earthShader, 'departure', -1],
  jump: [jumpShader, 'rift', 2],
  yard: [yardShader, 'yard', 0],
  core: [coreShader, 'core', 0, 0],
  signal: [interior(0), 'signal', 0, 0],
  blackout: [interior(1), 'blackout', 1, 0],
  reunion: [interior(2), 'reunion', 2, 0],
  rescue: [planetShader, 'rescue', 3],
};

const cabinScenes = new Set(['signal','blackout','reunion','orders']);
const rescueScenes = new Set(['rescue','pioneer']);
const flightScenes = new Set(['departure','jump','rescue']);
const receivers = new Set(['signal','blackout']);
const atmospheric = ['nebula', 'cyclone'];
const materials = ['alloy', 'basalt', 'clouds'];
const geography = ['earth-day', 'earth-night'];
const surfaces = ['machinery', 'hull'];
const space = [...materials, ...geography, ...surfaces];
function textureKeys(scene) {
  const [source, key] = scenes[scene];
  if (source === planetShader) {
    const windows = ['glass'];
    if (scene === 'rescue') windows.push('yard');
    const props = scene === 'bridge' ? ['collector'] : surfaces;
    return [key, ...windows, ...materials, ...atmospheric, ...props];
  }
  if (source === jumpShader) return [key, 'yard', 'clouds', 'alloy', ...surfaces];
  if (scene === 'lost') return [key, 'nebula', ...materials, ...geography, ...memoryPlates];
  if (source === earthShader) return [key, 'yard', 'nebula', ...space];
  if (scene === 'yard') return [key, ...space, ...reactionPlates];
  return scene === 'core' ? [key, 'alloy'] : [key, 'alloy', ...surfaces];
}

const sceneKeys = new Map(Object.keys(scenes).map(name => [name, textureKeys(name)]));

const resolveFrame = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
${sampleLighting}
void main() { color = lighting(); }`;
const noCrop = [0, 0, 0, 0];

// Both orbital cameras look down on the northern hemisphere. The rest of
// the textures use the complete image at its original aspect ratio.
function textureSize(key, limit, image) {
  const earth = geography.includes(key);
  const w = earth ? (key === 'earth-day' ? 5400 : 8192) : image.width;
  const h = earth ? w / 4 : image.height;
  const ratio = Math.min(1, limit / Math.max(w, h));
  return { w, h, resizeWidth:Math.round(w*ratio), resizeHeight:Math.round(h*ratio) };
}

// Give the decoder the compressed file. Passing an already decoded HTML
// image to createImageBitmap can synchronously decode it a second time
// on the main thread, interrupting the line before each cut.
async function decode(key, limit) {
  // The keepsake uses the original picture, independent of the layered
  // actor atlas in the childhood close-up.
  const file = key === 'childPrint' ? 'wonder' : key;
  const url = new URL('../../assets/voidbound/' + file + '.webp', import.meta.url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let blob;
  try {
    const file = await fetch(url, { signal:controller.signal });
    if (!file.ok) throw new Error('Missing scene texture');
    blob = await file.blob();
  } finally {
    clearTimeout(timer);
  }
  const earth = geography.includes(key);
  if (window.createImageBitmap) {
    let original;
    try {
      // Bitmap uploads ignore UNPACK_FLIP_Y_WEBGL. Flip once, while
      // decoding, even when the device also needs a smaller texture.
      if (!earth) original = await createImageBitmap(blob,{ imageOrientation:'flipY' });
      const { w,h,resizeWidth,resizeHeight } = textureSize(key,limit,original);
      if (original && w === resizeWidth && h === resizeHeight) return original;
      const pixels = await createImageBitmap(original ?? blob, 0, 0, w, h, {
        ...(earth && { imageOrientation:'flipY' }), resizeWidth, resizeHeight,
      });
      original?.close();
      if (pixels.width === resizeWidth && pixels.height === resizeHeight) return pixels;
      pixels.close();
    } catch {
      original?.close();
    }
  }
  // Some browsers support images but lack bitmap cropping or resizing.
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try { await image.decode(); }
  finally { URL.revokeObjectURL(image.src); }
  const { w,h,resizeWidth,resizeHeight } = textureSize(key,limit,image);
  if (!earth && w === resizeWidth && h === resizeHeight) return image;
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

// Optional warm-up. The normal synchronous constructors still work for
// direct seeks, blocked module workers, and browsers without OffscreenCanvas.
function prepareModel(name, signal, compact) {
  if (!name || !window.Worker || (name !== 'ship' && !window.OffscreenCanvas)) return;
  return new Promise(resolve => {
    const worker = new Worker(new URL('./model-worker.mjs',import.meta.url),{ type:'module' });
    const cancel = () => finish();
    const timeout = setTimeout(cancel, 8000);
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
export function createVista(refresh, fixedWidth, { idleDock = false, windowOnly = false } = {}) {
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
  let dockTime;
  let observer, reaction, trace;
  let ship;
  let drawHull;
  let cruising;
  let debris;
  let receiver;
  let cabin, vent;
  let rescue;
  let budget;
  let preparing;
  let preparation;
  let requested;
  let buffer;
  let focus;
  let active;
  let retainedScene;
  let last;
  const sampleScale = lightingScale();
  let scale = 1;
  let disabled = false;
  let failedScene;

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    active = retainedScene = failedScene = undefined;
    textures.clear();
    programs.clear();
    observer = reaction = trace = undefined;
    preparation?.abort();
    drift = lens = buffer = focus = ship = drawHull = docked = lookout = cruising = receiver = cabin = vent = rescue = debris = undefined;
    canvas.hidden = true;
    refresh();
  });
  canvas.addEventListener('webglcontextrestored', refresh);

  function needed(key) {
    return [requested, retainedScene, preparing].some(scene => sceneKeys.get(scene)?.includes(key));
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
          ? decode('retina/press', budget.texture).catch(() => decode(key, budget.texture))
          : decode(key, budget.texture);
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
          if (sceneKeys.get(requested)?.includes(key)) refresh();
        });
        decoding.set(key, ready);
      }
    }
    return assets.get(key);
  }

  function upload(key) {
    if (textures.has(key)) return;
    const pixels = assets.get(key);
    textures.set(key, texture(gl, pixels, key));
    // The GPU owns its own copy. Re-decode from the browser cache only
    // when revisiting a discarded scene or recovering a lost context.
    pixels.close?.();
    assets.delete(key);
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

  // Preloading and a direct jump to a shot use the same model constructors.
  // Never draw into the visible frame during preparation.
  function models(scene, buildPass = compile, prepared) {
    const sailing = flightScenes.has(scene);
    if (sailing || scene === 'yard') {
      ship ??= uploadShip(gl,prepared);
      drawHull ??= shipSampling(gl, buildPass, () => budget.constrained || !fixedWidth && scale < .6);
    }
    if (sailing) cruising ??= createWanderer(gl, buildPass, drawHull, {ship, vertexSource: cruiseVertex});
    if (scene === 'lost') observer ??= createObserver(gl,buildPass,budget.constrained);
    if (scene === 'yard') {
      if (!idleDock) {
        reaction ??= createReaction(gl,buildPass,texture);
        lookout ??= inspectionDeck(gl,buildPass);
      }
      docked ??= createWanderer(gl, buildPass, drawHull, {ship, berth: createBerth(gl,buildPass,idleDock)});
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
  function resize(scene, outgoing, cadence) {
    const now = performance.now();
    const elapsed = !outgoing && active === scene ? now - last : 0;
    scale = fixedWidth ? 1 : sampleScale(scene, elapsed, cadence);
    if (!outgoing) last = now;
    // Cover cropping can make the uncropped film wider than the display.
    const width = fixedWidth ?? filmWidth(budget, canvas.clientWidth, canvas.clientHeight, devicePixelRatio);
    // The bridge header takes a little height from the final shot. Reuse
    // the film buffer for that small crop instead of reallocating at handoff.
    const keepFilm = scene === 'bridge' && !fixedWidth && width < canvas.width && width >= .9 * canvas.width;
    if (width !== canvas.width && !keepFilm) {
      canvas.width = width;
      canvas.height = width * 9 / 16;
    }
    return fixedWidth ?? Math.max(640, 16 * Math.ceil(canvas.width * scale / 16));
  }

  function trimTextures(scene, keep) {
    const keys = new Set([...sceneKeys.get(scene), ...materials]);
    if (scene === 'lost' || scene === 'yard') keys.add('notes');
    if (scene === 'yard') for (const name of deskTextures) keys.add(name);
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
  // same texture bindings and lighting but different shutter times.
  function backdrop(scene,pass,pixels,seconds,count) {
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
      if (scene === 'bridge') {
        bind('collector', 5, u.collector ??= gl.getUniformLocation(pass.program, 'collector'));
      }
    } else {
      bind(key, 0, u.plate);
      if (source === jumpShader) bind('clouds', 1, u.clouds);
      else if (earth || scene === 'yard') {
        bind('clouds', 1, u.clouds);
        if (!earth) bind('basalt', 2, u.basalt);
        bind('earth-day', 3, u.dayMap);
        bind('earth-night', 4, u.nightMap);
        if (earth) bind('nebula', 5, u.nebula);
      }
    }
    gl.uniform1f(u.time, seconds);
    gl.uniform1f(u.phase, phase);
    gl.uniform2f(u.resolution, pixels, pixels * 9 / 16);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw(target, scene, elapsed, count, outgoing, speech, cadence, voiceTime) {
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
    if (pending) {
      // The title has no previous shot to prepare its shader. Let the
      // driver link it while the camera waits for the source images.
      if (!programs.has(source)) programs.set(source, preloadPass(gl, source));
      return false;
    }
    const pass = program(source);
    const memory = scene === 'lost' && memoryPlates.every(asset) ? memoryExposure(voiceTime) : 0;
    const yard = source === yardShader;
    const montage = yard && !idleDock && voiceTime != null && voiceTime < boardEnd && reactionPlates.every(asset);
    const finish = program(flight || yard ? resolveFrame : composite);
    if (!pass || !finish) throw new Error('Scene program unavailable');
    if (canvas.parentElement !== target) target.prepend(canvas);
    canvas.hidden = false;
    const size = resize(scene, outgoing, cadence);
    if (!outgoing && active !== scene) models(scene);
    if (scene === 'orders' && voiceTime != null) {
      lens ??= optics(gl,compile);
      gl.viewport(0,0,canvas.width,canvas.height);
      vent(voiceTime,bind);
      lens('vent',seconds);
      return true;
    }
    // Smaller views keep the live text strip when the crop omits a dip.
    // Every size needs the completed trace for the first edition.
    const record = scene === 'lost' && voiceTime >= traceStart &&
      (fixedWidth || (canvas.clientWidth >= 800 && canvas.clientWidth >= 1.4 * canvas.clientHeight));
    if ((record || montage && voiceTime < study+dissolve) && !textures.has('notes')) {
      textures.set('notes', recordTexture(gl,budget.texture));
    }
    if (montage) {
      lens ??= optics(gl,compile);
      for (const name of reactionPlates) upload(name);
      upload('clouds');
      gl.viewport(0,0,canvas.width,canvas.height);
      reaction(voiceTime,textures,lens,width=>{
        upload('alloy');
        backdrop(scene,pass,width,0,0);
      });
      return true;
    }
    if (memory) {
      lens ??= optics(gl, compile);
      for (const name of memoryPlates) upload(name);
      for (const name of materials) upload(name);
      if (memory === 1) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        observer(voiceTime, seconds, textures);
        lens('ridge', seconds);
        return true;
      }
    }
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
    if (memory) lens.insert(memory, () => observer(voiceTime, seconds, textures));
    if (keys.includes('hull')) {
      bind('alloy', 1, null);
      bind('machinery', 2, null);
      bind('hull', 3, null);
      if (cabinScenes.has(scene)) {
        if (scene === 'signal' || scene === 'blackout') receiver(seconds, textures, scene, speech);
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
        // Remember only the pose actually shown. A live outgoing camera
        // updates it during the overlap. A held frame keeps its last pose.
        if (yard) dockTime = seconds;
        drawShip(seconds, textures, phase, dockTime);
        if (yard && voiceTime != null && !idleDock) lookout(seconds,bind);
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
      if (record) {
        trace ??= observationCamera(gl,compile);
        trace(voiceTime,textures.get('notes'));
      }
      if (!outgoing) canvas.classList.toggle('shows-trace', !!record);
    }
    return true;
  }

  function paint(target, scene, seconds, count = 0, outgoing, speech, cadence = 1000 / 60, voiceTime) {
    if (scene !== requested) {
      if (requested !== 'yard' || scene !== 'departure') dockTime = undefined;
      preparation?.abort();
      failedScene = undefined;
      for (const [key, image] of assets) if (image === false) assets.delete(key);
      // Reduced motion can be selected mid-film. Release the uploaded
      // scenes and multisampled window when the user switches to stills.
      if (!scene && gl) {
        preparing = retainedScene = undefined;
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
        // The transition already holds a complete outgoing exposure. Reuse
        // it under pressure instead of alternating two different framebuffer
        // sizes every frame. The incoming shot and the fade keep running.
        const live = outgoing && (active === outgoing.scene || retainedScene === outgoing.scene)
          && !budget?.constrained && sampleScale(outgoing.scene,0) === 1
          && sampleScale(scene,0) === 1;
        if (live && draw(target, outgoing.scene, outgoing.seconds, outgoing.count, true,
          outgoing.receiver, cadence, outgoing.voiceTime)) {
          const ctx = outgoing.context;
          ctx.globalCompositeOperation = 'copy';
          ctx.drawImage(canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
        }
        shown = draw(target, scene, seconds, count, false, speech, cadence, voiceTime);
        const keep = live ? outgoing.scene : undefined;
        if (shown && (active !== scene || retainedScene !== keep)) {
          trimTextures(scene, keep);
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
        if (programs.has(shader)) continue;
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

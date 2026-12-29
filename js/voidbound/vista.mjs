import { inspectionDeck } from './yard-watch.mjs';
import { afterCall, createVent } from './air-vent.mjs';
import { filterSlanted, meetCard } from '../face-engine/card.mjs';
import { betweenFrames, cardIsFree } from './between-pictures.mjs';
import { isLarge, uploadInBands } from './gentle-upload.mjs';
import { shutterCrops } from './scene-sun.mjs';
import { glassOutline } from './bridge-glass.mjs';
import { finePlate, needsFinePlate, plateFade } from './fine-plate.mjs';
import { renderBudget, deviceHints, filmWidth, lightingScale } from './render-budget.mjs';
import { configureFilmDetail, filmDetailLevel, fineSky, hasFilmDetail } from './film-detail.mjs';
import { compile, preloadPass, uniformLocation } from './shader-program.mjs';
import { createReceiver, receiverSeconds } from './receiver-actor.mjs';
import { prepareCharacterMaps } from './character-material.mjs';
import { createRescue } from './rescue-webgl.mjs';
import { createCabin } from './cabin-effects.mjs';
import { cabinView, viewPlate } from './cabin-view.mjs';
import { planetShader } from './planet.mjs';
import { optics } from './optics.mjs';
import { createPlainSheet } from './plain-sheet.mjs';
import { earthShader } from './earth.mjs';
import { aimAtEarth } from './earth-globe.mjs';
import { earthMap, earthMaps } from './earth-views.mjs';
import { createFineLamps } from './fine-lamps.mjs';
import { blankLayer, decodeLayer, drawLayer, layInBands, earthLayers, isLayer, layerUniforms } from './earth-layers.mjs';
import { fetchMap } from './earth-files.mjs';
import { decodeBitmap } from './bitmaps.mjs';
import { prepareModel } from './model-ahead.mjs';
import { flightStock } from './wanderer-stock.mjs';
import { decodeImage, download, textureSize } from './picture-files.mjs';
import { memoryPlates, memoryExposure, closeUpStart } from './discovery.mjs';
import { reactionPlates, deskTextures, createReaction } from './world-reaction.mjs';
import { firstRecord, secondRecord, recordOf, boardEnd, pullBack } from './reaction-cues.mjs';
import { observation, observationKey, observationPhoto, showsPapers } from './observation-photo.mjs';
import { observationCamera, recordFits, recordTexture } from './stellar-record.mjs';
import { actorAtlas, actorTexture } from './ridge-atlas.mjs';
import { createObserver } from './ridge-actor.mjs';
import { orbitPictures, orbitPlates } from './orbit-plates.mjs';
import { nightBackdrop } from './night-backdrop.mjs';
import { nightPlates } from './night-view.mjs';
import { exposeRidge, ridgeLooks } from './night-camera.mjs';
import { cruiseVertex } from './departure.mjs';
import { aim, aimAtSky, outsideShader, outsideVertex, shipInPicture, starInPicture, tellFarther, tellOutlook } from './orbit-view.mjs';
import { orbitCamera, passing } from './orbit-shots.mjs';
import { createHoloScan } from './holo-scan.mjs';
import { createRouteScreen } from './route-screen.mjs';
import { createLaunchStage } from './launch-stage.mjs';
import { closeFrom, closeTo, createTelescopeView } from './cathedral-telescope.mjs';
import { createStump } from './antenna-stump.mjs';
import { bindNear, createSurroundings, fallenAt, glareHere, passingPictures, ringedPlates, ringedShader } from './ringed-world.mjs';
import { createWanderer, uploadShip } from './wanderer.mjs';
import { shipSampling } from './wanderer-sampling.mjs';
import { coreShader } from './core.mjs';
import { coreAt } from './core-light.mjs';
import { composite, exposeCrop, lightingBuffer, sampleLighting } from './retina.mjs';
import { interiorShader } from './interiors.mjs';
import { bayPlates, engineBay } from './engine-bay.mjs';
import { smokeAtlas } from './bay-smoke.mjs';
import { createJumpDebris } from './jump-debris.mjs';
import { jumpShader } from './vortex.mjs';
import { impact, jumpTime, warpEntry } from './flight-time.mjs';
import { launchAt, takeOver } from './launch.mjs';
import { blankTelescope } from './space-telescope-studio.mjs';
import { drawOnce, momentsOf, paperContext, watchStates } from './rehearsal.mjs';
import { createLaunch } from './launch-uniforms.mjs';
import { createRingLight } from './ring-light.mjs';
import { createBerth } from './yard-arms.mjs';
import { yardShader } from './yard.mjs';
import { driftFragment, driftVertex, debrisField } from './drift.mjs';

export { compile };

// A count says how far the plates before the star are shut. Mostly its light on everything
// has fallen as far. If not, both come together, and with
// them what else a shot asks of the camera, see dawnWatch in film-angles.mjs. Two of these need voyage-look.mjs:
//   standpoint  for a scene outside: the finished view of a camera, instead of that of orbitCamera. It may say what
//               aim, aimAtSky and tellFarther of orbit-view.mjs understand. ALONE leaves out the buoy.
//   outlook     for the bridge: what the window shows, for tellOutlook of orbit-view.mjs. {} is her first orbit with
//               the moon. CALM leaves out the wreckage of the jump, which stays on that orbit.
//   camera      the time on the way of the camera, if it is another one than that of the scene.
// SIMPLE leaves out what costs most of voyage-look.mjs. A weak device gets it like that anyway.
// MIRRORS is true as soon as the crew knows that the plates of the shell are mirrors. Until then they look like dark panels.
const bothOf = (count = 0) => typeof count === 'number' ? { plates:count, light:count } : { plates:0, light:0, ...count };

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
  ctx.filter = 'blur(.7px)';
  ctx.fill(new Path2D(glassOutline));
  return mask;
}

function emptyTexture(gl, key) {
  const source = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, source);
  const wrapping = passageTextures.includes(key) ? gl.REPEAT
    : materials.includes(key) || surfaces.includes(key) || key === 'ridge' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, earthMap(key) ? gl.REPEAT : wrapping);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapping);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  // At a grazing angle one pixel can span many bolts along the plate but
  // less than a single seam across it. Filter the two axes independently.
  if (surfaces.includes(key) || passageTextures.includes(key) || memoryPlates.includes(key) || materials.includes(key) || reactionPlates.includes(key)) {
    filterSlanted(gl, passageTextures.includes(key) ? 8 : 4);
  }
  return source;
}

// What the pictures are during a rehearsal, when nobody sees them.
function blankPicture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  return canvas;
}

function texture(gl, image, key) {
  const source = emptyTexture(gl, key);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const cutout = actorTexture(key) && image.width > 1;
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

/** The same, but one band at a time. Without a value if `next` said to stop. */
async function gentleTexture(gl, image, key, next) {
  const source = emptyTexture(gl, key);
  gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(Math.max(image.width, image.height))), gl.RGBA8, image.width, image.height);
  let complete = false;
  try { complete = await uploadInBands(gl, source, image, next) && await next(); }
  finally { if (!complete) gl.deleteTexture(source); }
  if (!complete) return;
  gl.bindTexture(gl.TEXTURE_2D, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  return source;
}

// Program, source artwork, story phase and surface treatment. A close-up
// starts from the room without the person, who is drawn on top of it. The
// engine bay and the air vent bring their own programs.
// Compile each interior with a constant phase so mobile GPUs can drop the unused lighting paths.
const interior = phase => interiorShader.replace('uniform float phase;', 'const float phase = ' + phase + '.;');
const scenes = {
  bridge: [planetShader, 'bridge', 0, 4],
  pioneer: [planetShader, 'bridge', 1, 4],
  // One of her consoles from close by, with the hologram of holo-scan.mjs over it.
  console: [planetShader, 'bridge', 0, 4],
  orders: [undefined],
  fans: [undefined],
  departure: [earthShader, 'space', 0],
  lost: [earthShader, 'space', -1],
  jump: [jumpShader, 'passage-walls', 2],
  yard: [yardShader, 'yard', 0],
  core: [coreShader, 'core', 0, 0],
  signal: [interior(0), 'signal-empty', 0, 0],
  blackout: [undefined, 'blackout-empty'],
  reunion: [interior(2), 'reunion', 2, 0],
  rescue: [planetShader, 'rescue', 3],
  hull: [outsideShader, 'cyclone', 4],
  sweep: [outsideShader, 'cyclone', 4],
  shell: [outsideShader, 'cyclone', 4],
  orbit: [outsideShader, 'cyclone', 4],
  hangar: [outsideShader, 'cyclone', 4],
  launch: [outsideShader, 'cyclone', 4],
  rings: [ringedShader, 'cyclone', 4],
};

// The mouth of an air vent: when its fan stops, and when it runs again.
const ventScenes = new Set(['orders','fans']);
const cabinScenes = new Set(['signal','blackout','reunion']);
const rescueScenes = new Set(['rescue','pioneer']);
// What stands behind the glass of the bridge, and the Earth without a ship, are
// light enough to be drawn as fine as the screen at any load. Only a weak device may draw it coarser.
// The star with its plates fills one shot from outside and is the same sky as in the window.
const glazedScenes = new Set(['bridge','console','pioneer','lost','shell']);
const flightScenes = new Set(['departure','jump','rescue']);
// The ship on her first orbit, from outside.
const outsideShaders = new Set([outsideShader, ringedShader]);
const outsideScenes = new Set(Object.keys(scenes).filter(name => outsideShaders.has(scenes[name][0])));
// The struts of the shell and the small stars are only a few pixels wide. However late the film is, for
// instance because other programs keep the computer busy, their pictures may get one step coarser at most.
const finelyDrawn = .82;
// In these the camera stands on her flight deck.
const deckScenes = new Set(['hangar','launch']);
// These show the buoy.
const buoyScenes = new Set([...deckScenes,'rings']);
const showsShip = scene => flightScenes.has(scene) || outsideScenes.has(scene) && !buoyScenes.has(scene) || scene === 'yard';
// Whether a shot needs voyage-look.mjs.
const asksForMore = (scene, count) => Boolean(bothOf(count)[outsideScenes.has(scene) ? 'standpoint' : 'outlook']);
const receivers = new Set(['signal','blackout']);
// These look at what lies outside the ship on her first orbit.
const seesOrbit = scene => scenes[scene][0] === planetShader || outsideScenes.has(scene) || scene === 'blackout';
// These show the star with its shell. In the others the planet hides it, or it is another star.
const showsStar = scene => outsideScenes.has(scene) || scene === 'bridge' || scene === 'console';
// How much of the width of the picture the shell takes, at the most in the whole shot. The long
// lens of its own shot is another one after the cut, for which `closeTo` stands while one is close by.
const shellAcross = (scene, seconds, standpoint) => deckScenes.has(scene) ? .37 : scene !== 'shell' ? .28
  : 316/1260/1600*(standpoint?.focal ?? orbitCamera(scene, seconds < closeFrom ? seconds : Math.max(seconds, closeTo)).focal);
const atmospheric = ['space', 'cyclone'];
const materials = ['alloy', 'basalt', 'clouds'];
const surfaces = ['machinery', 'hull'];
const shipTextures = ['yard', 'alloy', ...surfaces];
const passageTextures = ['passage-walls', 'passage-net'];
const space = [...materials, ...surfaces];
function textureKeys(scene) {
  const [source, key] = scenes[scene];
  if (source === planetShader) {
    const windows = ['glass'];
    if (scene === 'rescue') windows.push('yard');
    const props = scene === 'bridge' || scene === 'console' ? [] : surfaces;
    const editions = key === 'bridge' ? [key, finePlate] : [key];
    return [...editions, ...windows, ...materials, ...atmospheric, ...props];
  }
  if (outsideShaders.has(source)) return [key, 'space', 'yard', ...materials, ...surfaces];
  if (source === jumpShader) return [key, 'passage-net', 'yard', 'clouds', 'alloy', ...surfaces];
  if (scene === 'lost') return [key, ...materials, ...earthLayers(scene), ...memoryPlates];
  if (source === earthShader) return [key, 'yard', ...space, ...earthLayers(scene)];
  if (scene === 'yard') return [key, ...earthMaps(scene), ...earthMaps('photograph'), ...space, 'space', ...reactionPlates];
  if (scene === 'blackout') return [key, scene, smokeAtlas, ...materials, ...atmospheric, ...surfaces];
  if (scene === 'core') return [key, 'alloy'];
  if (ventScenes.has(scene)) return ['alloy', 'machinery'];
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
      original = await decodeBitmap(blob,{ imageOrientation:'flipY' });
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

// Milliseconds that a lost context may stay away.
const recovery = 4000;

// One shared context for the film and the playable bridge. No GPU readback in the frame loop.
export function createVista(refresh, fixedWidth, { idleDock = false, painted = false, windowOnly = false, rehearsal } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'orbital-view';
  canvas.setAttribute('aria-hidden', 'true');
  const assets = new Map();
  const decoding = new Map();
  const textures = new Map();
  const programs = new Map();
  // What this camera has compiled, for the twin that rehearses the film.
  const compiled = new Map();
  const nameOf = (fragment, vertices = '') => fragment+vertices;
  const kept = make => (gl, ...sources) => {
    const pass = make(gl, ...sources);
    compiled.set(nameOf(...sources), pass);
    return pass;
  };
  const build = rehearsal ? (paper, ...sources) => rehearsal.compiled.get(nameOf(...sources)) ?? rehearsal.compile(...sources) : kept(compile);
  const buildAhead = rehearsal ? build : kept(preloadPass);
  let gl;
  let drift, goldenDrift;
  let lens;
  let docked, lookout;
  let launch;
  // The dock that was last in the picture, and what the orbit continues of it.
  let lastDock, dock;
  let observer, night, orbit, bay, reaction, trace;
  let photograph, papersShown = false;
  // The pictures of Earth are still there after a jump fetched them for it.
  let photographMade = false;
  let ship, stock;
  // The module voyage-look.mjs: null if it cannot be loaded.
  let voyage, voyageLoading;
  let hullSampling;
  // After the hit the camera is so near that a wide screen shows every detail of
  // her without the extra samples across.
  let shipNear = false;
  let cruising, afar, underWay, flat, stage, stump, rubble, nearGlobe, scanner, telescopeView, route;
  // Where the camera of a shot from outside stands.
  let standpoint;
  let debris, ringLight;
  let receiver;
  let cabin, view, vent;
  let lamps, shownLamps = 0;
  let rescue;
  let budget;
  let preparing;
  // What has to be drawn once where the picture is, see underPicture.
  const beneath = [];
  // When the film painted its last picture.
  let pictured = 0;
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
  const leastScale = scene => outsideScenes.has(scene) && !budget.constrained ? finelyDrawn : undefined;
  const ridgeGaze = ridgeLooks();
  let scale = 1;
  let disabled = false;
  let failedScene;
  let lostAt;
  let opening;
  // Only during a rehearsal.
  let given, rehearsed = 0;
  const sharpening = plateFade();

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lostAt ??= performance.now();
    setTimeout(refresh,recovery);
    active = retainedScene = failedScene = undefined;
    textures.clear();
    programs.clear();
    compiled.clear();
    observer = night = orbit = bay = reaction = trace = photograph = undefined;
    preparation?.abort();
    stock?.cancel();
    stock = undefined;
    opening = undefined;
    lamps = drift = goldenDrift = lens = buffer = focus = ship = hullSampling = docked = lookout = cruising = afar = underWay = flat = stage = stump = rubble = nearGlobe = telescopeView = scanner = route = receiver = cabin = view = vent = rescue = debris = ringLight = launch = undefined;
    canvas.hidden = true;
    refresh();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lostAt = undefined;
    budget = undefined;
    refresh();
  });

  function needed(key) {
    return papersShown && observationKeys.includes(key)
      || [requested, retainedScene, preparing].some(scene => sceneKeys.get(scene)?.includes(key));
  }

  function asset(key,count) {
    if (textures.has(key)) return true;
    if (!assets.has(key)) {
      if (rehearsal) assets.set(key, isLayer(key) ? blankLayer(key) : blankPicture());
      else if (key === 'glass') assets.set(key, glassMatte(windowOnly));
      else {
        assets.set(key, null);
        // The two editions use the same coordinates. Fetch only one and
        // keep the compact print available if the larger file is missing.
        const edition = key === 'space' ? fineSky(gl,count?.filmLevel)
          : key === 'press' && budget.texture >= 4096 && 'retina/press';
        const source = edition ? decode(edition,budget).catch(() => decode(key,budget)) : decode(key,budget);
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
      textures.set(key, drawLayer(gl, rehearsal ? build : compile, key, pixels, textures.get('clouds')));
    } else textures.set(key, texture(gl, pixels, key));
    handedOver(key);
  }

  // The GPU owns its own copy. Re-decode from the browser cache only
  // when revisiting a discarded scene or recovering a lost context.
  function handedOver(key) {
    assets.get(key)?.close?.();
    assets.delete(key);
  }

  // Uploads what the next shot needs while this one runs. The shot itself may
  // come first and upload all at once.
  async function uploadGently(key, next) {
    const pixels = assets.get(key);
    if (!pixels) return;
    if (isLayer(key)) await layInBands(gl, pixels, next);
    else if (isLarge(pixels) && !actorTexture(key)) {
      const image = await gentleTexture(gl, pixels, key, next);
      if (!image) return;
      if (textures.has(key)) gl.deleteTexture(image);
      else {
        textures.set(key, image);
        handedOver(key);
      }
      return;
    }
    if (await next() && assets.get(key)) upload(key);
  }

  // Brings the next part of the fine city lights of a view. True once all are there.
  function wantLamps(name) {
    lamps ??= createFineLamps(gl, { limit:budget.texture, card:budget.card, constrained:budget.constrained }, refresh);
    lamps.want(name);
  }
  function lampsReady(name) {
    wantLamps(name);
    const all = lamps.advance(name);
    // Also while the film is paused.
    if (lamps.unfinished(name)) queueMicrotask(refresh);
    return all;
  }

  // Whether the count was on screen until now. Its photograph then shows the
  // lamps as they just were. After a jump it waits for the fine ones.
  const cutsFromObservation = () => active === observation.scene;

  // Asks for what the photograph is made of. False while some of it is missing.
  function observationReady() {
    return observationKeys.map(asset).every(pixels => pixels !== null) && (cutsFromObservation() || lampsReady(observation.scene));
  }

  // The last picture of the count over Earth, drawn as its own shot draws it.
  // STATE is the launch of the shot on screen, which comes back afterwards.
  function photographObservation(state) {
    const { scene, seconds, count } = observation;
    photographMade = true;
    if (observationKeys.some(key => asset(key) === false)) return photograph.take(textures);
    for (const key of observationKeys) upload(key);
    photograph.take(textures, width => {
      launch(launchAt(scene,seconds,{}));
      backdrop(scene,program(scenes[scene][0]),width,seconds,count,scene,cutsFromObservation() ? shownLamps : 1);
      lens(scene,seconds,true);
      launch(state);
    });
  }

  // The newspaper keeps the drawing of the first record, the bridge its own.
  function drawTrace(record, voiceTime) {
    trace ??= observationCamera(gl,buildAhead);
    trace(record,voiceTime,textures.get(record === firstRecord ? 'notes' : 'tally'));
  }

  function bind(key, slot, location) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    upload(key);
    gl.bindTexture(gl.TEXTURE_2D, textures.get(key));
    gl.uniform1i(location, slot);
  }

  function loadVoyage() {
    return voyageLoading ??= import('./voyage-look.mjs').then(look => { voyage = look; }, () => { voyage = null; }).then(refresh);
  }
  const simplified = count => budget.constrained || Boolean(bothOf(count).simple);
  const shaderOf = (source, more, simple) => more && (simple ? voyage.simpleShaders : voyage.shaders).get(source) || source;

  function program(source) {
    if (!programs.has(source)) programs.set(source, build(gl, source));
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

  // The same ship sails through the whole film. Even a direct seek waits
  // for the first choice of hull, so it cannot change in the middle of a shot.
  function flightHull(scene, level) {
    if (!showsShip(scene) || rehearsal || ship) return;
    if (!stock) {
      stock = flightStock(gl,level);
      void stock.ready.then(refresh);
    }
    return stock;
  }

  // A rehearsal needs the same vertex layout without a second copy of the hull.
  function paperShip(skin) {
    return uploadShip(gl,{ points:new Float32Array(18), opaque:3, resting:3,
      finishes:skin ? new Uint8Array(36) : undefined, skin });
  }

  // Preloading and a direct jump to a shot use the same model constructors.
  // Never draw into the visible frame during preparation.
  // MORE is the answer of asksForMore, SIMPLE that of simplified.
  function models(scene, buildPass = build, prepared, more = false, simple = false) {
    const sailing = flightScenes.has(scene);
    if (showsShip(scene) && !stock?.pending) {
      ship ??= rehearsal ? paperShip(prepared?.skin) : stock.get();
      hullSampling ??= shipSampling(gl, buildPass, () => budget.constrained || !fixedWidth && scale < .6 || shipNear && canvas.width >= 2400);
    }
    if (sailing) cruising ??= createWanderer(gl, buildPass, hullSampling, {ship, vertexSource: cruiseVertex});
    if (buoyScenes.has(scene)) stage ??= createLaunchStage(gl, buildPass);
    if (scene === 'shell') telescopeView ??= createTelescopeView(gl, buildPass, { small:budget.constrained });
    if (scene === 'sweep') stump ??= createStump(gl, buildPass);
    if (scene === 'rings') {
      rubble ??= createSurroundings(gl, buildPass, ...passing);
      nearGlobe ??= ringedPlates(gl, buildPass, budget.constrained);
    } else if (!buoyScenes.has(scene) && outsideScenes.has(scene)) {
      const outside = { vertexSource: outsideVertex, aim: pass => aim(gl, pass, standpoint), within: () => shipInPicture(standpoint) };
      if (more) flat ??= createPlainSheet(gl, buildPass);
      if (more) underWay ??= createWanderer(gl, buildPass, hullSampling, { ...outside, ship, finish:simple ? voyage.simpleSteel : voyage.steel });
      else afar ??= createWanderer(gl, buildPass, hullSampling, { ...outside, ship });
    }
    if (scene === 'lost') {
      observer ??= createObserver(gl,buildPass,budget.constrained);
      night ??= nightBackdrop(gl,buildPass,budget.constrained);
    }
    if (seesOrbit(scene)) orbit ??= orbitPlates(gl,buildPass,budget.constrained);
    if (scene === 'blackout') bay ??= engineBay(gl,buildPass,budget.constrained);
    if (scene === 'yard') {
      if (!idleDock) {
        reaction ??= createReaction(gl,buildPass,{ compact:budget.constrained || rehearsal,
          // The film copes with a late telescope, but not with building it here.
          loadModel:rehearsal ? async () => blankTelescope() : signal => prepareModel('telescope',signal,budget.constrained,0) });
        lookout ??= inspectionDeck(gl,buildPass);
      }
      if (ship) docked ??= createWanderer(gl, buildPass, hullSampling, {ship, berth: createBerth(gl,buildPass,idleDock,budget.texture)});
    }
    if (ventScenes.has(scene)) vent ??= createVent(gl,buildPass);
    if (scene === 'jump') {
      debris ??= createJumpDebris(gl, buildPass);
      ringLight ??= createRingLight(gl, buildPass);
    }
    if (scene === 'console') scanner ??= createHoloScan(gl, buildPass);
    if (scene === 'bridge' && !windowOnly) {
      if (more) goldenDrift ??= debrisField(gl, buildPass(gl, voyage.rubbleShader, voyage.rubbleVertex), voyage.rubble);
      else drift ??= debrisField(gl, buildPass(gl, driftFragment, driftVertex));
    }
    if (receivers.has(scene)) {
      receiver ??= createReceiver(gl, buildPass, budget.constrained);
      receiver.prepare(scene,prepared);
    }
    if (cabinScenes.has(scene)) cabin ??= createCabin(gl, buildPass);
    if (scene === 'signal') view ??= cabinView(gl, buildPass);
    if (rescueScenes.has(scene)) rescue ??= createRescue(gl, buildPass);
  }

  // Cover cropping can make the uncropped film wider than the display.
  function wantedWidth(frame = canvas) {
    return fixedWidth ?? filmWidth(budget, frame.clientWidth, frame.clientHeight, devicePixelRatio);
  }

  // The large edition comes late and may be missing. Only a picture that is
  // drawn once waits for it. False while such a picture has to wait.
  function fineReady(scene) {
    if (windowOnly || textures.has(finePlate) || !needsFinePlate(budget, wantedWidth())) return true;
    const pixels = asset(finePlate);
    if (!pixels) return !fixedWidth || pixels === false;
    upload(finePlate);
    if (active === scene) sharpening.begin(performance.now());
    return true;
  }

  // Keep the back buffer at display density. A cut, decode or resize isn't overload.
  // CALM says that nothing costly is in the picture and that every softness shows.
  function resize(scene, outgoing, cadence, shared, calm, filmWidth) {
    const now = performance.now();
    // Two shots in one frame say nothing about what the next one will cost.
    const elapsed = !shared && !outgoing && !calm && active === scene ? now - last : 0;
    // A story reel has already budgeted all passes, portraits and dissolves.
    // Gameplay continues to tune the lighting pass independently.
    scale = fixedWidth || filmWidth ? 1 : shared ?? sampleScale(scene, elapsed, cadence, leastScale(scene));
    if (!outgoing) last = now;
    const width = fixedWidth || !filmWidth ? wantedWidth() : Math.min(filmWidth,wantedWidth());
    // The bridge header takes a little height from the final shot. Reuse
    // the film buffer for that small crop instead of reallocating at handoff.
    // On a phone the camera's strip gets lower while it leaves the last
    // observation. There the first buffer serves until the papers are gone.
    const keepFilm = !fixedWidth && !filmWidth && width < canvas.width
      && (scene === 'bridge' && width >= .9 * canvas.width || papersShown);
    if (width !== canvas.width && !keepFilm) {
      canvas.width = width;
      canvas.height = width * 9 / 16;
    }
    // The player draws the light coarser when it is late.
    if (rehearsal) return canvas.width / (++rehearsed % 2 + 1);
    if (fixedWidth || (calm || glazedScenes.has(scene)) && !budget.constrained) return canvas.width;
    return Math.max(640, 16 * Math.ceil(canvas.width * scale / 16));
  }

  function discardPapers() {
    if (!reactionPlates.some(name => textures.has(name))) return;
    for (const name of [...reactionPlates, ...deskTextures]) {
      if (!textures.has(name)) continue;
      gl.deleteTexture(textures.get(name));
      textures.delete(name);
    }
    reaction?.release();
    lamps?.keep([preparing, awaited]);
  }

  function trimTextures(scene, keep) {
    const keys = new Set([...sceneKeys.get(scene), ...materials]);
    if (awaited === scene) awaited = undefined;
    // The next shot may have its plates already while the last dissolve ends.
    const near = [scene, keep, preparing, awaited].filter(Boolean);
    // The orbit is outside again after the short look into the air vent.
    if (scene === 'orders') near.push('blackout');
    if (!near.includes('yard')) {
      reaction?.release();
      docked?.release();
    }
    if (!near.some(showsShip)) hullSampling?.release();
    if (scene === 'lost' || scene === 'yard') keys.add('notes');
    if (scene === 'bridge') keys.add('tally');
    lamps?.keep(papersShown || scene === 'yard' ? [...near,observation.scene] : near);
    if (near.includes('lost')) for (const name of nightPlates) keys.add(name);
    else night?.release(textures);
    if (near.some(seesOrbit)) for (const name of orbitPictures) keys.add(name);
    else orbit?.release(textures);
    if (near.includes('rings')) for (const name of passingPictures) keys.add(name);
    else nearGlobe?.release(textures);
    if (near.includes('blackout')) for (const name of bayPlates) keys.add(name);
    else bay?.release(textures);
    if (near.includes('signal')) keys.add(viewPlate);
    else {
      view?.release(textures);
      view = undefined;
    }
    if (scene === 'yard') for (const name of deskTextures) keys.add(name);
    if (scene === 'yard' || keep === 'yard') keys.add(observationKey);
    if (keep) for (const name of sceneKeys.get(keep)) keys.add(name);
    if (scene === 'orders') for (const name of sceneKeys.get('blackout')) keys.add(name);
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
  function backdrop(scene,pass,pixels,seconds,count,view=scene,lampShare,voiceTime) {
    const { plates, light, outlook } = bothOf(count);
    const [source,key,phase] = scenes[scene];
    const outside = outsideShaders.has(source);
    const planet = source === planetShader || outside;
    const earth = source === earthShader;
    gl.useProgram(pass.program);
    const u = pass.uniforms;
    if (planet || earth) {
      gl.uniform1f(uniformLocation(gl, pass, 'count'), plates);
      gl.uniform1f(uniformLocation(gl, pass, 'fallen'), light);
    }
    if (planet) {
      if (scene === 'rings') {
        aim(gl, pass, standpoint);
        bindNear(gl, pass, textures, 10, standpoint);
      } else if (outside) {
        aimAtSky(gl, pass, standpoint);
        if (asksForMore(scene, count)) tellFarther(gl, pass, standpoint);
      } else {
        if (outlook) tellOutlook(gl, pass, outlook);
        bind('glass', 0, u.glass);
      }
      bind('clouds', 1, u.clouds);
      bind('basalt', 2, u.basalt);
      bind('space', 3, u.nebula);
      bind('cyclone', 4, u.cyclone);
      orbitPictures.forEach((name, i) => {
        bind(name, [7, 8, 9, 5][i], uniformLocation(gl, pass, name));
      });
      gl.uniform1i(uniformLocation(gl, pass, 'compact'), simplified(count));
    } else {
      bind(scene === 'signal' ? viewPlate : key, 0, u.plate);
      if (source === jumpShader) {
        bind('clouds', 1, u.clouds);
        bind('passage-net', 2, uniformLocation(gl, pass, 'net'));
      }
      else if (earth || scene === 'yard') {
        bind('clouds', 1, u.clouds);
        if (!earth) bind('basalt', 2, u.basalt);
        if (earth) {
          bind('space', 2, u.nebula);
          earthLayers(view).forEach((layer, i) => {
            const uniform = layerUniforms[i];
            bind(layer, i + 3, uniformLocation(gl, pass, uniform));
          });
          const fine = lamps?.seen(view);
          gl.activeTexture(gl.TEXTURE7);
          gl.bindTexture(gl.TEXTURE_2D, fine ? fine.image : textures.get(earthLayers(view)[1]));
          gl.uniform1i(uniformLocation(gl, pass, 'fineLamps'), 7);
          gl.uniform1f(uniformLocation(gl, pass, 'lampsIn'), shownLamps = fine ? lampShare ?? (fixedWidth ? 1 : fine.share) : 0);
        } else {
          const [day, night] = earthMaps(view);
          bind(day, 3, u.dayMap);
          bind(night, 4, u.nightMap);
        }
        aimAtEarth(gl, pass, view);
      }
    }
    if (source === coreShader) {
      const { inner, eye, rings, hall, speech, attention } = coreAt(voiceTime,seconds);
      gl.uniform4f(uniformLocation(gl, pass, 'awake'), inner, eye, rings, hall);
      gl.uniform2f(uniformLocation(gl, pass, 'life'), speech, attention);
    }
    gl.uniform1f(u.time, outside ? standpoint.clock ?? seconds : seconds);
    gl.uniform1f(u.phase, phase);
    gl.uniform2f(u.resolution, pixels, pixels * 9 / 16);
    const whole = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    // The large sky and sea of a film would take several times as long with the samples of this canvas.
    if (outside && flat && asksForMore(scene, count)) flat.fill(whole);
    else whole();
  }

  /** Gets the card and what it can do. False if there is none. */
  function openCard() {
    if (!gl) gl = rehearsal?.context(canvas) ?? canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, preserveDrawingBuffer:!!fixedWidth });
    if (!gl) { disabled = true; return false; }
    if (gl.isContextLost()) return false;
    if (!budget) {
      meetCard(gl);
      budget = renderBudget({
        texture: rehearsal ? 640 : gl.getParameter(gl.MAX_TEXTURE_SIZE),
        buffer: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
        viewport: gl.getParameter(gl.MAX_VIEWPORT_DIMS),
        ...deviceHints(), fixedWidth,
      });
      // The rehearsal's 640-pixel buffer is a stand-in for the live
      // card. It must use that card's meshes, even on slower desktops.
      if (!rehearsal || rehearsal.fine) configureFilmDetail(gl,{ ...budget, fixedWidth });
    }
    // An incoming shot can bake its first maps before the camera has
    // shown a single picture. Bind the shared block for that work too.
    if (!launch) {
      launch = createLaunch(gl);
      launch(launchAt('bridge',0,{}));
    }
    return true;
  }

  function draw(target, scene, elapsed, count, outgoing, speech, cadence, voiceTime, plain, shared) {
    if (!openCard()) return false;
    const [source, key, phase, material] = scenes[scene];
    const earth = source === earthShader;
    const warp = source === jumpShader;
    const seconds = warp ? jumpTime(elapsed) : elapsed;
    shipNear = warp && seconds > impact;
    const docking = scene === 'rescue';
    const outside = outsideShaders.has(source);
    const { plates, light, standpoint:placed, outlook, camera = seconds, mirrors = false } = bothOf(count), more = asksForMore(scene, count);
    if (more && !voyage) {
      if (voyage === null) throw new Error('Voyage look unavailable');
      void loadVoyage();
      return false;
    }
    if (outside) standpoint = { ...placed ?? orbitCamera(scene, camera), fallen:light };
    const flight = earth || warp || docking || outside;
    const keys = sceneKeys.get(scene);
    papersShown = scene === 'yard' && !idleDock && voiceTime != null && showsPapers(voiceTime);
    photograph ??= observationPhoto(gl);
    if (scene === 'yard' && !papersShown) photograph.discard(textures);
    // The papers and the desk are the largest pictures of the film. From here on
    // the camera is at the dock, so make room for the launch.
    const pastPapers = scene === 'yard' && voiceTime >= boardEnd;
    if (pastPapers) discardPapers();
    if (!receiver && receivers.has(scene) && requested!==active) void prepareCharacterMaps(budget.constrained);
    const waitingForHull = flightHull(scene,count?.filmLevel)?.pending;
    let pending = false;
    for (const name of keys) {
      if ((idleDock || pastPapers) && reactionPlates.includes(name) || name === finePlate) continue;
      const pixels = asset(name,count);
      // A missing flashback should still leave the count over Earth.
      if (pixels === false && (memoryPlates.includes(name) || reactionPlates.includes(name))) continue;
      if (pixels === false) throw new Error('Scene texture unavailable');
      if (!pixels) pending = true;
    }
    if (keys.includes(finePlate) && !fineReady(scene)) pending = true;
    if (papersShown && photograph.missing(textures) && !observationReady()) pending = true;
    // The photograph and the telescope play while the exterior loads.
    // A slow ship worker should only stall a picture that shows the ship.
    const yard = source === yardShader;
    const montage = yard && !idleDock && voiceTime != null && voiceTime < boardEnd && reactionPlates.every(asset);
    if (waitingForHull && !montage) pending = true;
    // The first shot has nobody to prepare it. Let the driver compile all of
    // its programs side by side while the camera waits for the pictures.
    if (!opening && !rehearsal && !budget.constrained && (!waitingForHull || montage)) {
      for (const _ of programsAhead(scene, more, simplified(count)));
      const first = opening = { ready:false };
      modelsAhead(scene, undefined, more, simplified(count)).catch(() => {}).then(() => {
        first.ready = true;
        refresh();
      });
    }
    if (pending || opening && !opening.ready) {
      const shader = shaderOf(source, more, simplified(count));
      if (shader && !programs.has(shader)) programs.set(shader, buildAhead(gl, shader));
      return false;
    }
    if (earth) {
      const finished = lampsReady(scene);
      // A still has no later frame in which they could come in.
      if (fixedWidth && !finished) {
        void lamps.loading(scene)?.then(refresh);
        return false;
      }
    }
    // A layer has a frame of its own. Draw it before the picture's is open.
    for (const name of keys) if (isLayer(name)) upload(name);
    const pass = source && program(shaderOf(source, more, simplified(count)));
    const memory = scene === 'lost' && memoryPlates.every(asset) ? memoryExposure(voiceTime) : 0;
    const finish = source && program(flight || yard ? resolveFrame : composite);
    if (source && !(pass && finish)) throw new Error('Scene program unavailable');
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
    // Before the passage opens and after it has closed there are only stars and
    // the ship. A star is a pixel or two wide: drawn coarser, it is a blob.
    const size = resize(scene, outgoing, cadence, shared, warp && !warpEntry(seconds), count?.filmWidth);
    // While the title waits for Play, the camera still uses its own
    // lighting budget. The reel takes over when the playhead moves.
    const surfaceDetail = scale < .7 ? 0 : filmDetailLevel(gl,count?.filmLevel);
    launch(state,surfaceDetail);
    if (!outgoing && (active !== scene || more || yard && !docked && !waitingForHull)) models(scene, build, given, more, simplified(count));
    if (ventScenes.has(scene)) {
      lens ??= optics(gl,build);
      gl.viewport(0,0,canvas.width,canvas.height);
      vent(voiceTime ?? afterCall,bind,scene === 'fans');
      lens('vent',seconds);
      return true;
    }
    if (scene === 'blackout') {
      for (const name of keys) upload(name);
      paintNext(orbit);
      paintNext(bay);
      bay.draw(seconds,textures,plates);
      // The torn cable and its sparks are behind her.
      cabin(scene,seconds,textures);
      bay.sparks(seconds);
      receiver(seconds,textures,scene,speech);
      return true;
    }
    // Smaller views keep the live text strip when the crop omits a dip.
    // Every size needs the completed trace for the first edition.
    const traced = fixedWidth || (canvas.clientWidth >= 800 && canvas.clientWidth >= 1.4 * canvas.clientHeight);
    // The counts that are written over the window belong to the opening, not to the clip on the same bridge.
    const observed = count?.watch ? undefined : recordOf(scene, seconds, voiceTime);
    const fits = observed === firstRecord ? traced : observed && (fixedWidth || recordFits(observed, canvas));
    const record = fits && voiceTime >= observed.start && observed;
    if ((record === firstRecord || montage && papersShown) && !textures.has('notes')) {
      textures.set('notes', recordTexture(gl,budget.texture));
    }
    if (record && record !== firstRecord && !textures.has('tally')) {
      textures.set('tally', recordTexture(gl,budget.texture,record));
    }
    if (montage) {
      lens ??= optics(gl,build);
      for (const name of [...reactionPlates, 'space']) upload(name);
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
      lens ??= optics(gl, build);
      for (const name of memoryPlates) upload(name);
      for (const name of materials) upload(name);
      paintNext(night);
      if (memory === 1) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        const wide = voiceTime < closeUpStart;
        if (!wide || !outgoing && active !== scene) ridgeGaze.cut();
        const looks = wide ? ridgeGaze.next(canvas.width, scale, budget.constrained) : [[0,0]];
        exposeRidge(lens, looks, (aside, again) => observer(voiceTime, seconds, plates, textures, aside, again, surfaceDetail));
        // A single look still has stair steps for the lens to soften.
        lens('ridge', seconds, looks.length > 1);
        // Orbit follows without a cut. Its sky goes to the card meanwhile.
        if (!night.unfinished) upload('space');
        return true;
      }
    }
    if (keys.includes('space')) upload('space');
    if (source === planetShader || outside) {
      // The weather of the green world is read from this photograph.
      upload('clouds');
      // The orbit's pictures sharpen the storm, so it must be there for the first one, too.
      if (keys.includes('cyclone')) upload('cyclone');
      paintNext(orbit);
      if (showsStar(scene)) {
        upload('alloy');
        // Close by nobody sees it. Two seconds before the cut back it gets ready, larger than before.
        if (scene !== 'shell' || !standpoint?.telescope || seconds > closeTo-2) orbit.exposeShell(textures, plates, shellAcross(scene, camera, placed)*canvas.width, fixedWidth, seconds, !mirrors);
      }
    }
    if (scene === 'shell' && !placed) {
      upload('alloy');
      // Between the cuts one looks through the telescope. What it shows is built before.
      if (!standpoint.telescope) telescopeView.meet(orbitCamera(scene, closeFrom).telescope, textures);
      else {
        gl.viewport(0, 0, canvas.width, canvas.height);
        telescopeView.draw(seconds, standpoint.telescope, plates, textures);
        lens ??= optics(gl, build);
        lens('outside', seconds, false, 1, null, [0, 0, 0, 1], .62);
        return true;
      }
    }
    // Before her torn antenna the camera sees nothing of her hull.
    const torn = scene === 'sweep' && standpoint.torn;
    if (torn) for (const name of shipTextures) upload(name);
    const wanderer = keys.includes('hull') && !torn && !buoyScenes.has(scene) && (outside ? more ? underWay : afar : flight ? cruising : yard && docked);
    if (wanderer) {
      for (const name of shipTextures) upload(name);
      wanderer.expose(seconds,textures,phase,berthed);
      if (warp) debris.expose(seconds);
    }
    if (scene === 'rings') {
      paintNext(nearGlobe);
      // The light that has fallen on the buoy needs time to get to her.
      standpoint.fallen = fallenAt(seconds, standpoint.from);
    }
    if (buoyScenes.has(scene)) {
      for (const name of ['alloy',...surfaces]) upload(name);
      if (!standpoint.alone) stage.expose(scene, seconds, standpoint);
    }
    if (torn) stump.expose(seconds, standpoint);
    if (scene === 'signal') {
      upload(key);
      view.paint(textures, receiverSeconds(scene,seconds));
    }
    // Preserve display density on the limb and the rotating cloud layers.
    const direct = (yard || flight || scene === 'rings') && size === canvas.width;
    if (direct) gl.viewport(0, 0, canvas.width, canvas.height);
    else {
      buffer ??= lightingBuffer(gl);
      buffer.begin(size);
    }
    const pixels = direct ? canvas.width : size;
    backdrop(scene,pass,pixels,seconds,count,scene,undefined,voiceTime);

    const fine = keys.includes(finePlate) && textures.has(finePlate) ? sharpening.share(performance.now()) : 0;
    // A paused player draws only when asked. Come back for the next step.
    if (fine && fine < 1) requestAnimationFrame(refresh);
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
      const output = finish.uniforms;
      const develop = plate => {
        gl.useProgram(finish.program);
        if (!flight && !yard) {
          bind(plate, 0, output.plate);
          bind('alloy', 1, output.alloy);
          gl.uniform1f(uniformLocation(gl, finish, 'count'), plates);
          gl.uniform1f(uniformLocation(gl, finish, 'fallen'), light);
          gl.uniform1f(output.phase, material);
          gl.uniform1f(output.time, seconds);
          gl.uniform2f(output.resolution, canvas.width, canvas.height);
        }
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, buffer.image);
        gl.uniform1i(output.frame, 2);
        gl.uniform1i(uniformLocation(gl, finish, 'focus'), rect === noCrop ? 2 : 6);
        gl.uniform4fv(uniformLocation(gl, finish, 'focusRect'), rect);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      if (fine < 1) develop(scene === 'signal' ? viewPlate : key);
      if (fine) {
        lens ??= optics(gl, build);
        lens.insert(fine, () => develop(finePlate));
      }
    }
    if (memory) lens.insert(memory, () => observer(voiceTime, seconds, plates, textures, undefined, false, surfaceDetail));
    if (keys.includes('hull')) {
      bind('alloy', 1, null);
      bind('machinery', 2, null);
      bind('hull', 3, null);
      if (scene === 'rings') rubble(seconds, standpoint, textures);
      if (buoyScenes.has(scene)) {
        if (!standpoint.alone) stage.draw(scene, seconds, textures, standpoint);
      } else if (torn) stump.draw(seconds, standpoint);
      else if (cabinScenes.has(scene)) {
        if (receivers.has(scene)) {
          upload(scene);
          receiver(seconds, textures, scene, speech);
        }
        cabin(scene, seconds, textures);
      } else if (rescueScenes.has(scene)) {
        if (docking) {
          bind('yard', 0, null);
          bind('rescue', 4, null);
          wanderer(seconds, textures, phase);
        }
        // The software player supplies its own animated landing deck and pods.
        if (!docking || !plain) rescue(scene, seconds, textures);
      } else {
        bind('yard', 0, null);
        if (warp) debris(seconds, false);
        wanderer(seconds, textures, phase, berthed);
        if (yard && voiceTime != null && !idleDock) lookout(seconds,voiceTime,bind);
        if (warp) {
          ringLight(seconds);
          debris(seconds, true, surfaceDetail);
        }
      }
    }
    if (scene === 'bridge' && !windowOnly) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures.get('glass'));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures.get('basalt'));
      if (!outlook) drift(seconds, light);
      else if (!outlook.calm) goldenDrift(seconds, voyage.besideHer(light, outlook));
    }
    if (flight || yard || scene === 'bridge' || scene === 'console') {
      lens ??= optics(gl, build);
      if (scene === 'console') scanner(seconds, textures.get('glass'), plates);
      // Nothing in the orbit of the count has a hard edge, and the lens would only
      // wipe away the small towns. The large edition of the bridge has no stair
      // steps left to soften either.
      // The glow of the star keeps level with the light on everything else.
      if (scene === 'bridge') lens(scene, seconds, fine, 1, textures.get('glass'), null, plates-light, count.watch);
      // The lines of the hologram have soft edges of their own.
      else if (scene === 'console') lens('bridge', seconds, true);
      else if (outside) lens('outside', seconds, false, 1, null, (scene === 'rings' ? glareHere : starInPicture)(standpoint), plates-light);
      else lens(scene, seconds, scene === 'lost' && !memory);
      if (scene === 'bridge' && count.watch) (route ??= createRouteScreen(gl, build))(count.watch.seconds, count.watch, textures.get('glass'));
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
        const live = outgoing && paint.overlaps(outgoing.scene);
        const shared = live ? Math.min(...[outgoing.scene,scene].map(name => sampleScale(name,0,undefined,leastScale(name)))) : undefined;
        if (live && draw(target, outgoing.scene, outgoing.seconds, outgoing.count, true,
          outgoing.receiver, cadence, outgoing.voiceTime, plain, shared)) {
          const ctx = outgoing.context;
          ctx.globalCompositeOperation = 'copy';
          ctx.drawImage(canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
          // The incoming scene can still be loading on a direct seek.
          // Keep the outgoing one live across retries until both are ready.
          retainedScene = outgoing.scene;
        }
        pictured = performance.now();
        if (active === scene) beneath.shift()?.();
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
    if (shown && opening?.ready && !fixedWidth && !opening.drawn) {
      // The first picture takes a new card up to a second. Do not start the
      // film behind it: draw it once, and show it when the card is done.
      const first = opening;
      first.drawn = true;
      first.ready = shown = false;
      void cardIsFree(gl, () => gl.isContextLost()).then(() => {
        first.ready = true;
        refresh();
      });
    }
    active = shown ? scene : undefined;
    canvas.hidden = !shown;
    return shown;
  }
  paint.refresh = sampleScale.refresh;
  paint.recordWidth = fixedWidth;
  paint.filmTarget = frame => gl && budget && !gl.isContextLost() && {gl,width:wantedWidth(frame)};
  /** Can the card draw two shots, and is the outgoing scene still on it? */
  paint.overlaps = scene => !budget?.constrained && (!scene || active === scene || retainedScene === scene);
  // A crew interview borrows this context. Move it back before the interview
  // document is discarded, including when the next stop is Architecture Studio.
  paint.park = target => {
    canvas.hidden = true;
    target.prepend(canvas);
  };
  // Resolves when the programs of the models can be used without waiting.
  async function modelsAhead(scene, prepared, more, simple) {
    const building = [];
    models(scene, (...program) => {
      building.push(buildAhead(...program));
      return building.at(-1);
    }, prepared, more, simple);
    for (const { settled } of building) await settled;
  }
  const finishOf = scene => flightScenes.has(scene) || outsideScenes.has(scene) || [earthShader, yardShader].includes(scenes[scene][0]) ? resolveFrame : composite;
  const shadersOf = (scene, more, simple) => scenes[scene][0] ? [shaderOf(scenes[scene][0], more, simple), finishOf(scene)] : [];
  function *programsAhead(scene, more, simple) {
    for (const shader of shadersOf(scene, more, simple)) {
      if (programs.has(shader)) continue;
      yield;
      if (!programs.has(shader)) programs.set(shader, buildAhead(gl, shader));
    }
  }

  // On a first visit the card has met none of the programs. On the cover nobody
  // is in the middle of a sentence, so let it compile them all and build what
  // each shot draws with, see rehearsal.mjs. `next` waits for a good moment and
  // answers whether to go on.
  // Between two frames nothing may draw where the picture is: the browser would show a black
  // one. So such a state waits for the next frame, which paints the picture over it. If none comes
  // for a while, for instance because the page lies in the background, nobody can see it either.
  const patience = 1500;
  function underPicture(state) {
    let settled;
    const draw = () => { settled = drawOnce(gl, state); };
    beneath.push(draw);
    refresh();
    return () => {
      if (!settled && performance.now()-pictured > patience) {
        beneath.splice(beneath.indexOf(draw), 1);
        draw();
      }
      return settled?.() ?? false;
    };
  }
  paint.warm = async (shots, next, level) => {
    if (!budget || budget.constrained || disabled) return;
    pictured = performance.now();
    const job = new AbortController();
    const waiting = name => !receiver?.ready(name);
    const firstHull = shots.find(shot => showsShip(shot.scene));
    const edition = firstHull && flightHull(firstHull.scene,level);
    const workers = new Map([...receivers].filter(waiting).map(name => [name, prepareModel(name, job.signal, false)]));
    if (edition) workers.set('ship',edition.ready);
    let twin;
    try {
      for (const { scene } of shots) for (const _ of programsAhead(scene)) if (!await next()) return;
      trace ??= observationCamera(gl, buildAhead);
      trace.prepare(firstRecord);
      trace.prepare(secondRecord);
      if (!await next()) return;
      if (!textures.has('notes')) textures.set('notes', recordTexture(gl, budget.texture));
      twin = createRehearsal(gl, compiled);
      // The card gets the next state while it still builds one, but no more: the
      // picture of the cover waits behind them.
      const building = [];
      const busy = () => {
        while (building[0]?.()) building.shift();
        return building.length > 1;
      };
      let since = performance.now();
      for (const shot of shots) {
        const model = await workers.get(showsShip(shot.scene) ? 'ship' : shot.scene);
        if (!await next() || gl.isContextLost()) return;
        await modelsAhead(shot.scene, model);
        // Most steps only take the processor, so they go on while the card builds.
        for await (const state of twin.statesOf(shot, showsShip(shot.scene) ? ship : model)) {
          while (state && busy() || performance.now()-since > 8) {
            if (!await next()) return;
            since = performance.now();
          }
          if (state) building.push(state.formats ? drawOnce(gl, state) : underPicture(state));
        }
        reaction?.rehearse(textures);
      }
      while (building.length) {
        if (building[0]()) building.shift();
        else if (!await next()) return;
      }
    } catch { /* Each shot still prepares what it needs. */ }
    finally {
      job.abort();
      beneath.length = 0;
      twin?.release();
    }
  };
  // Goes through a shot at the pace of the caller. Of a camera on paper only.
  paint.walk = function *(shot, model) {
    given = model;
    const stage = document.createElement('div');
    for (const [seconds, count, voice] of momentsOf(shot)) {
      // The desk makes its pictures step by step.
      for (let tries = 0; tries < 100; tries++) {
        yield;
        if (paint(stage, shot.scene, seconds, count, undefined, undefined, undefined, voice)) break;
      }
    }
  };
  // Decode in parallel, then spread GPU work across idle periods. Cancel
  // speculative uploads if the viewer skips ahead or leaves the intro.
  // COUNT is that of its first picture, if it asks for more than others. { standpoint:{}, outlook:{}, simple } is enough.
  paint.prepare = async (scene, count, idle) => {
    // A film can need its first view of the engine in the middle, when there is no time for all this.
    if (!budget && asksForMore(scene, count)) openCard();
    if (!budget || disabled || !scenes[scene] || gl.isContextLost()) return;
    preparation?.abort();
    const job = preparation = new AbortController();
    preparing = scene;
    const from = active;
    const stale = () => job.signal.aborted || active !== from || disabled || gl.isContextLost();
    const next = async () => {
      await cardIsFree(gl, stale);
      return !stale() && (!idle || await idle(stale));
    };
    const more = asksForMore(scene, count);
    const actorNeeded = receivers.has(scene) && !receiver?.ready(scene);
    if (actorNeeded) void prepareCharacterMaps(budget.constrained);
    const model = flightHull(scene,count?.filmLevel)?.ready
      ?? prepareModel(actorNeeded ? scene : null,job.signal,budget.constrained);
    const keys = sceneKeys.get(scene).filter(key => !textures.has(key)
      && (key !== finePlate || needsFinePlate(budget, wantedWidth())));
    for (const key of keys) asset(key,count);
    try {
      if (more) {
        await loadVoyage();
        if (!voyage || stale() || (idle && !await idle(stale))) return;
        lens ??= optics(gl, buildAhead);
      }
      for (const _ of programsAhead(scene, more, simplified(count))) if (!await next()) return;
      for (const key of keys) {
        await decoding.get(key);
        if (!await next()) return;
        await uploadGently(key, next);
      }
      const prepared = await model;
      if (idle) { if (!await next()) return; }
      else await betweenFrames();
      if (stale()) return;
      awaited = scene;
      if (scene === 'bridge' && !textures.has('tally')) {
        textures.set('tally', recordTexture(gl, budget.texture, secondRecord));
        if (!await next()) return;
      }
      // The plates below use some of the programs at once.
      await modelsAhead(scene, prepared, more, simplified(count));
      if (stale()) return;
      if (more) {
        await Promise.all([...compiled.values()].map(({ settled }) => settled));
        if (stale()) return;
        opening ??= { ready:true };
      }
      // Each of these reads the pictures of the ones before it.
      const plates = [seesOrbit(scene) && orbit,
        scene === 'blackout' && bay, scene === 'rings' && nearGlobe, scene === 'shell' && telescopeView, buoyScenes.has(scene) && stage].filter(Boolean);
      if (!plates.length) return;
      // Two painters at once would cost the running film a frame.
      await reaction?.settled();
      if (stale() || (idle && !await next())) return;
      for (const plate of plates) while (!plate.advance(textures) || plate.unfinished) {
        if (!await next()) return;
      }
      // The star, as large as the next shot sees it.
      if (showsStar(scene)) for (const _ of orbit.shellAhead(textures, shellAcross(scene, 0, bothOf(count).standpoint)*wantedWidth(), !bothOf(count).mirrors)) if (!await next()) return;
      if (scenes[scene][0] !== earthShader) return;
      // The dissolve to an orbit draws two shots at once and has no time left
      // for the fine city lights.
      wantLamps(scene);
      await lamps.loading(scene);
      while (await next() && !lamps.advance(scene));
    } catch {
      // Leave the current shot running. The normal draw path retries on demand.
    } finally {
      job.abort();
      if (preparation === job) preparation = preparing = undefined;
    }
  };
  // Browsers give a lost context back within a second or two. Only when that
  // takes longer does the film need another player.
  // The context reports the loss before its event does.
  function recovering() {
    if (!gl?.isContextLost()) return false;
    lostAt ??= performance.now();
    return performance.now()-lostAt < recovery;
  }
  paint.needsFallback = () => disabled || !!failedScene || !!gl?.isContextLost() && !recovering();
  paint.recovering = recovering;
  return paint;
}

/**
 * A second camera that goes through the film without drawing. `compiled` are
 * the programs of the first by their source. `statesOf` yields each state that
 * a shot is the first to draw in, and nothing in between, so that others can
 * work. It is asynchronous because the desk waits for the model of its telescope.
 */
export function createRehearsal(gl, compiled = new Map()) {
  const own = [];
  let watch;
  const twin = createVista(() => {}, 640, { rehearsal:{
    fine:hasFilmDetail(gl),
    compiled,
    compile(...sources) {
      const pass = compile(gl, ...sources);
      own.push(pass);
      compiled.set(sources.join(''), pass);
      return pass;
    },
    context(canvas) {
      const paper = paperContext(gl, canvas);
      watch = watchStates(paper);
      return paper;
    },
  } });
  return {
    async *statesOf(shot, model) {
      for (const _ of twin.walk(shot, model)) yield* [undefined, ...watch?.fresh() ?? []];
      yield* watch.fresh();
    },
    described:() => watch.described(),
    release() { own.splice(0).forEach(({ program }) => gl.deleteProgram(program)); },
  };
}

import { createPrograms } from '../library-telescope-programs.mjs';
import { contents } from './library-valley-contents.mjs';
import { bankVertex, uploadBanks } from './library-valley-banks.mjs';
import { createBuilders } from './library-valley-builders.mjs';
import { createDressing } from './library-valley-dressing.mjs';
import { createDust } from './library-valley-dust.mjs';
import { createFloorGlow } from './library-valley-glow.mjs';
import { createLand } from './library-valley-land.mjs';
import { mostLamps } from './library-valley-light.mjs';
import { groundFragment, groundVertex, paintStanding, uploadGround } from './library-valley-ground.mjs';
import { builderFragment, monolithFragment } from './library-valley-monoliths.mjs';
import { bitByBit, createStore, createTeller } from './library-valley-passes.mjs';
import { createNear, reliefFor } from './library-valley-near.mjs';
import { createPictures } from './library-valley-pictures.mjs';
import { city } from './library-valley-places.mjs';
import { createPods } from './library-valley-pods.mjs';
import { createRocks, rockFragment } from './library-valley-rocks.mjs';
import { createShadows } from './library-valley-shadows.mjs';
import { createShip } from './library-valley-ship.mjs';
import { createSkin } from './library-valley-skin.mjs';
import { inSight, monolithVertex, shadowFragment, shadowVertex, uploadMeshes, uploadStones } from './library-valley-stones.mjs';
import { ground as groundAt, starWay } from '../crater-shape.mjs';
import { createSheet } from './library-valley-sheet.mjs';
import { createStoreys, storeysNow } from './inside-storeys.mjs';
import { createHeavens } from './library-valley-heavens.mjs';
import { createWall, quietWall, tellWall } from './library-valley-wall.mjs';
import { createWriting } from './library-valley-writing.mjs';

// The library from inside: 2,584 monoliths at the bottom of a crater into which the star never shines. This puts together what the other modules named library-valley-*.mjs draw, for one moment at a
// time. What the film shows at which second stands in the shots.

const none = [0, 0, 0, 0];
/** The library by night, in which nothing is lit, nothing glows, and nothing moves on the wall. A moment says what is different. What stands on the wall is explained in library-valley-wall.mjs. */
export const atRest = {
  ...quietWall,
  plates:[0, 0, 1], dawn:[1, 0, 0, 5], slant:4.2, far:1, returned:0, night:.35, star:0, golden:0, rake:[.8, .47, -.6], deep:1.5, hidden:0,
  lamp:none, lampFrom:[0, 20, 0, 0], kept:[0, 0, 0], keptWide:1, through:0, faint:0, backPage:-1, cleared:0, wave:[0, 0], rimmed:0, smallLamps:[], flood:none, floodSeen:undefined, glow:none, glowFrom:[0, 0], dense:[48, 96],
  // Other stones instead of the library, for the rows in the hall, and what these show. Then there is nothing around them.
  stones:undefined, contents:undefined,
  stars:1, ship:undefined, pods:[], glints:[], hull:none, shipsLamp:none, shines:.25, falls:.4, shown:1,
  // Whether another painter lays its own ground right before us over this one. Then nobody sees the relief there.
  covered:false,
  // How finely it is painted. Behind somebody and out of focus half is enough: then the picture lies in the lower left corner of the film's sheet.
  fineness:1,
};
const unit = v => v.map(x => x/Math.hypot(...v));

export function createValley(gl, compile, { small = false } = {}) {
  gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  const store = createStore(gl), tell = createTeller(gl), programs = createPrograms(gl, compile);
  const passes = { monoliths:programs.ask(monolithFragment, monolithVertex), ground:programs.ask(groundFragment, groundVertex), banks:programs.ask(groundFragment, bankVertex), shadow:programs.ask(shadowFragment, shadowVertex) };
  const land = createLand(gl, store, programs, tell, small), dust = createDust(gl, store, programs, tell, small), pictures = createPictures(gl, programs, tell, small), wall = createWall(gl, pictures.pencil), writing = createWriting(gl, store, programs, tell), storeys = createStoreys(gl, programs, tell), skin = createSkin(gl, store, programs, small), dressing = createDressing(gl, store, programs, tell), builders = createBuilders(gl, store, programs, tell, builderFragment, small), rocks = createRocks(gl, store, programs, tell), near = createNear(gl, store, programs, tell, groundFragment, rockFragment), floor = createFloorGlow(gl, store, programs), sheet = createSheet(gl, programs, tell), sky = createHeavens(gl, programs, small), ship = createShip(gl, store, programs, tell), pods = createPods(gl, programs, tell);
  let stones, library, ground, banks, standing;
  /** The ground right before a camera that stands low, see library-valley-near.mjs: how high it stands, where, and how much relief there is around it. */
  let low = { high:9, nearAt:[0, 0, 0] };
  function stands({ eye:[x, y, z] }) {
    const high = y-groundAt(x, z);
    low = { high, nearAt:[x, z, reliefFor(high)] };
  }
  const shadows = createShadows(gl, store, tell, passes.shadow, castShadows, small);

  const jobs = [
    ...programs.jobs(),
    bitByBit(function* () { stones = yield* uploadMeshes(gl, store); }),
    bitByBit(function* () { ground = yield* uploadGround(gl, store, tell, small); }),
    () => { library = uploadStones(gl, store, city, contents); },
    () => { standing = paintStanding(gl, store); },
    () => { banks = uploadBanks(gl, store); },
    ...ship.jobs, ...skin.jobs, ...dressing.jobs, ...builders.jobs, ...rocks.jobs, ...near.jobs, ...floor.jobs, ...shadows.jobs, ...pictures.jobs, ...wall.jobs, ...writing.jobs, ...dust.jobs, ...land.jobs, ...sky.jobs,
  ];

  /** Draws the monoliths that stand in LISTS, one for each mesh, with the program PASS, which is in use. */
  function drawStones(pass, lists, { table }) {
    tell.pictures(pass, { table });
    lists.forEach((numbers, n) => {
      if (!numbers.length) return;
      tell.numbers(pass, { finest:stones[n].finest, overBy:stones[n].overBy });
      stones[n].draw(numbers);
    });
  }
  const others = new WeakMap();
  /** The stones of a moment: those of the library, or a row that somebody has given. */
  function stonesOf({ stones:given, contents:shows }) {
    if (!given) return library;
    if (!others.has(given)) others.set(given, new Map());
    const known = others.get(given);
    if (!known.has(shows)) known.set(shows, uploadStones(gl, store, given, shows));
    return known.get(shows);
  }
  /** Draws what throws shadows with the program PASS, as the light with this MATRIX sees it: all monoliths, or only what REACHES into a box, and there also what lies on the ground. */
  function castShadows(pass, matrix, reaches) {
    const all = city.map((_, number) => number), some = reaches ? all.filter(n => reaches([city[n].x, city[n].y+.5*city[n].tall, city[n].z], .5*city[n].tall+.4)) : all;
    gl.useProgram(pass.program);
    tell.lay(pass, 'fromLight', matrix);
    drawStones(pass, reaches ? [[], some, [], []] : [[], [], some, []], library);
    if (reaches) rocks.cast(matrix, reaches, .0028, shadow => { tell.numbers(shadow, { nearAt:low.nearAt }); tell.pictures(shadow, { relief:dust.pictures().relief }); });
  }

  /** The camera for a program: from fifty metres on, or from NEAR on if somebody comes closer to the ground, and far enough for the crater's wall. */
  function aim(pass, { eye, look, focal, near = .05 }) {
    gl.useProgram(pass.program);
    tell.turn(pass, 'look', look);
    tell.numbers(pass, { eye, lens:[focal/800, focal/450, near, 200] });
  }
  function light(pass, now) {
    const { plates, dawn, slant, far, returned, night, star, lamp, lampFrom, flood, glow, glowFrom, dense, golden } = now;
    tell.numbers(pass, { plates, dawn:[...unit(dawn.slice(0, 2)), ...dawn.slice(2)], slant, far, returned, night, star, lamp, lampFrom, flood, glow, glowFrom, dense, golden });
    tell.lists(pass, { smallLamps:now.smallLamps }, mostLamps);
    tell.lists(pass, { podsAt:now.pods.map(({ at }) => [...at, 1]), podsAlong:now.pods.map(({ bow }) => [...unit(bow), 0]) }, 2);
    shadows.tell(pass);
    tell.numbers(pass, { nearAt:low.nearAt });
  }
  /** Tells a program that draws stones about them NOW. */
  function tellStones(pass, camera, now, width) {
    const { rake, deep, hidden, kept, keptWide, through, faint, backPage, rimmed } = now;
    aim(pass, camera);
    light(pass, now);
    tell.numbers(pass, { texel:1600/(camera.focal*width), rake:unit(rake), deep, hidden, kept, keptWide, through, faint, backPage, rimmed, storeys:storeysNow(camera, now.cleared, now.wave) });
    tellWall(tell, pass, now);
  }
  function drawMonoliths(camera, now, width) {
    const pass = passes.monoliths;
    tellStones(pass, camera, now, width);
    // The table is the first picture, because it changes from one kind of monolith to the next.
    tell.pictures(pass, { ...land.maps, stoneSkin:skin.picture(), ...dressing.pictures(), floorGlow:floor.picture(), ...shadows.pictures(), ...pictures.stacks, faceStack:wall.stack(), writingStack:writing.stack() }, 1);
    const row = stonesOf(now);
    drawStones(pass, inSight(row.stones, camera), row);
  }
  /** The two builders, sculpted out of their towers. When the stones shine from inside one only sees them from far away, and then what is carved in the faces themselves is enough. */
  function drawBuilders(camera, now, width) {
    if (now.stones || now.story || now.glow[0] > 0) return;
    tellStones(builders.pass, camera, now, width);
    builders.draw(camera, width, { table:library.table, hands:{ ...land.maps, ...dressing.pictures(), ...shadows.pictures() }, counted:now.framed.find(({ on, high }) => on === 7 && !high)?.counted });
  }
  /** The ground, and the dust that lies against the feet of the monoliths. */
  function drawGround(camera, now, width) {
    const named = { ...land.maps, ...dust.pictures(), floorGlow:floor.picture(), standing, ...shadows.pictures() };
    if (low.nearAt[2] > 0 && !now.covered) drawNear(camera, now, named, width);
    for (const [pass, shape] of [[passes.ground, ground], [passes.banks, banks]]) {
      aim(pass, camera);
      light(pass, now);
      tell.pictures(pass, named);
      shape.draw(camera, pass, Object.keys(named).length);
    }
  }
  const picturesForRocks = () => ({ ...land.maps, crag:dust.pictures().crag, relief:dust.pictures().relief, floorGlow:floor.picture(), ...shadows.pictures() });
  /** The relief, the pebbles on it and their shadows. PICTURESFORGROUND are those that the ground needs. */
  function drawNear(camera, now, picturesForGround, width) {
    const fields = near.fields(camera, low.high), { pebbles, net, shades } = near.passes;
    for (const [pass, named, draw] of [[pebbles, picturesForRocks(), () => near.drawPebbles(fields)], [net, picturesForGround, () => near.drawNet(camera, low.high)], [shades, picturesForGround, () => near.drawShades(fields)]]) {
      aim(pass, camera);
      light(pass, now);
      tell.numbers(pass, { least:near.least(camera, width) });
      tell.pictures(pass, named);
      draw();
    }
  }
  function drawRocks(camera, now, width) {
    aim(rocks.pass, camera);
    light(rocks.pass, now);
    tell.pictures(rocks.pass, picturesForRocks());
    rocks.draw(camera, width);
  }

  const inTheGlass = () => ({ writingStack:writing.stack(), faceStack:wall.stack(), stoneSkin:skin.picture() });
  /** The picture of one MOMENT, see atRest. Its CAMERA stands at `eye`, `look` holds the ways right, up and back, and `focal` is its focal length in a picture 1600 wide. */
  function draw(seconds, textures, { camera, ...moment }) {
    const now = { ...atRest, ...moment }, [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight].map(v => Math.round(now.fineness*v));
    stands(camera);
    shadows.follow(camera, !now.stones && Math.max(now.plates[0], now.plates[1]) > 0, now.flood, now.floodSeen);
    sheet.begin(width, height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    // Within the glass nothing else is seen.
    if (storeys.within(camera)) {
      storeys.draw(camera, now, inTheGlass(), [width, height]);
      sheet.end(now);
      return;
    }
    drawBuilders(camera, now, width);
    drawMonoliths(camera, now, width);
    if (!now.stones) {
      drawGround(camera, now, width);
      drawRocks(camera, now, width);
    }
    if (now.stars) {
      aim(sky.pass, camera);
      sky.draw(width, { ...now, camera });
    }
    if (now.glints.length) {
      aim(ship.glint, camera);
      ship.drawGlints(now.glints, width, now.hull);
    }
    if (now.ship) ship.draw(camera, now.ship, { night:now.night, towardsPlates:starWay });
    if (now.pods.length) {
      aim(pods.pass, camera);
      light(pods.pass, now);
      const around = { ...land.maps, ...shadows.pictures() };
      tell.pictures(pods.pass, around);
      pods.draw(camera, now.pods, Object.keys(around).length);
    }
    if (now.shipsLamp[3] > 0) {
      aim(ship.glint, camera);
      ship.drawGlints([now.shipsLamp], width);
    }
    storeys.draw(camera, now, inTheGlass(), [width, height]);
    gl.disable(gl.DEPTH_TEST);
    sheet.end(now);
  }
  return {
    pictures:[],
    advance() {
      if (jobs.length && jobs[0]() !== 'again') jobs.shift();
      return !jobs.length;
    },
    draw,
    release() {
      pictures.release();
      wall.release();
      ship.release();
      sheet.release();
      sky.release();
      store.release();
      programs.release();
    },
  };
}

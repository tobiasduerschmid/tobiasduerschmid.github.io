import { createPrograms } from '../../library-telescope-programs.mjs';
import { contents } from './library-valley-contents.mjs';
import { createDust } from './library-valley-dust.mjs';
import { createFloorGlow } from './library-valley-glow.mjs';
import { createLand } from './library-valley-land.mjs';
import { mostLamps } from './library-valley-light.mjs';
import { groundFragment, groundVertex, paintStanding, uploadGround } from './library-valley-ground.mjs';
import { monolithFragment } from './library-valley-monoliths.mjs';
import { bitByBit, createStore, createTeller } from './library-valley-passes.mjs';
import { createPictures } from './library-valley-pictures.mjs';
import { city } from './library-valley-places.mjs';
import { createPods } from './library-valley-pods.mjs';
import { createRocks } from './library-valley-rocks.mjs';
import { createShadows } from './library-valley-shadows.mjs';
import { createShip } from './library-valley-ship.mjs';
import { createSkin } from './library-valley-skin.mjs';
import { inSight, meshes, monolithVertex, shadowFragment, shadowVertex, uploadMeshes, uploadStones } from './library-valley-stones.mjs';
import { starWay } from '../../crater-shape.mjs';
import { createSheet } from './library-valley-sheet.mjs';
import { createSky } from './library-valley-sky.mjs';
import { createWall, quietWall, tellWall } from './library-valley-wall.mjs';

// The library from inside: 2,584 monoliths at the bottom of a crater into which the star never shines. This puts together what the other modules named library-valley-*.mjs draw, for one moment at a
// time. What the film shows at which second stands in the shots.

const none = [0, 0, 0, 0];
/** The library by night, in which nothing is lit, nothing glows, and nothing moves on the wall. A moment says what is different. What stands on the wall is explained in library-valley-wall.mjs. */
export const atRest = {
  ...quietWall,
  plates:[0, 0, 1], dawn:[1, 0, 0, 5], slant:4.2, far:1, returned:0, night:.35, star:0, golden:0, rake:[.8, .47, -.6], deep:1.5, hidden:0,
  lamp:none, lampFrom:[0, 20, 0, 0], kept:[0, 0, 0], keptWide:1, through:0, faint:0, backPage:-1, smallLamps:[], flood:none, glow:none, glowFrom:[0, 0], dense:[48, 96],
  // Other stones instead of the library, for the rows in the hall, and what these show. Then there is nothing around them.
  stones:undefined, contents:undefined,
  stars:1, ship:undefined, pods:[], glints:[], hull:none, shipsLamp:none, shines:.25, falls:.4, shown:1,
  // How finely it is painted. Behind somebody and out of focus half is enough: then the picture lies in the lower left corner of the film's sheet.
  fineness:1,
};
const unit = v => v.map(x => x/Math.hypot(...v));

export function createValley(gl, compile, { small = false, shipInSky = true } = {}) {
  gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  const store = createStore(gl), tell = createTeller(gl), programs = createPrograms(gl, compile);
  const passes = { monoliths:programs.ask(monolithFragment, monolithVertex), ground:programs.ask(groundFragment, groundVertex), shadow:programs.ask(shadowFragment, shadowVertex) };
  const land = createLand(gl, store, programs, tell, small), dust = createDust(gl, store, programs), pictures = createPictures(gl, programs, tell, small), wall = createWall(gl, pictures.pencil), skin = createSkin(gl, store, programs, small), rocks = createRocks(gl, store, programs, tell), floor = createFloorGlow(gl, store, programs), sheet = createSheet(gl, programs, tell), sky = createSky(gl, store, programs, tell), pods = createPods(gl, programs, tell);
  const ship = shipInSky ? createShip(gl, store, programs, tell) : undefined;
  let stones, library, ground, standing;
  const shadows = createShadows(gl, store, tell, passes.shadow, castShadows, small);

  const jobs = [
    ...programs.jobs(),
    bitByBit(function* () { stones = yield* uploadMeshes(gl, store); }),
    bitByBit(function* () { ground = yield* uploadGround(gl, store, tell, small); }),
    () => { library = uploadStones(gl, store, city, contents); },
    () => { standing = paintStanding(gl, store); },
    ...(ship?.jobs ?? []), ...skin.jobs, ...rocks.jobs, ...floor.jobs, ...shadows.jobs, ...pictures.jobs, ...wall.jobs, ...dust.jobs, ...land.jobs,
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
    if (reaches) rocks.cast(matrix, reaches, .0028);
  }

  /** The camera for a program: near by a tenth of a kilometre, far enough for the crater's wall. */
  function aim(pass, { eye, look, focal }) {
    gl.useProgram(pass.program);
    tell.turn(pass, 'look', look);
    tell.numbers(pass, { eye, lens:[focal/800, focal/450, .05, 200] });
  }
  function light(pass, now) {
    const { plates, dawn, slant, far, returned, night, star, lamp, lampFrom, flood, glow, glowFrom, dense, golden } = now;
    tell.numbers(pass, { plates, dawn:[...unit(dawn.slice(0, 2)), ...dawn.slice(2)], slant, far, returned, night, star, lamp, lampFrom, flood, glow, glowFrom, dense, golden });
    tell.lists(pass, { smallLamps:now.smallLamps }, mostLamps);
    tell.lists(pass, { podsAt:now.pods.map(({ at }) => [...at, 1]) }, 2);
    shadows.tell(pass);
  }
  function drawMonoliths(camera, now, width) {
    const pass = passes.monoliths, { rake, deep, hidden, kept, keptWide, through, faint, backPage } = now;
    aim(pass, camera);
    light(pass, now);
    tell.numbers(pass, { texel:1600/(camera.focal*width), rake:unit(rake), deep, hidden, kept, keptWide, through, faint, backPage });
    tellWall(tell, pass, now);
    // The table is the first picture, because it changes from one kind of monolith to the next.
    tell.pictures(pass, { ...land.maps, stoneSkin:skin.picture(), floorGlow:floor.picture(), ...shadows.pictures(), ...pictures.stacks, faceStack:wall.stack() }, 1);
    const row = stonesOf(now);
    drawStones(pass, inSight(row.stones, camera), row);
  }
  function drawGround(camera, now) {
    const pass = passes.ground, named = { ...land.maps, dust:dust.picture(), stoneSkin:skin.picture(), floorGlow:floor.picture(), standing, ...shadows.pictures() };
    aim(pass, camera);
    light(pass, now);
    tell.pictures(pass, named);
    ground.draw(pass, camera, Object.keys(named).length);
  }
  function drawRocks(camera, now, width) {
    aim(rocks.pass, camera);
    light(rocks.pass, now);
    tell.pictures(rocks.pass, { ...land.maps, stoneSkin:skin.picture(), floorGlow:floor.picture(), ...shadows.pictures() });
    rocks.draw(camera, width);
  }

  /** The picture of one MOMENT, see atRest. Its CAMERA stands at `eye`, `look` holds the ways right, up and back, and `focal` is its focal length in a picture 1600 wide. */
  function draw(seconds, textures, { camera, ...moment }) {
    const now = { ...atRest, ...moment }, [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight].map(v => Math.round(now.fineness*v));
    shadows.follow(camera, !now.stones && Math.max(now.plates[0], now.plates[1]) > 0, now.flood);
    sheet.begin(width, height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    drawMonoliths(camera, now, width);
    if (!now.stones) {
      drawGround(camera, now);
      drawRocks(camera, now, width);
    }
    if (now.stars) {
      aim(sky.pass, camera);
      sky.draw(width);
    }
    if (ship && now.glints.length) {
      aim(ship.glint, camera);
      ship.drawGlints(now.glints, width, now.hull);
    }
    if (ship && now.ship) ship.draw(camera, now.ship, { night:now.night, towardsPlates:starWay });
    if (now.pods.length) {
      aim(pods.pass, camera);
      light(pods.pass, now);
      const around = { ...land.maps, ...shadows.pictures() };
      tell.pictures(pods.pass, around);
      pods.draw(camera, now.pods, Object.keys(around).length);
    }
    if (ship && now.shipsLamp[3] > 0) {
      aim(ship.glint, camera);
      ship.drawGlints([now.shipsLamp], width);
    }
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
      ship?.release();
      sheet.release();
      store.release();
      programs.release();
    },
  };
}

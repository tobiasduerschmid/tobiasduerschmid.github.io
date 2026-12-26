import { paintedPlates } from './painted-plates.mjs';
import { nearPlate } from './ring-shadow-near.mjs';
import { createSky } from './ring-shadow-sky.mjs';
import { stonePlate } from './ring-shadow-stones.mjs';
import { worldPlates, worldShader } from './ring-shadow-world.mjs';

// The maps of the ringed planet and its sky, which the shot in the planet's shadow and the window of the bridge share. They are painted once for a
// context and given back when nobody uses them any more.
const shared = new WeakMap();

function paint(gl, later, small) {
  const world = later(gl, worldShader(small)), sky = createSky(gl, later, { small }), maps = new Map(), waitsFor = [world, ...sky.waitsFor];
  // The programs of the plates are compiled in the background, too.
  const known = (_, ...code) => { const pass = later(gl, ...code); waitsFor.push(pass); return pass; };
  const plates = [...worldPlates(gl, known, small), stonePlate(gl, known), nearPlate(gl, known)], painted = paintedPlates(gl, null, () => plates, small ? 6e4 : 2e5, { anySize:true });
  let skyIsThere = false;
  return {
    world, maps, sky:sky.images, waitsFor,
    advance(textures) {
      if (!skyIsThere) { skyIsThere = sky.advance(textures); return false; }
      return painted.advance(maps) && !painted.unfinished;
    },
    release() { painted.release(maps); sky.release(); gl.deleteProgram(world.program); },
  };
}

/** Takes part in the maps of this context. Give them back with `release`. */
export function shareMaps(gl, later, small) {
  const found = shared.get(gl) ?? { users:0, maps:paint(gl, later, small) }; found.users++; shared.set(gl, found);
  let kept = true;
  return { ...found.maps, release() { if (!kept) return; kept = false; if (--found.users === 0) { found.maps.release(); shared.delete(gl); } } };
}

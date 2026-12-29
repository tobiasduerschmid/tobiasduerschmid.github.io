import { brush, inSteps, roomMasks, target } from './bridge-room.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { programsAhead } from './programs-ahead.mjs';
import { leansAt, mostMoving, moving, projected, sculpture } from './light-hall-model.mjs';
import { beams, dot, floats, kinds, lens, moonRadius, plus, swing } from './light-hall-places.mjs';
import { beamShader, beamVertex, copyShader, faceShader, faceVertex, camera, grainShader, grainVertex, hallShader, laidShader, laidVertex, moonShader, moonVertex, rayShader, rayVertex, starShader, starVertex, sunShader, sunVertex } from './light-hall-shaders.mjs';
import { createHallShell, shellPrograms } from './light-hall-shell.mjs';
import { momentAt } from './light-hall-time.mjs';
import { starSize } from './shell-grid.mjs';

export { hallLight } from './light-hall-time.mjs';

// Light in the hall: over the round steps of the bridge floats the whole system, drawn in light: the shell of
// the star with its small mirrors, the ringed planet and its small moon. The hall lies in
// the dark and answers. Gold is light that goes back into the star. Cold white is light that goes elsewhere.

const painting = new URL('../../assets/voidbound/retina/bridge-plate.webp', import.meta.url).href;
// What the window shows until it is dimmed.
const byDay = new URL('../../assets/voidbound/film/cold-plates-hall-day.webp', import.meta.url).href;
// The same bridge as the film shows it in this night, without its window.
const atNight = new URL('../../assets/voidbound/film/cold-plates-hall.webp', import.meta.url).href;
// What the sculpture is drawn with: how many fours of numbers one takes, its corners, and how many of them move at most.
const parts = { star:{ slots:1, corners:4, moving:0 }, sun:{ slots:1, corners:4, moving:0 }, laid:{ slots:1, corners:4, moving:0 }, face:{ slots:5, corners:3, moving:mostMoving.face }, ray:{ slots:4, corners:4, moving:mostMoving.ray }, grain:{ slots:3, corners:4, moving:mostMoving.grain }, ball:{ slots:1, corners:4, moving:0 }, beam:{ slots:2, corners:4, moving:beams } };
export function createLightHall(gl, compile, { small = false, targetWidth } = {}) {
  // The shell follows the live drawing buffer down and up again, even if
  // the stage prepared this painter while it was on a lower setting.
  const finest = hasFilmDetail(gl) ? 3840 : 1920;
  const hall = brush(gl, compile, hallShader(small ? 1 : 4)), show = brush(gl, compile, copyShader);
  const programs = programsAhead(gl, compile, { star:[starShader, starVertex], sun:[sunShader, sunVertex], face:[faceShader, faceVertex], ...shellPrograms(camera), laid:[laidShader, laidVertex], ray:[rayShader, rayVertex], ball:[moonShader, moonVertex], beam:[beamShader, beamVertex], grain:[grainShader, grainVertex] });
  const still = {}, free = {}, nothing = target(gl, 1, 1), ball = createHallShell(gl, targetWidth > 1920);
  let masks, mirror, scene, sheet, size;
  const strong = new Float32Array(12);

  /** Rows of numbers on the graphics card, for one thing each. */
  function strip(kind, numbers, use) {
    const { slots } = parts[kind], array = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, numbers, use);
    for (let slot = 0; slot < slots; slot++) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 16*slots, 16*slot);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return {
      array, count:numbers.length/(4*slots),
      fill(list) {
        numbers.set(list);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, numbers, 0, list.length);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        this.count = list.length/(4*slots);
      },
      release() { gl.deleteVertexArray(array); gl.deleteBuffer(buffer); },
    };
  }
  function* prepare() {
    while (!programs.advance()) yield;
    masks = roomMasks(gl, 1);
    yield* ball.prepare(kind => programs.use(kind), (kind, name) => programs.at(kind, name));
    yield;
    const model = yield* sculpture();
    const { grains } = model;
    const star = [...floats.shell.at, starSize*floats.shell.radius];
    for (const [name, kind, numbers] of [['star', 'star', star], ['sun', 'sun', star], ['moon', 'ball', [moonRadius, 0, 0, 0]], ['shell', 'laid', [...floats.shell.at, floats.shell.radius]], ['corners', 'grain', grains.lattice], ['core', 'grain', grains.core], ['around', 'grain', grains.around]]) {
      yield;
      still[name] = strip(kind, new Float32Array(numbers), gl.STATIC_DRAW);
    }
    for (const [kind, { slots, moving:most }] of Object.entries(parts)) if (most) free[kind] = strip(kind, new Float32Array(4*slots*most), gl.DYNAMIC_DRAW);
    yield;
    makeRoom();
  }
  function makeRoom() {
    const wide = gl.drawingBufferWidth, tall = gl.drawingBufferHeight;
    if (size === wide) return;
    mirror?.release(); scene?.release(); ball.forget();
    mirror = target(gl, wide >> 1, tall >> 1, true); scene = target(gl, wide, tall); size = wide;
    const share = Math.min(1, finest/wide);
    sheet = [Math.round(wide*share), Math.round(tall*share)];
  }

  /** The sculpture as it is NOW, behind the chair if the hall HIDES it. */
  function light(now, seconds, pixel, hides) {
    const across = hides ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : [mirror.width, mirror.height];
    const { camera:c, model:m } = now;
    for (const [name, k] of Object.entries(kinds)) strong[k] = now.strong[name];
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hides ? scene.image : nothing.image);
    for (const kind of [...Object.keys(parts), 'bone', 'glass']) {
      const at = name => programs.at(kind, name);
      programs.use(kind);
      for (const [name, value] of [['from', m.from], ['toRight', c.right], ['toTop', c.up], ['toAhead', c.ahead], ['look', m.look], ['told', now.told], ['star', floats.shell.at], ['moon', now.aim]]) gl.uniform3fv(at(name), value);
      gl.uniform2fv(at('focus'), m.focus); gl.uniform4fv(at('strong[0]'), strong); gl.uniform4fv(at('cut'), now.cut);
      for (const [name, value] of [['pixel', pixel], ['seconds', seconds], ['hides', hides], ['strength', now.star], ['inside', now.inside], ['met', now.met], ['swells', now.swells], ['cutting', now.cutting], ['shut', now.shut]]) gl.uniform1f(at(name), value);
      gl.uniform1i(at('scene'), 0);
      if (kind === 'sun') ball.giveStar(at);
      if (kind === 'laid') { gl.uniform2f(at('size'), ...across); gl.uniform1i(at('halfShell'), 1); }
    }
    function lay(kind, rows, half = 0) {
      const { corners } = parts[kind];
      if (!rows.count) return;
      programs.use(kind);
      gl.uniform1f(programs.at(kind, 'half_'), half);
      gl.bindVertexArray(rows.array);
      gl.drawArraysInstanced(corners === 3 ? gl.TRIANGLES : gl.TRIANGLE_STRIP, 0, corners, rows.count);
    }
    const covers = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), adds = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    const turned = { from:m.from, use:kind => programs.use(kind), at:(kind, name) => programs.at(kind, name), swing:swing*(1-now.shut), leans:leansAt(seconds, now) };
    /** Half of the shell, the far one or the near one, and on it the mirrors that have a part of their own. */
    function shell(half) {
      const { image, scale, offset } = ball.draw(half, hides ? sheet : across.map(v => v >> 1), { ...turned, soft:!hides });
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, image); gl.activeTexture(gl.TEXTURE0);
      programs.use('laid');
      gl.uniform2f(programs.at('laid', 'horizontal'), scale, offset);
      covers();
      lay('laid', still.shell, half); lay('face', free.face, half);
      adds();
      lay('grain', still.corners, half);
    }
    gl.enable(gl.BLEND);
    adds();
    lay('beam', free.beam);
    shell(-1);
    covers();
    lay('sun', still.sun);
    adds();
    lay('star', still.star, -1); lay('grain', still.core);
    shell(1);
    adds();
    lay('star', still.star);
    lay('ray', free.ray);
    lay('grain', still.around); lay('grain', free.grain);
    covers();
    lay('ball', still.moon);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO);
  }

  return {
    pictures:[painting, atNight, byDay],
    advance:inSteps([hall, show], prepare()),
    /** SECONDS are those of the film. */
    draw(seconds, textures) {
      makeRoom();
      const now = momentAt(seconds), pixel = 1600/size, { camera:c, look, model } = now, moves = moving(seconds, now);
      free.face.fill(moves.faces); free.ray.fill(moves.rays); free.grain.fill(moves.grains); free.beam.fill(projected(model));
      mirror.fill(() => { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); light(now, seconds, 2*pixel, 0); });
      const seen = p => { const d = plus(p, c.from, -1), z = dot(d, c.ahead); return [look[1]+look[0]*dot(d, c.right)/z, look[2]-look[0]*dot(d, c.up)/z, look[0]/z]; };
      const { at, radius } = floats.shell, on = seen(model.at), feet = [1435, 1649, 1821, 1960].map(low => seen([model.at[0], -low/lens, Math.max(model.at[2], 5.6)])[1]);
      // The reflection begins on each level where the shell would touch it.
      scene.fill(() => hall.stroke({ deck:{ image:textures.get(painting) }, night:{ image:textures.get(atNight) }, dayOutside:{ image:textures.get(byDay) }, ...masks, mirror, from:c.from, toRight:c.right, toTop:c.up, toAhead:c.ahead, look, star:model.at, moon:plus(model.at, plus(now.aim, at, -1), model.size),
        shellOn:[on[0], on[1], on[2]*radius*model.size], mirrorAt:feet, shadeOf:Math.min(1, now.told[0])*(1-now.told[2]), seconds, power:now.power, white:now.white, day:now.day, pixel }));
      show.stroke({ scene });
      light(now, seconds, pixel, 1);
    },
    release() { programs.release(); ball.release(); for (const one of [...Object.values(still), ...Object.values(free), hall, show, masks?.areas, masks?.ground, nothing, mirror, scene]) one?.release(); },
  };
}

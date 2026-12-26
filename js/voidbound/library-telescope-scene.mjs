import { ground } from './crater-shape.mjs';
import { groundJobs, groundSamplers } from './library-telescope-ground.mjs';
import { city, mirrorWays } from './library-telescope-places.mjs';
import { waitForCard } from './card-pace.mjs';
import { grainShader, groundFragment, groundVertex, horizonShader, shadowFragment, shadowVertex, slabFragment, slabVertex } from './library-telescope-shaders.mjs';

// The crater with its slabs as things that can be drawn: their corners, the shadows that the mirrors make, and the ground's maps.
// Dear to prepare and to draw. library-telescope-plates.mjs draws it once and then gives it back.
const mirrors = mirrorWays.length;
const unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

/** A slab with narrow bevels: every corner three times, once for each face that meets there, and between the faces strips whose light bends over. */
function slab() {
  const corners = [], index = [], at = {};
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let axis = 0; axis < 3; axis++) {
    at[[x, y, z, axis]] = corners.length/6;
    corners.push(x, y, z, ...[0, 1, 2].map(i => i === axis ? [x, y, z][i] : 0));
  }
  const place = (axis, side, u, v) => { const p = []; p[axis] = side; p[(axis+1)%3] = u; p[(axis+2)%3] = v; return p; };
  const quad = (a, b, c, d) => index.push(a, b, c, a, c, d);
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => at[[...place(axis, side, u, v), axis]]));
  for (let axis = 0; axis < 3; axis++) for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const a = place(axis, -1, u, v), b = place(axis, 1, u, v), one = (axis+1)%3, two = (axis+2)%3;
    quad(at[[...a, one]], at[[...b, one]], at[[...b, two]], at[[...a, two]]);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) index.push(...[0, 1, 2].map(axis => at[[x, y, z, axis]]));
  return { corners:new Float32Array(corners), index:new Uint16Array(index) };
}

/**
 * The angles and radii at which the ground has its corners: the floor, the wall, and a rough wall for small pictures. PERROW corners
 * and PERPART rings make a part, which is left out when nobody sees it.
 */
function meshes(small) {
  const wall = (strips, step, perPart) => ({
    angles:Array.from({ length:strips*64+1 }, (_, i) => i*2*Math.PI/(strips*64)), radii:Array.from({ length:Math.ceil(13.8/step/perPart)*perPart+1 }, (_, i) => 32.4+i*step), perRow:65, perPart,
  });
  return {
    floor:{ angles:Array.from({ length:193 }, (_, i) => i*2*Math.PI/192), radii:Array.from({ length:34 }, (_, i) => 32.5*i/33), perRow:193, perPart:33 },
    wall:small ? wall(20, .12, 23) : wall(34, .06, 23),
    rough:wall(14, .16, 87),
  };
}

/** The crater and its slabs. JOBS prepare it step by step; `cast` and `draw` work when they are done. */
export function createLibraryScene(gl, shaders, small) {
  const programs = { ground:shaders.ask(groundFragment, groundVertex), slabs:shaders.ask(slabFragment, slabVertex), shadow:shaders.ask(shadowFragment, shadowVertex), horizon:shaders.ask(horizonShader), grain:shaders.ask(grainShader) }, places = new Map(), maps = groundJobs(gl, shaders, small);
  let grain, slabArray, slabIndex, grids, standing, shadow, horizon;
  const place = (pass, name) => { const known = places.get(pass) ?? places.set(pass, {}).get(pass); return known[name] ??= gl.getUniformLocation(pass.program, name); };
  const set = (pass, kind, name, ...values) => gl[`uniform${kind}`](place(pass, name), ...values);
  function bind(pass, pictures) {
    Object.entries(pictures).forEach(([name, picture], unit) => {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(name === 'shadows' || name === 'horizon' ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, picture);
      set(pass, '1i', name, unit);
    });
    gl.activeTexture(gl.TEXTURE0);
  }
  function table(values) {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, values.length, 1, 0, gl.RED, gl.FLOAT, new Float32Array(values));
    for (const name of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+name], gl.NEAREST);
    return made;
  }
  const buffers = [];
  /** Gives values to the graphics card. */
  function keep(kind, values) {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(kind, buffer);
    gl.bufferData(kind, values, gl.STATIC_DRAW);
  }
  function buildGrids() {
    grids = Object.fromEntries(Object.entries(meshes(small)).map(([name, { angles, radii, perRow, perPart }]) => {
      const index = new Uint32Array((perRow-1)*perPart*6), array = gl.createVertexArray(), parts = [];
      let n = 0;
      for (let y = 0; y < perPart; y++) for (let x = 0; x < perRow-1; x++) {
        const a = y*perRow+x, b = a+1, c = a+perRow, d = c+1;
        index.set([a, c, b, b, c, d], n);
        n += 6;
      }
      gl.bindVertexArray(array);
      keep(gl.ELEMENT_ARRAY_BUFFER, index);
      gl.bindVertexArray(null);
      for (let column = 0; column < angles.length-1; column += perRow-1) for (let row = 0; row < radii.length-1; row += perPart) parts.push({ column, row, corners:name === 'floor' ? null : around([angles[column], angles[column+perRow-1]], [radii[row], radii[row+perPart]]) });
      return [name, { columns:table(angles), rows:table(radii), perRow, count:n, array, parts }];
    }));
  }
  /** Points between which a part of the ground lies, however rough it is there. */
  function around([a, b], [near, far]) {
    const points = [];
    for (const angle of [a, (a+b)/2, b]) for (const r of [near, (near+far)/2, far]) for (const rough of [-2, 2]) { const x = r*Math.cos(angle), z = r*Math.sin(angle); points.push([x, ground(x, z)+rough, z]); }
    return points;
  }
  function paintGrain() {
    const size = 1024, framebuffer = gl.createFramebuffer();
    grain = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, grain);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const slanted = gl.getExtension('EXT_texture_filter_anisotropic');
    if (slanted) gl.texParameterf(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, grain, 0);
    gl.viewport(0, 0, size, size);
    gl.useProgram(programs.grain.program);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.deleteFramebuffer(framebuffer);
  }

  function buildSlabs() {
    const { corners, index } = slab(), data = new Float32Array(city.flatMap(({ x, y, z, number, tall, turn, lean, mark }) => [x, y, z, number, tall, turn, lean, mark]));
    slabArray = gl.createVertexArray();
    slabIndex = index.length;
    gl.bindVertexArray(slabArray);
    keep(gl.ELEMENT_ARRAY_BUFFER, index);
    keep(gl.ARRAY_BUFFER, corners);
    for (const slot of [0, 1]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 24, 12*slot); }
    keep(gl.ARRAY_BUFFER, data);
    for (const slot of [2, 3]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, 16*(slot-2)); gl.vertexAttribDivisor(slot, 1); }
    gl.bindVertexArray(null);
    const there = new Uint8Array(128*128);
    for (const { i, j } of city) there[(j+64)*128+i+64] = 255;
    standing = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, standing);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 128, 0, gl.RED, gl.UNSIGNED_BYTE, there);
    for (const name of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+name], gl.NEAREST);
  }
  const shadowSize = small ? 512 : 768, lampAxes = mirrorWays.map(way => { const back = unit(way), right = unit(cross([0, 1, 0], back)); return [right, cross(back, right), back.map(v => -v)]; });
  function prepareShadows() {
    const picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, picture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT16, shadowSize, shadowSize, mirrors);
    for (const [name, value] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE], ['COMPARE_FUNC', gl.LEQUAL], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_'+name], value);
    shadow = { picture, framebuffer:gl.createFramebuffer(), matrices:new Float32Array(16*mirrors) };
  }
  function lookForHorizon(layer) {
    const size = small ? 256 : 384, pass = programs.horizon, framebuffer = gl.createFramebuffer(), way = mirrorWays[layer], flat = Math.hypot(way[0], way[2]);
    if (!horizon) {
      horizon = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, horizon);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG16F, size, size, mirrors);
      for (const [name, value] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_'+name], value);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, horizon, 0, layer);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(pass.program);
    set(pass, '2f', 'way', way[0]/flat, way[2]/flat);
    bind(pass, Object.fromEntries(['farHeight', 'mainHeight'].map(name => [name, maps.maps[name]])));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    waitForCard(gl, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(framebuffer);
  }
  /** What the mirrors light within HALF kilometres AROUND a place of the floor: the shadow picture of one of them. */
  function castShadow(i, around, half) {
    const pass = programs.shadow, sizes = [half, half, 62], rows = lampAxes[i].map((axis, k) => axis.map(v => v/sizes[k]));
    const off = rows.map(row => -row.reduce((sum, v, n) => sum+v*around[n], 0));
    shadow.matrices.set([0, 1, 2, 3].flatMap(k => k < 3 ? [...rows.map(row => row[k]), 0] : [...off, 1]), 16*i);
    shadow.texel = 2*half/shadowSize;
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.framebuffer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, shadow.picture, 0, i);
    gl.drawBuffers([gl.NONE]);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pass.program);
    set(pass, 'Matrix4fv', 'fromLamp', false, shadow.matrices.subarray(16*i, 16*i+16));
    gl.bindVertexArray(slabArray);
    gl.drawElementsInstanced(gl.TRIANGLES, slabIndex, gl.UNSIGNED_SHORT, 0, city.length);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** A part of the ground is drawn unless all of it lies outside one side of the picture. */
  function inSight(points, { eye, look, lens, part }) {
    const out = [0, 0, 0, 0];
    for (const point of points) {
      const d = point.map((v, i) => v-eye[i]), [right, up, back] = [0, 3, 6].map(i => d[0]*look[i]+d[1]*look[i+1]+d[2]*look[i+2]);
      const x = -right/back*lens[0]*part[0]+part[2], h = -up/back*lens[1]*part[1]+part[3];
      if (x > 1) out[0]++;
      if (x < -1) out[1]++;
      if (h > 1) out[2]++;
      if (h < -1) out[3]++;
    }
    return !out.includes(points.length);
  }
  /** Draws into the framebuffer that is bound. CAMERA has eye, look, lens, part, the size of a TEXEL in kilometres and how much CLOSER it is, and takes the ROUGH wall or not; LIT says what each mirror sends, DAY how bright the star is on the crest. */
  function draw({ eye, look, lens, part, texel, closer, rough }, lit, day) {
    const light = new Float32Array(mirrorWays.flatMap((way, i) => [...way, lit[i]])), pictures = Object.fromEntries(groundSamplers.map(name => [name, maps.maps[name]]));
    function begin(pass, more) {
      gl.useProgram(pass.program);
      set(pass, 'Matrix3fv', 'look', false, look);
      set(pass, '3f', 'eye', ...eye);
      set(pass, '4f', 'lens', ...lens);
      set(pass, '4f', 'part', ...part);
      set(pass, '1f', 'texel', texel);
      set(pass, '1f', 'closer', closer);
      set(pass, '1f', 'dayOutside', day);
      set(pass, '1f', 'whole', lit.reduce((sum, l) => sum+l, 0));
      set(pass, '1f', 'shadowTexel', shadow.texel);
      set(pass, '4fv', 'lit', light);
      set(pass, '2i', 'lamps', Math.max(0, lit.findIndex(l => l > 0)), lit.findLastIndex(l => l > 0)+1);
      set(pass, 'Matrix4fv', 'fromLamp', false, shadow.matrices);
      bind(pass, { ...pictures, grain, ...more, shadows:shadow.picture, horizon });
    }
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    begin(programs.slabs, {});
    gl.bindVertexArray(slabArray);
    gl.drawElementsInstanced(gl.TRIANGLES, slabIndex, gl.UNSIGNED_SHORT, 0, city.length);
    begin(programs.ground, { standing });
    for (const grid of [rough ? grids.rough : grids.wall, grids.floor]) {
      gl.activeTexture(gl.TEXTURE14);
      gl.bindTexture(gl.TEXTURE_2D, grid.columns);
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, grid.rows);
      set(programs.ground, '1i', 'columns', 14);
      set(programs.ground, '1i', 'rows', 15);
      set(programs.ground, '1i', 'perRow', grid.perRow);
      gl.bindVertexArray(grid.array);
      for (const { column, row, corners } of grid.parts) if (!corners || inSight(corners, { eye, look, lens, part })) {
        set(programs.ground, '1i', 'firstColumn', column);
        set(programs.ground, '1i', 'firstRow', row);
        gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_INT, 0);
      }
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }
  return {
    jobs:[
      paintGrain, buildGrids, buildSlabs, prepareShadows, ...maps.jobs, ...Array.from({ length:mirrors }, (_, layer) => () => lookForHorizon(layer)),
    ],
    castShadow,
    draw,
    release() {
      for (const picture of [...Object.values(maps.maps), grain, standing, shadow?.picture, horizon, ...Object.values(grids ?? {}).flatMap(g => [g.columns, g.rows])]) gl.deleteTexture(picture ?? null);
      gl.deleteFramebuffer(shadow?.framebuffer ?? null);
      for (const array of [slabArray, ...Object.values(grids ?? {}).map(g => g.array)]) gl.deleteVertexArray(array ?? null);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
    },
  };
}

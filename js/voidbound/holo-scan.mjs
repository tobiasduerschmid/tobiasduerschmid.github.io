import { cameraAt, filmWide, isUpright, onFilm, region } from './holo-camera.mjs';
import { goldenShare, scanAt } from './holo-cues.mjs';
import { backdropLook, developLook, hazeLook } from './holo-develop.mjs';
import { framesAt, globes, herPlace, holoModel } from './holo-model.mjs';
import { createName, nameLook, nameVertex } from './holo-name.mjs';
import { fanLook, fanVertex, globeLook, globeVertex, lineLook, lineVertex, pointLook, pointVertex, starLook, starVertex } from './holo-shaders.mjs';

// The hologram over the pilot's console. The bridge is painted already. A part of it is
// copied and becomes the room behind; the hologram is drawn as pure light into a picture
// of its own, and the two are developed together.

/** A picture that the card can copy or draw into. FILTER asks for all its smaller sizes. */
function lightTable(gl, format, filter, { target = gl.createFramebuffer(), point = gl.COLOR_ATTACHMENT0 } = {}) {
  const table = { target, image:null, wide:0, high:0 };
  table.size = (wide, high) => {
    if (table.wide === wide && table.high === high) return;
    gl.deleteTexture(table.image);
    Object.assign(table, { image:gl.createTexture(), wide, high });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, table.image);
    gl.texStorage2D(gl.TEXTURE_2D, filter ? 1+Math.floor(Math.log2(Math.max(wide, high))) : 1, format, wide, high);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, table.image, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  return table;
}

// Light adds up far beyond what a screen can show. Cards that cannot store that clip it.
function lightFormat(gl) {
  if (gl.getExtension('EXT_color_buffer_float')) return gl.R11F_G11F_B10F;
  return gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
}

// Instances of one kind. PARTS says how many numbers each attribute takes.
function instances(gl, numbers, parts) {
  const vao = gl.createVertexArray(), stride = parts.reduce((sum, n) => sum+n, 0);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STATIC_DRAW);
  let offset = 0;
  parts.forEach((size, slot) => {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 4*stride, 4*offset);
    gl.vertexAttribDivisor(slot, 1);
    offset += size;
  });
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return { vao, count:numbers.length/stride };
}

/** The ring around the ship, so long after her light came on: its radius and its light. */
const ringAt = age => age <= 0 ? [0,0] : [.012+.115*(1-Math.exp(-.55*age)), .75*Math.min(1, age/.5)*Math.exp(-.75*age)];

export function createHoloScan(gl, compile) {
  const passes = Object.fromEntries(Object.entries({
    lines:[lineLook, lineVertex], points:[pointLook, pointVertex], globes:[globeLook, globeVertex],
    fan:[fanLook, fanVertex], ship:[starLook, starVertex], name:[nameLook, nameVertex], backdrop:[backdropLook], haze:[hazeLook], develop:[developLook],
  }).map(([name, sources]) => [name, compile(gl, ...sources)]));
  const model = holoModel(), lineParts = [4,4,2], globeParts = [4,1];
  const space = instances(gl, model.space, lineParts), surfaces = instances(gl, model.surfaces, lineParts);
  const dots = instances(gl, model.points, [4,4]), balls = instances(gl, new Float32Array(globes.flat()), globeParts);
  const wave = instances(gl, new Float32Array([...herPlace,0,6]), globeParts), waveBuffer = gl.createBuffer();
  const writeName = createName(gl, passes.name), format = lightFormat(gl), light = lightTable(gl, format, true);
  const target = gl.createFramebuffer(), points = [0,1,2].map(i => gl.COLOR_ATTACHMENT0+i);
  const hazes = points.map(point => lightTable(gl, format, false, { target, point }));
  const room = lightTable(gl, gl.RGB8, false), outside = lightTable(gl, gl.RGBA8, true);
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const picture = (pass, name, unit, image) => {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.uniform1i(place(pass, name), unit);
  };

  // The part of the bridge behind the console, and what is seen through its window without the frame.
  function copyRoom(width, height, glass) {
    const scale = width/region.plate[0], wide = Math.floor(region.wide*scale), high = Math.floor(region.high*scale);
    room.size(wide, high);
    outside.size(wide >> 1, high >> 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, room.image);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, Math.round(region.left*scale), Math.round(height-(region.top+region.high)*scale), wide, high);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outside.target);
    gl.viewport(0, 0, outside.wide, outside.high);
    gl.useProgram(passes.backdrop.program);
    picture(passes.backdrop, 'room', 0, room.image);
    picture(passes.backdrop, 'glass', 1, glass);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, outside.image);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  // The glow, the light on the console and the second image, all three at once.
  function drawHaze(width, height, { gate }) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, light.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const haze of hazes) haze.size(width >> 3, height >> 3);
    const pass = passes.haze;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.drawBuffers(points);
    gl.viewport(0, 0, width >> 3, height >> 3);
    gl.useProgram(pass.program);
    picture(pass, 'light', 0, light.image);
    gl.uniform2f(place(pass, 'middle'), gate[0], gate[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.viewport(0, 0, width, height);
  }

  function drawLight(seconds, now, view, height, seen, shut) {
    const frames = framesAt(seconds);
    const open = name => {
      const pass = passes[name];
      gl.useProgram(pass.program);
      gl.uniformMatrix3fv(place(pass, 'look'), false, view.look);
      gl.uniform3fv(place(pass, 'eye'), view.eye);
      gl.uniform4fv(place(pass, 'gate'), view.gate);
      gl.uniform2f(place(pass, 'wave'), now.wave, now.waveLight);
      gl.uniform1f(place(pass, 'whole'), now.light);
      gl.uniform1f(place(pass, 'shut'), shut);
      gl.uniform1f(place(pass, 'seconds'), seconds);
      gl.uniform1f(place(pass, 'height'), height);
      gl.uniformMatrix4fv(place(pass, 'frames'), false, frames);
      return pass;
    };
    const draw = ({ vao, count }, kind = gl.TRIANGLE_STRIP, corners = 4) => {
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(kind, 0, corners, count);
      gl.bindVertexArray(null);
    };
    gl.enable(gl.BLEND);
    // Light adds up. Only a globe takes something away: most of what is behind it.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform3fv(place(open('fan'), 'lamp'), view.lamp);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 288, 3);
    open('lines');
    draw(space);
    open('globes');
    draw(balls);
    gl.uniform2fv(place(open('lines'), 'ring'), ringAt(now.pointAge));
    draw(surfaces);
    open('points');
    draw(dots, gl.POINTS, 1);
    if (now.waveLight > 0 && now.wave > 0) {
      wave.reach(now.wave);
      open('globes');
      draw(wave);
    }
    gl.uniform2f(place(open('ship'), 'point'), now.point, 1+1.1*now.lit);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (now.name > 0) writeName(onFilm(view, herPlace), now.name, isUpright(seen));
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ZERO);
  }

  // The wave is a globe like the others, only that it grows.
  wave.reach = radius => {
    gl.bindVertexArray(wave.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, waveBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...herPlace,radius,6]), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  };

  /** Draws over the finished picture of the bridge. GLASS is the matte of its window, and SHUT how far the plates of the star are shut, from 0 to 1, in the window as in the hologram. */
  return (seconds, glass, shut = 0) => {
    const { drawingBufferWidth:width, drawingBufferHeight:height, canvas } = gl;
    // An upright window crops the film at its sides. Without a window it is seen whole.
    const seen = canvas.clientHeight ? Math.min(1, canvas.clientWidth/canvas.clientHeight/filmWide) : 1;
    const now = scanAt(seconds), view = cameraAt(seconds, seen);
    copyRoom(width, height, glass);
    light.size(width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, light.target);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawLight(seconds, now, view, height, seen, shut);
    drawHaze(width, height, view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Nothing of the bridge as it was is needed any more.
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR]);
    const pass = passes.develop;
    gl.useProgram(pass.program);
    picture(pass, 'light', 0, light.image);
    picture(pass, 'room', 1, room.image);
    picture(pass, 'outside', 2, outside.image);
    picture(pass, 'glass', 3, glass);
    ['glow', 'shed', 'ghost'].forEach((name, i) => picture(pass, name, 4+i, hazes[i].image));
    gl.uniformMatrix3fv(place(pass, 'toConsole'), false, view.toConsole);
    gl.uniformMatrix3fv(place(pass, 'toWindow'), false, view.toWindow);
    gl.uniform2fv(place(pass, 'ship'), onFilm(view, herPlace));
    gl.uniform2fv(place(pass, 'lamp'), onFilm(view, view.lamp));
    gl.uniform2f(place(pass, 'middle'), ...view.gate);
    gl.uniform4f(place(pass, 'mood'), now.light, now.hush, goldenShare(seconds)*now.point, seconds);
    gl.uniform1f(place(pass, 'height'), height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

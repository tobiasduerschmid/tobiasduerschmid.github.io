import { openingAudio } from './opening-cues.mjs';
import { dimming } from './count.mjs';
import { sceneTime, timing } from './edit.mjs';

// A graphics card builds what it calls a pipeline when a program draws for the
// first time, and builds another one when the same program blends differently,
// reads its corners in another layout or draws into another kind of picture. That takes a tenth of a second or two, and
// on a first visit nothing of it is known. So the film runs once on the cover on
// a context of paper. This notes in which states it would draw, and each of them
// then draws one triangle that nobody sees.

const drawCalls = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'];

/** Notes every state in which `gl` draws. Those that are new since the last call come from `fresh`. */
export function watchStates(gl) {
  const states = new Map(), fresh = [], sources = [], numbers = new WeakMap();
  const formats = new WeakMap(), targets = new WeakMap(), bound = new Map();
  const layouts = new WeakMap(), noArray = {};
  let corners = noArray, program, target = null, unit = 0, blend = false, mask = [true, true, true, true];
  let blending = [gl.ONE, gl.ZERO, gl.ONE, gl.ZERO], equation = [gl.FUNC_ADD, gl.FUNC_ADD];

  // A film deletes some programs, so ask for the source at once.
  function numberOf(one) {
    if (!numbers.has(one)) {
      const source = gl.getAttachedShaders(one).map(shader => gl.getShaderSource(shader)).join('\n');
      numbers.set(one, sources.push(source)-1);
    }
    return numbers.get(one);
  }
  const place = kind => kind === gl.RENDERBUFFER ? kind : kind+' '+unit;
  const store = (kind, format, samples = 0) => { formats.set(bound.get(place(kind)), { format, samples }); };
  function attach(point, image, sampled) {
    if (!targets.has(target)) targets.set(target, new Map());
    if (image) targets.get(target).set(point, { ...formats.get(image), sampled });
    else targets.get(target).delete(point);
  }
  // How the corners lie in their buffers, by the number of the attribute.
  function change(index, part) {
    if (!layouts.has(corners)) layouts.set(corners, []);
    const layout = layouts.get(corners);
    layout[index] = { ...layout[index], ...part };
  }
  function layoutNow() {
    // Where in the buffer the first corner lies makes no difference.
    return (layouts.get(corners) ?? []).flatMap(({ on, size, type, scaled = false, stride, offset, whole, divisor = 0 }, index) =>
      on ? [{ index, size, type, scaled, stride, offset:stride ? offset%stride : offset, whole, divisor }] : []);
  }
  function note() {
    const made = target && [...targets.get(target) ?? []];
    const layout = layoutNow();
    const key = JSON.stringify([numberOf(program), blend && [blending, equation], mask, made, layout]);
    if (states.has(key)) return;
    const state = { program, blend, blending, equation, mask, formats:made, layout };
    states.set(key, state);
    fresh.push(state);
  }

  const watched = {
    activeTexture:next => { unit = next; },
    bindTexture:(kind, image) => { bound.set(place(kind), image); },
    bindRenderbuffer:(kind, image) => { bound.set(kind, image); },
    texStorage2D:(kind, levels, format) => store(kind, format),
    texImage2D:(kind, level, format) => { if (bound.get(place(kind))) store(kind, format === gl.RGBA ? gl.RGBA8 : format); },
    renderbufferStorage:(kind, format) => store(kind, format),
    renderbufferStorageMultisample:(kind, samples, format) => store(kind, format, samples),
    bindFramebuffer:(kind, next) => { target = next; },
    framebufferTexture2D:(kind, point, face, image) => attach(point, image, true),
    framebufferRenderbuffer:(kind, point, sort, image) => attach(point, image, false),
    bindVertexArray:next => { corners = next ?? noArray; },
    enableVertexAttribArray:index => change(index, { on:true }),
    disableVertexAttribArray:index => change(index, { on:false }),
    vertexAttribDivisor:(index, divisor) => change(index, { divisor }),
    vertexAttribPointer:(index, size, type, scaled, stride, offset) => change(index, { size, type, scaled, stride, offset, whole:false }),
    vertexAttribIPointer:(index, size, type, stride, offset) => change(index, { size, type, stride, offset, whole:true }),
    useProgram:next => { program = next; },
    enable:what => { if (what === gl.BLEND) blend = true; },
    disable:what => { if (what === gl.BLEND) blend = false; },
    blendFunc:(from, to) => { blending = [from, to, from, to]; },
    blendFuncSeparate:(...all) => { blending = all; },
    blendEquation:how => { equation = [how, how]; },
    blendEquationSeparate:(...all) => { equation = all; },
    colorMask:(...all) => { mask = all; },
    ...Object.fromEntries(drawCalls.map(name => [name, note])),
  };
  for (const [name, notice] of Object.entries(watched)) {
    const method = gl[name];
    gl[name] = (...values) => {
      notice(...values);
      return method.apply(gl, values);
    };
  }
  return {
    fresh:() => fresh.splice(0),
    /** Every state so far, in words that are the same for every context. */
    described:() => [...states].map(([key, { program:one }]) => sources[numbers.get(one)]+key.slice(key.indexOf(','))),
  };
}

// A program keeps the places of its values, and both cameras share it.
const real = ['isContextLost', 'getExtension', 'getAttachedShaders', 'getShaderSource', 'getProgramParameter', 'getUniformLocation', 'getAttribLocation'];

/**
 * A context on which a camera can work without touching the card or the state
 * of `gl`. Only programs are real; the camera brings them.
 */
export function paperContext(gl, canvas) {
  const paper = { canvas };
  let target = null, view = [0, 0, canvas.width, canvas.height];
  for (const name in gl) {
    if (name in paper || name.startsWith('drawingBuffer')) continue;
    if (typeof gl[name] !== 'function') paper[name] = gl[name];
    else if (real.includes(name)) paper[name] = gl[name].bind(gl);
    else paper[name] = name.startsWith('create') ? () => ({}) : () => {};
  }
  Object.defineProperties(paper, {
    drawingBufferWidth:{ get:() => canvas.width }, drawingBufferHeight:{ get:() => canvas.height },
  });
  return Object.assign(paper, {
    bindFramebuffer:(kind, next) => { target = next; },
    viewport:(...next) => { view = next; },
    checkFramebufferStatus:() => gl.FRAMEBUFFER_COMPLETE,
    getParameter:name => name === gl.FRAMEBUFFER_BINDING ? target : name === gl.VIEWPORT ? view : gl.getParameter(name),
  });
}

// A picture of the same kind as one that the film draws into.
function sheet(gl, formats) {
  const target = gl.createFramebuffer(), parts = [];
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  for (const [point, { format, sampled, samples }] of formats) {
    const part = sampled ? gl.createTexture() : gl.createRenderbuffer();
    if (sampled) {
      gl.activeTexture(gl.TEXTURE0+15);
      gl.bindTexture(gl.TEXTURE_2D, part);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, 4, 4);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, part, 0);
    } else {
      gl.bindRenderbuffer(gl.RENDERBUFFER, part);
      if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, 4, 4);
      else gl.renderbufferStorage(gl.RENDERBUFFER, format, 4, 4);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, part);
    }
    parts.push(() => sampled ? gl.deleteTexture(part) : gl.deleteRenderbuffer(part));
  }
  const colours = formats.map(([point]) => point).filter(point => point >= gl.COLOR_ATTACHMENT0 && point <= gl.COLOR_ATTACHMENT15);
  gl.drawBuffers(colours.length ? colours : [gl.NONE]);
  return () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    parts.forEach(remove => remove());
  };
}

// The driver of a Mac builds a program again when a picture of another kind
// than before lies in one of its units, or none at all. So each sampler gets a
// small picture of its kind. Answers how to put the units back.
function lendPictures(gl, program) {
  const units = new Map(), pictures = [], before = [];
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(program, i);
    if (![gl.SAMPLER_2D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY].includes(type)) continue;
    if (!units.has(type)) {
      const kind = type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      const picture = gl.createTexture();
      units.set(type, 12+units.size);
      pictures.push(picture);
      gl.activeTexture(gl.TEXTURE0+units.get(type));
      gl.bindTexture(kind, picture);
      if (type === gl.SAMPLER_2D_ARRAY) gl.texStorage3D(kind, 1, gl.RGBA8, 4, 4, 1);
      else gl.texStorage2D(kind, 1, type === gl.SAMPLER_2D ? gl.RGBA8 : gl.DEPTH_COMPONENT24, 4, 4);
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      if (type === gl.SAMPLER_2D_SHADOW) gl.texParameteri(kind, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    }
    const place = gl.getUniformLocation(program, name);
    before.push([place, gl.getUniform(program, place)]);
    gl.uniform1i(place, units.get(type));
  }
  return () => {
    before.forEach(([place, unit]) => gl.uniform1i(place, unit));
    pictures.forEach(picture => gl.deleteTexture(picture));
  };
}

// Corners that lie as those of the film, but all are zero.
function blankCorners(gl, layout) {
  const array = gl.createVertexArray(), zeros = gl.createBuffer();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, zeros);
  gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW);
  for (const { index, size, type, scaled, stride, offset, whole, divisor } of layout) {
    gl.enableVertexAttribArray(index);
    if (whole) gl.vertexAttribIPointer(index, size, type, stride, offset);
    else gl.vertexAttribPointer(index, size, type, scaled, stride, offset);
    gl.vertexAttribDivisor(index, divisor);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return () => {
    gl.bindVertexArray(null);
    gl.deleteVertexArray(array);
    gl.deleteBuffer(zeros);
  };
}

// A program that reads a block of values draws nothing without one.
function lendBlock(gl) {
  const before = gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, 0);
  if (before) return () => {};
  const block = gl.createBuffer();
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, block);
  gl.bufferData(gl.UNIFORM_BUFFER, 16384, gl.STATIC_DRAW);
  return () => {
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, null);
    gl.deleteBuffer(block);
  };
}

/**
 * Draws one triangle, beside the picture, in a state that watchStates has
 * noted. Answers how to ask whether the card is done with it.
 */
export function drawOnce(gl, { program, blend, blending, equation, mask, formats, layout }) {
  const release = formats ? sheet(gl, formats) : () => {};
  gl.useProgram(program);
  const clear = blankCorners(gl, layout);
  const restore = lendPictures(gl, program), takeBack = lendBlock(gl);
  gl.viewport(-8, -8, 4, 4);
  if (blend) gl.enable(gl.BLEND);
  gl.blendFuncSeparate(...blending);
  gl.blendEquationSeparate(...equation);
  gl.colorMask(...mask);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.colorMask(true, true, true, true);
  gl.blendEquation(gl.FUNC_ADD);
  gl.blendFunc(gl.ONE, gl.ZERO);
  gl.disable(gl.BLEND);
  clear();
  restore();
  takeBack();
  release();
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return () => {
    if (gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.UNSIGNALED) return false;
    gl.deleteSync(mark);
    return true;
  };
}

/** The film clock of a shot at every STEP seconds of its voice, as [seconds, count, voice]. */
export function *momentsOf(shot, step = .5) {
  const { lead, tail } = timing(shot.id);
  const end = openingAudio[shot.id].duration + tail/1000;
  for (let voice = -lead/1000; voice < end; voice += step) {
    yield [sceneTime(shot.id, voice + lead/1000), dimming(shot, voice), voice];
  }
}

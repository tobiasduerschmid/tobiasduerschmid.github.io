// Small helpers for painters with many programs: values go to a program by their names.
const vectors = ['', 'uniform1f', 'uniform2f', 'uniform3f', 'uniform4f'];

export function createTeller(gl) {
  const known = new WeakMap();
  function place(pass, name) {
    const places = known.get(pass) ?? known.set(pass, new Map()).get(pass);
    if (!places.has(name)) places.set(name, gl.getUniformLocation(pass.program, name));
    return places.get(name);
  }
  return {
    /** VALUES by name: numbers and vectors of two to four. */
    numbers(pass, values) {
      for (const [name, value] of Object.entries(values)) {
        const all = Array.isArray(value) ? value : [value];
        gl[vectors[all.length]](place(pass, name), ...all);
      }
    },
    /** Lists of vectors of four by name. A list that is too short is filled up with nothing. */
    lists(pass, values, many) {
      for (const [name, list] of Object.entries(values)) {
        const all = new Float32Array(4*many);
        list.slice(0, many).forEach((one, i) => all.set(one, 4*i));
        gl.uniform4fv(place(pass, name), all);
      }
    },
    turn(pass, name, matrix) { gl.uniformMatrix3fv(place(pass, name), false, matrix); },
    lay(pass, name, matrix) { gl.uniformMatrix4fv(place(pass, name), false, matrix); },
    whole(pass, name, number) { gl.uniform1i(place(pass, name), number); },
    pair(pass, name, numbers) { gl.uniform2i(place(pass, name), ...numbers); },
    /** Pictures by name, on units from FIRST on. A stack of layers is given as [picture, gl.TEXTURE_2D_ARRAY]. */
    pictures(pass, named, first = 0) {
      Object.entries(named).forEach(([name, picture], n) => {
        const [texture, kind] = Array.isArray(picture) ? picture : [picture, gl.TEXTURE_2D];
        gl.activeTexture(gl.TEXTURE0+first+n);
        gl.bindTexture(kind, texture);
        gl.uniform1i(place(pass, name), first+n);
      });
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}

/** Everything a painter has on the graphics card, so that it can give all of it back. */
export function createStore(gl) {
  const all = [], keep = (kind, one) => { all.push([kind, one]); return one; };
  return {
    texture:() => keep('Texture', gl.createTexture()),
    framebuffer:() => keep('Framebuffer', gl.createFramebuffer()),
    renderbuffer:() => keep('Renderbuffer', gl.createRenderbuffer()),
    array:() => keep('VertexArray', gl.createVertexArray()),
    /** A buffer with VALUES that stays bound. */
    buffer(kind, values) {
      const buffer = keep('Buffer', gl.createBuffer());
      gl.bindBuffer(kind, buffer);
      gl.bufferData(kind, values, gl.STATIC_DRAW);
      return buffer;
    },
    release() { for (const [kind, one] of all.splice(0)) gl['delete'+kind](one); },
  };
}

/** How the texture that is bound to KIND is read. */
export function readAs(gl, kind, { small = gl.LINEAR, large = gl.LINEAR, beyond = gl.CLAMP_TO_EDGE, slanted = 1 } = {}) {
  gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, small);
  gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, large);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(kind, side, beyond);
  const more = slanted > 1 && gl.getExtension('EXT_texture_filter_anisotropic');
  if (more) gl.texParameterf(kind, more.TEXTURE_MAX_ANISOTROPY_EXT, slanted);
}

/** A step of the preparation that is too long for one picture of the film. WORK is a generator that yields wherever it can wait, and each time it goes on for a few thousandths of a second. */
export function bitByBit(work) {
  let going;
  return () => {
    going ??= work();
    const from = performance.now();
    while (performance.now()-from < 4) if (going.next().done) return undefined;
    return 'again';
  };
}

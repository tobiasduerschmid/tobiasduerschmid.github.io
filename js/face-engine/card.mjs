// Questions to the graphics card wait until it has done everything it was asked
// to do before, a shader or a large picture included. In a running film that
// is a pause in the middle of a sentence. These answers never change, so each
// is asked for once.
const answers = new WeakMap();

function answer(gl, name, ask) {
  if (!answers.has(gl)) {
    answers.set(gl, new Map());
    // A context that comes back has to be given its extensions again.
    gl.canvas.addEventListener('webglcontextlost', () => answers.delete(gl), { once: true });
  }
  const known = answers.get(gl);
  if (!known.has(name)) known.set(name, ask());
  return known.get(name);
}

/** A limit of the card, such as gl.MAX_TEXTURE_SIZE. */
export const limitOf = (gl, name) => answer(gl, name, () => gl.getParameter(name));

/** Filters the bound picture along a slanted surface with up to `samples` samples, if the card can. */
export function filterSlanted(gl, samples) {
  const filter = answer(gl, 'slanted', () => gl.getExtension('EXT_texture_filter_anisotropic'));
  if (filter) gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT,
    Math.min(samples, limitOf(gl, filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
}

/** Asks for what a film needs to know later. */
export function meetCard(gl) {
  const filter = answer(gl, 'slanted', () => gl.getExtension('EXT_texture_filter_anisotropic'));
  if (filter) limitOf(gl, filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
  for (const name of [gl.MAX_TEXTURE_SIZE, gl.MAX_VIEWPORT_DIMS]) limitOf(gl, name);
}

/**
 * Answers, whenever it is called, whether the driver is done with a program.
 * It never waits. A browser that cannot tell still says when it has come past
 * a fence that was set behind the program.
 */
export function completion(gl, program) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (parallel) return () => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return () => {
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(fence);
    return true;
  };
}

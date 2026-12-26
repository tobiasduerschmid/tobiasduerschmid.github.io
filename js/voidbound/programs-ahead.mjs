/**
 * The programs of a painter, made before they are needed. SOURCES are { name:[fragment, vertex?] }. COMPILE may work in the
 * background, like preloadPass of shader-program.mjs: then all of them start at once and `advance` says when the last is linked.
 * Any other compiler gets one program with every call.
 */
export function programsAhead(gl, compile, sources) {
  const waiting = Object.entries(sources), made = {}, places = {};
  let linking = 0;
  function begin() {
    const [name, source] = waiting.shift(), pass = compile(gl, ...source);
    if (!pass) throw new Error(`Program unavailable: ${name}`);
    made[name] = pass; places[name] = {};
    if (pass.settled) { linking++; pass.settled.then(() => { linking--; }); }
    return Boolean(pass.settled);
  }
  return {
    /** Goes on with the programs, and is true once all of them can be used. */
    advance() { while (waiting.length && begin()); return !waiting.length && !linking; },
    use(name) { gl.useProgram(made[name].program); },
    /** Where a uniform of a program is. */
    at(name, uniform) { return places[name][uniform] ??= gl.getUniformLocation(made[name].program, uniform); },
    release() { for (const pass of Object.values(made)) gl.deleteProgram(pass.program); },
  };
}

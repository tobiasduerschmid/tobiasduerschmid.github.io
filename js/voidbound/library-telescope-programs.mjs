/** The shaders of a painter. All are handed to the graphics card's driver first, which works on them beside the film; nothing is drawn with them before they are there, or the film would stand still. */
export function createPrograms(gl, compile) {
  const asked = [], passes = [];
  let arrived = false, waited = 0;
  return {
    /** A shader that will be needed. Its `program` may be used after the `jobs`. */
    ask(fragment, vertex) {
      const n = asked.push([fragment, vertex])-1;
      return { get program() { return passes[n].program; } };
    },
    /** To be called when all have been asked for. A job that answers 'again' wants to be called once more. */
    jobs:() => [
      ...asked.map((sources, n) => () => { passes[n] = compile(gl, ...sources); }),
      () => { Promise.all(passes.map(p => p.settled)).then(() => { arrived = true; }); },
      // Whoever jumps here and cannot wait gets them after some hundred calls, at the price of a pause.
      () => arrived || ++waited > 400 ? undefined : 'again',
    ],
    release() { for (const pass of passes) gl.deleteProgram(pass.program); },
  };
}

// A graphics card translates a program when it draws with it for the first time, and once more when the same program blends
// differently or draws on another sheet. That takes up to half a second, in which the whole browser stands still. So a film
// goes through its next shot long before it is on, again and again, and each time only one such first draw really takes
// place, on a single point.

const drawCalls = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'];
// These would change what the film shows, and need no translation.
const leftOut = ['clear', 'blitFramebuffer', 'copyTexSubImage2D', 'generateMipmap', 'invalidateFramebuffer'];
const onASheet = new Set(['clear', 'blitFramebuffer', 'invalidateFramebuffer']);

const rehearsals = new WeakSet();
/** True while a picture is only gone through, and nearly nothing of it is drawn. Whoever draws something once and keeps it must not take it for drawn then. */
export const isRehearsal = gl => rehearsals.has(gl);

export function createFirstDraws(gl) {
  // For each program the states in which it has drawn.
  const known = new WeakMap(), numbers = new WeakMap(), blending = {}, scissor = { on:false, box:[0, 0, 1, 1] };
  let count = 0, drawn = 0, program, sheet = null, attempt, keptOff = false;

  const watched = {
    useProgram:next => { program = next; },
    bindFramebuffer:(kind, next) => { if (kind !== gl.READ_FRAMEBUFFER) sheet = next; },
    enable:what => { if (what === gl.BLEND) blending.on = true; if (what === gl.SCISSOR_TEST) scissor.on = true; },
    disable:what => { if (what === gl.BLEND) blending.on = false; if (what === gl.SCISSOR_TEST) scissor.on = false; },
    blendFunc:(...how) => { blending.how = how.join(); },
    blendFuncSeparate:(...how) => { blending.how = how.join(); },
    colorMask:(...all) => { blending.mask = all.join(); },
    scissor:(...box) => { scissor.box = box; },
  };
  for (const [name, notice] of Object.entries(watched)) {
    const method = gl[name];
    gl[name] = (...values) => {
      notice(...values);
      method.apply(gl, values);
    };
  }
  function numberOf(one) {
    if (!one) return 0;
    if (!numbers.has(one)) numbers.set(one, ++count);
    return numbers.get(one);
  }
  /** Notes the state of this draw. True if the card has not met it yet. */
  function isNew() {
    if (!program) return false;
    if (!known.has(program)) known.set(program, new Set());
    const states = known.get(program), state = [numberOf(sheet), blending.on && blending.how, blending.mask].join(' ');
    if (states.has(state)) return false;
    // In an attempt only the draw that takes place counts.
    if (!attempt?.done) states.add(state);
    return true;
  }
  for (const name of drawCalls) {
    const method = gl[name];
    gl[name] = (...values) => {
      if (keptOff && !sheet) return;
      const first = isNew();
      if (first && !attempt?.done) drawn++;
      if (!attempt) return method.apply(gl, values);
      if (!first || attempt.done) return;
      attempt.done = true;
      const { on, box } = scissor;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, 1, 1);
      method.apply(gl, values);
      gl.scissor(...box);
      if (!on) gl.disable(gl.SCISSOR_TEST);
    };
  }
  for (const name of leftOut) {
    const method = gl[name];
    gl[name] = (...values) => { if (!attempt && !(keptOff && !sheet && onASheet.has(name))) method.apply(gl, values); };
  }

  return {
    /** How many first draws there have been. */
    get drawn() { return drawn; },
    /**
     * Lets RUN get something ready, but leaves out whatever it draws on the sheet that one sees. Once the browser has shown a picture that sheet is empty, so a
     * single hidden point on it would show a black picture.
     */
    offTheSheet(run) {
      keptOff = true;
      try {
        return run();
      } finally {
        keptOff = false;
      }
    },
    /** Goes through RUN, which draws a picture, and lets one first draw of it take place. False if there was none left. */
    oneOf(run) {
      attempt = { done:false };
      rehearsals.add(gl);
      try {
        run();
        return attempt.done;
      } finally {
        attempt = undefined;
        rehearsals.delete(gl);
      }
    },
  };
}

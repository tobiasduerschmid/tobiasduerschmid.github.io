const kinds = ['Texture', 'Buffer', 'VertexArray', 'Framebuffer', 'Renderbuffer', 'Program'];

/** Runs WORK so that no ledger takes note of what it makes. Whoever asks for that gives it back himself. */
export function unnoted(gl, work) {
  const before = kinds.map(kind => gl[`create${kind}`]);
  for (const kind of kinds) delete gl[`create${kind}`];
  try { return work(); }
  finally { kinds.forEach((kind, i) => { gl[`create${kind}`] = before[i]; }); }
}

/**
 * Remembers what is made on the graphics card, also by modules that cannot give it back themselves.
 * Whatever WORK makes in `keep(work)` goes away with `release()`.
 */
export function createLedger(gl) {
  let made = [];
  return {
    keep(work) {
      const before = kinds.map(kind => gl[`create${kind}`]);
      kinds.forEach((kind, i) => { gl[`create${kind}`] = () => { const thing = before[i].call(gl); made.push([kind, thing]); return thing; }; });
      try { return work(); }
      finally { kinds.forEach((kind, i) => { gl[`create${kind}`] = before[i]; }); }
    },
    release() {
      for (const [kind, thing] of made) gl[`delete${kind}`](thing);
      made = [];
    },
  };
}

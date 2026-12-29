import { launchBlock } from './launch-uniforms.mjs';

// Decide once, before even the rehearsal compiles a program. A small card
// never has to translate the extra material code or allocate optional maps.
// A recording can spend as long as it needs on each exposure.
const ceilings = new WeakMap();
export function configureFilmDetail(gl, { fixedWidth, constrained, card,
  cores = globalThis.navigator?.hardwareConcurrency,
  preview = new URLSearchParams(globalThis.location?.search).get('fine'),
}) {
  const limited = constrained || card < 8192 || cores <= 4;
  const fine = !limited && preview !== '0' && preview !== '1';
  ceilings.set(gl, fixedWidth ? 2 : fine ? 1 : 0);
}

export const hasFilmDetail = gl => !!ceilings.get(gl);

// The star field is shared between the engine and the compositing stage.
// Keep it at a common scale across a dissolve. The live camera already
// caps texture widths at 4096, while a recorder can keep the whole sheet.
export const fineSky = (gl, level) => filmDetailLevel(gl,level) ? 'retina/space' : undefined;

// The live frame budget can shed the extra shading without replacing
// programs in mid-shot. Ordinary game views do not request a film level.
export const filmDetailLevel = (gl, level) => level === 2 ? ceilings.get(gl) ?? 0 : 0;

// All the scenery programs already share the same per-frame buffer.
// The guard lets several materials include this in the same program.
export const filmDetail = `
#ifndef FILM_DETAIL_DECLARED
#define FILM_DETAIL_DECLARED
#ifdef FILM_DETAIL
${launchBlock}
highp float filmDetail() { return takeoff.surfaceDetail; }
#else
highp float filmDetail() { return 0.; }
#endif
#endif
`;

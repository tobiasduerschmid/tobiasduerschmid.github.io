import {createMesh} from '../../webgl.mjs';

export const QUAD_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

const MOST_QUADS = 12000;

/** Quads that are laid out anew for every frame, four vertices each, and the program that paints them. */
export function createQuads(gl, program, layout) {
  const indices = [];
  for (let i = 0; i < MOST_QUADS; i++) indices.push(...[0, 1, 2, 0, 2, 3].map(corner => i * 4 + corner));
  const mesh = createMesh(gl, layout, indices);
  return {
    /** `prepare(program)` sets the uniforms. */
    draw(vertices, prepare) {
      gl.useProgram(program.program);
      prepare(program);
      mesh.update(vertices);
      mesh.draw(0, Math.min(MOST_QUADS, vertices.length / mesh.stride / 4) * 6);
    },
  };
}

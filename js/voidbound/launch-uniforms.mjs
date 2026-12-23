import { launchFields } from './launch.mjs';

// One buffer feeds every program that names this block, whichever pass
// compiled it. Uniform blocks bind to point 0 unless told otherwise. A program
// with the block draws nothing until createLaunch has bound a buffer there.
export const launchBlock = `
#ifndef LAUNCH
#define LAUNCH
layout(std140) uniform Launch {
${launchFields.map(name => `  highp float ${name};`).join('\n')}
} takeoff;
#endif
`;
export function createLaunch(gl) {
  const buffer = gl.createBuffer();
  const values = new Float32Array(4*Math.ceil(launchFields.length/4));
  gl.bindBuffer(gl.UNIFORM_BUFFER,buffer);
  gl.bufferData(gl.UNIFORM_BUFFER,values.byteLength,gl.DYNAMIC_DRAW);
  return state => {
    launchFields.forEach((name,i) => { values[i] = state[name]; });
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,values);
  };
}

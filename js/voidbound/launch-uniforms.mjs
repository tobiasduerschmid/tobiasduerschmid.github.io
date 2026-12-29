import { launchFields } from './launch.mjs';

// One buffer feeds every program that names this block, whichever pass
// compiled it. Uniform blocks bind to point 0 unless told otherwise. A program
// with the block draws nothing until createLaunch has bound a buffer there.
export const launchBlock = `
#ifndef LAUNCH
#define LAUNCH
layout(std140) uniform Launch {
${launchFields.map(name => `  highp float ${name};`).join('\n')}
  highp float surfaceDetail;
} takeoff;
#endif
`;
export function createLaunch(gl) {
  const buffer = gl.createBuffer();
  const detail = launchFields.length;
  const values = new Float32Array(4*Math.ceil((detail+1)/4));
  gl.bindBuffer(gl.UNIFORM_BUFFER,buffer);
  gl.bufferData(gl.UNIFORM_BUFFER,values.byteLength,gl.DYNAMIC_DRAW);
  // Nested exposures (the framed photograph on the desk) keep the
  // surrounding picture's detail even when the launch state changes.
  return (state, surfaceDetail = values[detail]) => {
    launchFields.forEach((name,i) => { values[i] = state[name]; });
    values[detail] = surfaceDetail;
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,values);
  };
}

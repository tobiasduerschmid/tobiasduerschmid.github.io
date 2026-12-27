// Turbulent air for the weather and the steam of the launch: a cube that repeats without a seam, tools/models/launch_gas.py makes it.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

export const cells = 96;
let loading;
export const gas = () => loading ??= fetch((fileRoot + 'models/launch-gas.bin')).then(answer => {
  if (!answer.ok) throw Error('launch-gas.bin answered ' + answer.status);
  return answer.arrayBuffer();
}).then(bytes => {
  const cube = new T.Data3DTexture(new Uint8Array(bytes), cells, cells, cells);
  cube.format = T.RedFormat;
  cube.wrapS = cube.wrapT = cube.wrapR = T.RepeatWrapping;
  cube.magFilter = T.LinearFilter;
  cube.minFilter = T.LinearFilter;
  cube.needsUpdate = true;
  return cube;
});

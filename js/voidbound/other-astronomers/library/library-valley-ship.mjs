import { valleyShip } from '../../library-valley-ship.mjs';
import { mostLamps } from './library-valley-light.mjs';
import { bitByBit } from './library-valley-passes.mjs';

export function createShip(gl, store, programs, tell) {
  return valleyShip(gl, store, programs, tell, { mostLamps, bitByBit });
}

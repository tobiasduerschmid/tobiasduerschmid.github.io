// The ways of the dust in the lock as a file. To work them out takes seconds, so tools/lock-ways.mjs has done it once and kept every number as it is. A grain goes on nearly as it went, so only the difference to that is kept, and both halves of the numbers apart, which packs best.
import { gloveInTheRoom, lockTimes } from './glass-lock.mjs';

/** What the ways depend on beside glass-lock-dust.mjs itself: how MANY grains, for how many SECONDS, and where her glove is meanwhile. If any of it has changed, the file no longer belongs to the scene. */
export function madeFrom(many, seconds) {
  const { gas } = lockTimes(), glove = Array.from({ length:48 }, (_, i) => gloveInTheRoom(gas+seconds*i/47)).flat();
  return Int32Array.from([many, Math.round(seconds*1e4), ...glove.map(v => Math.round(v*1e5))]);
}
/** What a number is expected to be, from the two rows before it. */
const guess = (places, n, wide) => n < wide ? 0 : n < 2*wide ? places[n-wide] : 2*places[n-wide]-places[n-2*wide];

/** All numbers of the ways as bytes, before they are zipped. */
export function packed(places, from) {
  const bytes = new Uint8Array(from.byteLength+places.byteLength), wide = 4*from[0], many = places.length;
  bytes.set(new Uint8Array(from.buffer));
  for (let n = 0; n < many; n++) {
    // The difference as 16 bits, and those below 0 and above it in turns, so that the upper half is nearly always 0.
    const more = (places[n]-guess(places, n, wide))<<16>>16, folded = (more<<1^more>>31)&65535, to = from.byteLength+n;
    bytes[to] = folded&255;
    bytes[to+many] = folded>>8;
  }
  return bytes;
}
/** The other way round. Answers nothing if the bytes do not belong to FROM. */
export function unpacked(bytes, from) {
  if (new Uint8Array(from.buffer).some((one, i) => one !== bytes[i])) return undefined;
  const many = (bytes.length-from.byteLength)/2, places = new Int16Array(many), wide = 4*from[0];
  for (let n = 0, at = from.byteLength; n < many; n++, at++) {
    const folded = bytes[at]|bytes[at+many]<<8;
    places[n] = guess(places, n, wide)+(folded>>1^-(folded&1));
  }
  return places;
}

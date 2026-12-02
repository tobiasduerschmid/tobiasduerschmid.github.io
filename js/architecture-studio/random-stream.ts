/**
 * Independent random streams. Each stream is a xoshiro128** generator (Blackman and Vigna 2018, period 2 ** 128 - 1)
 * whose four state words are the 128-bit MurmurHash3 (x86_128) of the seed, the replication, and the stream's identity.
 * Distinct identities start at unrelated points of a cycle far longer than any run, unlike streams that share one
 * 2 ** 32 cycle.
 */

const c1 = 0x239b961b;
const c2 = 0xab0e9789;
const c3 = 0x38b34ae5;
const c4 = 0xa1e38b93;

const rotl = (value: number, bits: number) => (value << bits) | (value >>> (32 - bits));

function finalMix(value: number): number {
  let h = value;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return h ^ (h >>> 16);
}

/** Little-endian bytes of the seed and replication (64 bits each) followed by the identity's UTF-16 code units. */
function streamKey(seed: number, replication: number, identity: string): Uint8Array {
  const bytes = new Uint8Array(16 + 2 * identity.length);
  const view = new DataView(bytes.buffer);
  view.setBigInt64(0, BigInt(Math.trunc(seed)), true);
  view.setBigInt64(8, BigInt(Math.trunc(replication)), true);
  for (let index = 0; index < identity.length; index += 1) view.setUint16(16 + 2 * index, identity.charCodeAt(index), true);
  return bytes;
}

/** MurmurHash3_x86_128 with seed 0, as four 32-bit words. */
export function murmur128(bytes: Uint8Array): [number, number, number, number] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const blocks = Math.floor(bytes.length / 16);
  let h1 = 0;
  let h2 = 0;
  let h3 = 0;
  let h4 = 0;
  for (let block = 0; block < blocks; block += 1) {
    const offset = block * 16;
    let k1 = view.getUint32(offset, true);
    let k2 = view.getUint32(offset + 4, true);
    let k3 = view.getUint32(offset + 8, true);
    let k4 = view.getUint32(offset + 12, true);
    k1 = Math.imul(rotl(Math.imul(k1, c1), 15), c2); h1 ^= k1;
    h1 = rotl(h1, 19); h1 = (h1 + h2) | 0; h1 = (Math.imul(h1, 5) + 0x561ccd1b) | 0;
    k2 = Math.imul(rotl(Math.imul(k2, c2), 16), c3); h2 ^= k2;
    h2 = rotl(h2, 17); h2 = (h2 + h3) | 0; h2 = (Math.imul(h2, 5) + 0x0bcaa747) | 0;
    k3 = Math.imul(rotl(Math.imul(k3, c3), 17), c4); h3 ^= k3;
    h3 = rotl(h3, 15); h3 = (h3 + h4) | 0; h3 = (Math.imul(h3, 5) + 0x96cd1c35) | 0;
    k4 = Math.imul(rotl(Math.imul(k4, c4), 18), c1); h4 ^= k4;
    h4 = rotl(h4, 13); h4 = (h4 + h1) | 0; h4 = (Math.imul(h4, 5) + 0x32ac3b17) | 0;
  }

  const tail = blocks * 16;
  const remaining = bytes.length & 15;
  const word = (start: number) => {
    let value = 0;
    for (let index = Math.min(remaining, start + 4) - 1; index >= start; index -= 1) value = (value << 8) | bytes[tail + index];
    return value;
  };
  if (remaining > 12) h4 ^= Math.imul(rotl(Math.imul(word(12), c4), 18), c1);
  if (remaining > 8) h3 ^= Math.imul(rotl(Math.imul(word(8), c3), 17), c4);
  if (remaining > 4) h2 ^= Math.imul(rotl(Math.imul(word(4), c2), 16), c3);
  if (remaining > 0) h1 ^= Math.imul(rotl(Math.imul(word(0), c1), 15), c2);

  const length = bytes.length;
  h1 ^= length; h2 ^= length; h3 ^= length; h4 ^= length;
  h1 = (h1 + h2 + h3 + h4) | 0; h2 = (h2 + h1) | 0; h3 = (h3 + h1) | 0; h4 = (h4 + h1) | 0;
  h1 = finalMix(h1); h2 = finalMix(h2); h3 = finalMix(h3); h4 = finalMix(h4);
  h1 = (h1 + h2 + h3 + h4) | 0; h2 = (h2 + h1) | 0; h3 = (h3 + h1) | 0; h4 = (h4 + h1) | 0;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** Uniform draws in (0, 1): each 32-bit output word maps to the midpoint of its interval, (word + 0.5) / 2 ** 32. */
export function randomStream(seed: number, replication: number, identity: string): () => number {
  let [s0, s1, s2, s3] = murmur128(streamKey(seed, replication, identity));
  if ((s0 | s1 | s2 | s3) === 0) s0 = 1;
  return () => {
    const word = Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0;
    const shifted = s1 << 9;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= shifted;
    s3 = rotl(s3, 11);
    return (word + 0.5) / 0x100000000;
  };
}

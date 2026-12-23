// The start of the hash of one recorded line. A new take has another one. The lines of the film share a file, so
// they have the hashes that the audio tools gave to the single takes.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openingSources } from '../js/voidbound/opening-sources.mjs';

const filmLines = Object.assign({},...Object.values(openingSources).map(({ lines }) => lines));

export function recordingHash(clip) {
  const hash = filmLines[clip] ?? createHash('sha256')
    .update(readFileSync(new URL('../assets/voidbound/speech/'+clip+'.mp3',import.meta.url))).digest('hex');
  return hash.slice(0,12);
}

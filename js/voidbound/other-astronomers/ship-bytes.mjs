// Load geometry in the early camera's worker as well as in the Three.js scene.
// Both cameras can use the same Blender export without sharing a renderer.
import { fileRoot } from './file-root.mjs';

export async function modelFile(file,signal) {
  const answer = await fetch(fileRoot+'models/'+file,{ signal });
  if (!answer.ok) throw Error(file+' answered '+answer.status);
  return answer;
}

export async function unpack(name,signal) {
  const file = await modelFile(name+'.bin',signal);
  const stream = file.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Blender exports triangles in metres, with a material and two UVs at
// each corner. Flight and compact boarding share the door and coil mounts.
export async function exterior(name,signal) {
  const bytes = await unpack(name,signal);
  if (!bytes.length || bytes.length % (18*Float32Array.BYTES_PER_ELEMENT)) {
    throw Error('Invalid Stargazer exterior '+name);
  }
  return new Float32Array(bytes.buffer);
}

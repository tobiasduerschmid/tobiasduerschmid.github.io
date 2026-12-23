import { modelKit } from './model-kit.mjs';
import { mirrors } from './space-telescope-mirror.mjs';
import { serviceModule } from './space-telescope-module.mjs';

/** Bytes per vertex: place 3 × 4, normal 4 (ten bits each), surface 2 × 4, finish 1 and 3 spare. */
export const vertexSize=28;

// Two thirds of a megavertex. Packed, they reach the graphics card faster.
function pack(loose) {
  const count=loose.length/9, packed=new ArrayBuffer(count*vertexSize);
  const floats=new Float32Array(packed), words=new Int32Array(packed), bytes=new Uint8Array(packed);
  const tenBits=v=>Math.round(v*511)&1023;
  for (let i=0, from=0, to=0;i<count;i++, from+=9, to+=7) {
    floats[to]=loose[from];
    floats[to+1]=loose[from+1];
    floats[to+2]=loose[from+2];
    words[to+3]=tenBits(loose[from+3])|tenBits(loose[from+4])<<10|tenBits(loose[from+5])<<20;
    floats[to+4]=loose[from+7];
    floats[to+5]=loose[from+8];
    bytes[4*to+24]=loose[from+6];
  }
  return bytes;
}

/** The space telescope in metres. It looks along +Z, and we see it from behind. */
export function spaceTelescope() {
  const kit=modelKit();
  mirrors(kit);
  serviceModule(kit);
  const {vertices,indices}=kit.finish();
  return {vertices:pack(vertices),indices};
}

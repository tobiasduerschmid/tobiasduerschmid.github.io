import { fetchPatiently } from './patient-loading.mjs';

// Pictures of the film, from the file to what the GPU can take.
export function textureSize(limit, { width:w, height:h }) {
  const ratio = Math.min(1, limit / Math.max(w, h));
  return { w, h, resizeWidth:Math.round(w*ratio), resizeHeight:Math.round(h*ratio) };
}

export async function decodeImage(blob) {
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try { await image.decode(); }
  finally { URL.revokeObjectURL(image.src); }
  return image;
}

export function download(file) {
  return fetchPatiently(new URL('../../assets/voidbound/' + file + '.webp', import.meta.url).href);
}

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

export async function download(file) {
  const url = new URL('../../assets/voidbound/' + file + '.webp', import.meta.url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const reply = await fetch(url, { signal:controller.signal });
    if (!reply.ok) throw new Error('Missing scene texture');
    return await reply.blob();
  } finally {
    clearTimeout(timer);
  }
}

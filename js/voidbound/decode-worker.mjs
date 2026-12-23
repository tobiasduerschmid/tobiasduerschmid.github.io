// Decodes pictures beside the page, see bitmaps.mjs.

// Firefox decodes the file of a picture on the page's own thread, even when a
// worker asks for the bitmap. Its ImageDecoder stays here and gives the same
// pixels. In other browsers it does not: Chromium treats clear places apart.
const needsDecoder = /Firefox\//.test(navigator.userAgent) && 'ImageDecoder' in self;
async function decoded(file) {
  const decoder = new ImageDecoder({ data:await file.arrayBuffer(), type:file.type });
  try { return (await decoder.decode()).image; }
  finally { decoder.close(); }
}

self.onmessage = async ({ data:{ id, file, options } }) => {
  try {
    const picture = needsDecoder ? await decoded(file).catch(() => file) : file;
    const bitmap = await createImageBitmap(picture, ...options);
    picture.close?.();
    self.postMessage({ id, bitmap }, [bitmap]);
  } catch (error) {
    self.postMessage({ id, error:String(error) });
  }
};

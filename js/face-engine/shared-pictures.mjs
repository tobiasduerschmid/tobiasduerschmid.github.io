// Small pictures that all portraits use: loaded once for the page, uploaded once for a context.
const files=new Map();

/** Loads a file once for all contexts. `image` is there after `loaded`, or missing if the file is. */
export function sharedPicture(url) {
  if (!files.has(url)) {
    const file={}, load=async()=>{
      const reply=await fetch(url);
      if (!reply.ok) throw new Error(url+' answered '+reply.status);
      return file.image=await createImageBitmap(await reply.blob());
    };
    file.loaded=load().catch(()=>new Promise(resolve=>setTimeout(resolve,1500)).then(load)).catch(()=>null);
    files.set(url,file);
  }
  return files.get(url);
}

const contexts=new WeakMap();
/** The texture of a shared picture in a context. `ready` says whether it shows anything yet. */
export function sharedTexture(gl,url) {
  if (!contexts.has(gl)) {
    contexts.set(gl,new Map());
    gl.canvas.addEventListener('webglcontextlost',()=>contexts.delete(gl),{ once:true });
  }
  const own=contexts.get(gl);
  if (own.has(url)) return own.get(url);
  const picture=sharedPicture(url), map={ texture:gl.createTexture(), ready:false };
  own.set(url,map);
  function upload(image) {
    if (!image || gl.isContextLost() || contexts.get(gl)!==own) return;
    const before=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D,map.texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D,before);
    map.ready=true;
  }
  if (picture.image) upload(picture.image);
  else picture.loaded.then(upload);
  return map;
}

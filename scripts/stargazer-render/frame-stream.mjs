import { frameTime } from './shutter.mjs';

// Send raw, unpremultiplied pixels over loopback. There is no 8-bit video
// compression between the linear-light resolve and the final encoder.
// A pair of pixel buffers lets the GPU work on frame N+1 while the previous
// frame is read back. Only one transfer may be in flight to the encoder.
function pixelReader(image) {
  const gl = image.getContext('webgl2');
  const { width, height } = image;
  if (!gl) {
    const pen = image.getContext('2d');
    return {
      read:() => () => pen.getImageData(0,0,width,height).data,
      dispose() {}, buffered:false,
    };
  }
  const data = new Uint8Array(width*height*4);
  const target = gl.PIXEL_PACK_BUFFER;
  const buffers = [gl.createBuffer(),gl.createBuffer()];
  for (const buffer of buffers) {
    gl.bindBuffer(target,buffer);
    gl.bufferData(target,data.byteLength,gl.STREAM_READ);
  }
  gl.bindBuffer(target,null);
  function read(frame) {
    const buffer = buffers[frame%2];
    gl.bindBuffer(target,buffer);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,0);
    gl.bindBuffer(target,null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
    return async () => {
      try {
        let status;
        while ((status=gl.clientWaitSync(sync,0,0))===gl.TIMEOUT_EXPIRED) {
          await new Promise(resolve => setTimeout(resolve,1));
        }
        if (status===gl.WAIT_FAILED || gl.isContextLost()) throw Error('Readback failed at frame '+frame);
        gl.bindBuffer(target,buffer);
        gl.getBufferSubData(target,0,data);
        gl.bindBuffer(target,null);
        if (gl.getError()!==gl.NO_ERROR) throw Error('GPU error at frame '+frame);
        return data;
      } finally {
        gl.deleteSync(sync);
      }
    };
  }
  return { buffered:true,read,dispose:() => buffers.forEach(buffer => gl.deleteBuffer(buffer)) };
}

/** Archive prints must come from the exposed buffer. Copying a WebGL
 * canvas via drawImage or toDataURL can read an old or cleared compositor
 * surface on Metal. Use the same fence and pixel transfer as a movie. */
export async function captureStill(image) {
  if (!image.getContext('webgl2')) return image;
  const { width,height } = image;
  const reader = pixelReader(image);
  try {
    const pixels = await reader.read(0)();
    const paper = document.createElement('canvas');
    paper.width = width;
    paper.height = height;
    const ctx = paper.getContext('2d',{alpha:false,willReadFrequently:true});
    const frame = ctx.createImageData(width,height);
    // The WebGL origin is at the lower left.
    const stride = 4*width;
    for (let row=0;row<height;row++) {
      frame.data.set(pixels.subarray(row*stride,(row+1)*stride),(height-1-row)*stride);
    }
    ctx.putImageData(frame,0,0);
    return paper;
  } finally {
    reader.dispose();
  }
}

/** Rendering time is independent of the wall clock, including on resume. */
export async function streamFrames(stage,{ from, fps, start, end, address }) {
  // The lens allocates its full drawing buffer on its first exposure.
  await stage.draw(frameTime(from,start,fps));
  const reader = pixelReader(stage.image);
  async function send(index,pixels) {
    if (stage.checkReadback) {
      pixels = await stage.checkReadback(index,pixels,async () => {
        // Reuse the buffer just consumed. The following frame may
        // already be waiting in the other pixel buffer.
        await stage.draw(frameTime(from,index,fps));
        return reader.read(index)();
      });
    }
    // Blob uploads stream separately. With a BufferSource, Chromium also
    // serialises each frame into its debugging events and the browser driver
    // can retain gigabytes of base64 payloads throughout a long recording.
    const response = await fetch(address+'?frame='+index,{ method:'POST',body:new Blob([pixels]) });
    if (!response.ok) throw Error('The movie encoder refused frame '+index);
  }
  try {
    let pending;
    for (let index=start; index<end; index++) {
      if (index>start) await stage.draw(frameTime(from,index,fps));
      const read = reader.read(index);
      if (pending) await send(index-1,await pending());
      if (reader.buffered) pending = read;
      else await send(index,read());
    }
    if (pending) await send(end-1,await pending());
  } finally {
    reader.dispose();
  }
}

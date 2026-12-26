/** Waits until the graphics card has drawn into the bound framebuffer. A step of the preparation costs the processor nothing and the card a lot. Only when the step itself takes as long as it takes can whoever hands out the steps see how many fit between two pictures. */
export function waitForCard(gl, floats) {
  gl.readPixels(0, 0, 1, 1, gl.RGBA, floats ? gl.FLOAT : gl.UNSIGNED_BYTE, floats ? new Float32Array(4) : new Uint8Array(4));
}

import { readAs } from './library-valley-passes.mjs';

// Pictures that come as a file with several gray parts under each other, because a gray picture is a third as large as a coloured one. On the graphics card the parts become the colours of one picture. All of it
// happens in steps that are short enough to fit between two pictures of a film.

/**
 * Such a picture from the FILE at an address: so many points WIDE and HIGH, in so many PARTS. PASS is the program that puts them together, with these NUMBERS; it reads them from `gray`. FORMAT is that of the result, and
 * BEYOND says what lies outside of it. Gives back its JOBS, and the finished PICTURE.
 */
export function fromParts(gl, store, tell, { file, wide, high, parts, pass, numbers = {}, format = gl.RGBA8, beyond = gl.CLAMP_TO_EDGE, strips = 16 }) {
  const pieces = Array.from({ length:parts*4 }, (_, n) => [n, n+1].map(k => Math.round(k*high/4)));
  let loading, bitmaps, failed, gray, framebuffer, made;
  async function load() {
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(`There is no picture ${file}`);
    const whole = await answer.blob();
    return Promise.all(pieces.map(([from, to]) => createImageBitmap(whole, 0, from, wide, to-from, { premultiplyAlpha:'none', colorSpaceConversion:'none' })));
  }
  return {
    picture:() => made,
    jobs:[
      () => {
        loading ??= load().then(all => { bitmaps = all; }, error => { failed = error; });
        if (failed) throw failed;
        if (!bitmaps) return 'again';
        gray = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, gray);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, wide, parts*high);
        readAs(gl, gl.TEXTURE_2D, { small:gl.NEAREST, large:gl.NEAREST });
        made = store.texture();
        gl.bindTexture(gl.TEXTURE_2D, made);
        gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(Math.max(wide, high))), format, wide, high);
        readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR, beyond, slanted:8 });
        framebuffer = store.framebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return undefined;
      },
      ...pieces.map(([from], n) => () => {
        gl.bindTexture(gl.TEXTURE_2D, gray);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, gl.RED, gl.UNSIGNED_BYTE, bitmaps[n]);
        bitmaps[n].close();
      }),
      ...Array.from({ length:strips }, (_, strip) => () => {
        const [from, to] = [strip, strip+1].map(n => Math.round(n*high/strips));
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.viewport(0, 0, wide, high);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, from, wide, to-from);
        gl.useProgram(pass.program);
        tell.numbers(pass, numbers);
        tell.pictures(pass, { gray });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }),
      () => {
        gl.deleteTexture(gray);
        gl.bindTexture(gl.TEXTURE_2D, made);
        gl.generateMipmap(gl.TEXTURE_2D);
      },
    ],
  };
}

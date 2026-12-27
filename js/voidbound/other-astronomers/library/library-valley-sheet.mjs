import { readAs } from './library-valley-passes.mjs';

// The sheet on which the library is drawn. Four samples in every pixel smooth its edges, and what is bright shines a little into what is dark around it, as in every lens.

const head = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
out vec4 color;`;
// A blur along one line, with one look between each two texels.
const reaches = [1.45, 3.4, 5.35, 7.3], shares = [.1964, .1352, .0707, .0282], middle = .1390;
const blurShader = `${head}
uniform sampler2D scene;
uniform vec2 step_;
vec3 both(float at) { return texture(scene,uv+at*step_).rgb+texture(scene,uv-at*step_).rgb; }
void main() { color=vec4(${middle}*texture(scene,uv).rgb+${reaches.map((at, i) => `${shares[i]}*both(${at})`).join('+')},1.); }`;
const finishShader = `${head}
uniform sampler2D scene;
uniform sampler2D shine;
uniform float shines;  // how much of the light around bright things there is
uniform float falls;   // how much darker the picture gets towards its corners
uniform float shown;   // 0 is black
void main() {
  vec2 off=(uv-.5)*vec2(1.,.75);
  vec3 c=texture(scene,uv).rgb+shines*texture(shine,uv).rgb;
  // The eye sees steps in a dark even colour. A trace of unevenness hides them.
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  color=vec4(c*max(0.,1.-falls*dot(off,off))*shown+grain/255.,1.);
}`;

export function createSheet(gl, programs, tell) {
  const blur = programs.ask(blurShader), finish = programs.ask(finishShader);
  // Two sizes stay: the one of the film, and the smaller one for what is out of focus. So the film can go from one to the other without a stop.
  const mostSizes = 2, kept = [];
  let made;

  function letGo({ whole, half, quarters, buffers, sampled }) {
    for (const { picture, framebuffer } of [whole, half, ...quarters]) { gl.deleteTexture(picture); gl.deleteFramebuffer(framebuffer); }
    for (const buffer of buffers) gl.deleteRenderbuffer(buffer);
    gl.deleteFramebuffer(sampled);
  }
  function release() {
    kept.splice(0).forEach(letGo);
    made = undefined;
  }
  /** The sheet of this size, which from now on is the one that has been used last. */
  function choose(width, height) {
    const at = kept.findIndex(one => one.width === width && one.height === height);
    if (at >= 0) kept.push(...kept.splice(at, 1));
    else {
      if (kept.length === mostSizes) letGo(kept.shift());
      kept.push(make(width, height));
    }
    made = kept.at(-1);
  }
  function plain(width, height) {
    const picture = gl.createTexture(), framebuffer = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB10_A2, width, height);
    readAs(gl, gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
    return { picture, framebuffer, size:[width, height] };
  }
  function make(width, height) {
    const parts = [2, 4, 4].map(k => [width, height].map(v => Math.round(v/k)));
    const made = { width, height, sampled:gl.createFramebuffer(), buffers:[], whole:plain(width, height), half:plain(...parts[0]), quarters:[plain(...parts[1]), plain(...parts[2])] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.sampled);
    for (const [format, slot] of [[gl.RGB10_A2, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const buffer = gl.createRenderbuffer();
      made.buffers.push(buffer);
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    return made;
  }
  /** Lays FROM onto TO, smaller if need be. */
  function lay(from, to, size, filter) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.framebuffer);
    gl.blitFramebuffer(0, 0, ...size, 0, 0, ...to.size, gl.COLOR_BUFFER_BIT, filter);
  }
  return {
    /** Everything is drawn on the sheet from now on. */
    begin(width, height) {
      if (made?.width !== width || made.height !== height) choose(width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, made.sampled);
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 1);
      gl.clearDepth(1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    /** Lays the finished sheet on the film. */
    end({ shines = .25, falls = .4, shown = 1 }) {
      const { width, height, sampled, whole, half, quarters } = made;
      lay(sampled, whole, [width, height], gl.NEAREST);
      // Nobody reads the samples again.
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      lay(whole.framebuffer, half, whole.size, gl.LINEAR);
      lay(half.framebuffer, quarters[0], half.size, gl.LINEAR);
      gl.useProgram(blur.program);
      for (const [from, to, step_] of [[quarters[0], quarters[1], [1/quarters[0].size[0], 0]], [quarters[1], quarters[0], [0, 1/quarters[0].size[1]]]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
        gl.viewport(0, 0, ...to.size);
        tell.numbers(blur, { step_ });
        tell.pictures(blur, { scene:from.picture });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.useProgram(finish.program);
      tell.numbers(finish, { shines, falls, shown });
      tell.pictures(finish, { scene:whole.picture, shine:quarters[0].picture });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    release,
  };
}

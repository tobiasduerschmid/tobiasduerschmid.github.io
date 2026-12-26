import { packing } from './cathedral-shaders.mjs';
import { createLedger } from './gl-ledger.mjs';
import { one } from './net-places.mjs';
import { createPortraits, herShader, spot } from './two-skies-probe.mjs';

// The probe before what cathedral.mjs has just left on the canvas, and before that, as its guest, her image in every mirror that sees her. dome-outside.mjs says where she is.

const shader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D probe;
uniform vec2 stands, nearness;
${herShader}
void main() { vec4 her = herAt(probe,uv,stands,nearness); color = vec4(1.-exp(-1.32*her.rgb),her.a); }`;
// In a mirror she is a picture that stands upright before whoever looks, at the place where she is. An eye under the mirrors has photographed her for that.
const imageVertex = `#version 300 es
precision highp float;
uniform mat3 look; uniform vec3 from, at; uniform vec4 lens; uniform vec2 size; uniform float nearest; out vec2 st;
void main() { vec2 q = vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; st = .5+.5*q; vec3 e = (at-from)*look; e.xy += q*size; gl_Position = vec4((lens.x*e.xy+lens.zw*e.z)/vec2(800.,lens.y),e.z-2.*nearest,e.z); }`;
const image = `#version 300 es
precision highp float;
in vec2 st; out vec4 color; uniform sampler2D probe;
${packing}
// A mirror gives back a little less of the red.
void main() { vec4 her = texture(probe,st); vec2 rim = smoothstep(vec2(0.),vec2(.06),st)*smoothstep(vec2(1.),vec2(.94),st); her *= rim.x*rim.y; color = vec4(packed(her.rgb/max(her.a,.02)*vec3(.80,.86,1.))*her.a,her.a); }`;
// How much of the picture's width the photographs of her and of her image have.
const shares = { own:.75, mirrored:.30 }, smallShares = { own:.4, mirrored:.15 };

export function createProbeOver(gl, compile, { small = false } = {}) {
  const share = small ? smallShares : shares, pass = compile(gl, shader), place = name => pass.uniforms[name] ??= gl.getUniformLocation(pass.program, name), roomKept = createLedger(gl);
  const imaged = compile(gl, image, imageVertex), spotOf = name => imaged.uniforms[name] ??= gl.getUniformLocation(imaged.program, name);
  if (!pass || !imaged) throw new Error('Probe unavailable');
  const portraits = createPortraits(gl, compile, { shares:[share.own, share.mirrored] });
  let room;
  /** Sheets for a picture of this size: one with several samples and depth, on which she is photographed, and the same taken together. */
  function setRoom(width, height) {
    if (room?.width === width && room.height === height) return;
    roomKept.release();
    roomKept.keep(() => {
      const [wide, high] = [width, height].map(v => Math.round(v*share.own)), image = gl.createTexture(), frame = gl.createFramebuffer(), dense = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, wide, high);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dense);
      for (const [point, format] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) {
        const buffer = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, small ? 2 : 4, format, wide, high);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
      }
      portraits.furnish(width, dense, { image, frame, width:wide, height:high });
    });
    room = { width, height };
  }
  /** Her image for the mirrors. The photograph shows 1600 units of the picture around her, divided by its nearness. */
  function guest({ eye, look, focal, probe, inShell:at, reach }, { image:sheet, nearness:[closer] }) {
    const far = probe.at.reduce((sum, v, i) => sum+(v-eye[i])*look[2][i], 0)*one, half = far*800/closer/focal;
    return { at, reach, draw(view) {
      // She herself comes later, over everything.
      if (view.cutAway.slice(0, 3).every(v => v === 0) || view.cutAway.reduce((sum, v, i) => sum+v*(at[i] ?? 1), 0) < 0) return;
      gl.useProgram(imaged.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.uniform1i(spotOf('probe'), 0);
      gl.uniformMatrix3fv(spotOf('look'), false, view.look.flat());
      gl.uniform3fv(spotOf('from'), view.eye);
      gl.uniform3fv(spotOf('at'), at);
      gl.uniform4f(spotOf('lens'), view.focal, view.high, ...view.middle);
      gl.uniform2f(spotOf('size'), half, half*9/16);
      gl.uniform1f(spotOf('nearest'), view.nearest);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } };
  }
  return {
    pictures:['hull','alloy','machinery'],
    advance:() => portraits.advance(),
    /** HER is a flight as two-skies-probe.mjs wants it, over mirrors that lie at the height 0, with her place IN_SHELL and her REACH there. If somebody INVITES her she is not drawn but photographed, and what cathedral.mjs wants of a guest is handed over. */
    draw(seconds, textures, { her, invites }) {
      if (!her) return;
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
      setRoom(gl.drawingBufferWidth, gl.drawingBufferHeight);
      const taken = portraits.take(her, textures, her.reach > 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(...view);
      if (invites) { if (her.reach > 0) invites(guest(her, taken.mirrored)); return; }
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(pass.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(place('probe'), 0);
      gl.bindTexture(gl.TEXTURE_2D, taken.own.image);
      gl.uniform2f(place('nearness'), ...taken.own.nearness);
      gl.uniform2f(place('stands'), ...spot(her, 1));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() { roomKept.release(); room = undefined; portraits.forget(); },
  };
}

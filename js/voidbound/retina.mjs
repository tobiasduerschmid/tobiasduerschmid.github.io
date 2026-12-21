import { consoleLight } from './console-light.mjs';

// A small second exposure preserves the thin shutter vanes and the point
// source in Earth's sky when the rest of the view has to be scaled up.
export const sampleLighting = `
uniform sampler2D frame;
uniform sampler2D focus;
uniform vec4 focusRect;

vec4 lighting() {
  vec4 base = texture(frame, uv);
  if (focusRect.z == 0.) return base;
  vec2 pixel = gl_FragCoord.xy - focusRect.xy;
  vec2 offset = pixel / focusRect.zw - .5;
  float radius2 = dot(offset, offset);
  if (radius2 >= .25) return base;
  float weight = 1. - smoothstep(.17, .25, radius2);
  return mix(base, texelFetch(focus, ivec2(pixel), 0), weight);
}`;

// The final pass always runs at display density. Heavy lighting can run in a
// smaller buffer while the authored image, relief and fine edges stay sharp.
export const composite = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 resolution;
uniform sampler2D plate;
uniform sampler2D alloy;
uniform float phase;
uniform float time;
${sampleLighting}
${consoleLight}

void main() {
  vec4 lit = lighting();
  vec2 size = vec2(textureSize(plate, 0));
  vec2 texel = 1. / size;
  vec3 base = texture(plate, uv).rgb;
  vec3 n = texture(plate, uv + vec2(0., texel.y)).rgb;
  vec3 s = texture(plate, uv - vec2(0., texel.y)).rgb;
  vec3 w = texture(plate, uv - vec2(texel.x, 0.)).rgb;
  vec3 e = texture(plate, uv + vec2(texel.x, 0.)).rgb;
  vec3 hi = max(max(n,s), max(e,w));
  vec3 lo = min(min(n,s), min(e,w));
  vec3 detail = base - .25 * (n + s + w + e);
  // Clamp sharpening to local contrast to keep stars, eyelashes and bright rails clean.
  float scale = smoothstep(.47, 1.98, resolution.x / size.x);
  vec3 restore = clamp(detail * (.17 + .63 * scale), -.085 * (hi-lo), .18 * (hi-lo));
  vec2 p = vec2(uv.x, 1.-uv.y);
  // Restore the native-frequency part of the original when only the light pass was downsampled.
  float mip = log2(max(1.,size.x / float(textureSize(frame, 0).x)));
  vec3 residual = clamp(base - textureLod(plate, uv, mip).rgb, -.18, .18);
  vec3 scene = lit.rgb + restore + residual;
  // On the bridge the shader draws through the glazing, leaving the physical set untouched.
  if (phase == 4.) scene = mix(lightDeck(p, base + restore, time), lit.rgb, lit.a);
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5;
  color = vec4(scene + .009 * grain, 1.);
}`;

export function lightingBuffer(gl) {
  const frame = gl.createFramebuffer();
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let width, height;
  return {
    image,
    begin(w, h = w * 9 / 16) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      if (width !== w || height !== h) {
        width = w;
        height = h;
        gl.bindTexture(gl.TEXTURE_2D, image);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Lighting buffer unavailable');
      }
      gl.viewport(0, 0, width, height);
    },
  };
}

// Reuse the software player's crop, expressed from the top of a 1600×900
// frame. Translate the viewport by whole pixels so rays and texture
// derivatives match a full-size draw. The framebuffer clips the rest.
export function exposeCrop(gl, buffer, crop, resolution) {
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const scale = width / 1600;
  const x = Math.round(crop.x * scale);
  const y = height - Math.round((crop.y + crop.height) * scale);
  const w = Math.round(crop.width * scale), h = Math.round(crop.height * scale);
  buffer.begin(w, h);
  gl.viewport(-x, -y, width, height);
  gl.uniform2f(resolution, width, height);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return [x, y, w, h];
}

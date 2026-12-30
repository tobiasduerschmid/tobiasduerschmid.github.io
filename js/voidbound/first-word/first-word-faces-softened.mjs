// Puts a face out of focus on its own graphics card, right after it has been drawn. A CSS filter does the same, but in Firefox it costs 20 milliseconds for a large face, and this costs next to nothing.
const vertex = `#version 300 es
out vec2 uv;
void main() { uv=vec2(gl_VertexID%2,gl_VertexID/2); gl_Position=vec4(uv*2.-1.,0.,1.); }`;
// A blur along one line. Between two texels the card mixes them itself, so six looks to each side reach twelve texels far. LOW is where the drawn part of the face ends: what lies below it is from an earlier picture.
const looks = 6, blurShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D picture;
uniform vec2 used;       // so much of the texture belongs to the face
uniform vec2 step_;      // one texel along the line
uniform float low;
uniform float middle;
uniform vec2 pairs[${looks}]; // how far away each look is, and how much it counts
vec4 look(vec2 at) { return texture(picture,vec2(at.x,max(at.y,low))); }
void main() {
  vec2 at=uv*used;
  color=middle*look(at)${Array.from({ length:looks }, (_, i) => `+pairs[${i}].y*(look(at+pairs[${i}].x*step_)+look(at-pairs[${i}].x*step_))`).join('')};
}`;
const levels = 5, roomFor = 512, cards = new WeakMap();

function program(gl) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, blurShader]]) { const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(made, shader); gl.deleteShader(shader); }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
  return { made, at:Object.fromEntries(['picture', 'used', 'step_', 'low', 'middle', 'pairs'].map(name => [name, gl.getUniformLocation(made, name)])) };
}
function sheetOf(gl, wide) {
  const picture = gl.createTexture(), framebuffer = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, picture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, wide, wide);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
  return { picture, framebuffer, wide };
}
/** What this needs on a card: the program, and for each halving of the face two sheets. They are made for faces of up to so many pixels, in large steps, because a face changes its size all the time. */
function toolsFor(gl, wide) {
  const known = cards.get(gl), most = roomFor*Math.ceil(wide/roomFor);
  if (known?.most >= most) return known;
  known?.sheets.flat().forEach(({ picture, framebuffer }) => { gl.deleteTexture(picture); gl.deleteFramebuffer(framebuffer); });
  const tools = { most, program:known?.program ?? program(gl), empty:known?.empty ?? gl.createVertexArray(), sheets:Array.from({ length:levels }, (_, k) => [0, 1].map(() => sheetOf(gl, most>>k+1))) };
  cards.set(gl, tools);
  return tools;
}
/** The looks for a soft hill that is SIGMA texels wide: how much the middle counts, and [how far, how much] for each pair of texels. */
function hill(sigma) {
  const weight = i => Math.exp(-i*i/(2*sigma*sigma)), all = 1+2*Array.from({ length:2*looks }, (_, i) => weight(i+1)).reduce((a, b) => a+b);
  return { middle:1/all, pairs:Array.from({ length:looks }, (_, n) => { const [a, b] = [2*n+1, 2*n+2].map(weight); return [2*n+1+b/(a+b || 1), (a+b)/all]; }).flat() };
}
/** Lets the upper SHARE of the FACE on its canvas get out of focus. SIGMA is how wide the hill is that becomes of a point, in pixels of the canvas. */
export function soften(face, share, sigma) {
  const gl = face.getContext('webgl2'), { width } = face, before = { program:gl.getParameter(gl.CURRENT_PROGRAM), unit:gl.getParameter(gl.ACTIVE_TEXTURE), array:gl.getParameter(gl.VERTEX_ARRAY_BINDING), viewport:gl.getParameter(gl.VIEWPORT) };
  const abilities = [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST].map(ability => [ability, gl.isEnabled(ability)]);
  gl.activeTexture(gl.TEXTURE0);
  const bound = gl.getParameter(gl.TEXTURE_BINDING_2D), sampler = gl.getParameter(gl.SAMPLER_BINDING);
  gl.bindSampler(0, null);
  const { program:{ made, at }, empty, sheets } = toolsFor(gl, width);
  for (const [ability] of abilities) gl.disable(ability);
  // The face is halved until the hill is only a few texels wide.
  let level = 0;
  while (level < levels-1 && sigma/2**(level+1) > 3.6) level++;
  for (let k = 0, from = null; k <= level; k++) {
    const to = sheets[k][0], [large, less] = [width>>k, width>>k+1];
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.framebuffer);
    gl.blitFramebuffer(0, 0, large, large, 0, 0, less, less, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    from = to.framebuffer;
  }
  // Halving and drawing it large again have made it a little softer already.
  const step = 2**(level+1), wide = width>>level+1, { middle, pairs } = hill(Math.sqrt(Math.max(.2, (sigma/step)**2-.25))), room = sheets[level][0].wide, used = wide/room, low = (1-share)*used+.5/room;
  gl.useProgram(made);
  gl.bindVertexArray(empty);
  gl.uniform1i(at.picture, 0);
  gl.uniform2f(at.used, used, used);
  gl.uniform1f(at.low, low);
  const pass = (from, to, size, along, look, all) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, 0, size, size);
    gl.bindTexture(gl.TEXTURE_2D, from.picture);
    gl.uniform2f(at.step_, ...along);
    gl.uniform1f(at.middle, look);
    gl.uniform2fv(at.pairs, all);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const [one, two] = sheets[level];
  pass(one, two.framebuffer, wide, [1/room, 0], middle, pairs);
  pass(two, one.framebuffer, wide, [0, 1/room], middle, pairs);
  pass(one, null, width, [0, 0], 1, new Array(2*looks).fill(0));
  for (const [ability, on] of abilities) on ? gl.enable(ability) : gl.disable(ability);
  gl.bindTexture(gl.TEXTURE_2D, bound);
  gl.bindSampler(0, sampler);
  gl.activeTexture(before.unit);
  gl.bindVertexArray(before.array);
  gl.useProgram(before.program);
  gl.viewport(...before.viewport);
}

import { stickers } from './buoy-parts.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { write } from './handwriting.mjs';
import { noiseShader } from './night-noise.mjs';

// What the surfaces of the survey buoy are made of: the folds of her foil and the grain of
// her paint and metal, which the graphics card draws once, and everything that is written on her.

const full = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.); }`;
const bakeSize = 1024;
const bake = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform bool creased;
${noiseShader}
// All of these repeat after CELLS, so that the picture has no seam.
vec2 dice(ivec2 cell, int cells, int seed) { return chance(((cell%cells)+cells)%cells+seed*131); }
float soft(vec2 p, ivec2 cells, int seed) {
  p *= vec2(cells);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p), u = f*f*(3.-2.*f);
  ivec2 a = i%cells, b = (i+1)%cells;
  return mix(mix(chance(a+seed*131).x,chance(ivec2(b.x,a.y)+seed*131).x,u.x),mix(chance(ivec2(a.x,b.y)+seed*131).x,chance(b+seed*131).x,u.x),u.y);
}
// Flat triangles between corners of random height, which is how a stiff film folds.
float folded(vec2 p, int cells, int seed) {
  p *= float(cells);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  bool other = dice(i,cells,seed+7).y > .5;
  float a = dice(i,cells,seed).x, b = dice(i+ivec2(1,0),cells,seed).x, c = dice(i+ivec2(0,1),cells,seed).x, d = dice(i+1,cells,seed).x;
  if (other) return f.x > f.y ? a+(b-a)*f.x+(d-b)*f.y : a+(d-c)*f.x+(c-a)*f.y;
  return f.x+f.y < 1. ? a+(b-a)*f.x+(c-a)*f.y : d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);
}
float foil(vec2 p) {
  // The folds do not run in straight rows.
  p += .055*(vec2(soft(p,ivec2(5),1),soft(p,ivec2(5),2))-.5)+.016*(vec2(soft(p,ivec2(17),3),soft(p,ivec2(17),4))-.5);
  float calm = soft(p,ivec2(4),9);
  // Between the folds the film stays a little round.
  return .034*folded(p,7,11)+.040*soft(p,ivec2(8),15)+.017*folded(p.yx+.31,13,12)+.014*soft(p,ivec2(19),16)
    +(.004+.010*calm)*folded(p,29,13)+.0032*calm*folded(p.yx,61,14);
}
// Thin straight scratches, a few in each cell, all of them short.
float scratches(vec2 p, int cells, int seed) {
  p *= float(cells);
  float sum = 0.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    ivec2 i = ivec2(floor(p))+ivec2(x,y);
    vec2 h = dice(i,cells,seed), g = dice(i,cells,seed+1);
    vec2 off = p-vec2(i)-h;
    float a = 6.2831853*g.x*.5+.4, along = dot(off,vec2(cos(a),sin(a))), across = dot(off,vec2(-sin(a),cos(a)))+.10*along*along;
    float line = exp2(-pow(across*${bakeSize}./float(cells),2.)*.8);
    sum += line*smoothstep(.55*g.y+.1,.05,abs(along))*step(.68,g.y);
  }
  return min(1.,sum);
}
void main() {
  vec2 p = gl_FragCoord.xy/${bakeSize}.;
  if (creased) {
    float step = .75/${bakeSize}.;
    vec2 steep = vec2(foil(p+vec2(step,0.))-foil(p-vec2(step,0.)),foil(p+vec2(0.,step))-foil(p-vec2(0.,step)))/(2.*step);
    color = vec4(.5+.5*steep,clamp(foil(p)*8.,0.,1.),dot(steep,steep));
  } else {
    float streak = .48*soft(p,ivec2(5,512),21)+.34*soft(p,ivec2(9,256),22)+.13*soft(p,ivec2(4,97),23)+.05*soft(p,ivec2(3,31),24);
    float smudge = 0., weight = .5;
    for (int i=0;i<5;i++) { smudge += weight*soft(p,ivec2(4<<i),31+i); weight *= .55; }
    float speck = .55*soft(p,ivec2(160),41)+.45*soft(p,ivec2(83),42);
    color = vec4(.5+1.5*(streak-.5),clamp(.5+1.7*(smudge/.97-.5),0.,1.),max(scratches(p,9,51),.6*scratches(p.yx+.2,15,61)),speck);
  }
}`;

function emptyTexture(gl, repeat) {
  const image = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (!repeat) for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, way, gl.CLAMP_TO_EDGE);
  return image;
}

/** Gives a function that draws one of the two grains: the folds of foil, or if not CREASED the traces on paint and metal. */
export function grains(gl, compile) {
  const pass = compile(gl, bake, full);
  if (!pass) throw new Error('Finish of the buoy unavailable');
  return creased => {
    const image = emptyTexture(gl, true), buffer = gl.createFramebuffer();
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(bakeSize)+1, gl.RGBA8, bakeSize, bakeSize);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    gl.viewport(0, 0, bakeSize, bakeSize);
    gl.useProgram(pass.program);
    gl.uniform1i(pass.uniforms.creased ??= gl.getUniformLocation(pass.program, 'creased'), creased ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(buffer);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.generateMipmap(gl.TEXTURE_2D);
    // The streaks stay sharp where they lie aslant. Foil needs no such care.
    const sharp = !creased && gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 2);
    return image;
  };
}

function painted(gl, canvas, inner, format) {
  const image = emptyTexture(gl, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, inner, format, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  return image;
}
function paper(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  return ctx;
}
const family = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

/** The size of the picture with all the letters, and where its rows begin, how tall and how wide they are. */
export const inkSize = [2048,1024];
export const inkRows = { names:[0,246,2048], note:[246,328,1640], opticalRing:[576,52,2048], heatRing:[630,52,2048], stickers:[688,336,1008] };

/** Everything that is written on her, white on black. */
export function inkTexture(gl) {
  // In the close-up one turn around a lens can exceed 4,000 pixels.
  // Keep the artwork and its UV layout identical at both resolutions.
  const scale = hasFilmDetail(gl) && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 2*inkSize[0] ? 2 : 1;
  const ctx = paper(...inkSize.map(size => size*scale)), { names, note, opticalRing, heatRing, stickers:grid } = inkRows;
  ctx.scale(scale,scale);
  ctx.fillRect(0, 0, ...inkSize);
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.font = `700 168px ${family}`;
  for (const [i, name] of ['OPTICAL', 'HEAT'].entries()) {
    ctx.save();
    ctx.translate(512+1024*i, names[1]/2+8);
    ctx.scale(1.3, 1);
    ctx.fillText(name, 0, 0, 620);
    ctx.restore();
  }
  // Mara hopes that somebody will open it.
  write(ctx, 'say hello for us! – Mara', 54, note[0]+212, 1522);
  ctx.font = `600 40px ${family}`;
  for (const [[top, tall], text] of [
    [opticalRing, 'SURVEY PROBE 1  ·  OPTICAL CAMERA  ·  400 – 700 nm  ·  f/1.8  ·  No 0417'],
    [heatRing, 'SURVEY PROBE 1  ·  HEAT CAMERA  ·  8 – 14 µm  ·  f/1.2  ·  GERMANIUM  ·  No 0418'],
  ]) {
    ctx.letterSpacing = '5px';
    ctx.fillText(text, 1024, top+tall/2+2, 1700);
    // Marks for whoever sets the focus.
    for (let i=0; i<=40; i++) if (Math.abs(i-20) > 17) ctx.fillRect(1024+(i-20)*51, top+8, 3, tall-16);
    ctx.letterSpacing = '0px';
  }
  const cell = grid[2]/6;
  function sticker(name, draw) {
    const [column, row, columns, rows] = stickers[name], width = columns*cell, height = rows*cell/2;
    ctx.save();
    ctx.translate(column*cell+width/2, grid[0]+row*cell/2+height/2);
    ctx.lineWidth = 4;
    ctx.strokeRect(6-width/2, 6-height/2, width-12, height-12);
    draw(width, height);
    ctx.restore();
  }
  const lines = (...rows) => (width, height) => rows.forEach(([text, size], i) => {
    ctx.font = `700 ${size}px ${family}`;
    ctx.fillText(text, 0, (i-(rows.length-1)/2)*height*.8/rows.length+2, width-34);
  });
  sticker('cover', lines(['LENS COVER', 56], ['KEEP HANDS AND TOOLS CLEAR', 30], ['OPENS TOWARDS THE DECK', 30]));
  sticker('serial', lines(['SURVEY PROBE 1', 50], ['MASS 412 kg    SERIAL 0417', 32], ['MADE ON BOARD', 32]));
  sticker('nozzle', lines(['CAUTION – HOT', 50]));
  sticker('grapple', lines(['HOLD HERE ONLY', 46]));
  for (const name of ['j1', 'j2', 'j3']) sticker(name, lines([name.toUpperCase(), 54]));
  sticker('star', lines(['STAR', 26], ['TRACKER', 26]));
  return painted(gl, ctx.canvas, gl.R8, gl.RED);
}

/** The leaf with the name of the buoy and a paper bird like the one on the captain's desk. */
export function leafTexture(gl) {
  const ctx = paper(1024, 1638);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1024, 1638);
  ctx.fillStyle = '#e06a1c';
  ctx.fillRect(0, 1010, 1024, 92);
  ctx.fillStyle = '#23262d';
  ctx.fillRect(0, 1118, 1024, 16);
  ctx.font = `700 196px ${family}`;
  ctx.fillText('SURVEY', 512, 1252, 860);
  ctx.font = `700 150px ${family}`;
  ctx.fillText('PROBE 1', 512, 1428, 860);
  // The folds of the bird, each a shade of its own.
  for (const [shade, ...fold] of [
    ['#23262d', [512,640],[180,330],[430,520]], ['#4a4f5b', [512,640],[430,520],[505,250]],
    ['#23262d', [512,640],[505,250],[600,500]], ['#6b7180', [512,640],[600,500],[870,360]],
    ['#4a4f5b', [512,640],[870,360],[640,640]], ['#23262d', [512,640],[640,640],[560,800]],
    ['#e06a1c', [870,360],[935,392],[846,404]],
  ]) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    for (const [x, y] of fold) ctx.lineTo(x, y);
    ctx.fill();
  }
  return painted(gl, ctx.canvas, gl.RGBA, gl.RGBA);
}

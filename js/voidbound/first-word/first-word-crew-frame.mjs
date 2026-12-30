// The window of the bridge: its deep frame, the two struts, the console below it, and the glass. A path tracer has calculated them (window.py) from one place, each light as a picture of its own. Here these pictures lie on
// the same shapes in space, so that the frame has real depth while the camera moves, and the film can turn each light up and down. Places are [to the right, down, away] as in first-word-crew-shelves.mjs.
import { layout } from '../film-stage.mjs';
import { mix } from './first-word-crew-moves.mjs';

/** How far away the glass is from where the camera stands inside. */
export const glassAt = 2.2;
// Which part of the view each calculated picture shows, as tangents: left, up, right, down. And the opening for the glass, 1690 x 578 like the one of the painted bridge. Both are the same in window.py.
const regions = { frame:[-.92, -.52, 1.68, .52], strut:[-.80, -.42, -.52, .42], console:[-.92, .28, 1.68, .52] }, unit = 1.22*.9*(glassAt-.75)/578;
const opening = 'M-9,350 L36,172 Q46,128 86,112 L170,72 Q206,40 262,34 Q836,8 1410,34 Q1466,40 1502,72 L1586,112 Q1626,128 1636,172 L1681,350 L1681,440 L1652,520 Q1642,552 1600,556 Q836,606 72,556 Q30,552 20,520 L-9,440 Z';
const address = name => new URL(`../../../assets/voidbound/film/first-word-window-${name}.webp`, import.meta.url).href;
const pictures = Object.fromEntries(['frame-blue', 'frame-gold', 'frame-lamps', 'strut-blue', 'strut-gold', 'console-blue', 'console-gold', 'console-lamps', 'pane-room', 'pane-scratches'].map(name => [name, address(name)]));

// --- The shapes ----------------------------------------------------------------------------------------------------------------------
/** The moulding around the glass: how far out of the opening, and how far before the glass. It begins and ends a little beyond what is there, so that a soft edge has room. */
const moulding = [[-.05, 0], [-.016, 0], [.002, .022], [.016, .028], [.050, .030], [.052, .004], [.060, .090], [.083, .152], [.128, .186], [.146, .206], [.160, .190], [.30, .188], [2.4, .16]];
/** Triangles between neighbouring lines of places. ROUND joins the end of each line with its beginning. */
function woven(lines, round) {
  const made = [];
  for (let n = 1; n < lines.length; n++) for (let i = round ? 0 : 1; i < lines[n].length; i++) {
    const j = (i || lines[n].length)-1, [a, b, c, d] = [lines[n-1][j], lines[n-1][i], lines[n][j], lines[n][i]];
    made.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  return made;
}
function mouldingAround() {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'), many = 150;
  path.setAttribute('d', opening);
  // Asking the path for a place takes long, so each of them is asked for only once.
  const long = path.getTotalLength(), places = Array.from({ length:many }, (_, i) => { const { x, y } = path.getPointAtLength(long*i/many); return [(x-836)*unit, (y-308)*unit]; }), at = i => places[(i+many)%many];
  return woven(moulding.map(([out, before]) => Array.from({ length:many }, (_, i) => {
    const [x, y] = at(i), [ax, ay] = at(i-1), [bx, by] = at(i+1), step = Math.hypot(bx-ax, by-ay);
    return [x+(by-ay)/step*out, y-(bx-ax)/step*out, glassAt-before];
  })), true);
}
/** The two struts lean a little. Of each one sees the front, and the side that looks to the middle of the window. */
const struts = [-1, 1].flatMap(side => woven([[-.09, .115], [.037, .115], [.052, .01], [.10, 0]].map(([inward, before]) => [[544, -.86], [518, .80]].map(([lean, down]) => [side*(lean*unit-inward), down, glassAt-before]))));
/** From behind the rail over the hood and down the bank with the switches. */
const console_ = woven([[.54, 1.90], [.66, 1.90], [.67, 1.82], [.69, 1.845], [.880, 1.735], [1.2, 1.55]].map(([down, away]) => [[-3, down, away], [4, down, away]]));
/** A plane as far AWAY as the glass, or as what one sees in it: the glass mirrors the room as far behind it as the room lies before it. */
const plane = away => woven([-5, 7].map(x => [[x, -2.5, away], [x, 2.5, away]])), mirrored = 4.4;

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 place;
uniform vec3 camera;
out vec3 from; // the way to it from where the pictures were calculated
out float away;
void main() {
  vec3 seen=place-camera;
  from=place; away=seen.z;
  gl_Position=vec4(seen.x/${layout.width/2000},-seen.y/${layout.height/2000},0.,seen.z);
}`;
const lens = `
uniform vec3 lens;   // at which distance the lens is sharp, how far it is open, and how many units of the layout a pixel is wide
uniform vec4 region; // which part of the view the picture shows: left, down, and how far to the right and up
in vec3 from;
in float away;
out vec4 color;
vec2 inPicture(vec3 place) { return (place.xy/place.z-region.xy)/region.zw; }
float blurred() { return min(46.,lens.y*abs(1./max(.2,away)-1./lens.x)); }
// The film: bright light runs into white slowly.
vec3 onFilm(vec3 x) { x=x*1.4; x=x*(1.+x/9.)/(1.+x); return mix(12.92*x,1.055*pow(max(x,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,x)); }
vec3 light(vec4 kept) { vec3 p=kept.rgb*kept.rgb; return p/(1.-min(p,.996)); }`;
const solidShader = `#version 300 es
precision highp float;
uniform sampler2D blue, gold, lamps;
uniform vec3 shines; // how strong each of the three lights is
uniform float mirrored; // 1 where the picture only shows the left one of two
${lens}
vec4 lit(vec2 at,float level) {
  vec4 b=textureLod(blue,at,level);
  return vec4((light(b)*shines.x+light(textureLod(gold,at,level))*shines.y+light(textureLod(lamps,at,level))*shines.z)*b.a,b.a);
}
void main() {
  vec2 at=inPicture(vec3(mirrored > .5 ? -abs(from.x) : from.x,from.yz));
  float wide=blurred()/lens.z, level=log2(max(length(dFdx(at)*vec2(textureSize(blue,0))),.01)*max(.8,1.1*wide));
  vec2 x=dFdx(at)*wide, y=dFdy(at)*wide;
  // The disc of the lens at twelve places, the inner ones first.
  vec4 seen=lit(at+.29*x,level)+lit(at-.14*x+.25*y,level)+lit(at-.14*x-.25*y,level)
    +lit(at+.42*x+.45*y,level)+lit(at-.58*x+.18*y,level)+lit(at+.10*x-.62*y,level)
    +lit(at+.88*x-.22*y,level)+lit(at+.34*x+.86*y,level)+lit(at-.42*x+.80*y,level)+lit(at-.92*x-.14*y,level)+lit(at-.50*x-.76*y,level)+lit(at+.50*x-.78*y,level);
  color=vec4(onFilm(seen.rgb/max(seen.a,1e-4))*seen.a,seen.a)/12.;
}`;
const paneShader = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform vec3 shines;  // the colour of what one sees in the glass
uniform float scratches; // 1 for the scratches on it, 0 for what it mirrors
${lens}
vec3 at_(vec2 at,float level) { return light(textureLod(picture,at,level)); }
void main() {
  vec2 at=inPicture(from);
  // The scratches lie on the glass itself.
  if (scratches > .5) at=from.xy/vec2(4.8,-1.7)+.5;
  // The eye finds the glass by its scratches, so they stay finer than the lens would leave them.
  float wide=blurred()/lens.z*mix(1.,.25,scratches), level=log2(max(length(dFdx(at)*vec2(textureSize(picture,0))),.01)*max(.8,1.5*wide));
  vec2 x=dFdx(at)*wide, y=dFdy(at)*wide;
  vec3 seen=at_(at+.29*x,level)+at_(at-.14*x+.25*y,level)+at_(at-.14*x-.25*y,level)+at_(at+.85*x+.20*y,level)+at_(at+.25*x+.84*y,level)+at_(at-.70*x+.52*y,level)+at_(at-.68*x-.55*y,level)+at_(at+.27*x-.83*y,level);
  color=vec4(onFilm(seen*.125*shines),0.);
}`;

export function createWindowFrame(gl, compile) {
  const solid = compile(gl, solidShader, vertex), pane = compile(gl, paneShader, vertex), passes = [solid, pane], places = new Map(), shapes = new Map(), asked = passes.filter(({ settled }) => settled);
  let linked = !asked.length;
  Promise.all(asked.map(({ settled }) => settled)).then(() => { linked = true; });
  const place = (pass, name) => { const key = `${passes.indexOf(pass)} ${name}`; if (!places.has(key)) places.set(key, gl.getUniformLocation(pass.program, name)); return places.get(key); };
  function keep(name, corners) {
    const array = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    shapes.set(name, { array, buffer, many:corners.length/3 });
  }
  const steps = [() => keep('moulding', mouldingAround()), () => { keep('struts', struts); keep('console', console_); keep('mirrored', plane(mirrored)); keep('glass', plane(glassAt)); }];
  function draw(pass, shape, textures, { camera, sharp, wide }, shines, more = {}, [left, up, right, down] = regions.frame) {
    gl.useProgram(pass.program);
    Object.entries(textures).forEach(([name, texture], n) => {
      gl.activeTexture(gl.TEXTURE0+n);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(place(pass, name), n);
    });
    gl.uniform3f(place(pass, 'camera'), ...camera);
    gl.uniform3f(place(pass, 'lens'), sharp, wide, layout.width/gl.getParameter(gl.VIEWPORT)[2]);
    gl.uniform3f(place(pass, 'shines'), ...shines);
    gl.uniform4f(place(pass, 'region'), left, down, right-left, up-down);
    for (const [name, value] of Object.entries(more)) gl.uniform1f(place(pass, name), value);
    const { array, many } = shapes.get(shape);
    gl.bindVertexArray(array);
    gl.drawArrays(gl.TRIANGLES, 0, many);
    gl.bindVertexArray(null);
    Object.keys(textures).forEach((_, n) => { gl.activeTexture(gl.TEXTURE0+n); gl.bindTexture(gl.TEXTURE_2D, null); });
    gl.activeTexture(gl.TEXTURE0);
  }
  return {
    pictures:Object.values(pictures),
    advance:() => { if (!linked) return false; steps.shift()?.(); return !steps.length; },
    /** Lays the window over what is on the sheet. CAMERA, SHARP and WIDE as in first-word-crew-shelves.mjs; BLUE, GOLD and LAMPS say how strong each light is, GLASS how much one sees of the pane itself, and SCRATCHED what colour shines in the scratches. */
    draw(seconds, textures, { camera, sharp, wide, blue = 1, gold = 0, lamps = 1, glass = 1, scratched }) {
      const moment = { camera, sharp, wide }, of = name => textures.get(pictures[name]), solidOf = (thing, lampsOn = lamps) => [{ blue:of(`${thing}-blue`), gold:of(`${thing}-gold`), lamps:of(`${lampsOn ? thing : 'frame'}-lamps`) }, moment, [blue, gold, lampsOn], { mirrored:thing === 'strut' ? 1 : 0 }, regions[thing]];
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // What the glass mirrors: the lamps behind us are warm, and the two at the window are only seen in the blue from outside.
      if (glass > 0) {
        draw(pane, 'mirrored', { picture:of('pane-room') }, moment, [lamps, mix(.7*lamps, lamps, blue), blue].map(v => glass*v), { scratches:0 });
        draw(pane, 'glass', { picture:of('pane-scratches') }, moment, scratched.map(v => glass*v), { scratches:1 });
      }
      draw(solid, 'moulding', ...solidOf('frame'));
      // The small lamps of the console do not reach the struts.
      draw(solid, 'struts', ...solidOf('strut', 0));
      draw(solid, 'console', ...solidOf('console'));
      gl.disable(gl.BLEND);
    },
    release() {
      for (const { program } of passes) gl.deleteProgram(program);
      for (const { array, buffer } of shapes.values()) { gl.deleteVertexArray(array); gl.deleteBuffer(buffer); }
    },
  };
}

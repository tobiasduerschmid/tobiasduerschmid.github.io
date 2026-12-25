import { nurbs } from './nurbs.mjs';
import { bridgeSun } from './scene-sun.mjs';
import { inShot, lastChord } from './clip-clock.mjs';

// The window of the bridge is also its main screen. At the end of the first clip it shows the
// survey buoy on its way: the course that it has flown past the ringed world, itself inside a
// bracket, and the planned course to the star. Places are in the picture of 1600 by 900, with
// y up. The chair and the consoles stand in front of it.

const shot = 'before-dawn';
// The whole course is one curve, see nurbs.mjs, and it is the flight that the film has just shown, as
// one sees it from the bridge: up from the ship, across the dark face of the ringed world, out over
// the right side of its ring, and then ever straighter to her place beside the star,
// left of its shell with room for her name.
/** The course on the screen, from 0 at the ship to TOTAL beside the star. */
export const course = nurbs([0, .8, 1.6, 2.4, 3.2, 4], [[1,689,150], [1,664,195], [1,621,282], [1,574,398], [1,548,526], [1,576,642], [1,646,699], [1,725,722], [1,789,728], [1,824,729]]);
// Where the film leaves her: beside the ringed world, over its ring.
const leaves = 3.55, total = 4, goal = course(total);
const mix = (a, b, t) => a+t*(b-a), clamp = x => Math.max(0, Math.min(1, x));
const smooth = (from, to, x) => { const t = clamp((x-from)/(to-from)); return t*t*(3-2*t); };
// A part of the course, by the share of its length.
function stretch(from, to) {
  const spots = Array.from({ length:97 }, (_, i) => course(from+(to-from)*i/96)), passed = [0];
  for (let i=1; i<97; i++) passed.push(passed[i-1]+Math.hypot(...spots[i].map((v, k) => v-spots[i-1][k])));
  return share => {
    const far = clamp(share)*passed[96], i = Math.max(1, passed.findIndex(length => length >= far)), part = (far-passed[i-1])/(passed[i]-passed[i-1]);
    return spots[i].map((v, k) => mix(spots[i-1][k], v, part));
  };
}
const flown = stretch(0, leaves), planned = stretch(leaves, total);
// From her place on to the shell of the star, in the direction in which the course ends.
const shell = [889, 724];
const onward = share => { const t = share*share; return [mix(goal[0], shell[0], share), mix(goal[1], shell[1], t)]; };

// With the last chord the way lights up from the ringed world past her to the star.
const reaches = [inShot(shot, lastChord), inShot(shot, lastChord)+1.5];
/** Which share of her course the buoy has flown. She is at its end as the star answers. */
export function flownShare(seconds) {
  const t = clamp((seconds-1.2)/(reaches[1]-1.2));
  // She slows down only at the end.
  return t < .7 ? t/.85 : 1-(1-t)**2/.51;
}
/** Where the buoy is on the screen, so many seconds into the scene. */
export const buoyOnScreen = seconds => planned(flownShare(seconds));

/** How long it takes until she is where she stays. */
export const arrives = 6;
/**
 * What the window of the bridge shows of her SINCE seconds after the film: she stays at the end of
 * her course, left of the star, BELOW the title of the mission, where the picture is free. Without a film before it she is there already.
 */
export function onStation(since = Infinity, below = Infinity) {
  const t = clamp(since/arrives);
  const clock = Number.isFinite(since) ? since : performance.now()/1000, beating = clock%1.2;
  const [x, y] = goal, still = smooth(0, 1, t);
  const beat = Math.exp(-beating/.09)+.7*Math.exp(-((beating+1.03)%1.2)/.09);
  // Only where the title reaches this far down she keeps lower, and her course leads there with her.
  const lowered = still*Math.min(0, below-19-y);
  const at = [x, y+lowered];
  return { at, beat, framing:[bridgeSun[0]/1600,bridgeSun[1]/900,1], beacon:[at[0]/1600,at[1]/900,.34+.5*beat],
    seconds:clock, lowered, trail:1-smooth(arrives-1, arrives+1, since) };
}

const steps = 96, points = 2*(steps+1);

const lineVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 spot; // place and the way aside
layout(location=1) in vec2 way;  // side of the line, and length so far
uniform vec3 framing;
uniform float halfWide;
uniform float lowered; // how much lower her place lies
out vec2 at;
out float side, far;
void main() {
  // The whole curve gets flatter, so that it still rises all the way to her.
  float high = clamp((spot.y-400.)/${(goal[1]-400).toFixed(1)},0.,1.);
  vec2 p = (spot.xy+spot.zw*halfWide+vec2(0.,lowered*high*high))/vec2(1600.,900.);
  at = p; side = way.x; far = way.y;
  vec2 seen = framing.xy+(p-framing.xy)/framing.z;
  gl_Position = vec4(2.*seen-1.,0.,1.);
}`;
const common = `#version 300 es
precision highp float;
uniform sampler2D glass;
in vec2 at;
out vec4 color;
float behind() { return smoothstep(.4,.6,textureLod(glass,at,0.).a); }`;
const lineLook = `${common}
in float side, far;
uniform float time, light, drawn, dashed, halfWide, lit, gone; // GONE: how much of it she has flown
void main() {
  // A fine line with a soft glow around it.
  // A dash has round ends, and its glow goes around them.
  bool ahead = dashed > .5 && far > gone;
  float beyond = ahead ? max(0.,abs(fract((far-7.*time)/15.)-.5)*15.-2.4) : 0.;
  float d = length(vec2(side*halfWide,beyond)), edge = smoothstep(1.,.5,abs(side));
  float line = exp2(-d*d/.55)+.20*edge*exp2(-d/1.9);
  float tip = 1.-smoothstep(drawn-6.,drawn,far);
  float dash = ahead ? 1. : .55;
  float gold = smoothstep(lit+4.,lit-4.,far), front = lit > 0. ? exp2(-abs(far-lit)/9.) : 0.;
  vec3 ink = mix(vec3(.34,.92,1.),vec3(1.5,1.12,.56),gold)*(1.+1.4*front);
  color = vec4(ink*line*tip*dash*light*behind(),0.);
}`;
const markVertex = `#version 300 es
precision highp float;
uniform vec4 box;     // middle and half the size
uniform vec3 framing;
out vec2 at, on;
void main() {
  on = 2.*vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1))-1.;
  vec2 p = (box.xy+on*box.zw)/vec2(1600.,900.);
  at = p;
  gl_Position = vec4(2.*(framing.xy+(p-framing.xy)/framing.z)-1.,0.,1.);
}`;
const markLook = `${common}
in vec2 on;
uniform vec4 box;
uniform float light, beat, size, kind; // kind: 0 the buoy, 1 the end of the course, 2 the name, 3 the answer of the star
uniform sampler2D letters;
float block(vec2 p, vec2 size) { vec2 d = abs(p)-size; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float fill(float d) { return clamp(.5-d/fwidth(d),0.,1.); }
void main() {
  vec2 p = on*box.zw/(kind < .5 ? 1.5*size : 1.);
  vec3 ink = vec3(0.);
  if (kind > 2.5) {
    float r = length(p);
    ink = vec3(1.5,1.05,.5)*(1.1*exp2(-r*r/14.)+.42*exp2(-r/7.))*smoothstep(1.,.6,r/60.);
  } else if (kind > 1.5) ink = vec3(.62,.96,1.)*texture(letters,vec2(.5+.5*on.x,.5-.5*on.y)).r;
  else if (kind > .5) {
    float r = length(p);
    ink = vec3(1.,.78,.40)*(fill(abs(r-9.)-.7)+fill(r-1.6)+.12*exp2(-abs(r-9.)/2.));
  } else {
    // Her body between two solar wings, and four corners around her.
    vec2 q = mat2(.985,-.174,.174,.985)*p;
    float wings = block(vec2(abs(q.x)-6.6,q.y),vec2(3.9,1.9)), ribs = abs(fract((abs(q.x)-2.7)/2.6)-.5);
    float body = min(block(q,vec2(1.7,2.7)),block(q,vec2(3.,.35)));
    ink = vec3(.72,.95,1.)*fill(wings)*(.45+.5*smoothstep(.0,.12,.5-ribs))+vec3(1.)*fill(body);
    float corner = max(abs(block(p,vec2(17.,11.)))-.6,-min(abs(p.x)-11.,abs(p.y)-6.));
    ink += vec3(.34,.92,1.)*fill(corner);
    // Her light answers, as in the radio.
    ink += vec3(.62,.86,1.)*beat*(.9*exp2(-dot(p,p)/5.)+.16*exp2(-length(p)/5.));
  }
  color = vec4(ink*light*behind(),0.);
}`;

function strip(course) {
  const out = [];
  let far = 0, last;
  for (let i=0; i<=steps; i++) {
    const p = course(i/steps), q = course(Math.min(1, i/steps+.01)), r = course(Math.max(0, i/steps-.01));
    const long = Math.hypot(q[0]-r[0], q[1]-r[1]), aside = [(r[1]-q[1])/long, (q[0]-r[0])/long];
    if (last) far += Math.hypot(p[0]-last[0], p[1]-last[1]);
    last = p;
    for (const side of [-1,1]) out.push(...p, side*aside[0], side*aside[1], side, far);
  }
  return { data:new Float32Array(out), length:far };
}

const sheet = { wide:512, high:64 };
function name(gl) {
  const canvas = document.createElement('canvas');
  canvas.width = sheet.wide;
  canvas.height = sheet.high;
  const ctx = canvas.getContext('2d');
  ctx.fillRect(0, 0, sheet.wide, sheet.high);
  ctx.fillStyle = '#fff';
  ctx.font = '600 50px "Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  const spaced = 7, letters = [...'SURVEY PROBE'], wide = letters.reduce((sum, letter) => sum+ctx.measureText(letter).width+spaced, -spaced);
  let x = (sheet.wide-wide)/2;
  for (const letter of letters) {
    ctx.fillText(letter, x, 50);
    x += ctx.measureText(letter).width+spaced;
  }
  const image = gl.createTexture(), flipped = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipped);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return image;
}

/** The course on the main screen, over the finished picture. */
export function createRouteScreen(gl, compile) {
  const line = compile(gl, lineLook, lineVertex), mark = compile(gl, markLook, markVertex), letters = name(gl);
  const place = ({ program, uniforms }, key) => uniforms[key] ??= gl.getUniformLocation(program, key);
  const empty = gl.createVertexArray();
  const lines = [flown, planned, onward].map(course => {
    const { data, length } = strip(course), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    return { vao, length };
  });
  gl.bindVertexArray(null);
  /** With a place AT the bridge shows her on station, and the lines of her course as far as the TRAIL lasts. */
  return (seconds, { framing, beat, at, trail = 1, lowered = 0 }, glass) => {
    const light = at ? 1 : smooth(.5, 1.1, seconds);
    if (!light) return;
    const [x, y] = at ?? buoyOnScreen(seconds), whole = framing[2];
    const begin = pass => {
      gl.useProgram(pass.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glass);
      gl.uniform1i(place(pass, 'glass'), 0);
      gl.uniform3fv(place(pass, 'framing'), framing);
    };
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    begin(line);
    gl.uniform1f(place(line, 'time'), seconds);
    gl.uniform1f(place(line, 'halfWide'), 6);
    const shown = at ? [1, 1] : [smooth(.6, 1.9, seconds), smooth(1.8, 3.4, seconds)];
    // How far the light has come on the way from where the film has left her.
    const t = at ? 1 : clamp((seconds-reaches[0])/(reaches[1]-reaches[0])), lit = t*(lines[1].length+lines[2].length+4);
    for (const [i, { vao, length }] of lines.entries()) {
      // There is no course beyond her until the light runs there.
      if (!trail || i === 2 && lit <= lines[1].length) continue;
      gl.uniform1f(place(line, 'light'), light*trail*(i ? 1.15 : .8));
      gl.uniform1f(place(line, 'dashed'), i);
      const front = i === 2 ? lit-lines[1].length : i ? lit : 0;
      gl.uniform1f(place(line, 'drawn'), i === 2 ? front+6 : shown[i]*(length+6));
      const gone = i === 1 ? (at ? 1 : flownShare(seconds))*length : length;
      gl.uniform1f(place(line, 'gone'), gone);
      gl.uniform1f(place(line, 'lowered'), lowered);
      gl.uniform1f(place(line, 'lit'), front > 0 ? front : -20);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, points);
    }
    begin(mark);
    gl.bindVertexArray(empty);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, letters);
    gl.uniform1i(place(mark, 'letters'), 1);
    gl.uniform1f(place(mark, 'beat'), beat);
    gl.uniform1f(place(mark, 'size'), 1);
    // The name stays as large as it is, however near the camera is.
    const high = 18*whole**.5;
    const [ex, ey] = goal, marks = [[0, x, y, 36, 24, shown[0]], [1, ex, ey, 14, 14, at ? 0 : shown[1]], [3, ...shell, 60, 60, t],
      [2, x, y-20-high, high*4, high*.5, shown[0]]];
    for (const [kind, cx, cy, w, h, strength] of marks) {
      gl.uniform1f(place(mark, 'kind'), kind);
      // The star answers when the light has come to it.
      const answer = at ? .25*trail : smooth(reaches[1]-.12, reaches[1]+.08, seconds)*(.25+.75*Math.exp(-Math.max(0, seconds-reaches[1])/.6));
      if (kind === 3 && !answer) continue;
      gl.uniform1f(place(mark, 'light'), light*(kind === 3 ? answer : smooth(.5, 1, strength)));
      gl.uniform4f(place(mark, 'box'), cx, cy, w, h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  };
}

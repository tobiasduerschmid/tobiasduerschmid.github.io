// Draws single hairs and curls over a portrait, all of them in one go, on the same card and the same canvas as the face. A hair is a narrow band
// that always turns towards us. It moves with the skull, and a little later and a little farther.
import { faces } from './crew-geometry.mjs';
import { hairsOf } from './loose-hair.mjs';
import { headTurn, neckAxes, onNeck } from '../face-engine/neck.mjs';
import { chestRise, headCarry, skullJoints } from '../face-engine/pose-units.mjs';

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 at;
layout(location=1) in vec3 next;
layout(location=2) in vec4 kind;  // the side, from the root to the tip, how much light gets through, how much is there
layout(location=3) in vec4 own;   // the width, how much it swings, how bright it is, a number of its own; a negative width is a body without single hairs
uniform mat3 skull;
uniform vec3 moved;
uniform vec4 pose;   // how far the hair lags behind the turn and the nod, how far the head is lifted, seconds
uniform float pixels;
out vec4 how;
out vec3 along;
out vec2 place;
out float width;
vec3 onHead(vec3 p) {
  float t = kind.y, w = own.y*t*t;
  p.xy += w*vec2(-34.*pose.x+.55*sin(.9*pose.w+own.w)+.25*sin(1.7*pose.w+2.1*own.w), -11.*pose.y+.2*sin(1.1*pose.w+1.7*own.w));
  vec2 flat_ = 362.+(p.xy-362.)*(1.-p.z/1440.);
  vec3 q = skull*vec3(flat_,p.z)+moved;
  return vec3(362.+(vec2(q.x,q.y+pose.z)-362.)/(1.-q.z/1440.),q.z);
}
void main() {
  vec3 a = onHead(at), b = onHead(next);
  vec2 way = b.xy-a.xy;
  way /= max(.0001,length(way));
  // Thinner than a pixel and a half it would flicker. There it gets paler instead.
  float real = abs(own.x)*(own.x < 0. ? 1. : 1.-.45*kind.y), drawn = max(real,1.7/pixels);
  how = vec4(kind.xzw,own.z);
  how.z *= own.x < 0. ? 1. : real/drawn;
  width = own.x;
  along = normalize(vec3(b.xy-a.xy,.7*(b.z-a.z))+vec3(.0001,0.,0.));
  place = a.xy;
  vec2 p = a.xy+.5*drawn*kind.x*vec2(-way.y,way.x)+vec2(0.,48.);
  gl_Position = vec4(p.x/362.-1.,1.-p.y/362.,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec4 how;
in vec3 along;
in vec2 place;
in float width;
uniform vec2 from;     // where the light comes from
uniform vec3 source, fill, through, shining, shaded;
out vec4 color;
void main() {
  float edge = abs(how.x), there = how.z*(width < 0. ? 1.-smoothstep(.35,1.,edge) : 1.-smoothstep(.45,1.,edge));
  vec3 light = normalize(vec3(from,.55)), halfway = normalize(light+vec3(0.,0.,1.)), t = normalize(along);
  // The side of the head that faces the source.
  float lit = clamp(.5+.75*dot((place-vec2(366.,261.))/vec2(211.,242.),from),0.,1.);
  float across = sqrt(max(0.,1.-dot(t,light)*dot(t,light))), shine = pow(sqrt(max(0.,1.-dot(t,halfway)*dot(t,halfway))),34.);
  float open = how.y;
  vec3 hair = how.w*(shaded*fill*(.36+.6*open+2.4*shine*shine)+lit*lit*shining*source*(.07+.93*open*open)*(.85*across+.8*shine));
  // Light from behind goes through the outermost hairs and leaves them brown and golden.
  if (width > 0.) hair += how.w*through*open*open*vec3(.40,.25,.115)*(.25+.75*shine+.35*(1.-edge));
  there *= width < 0. ? 1. : mix(.96,.80,open);
  // Bright hair keeps its colour instead of burning out.
  color = vec4(hair/(1.+.35*hair)*there,there);
}`;
// The colour of a hair in full light, and in the shade.
const tones = {
  hana:[[.24,.185,.13], [.060,.046,.040]], engineer:[[.30,.19,.105], [.045,.0415,.0405]],
  captain:[[.46,.365,.275], [.13,.112,.10]], pilot:[[.17,.12,.083], [.036,.033,.034]],
};
const perPoint = 14;

function bandsOf(hairs) {
  const points = hairs.reduce((sum, one) => sum+one.points.length, 0), data = new Float32Array(2*perPoint*points), index = new Uint32Array(6*(points-hairs.length));
  let at = 0, corner = 0, number = 0;
  for (const { points:all, width, swing, tone, body } of hairs) {
    number += 2.399;
    all.forEach(([x, y, z, open, there], k) => {
      const last = k === all.length-1, [u, v, w] = last ? all[k].map((value, i) => 2*value-all[k-1][i]) : all[k+1];
      for (const side of [-1, 1]) { data.set([x, y, z, u, v, w, side, k/(all.length-1), open, there, body ? -width : width, swing, tone, number%6.283], perPoint*at); at++; }
      if (!last) { index.set([at-2, at-1, at, at, at-1, at+1], corner); corner += 6; }
    });
  }
  return { data, index };
}

/** Makes what draws the hairs of the PEOPLE on this card. */
export function createHairStrands(gl) {
  const program = gl.createProgram(), people = new Map();
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const shader = gl.createShader(type); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader); gl.deleteShader(shader); }
  gl.linkProgram(program);
  let places;
  function prepare(person) {
    if (people.has(person)) return;
    const { data, index } = bandsOf(hairsOf(person)), vao = gl.createVertexArray(), { model } = faces[person];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    [3, 3, 4, 4].reduce((offset, size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 4*perPoint, 4*offset); return offset+size; }, 0);
    gl.bindVertexArray(null);
    people.set(person, { vao, count:index.length, axes:neckAxes(model.geometry(false).axes), joints:{ base:model.sight(skullJoints.base), atlas:model.sight(skullJoints.atlas) } });
  }
  function draw(person, pose, light) {
    const { vao, count, axes, joints } = people.get(person), turn = headTurn(axes, pose), [lagX, lagY] = pose.hairLag ?? [0, 0];
    if (!places) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('The hair cannot be drawn: '+gl.getProgramInfoLog(program));
      places = Object.fromEntries(['skull','moved','pose','pixels','from','source','fill','through','shining','shaded'].map(name => [name, gl.getUniformLocation(program, name)]));
    }
    gl.useProgram(program);
    gl.uniformMatrix3fv(places.skull, false, turn.skull);
    gl.uniform3fv(places.moved, onNeck(turn, joints)([0, 0, 0]));
    gl.uniform4f(places.pose, lagX, lagY, -headCarry*chestRise*(pose.breath-.5)+5.8*(pose.lean ?? 0), pose.clock ?? 0);
    gl.uniform1f(places.pixels, gl.drawingBufferWidth/724);
    gl.uniform2fv(places.from, light.direction);
    gl.uniform3fv(places.source, light.key);
    gl.uniform3fv(places.fill, light.fill);
    gl.uniform3fv(places.through, light.through ?? [0, 0, 0]);
    gl.uniform3fv(places.shining, tones[person][0]);
    gl.uniform3fv(places.shaded, tones[person][1]);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
  return { prepare, draw };
}

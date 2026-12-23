import { joints } from './hill-ponytail.mjs';
import { headMiddle } from './hill-scalp.mjs';
import { placed } from './hill-stance.mjs';

// Hair is drawn as single strands, thousands of them. Each follows the curve
// of a lock at its own distance. The locks lie in a small picture, one row
// for each, one texel for each joint.
export const segments = 26;
const floats = 16;

export function strandBuffer(gl, strands) {
  const vao = gl.createVertexArray(), data = new Float32Array(strands.flat());
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for (let slot = 0; slot < floats/4; slot++) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,4,gl.FLOAT,false,floats*4,slot*16);
    gl.vertexAttribDivisor(slot,1);
  }
  gl.bindVertexArray(null);
  return {
    draw() {
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(segments+1),strands.length);
      gl.bindVertexArray(null);
    },
  };
}

// PLACES goes in row after row, as x, y, z of one joint after another.
export function jointPicture(gl, rows) {
  const texture = gl.createTexture(), data = new Float32Array(rows*joints*4);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,joints,rows);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  return {
    texture,
    put(places, row = 0) {
      for (let i = row*joints*4, o = 0; o < places.length; i += 4, o += 3) {
        data[i] = places[o];
        data[i+1] = places[o+1];
        data[i+2] = places[o+2];
      }
    },
    show() {
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,joints,rows,gl.RGBA,gl.FLOAT,data);
    },
  };
}

export const strandShader = `
precision highp sampler2D;
layout(location=0) in vec4 a;
layout(location=1) in vec4 b;
layout(location=2) in vec4 c;
layout(location=3) in vec4 d;
uniform sampler2D joints;
out float side;       // pixels from the middle of the strand
flat out float wide;  // its width in pixels
const float last=${joints-1}.;
const vec3 skull=vec3(${placed(headMiddle,0).map(v => v.toFixed(2)).join(',')});

vec3 joint(int lock,int i) { return texelFetch(joints,ivec2(clamp(i,0,${joints-1}),lock),0).xyz; }
// A smooth curve through the joints of a lock, and its direction.
void follow(int lock,float at,out vec3 p,out vec3 way) {
  float u=clamp(at,0.,1.)*last;
  int i=min(int(u),${joints-2});
  float t=u-float(i);
  vec3 p1=joint(lock,i), p2=joint(lock,i+1);
  vec3 p0=i>0 ? joint(lock,i-1) : 2.*p1-p2, p3=i<${joints-2} ? joint(lock,i+2) : 2.*p2-p1;
  vec3 k1=.5*(p2-p0), k2=p0-2.5*p1+2.*p2-.5*p3, k3=.5*(p3-p0)+1.5*(p1-p2);
  p=p1+t*(k1+t*(k2+t*k3));
  way=normalize(k1+t*(2.*k2+3.*t*k3));
}
// WIDTH and PIXEL share a unit. The ribbon is one pixel wider than the strand
// on each side, so that its soft edge has room. EDGE is -1 or 1.
float ribbon(float width,float pixel,float edge) {
  wide=width/pixel;
  float drawn=width+2.*pixel;
  side=.5*edge*drawn/pixel;
  return drawn;
}
float sq(float x) { return x*x; }

// Hair is a dark, polished thread. It shines where it lies across the light,
// in a line for the lamp and in a broad band for the sky. OPEN is how much
// of the sky the hair around it leaves.
void lightHair(vec3 place,vec3 way,vec3 outward,float open,float grain,float dye,out vec3 skyLit,out vec3 lampLit) {
  const vec3 sky=normalize(vec3(-.10,-.93,.22)), view=vec3(0.,0.,1.);
  vec3 warm=normalize(lamp-place);
  float across=dot(way,normalize(sky+view)), under=dot(way,normalize(warm+view));
  float gleam=pow(max(0.,1.-across*across),24.), glint=pow(max(0.,1.-under*under),12.);
  float upper=smoothstep(-.45,.95,dot(outward,sky)), lower=smoothstep(-.15,1.,dot(outward,warm));
  float rough=.35+1.3*grain*grain, rim=sq(1.-clamp(outward.z,0.,1.));
  skyLit=vec3(.012,.015,.020)*(.4+1.2*grain);
  skyLit+=vec3(.085,.14,.215)*upper*open*(.05+gleam*rough*rough);
  skyLit+=vec3(.16,.28,.44)*rim*rim*smoothstep(.3,.95,dot(outward,sky))*rough*rough*open;
  lampLit=vec3(1.,.47,.15)*(glint*rough+.10)*lower*open*.06;
  // The tie is dull red cloth.
  skyLit=mix(skyLit,vec3(.185,.105,.105)*(.25+.75*upper)*(.55+.9*grain)*open,dye);
  lampLit=mix(lampLit,vec3(.075,.030,.014)*lower*(.7+.6*grain)*open,dye);
}
`;

export const strandFragment = `#version 300 es
precision highp float;
in float side;
flat in float wide;
in vec4 skyLit;
in vec3 lampLit;
layout(location=0) out vec4 color;
layout(location=1) out vec4 second;
// How much of a soft pixel lies left of X. Two pixels side by side share what
// lies between them, so a strand weighs the same wherever it falls on the
// grid, and a slanting hair shows neither steps nor beads.
float leftOf(float x) { x=clamp(x,-1.,1.); return .5+x-.5*x*abs(x); }
void main() {
  float cover=skyLit.a*(leftOf(side+.5*wide)-leftOf(side-.5*wide));
  color=vec4(skyLit.rgb,1.)*cover;
  second=vec4(lampLit,1.)*cover;
}`;

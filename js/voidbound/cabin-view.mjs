import { gate } from './bay-room.mjs';
import { flown, groundBefore, groundNet, groundPoint } from './orbit-drift.mjs';

// The captain's cabin with the Earth moving outside. Every frame takes the
// ground in the window from the place in the painting where it was before.
// All else, the sun and its rays too, stays as it was painted.

const painting = 'signal-empty';
/** The name of the picture that this paints. */
export const viewPlate = 'cabin-view';

// The ground in the window, by the inner edge of the frame.
const pane = [
  [185,146],[167,161],[133,206],[103,244],[78,278],[64,311],[57,344],[57,371],[100,378],[222,397],[300,406],[389,417],
  [435,421],[500,425],[567,429],[572,421],[640,421],[643,431],[700,433],[770,431],[785,417],[801,397],[821,379],[834,367],
  [847,348],[854,327],[861,308],[869,288],[877,268],[886,248],[891,237],
];

const vertex = `#version 300 es
layout(location=0) in vec2 place;
layout(location=1) in vec3 past;
out vec2 at;
out vec2 from;
out float light;
void main() {
  at=place;
  from=past.xy;
  light=past.z;
  gl_Position=vec4(2.*place.x/${gate[0]}.-1.,1.-2.*place.y/${gate[1]}.,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 at;
in vec2 from;
in float light;
out vec4 color;
uniform sampler2D plate;
const vec2 gate=vec2(${gate.map(v => v+'.').join(',')});
const vec2 pane[${pane.length}]=vec2[](${pane.map(([x,y]) => `vec2(${x}.,${y}.)`).join(',')});
vec3 painted(vec2 p) { return textureLod(plate,vec2(p.x,gate.y-p.y)/gate,0.).rgb; }

// Between its pixels the painting is a smooth curve. Straight lines between
// them would blur and sharpen the ground in turn while it moves.
vec3 between(vec2 p) {
  vec2 i=floor(p-.5)+.5, f=p-i;
  vec2 a=f*(-.5+f*(1.-.5*f)), b=1.+f*f*(-2.5+1.5*f), c=f*(.5+f*(2.-1.5*f)), d=f*f*(-.5+.5*f);
  vec2 inner=b+c, middle=i+c/inner, first=i-1., last=i+2.;
  vec3 sum=painted(middle)*inner.x*inner.y;
  sum+=painted(vec2(first.x,middle.y))*a.x*inner.y+painted(vec2(last.x,middle.y))*d.x*inner.y;
  sum+=painted(vec2(middle.x,first.y))*inner.x*a.y+painted(vec2(middle.x,last.y))*inner.x*d.y;
  return max(vec3(0.),sum/(inner.x*inner.y+(a.x+d.x)*inner.y+inner.x*(a.y+d.y)));
}

// How far P lies inside the frame, and the way there from its nearest point.
vec3 insideFrame(vec2 p) {
  float best=1e9, side=1.;
  vec2 away=vec2(0.), across=vec2(0.);
  for (int i=0,j=${pane.length-1};i<${pane.length};j=i++) {
    vec2 a=pane[i], e=pane[j]-a, w=p-a;
    vec2 d=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
    if (dot(d,d)<best) { best=dot(d,d); away=d; across=normalize(vec2(-e.y,e.x)); }
    if ((a.y>p.y)!=(pane[j].y>p.y) && p.x<e.x*w.y/e.y+a.x) side=-side;
  }
  float depth=-side*sqrt(best);
  // On the frame itself only its own direction tells where inside is.
  return vec3(abs(depth)<.5 ? across : away/depth,depth);
}

void main() {
  vec3 still=painted(at);
  color=vec4(still,1.);
  // The frame is a little out of focus. Where it fades into the ground, only
  // the share of the ground changes, by as much as the ground just inside.
  const float soft=3.5, inside=5.;
  vec3 frame=insideFrame(at);
  if (frame.z<=-soft) return;
  vec2 inwards=frame.xy*max(0.,inside-frame.z);
  vec3 ground=between(from+inwards)*pow(light,1./2.2);
  color.rgb+=smoothstep(-soft,soft,frame.z)*(ground-between(at+inwards));
}`;

const whole = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D plate;
void main() { color=texture(plate,uv); }`;

export function cabinView(gl, compile) {
  const pass = compile(gl,fragment,vertex), copy = compile(gl,whole);
  if (!pass || !copy) throw new Error('Cabin view program unavailable');
  const { knots, triangles } = groundNet();
  const past = new Float32Array(3*knots.length);
  const image = gl.createTexture(), framebuffer = gl.createFramebuffer(), net = gl.createVertexArray();
  const corners = gl.createBuffer(), moves = gl.createBuffer(), mesh = gl.createBuffer();
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(gate[0]))+1,gl.RGBA8,...gate);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindVertexArray(net);
  gl.bindBuffer(gl.ARRAY_BUFFER,corners);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(knots.flatMap(knot => groundPoint(...knot))),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,moves);
  gl.bufferData(gl.ARRAY_BUFFER,past.byteLength,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  let copied;

  return {
    // Paints the view after so many SECONDS of the shot, from the painting to
    // the texture 'cabin-view'.
    paint(textures, seconds) {
      const plate = textures.get(painting);
      const time = flown(seconds);
      knots.forEach((knot,i) => {
        const { place, light } = groundBefore(...knot,time);
        past.set([...place,light],3*i);
      });
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,image,0);
      gl.viewport(0,0,...gate);
      gl.bindTexture(gl.TEXTURE_2D,plate);
      function use({ program }) {
        gl.useProgram(program);
        gl.uniform1i(gl.getUniformLocation(program,'plate'),0);
      }
      if (copied !== plate) {
        copied = plate;
        use(copy);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      use(pass);
      gl.bindVertexArray(net);
      gl.bindBuffer(gl.ARRAY_BUFFER,moves);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,past);
      gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_SHORT,0);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.bindTexture(gl.TEXTURE_2D,image);
      gl.generateMipmap(gl.TEXTURE_2D);
      textures.set(viewPlate,image);
    },
    release(textures) {
      textures.delete(viewPlate);
      gl.deleteTexture(image);
      gl.deleteFramebuffer(framebuffer);
      gl.deleteVertexArray(net);
      for (const buffer of [corners,moves,mesh]) gl.deleteBuffer(buffer);
      for (const { program } of [pass,copy]) gl.deleteProgram(program);
    },
  };
}

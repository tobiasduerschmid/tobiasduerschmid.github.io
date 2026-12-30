// Small lamps that shine into our lens, as spots on the finished picture. The library and the glass archive both draw the two lamps of take 6 with this, so
// that nobody sees where one of them hands over to the other. A lamp has a small hard core, a halo that is made in the lens, and nothing in the space between it
// and us, because there is no air.
const vertex = `#version 300 es
precision highp float;
uniform vec4 lamp; // where it is on the picture, from the upper left and as a share of its width, how large the spot is, and how bright
uniform vec2 sheet;
out vec2 aside;    // in pixels of a film 1920 wide
const float reach=95.;
void main() {
  aside=(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.)*reach;
  vec2 at=lamp.xy*vec2(1.,sheet.x/sheet.y)+aside*lamp.z/1920.*vec2(1.,-sheet.x/sheet.y);
  gl_Position=vec4(at.x*2.-1.,1.-at.y*2.,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform vec4 lamp;
in vec2 aside;
out vec4 color;
void main() {
  float r=length(aside), core=exp2(-r*r/(2.+1.6*lamp.w)), halo=.34*exp2(-r/(3.6+.8*lamp.w))+.10*exp2(-r/17.)/max(1.,lamp.z*lamp.z), edge=smoothstep(95.,60.,r);
  color=vec4(vec3(.93,.97,1.)*(1.-exp(-lamp.w*(2.4*core+halo)*edge)),1.);
}`;

/** STATE has the LAMPS as lampsAt of glass-visit.mjs gives them: { picture:[x, y] on the layout 1600 x 900, size, bright }. */
export function createLampSpots(gl, compile) {
  const pass = compile(gl, fragment, vertex);
  let empty, places;
  return {
    pictures:[],
    advance() {
      empty ??= gl.createVertexArray();
      places ??= Object.fromEntries(['lamp', 'sheet'].map(name => [name, gl.getUniformLocation(pass.program, name)]));
      return true;
    },
    draw(seconds, textures, { lamps }) {
      gl.useProgram(pass.program);
      gl.bindVertexArray(empty);
      gl.uniform2f(places.sheet, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.enable(gl.BLEND);
      // Light upon light never gets brighter than white.
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      for (const { picture:[x, y], size, bright } of lamps) if (bright > 0) {
        gl.uniform4f(places.lamp, x/1600, y/1600, size, bright);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ZERO);
      gl.bindVertexArray(null);
    },
    release() {
      gl.deleteProgram(pass.program);
      if (empty) gl.deleteVertexArray(empty);
      empty = places = undefined;
    },
  };
}

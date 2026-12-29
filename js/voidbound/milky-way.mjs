import { bulkNoise, latticeNoise } from './orbit-noise.mjs';
import { hasFilmDetail } from './film-detail.mjs';

// The stars of the clip where the picture is about them, and the band of the Milky Way between them. Stars are points of light, drawn one by one: a few
// bright ones, ever more faint ones, white, blue or old and orange, and most of them where the band is. The band is painted once on a map of its own,
// along and across it.

const across = .62; // so far the map reaches to each side of the middle of the band, as the sine of the angle
const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const bandShader = `${head}
in vec2 uv;
out vec4 color;
${latticeNoise}
${bulkNoise}
float cloudy(vec3 p,int octaves) { return .5+.5*lumps(p,octaves,.01); }
void main() {
  float a = (uv.x-.5)*6.2831853, h = (uv.y*2.-1.)*${across.toFixed(3)}, level = sqrt(1.-h*h);
  vec3 d = vec3(sin(a)*level,h,cos(a)*level);
  float large = cloudy(d*2.3+5.,4), middle = cloudy(d*6.1+21.,5), fine = cloudy(d*19.+3.,4);
  // It bends a little, is widest where the middle of the galaxy lies, and frays towards both sides.
  float off = h+.05*(large-.5)+.018*sin(a*2.+1.), bulge = exp(-a*a/.55), wide = .095+.075*bulge+.05*(middle-.5);
  float glow = exp(-off*off/(wide*wide))*(.42+.75*bulge)+.22*exp(-abs(off)/.17);
  glow *= .20+1.55*middle*middle*(.55+1.5*fine);
  // Dark dust before it, in torn lanes that run along the middle and branch off.
  float torn = 1.-abs(lumps(vec3(d.x*3.4,h*13.,d.z*3.4)+11.,5,.01)), lane = smoothstep(.60,.97,torn+.22*(fine-.5))*exp(-pow((off+.012)/.085,2.));
  float shreds = smoothstep(.55,.80,cloudy(vec3(d.x*8.,h*22.,d.z*8.)+31.,5))*exp(-off*off/.022);
  glow *= (1.-.80*lane)*(1.-.45*shreds);
  vec3 c = glow*.62*mix(vec3(.42,.60,1.),vec3(1.,.90,.86),clamp(.9*exp(-off*off/(.5*wide*wide))*(.30+bulge),0.,.85));
  // Here and there a cloud of glowing gas.
  c += vec3(.50,.13,.26)*pow(cloudy(d*9.+47.,3),9.)*exp(-off*off/.006)*2.2;
#ifdef FILM_DETAIL
  // Resolve the edges of the dust lanes in the direction of the band.
  // The tiny unresolved lights travel with the map and filter down with
  // it. The bright stars in front still have their own positions.
  vec3 dust = d*vec3(17.,44.,17.)+vec3(middle,fine,large)*2.7;
  float veil = lumps(dust,6,.016);
  float fibres = lumps(3.2*dust+2.6*veil,4,.06);
  float core = exp(-off*off/.012);
  float tornEdge = smoothstep(.03,.48,veil+.28*fibres);
  float dark = (lane+.4*shreds)*tornEdge*core;
  vec3 old = vec3(1.,.73,.47), young = vec3(.42,.67,1.);
  float knots = smoothstep(.27,.65,cloudy(d*31.+9.,4)-.35*veil);
  vec3 clusters = mix(young,old,.78*core)*(.35+.95*knots);
  float field = lattice(gl_FragCoord.xy).x;
  c = c*(1.18+.36*fibres-.30*veil)*exp(-dark*vec3(.84,1.2,1.42))
    + glow*clusters*(.08+.22*core+pow(field,12.)*.82);
  c += vec3(.57,.105,.19)*glow*core*smoothstep(.28,.58,veil-.52*fibres);
#endif
  color = vec4(sqrt(clamp(c,0.,1.)),glow);
}`;

/** Reads the band in the direction WAY. It needs the frame `bandFrame` of the uniforms: along it, across it and towards its middle. */
export const bandLook = `
uniform sampler2D bandPicture;
uniform mat3 bandFrame;
vec3 milkyWay(vec3 way,float level) {
  vec3 d = way*bandFrame; vec2 at = vec2(atan(d.x,d.z)/6.2831853+.5,.5+.5*d.y/${across.toFixed(3)});
  vec3 root = textureLod(bandPicture,at,level).rgb; return root*root*smoothstep(1.,.75,abs(d.y)/${across.toFixed(3)});
}`;

const starVertex = `${head}
layout(location=0) in vec4 star; // the way to it and how bright it is
layout(location=1) in float kind;
uniform mat3 look, bandFrame;
uniform vec4 lens; // focal, where the middle of the lens stands in the picture, and how much larger the picture is
uniform vec2 around; // the place that stays where it is when the picture is enlarged
uniform vec2 carried; // where that place stands then
uniform float pixel, strength;
uniform vec3 above; // where the camera is over a world of radius 1 around the origin, or nowhere
out vec3 light;
flat out float wide;
void main() {
  vec3 e = (bandFrame*star.xyz)*look; gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 1.; light = vec3(0.); wide = 1.;
  if (e.z < .15) return;
  vec3 way = bandFrame*star.xyz; float along = -dot(way,above), clear = along > 0. ? smoothstep(1.0005,1.007,length(above+along*way)) : 1.;
  vec2 p = carried+(lens.yz+vec2(e.x,-e.y)/e.z*lens.x-around)*lens.w;
  // A star has no size. A bright one only spreads a little more in the lens.
  float bright = star.w*strength*clear, coarse = max(1.,1.15*pixel); wide = (.80+.22*smoothstep(1.2,9.,bright))*coarse/pixel;
  // On a coarse picture it covers more, and shines less for it.
  bright *= pow(coarse,-1.3);
  gl_Position = vec4(p.x/800.-1.,1.-p.y/450.,0.,1.); gl_PointSize = 2.*ceil(3.6*wide)+1.;
  light = bright*(kind < .20 ? vec3(.62,.77,1.) : kind < .66 ? vec3(.93,.96,1.) : kind < .87 ? vec3(1.,.88,.68) : vec3(1.,.70,.44));
}`;
const starFragment = `${head}
in vec3 light;
flat in float wide;
out vec4 color;
void main() { vec2 d = (gl_PointCoord-.5)*(2.*ceil(3.6*wide)+1.); float r = dot(d,d)/(wide*wide); color = vec4(1.-exp(-1.32*light*(exp(-r)+.018*exp(-.30*r))),1.); }`;

const chances = seed => () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15, 1|seed); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
/** MANY stars on the whole sky, in the frame of the band. */
function scattered(many) {
  const chance = chances(1977), data = new Float32Array(5*many);
  for (let i = 0; i < many; i++) {
    // Every second one lies near the band.
    const a = 2*Math.PI*chance(), y = i%2 ? 2*chance()-1 : Math.max(-1, Math.min(1, .13*Math.sqrt(-2*Math.log(1-chance()))*Math.cos(2*Math.PI*chance()))), level = Math.sqrt(1-y*y);
    // For one star of some brightness there are about three that are half as bright.
    data.set([Math.sin(a)*level, y, Math.cos(a)*level, Math.min(9, .050*(1-chance())**-.80), chance()], 5*i);
  }
  return data;
}

/** The band and the stars. LATER compiles in the background. */
export function createNightSky(gl, later, { small = false } = {}) {
  const fine = hasFilmDetail(gl) && !small;
  const size = small ? [1024, 256] : fine ? [4096, 1024] : [2048, 512];
  const many = small ? 14000 : 36000, painter = later(gl, bandShader), points = later(gl, starFragment, starVertex);
  const at = name => points.uniforms[name] ??= gl.getUniformLocation(points.program, name);
  const strips = fine ? 16 : 4;
  let picture, vao, buffer;
  const steps = [
    () => { vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, scattered(many), gl.STATIC_DRAW); for (const [slot, n, from] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, gl.FLOAT, false, 20, from); } gl.bindVertexArray(null); },
    () => { picture = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picture); gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(size[0])), gl.RGBA8, ...size); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); },
    ...Array.from({ length:strips }, (_, i) => () => {
      const frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0); gl.viewport(0, 0, ...size); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(painter.program); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, size[1]*i/strips, size[0], size[1]/strips); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(frame);
      if (i === strips-1) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picture); gl.generateMipmap(gl.TEXTURE_2D); }
    }),
  ];
  return {
    get band() { return picture; },
    advance() { steps.shift()?.(); return !steps.length; },
    /** Adds the stars to the picture. LOOK are the axes of the camera, BAND those of the band, MIDDLE where the camera looks at in the picture. ABOVE is the place of the camera over a world that hides some of them. SHARE is how many of them. With BEHIND they only shine where the picture has alpha. LARGER enlarges the picture around the place AROUND, which then stands at TO. */
    drawStars({ look, band, focal, middle = [800, 450], strength = 1, larger = 1, around = [0, 0], to = around, above = [0, 0, 0], behind = false, share = 1 }) {
      gl.useProgram(points.program); gl.uniformMatrix3fv(at('look'), false, look); gl.uniformMatrix3fv(at('bandFrame'), false, band); gl.uniform4f(at('lens'), focal, ...middle, larger); gl.uniform2fv(at('around'), around); gl.uniform2fv(at('carried'), to); gl.uniform3fv(at('above'), above);
      gl.uniform1f(at('pixel'), 1600/gl.drawingBufferWidth); gl.uniform1f(at('strength'), strength);
      gl.enable(gl.BLEND); if (behind) gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.bindVertexArray(vao); gl.drawArrays(gl.POINTS, 0, Math.round(share*many)); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() { gl.deleteTexture(picture); gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteProgram(painter.program); gl.deleteProgram(points.program); },
  };
}

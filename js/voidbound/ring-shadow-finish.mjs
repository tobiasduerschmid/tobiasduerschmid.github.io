// What the lens and the eye make of the picture of the ringed planet. The lens is that of optics.mjs for a view from outside: bright places spread, and the
// star behind its plates dazzles. Then the eye opens for the weaker light.

const head = '#version 300 es\nprecision highp float;\nin vec2 uv;\nout vec4 color;\nuniform sampler2D frame;\n';
const brightShader = `${head}
vec3 bright(vec2 p) { vec3 rgb = texture(frame,p).rgb; float peak = max(rgb.r,max(rgb.g,rgb.b)); return rgb*smoothstep(.44,1.,peak)*peak; }
void main() {
  vec2 pixel = 1./vec2(textureSize(frame,0)), corner = vec2(pixel.x,-pixel.y);
  color = vec4(.25*(bright(uv+pixel)+bright(uv-pixel)+bright(uv+corner)+bright(uv-corner)),1.);
}`;
// What moves fast leaves a trace, as long as the shutter is open. The depth of the picture says how far away everything is, so near rocks and the ring below
// us get a long trace, the ship beside us hardly any, and the stars none.
const reachOfMelt = '.12', traces = `
uniform highp sampler2D deep;
uniform mat3 look, lookBefore;
uniform vec3 from, fromBefore, shipMoved; // where the camera was when the shutter opened, and how far the ship has gone since
uniform float lens, nearest;
uniform vec3 melts; // how much of its contrast the fastest of the ring loses at most, how far the large parts of the ship are evened, and to which tone
vec2 trace(float d, float aboard) {
  vec3 ray = look*vec3((uv-.5)*vec2(1600.,900.)/lens,1.); float floor_ = -from.y/ray.y, orbit = length((from+floor_*ray).xz);
  float far = d < 1. ? nearest*.5/(1.-d) : floor_ > 0. && orbit < 2.34 && orbit > 1.2 ? floor_ : 1e4;
  vec3 before = (from+far*ray-shipMoved*aboard-fromBefore)*lookBefore;
  return before.z > .1*far ? uv-.5-before.xy/before.z*lens/vec2(1600.,900.) : vec2(0.);
}
vec3 along(vec2 way, vec3 still, float shifted) {
  float long_ = length(way*vec2(textureSize(frame,0))); if (long_ < 1.2) return still;
  way *= min(1.,.045*float(textureSize(frame,0).x)/long_); vec3 sum = vec3(0.);
  for (int i=0;i<12;i++) sum += textureLod(frame,uv+way*((float(i)+.5+shifted)/12.-.5),0.).rgb;
  return mix(still,sum/12.,smoothstep(1.2,3.,long_));
}
vec3 moved(vec3 still) {
  vec2 size = vec2(textureSize(frame,0)), wide = 9./vec2(1600.,900.); float here = textureLod(deep,uv,0.).r, aboard = textureLod(frame,uv,0.).a, near = here, there_ = 0.;
  // The edge of something near is soft too, so its neighbours look out for it.
  if (aboard < .5) for (int i=0;i<8;i++) { float a = .785398*float(i)+.3; vec2 at = uv+(i%2 == 0 ? 1. : .5)*wide*vec2(cos(a),sin(a)); float one = textureLod(deep,at,0.).r; if (one < near) { near = one; there_ = textureLod(frame,at,0.).a; } }
  float shifted = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; vec3 own = mix(along(trace(here,0.),still,shifted),still,smoothstep(.02,.4,aboard)); // the eye goes with the ship, so she stays sharp
  if (near > here-1e-5 || there_ > .02) return own;
  // What flies past before it leaves its trace over this place, as strong as the share of the time that it was here.
  vec2 other = trace(near,0.); float long_ = length(other*size); if (long_ < 2.) return own;
  other *= min(1.,.045*size.x/long_); vec4 past = vec4(0.);
  for (int i=0;i<12;i++) { vec2 at = uv+other*((float(i)+.5+shifted)/12.-.5); past += vec4(textureLod(frame,at,0.).rgb,1.)*step(textureLod(deep,at,0.).r,mix(near,here,.35)); }
  return past.a > 0. ? mix(own,past.rgb/past.a,past.a/12.) : own;
}
// Bright and dark that sweep past close to us in quick alternation would flash. Among the stones the fastest lose some of their contrast to what passes before and
// after them. The ship stays sharp: there only the large bright and dark parts are brought nearer to each other, as an eye does it, and every line in them keeps its contrast.
vec3 melted(vec3 rgb) {
  float aboard = textureLod(frame,uv,0.).a, across = float(textureSize(frame,0).x); vec2 way = trace(textureLod(deep,uv,0.).r,aboard);
  float fast = length(way*vec2(1.,.5625)); if (fast < .0004) return rgb;
  if (aboard > .02) {
    float level = log2(across*.010), sum = 0., all = 1e-4; vec2 one = vec2(.0062,.0062*16./9.);
    for (int i=0;i<5;i++) { vec4 c = textureLod(frame,uv+(i == 0 ? vec2(0.) : one*vec2(i%2 == 0 ? 1. : -1.,i > 2 ? 1. : -1.)),level); sum += dot(c.rgb,vec3(.30,.59,.11)); all += c.a; }
    float here = sum/all, even = pow(clamp(melts.z/max(here,.02),.25,2.2),melts.y*smoothstep(.0004,.0022,fast));
    return rgb*mix(1.,even,aboard);
  }
  vec2 span = way/fast*${reachOfMelt}; float level = log2(max(1.,across*${reachOfMelt}/9.)); vec3 sum = vec3(0.);
  for (int i=0;i<9;i++) sum += textureLod(frame,uv+span*((float(i)+.5)/9.-.5),level).rgb;
  return mix(rgb,sum/9.*.90,melts.x*smoothstep(.0010,.0036,fast));
}`;
const finishShader = (steps, traced) => `${head}
uniform sampler2D light;
uniform vec4 star; // its place in a frame 1672 wide, how strongly it dazzles and the radius of its disc
uniform float opened;
const vec2 whole = vec2(1672.,941.);
vec3 spread(float lod) {
  vec2 off = .68/vec2(textureSize(light,int(lod)));
  return .25*(textureLod(light,uv+off,lod).rgb+textureLod(light,uv-off,lod).rgb+textureLod(light,uv+vec2(off.x,-off.y),lod).rgb+textureLod(light,uv+vec2(-off.x,off.y),lod).rgb);
}
vec3 starGlare(vec2 pixel) {
  vec2 d = pixel-star.xy; float r = length(d)/star.w;
  if (r > 16.) return vec3(0.);
  vec2 at = star.xy/whole; float level = max(0.,log2(float(textureSize(light,0).x)*1.1*star.w/whole.x));
  float energy = smoothstep(.02,.27,dot(textureLod(light,vec2(at.x,1.-at.y),level).gb,vec2(.4,.6)));
  return energy*(vec3(1.,.60,.27)*(.42*exp2(-r/1.3)+.17*exp2(-r/4.2))+vec3(1.,.74,.46)*.20*exp2(-abs(d.y)/(.085*star.w)-abs(d.x)/(4.6*star.w)))*(1.-smoothstep(11.,16.,r));
}
// Each place gathers what shines on the way from there to the star, so whatever stands before the star throws a shadow.
vec3 starShafts(vec2 pixel) {
  float r = length(pixel-star.xy)/star.w;
  if (r > 9.) return vec3(0.);
  vec2 way = vec2(star.x,whole.y-star.y)/whole-uv; float shifted = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), left = 1.; vec3 sum = vec3(0.);
  for (int i=0;i<${steps};i++) { vec3 seen = textureLod(light,uv+way*(float(i)+shifted)/${steps+1}.,2.).rgb; sum += left*seen*seen*smoothstep(.02,.22,seen.r-seen.b); left *= ${(.965**(24/steps)).toFixed(4)}; }
  return vec3(1.,.70,.36)*sum/${steps/2}.*mix(.12,1.,smoothstep(1.5,2.4,r))*exp2(-r/3.2)*(1.-smoothstep(6.,9.,r));
}
// Thousands of stones are hardly wider than a pixel. Where dark and bright meet, each pixel takes a little of its neighbours, so that they do not flicker as they move.
vec3 calm() {
  vec2 one = .55/vec2(textureSize(frame,0)), other = vec2(one.x,-one.y); vec3 here = textureLod(frame,uv,0.).rgb, a = textureLod(frame,uv+one,0.).rgb, b = textureLod(frame,uv-one,0.).rgb, c = textureLod(frame,uv+other,0.).rgb, d = textureLod(frame,uv-other,0.).rgb;
  vec4 light4 = vec4(a.g,b.g,c.g,d.g); float span = max(here.g,max(max(light4.x,light4.y),max(light4.z,light4.w)))-min(here.g,min(min(light4.x,light4.y),min(light4.z,light4.w)));
  return mix(here,.25*(a+b+c+d),smoothstep(.03,.12,span)*.8);
}
${traced ? traces : ''}
void main() {
  vec3 scene = ${traced ? 'melted(moved(calm()))' : 'calm()'}; float scale = clamp(log2(float(textureSize(frame,0).x)/1600.),0.,1.);
  vec3 wide = spread(2.+scale), glow = .22*textureLod(light,uv,scale).rgb+.33*wide+.18*spread(4.+scale);
  glow += max(0.,wide.r-wide.b)*vec3(.57,.23,.025);
  vec3 rgb = scene+(1.-scene)*glow*.89;
  if (star.z > 0.) { vec2 pixel = vec2(uv.x,1.-uv.y)*whole; rgb = 1.-(1.-rgb)*exp(-star.z*starGlare(pixel)-2.6*sqrt(star.z)*starShafts(pixel)); }
  rgb *= 1.-.17*dot(uv-.5,uv-.5);
  // With the star gone the eye opens, and everything that is weak comes up a little.
  // Its steps of colour are finer than one can see, but not once it is brighter, so a grain of one step lies over them.
  vec3 grain = fract(sin(vec3(dot(gl_FragCoord.xy,vec2(12.9898,78.233)),dot(gl_FragCoord.xy,vec2(39.346,11.135)),dot(gl_FragCoord.xy,vec2(73.156,52.235))))*43758.5453)-.5;
  rgb = 1.-pow(1.-clamp(rgb+grain*1.5/255.,0.,1.),vec3(1.10+.72*opened));
  color = vec4(rgb,1.);
}`;

/** TRACED: with the traces of what moves fast. Then `develop` wants to know how. */
export function createFinish(gl, later, { small = false, traced = false } = {}) {
  const passes = { bright:later(gl, brightShader), finish:later(gl, finishShader(small ? 12 : 24, traced)) }, reach = gl.createFramebuffer(); let made;
  const at = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const picture = (format, width, height, levels) => { const image = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, image); gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height); for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value); return image; };
  const forget = () => { if (made) { gl.deleteTexture(made.frame); gl.deleteTexture(made.light); } made = undefined; };
  return {
    waitsFor:Object.values(passes),
    /** Develops what has been drawn so far, in its place. TAKEN is a picture that somebody has already, with its depth, and MOVES are the numbers for `traces`. */
    develop({ star, opened, taken, moves }) {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, w = W >> 2, h = H >> 2;
      gl.activeTexture(gl.TEXTURE0);
      if (made?.W !== W || made.H !== H) { forget(); made = { W, H, frame:taken ? null : picture(target ? gl.RGBA8 : gl.RGB8, W, H, 1), light:picture(gl.RGBA8, w, h, 1+Math.floor(Math.log2(Math.max(w, h)))) }; }
      const cropped = gl.isEnabled(gl.SCISSOR_TEST), frame = taken?.image ?? made.frame;
      gl.bindTexture(gl.TEXTURE_2D, frame); if (taken) gl.generateMipmap(gl.TEXTURE_2D); gl.disable(gl.SCISSOR_TEST);
      // A sheet of its own can have several samples in a pixel, which only a blit puts together. A canvas has no alpha, which a blit does not allow.
      if (taken) ;
      else if (target) {
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, reach); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.frame, 0);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      } else gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, reach); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.light, 0); gl.viewport(0, 0, w, h);
      gl.useProgram(passes.bright.program); gl.uniform1i(at(passes.bright, 'frame'), 0); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); if (cropped) gl.enable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, made.light); gl.generateMipmap(gl.TEXTURE_2D);
      const p = passes.finish; gl.useProgram(p.program); gl.uniform1i(at(p, 'frame'), 0); gl.uniform1i(at(p, 'light'), 1); gl.uniform4fv(at(p, 'star'), star);
      if (moves) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, taken.deep); gl.uniform1i(at(p, 'deep'), 2); for (const name of ['look', 'lookBefore']) gl.uniformMatrix3fv(at(p, name), false, moves[name]); for (const name of ['from', 'fromBefore', 'shipMoved']) gl.uniform3fv(at(p, name), moves[name]); gl.uniform3fv(at(p, 'melts'), moves.melts); for (const name of ['lens', 'nearest']) gl.uniform1f(at(p, name), moves[name]); }
      gl.uniform1f(at(p, 'opened'), opened); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    release() { forget(); gl.deleteFramebuffer(reach); for (const { program } of Object.values(passes)) gl.deleteProgram(program); },
  };
}

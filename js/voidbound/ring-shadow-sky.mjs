import { toSky } from './fallen-light.mjs';
import { orbitPassing } from './planet.mjs';
import { createCathedralSheet, sheetReach } from './cathedral-sheet.mjs';

// The sky behind the ringed planet. Neither the gas nor the stars nor the shell around the star change here, so both are painted
// once: the sky on a plane that touches it in the middle of all that the two shots see, and the star on a picture of its own,
// because it stands a little nearer and drifts against the sky.

// That middle, what is to the right of it and what is above it, as directions near the planet, and how far the plane reaches.
const middle = [.15917, -.21236, .96414], right = [.94399, -.25320, -.21161], above = [.28906, .94382, .16016];
const least = [-1.13, -.77], most = [1.60, .83];
// The picture of the star shows so much to each side of its middle, in the units of the sky.
const starReach = 176;
export const skyPictures = ['space', 'alloy'];

const vec = v => `vec3(${v.map(n => n.toFixed(6)).join(',')})`, inSky = v => [0, 1, 2].map(i => toSky[i]*v[0]+toSky[3+i]*v[1]+toSky[6+i]*v[2]);
const spot = ([x, y]) => `vec2(${x.toFixed(4)},${y.toFixed(4)})`;

const head = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
uniform vec2 resolution;
uniform sampler2D basalt;
uniform sampler2D clouds;
uniform sampler2D nebula;
uniform sampler2D cyclone;
uniform sampler2D forms;
uniform sampler2D crust;
uniform sampler2D relief;
uniform bool compact;
uniform float focal;
uniform float count;
${orbitPassing.replace('place/2.060', `place/${(2*sheetReach).toFixed(3)}`).replace('< 1.0609', `< ${(sheetReach*sheetReach).toFixed(4)}`)}`; // the picture of cathedral-sheet.mjs reaches farther than the usual one
// Dark tones need fine steps, so the root of the light is kept.
const skyShader = `${head}
void main() {
  vec2 on = mix(${spot(least)},${spot(most)},uv);
  color = vec4(sqrt(1.-exp(-1.32*heavens(frameAt(normalize(${vec(inSky(middle))}+on.x*${vec(inSky(right))}+on.y*${vec(inSky(above))})),false))),1.);
}`;
// The star without the sky, and in alpha how much of the sky it lets through.
const starShader = `${head}
void main() {
  vec2 off = (uv*2.-1.)*${starReach.toFixed(1)};
  bool outside = length(off) > starRadius;
  vec3 rgb = outside ? shell(vec3(0.),off,-400.,true) : vec3(0.), glow = dawn(off,-400.)*1.7;
  vec2 place = turn(-.51)*off/shellRadius;
  float behind = outside ? shellAt(place,true).a : 1.;
  color = vec4(shell(1.-exp(-1.32*(rgb+glow)),off,-400.,false),(1.-behind)*(1.-shellAt(place,false).a)*exp(-1.32*glow.g));
}`;

/** Reads the sky in the direction RAY from near the planet, as light that has been exposed. It needs the uniforms time, focal and resolution. */
export const skyLook = `
uniform sampler2D skyPicture;
uniform sampler2D starPicture;
uniform mat3 skyward;
uniform bool starShows;
uniform float starLeft; // of its light, when its plates shut
// Where the star stands in the sky, see planetSun.
vec2 starStands() { return vec2(230.,260.)+vec2(9.,5.)*sin(time*.068); }
// The level of a picture with so many texels in one unit of the plane. It cannot be left to the card, because not every neighbour of a pixel asks.
float fineness(float texels) { return max(0.,log2(texels*1600./(focal*resolution.x))); }
vec3 skyAt(vec3 ray) {
  vec3 way = skyward*ray, moved = way;
  moved.xy += vec2(9.,-3.)*sin(time*.063)/1260.*way.z;
  vec2 on = vec2(dot(moved,${vec(inSky(right))}),dot(moved,${vec(inSky(above))}))/max(.1,dot(moved,${vec(inSky(middle))}));
  vec3 root = textureLod(skyPicture,(on-${spot(least)})/${spot(most.map((v, i) => v-least[i]))},fineness(float(textureSize(skyPicture,0).x)/${(most[0]-least[0]).toFixed(4)})-.6).rgb, seen = root*root;
  // Below the ring lies the emptier half of the sky.
  float left = mix(.30,1.,smoothstep(-.20,.03,ray.y));
  if (way.z <= .05) return seen*left*(1.+.5*seen*(1.-left));
  vec2 off = 1260.*way.xy/way.z-starStands();
  float away = length(off), limb = max(away-80.,0.);
  // Whoever looks into a bright star sees the space around it black.
  left *= mix(.16,1.,smoothstep(70.,560.,away));
  seen *= left*(1.+.5*seen*(1.-left));
  if (starShows && away < ${(starReach-2).toFixed(1)}) {
    vec4 star = textureLod(starPicture,off/${(2*starReach).toFixed(1)}+.5,fineness(float(textureSize(starPicture,0).x)*${(1260/(2*starReach)).toFixed(4)}));
    return star.rgb*starLeft+seen*star.a;
  }
  vec3 glow = vec3(1.,.27,.059)*.85*(.10/(1.+away*away/48400.)+.32/(1.+away*away/14400.))+vec3(.91,.46,.121)*1.7*(.50/(1.+limb*limb/1089.)+.30/(1.+limb*limb/36.));
  return 1.-(1.-seen)*exp(-1.32*starLeft*glow);
}`;

function picture(gl, format, width, height) {
  const image = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(Math.max(width, height))), format, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  return image;
}

/** Paints both. LATER compiles in the background, see preloadPass. */
export function createSky(gl, later, { small = false } = {}) {
  const size = small ? [1536, 900] : [3072, 1800], across = small ? 320 : 640, strips = small ? 4 : 10;
  const programs = { sky:later(gl, skyShader), star:later(gl, starShader) }, shell = createCathedralSheet(gl, (_, ...code) => later(gl, ...code)), framebuffer = gl.createFramebuffer(), images = {};
  // The shell hands its picture over in a map, which nobody else has to see.
  let own;
  function onto(image, [width, height], { program }, seen) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    gl.viewport(0, 0, width, height); gl.useProgram(program); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
    // Every sampler needs a unit of its own kind, even those that are not read.
    Object.entries(seen).forEach(([name, image], i) => { gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform1i(gl.getUniformLocation(program, name), i); });
    // A star is as wide as a few pixels of a film of this width.
    gl.uniform2f(gl.getUniformLocation(program, 'resolution'), small ? 1200 : 2300, 1); gl.uniform1f(gl.getUniformLocation(program, 'nearer'), 1);
  }
  const finish = image => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, image); gl.generateMipmap(gl.TEXTURE_2D); };
  const strip = i => textures => {
    images.skyPicture ??= picture(gl, gl.RGB10_A2, ...size);
    onto(images.skyPicture, size, programs.sky, { nebula:textures.get('space') });
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(size[1]*i/strips), size[0], Math.ceil(size[1]/strips)+1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  };
  const steps = [
    ...Array.from({ length:strips }, (_, i) => strip(i)),
    () => finish(images.skyPicture),
    () => shell.advance(),
    textures => { own = new Map(['alloy', 'space'].map(name => [name, textures.get(name)])); shell.expose(own, 0, small ? 512 : 1024, true); },
    () => { images.starPicture = picture(gl, gl.RGBA8, across, across); onto(images.starPicture, [across, across], programs.star, { shellPicture:own.get('shellPicture') }); gl.drawArrays(gl.TRIANGLES, 0, 3); finish(images.starPicture); shell.release(own); gl.deleteProgram(programs.sky.program); gl.deleteProgram(programs.star.program); gl.deleteFramebuffer(framebuffer); },
  ];
  return {
    images, waitsFor:[programs.sky, programs.star],
    /** Paints one part. True once all is there. */
    advance(textures) { if (steps.length && steps[0](textures) !== false) steps.shift(); return !steps.length; },
    release() { for (const image of Object.values(images)) gl.deleteTexture(image); },
  };
}

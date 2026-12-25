import { ashPicture, ashPlate, createPlumes, fireLight } from './ash-plumes.mjs';
import { blockPicture, blockPlate, nearPictures, nearPlates } from './broken-world.mjs';
import { paintedPlates } from './painted-plates.mjs';
import { orbitPassing } from './planet.mjs';
import { starInPicture, tellWay } from './orbit-view.mjs';
import { ringLight } from './fallen-light.mjs';
import { ringSheet, sheetPictures, sheetPlates } from './ring-sheet.mjs';
import { createStones, stonePicture, stonePlate } from './ring-stones.mjs';
import { wonders } from './ringed-wonders.mjs';

export { fallenAt, nearerBy, shutAt, starFree, starHere } from './fallen-light.mjs';

// On the way to the star the buoy passes the ringed planet. The camera follows her over its
// night side, out of its shadow and low over the ring. Lengths are those of fallen-light.mjs.

/** The sky, the planet and its ring for this camera. */
export const ringedShader = `#version 300 es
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
uniform sampler2D collector;
uniform sampler2D forms;
uniform sampler2D crust;
uniform sampler2D relief;
uniform bool compact;
uniform float count;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform float settled; // from the look of the planet afar to its own, see buoy-chase.mjs
uniform float free; // how much of the star the planet leaves in sight
${orbitPassing}
${ringLight}
vec3 exposed(vec3 rgb) { return 1.-exp(-rgb*1.32); }

vec3 farAway(vec3 ray) {
  vec3 way = skyward*ray;
  vec2 p = frameAt(way), sun = planetSun(0.,time), off = (p-sun)/nearer;
  // Below the ring lies the emptier half of the sky.
  vec3 rgb = heavens(p,false)*dazzled(off)*mix(1.,mix(.30,1.,smoothstep(-.20,.03,ray.y)),settled);
  if (way.z <= 0.) return exposed(rgb);
  if (length(off) > starRadius) rgb = shell(rgb,off,-400.,true);
  // Out here is no air that its light could hang in.
  rgb += dawn(off,-400.)*mix(1.,.45,settled*smoothstep(starRadius,starRadius+50.,length(off)));
  return shell(exposed(rgb),off,-400.,false);
}
${ringSheet}
uniform sampler2D ashBillows;
${fireLight}
${wonders}

// The first light comes through the valleys on the edge, and the dust that hangs around
// the planet shows it as shafts.
vec3 shafts(vec3 ray) {
  if (free <= 0. || free >= 1.) return vec3(0.);
  // They spread from the point of the edge where the star stands.
  vec3 middle = normalize(-from), past = starWay-dot(starWay,middle)*middle;
  float edge = asin(min(1.,1./length(from)));
  vec3 source = normalize(cos(edge)*middle+sin(edge)*normalize(past)), off = ray-source;
  vec2 q = vec2(dot(off,look[0]),dot(off,look[1]));
  float r = length(q), a = atan(q.y,q.x);
  float strands = textureLod(ashBillows,vec2(a*.42,.13+.02*time),0.).r*.6+textureLod(ashBillows,vec2(a*1.27,.61-.03*time),0.).r*.5;
  float outward = smoothstep(-.35,.5,dot(q/max(r,.001),normalize(vec2(dot(past,look[0]),dot(past,look[1])))));
  float strength = min(1.,free/.05)*exp(-3.2*free)*(1.-free);
  return vec3(1.,.62,.30)*strength*outward*(1.5*pow(strands,4.)*exp(-3.4*r)+.10*exp(-5.*r));
}

void main() {
  vec3 ray = look*normalize(vec3((uv-.5)*frame,focal));
  float pixel = frame.x/(resolution.x*focal);
  // How near the middle of the planet this ray comes, and where.
  float along = -dot(from,ray), near = length(from+along*ray), edge = pixel*along, hit = 1e9;
  // The mountains and torn plates on the horizon stand out against the light behind them.
  float ridge = 1.;
  if (along > 0. && abs(near-1.) < .03) {
    vec3 rim = normalize(from+along*ray);
    ridge += .125*standing(onMap(vec3(-rim.x,rim.y,-rim.z)),max(0.,log2(pixel*along*700.)));
    ridge += .0045*(textureLod(crustBlocks,rim.xy*1.9,max(0.,log2(pixel*along*2000.))).w-.5);
  }
  float body = along > 0. ? clamp((ridge-near)/edge+.5,0.,1.) : 0.;
  // The derivatives must not see the jump where the angle of the globe closes.
  float half_ = sqrt(max(0.,1.-near*near));
  vec3 m = normalize(from+(along-half_)*ray);
  vec3 g = vec3(-m.x,m.y,-m.z), gx = dFdx(g), gy = dFdy(g);
  float round = max(.02,dot(g.xz,g.xz)), tall = sqrt(max(.02,1.-g.y*g.y));
  globeX = vec2(dot(vec2(g.z,-g.x),gx.xz)/round/6.2831853,gx.y/tall/3.14159265);
  globeY = vec2(dot(vec2(g.z,-g.x),gy.xz)/round/6.2831853,gy.y/tall/3.14159265);
  if (body > 0.) hit = along-half_;
  // No sky behind the planet, but a little beyond its edge, for the pictures in it.
  vec3 rgb = along > 0. && near < ridge-4.*edge ? vec3(0.) : farAway(ray), sky = rgb;
  float ahead = max(0.,dot(ray,starWay));
  // Air that carries fine ash. With the star behind the planet a thin line of fire runs
  // along the edge, brightest where the star will come out.
  if (along > 0. && near > .97) {
    vec3 rim = normalize(from+along*ray);
    float height = max(0.,near-1.), low = smoothstep(-.20,.13,dot(rim,starWay)), a2 = ahead*ahead, near6 = a2*a2*a2;
    vec3 air = vec3(1.,.50,.18)*(1.5*exp(-170.*height)+.30*exp(-40.*height))+vec3(.42,.30,.50)*.10*exp(-20.*height);
    rgb += (1.-rgb)*(1.-exp(-air*low*(.10+.5*near6+2.2*near6*near6)*passing(rim)))*(1.-body);
    rgb += (1.-rgb)*(1.-exp(-coolHaze(height)))*(1.-body);
  }
  if (body > 0.) {
    // The ring throws its shadow on the ground, a soft one, because the star is wide.
    float through = -m.y/starWay.y, shade = passing(m), lit = dot(m,starWay);
    if (through > 0. && lit > -.12) shade *= exp(-2.2*laneAt(length((m+through*starWay).xz),.05).x);
    vec3 ground = groundNear(g,vec3(-starWay.x,starWay.y,-starWay.z),vec3(ray.x,-ray.y,ray.z),gx,gy,shade);
    float limb = pow(1.-clamp(-dot(m,ray),0.,1.),4.), day = smoothstep(-.16,.22,lit);
    ground = mix(ground,vec3(1.15,.62,.30)*passing(m)*(.01+1.1*day),.50*limb*(.05+.95*day));
    // An eruption lights the land around it.
    float fires = fireLight(m);
    if (fires > .003) ground += vec3(.95,.17,.022)*fires*(.25+2.25*rockAt(onMap(g)).r);
    rgb = mix(rgb,exposed(ground),body);
  }
  if (abs(ray.y) > 1e-5) {
    float way = -from.y/ray.y;
    if (way > 0. && way < hit) {
      vec4 ring = ringAt(ray,way,pixel);
      rgb = mix(rgb,ring.rgb,ring.a);
    }
  }
  rgb = mistOver(rgb,ray,hit,pixel);
  rgb += (1.-rgb)*(1.-exp(-shafts(ray)));
  if (settled < 1.) rgb = mix(ringedFrom(sky,from,ray,light,pixel),rgb,settled);
  color = vec4(rgb,1.);
}`;

/** The part of the globe that comes into view, as shares of its map, see brokenGround. */
const part = { from:[-.15,.14], to:[.55,.86] };
/** The pictures of this scene. They fit a film of any size. */
export const passingPictures = [...nearPictures, blockPicture, ...sheetPictures, ashPicture, stonePicture];
export function ringedPlates(gl, compile, compact) {
  return paintedPlates(gl, null, () => [...nearPlates(gl, compile, part, compact ? [2048, 1280] : undefined), blockPlate(gl, compile),
    ...sheetPlates(gl, compile, compact), ashPlate(gl, compile, compact), stonePlate(gl, compile)], compact ? 1e5 : 3e5, { anySize:true });
}
const samplers = { crustNear:nearPictures[0], reliefNear:nearPictures[1], crustBlocks:blockPicture,
  ringLanes:sheetPictures[0], ringRubble:sheetPictures[1], ashBillows:ashPicture };
/** Hands the pictures of this scene and its moment to the program of the shader. The first picture goes to UNIT. */
export function bindNear(gl, { program, uniforms }, textures, unit, standpoint) {
  const place = name => uniforms[name] ??= gl.getUniformLocation(program, name);
  gl.uniform4f(place('nearPart'), ...part.from, ...part.to);
  gl.uniform1f(place('free'), standpoint.free);
  gl.uniform1f(place('settled'), standpoint.settled);
  tellWay(gl, { program, uniforms }, standpoint);
  for (const [i, [name, picture]] of Object.entries(samplers).entries()) {
    gl.activeTexture(gl.TEXTURE0+unit+i);
    gl.bindTexture(gl.TEXTURE_2D, textures.get(picture));
    gl.uniform1i(place(name), unit+i);
  }
}
/** What stands before the sky and the ring: the plumes of the volcanoes, then the stones. See createStones. */
export function createSurroundings(gl, compile, view, lasts) {
  const plumes = createPlumes(gl, compile), stones = createStones(gl, compile, view, lasts);
  return (seconds, standpoint, textures) => {
    // From afar neither is large enough to be seen.
    if (standpoint.settled <= .02) return;
    plumes(seconds, standpoint, textures);
    stones(seconds, standpoint, textures);
  };
}
/** How the star dazzles here. No air spreads its light, so space stays black around it. */
export function glareHere(standpoint) {
  const [x, y, dazzle, wide] = starInPicture(standpoint);
  return [x, y, (1-.45*standpoint.settled)*dazzle, wide];
}

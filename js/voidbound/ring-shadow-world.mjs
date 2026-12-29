import { ashPicture, ashPlate, fireLight } from './ash-plumes.mjs';
import { blockPicture, blockPlate, globePlates, nearFace, nearPictures, nearPlates, nearWorld } from './broken-world.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { ringSheet, sheetPictures, sheetPlates } from './ring-sheet.mjs';
import { ringLight, taken } from './ring-shadow-light.mjs';
import { skyLook } from './ring-shadow-sky.mjs';
import { wonders } from './ringed-wonders.mjs';

// Clip 1's planet and ring for one more camera, behind the planet: everything is hers, only what the light from behind demands is
// changed. Lengths are those of fallen-light.mjs.

// The night side of the planet is not dead: between the plates of its crust the rock still glows, in some regions more and in others less.
const embers = `
    { vec3 q = g, qx = gx, qy = gy; mat2 back = turn(.014*time+1.1); q.xz = back*q.xz; qx.xz = back*qx.xz; qy.xz = back*qy.xz;
      vec3 share = pow(abs(q),vec3(12.)); share /= share.x+share.y+share.z;
      float wide = blocksAt(q*1.3,qx*1.3,qy*1.3,share).x, fine_ = blocksAt(q*4.1,qx*4.1,qy*4.1,share).x, alive = smoothstep(.16,.52,textureLod(clouds,q.xy*.43+q.z*vec2(.31,.17)+.2,4.5).r);
      ground += (vec3(.95,.15,.018)*(.34*pow(wide,3.)+.30*pow(fine_,3.)*(.15+wide))+vec3(.050,.010,.004)*(.4+wide))*(.05+1.1*alive*alive)*(1.-day); }
`;

const againstLight = 'mix(vec3(2.15,1.58,1.04),vec3(4.6,3.5,2.35),opened)*(.80+.75*pow(towards,6.))';
/** The sky, the planet and its ring for this camera. SKY is the text of another skyAt, which then tells in alpha where one sees it, GAIN how the ring shines in the light of the star, BELOW how much one sees of the planet through it, SHINE how much of its light falls on the planet, and SHEET another text of the ring itself. */
export const worldShader = (small, { sky = skyLook, gain = againstLight, seen = '1.', below = '1.', shine = 1, sheet = ringSheet } = {}) => `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
uniform vec2 resolution;
uniform sampler2D clouds;
uniform sampler2D crust;
uniform sampler2D relief;
uniform sampler2D ashBillows;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform float dims; // how much of the light of the star is gone
uniform float opened; // how far the eye has opened for the weaker light, once the star is gone
const vec2 frame = vec2(1600.,900.);
float sunlight() { return 1.; }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }
${latticeNoise}
float noise(vec2 p) {
  vec4 n = lattice(floor(p)); vec2 f = fract(p); f = f*f*(3.-2.*f);
  vec2 row = mix(n.xz,n.yw,f.x); return mix(row.x,row.y,f.y);
}
// The part of a band from FROM to TO that falls into a pixel as wide as BLUR.
float band(float orbit, float from, float to, float blur) { return clamp((orbit-from)/blur+.5,0.,1.)-clamp((orbit-to)/blur+.5,0.,1.); }
vec3 exposed(vec3 rgb) { return 1.-exp(-rgb*1.32); }
${nearWorld}
${ringLight}
${sky}
${sheet}
${fireLight}
${wonders}
// Weak computers see two sheets of the mist instead of four.
vec3 thinMist(vec3 rgb,vec3 ray,float before,float pixel) {
  if (ray.y < -1e-4) for (int k=1;k<4;k+=2) { vec4 sheet = mistSheet(ray,.008+.020*float(k)+.004*float(k*k),float(k),before,pixel); rgb = mix(rgb,1.-exp(-1.32*sheet.rgb),1.-(1.-sheet.a)*(1.-sheet.a)); }
  return rgb;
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
    ridge += .0125*standing(onMap(vec3(-rim.x,rim.y,-rim.z)),max(0.,log2(pixel*along*700.)));
    ridge += .0011*(textureLod(crustBlocks,rim.xy*1.9,max(0.,log2(pixel*along*2000.))).w-.5);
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
  vec3 rgb = along > 0. && near < ridge-4.*edge ? vec3(0.) : skyAt(ray);
  float ahead = max(0.,dot(ray,starWay)), clear_ = 1.;
  // Air that carries fine ash. With the star behind the planet a thin line of fire runs
  // along the edge, brightest where the star will come out.
  if (along > 0. && near > .97) {
    vec3 rim = normalize(from+along*ray);
    float height = max(0.,near-1.), low = smoothstep(-.20,.13,dot(rim,starWay)), a2 = ahead*ahead, near6 = a2*a2*a2;
    vec3 air = vec3(1.,.50,.18)*(1.5*exp(-170.*height)+.30*exp(-40.*height))+vec3(.42,.30,.50)*.10*exp(-20.*height);
    // It is dusty air, not a line: banks of ash hang in it, and it is thickest where the star goes down.
    vec3 up_ = normalize(starWay+normalize(from)*dot(starWay,normalize(-from))); float side = dot(rim,up_), core = exp((side-1.)*16.), bow = exp((side-1.)*3.);
    float turned = atan(dot(rim,look[1]),dot(rim,look[0])), banks = .35+1.3*noise(vec2(turned*8.,3.))*(.5+noise(vec2(turned*27.,7.)));
    vec3 dusty = vec3(1.,.44,.135)*(1.05*exp(-150.*height)+.62*exp(-58.*height))+vec3(.80,.33,.17)*.46*exp(-23.*height);
    rgb += (1.-rgb)*(1.-exp(-dusty*(.035+1.10*bow*bow+1.9*core)*mix(banks,1.,.6*core)*mix(1.,1.7,opened)*(1.-${taken}*dims)))*(1.-body);
    rgb += (1.-rgb)*(1.-exp(-coolHaze(height)*vec3(1.9,.72,.34)*(1.-${taken}*dims)))*(1.-body); // from behind the haze is rose gold, not blue
  }
  if (body > 0.) {
    // The ring throws its shadow on the ground, a soft one, because the star is wide.
    float through = -m.y/starWay.y, shade = passing(m), lit = dot(m,starWay);
    if (through > 0. && lit > -.12) shade *= exp(-2.2*laneAt(length((m+through*starWay).xz),.05).x);
    vec3 ground = groundNear(g,vec3(-starWay.x,starWay.y,-starWay.z),vec3(ray.x,-ray.y,ray.z),gx,gy,shade);
    vec3 up_ground = normalize(starWay+normalize(from)*dot(starWay,normalize(-from)));
    float limb = pow(1.-clamp(-dot(m,ray),0.,1.),4.), day = smoothstep(-.16,.22,lit);
    ground = mix(ground,vec3(1.15,.62,.30)*(.01+1.1*day),.50*limb*(.05+.95*day));
    // The plates of the crust can always be made out: by the lit ring, and by the embers between them.
    vec2 onGlobe = onMap(g);
    vec3 fill = rockAt(onGlobe).rgb;
#ifdef FILM_DETAIL
    if (filmDetail() > 0.) fill *= mix(1.,ledgeLight(formAt(onGlobe)),.73);
#endif
    ground += fill*vec3(1.55,.84,.70)*(vec3(.105,.060,.040)+vec3(.10,.075,.055)*exp(-7.*m.y*m.y)*(.4+.6*max(0.,dot(m,up_ground))))${shine === 1 ? '' : `*${shine.toFixed(2)}`};
${embers}    // An eruption lights the land around it.
    float fires = fireLight(m);
    if (fires > .003) ground += vec3(.95,.17,.022)*fires*(.25+2.25*rockAt(onMap(g)).r);
    rgb = mix(rgb,exposed(ground),body); clear_ *= 1.-body;
  }
  if (abs(ray.y) > 1e-5) {
    float way = -from.y/ray.y;
    if (way > 0. && way < hit) {
      vec4 ring = ringAt(ray,way,2.*pixel);
      // Seen against the light the same ring shines brighter and more golden. In the shadow it is a dark band before the planet.
      vec2 there = (from+way*ray).xz; float lit = starAt(vec3(there.x,0.,there.y)), towards = max(0.,dot(ray,starWay));
      float orbit = length(there), inside = smoothstep(1.74,1.40,orbit);
      vec3 gain = mix(vec3(1.5,1.5,1.7),${gain},lit);
      ring.rgb = 1.-pow(max(vec3(0.),1.-ring.rgb),gain*mix(vec3(1.),vec3(1.15,.62,.34),inside*lit));
      ring.rgb *= mix(vec3(1.),mix(vec3(1.,.93,.80),vec3(1.,.60,.34),inside),lit);
      ring.rgb *= 1.-${taken}*dims*lit;
      // Only a little light of the bright side leaks through to where a lane ends.
      vec2 beside = laneAt(orbit+.012,.006); ring.rgb += (1.-lit)*vec3(.020,.017,.018)*(clamp(1.5*abs(beside.x-laneAt(orbit,.006).x),0.,1.)+.35)*smoothstep(1.2,1.4,orbit)*smoothstep(2.34,2.2,orbit);
      ring.a = 1.-pow(1.-min(ring.a,.999),mix(11.,1.25,lit));
      // In the shade its gaps stay closed too: only a very faint glow of the lava comes through.
      ring.a = max(ring.a,.965*(1.-lit)*smoothstep(1.24,1.30,orbit)*smoothstep(2.34,2.26,orbit));
      ${below === '1.' ? '' : `rgb *= mix(vec3(1.),${below},smoothstep(1.30,1.42,orbit)*smoothstep(2.34,2.28,orbit));\n      `}rgb = mix(rgb,ring.rgb,ring.a); clear_ *= 1.-ring.a;
    }
  }
  color = vec4(${small ? 'thinMist' : 'mistOver'}(rgb,ray,hit,pixel),${seen});
}`;

export const worldPictures = ['clouds'];
const samplers = { crust:'crust', relief:'relief', crustNear:nearPictures[0], reliefNear:nearPictures[1], crustBlocks:blockPicture, ringLanes:sheetPictures[0], ringRubble:sheetPictures[1], ashBillows:ashPicture };
/** The maps of the planet and the ring, for paintedPlates. */
export function worldPlates(gl, compile, small) {
  const size = small ? [1024, 640] : hasFilmDetail(gl) ? [3072, 1920] : [2048, 1280];
  return [...globePlates(gl, compile, small), ...nearPlates(gl, compile, nearFace(gl), size), blockPlate(gl, compile),
    ...sheetPlates(gl, compile, small), ashPlate(gl, compile, small)];
}

/** Hands the camera, the time and the maps to the program of worldShader. UNIFORM finds the place of a name in it. */
export function aimWorld(gl, uniform, seconds, { from, look, focal, opened, dims = 0, plates = 0, skyward, glare }, maps, { skyPicture, starPicture }, clouds) {
  const part = nearFace(gl);
  gl.uniform1f(uniform('time'), seconds); gl.uniform2f(uniform('resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.uniform3fv(uniform('from'), from); gl.uniformMatrix3fv(uniform('look'), false, look); gl.uniformMatrix3fv(uniform('skyward'), false, skyward);
  gl.uniform1f(uniform('focal'), focal); gl.uniform1f(uniform('opened'), opened); gl.uniform1f(uniform('dims'), dims); gl.uniform1i(uniform('starShows'), glare > 0 ? 1 : 0); gl.uniform1f(uniform('starLeft'), 1-taken*plates);
  gl.uniform4f(uniform('nearPart'), ...part.from, ...part.to);
  const seen = [['clouds', clouds], ['skyPicture', skyPicture], ['starPicture', starPicture], ...Object.entries(samplers).map(([name, picture]) => [name, maps.get(picture)])];
  seen.forEach(([name, image], unit) => { gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform1i(uniform(name), unit); });
}

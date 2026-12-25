import { blows, inShot } from './clip-clock.mjs';
import { ringLight } from './fallen-light.mjs';
import { aim } from './orbit-view.mjs';

// What the volcanoes of the broken world throw far above its horizon: columns of ash that
// spread out where the air ends, fire that lights them from below, and lightning in them.
// All of it is worked out where the ray passes the foot of a volcano.

/** Billows, wisps and jets on one tile, for paintedPlates. */
const billows = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
vec2 corner(vec2 cell, float cells, float layer) {
  uvec2 p = uvec2(ivec2(mod(cell,cells)+layer*vec2(137.,59.)));
  uvec2 h = p.x*uvec2(1597334677u,3812015801u)^p.y*uvec2(2798796415u,1114383182u);
  h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16;
  float a = float(h.x)*(6.2831853/4294967296.);
  return vec2(cos(a),sin(a));
}
float wave(vec2 p, float cells, float layer) {
  vec2 i = floor(p), f = p-i, u = f*f*f*(f*(f*6.-15.)+10.);
  float a = dot(corner(i,cells,layer),f), b = dot(corner(i+vec2(1.,0.),cells,layer),f-vec2(1.,0.));
  float c = dot(corner(i+vec2(0.,1.),cells,layer),f-vec2(0.,1.)), d = dot(corner(i+1.,cells,layer),f-1.);
  return 1.5*mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
}
void main() {
  vec2 at = origin+gl_FragCoord.xy*unit;
  float soft = 0., puffs = 0., wisps = 0., part = .5, cells = 4.;
  for (int i=0;i<7;i++) {
    float n = wave(at*cells,cells,float(i));
    soft += part*n;
    puffs += part*abs(n);
    wisps += part*wave(at*cells+.6*soft,cells,float(i)+9.);
    part *= .56;
    cells *= 2.;
  }
  // Drawn out along one side, for what shoots up.
  float jets = 0.;
  part = .5; cells = 16.;
  for (int i=0;i<4;i++) {
    float n = wave(at*vec2(cells,4.),cells,float(i)+20.);
    jets += part*(1.-abs(n)*1.6);
    part *= .55; cells *= 2.;
  }
  color = vec4(.5+.75*soft,clamp(1.15-1.9*puffs,0.,1.),.5+.75*wisps,clamp(jets*1.1-.1,0.,1.));
}`;
export const ashPicture = 'ash-billows';
export const ashPlate = (gl, compile, compact) => {
  const size = compact ? [512, 512] : [1024, 1024];
  return { name:ashPicture, painter:{ background:compile(gl, billows) }, size, corner:[0, 0], unit:size.map(v => 1/v), repeat:true };
};

// Two volcanoes on the horizon: where they stand, how high they throw their ash, a number of
// their own, how it is blown aside, and which of the blows of the music each of them answers.
const volcanoes = [
  { foot:[-.60,.76,-.24], size:.20, seed:.47, wind:-.34, blow:0 },
  { foot:[.80,.56,-.24], size:.155, seed:.81, wind:.26, blow:2 },
].map(({ foot, ...rest }) => ({ ...rest, foot:foot.map(v => v/Math.hypot(...foot)) }));

/** When lightning strikes in the ash, in which plume, and on which side. */
const strikes = [[1.70,0,-.10],[2.60,0,.12],[3.45,1,.04],[4.05,1,-.06]];

const list = (kind, all) => `${kind}[${all.length}](${all.join(',')})`;
const f = v => v.toFixed(4);
// How bright a volcano burns. It answers its blow of the music and calms down.
const burning = `
float burning(float blow, float number) {
  float since = time-blow;
  return .42+.10*sin(time*(5.+number)+3.*number)*sin(time*3.1)+(since > 0. ? 2.6*smoothstep(0.,.05,since)*exp(-1.5*since) : 0.);
}`;
const blowOf = ({ blow }) => f(inShot('past-the-rings', blows[blow]));
/** The light that the fires throw on the ground at a place M. It needs the uniform time. */
export const fireLight = `${burning}
float fireLight(vec3 m) {
  return ${volcanoes.map((v, i) => `burning(${blowOf(v)},${i}.)*exp(${f(-3.2/v.size)}*length(m-vec3(${v.foot.map(f)})))`).join('+')};
}`;
const volcanoTable = `${burning}
const vec4 volcano[${volcanoes.length}] = ${list('vec4', volcanoes.map(v => `vec4(${v.foot.map(f)},${f(v.size)})`))};
const vec3 temper[${volcanoes.length}] = ${list('vec3', volcanoes.map(v => `vec3(${f(v.seed)},${f(v.wind)},${blowOf(v)})`))};`;

const camera = `#version 300 es
precision highp float;
precision highp int;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform float time;`;
// Each plume stands on a sheet through the foot of its volcano that faces the camera.
const vertex = `${camera}
${volcanoTable}
const vec2 corners[6] = vec2[6](vec2(-1.,0.),vec2(1.,0.),vec2(1.),vec2(-1.,0.),vec2(1.),vec2(-1.,1.));
flat out int number;
out vec3 toward;
void main() {
  number = gl_InstanceID;
  vec4 mine = volcano[number];
  vec2 corner = corners[gl_VertexID];
  vec3 side = normalize(cross(mine.xyz,mine.xyz-from));
  toward = mine.xyz+mine.w*(side*corner.x*1.35+mine.xyz*mix(-.25,1.25,corner.y))-from;
  vec3 eye = toward*look;
  gl_Position = vec4(eye.xy*focal/vec2(800.,450.),0.,eye.z);
}`;
const fragment = `${camera}
flat in int number;
in vec3 toward;
out vec4 color;
uniform sampler2D ashBillows;
uniform float settled;
${ringLight}
${volcanoTable}
const vec3 strike[${strikes.length}] = ${list('vec3', strikes.map(v => `vec3(${v.map(f)})`))};
// How thick the ash is at a place P: x to the side, y up and z away from the camera, in
// heights of the plume. The billows are cut from a tile that is laid through it two ways.
float ashAt(vec3 p, float seed, float wind) {
  // A column of smoke that widens on its way up. The wind up there bends it over more and more
  // and carries it off, until nothing is left of it. It has no edge anywhere, or it would look like
  // a solid thing.
  float up = max(p.y,0.), round = length(vec2(p.x-wind*1.5*up*up,p.z)), wide = .050+.15*up+.26*up*up;
  if (round > 1.5*wide || p.y < -.05 || up > 1.15) return 0.;
  float rise = .050*time;
  vec2 one = vec2(p.x+.45*p.z,p.y)*.62+vec2(seed,-rise), two = vec2(p.z-.35*p.x,p.y)*.62+vec2(seed+.41,-rise);
  float puffs = .5*(textureLod(ashBillows,one,2.).g+textureLod(ashBillows,two,2.).g);
  float small = .5*(textureLod(ashBillows,one*3.1,2.5).g+textureLod(ashBillows,two*3.1,2.5).g);
  float fades = 1.-smoothstep(.30,1.10,up), body = 1.-round/wide;
  return smoothstep(-.10,1.15,1.05*body+2.0*(.58*puffs+.42*small-.56)+.25)*fades*fades*smoothstep(-.03,.10,p.y)*smoothstep(-.5,.1,body);
}
// Colour and cover of one plume, and the fire in it. The ray passes its foot at WAY.
vec4 plume(int i, vec3 ray, out float way, out vec3 blaze) {
  vec3 foot = volcano[i].xyz, side = normalize(cross(foot,ray)), deep = cross(side,foot);
  float s = volcano[i].w, seed = temper[i].x, wind = temper[i].y, fire = burning(temper[i].z,float(i));
  if (dot(deep,ray) < 0.) deep = -deep;
  way = dot(foot-from,ray);
  vec3 off = (from+way*ray-foot)/s, middle = vec3(dot(off,side),dot(off,foot),dot(off,deep));
  vec3 step_ = vec3(dot(ray,side),dot(ray,foot),dot(ray,deep));
  vec3 star = normalize(vec3(dot(starWay,side),dot(starWay,foot)+.25,dot(starWay,deep)));
  float ahead = max(0.,dot(ray,starWay)), open = starAt(foot*(1.+.8*s))*passing(foot);
  blaze = vec3(0.);
  if (way < 0. || middle.y < -.25 || abs(middle.x) > 1.4) return vec4(0.);
  // From the front to the back through the cloud. Each step is lit by the fire below, by the
  // star behind and a little by the sky, as far as the ash around it lets the light through.
  const int steps = 11;
  float left = 1., length_ = 1.10/float(steps);
  vec3 sum = vec3(0.);
  for (int k=0;k<steps;k++) {
    vec3 p = middle+step_*((float(k)+.5)*length_-.55);
    float thick = ashAt(p,seed,wind);
    if (thick < .01) continue;
    float low = ashAt(p-vec3(.25*p.x,.10,.25*p.z),seed,wind), lit = ashAt(p+.10*star,seed,wind);
    float far = length(p*vec3(.8,1.,.8));
    vec3 below = vec3(2.3,.42,.050)*fire*(1.1*exp(-4.2*far)+.42*exp(-1.6*far))*(.10+1.25*exp(-2.6*low));
    vec3 day = vec3(1.05,.70,.42)*open*(.05+.95*exp(-2.8*lit))*(.35+1.5*ahead*ahead*ahead);
    float cover = 1.-exp(-9.5*thick*length_);
    sum += left*cover*(vec3(.24,.205,.185)*day+vec3(.60,.52,.48)*below+vec3(.0042,.0055,.0095));
    left *= 1.-cover;
    if (left < .03) break;
  }
  // What the volcano throws flies in arcs. Two of them lead through each place: one that is
  // on its way up there and one that falls again. It has cooled before it is down.
  float h = middle.y, u = middle.x, throws = .16+.10*fire, room = 4.*throws*(throws-h)-u*u;
  if (room > 0. && h > 0.) for (int k=0;k<2;k++) {
    float slope = (2.*throws+(k == 0 ? 1. : -1.)*sqrt(room))/max(abs(u),.0015), angle = 1.5708-atan(slope);
    float since = abs(u)*sqrt(1.+slope*slope)/sqrt(throws);
    float clots = textureLod(ashBillows,vec2(sign(u)*angle*.9+seed,.30*since-.42*time),0.).a;
    float fast = textureLod(ashBillows,vec2(sign(u)*angle*2.3+seed*2.,.7*since-.95*time),1.).a;
    float hot = pow(clots,3.)*pow(fast,2.)*exp(-15.*angle*angle)*exp(-1.6*since)*smoothstep(0.,.10,room/(throws*throws))*smoothstep(0.,.11,h+.05*exp(-300.*u*u));
    blaze += mix(vec3(2.3,.32,.025),vec3(3.2,1.7,.5),clamp(hot*fire,0.,1.))*hot*fire*3.4;
  }
  float far = u*u+h*h;
  blaze += vec3(1.8,.40,.06)*fire*(.55*exp2(-far*260.)+.10*exp2(-far*22.))*smoothstep(-.24,-.02,h);
  // Lightning lights the cloud from inside.
  for (int k=0;k<${strikes.length};k++) {
    float since = time-strike[k].x;
    if (int(strike[k].y) != i || since < 0. || since > .30) continue;
    vec2 aside = vec2(u-wind*.7-strike[k].z,h-.78);
    blaze += exp(-11.*since)*vec3(.34,.38,.62)*(1.-left)*exp(-9.*dot(aside,aside));
  }
  // The ash hides most of the fire behind it.
  blaze *= mix(.35,1.,left);
  return vec4(sum,1.-left);
}
void main() {
  vec3 ray = normalize(toward), blaze;
  float way;
  vec4 ash = plume(number,ray,way,blaze);
  // The ground in front hides what is behind it, and the glow fades into it.
  float along = -dot(from,ray), near = length(from+along*ray), edge = fwidth(near);
  float hit = along-sqrt(max(0.,1.-near*near)), body = smoothstep(1.006+edge,1.006-edge,near);
  float hidden = 1.-body*smoothstep(0.,.45,(way-hit)/volcano[number].w);
  ash *= hidden;
  blaze = 1.-exp(-blaze*hidden);
  color = vec4((1.-exp(-1.32*ash.rgb))*(1.-blaze)+blaze,1.-(1.-ash.a)*(1.-dot(blaze,vec3(.4,.4,.2))))*settled;
}`;

/** Draws the plumes over the sky and the planet. Nothing of the ring stands before them. */
export function createPlumes(gl, compile) {
  const pass = compile(gl, fragment, vertex), corners = gl.createVertexArray();
  if (!pass) throw new Error('Ash plumes unavailable');
  return (seconds, standpoint, textures) => {
    gl.useProgram(pass.program);
    aim(gl, pass, standpoint);
    gl.uniform1f(pass.uniforms.time, seconds);
    gl.uniform1f(pass.uniforms.settled ??= gl.getUniformLocation(pass.program, 'settled'), standpoint.settled);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, textures.get(ashPicture));
    gl.uniform1i(pass.uniforms.ashBillows ??= gl.getUniformLocation(pass.program, 'ashBillows'), 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(corners);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, volcanoes.length);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ZERO);
  };
}

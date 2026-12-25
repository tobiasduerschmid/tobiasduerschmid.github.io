import { orbitAround } from './planet.mjs';
import { inShot, phrase } from './clip-clock.mjs';
import { shellParts, starSize } from './shell-grid.mjs';
import { buildSets, light, numbers, solidFragment, solidVertex } from './shell-solid.mjs';
import { starSurface } from './star-surface.mjs';

// Close over the shell of the star. See shell-grid.mjs for the frame: the star is in the
// middle, the shell has a radius of 1 and the camera glides over its top.

/** When this picture is on the screen, by the clock of the shot. */
export const closeFrom = inShot('plates', phrase(3)), closeTo = inShot('plates', phrase(4));

const near = .002;
const camera = `
uniform mat3 look;
uniform vec3 from;
uniform float focal;
vec4 seen(vec3 place) {
  vec3 eye = (place-from)*look;
  return vec4(eye.xy*focal/vec2(800.,450.),eye.z-${near.toFixed(4)},eye.z);
}`;

const wholeFrame = `#version 300 es
precision highp float;
out vec2 uv;
uniform float lies; // the depth of the picture
void main() {
  uv = vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2));
  gl_Position = vec4(uv*2.-1.,lies,1.);
}`;

// Black space with the remnant, as the ship sees it, for a camera in the frame of the shell.
const heavensShader = `#version 300 es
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
uniform float count;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
${orbitAround}
void main() {
  vec3 ray = look*normalize(vec3((uv-.5)*frame,focal));
  // Beside the bright star the sky looks black.
  float beside = acos(clamp(dot(ray,-normalize(from)),-1.,1.));
  vec3 rgb = heavens(frameAt(ray),false)*mix(.10,1.15,smoothstep(.5,1.25,beside));
  color = vec4(1.-exp(-rgb*1.32),1.);
}`;

const starShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform float time;
uniform vec2 resolution;
${light}
${starSurface}
void main() {
  vec3 ray = look*normalize(vec3((uv-.5)*vec2(1600.,900.),focal));
  float ahead = -dot(from,ray);
  vec3 closest = from+ray*ahead;
  float off = length(closest), pixel = 1600./(resolution.x*focal)*ahead;
  float height = (off-starSize)/starSize;
  // The thin hot air over the edge, and the glare around it.
  vec3 air = vec3(1.,.36,.10)*(.95*exp(-max(0.,height)*60.)+.42*exp(-max(0.,height)*9.)+.14*exp(-max(0.,height)*2.6));
  // Flames stand on the edge, short ones everywhere, and here and there an arch of gas that the
  // magnetic field holds far above it.
  if (height > -.02 && height < .30 && ahead > 0.) {
    vec3 edge = closest/off;
    vec2 at = vec2(dot(edge,vec3(.62,.31,.72)),dot(edge,vec3(-.55,.80,.13)));
    float up = max(0.,height), sway = gasNoise(at*23.+vec2(.10*time,3.))-.5;
    vec2 lean = at+up*vec2(.9*sway,.6*sway);
    float tongues = gasNoise(lean*210.+vec2(0.,.5*time))*.6+gasNoise(lean*470.-vec2(.8*time,0.))*.4;
    float region = smoothstep(.52,.86,gasNoise(at*8.5+vec2(.02*time,17.))), tall = .010+.075*region;
    float flame = smoothstep(.30,.95,tongues+.45-up/tall)*exp(-up/(.55*tall));
    // The arches: where the threads of a slow noise cross a height that belongs to them.
    float high = .17*smoothstep(.60,.90,gasNoise(at*6.1+vec2(31.,.015*time))), bow = up/max(.001,high);
    float wander = gasNoise(vec2(dot(at,vec2(1.,.7))*38.,up*26.-.12*time))-.5;
    float arch = high > .02 ? exp(-pow((bow-1.+.55*wander)/.20,2.))*(.45+.9*gasNoise(lean*330.+vec2(.9*time,0.))) : 0.;
    air += vec3(1.5,.46,.10)*flame*1.5+vec3(1.25,.30,.075)*arch*.75;
  }
  if (ahead < 0.) air = vec3(0.);
  color = vec4(1.-exp(-1.32*air),0.);
  if (off < starSize+pixel) {
    float chord = sqrt(max(0.,starSize*starSize-off*off));
    vec3 n = (closest-ray*chord)/starSize;
    float level = clamp(chord/starSize,0.,1.);
    vec3 seen = starSurface(vec2(atan(n.x,n.y),n.z),level,pixel/starSize/max(.08,level),1.);
    float cover = clamp((starSize-off)/pixel+.5,0.,1.);
    color = mix(color,vec4(1.-exp(-1.32*seen),1.),cover);
  }
}`;

// One vane has not opened for a long time.
const stuck = '1,0,1';

// How the grid lies under the way of the camera: the trusses cross the picture aslant.
const heading = { heading:1.05, longitude:.12, latitude:.09 };
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** Draws the shell from close by. Its parts are built step by step, see `advance`. */
export function createShellClose(gl, compile) {
  const solid = compile(gl, solidFragment, solidVertex(camera)), sky = compile(gl, heavensShader, wholeFrame), star = compile(gl, starShader, wholeFrame);
  if (!solid || !sky || !star) throw new Error('Shell unavailable');
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const parts = shellParts(heading);
  let sets, building = buildSets(gl, ['vane','farVane','ridge','strut','farTruss','hub','farHub','collar']);

  /** Builds the next piece. True once all is there. */
  function advance() {
    const { done, value } = building?.next() ?? { done:true, value:sets };
    if (done) [sets, building] = [value, undefined];
    return done;
  }

  // Sorts what the camera can see into near and far shapes.
  function choose({ from, look, focal }) {
    const lists = {};
    const add = (name, part, nature) => (lists[name] ??= []).push(...numbers(part, nature));
    const inFrame = (middle, reach) => {
      const way = middle.map((v, i) => v-from[i]), x = dot(way, look.slice(0, 3)), y = dot(way, look.slice(3, 6)), z = dot(way, look.slice(6, 9));
      return z > -reach && Math.abs(x) < z*800/focal+reach*1.3 && Math.abs(y) < z*450/focal+reach*1.3;
    };
    const { vanes, ridges, struts, hubs, collars } = parts;
    const sort = (list, reach, fine, coarse, nature) => {
      for (const part of list) {
        if (!inFrame(part.middle, reach)) continue;
        const over = dot(part.middle, from), away = Math.hypot(...part.middle.map((v, i) => v-from[i]));
        add(away < 1.1 && over > .5 ? fine : coarse, part, nature(part, away));
      }
    };
    sort(vanes, .22, 'vane', 'farVane', (part, away) => [part.turn, part.name === stuck ? 1e3 : Math.min(1.6, 1.5*Math.max(0, away-.25)), 1, part.seed]);
    sort(ridges, .18, 'ridge', 'farTruss', part => [0, 0, 0, part.seed]);
    sort(struts, .15, 'strut', 'farTruss', part => [0, 0, 0, part.seed]);
    sort(hubs, .03, 'hub', 'farHub', part => [0, 0, 0, part.seed]);
    for (const collar of collars) add('collar', collar, [0, 0, 0, collar.seed]);
    sets.fill(lists);
  }

  function aim(pass, { from, look, focal }) {
    gl.useProgram(pass.program);
    gl.uniformMatrix3fv(place(pass, 'look'), false, look);
    gl.uniform3fv(place(pass, 'from'), from);
    gl.uniform1f(place(pass, 'focal'), focal);
  }
  function bind(pass, pictures) {
    Object.entries(pictures).forEach(([name, image], unit) => {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(place(pass, name), unit);
    });
    gl.activeTexture(gl.TEXTURE0);
  }

  /** The whole picture at SECONDS of the shot. SHUT is the count, 1 when a dim is deepest. */
  function draw(seconds, view, shut, textures) {
    while (!advance());
    choose(view);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    aim(solid, view);
    gl.uniform1f(place(solid, 'since'), seconds-closeFrom);
    gl.uniform1f(place(solid, 'pixelAt'), 1600/(gl.drawingBufferWidth*view.focal));
    gl.uniform1f(place(solid, 'shut'), shut);
    gl.uniform1f(place(solid, 'hanging'), 1);
    gl.uniform1f(place(solid, 'glare'), 0);
    gl.uniform1f(place(solid, 'seenDark'), 1);
    bind(solid, { alloy:textures.get('alloy'), nebula:textures.get('space') });
    sets.draw();
    aim(sky, view);
    bind(sky, { nebula:textures.get('space') });
    gl.uniform1f(place(sky, 'time'), seconds);
    gl.uniform1f(place(sky, 'lies'), 1);
    gl.uniform2f(place(sky, 'resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // The star with its glare, over what lies behind it.
    aim(star, view);
    const away = Math.hypot(...view.from), edge = (away*away-starSize*starSize)/away;
    gl.uniform1f(place(star, 'lies'), 1-near/(edge*.92));
    gl.uniform1f(place(star, 'time'), seconds);
    gl.uniform2f(place(star, 'resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.DEPTH_TEST);
  }
  let met = false;
  /** Lets the card meet the programs before the cut, in a corner that the far view then covers. */
  function meet(view, textures) {
    if (met || !advance()) return;
    met = true;
    gl.viewport(0, 0, 16, 9);
    draw(closeFrom, view, 1, textures);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }
  return { draw, meet };
}

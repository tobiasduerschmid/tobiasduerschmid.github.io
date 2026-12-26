import { builtAside } from './built-aside.mjs';
import { starFree } from './fallen-light.mjs';
import { starInPicture } from './orbit-view.mjs';
import { createPlainSheet } from './plain-sheet.mjs';
import { clockAt, flightView, inPicture, lasts, moon, shipAt } from './ring-flight-path.mjs';
import { createFlightShip, nearestStone, shipPictures, tidied } from './ring-flight-ship.mjs';
import { createFlightSky, flightSky, skyPictures } from './ring-flight-sky.mjs';
import { flightStones } from './ring-flight-stones.mjs';
import { createFinish } from './ring-shadow-finish.mjs';
import { taken } from './ring-shadow-light.mjs';
import { shareMaps } from './ring-shadow-maps.mjs';
import { ringSheet } from './ring-sheet.mjs';
import { createStones } from './ring-shadow-stones.mjs';
import { aimWorld, worldPictures, worldShader } from './ring-shadow-world.mjs';
import { preloadPass } from './shader-program.mjs';
import { closeDesign } from './wanderer-detail.mjs';
import { buildShip } from './wanderer-geometry.mjs';
import { uploadShip } from './wanderer.mjs';

// Across the rings. We glide along the hull of the Stargazer, she passes us, and the camera turns after her: low over the ring of the ringed planet she
// flies towards the small moon in its shadow. One shot, in one space: see ring-flight-path.mjs.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
// The moon: a small dark disc before the stars, with an edge of sunlight, and in its crater the light of the library.
const moonVertex = `${head}
uniform vec4 stands; // in the picture of 1600 x 900 from the upper left, how large the moon is there, and how large the part of the picture
out vec2 off;
const vec2 corners[6] = vec2[6](vec2(-1.),vec2(1.,-1.),vec2(1.),vec2(-1.),vec2(1.),vec2(-1.,1.));
void main() { off = corners[gl_VertexID]*stands.w/stands.z; gl_Position = vec4((stands.x+corners[gl_VertexID].x*stands.w)/800.-1.,1.-(stands.y-corners[gl_VertexID].y*stands.w)/450.,0.,1.); }`;
const moonFragment = `${head}
in vec2 off;
uniform vec4 stands;
uniform float shines, starlit, pixel; // the light in the crater, that of the star, and the size of a pixel
out vec4 color;
void main() {
  float r = length(off), edge = pixel/stands.z, disc = clamp((1.-r)/edge+.5,0.,1.);
  vec2 up = off-vec2(-.10,.50); float away = length(up*vec2(.75,1.5))*stands.z, wide = max(.95,.8*pixel);
  float up_ = sqrt(max(0.,1.-min(1.,r*r))), sun = dot(vec3(off,up_),vec3(.90,.22,-.38)), rough = .75+.25*sin(9.*off.x+4.*sin(7.*off.y));
  vec3 rock = (vec3(.040,.045,.060)*(.4+.6*up_)+vec3(1.4,1.02,.62)*starlit*smoothstep(-.02,.42,sun))*rough;
  // The crater lies near its upper edge and is seen aslant. What comes out of it lights the rock around and a little haze.
  vec3 gold = vec3(1.,.70,.28)*(5.*exp(-away*away/(3.2*wide*wide))+1.3*disc*exp(-away/3.4))+vec3(1.,.55,.18)*(.50*exp(-away/6.)+.16*exp(-away/26.));
  vec3 lit = 1.-exp(-1.32*(rock*disc+gold*shines*(1.-smoothstep(.7*stands.w,stands.w,r*stands.z))));
  color = vec4(lit,disc);
}`;

// From so near the stones on the tile of the ring would be flat spots. So the large ones step back for two finer layers.
const changed = (text, pairs) => pairs.reduce((all, [from, to]) => { if (!all.includes(from)) throw new Error('The ring has changed: '+from.slice(0, 40)); return all.replace(from, () => to); }, text);
const nearSheet = changed(ringSheet, [
  ['small = textureGrad(ringRubble,st*53.7+.37,sx*86.,sy*86.);', 'small = textureGrad(ringRubble,st*53.7+.37,sx*86.,sy*86.), least = textureGrad(ringRubble,st.yx*vec2(163.,-163.)+.61,sx.yx*vec2(200.,-200.),sy.yx*vec2(200.,-200.)), finest = textureGrad(ringRubble,st*mat2(.8,.6,-.6,.8)*471.+.23,sx*mat2(.8,.6,-.6,.8)*560.,sy*mat2(.8,.6,-.6,.8)*560.);'],
  ['for (int i=0;i<2;i++) {\n    vec4 of = i == 0 ? large : small;', 'for (int i=0;i<3;i++) {\n    vec4 of = i == 0 ? small : i == 1 ? least : finest;'],
  ['(i == 0 ? .44 : .72)*there', '(i == 0 ? .07 : i == 1 ? .30 : .55)*there'],
  // Hundreds of fine lanes, down to what a pixel can still show, with gaps between them through which one sees the night.
  ['vec4 ringAt(vec3 ray', `float fineLanes(float orbit, float blur) {
  float all = 1.; vec2 size = vec2(270.,.95);
  for (int i=0;i<5;i++) { float n = noise(vec2(orbit*size.x,31.+7.*float(i))); all *= 1.+size.y*(2.*smoothstep(.20,.80,n)-1.)*smoothstep(.55,.15,blur*size.x); size *= vec2(2.6,.86); }
  return all;
}
vec4 ringAt(vec3 ray`],
  ['  matter = 1.25*pow(matter/1.25,1.45);', '  matter *= fineLanes(orbit,radial); if (matter < .0003) return vec4(0.);\n  matter = 1.25*pow(matter/1.25,1.30);'],
  // Ice and pale dust in white gold where the ring is far from the planet, rust and embers near it.
  ['vec3 tint = ringTint(orbit,lane.y);', 'vec3 tint = ringTint(orbit,lane.y); tint = mix(tint,vec3(1.,.79,.54)*(.35+1.1*lane.y),.62*smoothstep(1.40,1.80,orbit));'],
  ['float scatter = .075+', 'float scatter = .135+'],
  // Here and there a flat face of ice throws the star right at us.
  ['  return vec4(1.-exp(-1.32*seen.rgb),seen.a);', '  seen.rgb += light*vec3(9.,7.2,4.6)*(smoothstep(.90,.96,finest.w)*finest.y*finest.z+.7*smoothstep(.92,.97,least.w)*least.y*least.z)*smoothstep(.05,.5,crowd);\n  return vec4(1.-exp(-1.32*seen.rgb),seen.a);'],
  // In the shadow of the planet the ring has the blue of the sky, beside the gold of its lit side.
  ['ringEmber(orbit)+vec3(.018,.025,.044)', 'ringEmber(orbit)*.9+vec3(.020,.042,.095)'],
]);

/** SMALL is for weak computers. */
export function createRingFlight(gl, compile, { small = false } = {}) {
  const later = preloadPass, maps = shareMaps(gl, later, small), flat = createPlainSheet(gl, later), finish = createFinish(gl, later, { small, traced:true }), sky = createFlightSky(gl, later, { small });
  const world = later(gl, worldShader(small, { sky:flightSky, seen:'clear_', gain:'vec3(3.5,2.7,1.85)', below:'vec3(.24,.10,.04)', shine:3.4, sheet:nearSheet })), moonPass = later(gl, moonFragment, moonVertex);
  const stones = createStones(gl, later, { view:flightView, from:0, to:lasts, way:undefined, small, clock:0, nearest:nearestStone, swarm:flightStones, looks:80, shadows:false });
  const waitsFor = [...maps.waitsFor, ...finish.waitsFor, ...stones.waitsFor, world, moonPass]; let ship, hull, sheet, compiled = false;
  const wait = passes => { compiled = false; Promise.all(passes.map(pass => pass.settled)).then(() => { compiled = true; }); };
  wait(waitsFor);
  const model = builtAside(new URL('./model-worker.mjs', import.meta.url), { scene:'close-ship' }, () => buildShip(closeDesign));
  const parts = [
    () => sky.advance(), () => stones.advance(), () => { if (!model.result) return false; hull = uploadShip(gl, tidied(model.result)); return true; },
    () => compiled, () => { ship = createFlightShip(gl, later, { hull, small }); wait(ship.waitsFor); return true; }, () => compiled, textures => maps.advance(textures),
  ];
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name), inWorld = name => place(world, name);
  function forget() { if (!sheet) return; for (const one of [sheet.colour, sheet.depth]) gl.deleteRenderbuffer(one); for (const one of [sheet.image, sheet.deep]) gl.deleteTexture(one); for (const one of [sheet.sampled, sheet.together]) gl.deleteFramebuffer(one); sheet = undefined; }
  /** The sheet on which all is put together, with four samples in a pixel, and one that takes the picture with its depth. */
  function room(width, height) {
    if (sheet?.width === width && sheet.height === height) return;
    forget(); const samples = small ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const part = format => { const buffer = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, buffer); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height); return buffer; };
    const picture = (format, filter) => { const image = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, image); gl.texStorage2D(gl.TEXTURE_2D, filter === gl.NEAREST ? 1 : 1+Math.floor(Math.log2(width)), format, width, height); for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value); return image; };
    sheet = { width, height, colour:part(gl.RGBA8), depth:part(gl.DEPTH_COMPONENT24), image:picture(gl.RGBA8, gl.LINEAR), deep:picture(gl.DEPTH_COMPONENT24, gl.NEAREST), sampled:gl.createFramebuffer(), together:gl.createFramebuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.sampled); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, sheet.colour); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sheet.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.together); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet.image, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sheet.deep, 0);
  }
  function drawMoon(t, dims, plates) {
    const [x, y, z, focal] = inPicture(t, moon.at), size = focal*moon.size/z; if (z < 0 || x < -120 || x > 1720) return;
    gl.useProgram(moonPass.program); gl.uniform4f(place(moonPass, 'stands'), x, y, size, 90); gl.uniform1f(place(moonPass, 'shines'), .13+1.07*plates); gl.uniform1f(place(moonPass, 'starlit'), 1-taken*dims); gl.uniform1f(place(moonPass, 'pixel'), 1600/gl.drawingBufferWidth);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO);
  }
  return {
    pictures:[...new Set([...skyPictures, ...worldPictures, ...shipPictures])],
    /** One step of the preparation. True once all is ready. */
    advance(textures) { if (parts.length && parts[0](textures)) parts.shift(); return !parts.length; },
    /** SECONDS are those since the cut. DIMS is how much of the star's light everything around it loses, PLATES how far its plates are shut. */
    draw(seconds, textures, { dims = 0, plates = dims } = {}) {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, view = flightView(seconds, dims, plates), clock = clockAt(seconds);
      ship.expose(seconds, textures, { dims, starlit:starFree(shipAt(seconds)) });
      room(W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.sampled); gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(null);
      flat.paint(() => { gl.useProgram(world.program); aimWorld(gl, inWorld, clock, view, maps.maps, { skyPicture:textures.get('space'), starPicture:textures.get('space') }, textures.get('clouds')); sky.tell(inWorld); gl.drawArrays(gl.TRIANGLES, 0, 3); sky.drawStars(view); drawMoon(seconds, dims, plates); });
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); flat.lay();
      // From here on alpha says where the ship is.
      gl.colorMask(false, false, false, true); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true);
      ship.draw(seconds, textures); gl.viewport(0, 0, W, H);
      stones.draw(seconds, clock, view, maps.maps, { over:true });
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sheet.sampled); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sheet.together); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H);
      const [x, y, strong, wide] = starInPicture(view), before = flightView(seconds-shutter);
      finish.develop({ star:[x, y, .4*strong*view.glare, wide], opened:0, taken:sheet, moves:{ look:view.look, from:view.from, lookBefore:before.look, fromBefore:before.from, shipMoved:shipAt(seconds).map((v, i) => v-shipAt(seconds-shutter)[i]), lens:view.focal, nearest:nearestStone, melts:meltsAt(seconds) } });
      gl.activeTexture(gl.TEXTURE0);
    },
    release() { model.cancel(); forget(); for (const one of [flat, maps, finish, stones, sky, ship]) one?.release(); for (const { program } of [world, moonPass]) gl.deleteProgram(program); },
  };
}
// Measured: no field of the picture has more than .22 of it flashing (WCAG 2.3.1 allows .25).
// Her bright name and windows are right before us at the cut. Later there is room for more contrast.
const meltsAt = seconds => { const t = Math.min(1, Math.max(0, (seconds-.25)/1.)), later = t*t*(3-2*t); return [.36, 1-.06*later, .155+.035*later]; };
/** So long the shutter is open, in seconds. */
const shutter = 1/120;

import { uniformLocation } from './shader-program.mjs';
import { glassOutline } from './bridge-glass.mjs';
import { latticeNoise } from './orbit-noise.mjs';

// The bridge of the painting as a room: its shapes as masks, its depth for light and shadow, and the tools of the pictures
// that light it anew (gold-bridge.mjs, main-screen.mjs).

// The painting is this wide and high. All places below are pixels of it, y down.
export const plate = [1672, 941];
export const outline = points => 'M'+points.map(p => p.join(' ')).join('L')+'Z';

export const chairLine = [[782.9,497.2],[888.6,497.1],[896.6,514.4],[917.4,538.3],[917,585],[921,600],[925,612],[934,630],[968,629],[980,641],[983,668],[977,673],[960,740],[941,746],
  [956,749],[968,760],[969,777],[894,788],[779,788],[702,777],[703,759],[715,750],[731,746],[715,742],[706,740],[694,673],[690,668],[693,637],[706,629],[738,630],[747,612],[751,600],[755,583],[755,537.8],[776.1,514.8]];
// Sophia at the lit console with her stool, seen from behind: the outline of the still in night-watch.mjs.
const sheLine = [[260,769],[240,769],[234,768],[232,766],[234,764],[240,763],[238,762],[233,762],[232,761],[232,758],[236,755],[236,754],[233,745],[230,720],
  [225,706],[227,702],[232,692],[237,688],[241,681],[244,672],[244,664],[243,661],[239,665],[239,667],[238,670],[229,672],[225,671],[224,669],
  [222,666],[222,664],[241,639],[248,635],[256,633],[259,631],[261,622],[266,613],[272,611],[274,609],[278,609],[281,611],[284,615],[285,616],
  [284,619],[284,625],[281,629],[281,633],[279,637],[289,644],[290,646],[292,648],[294,651],[297,652],[298,658],[297,660],[294,662],[292,662],
  [288,659],[283,660],[281,661],[277,673],[278,680],[277,684],[281,691],[281,706],[280,708],[280,712],[278,716],[276,733],[272,735],[270,738],
  [271,740],[275,743],[275,746],[280,747],[281,748],[281,750],[277,751],[262,753],[262,759],[264,762],[280,763],[283,764],[284,765],[282,766],[278,767]];
const floorLine = [[-9,832],[66,812],[92,796],[165,776],[200,766],[262,756],[312,748],[356,736],[420,731],[500,724],[600,718],[700,714],[836,714]];
const wholeFloor = [...floorLine, ...floorLine.map(([x, y]) => [1672-x, y]).reverse(), [1681,950], [-9,950]];

/** Begins every fragment shader: places in the painting, noise, and the room in depth. */
export const room = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
const vec2 plate = vec2(${plate.map(v => v+'.').join()});
vec2 onPlate() { return vec2(uv.x,1.-uv.y)*plate; }
vec2 toUV(vec2 p) { return vec2(p.x,plate.y-p.y)/plate; }
float dither() { return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; }
${latticeNoise}
float cloud(vec2 p) { vec2 f = fract(p); f = f*f*(3.-2.*f); vec4 v = lattice(floor(p)); vec2 row = mix(v.xz,v.yw,f.x); return mix(row.x,row.y,f.y); }

// The painting of the bridge without what looks like letters on its floor: the lamps of the consoles, mirrored upside down.
vec3 cleanDeck(sampler2D deck,vec2 p) {
  vec3 c = texture(deck,toUV(p)).rgb;
  // They lie alike on both sides, along the foot of the consoles.
  vec2 q = vec2(abs(p.x-836.)-604.,p.y-774.);
  q.y -= .17*q.x;
  float away = smoothstep(37.,29.,abs(q.x))*smoothstep(-30.,-20.,q.y)*smoothstep(27.,11.,q.y);
  if (away <= 0.) return c;
  // Steel of the same tone, taken from around, with a little of its own grain.
  vec3 around = .5*(textureLod(deck,toUV(p+vec2(-sign(p.x-836.)*10.,4.)),4.).rgb+textureLod(deck,toUV(p+vec2(0.,16.)),3.6).rgb);
  float tone = min(around.r,around.b)+.030*(cloud(p*vec2(.05,.55))-.5)+.016*(cloud(p*vec2(.4,.12)+7.)-.5);
  return mix(c,vec3(tone),away);
}

// ---- the room in depth. The eye is at (836, 515) of the painting, one unit is the radius of the round deck.
const vec2 eye = vec2(836.,515.);
const float lens = 2283.;
// How far the window and the consoles are, at a place of the painting: the room is a horseshoe.
float wall(float x) { return 9.8-3.2*pow(clamp((abs(x-eye.x)-340.)/430.,0.,1.),1.5); }
const float seatAt = 5.6, sheSits = 8.2;
// Seen so flat, an ellipse needs an edge that is measured across it, or it shows steps above and below.
float disc(vec2 p,vec2 at,vec2 size) {
  vec2 q = (p-at)/size;
  float r = max(.01,length(q)), soft = .8*length(q/size)/r;
  return smoothstep(1.+soft,1.-soft,r);
}
// How far below the eye the round deck, its two steps and the floor lie, times the lens.
const vec4 steps = vec4(1435.,1649.,1821.,1960.);
// How much of the pixel each of the four levels fills with what lies flat, from the deck down to the floor. The fronts of the steps do not count.
vec4 levelsAt(vec2 p,float floorHere) {
  float top = disc(p,vec2(836.,761.),vec2(386.,41.)), below = disc(p,vec2(836.,795.),vec2(387.,42.));
  float second = disc(p,vec2(836.,800.),vec2(434.,53.)), under = disc(p,vec2(836.,833.),vec2(435.,54.));
  float third = disc(p,vec2(836.,838.),vec2(484.,60.)), foot = disc(p,vec2(836.,862.),vec2(485.,61.));
  float a = top, b = (1.-max(top,below))*second, c = (1.-max(second,max(top,under)))*third, d = floorHere*(1.-max(top,max(third,max(foot,second))));
  return vec4(a,b,c,d);
}
// What lies flat here: how far away it is, and how much of the pixel it fills.
vec2 flatAt(vec2 p,float floorHere) {
  vec4 level = levelsAt(p,floorHere);
  float height = level.x > .5 ? steps.x : level.y > .5 ? steps.y : level.z > .5 ? steps.z : steps.w;
  return vec2(height/max(8.,p.y-eye.y),clamp(dot(level,vec4(1.)),0.,1.));
}
`;

/** The room from another place AT in it: x, y up from the painter's eye, and how much nearer. HALL is the picture from the painter's place, the part CUT of the painting. It is thrown
 *  back onto the wall, the floors and the chair. AREAS has the chair in its blue. */
export const fromElsewhere = `
uniform sampler2D hall;
uniform sampler2D areas;
uniform vec3 at;
uniform vec3 cut;
vec2 seenBy(vec3 q) { return vec2(eye.x+lens*q.x/q.z,eye.y-lens*q.y/q.z); }
// Over the upper edge of the picture the frame goes on for a little, up into the dark of the ceiling.
vec3 raw(vec2 q) { float over = max(0.,cut.y+3.-q.y); vec2 st = (q+vec2(0.,2.*over)-cut.xy)/vec2(cut.z,cut.z*plate.y/plate.x); return pow(texture(hall,vec2(st.x,1.-st.y)).rgb,vec3(2.2))*exp(-.13*over); }
// What the chair hid from the painter looks as it does beside it, mirrored at the edge of the chair.
vec3 hallAt(vec2 q) {
  float hidden = smoothstep(.02,.30,textureLod(areas,toUV(q),2.).b);
  return hidden > 0. ? mix(raw(q),mix(raw(vec2(1376.-q.x,q.y)),raw(vec2(1970.-q.x,q.y)),smoothstep(-90.,90.,q.x-eye.x)),hidden) : raw(q);
}
vec3 wayTo(vec2 p) { return vec3((p.x-eye.x)/lens,(eye.y-p.y)/lens,1.); }
// Where the view along V meets the room, as a place of the painting: the round wall, and before it the deck, its steps and the floor.
vec2 meets(vec3 v,vec2 p) {
  float far = wall(p.x);
  far = wall(seenBy(at+v*(far-at.z)).x); far = wall(seenBy(at+v*(far-at.z)).x); far = wall(seenBy(at+v*(far-at.z)).x);
  float t = max(.05,far-at.z);
  ${[1, 1.12, 1.245, 99].map((radius, i) => `{
    float down = (steps[${i}]/lens+at.y)/max(1e-4,-v.y);
    vec3 q = at+v*down;
    if (v.y < 0. && down < t && length(q.xz-vec2(0.,6.)) < ${radius.toFixed(3)}) t = down;
  }`).join('\n  ')}
  return seenBy(at+v*t);
}
// The chair stands before all that, as long as we are behind it.
vec3 withChair(vec3 rgb,vec3 v) {
  if (at.z > seatAt-.05) return rgb;
  vec2 seat = seenBy(at+v*(seatAt-at.z));
  // From close by the edge of its shape is soft, and must not take the light of the window with it.
  return mix(rgb,raw(seat),smoothstep(.62,1.,texture(areas,toUV(seat)).b)*step(abs(seat.y-600.),340.));
}`;

/** The deck stands before its own steps and the floor in front of it: does light from WAY reach a place at that depth and height?
 *  RISE is how much the light rises on one unit into the depth, times the lens. */
export const pastDeck = `
float pastDeck(vec2 p,float far,float height,vec2 way,float rise) {
  vec2 at = vec2((p.x-eye.x)*far/lens,far-6.);
  float free = 1.;
  for (int i = 0; i < 3; i++) {
    float radius = i == 0 ? 1. : i == 1 ? 1.12 : 1.245, up = height-steps[i];
    if (up < 40.) continue;
    // The way on which the light is still lower than this step.
    float under = up/rise, nearest = clamp(-dot(at,way)/dot(way,way),0.,under);
    free *= smoothstep(-.012,.012,length(at+way*nearest)-radius);
  }
  return free;
}`;

/** A picture to draw into. FORMAT is one that every WebGL 2 can draw: RGB10_A2 keeps dark tones smooth. */
export function target(gl, width, height, mips = false, format = gl.RGBA8) {
  const image = gl.createTexture(), frame = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(width, height)))+1 : 1, format, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  return {
    image, width, height,
    fill(run) {
      const before = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
      gl.viewport(0, 0, width, height);
      run();
      gl.bindFramebuffer(gl.FRAMEBUFFER, before);
      gl.viewport(...view);
      if (mips) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, image); gl.generateMipmap(gl.TEXTURE_2D); }
    },
    release() { gl.deleteTexture(image); gl.deleteFramebuffer(frame); },
  };
}

// One triangle over the whole sheet. APART is how far it is moved and stretched, for `throughCut`.
const wholeSheet = `#version 300 es
uniform vec4 apart;
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 2. : 0.,gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4((uv*2.-1.)*(1.+apart.zw)+apart.xy,0.,1.);
}`;

// A program with its values by name: numbers, lists of 2 to 4 numbers, many fours of numbers in one array, or textures as { image }.
export function brush(gl, compile, source) {
  const pass = compile(gl, source, wholeSheet);
  if (!pass) throw new Error('Bridge program unavailable');
  // A compiler that works in the background says when it is done; another one is done at once.
  let linked = !pass.settled;
  pass.settled?.then(() => { linked = true; });
  const place = name => uniformLocation(gl, pass, name);
  return {
    get ready() { return linked; },
    stroke(values) {
      gl.useProgram(pass.program);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      let unit = 0;
      for (const [name, value] of Object.entries(values)) {
        if (typeof value === 'number') { gl.uniform1f(place(name), value); continue; }
        if (value instanceof Float32Array) { gl.uniform4fv(place(name), value); continue; }
        if (Array.isArray(value)) { gl[`uniform${value.length}fv`](place(name), value); continue; }
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(gl.TEXTURE_2D, value.image);
        gl.uniform1i(place(name), unit++);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    },
    release() { gl.deleteProgram(pass.program); },
  };
}

/**
 * Lets RUN paint only a part of the painting, CUT: left, top, width. All of it is laid out larger than the sheet, WIDE pixels wide, and only the cut falls on it.
 * The card lays it out on whole pixels only, and a slow camera would jerk from one to the next. RUN gets what is missing, as `apart` for its brushes.
 */
export function throughCut(gl, cut, wide, run) {
  if (cut[2] === plate[0]) return run([0, 0, 0, 0]);
  const view = gl.getParameter(gl.VIEWPORT), fine = wide/cut[2];
  const exact = [-cut[0], cut[1]+cut[2]*9/16-plate[1], ...plate].map(v => v*fine), [left, low, width, height] = exact.map(Math.round);
  const [wider, higher] = [exact[2]/width-1, exact[3]/height-1];
  gl.viewport(left, low, width, height);
  run([2*(exact[0]-left)/width+wider, 2*(exact[1]-low)/height+higher, wider, higher]);
  gl.viewport(...view);
}

/** Runs a generator one step a call: true once it is through and all SHADERS are linked. */
export function inSteps(shaders, steps) {
  let done = false;
  return () => {
    if (!shaders.every(shader => shader.ready)) return false;
    done ||= steps.next().done;
    return done;
  };
}

// A drawing as a texture. Its smaller copies are the soft ones.
export function drawn(gl, width, height, draw) {
  const canvas = document.createElement('canvas'), image = gl.createTexture();
  canvas.width = width; canvas.height = height;
  const pen = canvas.getContext('2d');
  pen.fillRect(0, 0, width, height);
  draw(pen);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  return { image, release() { gl.deleteTexture(image); } };
}
// Painted shapes as a mask: one list of outlines for red, green and blue.
const mask = (gl, channels, fineness) => drawn(gl, fineness*plate[0], fineness*plate[1], pen => {
  pen.setTransform(fineness, 0, 0, fineness, 0, 0);
  pen.globalCompositeOperation = 'lighter';
  channels.forEach((path, i) => { pen.fillStyle = ['#f00', '#0f0', '#00f'][i]; pen.fill(new Path2D(path)); });
});
/** The masks of the room. AREAS: the glass, the glass as if the chair were not before it, the chair. GROUND: all that lies flat, and Sophia. */
export const roomMasks = (gl, fineness = 2) => ({
  areas:mask(gl, [glassOutline, glassOutline+'M735 480H935V598.3H735Z', outline(chairLine)], fineness),
  ground:mask(gl, [outline(wholeFloor), outline(sheLine)], fineness),
});
/** The glass of the window alone, where a coarse edge is enough. */
export const glassMask = gl => mask(gl, [glassOutline], .5);

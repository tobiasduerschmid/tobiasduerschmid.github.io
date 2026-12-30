import { isRehearsal } from '../first-draws.mjs';
import { mostLamps } from './library-valley-light.mjs';
import { readAs } from './library-valley-passes.mjs';
import { createShipModel, hold } from './ship-far-model.mjs';
import { banks, hullFragment, hullVertex, lampFragment, lampVertex, lampsInABank, layFragment, layVertex, shadowFragment, shadowVertex } from './ship-far-paint.mjs';

// The ship over the library, a kilometre and a half long and small in every picture here. She is the Stargazer of clip 4. Before dawn the only light on her is the burning crest behind her, which goes along
// her hull from the stern, a little from below, and what else one sees is her own: rows of warm windows and the open hangar. When a rail fails, the windows go dark one part after the other.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
/** Her middle in her own frame, which is where the film says that she is. */
const middle = [830, 40, 0], perKilometre = 1000;
/** The sheet on which she is drawn: how large it is as long as she is far away, and how many of its looks along each side go into one pixel of the film, at most. Close beside her it grows until she fits on it. */
const sheet = { width:1536, height:448, finest:4 };
/** The crest's light goes along her keel. Seen from there she is not wide, and all of her length lies in the height of the sheet. */
const shadowSheet = { width:1024, height:4096 };
/** What clip 4 has painted on her plates and works, made small by tools/ship-skin.py. */
const skins = { platesSkin:'ship-far-plates.webp', worksSkin:'ship-far-works.webp' };
const glintVertex = `${head}
uniform mat3 look;
uniform vec3 eye;
uniform vec4 lens;
uniform vec4 glints[${mostLamps+1}]; // where a lamp is, and how bright it looks
uniform float pixel;                 // the size of a pixel of a film 1920 wide
uniform vec4 hull;                   // half the length of what carries the lamp, the way to the light that falls on it, in the picture, and how strong that is
out vec4 light;
flat out float body;
void main() {
  vec4 one=glints[gl_VertexID];
  vec3 v=(one.xyz-eye)*look;
  gl_Position=vec4(v.xy*lens.xy,(-v.z*(lens.w+lens.z)-2.*lens.w*lens.z)/(lens.w-lens.z),-v.z);
  body=hull.x*lens.x*960./max(.05,-v.z);
  gl_PointSize=one.w > 0. ? pixel*190. : 0.;
  light=vec4(vec3(.93,.97,1.),one.w);
}`;
// What a lamp that shines into a lens looks like: a small hard core, a halo, and nothing in the space between it and us.
const glintFragment = `${head}
in vec4 light;
flat in float body;
uniform vec4 hull;
out vec4 color;
// The pod is an oval body with its lamp under the bow. From so far away that is all one sees of it.
vec4 podAt(vec2 q) {
  vec2 p=q/vec2(body,.52*body);
  float r=dot(p,p), over=smoothstep(1.+2./body,1.-2./body,sqrt(r));
  vec3 n=vec3(p.x,-p.y,sqrt(max(0.,1.-r)));
  return vec4(vec3(.012,.018,.032)+vec3(1.,.74,.42)*hull.w*max(0.,dot(n,normalize(vec3(hull.yz,.45))))*(.75+.25*step(.12,abs(p.y+.15))),1.)*over*step(1.2,body);
}
void main() {
  vec2 q=(gl_PointCoord*2.-1.)*95.;
  // The brighter it is, the wider the spot in the lens.
  float r=length(q), core=exp2(-r*r/(2.+1.6*light.a)), halo=.34*exp2(-r/(3.6+.8*light.a))+.10*exp2(-r/17.), edge=smoothstep(95.,60.,r);
  vec4 pod=podAt(q+vec2(0.,.34*body));
  vec3 shine=light.rgb*(1.-exp(-light.a*(2.4*core+halo)*edge));
  color=vec4(shine+pod.rgb*(1.-shine),max(pod.a,max(shine.r,max(shine.g,shine.b))));
}`;

const unit = v => v.map(x => x/Math.hypot(...v)), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** Her own ways to the bow, up and to starboard, given in the crater. */
function axesOf(bow) {
  const ahead = unit(bow), starboard = unit(cross(ahead, [0, 1, 0]));
  return [ahead, cross(starboard, ahead), starboard];
}
const across = (axes, way) => axes.map(axis => dot(axis, way));
const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(n => hold.low.map((low, c) => n>>c&1 ? hold.high[c] : low));
/** A matrix for the card from its four rows. */
const laid = rows => [0, 1, 2, 3].flatMap(column => rows.map(row => row[column]));

/** The way to the crest that burns behind her, in her own frame: from the stern and a little from below, so that it grazes the side that we see. A weaker part of it stands right behind her. */
const crestWay = unit([-.93, -.36, .06]), behindWay = unit([-.36, -.08, -.93]);
/** The colours of the lights that fall on her, and how strong they are: the crest from the side, from behind and thrown back by the slopes, the plates around the star, and the stars. */
const crestLight = [11, 5.94, 2.09], behindLight = [1.8, .90, .29], slopeLight = [.50, .24, .07], platesLight = [4, 2.62, 1.08], starlight = [.16, .44, 1.02];
const times = (light, much) => light.map(v => v*much);
/** The film says with one number how golden she is: up to .10 there is no gold, at .16 the crest burns, and what is above comes from the plates. */
const crestAt = gold => Math.max(0, Math.min(1, (gold-.10)/.06)), platesAt = gold => Math.max(0, gold-.16);
/** The picture that this light has of her. She and it never move against each other, so it is made only once. */
const fromCrest = (() => {
  const right = unit(cross([0, 1, 0], crestWay)), up = cross(crestWay, right), seen = [right, up, crestWay].map(way => corners.map(corner => dot(corner, way)));
  const row = (way, values, turns) => { const low = Math.min(...values), high = Math.max(...values), size = 2*turns/(high-low); return [...way.map(v => v*size), -turns*(high+low)/(high-low)]; };
  return laid([row(right, seen[0], 1), row(up, seen[1], 1), row(crestWay, seen[2], -1), [0, 0, 0, 1]]);
})();

/** Her sheet of a WIDTH and a HEIGHT on the graphics card. */
function createSheet(gl, { width, height }) {
  const drawn = gl.createFramebuffer(), looked = gl.createFramebuffer(), light = gl.createTexture(), buffers = [];
  // Light is brighter than white. Where the card cannot keep that, her windows are only as bright as white.
  const format = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
  gl.bindTexture(gl.TEXTURE_2D, light);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, looked);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, light, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
  for (const [kind, slot] of [[format, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
    const buffer = gl.createRenderbuffer();
    buffers.push(buffer);
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), kind, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
  }
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { width, height, drawn, looked, light, release() { gl.deleteTexture(light); buffers.forEach(buffer => gl.deleteRenderbuffer(buffer)); [drawn, looked].forEach(one => gl.deleteFramebuffer(one)); } };
}
/** The shadow that the crest throws on her. */
function createShade(gl, store) {
  const shadow = store.framebuffer(), shade = store.texture();
  gl.bindTexture(gl.TEXTURE_2D, shade);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSheet.width, shadowSheet.height);
  for (const [what, value] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, what, value);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadow);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { shadow, shade };
}

/** The pictures of her paint. Each job asks whether its picture has come and gives it to the card. */
function createSkins(gl, store) {
  const pictures = {}, jobs = Object.entries(skins).map(([name, file]) => {
    const image = new Image();
    let failed;
    image.src = new URL(`../../../assets/voidbound/film/${file}`, import.meta.url).href;
    image.decode().catch(() => { failed = new Error(`The ship has no picture ${file}`); });
    return () => {
      if (failed) throw failed;
      if (!image.complete || !image.naturalWidth) return 'again';
      pictures[name] = store.texture();
      gl.bindTexture(gl.TEXTURE_2D, pictures[name]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR, beyond:gl.REPEAT, slanted:8 });
      return undefined;
    };
  });
  return { pictures, jobs };
}

export function createShip(gl, store, programs, tell) {
  const hull = programs.ask(hullFragment, hullVertex), shadowPass = programs.ask(shadowFragment, shadowVertex), lay = programs.ask(layFragment, layVertex), lamp = programs.ask(lampFragment, lampVertex), glint = programs.ask(glintFragment, glintVertex);
  const array = store.array(), model = createShipModel(gl, store), skin = createSkins(gl, store);
  let sheets, cast;

  function throwShadow() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, cast.shadow);
    gl.viewport(0, 0, shadowSheet.width, shadowSheet.height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shadowPass.program);
    tell.lay(shadowPass, 'fromCrest', fromCrest);
    model.draw(false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** The part of the film that she takes up: its first pixel and its size in whole pixels, and how finely it is drawn. Undefined when she is not in the picture. */
  function partOfFilm(turned, eye, [across_, high], [, , width, height]) {
    const seen = corners.map(corner => turned.map(way => dot(way, corner.map((v, c) => v-eye[c]))));
    if (seen.some(([, , behind]) => behind > -1)) return undefined;
    const spans = [[across_, width], [high, height]].map(([lens, long], c) => { const at = seen.map(one => .5*(1-lens*one[c]/one[2])*long); return [Math.max(0, Math.floor(Math.min(...at))-1), Math.min(long, Math.ceil(Math.max(...at))+1)]; });
    const begins = spans.map(([from]) => from), size = spans.map(([from, to]) => to-from);
    if (size.some(v => v < 1)) return undefined;
    if ((size[0] > sheets.width || size[1] > sheets.height) && !isRehearsal(gl)) {
      sheets.release();
      sheets = createSheet(gl, { width:Math.max(sheets.width, width), height:Math.max(sheets.height, size[1]+8) });
    }
    const scale = Math.max(1, Math.min(sheet.finest, Math.floor(sheets.width/size[0]), Math.floor(sheets.height/size[1])));
    return { begins, size:[Math.min(size[0], Math.floor(sheets.width/scale)), Math.min(size[1], Math.floor(sheets.height/scale))], scale };
  }
  /** What the camera does with a place in her frame, for that part of the film alone. */
  function onSheet(turned, eye, [across_, high], [, , width, height], { begins, size }) {
    const far = -dot(eye.map((v, c) => middle[c]-v), turned[2]), near = Math.max(20, far-1200), beyond = far+1200, shift = turned.map(way => -dot(way, eye));
    const share = [width, height].map((v, c) => v/size[c]), off = [width, height].map((v, c) => (2*begins[c]+size[c])/v-1), w = [...turned[2].map(v => -v), -shift[2]];
    const row = (c, much) => [...turned[c], shift[c]].map((v, i) => share[c]*(much*v-off[c]*w[i]));
    return laid([row(0, across_), row(1, high), w.map((v, i) => (v*(beyond+near)-(i === 3 ? 2*beyond*near : 0))/(beyond-near)), w]);
  }

  /** The BANKS of large lamps along her keel, each as bright as the film says. */
  function drawLamps(turned, from, lens, film, bright) {
    gl.useProgram(lamp.program);
    tell.lay(lamp, 'onFilm', onSheet(turned, from, lens, film, { begins:[0, 0], size:film.slice(2) }));
    tell.numbers(lamp, { bright, pixel:film[2]/1920 });
    // Light upon light never gets brighter than white.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.drawArrays(gl.POINTS, 0, banks*lampsInABank);
  }

  /** She herself, on her own sheet. */
  function drawHull(turned, from, lens, film, part, { gold, below, awake, night, platesWay }) {
    const drawn = part.size.map(v => v*part.scale), crest = crestAt(gold);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheets.drawn);
    gl.viewport(0, 0, ...drawn);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(hull.program);
    tell.lay(hull, 'onSheet', onSheet(turned, from, lens, film, part));
    tell.lay(hull, 'fromCrest', fromCrest);
    tell.numbers(hull, { eye:from, crestWay, crest:times(crestLight, crest), behindWay, behind:times(behindLight, crest), platesWay, plates:times(platesLight, platesAt(gold)) });
    tell.numbers(hull, { sky:times(starlight, night), below:below.map((v, c) => v+slopeLight[c]*crest), awake });
    tell.pictures(hull, { shade:cast.shade, ...skin.pictures });
    model.draw(from[2] > 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sheets.drawn);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sheets.looked);
    gl.blitFramebuffer(0, 0, ...drawn, 0, 0, ...drawn, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }
  /** Her sheet, laid on its part of the film. */
  function layOnFilm(film, { begins, size, scale }) {
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(lay.program);
    tell.numbers(lay, { onFilm:[...begins, ...begins.map((v, c) => v+size[c])].map((v, i) => 2*v/film[2+i%2]-1), begins, scale, drawn:size.map(v => v*scale), golden:.8 });
    tell.pictures(lay, { light:sheets.light });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    glint,
    jobs:[
      ...model.jobs,
      ...skin.jobs,
      () => { sheets = createSheet(gl, sheet); cast = createShade(gl, store); },
      () => { throwShadow(); },
    ],
    /**
     * Draws her as a camera sees her. AT is where her middle is, in kilometres, BOW which way she looks. AWAKE is how much of her has light, LAMPS how bright each bank of her large lamps is.
     * GOLD is explained at crestAt, BELOW is the light that comes up from the valley. Nothing that has been drawn before stands nearer to us.
     */
    draw({ eye, look, focal }, { at, bow, awake = 1, gold = 0, below = [0, 0, 0], lamps = [] }, { night, towardsPlates }) {
      const axes = axesOf(bow), from = across(axes, eye.map((v, c) => (v-at[c])*perKilometre)).map((v, c) => v+middle[c]), turned = [0, 3, 6].map(c => across(axes, look.slice(c, c+3)));
      const film = gl.getParameter(gl.VIEWPORT), target = gl.getParameter(gl.FRAMEBUFFER_BINDING), lens = [focal/800, focal/450], part = partOfFilm(turned, from, lens, film);
      if (!part) return;
      drawHull(turned, from, lens, film, part, { gold, below, awake, night, platesWay:across(axes, unit(towardsPlates)) });
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(...film);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.bindVertexArray(array);
      layOnFilm(film, part);
      if (lamps.some(v => v > 0)) drawLamps(turned, from, lens, film, lamps);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
    },
    /** Lamps that shine towards us, and the HULL that carries each of them. The camera has been told. */
    drawGlints(glints, width, hull = [0, 0, 0, 0]) {
      tell.lists(glint, { glints }, mostLamps+1);
      tell.numbers(glint, { pixel:width/1920, hull });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(array);
      gl.drawArrays(gl.POINTS, 0, Math.min(glints.length, mostLamps+1));
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    /** Her sheet. All else that she has on the card belongs to the painter of the valley, who gives it back. */
    release() { sheets?.release(); },
  };
}

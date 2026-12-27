import { uniformLocation } from './shader-program.mjs';
import { createLedger, unnoted } from './gl-ledger.mjs';
import { noiseShader } from './night-noise.mjs';
import { pointsOfLight } from './points-of-light.mjs';
import { starField, starStride } from './star-field.mjs';

// The sky over the outer plain, without a planet and without a sun: the Milky Way out of clouds, dust and more than a
// million stars. It is painted once, as three pictures: one by bearing and height above the horizon, one seen from straight
// below, for everything overhead, and one for what lies under the horizon, for a camera that looks down there.

export const focal = 950;
const meets = 992;
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = v => { const long = Math.hypot(...v); return v.map(x => x/long); };
const fixed = v => v.toFixed(6), pair = v => `vec2(${v.map(fixed).join(',')})`, vector = v => `vec3(${v.map(fixed).join(',')})`;

// What each picture shows: from the left and below to the right and above.
const around = { area:[-.82, 0, .82, .96], size:[4096, 2400] }, over = { area:[-.60, -.31, .50, .68], size:[2256, 2032] };
// The stars were strewn over a larger field once. They keep their places.
const strewnAround = [-.92, 0, .82, 1.02], strewnOver = [-1, -1, 1, 1];
// Under the horizon a place is given by how far it lies to the right, and by the turn around the axis to the right: the camera tilts around the same axis,
// and nowhere on its way do the lines of the picture run together.
const under = { area:[-.90, -2.55, .90, .06], size:[3072, 4448] };
/** Texels of a picture for each radian. */
const finenessOf = ({ area, size }) => size[0]/(area[2]-area[0]), fineness = finenessOf(around);

// Where the Milky Way comes out of the horizon, and how it leans.
const risesAt = Math.atan((meets-800)/focal), leans = 2.24;
const alongIt = (() => {
  const way = (bearing, height) => [Math.sin(bearing)*Math.cos(height), Math.sin(height), Math.cos(bearing)*Math.cos(height)];
  const a = way(risesAt, 0), b = way(risesAt+Math.cos(leans)*.95, Math.sin(leans)*.95), across = unit(cross(b, a));
  return { a, b:cross(a, across), across };
})();

const milkyWay = `
${noiseShader}
uniform int part; // of the sky: 0 around us, 1 overhead, 2 under the horizon
vec2 onCircle(vec3 way) { return vec2(atan(dot(way,${vector(alongIt.b)}),dot(way,${vector(alongIt.a)})),asin(clamp(dot(way,${vector(alongIt.across)}),-1.,1.))); }
// Along and across the Milky Way, for a place in the picture.
vec2 inBand(vec2 p) {
  if (part == 1) {
    float r2 = dot(p,p);
    return onCircle(vec3(2.*p.x,1.-r2,2.*p.y)/(1.+r2));
  }
  vec2 q = p-vec2(${fixed(risesAt)},0.), flat_ = vec2(dot(q,${pair([Math.cos(leans), Math.sin(leans)])}),dot(q,${pair([-Math.sin(leans), Math.cos(leans)])}));
  if (part == 0) return flat_;
  // It leaves the horizon exactly as the picture over it ends there, and then follows its great circle. That one counts across it in the other direction.
  return mix(flat_,vec2(1.,-1.)*onCircle(vec3(sin(p.x),cos(p.x)*sin(p.y),cos(p.x)*cos(p.y))),smoothstep(0.,.5,-p.y));
}
// How near one is to the second bright part of the Milky Way, far under the horizon. Over the horizon there is nothing of it.
float second(vec2 b) { return exp(-pow((b.x+1.85)/.34,2.))*smoothstep(-.7,-1.1,b.x); }
// Two dark clouds on the way there.
float darkness(vec2 b, vec2 warp) {
  vec2 one = (b+.05*warp-vec2(-.78,.015))/vec2(.12,.050), two = (b+.06*warp-vec2(-1.22,-.030))/vec2(.09,.042);
  return (exp(-dot(one,one))+.8*exp(-dot(two,two)))*smoothstep(-.42,-.60,b.x);
}
float folds(vec2 p) {
  float sum = 0., weight = .5;
  for (int i=0; i<7; i++) { float f = 1.-abs(ripple(p)); sum += weight*f*f; p = mat2(1.6,1.2,-1.2,1.6)*p+9.1; weight *= .55; }
  return sum;
}
// What the dust lets through.
vec3 through(vec2 b) {
  vec2 warp = vec2(cloudy(b*7.+3.,5),cloudy(b*7.+21.,5));
  float rift = .035*sin(b.x*5.+.6)+.05*warp.x, off = (b.y-rift)/(.038+.030*smoothstep(.0,.9,b.x)+.012*second(b)+.02*warp.y);
  float lanes = cloudy(b*vec2(9.,21.)+1.1*warp+40.,8), threads = folds(b*vec2(8.,13.)+1.3*warp+11.);
  float depth = 2.6*exp(-off*off)*smoothstep(-.55,.35,lanes+.35)+1.7*smoothstep(.02,.55,lanes)*exp(-b.y*b.y*38.)+.55*smoothstep(.60,1.15,threads+.25*lanes)*exp(-b.y*b.y*30.)+2.4*darkness(b,warp);
  return exp(-depth*vec3(.86,1.04,.98));
}
// How many stars there are, without the dust.
float crowd(vec2 b) {
  vec2 warp = vec2(cloudy(b*4.+13.,4),cloudy(b*4.+51.,4));
  float wide = .105+.035*warp.x+.050*exp(-pow((b.x-.16)/.20,2.))+.045*second(b);
  float clouds = cloudy(b*vec2(8.,11.)+.8*warp,7);
  return exp(-pow(abs(b.y+.012*warp.y)/wide,1.7))*(.55+.75*exp(-pow((b.x-.12)/.25,2.))+.30*exp(-pow((b.x-.66)/.16,2.))+.85*second(b))*exp(1.25*clouds);
}`;

const cloudShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform vec4 area;
${milkyWay}
void main() {
  vec2 p = mix(area.xy,area.zw,uv), b = inBand(p);
  if (part == 1) p = p*1.6+3.;
  float many = crowd(b), middle = exp(-pow(b.y/.075,2.))*(exp(-pow((b.x-.12)/.27,2.))+1.05*second(b));
  vec3 dust = through(b);
  // Far from the middle young blue stars, near it old ones, whose light is warmer.
  float mixes = .5+.5*cloudy(b*6.+70.,5);
  vec3 tint = mix(mix(vec3(.13,.36,.98),vec3(.42,.27,.92),mixes),vec3(1.,.58,.66),clamp(1.25*middle+.18*many,0.,1.));
  vec3 rgb = tint*many*dust*.54+mix(vec3(1.,.60,.34),vec3(1.10,.62,.52),second(b))*middle*many*dust*.95;
  // A veil of faint stars reaches far beyond the band.
  rgb += vec3(.034,.070,.190)*exp(-abs(b.y)*2.7)*(.8+.5*cloudy(b*5.+8.,5))*mix(vec3(1.),dust,.5);
  // Clouds of hydrogen glow rose where new stars are born.
  float knots = smoothstep(.36,.75,cloudy(b*vec2(15.,17.)+vec2(3.,44.),6))*exp(-pow(b.y/.075,2.));
  rgb += vec3(.90,.13,.30)*knots*.62*(1.+.7*second(b))*(.4+.6*dust.g);
  // Nowhere is the sky quite black.
  float air = cloudy(p*vec2(2.3,3.1)+4.,5);
  rgb += vec3(.0090,.0290,.0860)*(1.+.8*air)+vec3(.010,.004,.022)*smoothstep(-.1,.6,cloudy(p*2.1+30.,4));
  color = vec4(rgb,1.);
}`;

const starVertex = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec4 star;
uniform vec4 area;
uniform vec2 size; // of the picture, in texels
uniform vec2 radius; // in texels, and what is left of its light in each of them
uniform float crowded; // 1 for the stars that make the Milky Way
out vec2 offset;
flat out vec3 light;
${milkyWay}
void main() {
  float power = star.z;
  if (crowded > 0.) { vec2 b = inBand(star.xy); vec3 dust = through(b); power *= min(2.4,crowd(b))*(.08+.92*dust.g); }
  light = power*radius.y*mix(vec3(.62,.80,1.12),vec3(1.12,.82,.56),star.w);
  offset = radius.x*(crowded > 0. ? 2.6 : 7.)*(2.*vec2(gl_VertexID&1,gl_VertexID>>1)-1.);
  // Bearings are narrower away from the horizon, and turns narrower away from the middle.
  vec2 stretch = part == 1 ? vec2(1.) : part == 2 ? vec2(1.,1./cos(star.x)) : vec2(1./cos(min(1.2,star.y)),1.);
  gl_Position = vec4(2.*((star.xy-area.xy)/(area.zw-area.xy)+offset*stretch/size)-1.,power > .003 ? 0. : 2.,1.);
}`;
const starFragment = `#version 300 es
precision highp float;
in vec2 offset;
flat in vec3 light;
out vec4 color;
uniform vec2 radius;
uniform float crowded;
void main() {
  float r2 = dot(offset,offset)/(radius.x*radius.x);
  vec3 halo = crowded > 0. ? vec3(0.) : light*light*(.05*exp2(-r2/7.)+.012*exp2(-r2/26.));
  color = vec4(light*exp2(-r2)+halo,1.);
}`;

/** For a shader: `skyAt`, the light from a direction. DETAIL is the mip level at which one texel is one pixel. */
export const skyShader = `
uniform sampler2D sky;
uniform sampler2D dome;
uniform float eyes; // how used the eye is to the dark
uniform float detail;
// Two worlds that we know: the green one, where the ship is, and the one with the ring. P is a bearing and a height.
vec3 worldsAt(vec2 p) {
  vec2 a = (p-vec2(-.430,.196))/.00125, b = (p-vec2(-.397,.184))/.00125;
  if (dot(a,a) >= 900. && dot(b,b) >= 900.) return vec3(0.);
  vec2 ring = mat2(.93,.36,-.36,.93)*b;
  return vec3(.20,1.55,.80)*(1.5*exp(-dot(a,a))+.10*exp(-length(a)*.35))
    +vec3(1.7,.72,.20)*(1.3*exp(-dot(b,b)*1.1)+.75*exp(-ring.y*ring.y*4.5)*smoothstep(4.4,3.2,abs(ring.x))+.07*exp(-length(b)*.35));
}
vec3 skyAt(vec3 way, float blur) {
  vec2 p = vec2(atan(way.x,way.z),asin(clamp(way.y,-1.,1.)));
  float overhead = max(smoothstep(.70,.94,p.y),smoothstep(.72,.80,abs(p.x))), level = max(0.,detail+blur);
  vec3 rgb = textureLod(sky,(vec2(p.x,max(p.y,.0004))-${pair(around.area.slice(0, 2))})/${pair([around.area[2]-around.area[0], around.area[3]-around.area[1]])},level).rgb;
  if (overhead > 0.) {
    vec2 q = way.xz/(1.+max(0.,way.y));
    rgb = mix(rgb,textureLod(dome,(q-${pair(over.area.slice(0, 2))})/${pair([over.area[2]-over.area[0], over.area[3]-over.area[1]])},max(0.,level-1.)).rgb,overhead);
  }
  return rgb*eyes+worldsAt(p);
}`;

/**
 * For a shader that also has `skyShader`: the same sky in every direction. Under the horizon ahead of us lies the third picture. Behind us and
 * far to the sides the sky goes on as its own mirror image, out of those parts through which the Milky Way does not run. That one comes down
 * behind us at the bearing BEHIND: 3.34, if its circle shall be a whole one.
 */
export const wholeSkyShader = `
uniform sampler2D under;
uniform float behind;
float foldedIn(float x, float from, float to) { float wide = to-from, at = mod(x-from,2.*wide); return from+(at > wide ? 2.*wide-at : at); }
vec3 aroundAt(vec2 p, float level) { return textureLod(sky,(p-${pair(around.area.slice(0, 2))})/${pair([around.area[2]-around.area[0], around.area[3]-around.area[1]])},level).rgb; }
/** The second foot of the Milky Way. BACK is how far beside it one looks, and HIGH how far over the horizon. */
vec3 withFoot(vec3 rgb, float back, float high, float level) {
  float share = smoothstep(-.60,-.38,back)*smoothstep(.95,.62,back);
  return share > 0. ? mix(rgb,aroundAt(vec2(${fixed(risesAt)}-back,high),level),share) : rgb;
}
vec3 skyAll(vec3 way, float blur) {
  vec2 p = vec2(atan(way.x,way.z),asin(clamp(way.y,-1.,1.))), low = vec2(asin(clamp(way.x,-1.,1.)),atan(way.y,way.z));
  float level = max(0.,detail+blur), down = way.y < 0. ? smoothstep(.90,.80,abs(low.x))*smoothstep(-2.54,-2.38,low.y) : 0.;
  vec3 deep = down > 0. ? textureLod(under,(low-${pair(under.area.slice(0, 2))})/${pair([under.area[2]-under.area[0], under.area[3]-under.area[1]])},max(0.,detail+blur+${fixed(Math.log2(finenessOf(under)/fineness))})).rgb : vec3(0.);
  if (down == 1.) return deep*eyes;
  float back = mod(p.x-behind+3.14159265,6.28318531)-3.14159265, high = abs(p.y);
  high = max(.0004,high > .90 ? foldedIn(high,.55,.90) : high);
  float beside = p.x > .80 ? foldedIn(p.x,.42,.80) : p.x < -.80 ? -foldedIn(-p.x,.50,.80) : p.x;
  vec3 rgb = aroundAt(vec2(beside,high),level);
  if (p.y < 0.) {
    // Under the horizon nobody may find the stars that stand over it, and the Milky Way runs on in a straight line there.
    rgb = mix(rgb,aroundAt(vec2(foldedIn(beside+.19,.42,.80),high),level),smoothstep(0.,.40,-p.y));
    rgb = mix(mix(withFoot(rgb,back,high,level),withFoot(rgb,-back,high,level),smoothstep(0.,.10,-p.y)),deep,down);
    return rgb*eyes;
  }
  rgb = withFoot(rgb,back,high,level);
  if (p.y > .70) {
    // Overhead the bearings run together, so there the second picture lies, as far as it reaches.
    vec2 q = way.xz/(1.+way.y), rim = min(q-${pair(over.area.slice(0, 2))},${pair(over.area.slice(2))}-q);
    rgb = mix(rgb,textureLod(dome,(q-${pair(over.area.slice(0, 2))})/${pair([over.area[2]-over.area[0], over.area[3]-over.area[1]])},max(0.,level-1.)).rgb,smoothstep(.70,.94,p.y)*smoothstep(0.,.10,min(rim.x,rim.y)));
  }
  return rgb*eyes+worldsAt(p);
}`;

// The field of star-field.mjs in portions: a stream of random numbers that begins where an earlier portion ended.
const drawsPerStar = 5;
function later(seed, stars) {
  for (let i=0; i<stars*drawsPerStar; i++) seed = Math.imul(seed, 1664525)+1013904223>>>0;
  return seed;
}

// Where the stars of the Milky Way are strewn under the horizon: only along it, for elsewhere one would see none of them. In steps down from the horizon.
const besideIt = .32, strewnUnder = (() => {
  const steps = 16, tall = -under.area[1]/steps, middles = Array.from({ length:721 }, (_, i) => {
    const s = -i*Math.PI/720, [x, y, z] = alongIt.a.map((v, k) => v*Math.cos(s)+alongIt.b[k]*Math.sin(s));
    return [Math.asin(x), i ? Math.atan2(y, z) : 0];
  });
  return Array.from({ length:steps }, (_, i) => {
    const top = -i*tall, here = middles.filter(([, v]) => v <= top+.02 && v >= top-tall-.02).map(([u]) => u);
    return [Math.max(under.area[0], Math.min(...here)-besideIt), top-tall, Math.min(under.area[2], Math.max(...here)+besideIt), top];
  });
})();
const spreadOf = ([left, low, right, high]) => (right-left)*(high-low);
// The Milky Way is made of stars, hundreds of thousands of them. Then come those that stand near us. WIDE is how large they look.
const kinds = {
  crowd:{ faintest:.055, brightest:1.6, slope:1.75, wide:1.05, crowded:1 }, near:{ faintest:.06, brightest:1.3, slope:1.45, wide:1.35, crowded:0 }, bright:{ faintest:.9, brightest:3.6, slope:1.6, wide:2.1, crowded:0 },
};
const strewn = (area, count) => [{ kind:'crowd', seed:41, count:1500000, area }, { kind:'near', seed:77, count:60000, area }, { kind:'bright', seed:909, count, area }];
// Under the horizon there are as many on each piece of the sky as over it. The larger ones keep off the seam, or it would cut them.
const asMany = (count, area) => Math.round(count*spreadOf(area)/spreadOf(strewnAround)), below = room => [under.area[0], under.area[1], under.area[2], -room];
const fields = {
  around:strewn(strewnAround, 240), over:strewn(strewnOver, 420),
  under:[...strewnUnder.map((area, i) => ({ kind:'crowd', seed:5101+i, count:asMany(1500000, area), area })), { kind:'near', seed:6011, count:asMany(60000, below(.002)), area:below(.002) }, { kind:'bright', seed:7027, count:asMany(240, below(.02)), area:below(.02) }],
};
/** So near the horizon the stars over it are painted into the picture under it as well, for a star on the seam to be whole. */
const seam = .03;

/** Paints the pictures of the sky, step by step. SMALLER makes them half as wide. */
function createHeavens(gl, compile, format, { smaller = false } = {}) {
  const clouds = compile(gl, cloudShader), points = compile(gl, starFragment, starVertex);
  if (!clouds || !points) throw new Error('The sky over the plain is unavailable');
  const place = (pass, name) => uniformLocation(gl, pass, name);
  const share = smaller ? .5 : 1, portion = 50000, onSeam = [];

  /** Notes the stars just over the horizon, at the places where the picture under it has them. */
  function keepSeam(stars, kind) {
    let kept = onSeam.find(one => one.kind === kind);
    if (!kept) onSeam.push(kept = { kind, stars:[] });
    for (let i=0; i<stars.length; i+=starStride) if (stars[i+1] < seam) {
      const [bearing, height, ...rest] = stars.subarray(i, i+starStride);
      kept.stars.push(Math.asin(Math.sin(bearing)*Math.cos(height)), Math.atan2(Math.sin(height), Math.cos(bearing)*Math.cos(height)), ...rest);
    }
  }
  function *painting(name, { area, size:full }, part, bands, texels) {
    const size = full.map(v => v*share), image = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(Math.max(...size))), format, ...size);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    const begin = pass => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, ...size);
      gl.useProgram(pass.program);
      gl.uniform1i(place(pass, 'part'), part);
      gl.uniform4f(place(pass, 'area'), ...area);
    };
    for (let i=0; i<bands; i++) {
      begin(clouds);
      gl.enable(gl.SCISSOR_TEST);
      const from = Math.round(size[1]*i/bands);
      gl.scissor(0, from, size[0], Math.round(size[1]*(i+1)/bands)-from);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      yield;
    }
    const strew = (stars, { wide, crowded }) => {
      // A star may not be so small that it falls between the texels. It gives the same light then, only softer.
      const own = wide*texels*share, radius = Math.max(.60, own), used = createLedger(gl);
      used.keep(() => {
        const field = pointsOfLight(gl, stars);
        begin(points);
        gl.uniform2f(place(points, 'size'), ...size);
        gl.uniform2f(place(points, 'radius'), radius, (own/radius)**2);
        gl.uniform1f(place(points, 'crowded'), crowded);
        gl.blendFunc(gl.ONE, gl.ONE);
        field.draw();
        gl.blendFunc(gl.ONE, gl.ZERO);
      });
      used.release();
    };
    for (const { kind:named, seed:first, count, area:strewnOn } of fields[name]) {
      const kind = kinds[named], { faintest, brightest, slope } = kind;
      let seed = first;
      for (let done=0; done<count; done+=portion) {
        const some = Math.min(portion, count-done), stars = starField({ faintest, brightest, slope, seed, count:some, area:strewnOn });
        if (name === 'around') keepSeam(stars, kind);
        strew(stars, kind);
        seed = later(seed, some);
        yield;
      }
    }
    if (name === 'under') for (const { stars, kind } of onSeam.splice(0)) {
      strew(new Float32Array(stars), kind);
      yield;
    }
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.deleteFramebuffer(frame);
    return image;
  }

  const pictures = {};
  return {
    *paint() {
      // The first picture was finer once: 6144 texels for 1.74 radians. The stars keep their size.
      const starsIn = picture => finenessOf(picture)*1.74/6144;
      pictures.sky = yield* painting('around', around, 0, 20, starsIn(around));
      yield;
      pictures.dome = yield* painting('over', over, 1, 20, .85);
      yield;
      pictures.under = yield* painting('under', under, 2, 28, starsIn(under));
    },
    /** Hands the sky to a pass that uses `skyShader`. WIDTH is that of the picture in pixels. */
    give(pass, width, eyes) {
      for (const [unit, name] of [[0, 'sky'], [1, 'dome'], [15, 'under']]) {
        if (!place(pass, name)) continue;
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(gl.TEXTURE_2D, pictures[name]);
        gl.uniform1i(place(pass, name), unit);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(place(pass, 'eyes'), eyes);
      gl.uniform1f(place(pass, 'detail'), Math.log2(fineness*share*1600/width/focal));
    },
    get picture() { return pictures.sky; },
  };
}

const shared = new WeakMap();
/**
 * The sky for all painters of a film. It is large and takes long to paint, so there is only one on a graphics card: whoever asks for it first begins it,
 * and it goes when the last of them has given it back.
 */
export function sharedHeavens(gl, compile, format, options) {
  let one = shared.get(gl);
  const on = work => unnoted(gl, () => one.ledger.keep(work));
  if (!one) {
    shared.set(gl, one = { ledger:createLedger(gl), users:0 });
    on(() => { one.heavens = createHeavens(gl, compile, format, options); });
    one.steps = one.heavens.paint();
  }
  one.users++;
  return {
    *paint() {
      while (!one.done) {
        one.done = on(() => one.steps.next()).done;
        yield;
      }
    },
    give:one.heavens.give,
    release() {
      if (--one.users) return;
      one.ledger.release();
      shared.delete(gl);
    },
  };
}

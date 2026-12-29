// The bed of sand as heights that change with the film's time. tools/models/tide_ripples.py has let the ripples grow and kept twenty-six
// moments of it. For every picture four of them are joined to one height on a smooth curve through time: the moments lie so close together that a ridge
// moves by a small part of its width from one to the next, so ridges travel and join and never fade. From the height come its slope and
// how much of the low sun reaches each place past the crests. The square is 8 m wide and repeats.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { fetchAsset } from './model-stream.mjs';
import { canvas, pass } from './light-pass.mjs';

const FOLDER = (fileRoot + 'models/tide-ripples');

/** The land under the ripples, which rises to a bank far away, and where in the square a place of the world lies. Far off the squares are bent, so that nobody sees them repeat. */
export const land = `
  uniform sampler2D bed; uniform float bedMetres;
  // The lee of a crest is measured at a fixed physical scale in both renders.
  float bedLod(float level) { return level+max(0.,log2(float(textureSize(bed,0).x)/1536.)); }
  vec2 bedPlace(vec2 p) {
    float far=smoothstep(5.,16.,length(p));
    return (p+far*vec2(.62*sin(.171*p.y+.6)+.40*sin(.293*p.y+.05*p.x),.9*sin(.137*p.x+1.)))/bedMetres;
  }
  float swells(vec2 p) {
    float far=smoothstep(4.,14.,length(p));
    return 5.6*smoothstep(25.,110.,length(p))+far*(.13*sin(.31*p.x+.11*p.y)+.10*sin(.19*p.y-.23*p.x+2.)+.05*sin(.53*p.x+.37*p.y+1.));
  }`;
const { sin } = Math, far = (p, a, b) => T.MathUtils.smoothstep(Math.hypot(...p), a, b);
export const swellsAt = (x, z) => far([x, z], 4, 14)*(.13*sin(.31*x + .11*z) + .10*sin(.19*z - .23*x + 2) + .05*sin(.53*x + .37*z + 1));

const joined = `
  in vec2 at; out vec4 height; uniform sampler2D a,b,c,d; uniform vec4 share;
  void main(){ ivec2 p=ivec2(gl_FragCoord.xy); height=vec4(texelFetch(a,p,0).r*share.x+texelFetch(b,p,0).r*share.y+texelFetch(c,p,0).r*share.z+texelFetch(d,p,0).r*share.w,0.,0.,1.); }`;

/** Where a texel of the square lies: the middle of the world is the corner of the square. */
const placeInSquare = 'vec2 p=(fract(at+.5)-.5)*metres;';

// Round a stone the water runs faster and digs; behind it, on both sides because the water comes back, the sand comes to rest.
const scoured = marks => `
  in vec2 at; out vec4 height; uniform float metres; uniform vec4 stones[${marks}];
  void main(){
    ${placeInSquare} float sum=0., mobile=1.;
    for (int i=0;i<${marks};i++) {
      float radius=stones[i].z;
      vec2 d=(p-stones[i].xy)/radius;
      float r=length(d*vec2(.86,1.)), across=d.y/.75, edge=(r-1.05)/.42;
      float lee=exp(-across*across)*smoothstep(1.1,1.9,abs(d.x))*exp(-max(abs(d.x)-1.6,0.)*.75);
      sum+=radius*(.22*lee-.24*exp(-edge*edge));
      // Sand packed under the stone resists erosion. Resolve even a
      // small pebble's footing over several cells of the bed.
      float footing=max(.020,radius);
      mobile=min(mobile,smoothstep(.65*footing,2.95*footing,r*radius));
    }
    height=vec4(sum,mobile,0.,1.);
  }`;

// The cells are 8 mm wide. Between them the height follows a smooth curve in both directions, and whatever lies on the sand adds its mark.
const smoothed = `
  in vec2 at; out vec4 height; uniform sampler2D rough,marks; uniform float metres,hand; uniform vec3 fingers;
  float smoothly(vec2 uv) {
    vec2 size=vec2(textureSize(rough,0)), p=uv*size-.5, f=fract(p), base=floor(p)+.5;
    vec2 w0=f*f*f, w1; w0=(1.-f)*(1.-f)*(1.-f)/6.; w1=(4.-6.*f*f+3.*f*f*f)/6.; vec2 w3=f*f*f/6., w2=1.-w0-w1-w3;
    vec2 g0=w0+w1, g1=w2+w3, h0=(base-1.+w1/g0)/size, h1=(base+1.+w3/g1)/size;
    return g0.y*(g0.x*texture(rough,h0).r+g1.x*texture(rough,vec2(h1.x,h0.y)).r)+g1.y*(g0.x*texture(rough,vec2(h0.x,h1.y)).r+g1.x*texture(rough,h1).r);
  }
  // A passing pad scours a shallow groove. The current leaves a short
  // train of smaller crests downstream, fading into the original relief.
  float drawn(vec2 p) {
    vec2 d=p-fingers.xy;
    float along=d.x+.38*d.y;
    float lateral=d.y-.016*sin(12.*along);
    float span=.042+.14*max(along,0.);
    float wake=smoothstep(.008,.069,along)*(1.-smoothstep(.035+.29*hand,.095+.38*hand,along));
    wake*=1.-smoothstep(.18*span,span,abs(lateral));
    float top=.5+.5*cos(6.28318*(along+.035*lateral*lateral/span)/(.052+.047*max(along,0.)));
    float scrape=exp(-dot(d*vec2(42.,26.),d*vec2(42.,26.)));
    return .011*hand*wake*(top*top-.375)-.0028*scrape*min(1.,hand*3.);
  }
  void main(){
    ${placeInSquare}
    vec2 mark=texture(marks,at).rg;
    // Crests can still bury a stone. A passing trough cannot undercut it.
    float ripple=smoothly(at);
    float bed=mark.r+ripple*mix(mark.g,1.,smoothstep(0.,.004,ripple));
    height=vec4(bed+(hand>0.?drawn(p):0.),0.,0.,1.);
  }`;

const lit = `
  in vec2 at; out vec4 bed; uniform sampler2D height; uniform vec3 toSun; uniform float metres;
  void main(){
    float cell=1./float(textureSize(height,0).x), h=texture(height,at).r;
    vec2 slope=vec2(texture(height,at+vec2(cell,0.)).r-texture(height,at-vec2(cell,0.)).r,texture(height,at+vec2(0.,cell)).r-texture(height,at-vec2(0.,cell)).r)/(2.*cell*metres);
    // Towards the sun as far as the highest crest can throw its shadow. The sun is a disc and the water scatters, so the edge gets softer with the way.
    vec2 way=toSun.xz/length(toSun.xz); float climb=toSun.y/length(toSun.xz), open=1.;
    for (int i=1;i<=STEPS;i++) {
      float x=16.*float(i)/float(STEPS), s=.0055*x+.0002*x*x;
      open=min(open,.5+(h+s*climb-texture(height,at+way*s/metres).r)/(.0012+s*.10));
    }
    bed=vec4(h,slope,smoothstep(0.,1.,open));
  }`;

const float = new Float32Array(1), bits = new Uint32Array(float.buffer);
/** A height as half a float. Heights are small, so nothing of what is rounded away here can be seen. */
function half(value) {
  float[0] = value;
  const whole = bits[0], sign = whole >>> 16 & 0x8000, power = (whole >>> 23 & 255) - 112;
  return power <= 0 ? sign : sign | (power << 10) + ((whole >>> 13 & 1023) + (whole >>> 12 & 1));
}

/** Undoes one step of the wavelet in tide_ripples.py for SIZE numbers that lie STEP apart, in MANY neighbouring rows at once. */
function joinedAgain(field, spare, size, step, many) {
  const h = size/2, K = 1.149604398;
  const lift = (to, from, shift, share) => {
    for (let i = 0; i < h; i++) {
      const a = (to + i)*step, b = (from + i)*step, c = (from + (i + shift + h) % h)*step;
      for (let k = 0; k < many; k++) field[a + k] -= share*(field[b + k] + field[c + k]);
    }
  };
  for (let i = 0; i < h; i++) for (let k = 0; k < many; k++) { field[i*step + k] /= K; field[(h + i)*step + k] *= K; }
  lift(0, h, -1, .4435068522); lift(h, 0, 1, .8829110762); lift(0, h, -1, -.05298011854); lift(h, 0, 1, -1.586134342);
  for (let i = 0; i < size; i++) for (let k = 0; k < many; k++) spare[i*many + k] = field[(i & 1 ? h + (i >> 1) : i >> 1)*step + k];
  for (let i = 0; i < size; i++) for (let k = 0; k < many; k++) field[i*step + k] = spare[i*many + k];
}

/** Heights of one moment as half floats, 1024 or, without the smallest waves, 512 cells wide. */
async function unpacked(bytes, { cells, fine }, leave, rest) {
  const parts = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const sizes = fine.length, first = cells >> sizes, width = cells >> leave; let field = new Float32Array(first*first), at = 0;
  const read = (into, wide, x, y, side, grain) => {
    const many = side*side;
    for (let i = 0; i < many; i++) { const v = parts[at + i] | parts[at + many + i] << 8; into[(y + (i/side | 0))*wide + x + i % side] = (v >>> 1 ^ -(v & 1))*grain; }
    at += 2*many;
  };
  read(field, first, 0, 0, first, fine.at(-1));
  for (let side = first, level = sizes - 1; side < width; side *= 2, level--) {
    const wide = 2*side, next = new Float32Array(wide*wide), across = new Float32Array(wide*wide);
    for (let y = 0; y < side; y++) next.set(field.subarray(y*side, (y + 1)*side), y*wide);
    for (const [x, y] of [[side, 0], [0, side], [side, side]]) { read(next, wide, x, y, side, fine[level]); await rest(); }
    // Down the columns, turned over, and down the columns again: rows of memory are quick, columns are not.
    const spare = new Float32Array(wide*64);
    for (const [from, to] of [[next, across], [across, next]]) {
      for (let x = 0; x < wide; x += 64) { joinedAgain(from.subarray(x), spare, wide, wide, Math.min(64, wide)); await rest(); }
      for (let y = 0; y < wide; y++) { for (let x = 0; x < wide; x++) to[x*wide + y] = from[y*wide + x]; if (y % 128 === 127) await rest(); }
    }
    field = next;
  }
  // With every size of waves the numbers have doubled.
  const heights = new Uint16Array(width*width);
  for (let i = 0; i < heights.length; i++) heights[i] = half(field[i]/2**leave);
  return heights;
}

async function moments(renderer, leave, rest) {
  const [about, bytes] = await Promise.all([fetch(FOLDER + '.json').then(r => r.json()), fetchAsset(FOLDER + '.bin').then(r => r.arrayBuffer())]);
  const textures = []; let from = 0;
  for (const size of about.sizes) {
    const texture = new T.DataTexture(await unpacked(bytes.slice(from, from += size), about, leave, rest), about.cells >> leave, about.cells >> leave, T.RedFormat, T.HalfFloatType);
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    textures.push(texture);
    await rest();
  }
  return { textures, metres:about.metres };
}

/** STONES: [x, z, radius] of everything that lies in the square and digs itself in. */
export async function createBed(renderer, { stones, leave = 0, rest }) {
  const { textures, metres } = await moments(renderer, leave, rest), marks = stones.map(([x, z, r]) => new T.Vector4(x, z, r, 0));
  const repeats = { wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping };
  const now = canvas({ format:T.RedFormat, minFilter:T.LinearFilter, magFilter:T.LinearFilter, ...repeats }), height = canvas({ format:T.RedFormat, ...repeats });
  const bed = canvas({ generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, anisotropy:8, ...repeats });
  now.setSize(textures[0].image.width, textures[0].image.width);
  const join = pass(joined, { a:null, b:null, c:null, d:null, share:new T.Vector4() });
  const digs = canvas({ format:T.RGFormat, ...repeats }), dig = pass(scoured(marks.length), { metres, stones:marks });
  digs.setSize(opticsSize(1024,2048), opticsSize(1024,2048));
  dig.draw(renderer, digs);
  renderer.setRenderTarget(null);
  const smooth = pass(smoothed, { rough:now.texture, marks:digs.texture, metres, fingers:new T.Vector3(), hand:0 });
  const [quick, careful] = [8, opticsSize(16,36)].map(STEPS => pass(lit, { height:height.texture, toSun:new T.Vector3(0, 1, 0), metres }, { STEPS }));
  const share = new T.Vector4(), fingers = new T.Vector3();
  return {
    uniforms:{ bed:{ value:bed.texture }, bedMetres:{ value:metres } }, last:textures.length - 1,
    /** MOMENT from 0 to last. TOSUN points at the sun. HAND is how far the fingers at X, Z have drawn their own small ridges. */
    show(moment, toSun, fineness, { x = 0, z = 0, hand = 0 } = {}) {
      const at = T.MathUtils.clamp(moment, 0, textures.length - 1.001), i = Math.floor(at), t = at - i, of = k => textures[T.MathUtils.clamp(k, 0, textures.length - 1)];
      share.set(-t + 2*t*t - t*t*t, 2 - 5*t*t + 3*t*t*t, t + 4*t*t - 3*t*t*t, -t*t + t*t*t).multiplyScalar(.5);
      const before = renderer.getRenderTarget(), wide = opticsSize([768, 1024, 1536][fineness],3072);
      for (const target of [height, bed]) if (target.width !== wide) target.setSize(wide, wide);
      join.draw(renderer, now, { a:of(i - 1), b:of(i), c:of(i + 1), d:of(i + 2), share });
      smooth.draw(renderer, height, { fingers:fingers.set(x, z, 0), hand });
      (fineness ? careful : quick).draw(renderer, bed, { toSun });
      renderer.setRenderTarget(before);
    },
    dispose() { for (const thing of [...textures, now, height, bed, digs, dig, join, smooth, quick, careful]) thing.dispose(); },
  };
}

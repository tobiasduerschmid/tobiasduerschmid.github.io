import { programsAhead } from './programs-ahead.mjs';
import { viewAt } from './library-telescope-places.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { waitForCard } from './card-pace.mjs';
import { allCraters, atOnce, globeCraters } from './crater-moon-craters.mjs';
import { craterRadius, crestHigh, globeReach, nearby, pole, radius, vec, windows } from './crater-moon-shape.mjs';
import { groundShader, stampShader, stampVertex, windowShader } from './crater-moon-shaders.mjs';

// The small dead moon, and the look down into the crater at its pole. Lengths are in kilometres,
// and places are seen from the ship: x to the right, y up, z towards us.
//
// We are far away, so nothing has perspective, and neither the moon nor its light turns. Each
// magnification is therefore a part of one and the same picture. `advance` paints it once,
// with real shadows, in windows around the crater that get finer towards it:
//   1. every crater is stamped into four maps of the ground,
//   2. hills and the polar crater, whose large form is shared with the pictures from near by, join them,
//   3. each window is seen, lit by the star. The stones on the floor are too thin for a map:
//      they are found one by one, so their edges are straight.
// A frame then only looks into the windows.
const tone = { ground:[1.02,1.,.97], frost:[.96,1.,1.04], pale:.35 };
const frameShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
${latticeNoise}
uniform vec2 resolution;
uniform vec2 at;
uniform vec2 rolled;
uniform float scale; // units a kilometre
uniform float sun;
uniform float sky;
uniform vec3 groundTint;
uniform vec3 frostTint;
uniform float pale;
uniform float blurred; // in units
uniform float grainy;
uniform float darkGrain;
uniform float cells;   // so many grains lie side by side
uniform float exposed; // the number of the exposure
${windows.map((_, i) => `uniform sampler2D window${i};`).join('\n')}
// Adds what a window shows to SEEN, behind the finer windows before it. REST is how much of the place is still open.
void look_(inout vec4 seen_,inout float rest,sampler2D picture,vec2 p,vec4 part,float width,float pixel,bool last) {
  vec2 q=(p-part.xy)/(part.zw-part.xy), e=min(q,1.-q);
  float share=clamp(min(e.x,e.y*.5)*24.,0.,1.);
  // Seen from too far away a fine window has nothing to add.
  if (!last) share*=smoothstep(7.,4.,pixel/((part.z-part.x)/width));
  if (share <= 0. || rest < .004) return;
  vec2 fine=vec2(pixel)/(part.zw-part.xy);
  seen_+=rest*share*textureGrad(picture,q,vec2(fine.x,0.),vec2(0.,fine.y));
  rest*=1.-share;
}
// A few faint stars. They move apart as everything does when it is magnified, and new ones come.
vec3 stars(vec2 p) {
  float deep=log2(scale)+20.;
  vec3 sum=vec3(0.);
  for (int i=0;i<3;i++) {
    float level=floor(deep)+float(i), spread=exp2(deep-level)*300.;
    vec2 tile=p*scale/spread;
    vec4 h=lattice(floor(tile)+level*vec2(17.,43.));
    vec2 off=(fract(tile)-.15-.7*h.xy)*spread;
    float wide=1.1*max(1.,1600./resolution.x), shown=smoothstep(0.,.6,deep-level+2.)*smoothstep(1.,.5,deep-level);
    sum+=mix(vec3(.55,.75,1.),vec3(1.,.84,.62),h.w)*(shown*smoothstep(.45,1.,h.z)*exp(-dot(off,off)/(wide*wide)));
  }
  return sum;
}
// What the moon sends from a place, in kilometres, with nothing finer than PIXEL.
vec3 moonAt(vec2 p,float pixel) {
  vec4 g=vec4(0.);
  float rest=1.;
${windows.map(({ from, to, size }, i) => `  look_(g,rest,window${i},p,vec4(${[...from, ...to].map(v => v.toFixed(1)).join(',')}),float(textureSize(window${i},0).x),pixel,${i === windows.length-1});`).join('\n')}
  vec3 light=g.xyz*g.xyz/vec3(2.,1.6,1.6);
  vec3 tint=mix(groundTint,frostTint,smoothstep(.4*pale,pale,light.z));
  vec3 c=light.x*tint*vec3(1.17,.940,.685)*(12.4*sun);
  c+=light.z*vec3(.245,.295,.415);
  return c+sky*.30*stars(p)*(1.-g.a);
}
void main() {
  vec2 p=vec2(uv.x*1600.,(1.-uv.y)*900.)-at;
  p=vec2(p.x*rolled.x+p.y*rolled.y,p.x*rolled.y-p.y*rolled.x)/scale;
  float pixel=1600./(resolution.x*scale), wide=blurred/scale;
  vec3 c;
  // The telescope sees less and less clearly the more it magnifies.
  if (wide < .35*pixel) c=moonAt(p,pixel);
  else {
    float turn=6.2832*lattice(gl_FragCoord.xy).x; c=vec3(0.);
    for (int i=0;i<LOOKS;i++) {
      float a=2.39996*float(i)+turn, far=.88*wide*sqrt(-2.*log(1.-(float(i)+.5)/float(LOOKS)));
      c+=moonAt(p+far*vec2(cos(a),sin(a)),max(pixel,1.15*wide))/float(LOOKS);
    }
  }
  vec3 seen=1.-exp(-c*1.32);
  if (grainy > 0.) {
    // The grain is that of library-telescope.mjs, into which it goes over.
    vec2 q=(uv-.5)*vec2(1.,.5625)*cells+700., i=floor(q), w=smoothstep(0.,1.,q-i);
    float n=floor(exposed), over=1.5707963*smoothstep(0.,1.,exposed-n);
    vec2 here=i+37.*mod(n,97.), next=i+37.*mod(n+1.,97.);
    vec4 v=cos(over)*(lattice(here)+lattice(here+vec2(9000.,900.))-1.)+sin(over)*(lattice(next)+lattice(next+vec2(9000.,900.))-1.), s=vec4((1.-w.x)*(1.-w.y),w.x*(1.-w.y),(1.-w.x)*w.y,w.x*w.y);
    seen+=dot(v,s)/sqrt(dot(s,s))*grainy*(darkGrain+.050*sqrt(dot(seen,vec3(.30,.59,.11))));
  }
  // A loose last step keeps the dark free of bands.
  color=vec4(max(vec3(0.),seen)+(lattice(gl_FragCoord.xy+77.).xyz-.5)/255.,1.);
}`;

// The picture gets softer and grainier the closer it comes, and then the library's picture takes over. By when how much of its softness is there:
const unclearBy = [[144, 0], [150, .33], [158, .67]], library = viewAt(160);
function unclearAt(time) {
  const i = unclearBy.findIndex(([at]) => time < at);
  if (i < 1) return i ? unclearBy.at(-1)[1] : 0;
  const [[a, from], [b, to]] = [unclearBy[i-1], unclearBy[i]];
  return from+(to-from)*(time-a)/(b-a);
}

// The size of the moon on the screen, in units: a point, the whole moon, the crater. Its
// logarithm is one smooth curve through the three.
const sizes = [5, 330, 500*radius/craterRadius].map(Math.log);
const moonSize = zoom => Math.exp(sizes[0]*(2*zoom-1)*(zoom-1)+sizes[1]*4*zoom*(1-zoom)+sizes[2]*zoom*(2*zoom-1));
// From the middle of the disc to the middle of the crater, in units.
const toCrest = (size, lean) => { const far = size*crestHigh/radius; return [far*Math.sin(lean), -far*Math.cos(lean)]; };
/** Where the middle of the crater stands. While the whole moon is in the picture the disc stands in the middle. */
function craterAt({ zoom = 1, at, lean = -.16 }) {
  if (at) return at;
  const [x, y] = toCrest(Math.min(moonSize(zoom), moonSize(.5)), lean), near = Math.min(1, Math.max(0, 2*zoom-1)), eased = near*near*(3-2*near);
  return [800+(1-eased)*x, 430*eased+(1-eased)*(450+y)];
}
/** The moon's disc in the frame for a state of the picture: [x, y, radius] in units, y down. */
export function discAt(state = {}) {
  const { zoom = 1, lean = -.16 } = state, size = moonSize(zoom), [x, y] = craterAt(state), [dx, dy] = toCrest(size, lean);
  return [x-dx, y-dy, size];
}
/** The state { zoom, at } for which the disc stands at X, Y with this RADIUS. */
export function stateOfDisc([x, y, size], lean = -.16) {
  let low = 0, high = 1.6;
  for (let i = 0; i < 40; i++) { const zoom = (low+high)/2; if (moonSize(zoom) < size) low = zoom; else high = zoom; }
  const [dx, dy] = toCrest(size, lean);
  return { zoom:low, at:[x+dx, y+dy] };
}

// The same moon for a window of the ship, where it is a few units large: only what one can still
// make out of its craters, the largest and the brightest.
function moonAfarSource() {
  const seen = atOnce(globeCraters(4)).filter(({ m, r }) => m[2] > .2 && r > 4)
    .sort((a, b) => b.r*(b.rays ? 9 : .5+b.fresh)-a.r*(a.rays ? 9 : .5+a.fresh)).slice(0, 14);
  const lean = -.16;
  return `
const vec4 moonCraters[14] = vec4[14](${seen.map(({ m, r }) => `vec4(${[...m, r/radius].map(v => v.toFixed(4)).join(',')})`).join(',')});
const vec2 moonKinds[14] = vec2[14](${seen.map(({ fresh, rays }) => `vec2(${(.35+.65*fresh).toFixed(3)},${rays.toFixed(1)})`).join(',')});
/* P, CENTRE and RADIUS are in units, y up, and PIXEL is the size of a pixel. LIGHT is the way to the star. */
vec3 moonAfar(vec3 sky, vec2 p, vec2 centre, float radius, vec3 light, float lamp, float pixel) {
  const mat2 lean = mat2(${[Math.cos(lean), Math.sin(lean), -Math.sin(lean), Math.cos(lean)].map(v => v.toFixed(6)).join(',')});
  vec2 q = lean*(p-centre)/radius;
  float r = length(q), fine = pixel/radius;
  if (r > 1.6+4.*fine) return sky;
  if (r < 1.+fine) {
    vec3 m = vec3(q,sqrt(max(0.,1.-r*r))), up = m, star = vec3(lean*light.xy,light.z);
    if (r > 1.) m.xy /= r;
    float dust = 0.;
    for (int i=0;i<14;i++) {
      vec3 off = m-moonCraters[i].xyz;
      float wide = max(moonCraters[i].w,.7*fine), t = length(off)/wide;
      if (t < 1.6) up -= off/(wide*max(t,.05))*.72*moonKinds[i].x*min(1.,moonCraters[i].w/fine)*(t*smoothstep(1.08,.70,t)-.30*exp(-30.*(t-1.16)*(t-1.16)));
      dust += moonKinds[i].y*exp(-t*t*.09);
    }
    dust += .22*sin(7.*m.x+4.*m.y+2.*sin(5.*m.y))*sin(6.*m.y-3.*m.x+2.*sin(8.*m.x));
    vec3 off = m-${vec(pole)};
    float hole = smoothstep(.150,.125,length(off)), high = dot(m,star);
    float lit = max(0.,dot(normalize(up),star))*smoothstep(-.02,.05,high);
    lit = mix(lit,1.15*lit/(lit+max(m.z,.05)),.62)*(1.-hole);
    vec3 c = vec3(${tone.ground.map((v, i) => (v*[1.07,.945,.80][i]*7.5*.108).toFixed(4)).join(',')})*(1.+.5*min(dust,1.))*lit*sunlight();
    // The night side is not quite as black as the hole.
    c += vec3(.004,.005,.008)*(1.-hole);
    sky = mix(sky,1.-exp(-c*1.32),clamp((1.-r)/fine+.5,0.,1.));
  }
  // The lamp fills one point, however small the moon is.
  vec2 d = (q-vec2(0.,${(crestHigh/radius).toFixed(4)}))/vec2(max(.10,1.05*fine),max(.047,1.05*fine));
  return sky+(1.-sky)*vec3(.92,.80,.55)*lamp*(exp(-dot(d,d))+.10*exp(-dot(d,d)*.10));
}`;
}
/** `moonAfar` needs `sunlight()`, how much of the star's light there is, like planet.mjs has it. */
export const moonAfar = moonAfarSource();

// Every step leaves the graphics card with no more than this many texels to work out.
const texelsAtOnce = { ground:1e6, window:1.3e5 };

/** The moon and the look into its crater. STATE: `zoom` (0 a point, .5 the whole moon, 1 the crater 1000 units wide), `at` (where
 *  the middle of the crater stands), `lean`, `sun` (the light of the star), `sky` (faint stars), `wide` (so many pixels wide, in the lower left corner, instead of the size of the film), and for the way into the
 *  library's picture `unclear` (how far it is as soft and grainy as that one) and `cells` (how many grains lie side by side). */
export function createCraterMoon(gl, compile, { small = false, targetWidth } = {}) {
  if (!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('The moon needs a graphics card that can paint heights');
  // A 4K frame sees the full set of maps. Even a direct seek or an
  // off-screen capture with no preceding shot gets the same terrain.
  const quality = small ? .36 : targetWidth
    ? Math.min(1, Math.max(.4, targetWidth/3456))
    : Math.min(.85, Math.max(.4, gl.drawingBufferWidth/3456));
  const scaled = size => size.map(texels => Math.round(texels*quality/16)*16);
  const programs = programsAhead(gl, compile, { stamp:[stampShader, stampVertex], ground:[groundShader], window:[windowShader], frame:[frameShader.replaceAll('LOOKS', small ? 4 : 6)] });
  const framebuffer = gl.createFramebuffer(), grounds = {}, pictures = [], temporary = new Set();
  const set = (program, kind, name, ...values) => gl[`uniform${kind}`](programs.at(program, name), ...values);

  function image(size, format, levels) {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, levels ? Math.floor(Math.log2(Math.max(...size)))+1 : 1, format, ...size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  }
  const forNow = picture => { temporary.add(picture); return picture; };
  const forget = picture => { temporary.delete(picture); gl.deleteTexture(picture); };
  function bind(program, named) {
    Object.entries(named).forEach(([name, picture], unit) => {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      set(program, '1i', name, unit);
    });
    gl.activeTexture(gl.TEXTURE0);
  }
  function onto(target, size) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, ...size);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }
  const mipmaps = picture => { gl.bindTexture(gl.TEXTURE_2D, picture); gl.generateMipmap(gl.TEXTURE_2D); };
  /** Paints a picture tile by tile, in half floats if it has FLOATS. PREPARE chooses the program and its values. */
  function* inTiles(size, target, floats, texels, prepare) {
    const side = Math.ceil(Math.sqrt(texels)/16)*16;
    for (let y = 0; y < size[1]; y += side) for (let x = 0; x < size[0]; x += side) {
      onto(target, size);
      prepare();
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, side, side);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      waitForCard(gl, floats);
      yield;
    }
  }

  /** Stamps lists of craters into a map: some thousand of them at once, or fewer if they are large on it. */
  function* stamped(size, part, lists) {
    const stamps = forNow(image(size, gl.RGBA16F, false)), array = gl.createVertexArray(), buffer = gl.createBuffer(), atOnce_ = 6000;
    onto(stamps, size);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const { data, count } of lists) for (let first = 0; first < count; first += atOnce_) {
      yield;
      onto(stamps, size);
      programs.use('stamp');
      set('stamp', '4f', 'part', ...part);
      set('stamp', '1i', 'textureSize_', size[0]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const some = data.subarray(8*first, 8*(first+atOnce_));
      gl.bufferData(gl.ARRAY_BUFFER, some, gl.STREAM_DRAW);
      for (const slot of [0, 1]) {
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, 16*slot);
        gl.vertexAttribDivisor(slot, 1);
      }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, some.length/8);
      waitForCard(gl, true);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ZERO);
    }
    gl.deleteVertexArray(array);
    gl.deleteBuffer(buffer);
    return stamps;
  }

  function* prepared() {
    while (!programs.advance()) yield;
    const lists = yield* allCraters(quality);
    const maps = [{ name:'globe', size:scaled([3456, 3456]), part:[0,0,0,0] },
      ...nearby.map(({ name, from, to, size }) => ({ name, size:scaled(size), part:[...from, ...to] }))];
    const texels = [2*globeReach*radius/maps[0].size[0], ...maps.slice(1).map(({ size, part }) => (part[2]-part[0])/size[0])];
    for (const [i, { name, size, part }] of maps.entries()) {
      yield;
      const stamps = yield* stamped(size, part, lists.slice(0, i+1));
      grounds[name] = forNow(image(size, gl.RGBA16F, true));
      yield* inTiles(size, grounds[name], true, texelsAtOnce.ground, () => {
        programs.use('ground');
        set('ground', '4f', 'part', ...part);
        set('ground', '2f', 'size', ...size);
        bind('ground', { stamps });
      });
      mipmaps(grounds[name]);
      forget(stamps);
    }
    for (const { from, to, size:full, ground, samples } of windows) {
      yield;
      const size = scaled(full), picture = image(size, gl.RGBA8, true);
      pictures.push(picture);
      yield* inTiles(size, picture, false, texelsAtOnce.window*4/samples, () => {
        programs.use('window');
        bind('window', grounds);
        set('window', '4f', 'texels', ...texels);
        set('window', '4f', 'frame_', ...from, ...to);
        set('window', '2f', 'size', ...size);
        set('window', '1f', 'least', ground/quality);
        set('window', '1i', 'samples', samples);
      });
      mipmaps(picture);
    }
    yield;
    for (const picture of [...temporary]) forget(picture);
  }
  const steps = prepared();
  let done = false;

  return {
    pictures:[],
    advance() {
      if (done) return true;
      const screen = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
      done = steps.next().done;
      gl.bindFramebuffer(gl.FRAMEBUFFER, screen);
      gl.viewport(...view);
      return done;
    },
    draw(seconds, _textures, state = {}) {
      const { zoom = 1, lean = -.16, sun = 1, sky = 0, wide, unclear:share = unclearAt(seconds) } = state, [x, y] = craterAt(state), width = wide ?? gl.getParameter(gl.VIEWPORT)[2], height = Math.round(width*9/16);
      gl.viewport(0, 0, width, height);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      programs.use('frame');
      bind('frame', Object.fromEntries(pictures.map((picture, i) => [`window${i}`, picture])));
      set('frame', '2f', 'resolution', width, height);
      set('frame', '2f', 'at', x, y);
      set('frame', '2f', 'rolled', Math.cos(lean), Math.sin(lean));
      set('frame', '1f', 'scale', moonSize(zoom)/radius);
      set('frame', '1f', 'sun', sun);
      set('frame', '1f', 'sky', sky);
      set('frame', '3f', 'groundTint', ...tone.ground);
      set('frame', '3f', 'frostTint', ...tone.frost);
      set('frame', '1f', 'pale', tone.pale);
      const cells = state.cells ?? Math.min(1150, .8*width);
      for (const [name, value] of Object.entries({ blurred:share*library.blurred/2560*1600, grainy:share*library.grainy*cells/1150, darkGrain:library.darkGrain, cells, exposed:seconds*2.5 })) set('frame', '1f', name, value);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    },
    release() {
      steps.return();
      for (const picture of [...pictures.splice(0), ...temporary]) gl.deleteTexture(picture);
      temporary.clear();
      gl.deleteFramebuffer(framebuffer);
      programs.release();
    },
  };
}

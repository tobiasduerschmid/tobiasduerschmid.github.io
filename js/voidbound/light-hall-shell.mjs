import { hangs, intoShell, leaning } from './cathedral-aims.mjs';
import { cornerSize, dot, girderLow, girderTop, mirrors, parts, plus, starSize, templates } from './cathedral-shape.mjs';
import { createLedger } from './gl-ledger.mjs';
import { filmDetail } from './film-detail.mjs';
import { floats } from './light-hall-places.mjs';
import { livingFire, paintStar, starPrograms } from './star-gas.mjs';

// The shell of the star in light-hall.mjs: the skeleton and the mirrors of cathedral.mjs, drawn in golden light. It is drawn half by half on a sheet of its own, with four samples in every pixel and with depth: first
// the half behind the star, and later the one before it.

const lies = `mat3(${hangs.flat().map(v => v.toFixed(6)).join(',')})`, radius = floats.shell.radius.toFixed(5), S = starSize.toFixed(6);
/** The face of the star as in the real shell. The camera of the hall has the uniform `seconds` already. M is a way from the star in the hall. */
export const hallFire = livingFire.replace('uniform float starGain, seconds,', 'uniform float starGain,')+`
const mat3 lying = ${lies};
// As the film of the real shell shows it: from deep orange over gold to a warm white.
vec3 starFace(vec3 m,float level,float fine) { vec3 c = fireAt(m*lying,level,log2(fine*heatFine/max(.10,level))); float h = max(c.r,1.15*c.g); return mix(c,h*mix(vec3(1.,.40,.055),vec3(1.,.80,.46),smoothstep(.7,7.,h)),.60*smoothstep(.25,1.2,h)); }
`;
const setting = `
const mat3 lies = ${lies}; // from the shell into the hall
vec3 inHall(vec3 p) { return star+lies*p*${radius}; }
vec4 seat(vec3 e) { vec2 m = onFrame(e); return vec4((m.x/800.-1.)*e.z,(1.-m.y/450.)*e.z,(e.z*.1-1.)*e.z,e.z); }`;
const start = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
const boneVertex = camera => start+`
layout(location=0) in vec3 at; layout(location=1) in vec3 off; layout(location=2) in vec3 n_; layout(location=3) in vec4 own;
layout(location=4) in vec3 begins; layout(location=5) in vec3 x_; layout(location=6) in vec3 y_; layout(location=7) in vec3 z_;
${camera}
${setting}
out vec3 place, n; flat out float bright;
const float shines[4] = float[4](.16,.42,1.,1.5);
void main() {
  mat3 frame_ = mat3(x_,y_,z_); vec3 middle = begins+frame_*at;
  // The upper bars of the girders bend with the ball, as in cathedral-shaders.mjs.
  if (length(x_) < .9) { vec3 line = begins+x_*at.x; middle += normalize(line)*(1.-length(line))*clamp((at.z-${girderLow.toFixed(5)})/(${girderTop.toFixed(5)}-${girderLow.toFixed(5)}),0.,1.); }
  vec3 e = seen(inHall(middle));
  // No bar is thinner than a pixel. It shines less instead.
  float foot = e.z/look.x*pixel/${radius}, wider = max(1.,.5*foot/own.y);
  if (int(own.x+.5)/4 == 3) wider = 0.; // the sheets that stand for the braces from afar
  place = inHall(middle+frame_*off*wider); n = lies*(normalize(x_)*n_.x+normalize(y_)*n_.y+normalize(z_)*n_.z); int code = int(own.x+.5); bright = shines[code%4]/sqrt(max(1.,wider))*(1.-own.w);
  gl_Position = seat(seen(place));
}`;
// What both share: which half a place belongs to, whether the plane has cut it away, and how far it has gathered.
const standing = `
in vec3 place;
out vec4 color;
uniform float swells, cutting;
/** How much of it is there. */
float there() {
  if (half_*dot(place-star,from-star) < 0.) return 0.;
  return standsAt(place)*stays()*smoothstep(pixel,-pixel,beyond(place)*look.x/length(place-from)*.7);
}
vec4 lit(vec3 light, float covers) {
  // As it gets its place it shines once. Where the plane cuts it, it glows for a moment.
  light *= 1.+1.1*(1.-smoothstep(0.,.35,told.x-.52-.46*clamp(.5+.5*(place.y-star.y)/${radius},0.,1.)));
  float edge = beyond(place)*look.x/length(place-from)/pixel; light += vec3(1.9,1.35,.62)*exp(-.12*edge*edge)*(.10*inside+cutting);
  return vec4(1.-exp(-1.32*light),1.)*covers;
}`;
const boneShader = camera => start+camera+`
in vec3 n; flat in float bright;
${filmDetail}
${standing}
void main() {
  float is = there(); if (is <= 0.) discard;
  vec3 up = normalize(place-star), f = normalize(n), ray = normalize(place-from), r = reflect(ray,f), toStar = star-place; float d = max(0.,dot(f,-up)), off = length(cross(toStar,r))/(${S}*${radius}), glint = dot(toStar,r) > 0. ? smoothstep(1.6,.7,off) : 0.;
  // Lines of light, brightest where they look at the star.
  vec3 light = mix(vec3(1.,.42,.065),vec3(1.,.70,.32),clamp(.5*bright+.6*glint,0.,1.))*bright*(.40+1.8*d+2.0*glint)*powerOf(0.)*(1.+.5*swells);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // The outer rims of the brass arcs pick up the cool light of the
    // window. The faces directly across from the star reflect its gold.
    float grazing = pow(1.-min(1.,abs(dot(f,ray))),3.);
    vec3 sky = vec3(.21,.36,.59)*smoothstep(-.3,.45,r.y);
    vec3 brass = mix(vec3(.46,.19,.032),vec3(1.,.78,.42),glint);
    light = .87*light+bright*powerOf(0.)*(brass*(.14+.54*d)+sky*(.08+.85*grazing));
  }
#endif
  color = lit(light*mix(1.,.80,inside),is);
}`;
const glassVertex = camera => start+`
layout(location=0) in vec3 tip; layout(location=1) in vec3 h1; layout(location=2) in vec3 h2; layout(location=3) in float leans; // 0, or the how-many-eth of those that lean it is
${camera}
${setting}
uniform float swing, turns[${leaning.length}];
out vec3 place, bary; flat out vec3 normal, closed; flat out float turned;
void main() {
  vec3 middle = (tip+h1+h2)/3., along = normalize(h2-h1), out_ = normalize(cross(along,tip-.5*(h1+h2))); if (dot(out_,middle) < 0.) out_ = -out_;
  turned = leans > .5 ? turns[int(leans+.5)-1] : swing;
  vec3 side = cross(out_,along), way = side*cos(turned)+out_*sin(turned), v = ((gl_VertexID == 0 ? tip : gl_VertexID == 1 ? h1 : h2)-middle)*.95;
  place = inHall(middle+along*dot(v,along)+way*dot(v,side)); normal = lies*cross(way,along); closed = lies*out_; bary = vec3(gl_VertexID == 0,gl_VertexID == 1,gl_VertexID == 2);
  gl_Position = seat(seen(place));
}`;
const glassShader = camera => start+camera+hallFire+`
in vec3 bary; flat in vec3 normal, closed; flat in float turned;
${standing}
void main() {
  float is = there(); if (is <= 0.) discard;
  vec3 ray = normalize(place-from), g = normalize(normal), r = reflect(ray,g), toStar = star-place;
  // A mirror shows what stands across from it: the dark hall with the blue of the window, and a breath of the star's glow.
  float off = length(cross(toStar,r))/(${S}*${radius}); vec3 light = vec3(.0060,.0110,.052)*(1.+.7*r.y)+(dot(toStar,r) > 0. ? vec3(.30,.115,.018)*exp(-max(0.,off-1.)*4.) : vec3(0.));
  // The star itself they show only as they close, all in the same measure, so its light comes back as an even wreath around it. While they turn no single one flares up.
  float shut_ = smoothstep(.55,1.,cos(turned));
  if (shut_ > 0.) {
    vec3 c = reflect(ray,normalize(mix(normalize(closed),normalize(place-star),.96))); float b = dot(toStar,c), aside = length(toStar-c*b)/(${S}*${radius}), size = length(place-from)*pixel/look.x/(${S}*${radius});
    if (b > 0.) { float level = sqrt(max(0.,1.-aside*aside)); if (aside < 1.) light = mix(light,starFace(normalize(place+c*(b-level*${S}*${radius})-star),level,size)*.42,shut_); else light += vec3(.34,.105,.012)*exp(-(aside-1.)*22.)*shut_; }
  }
  vec3 w = fwidth(bary), e = bary/max(w,vec3(1e-6)); float edge = min(e.x,min(e.y,e.z)), rim = exp(-.5*edge*edge)*smoothstep(.5,.12,max(w.x,max(w.y,w.z)));
  light += vec3(.95,.44,.085)*rim*(.12+.16*shut_);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // The opposite window, far sill and lit deck, softened in the foil.
    // Follow the reflected ray as each plate turns on its own hinge.
    float grazing = pow(1.-min(1.,abs(dot(g,ray))),3.);
    float sill = r.y+.19-.12*r.x+.08*r.z;
    vec3 room = mix(vec3(.088,.043,.015),vec3(.008,.028,.071),smoothstep(-.5,.2,sill));
    room += vec3(.045,.11,.15)*exp(-42.*sill*sill);
    float sky = smoothstep(-.18,.26,dot(closed,ray));
    light += room*(.15+.72*grazing)*(.24+.76*sky);
    // The foil is crimped into its frame. Fade out the recess as soon as
    // the clear glass between two bevels becomes narrower than a pixel.
    float resolved = 1.-smoothstep(.15,.38,max(w.x,max(w.y,w.z)));
    float lip = resolved*exp(-1.6*edge*edge);
    float bevel = resolved*exp(-1.3*(edge-1.3)*(edge-1.3));
    light *= 1.-.38*bevel;
    light += vec3(.285,.145,.037)*lip*(.24+.65*grazing+.28*shut_);
  }
#endif
  color = lit(light*powerOf(0.)*(1.+.5*swells),is);
}`;
/** The programs, for programs-ahead.mjs. CAMERA is that of light-hall-shaders.mjs. */
export const shellPrograms = camera => ({ ...starPrograms, bone:[boneShader(camera), boneVertex(camera)], glass:[glassShader(camera), glassVertex(camera)] });

export function createHallShell(gl, detailed) {
  const kept = createLedger(gl), sheets = new Map();
  let bones, glass, face;
  function lay(data, sizes, first, each, use = gl.STATIC_DRAW) {
    const buffer = gl.createBuffer(), stride = 4*sizes.reduce((a, b) => a+b); let o = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(first+i); gl.vertexAttribPointer(first+i, n, gl.FLOAT, false, stride, o); gl.vertexAttribDivisor(first+i, each); o += 4*n; });
    return buffer;
  }
  /** USE begins a program, and AT finds its uniforms. */
  function *prepare(use, at) {
    const painting = paintStar(gl, detailed ? 1024 : 512, use, at);
    for (let step; !(step = kept.keep(() => painting.next())).done || !(face = step.value);) yield;
    const made = yield* templates();
    kept.keep(() => {
      // The skeleton stands ready in two finenesses. The first is for the reflection in the floor, which is soft.
      bones = [0, 1].map(fineness => ['arch','rose','girder','hub'].map(name => {
        const corners = made[name][fineness];
        const vao = gl.createVertexArray(), list = new Float32Array(parts[name].length*12);
        gl.bindVertexArray(vao);
        lay(corners, [3, 3, 3, 4], 0, 0);
        return { vao, count:corners.length/cornerSize, list, where:lay(list, [3, 3, 3, 3], 4, 1, gl.DYNAMIC_DRAW), all:parts[name] };
      }));
      glass = { vao:gl.createVertexArray(), count:mirrors.length/10 };
      gl.bindVertexArray(glass.vao);
      // In the place of its own number each one that leans carries which of them it is.
      const rows_ = mirrors.map((v, i) => i%10 === 9 ? 0 : v);
      leaning.forEach((which, k) => { rows_[10*which+9] = k+1; });
      lay(rows_, [3, 3, 3, 1], 0, 1);
      gl.bindVertexArray(null);
    });
  }
  /** Hands the face of the star to the program in use. AT finds its uniforms. */
  function giveStar(at) {
    face.hand(at);
    for (const [name, value] of [['starGain', .74], ['grain', 1.1], ['patches', 0], ['alive', 1]]) gl.uniform1f(at(name), value);
  }
  function sheetOf(width, height) {
    const key = `${width} ${height}`;
    if (sheets.has(key)) return sheets.get(key);
    const made = createLedger(gl), it = { made };
    made.keep(() => {
      it.dense = gl.createFramebuffer(); it.onto = gl.createFramebuffer(); it.image = gl.createTexture();
      for (const [format, where] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
        const buffer = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), format, width, height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, it.dense);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, buffer);
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, it.image);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, it.onto);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, it.image, 0);
    });
    sheets.set(key, it);
    return it;
  }
  /**
   * Draws one HALF, -1 the far one and 1 the near one, on a sheet of this size, and gives its picture. FROM is where we stand, USE begins a program, AT finds its uniforms, SWING says how far the mirrors are
   * turned, LEANS how far each of those that lean, and SOFT is for a picture that nobody sees sharp.
   */
  function draw(half, [width, height], { from, use, at, swing, leans, soft = false }) {
    // Across the whole move the net fits within the square centred at
    // x = 1050 (the large model). Crop only the temporary multisample
    // buffers. The same integer pixel grid keeps every ray on its mirror.
    const across = width > 1920 && !soft ? height : width;
    const left = across === width ? 0 : Math.round(1050/1600*width-across/2);
    const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT), it = sheetOf(across, height), eye = intoShell(plus(from, floats.shell.at, -1));
    const begin = kind => { use(kind); gl.uniform1f(at(kind, 'half_'), half); gl.uniform1f(at(kind, 'pixel'), 1600/width); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, it.dense);
    gl.viewport(-left, 0, width, height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    begin('bone');
    for (const { vao, count, list, where, all } of bones[soft ? 0 : 1]) {
      const some = all.filter(({ middle, reach }) => half*dot(middle, eye) > -reach*Math.hypot(...eye));
      some.forEach(({ place }, i) => list.set(place, 12*i));
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, where);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, list, 0, 12*some.length);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, count, some.length);
    }
    begin('glass');
    giveStar(name => at('glass', name));
    gl.uniform1f(at('glass', 'swing'), swing);
    gl.uniform1fv(at('glass', 'turns'), leans);
    gl.bindVertexArray(glass.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, glass.count);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, it.dense);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, it.onto);
    gl.blitFramebuffer(0, 0, across, height, 0, 0, across, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(...view);
    gl.enable(gl.BLEND);
    return { image:it.image, scale:width/across, offset:left/across };
  }
  /** Gives the sheets back. The next picture makes them anew. */
  function forget() { for (const { made } of sheets.values()) made.release(); sheets.clear(); }
  return { prepare, draw, giveStar, forget, release() { forget(); kept.release(); } };
}

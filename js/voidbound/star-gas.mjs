import { waitForCard } from './card-pace.mjs';
import { filmDetail } from './film-detail.mjs';

// The star: everything about how its face looks and moves, for every scene that shows it. Whoever draws it gets its programs ready with `starPrograms`, paints what they
// read with `paintStar`, puts `livingFire` into a shader of its own, and hands the pictures over with `hand`.
//
// What one sees on a sun is gas that boils and streams. How hot each place is and the cells in which the gas wells up are painted once, on the six sides of two
// cubes around the star. The rest is their movement: `livingFire` lets them drift along currents, and lets each cell well up and sink again.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
const frameVertex = head+'out vec2 uv;\nvoid main() { uv = vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2)); gl_Position = vec4(uv*2.-1.,1.,1.); }';
export const solidNoise = `
float hash3(vec3 p) { p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+1.),f.x),f.y),f.z); }
float fbm(vec3 p) { float s = 0., w = .5; for (int i=0; i<6; i++) { s += w*n3(p); p = p.zxy*2.03+7.1; w *= .5; } return s; }`;
/** Which way a place of the side SIDE of a cube looks. */
const cubeWay = `
uniform int side;
vec3 wayOn(vec2 p) { return side == 0 ? vec3(1.,-p.y,-p.x) : side == 1 ? vec3(-1.,-p.y,p.x) : side == 2 ? vec3(p.x,1.,p.y) : side == 3 ? vec3(p.x,-1.,-p.y) : side == 4 ? vec3(p.x,-p.y,1.) : vec3(-p.x,-p.y,-1.); }`;
/** For a place P among cells: how far it is from the border to the next one, and a number that its own cell has. */
const cells = `
vec2 cellAt(vec3 p) {
  vec3 i = floor(p), f = fract(p); float first = 9., second = 9., own_ = 0.;
  for (int z=-1; z<=1; z++) for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
    vec3 g = vec3(x,y,z), c = i+g, d = g+.5+.42*(2.*vec3(hash3(c),hash3(c+31.),hash3(c+67.))-1.)-f; float away = dot(d,d);
    if (away < first) { second = first; first = away; own_ = hash3(c+113.); } else second = min(second,away);
  }
  return vec2(clamp(sqrt(second)-sqrt(first),0.,1.),own_);
}`;
/** How hot each place is, in r, and in g the granules: the smallest cells, that cover the whole star like grains of rice. */
const heatShader = head+`
in vec2 uv; out vec4 color;
${cubeWay}
${solidNoise}
${cells}
/** Folds of burning gas, that wind around each other. */
void main() {
  vec3 m = normalize(wayOn(uv*2.-1.)), w = vec3(fbm(m*5.+3.),fbm(m*5.+19.),fbm(m*5.+41.))-.5, v = vec3(fbm(m*13.+4.*w+7.),fbm(m*13.+4.*w+23.),fbm(m*13.+4.*w+31.))-.5;
  float broad = fbm(m*3.+1.6*w+11.), folds = 1.-abs(2.*fbm(m*8.+3.2*w+1.4*v)-1.), thin = 1.-abs(2.*fbm(m*30.+5.*w+4.*v)-1.), grain = fbm(m*90.+8.*v);
  color = vec4(clamp((1.05*(broad-.22)+.40*pow(folds,3.)+.24*pow(thin,2.5)+.26*(grain-.5))/1.4,0.,1.),0.,0.,1.);
  // No granule has straight sides, some are hotter than others, and thin cracks run into them.
  vec2 rice = cellAt(m*88.+3.*w+1.1*(vec3(n3(m*230.),n3(m*230.+9.),n3(m*230.+17.))-.5)); float cracks = 1.-abs(2.*n3(m*260.+5.)-1.);
  color.g = clamp(pow(smoothstep(.0,.72,rice.x),.72)*(.70+.45*rice.y)*(1.-.35*pow(cracks,5.)),0.,1.);
#ifdef FILM_DETAIL
  // Hot loops ride above the photosphere. Build their long, curling strands in
  // the same cube as the cells so both advection and mip filtering apply to
  // them. A folded field gives each tuft its own direction across the sphere.
  vec3 drift = vec3(n3(m*4.+7.),n3(m*4.+23.),n3(m*4.+31.))-.5;
  vec3 turn = m*6.4+1.65*drift+.34*w;
  float loops = n3(turn.yzx+24.);
  float flux = n3(turn)+.28*n3(2.04*turn.yzx+41.)+.087*(n3(3.71*turn.zxy+17.)-.5)+.088*(grain-.5);
  float band = 6.2831853*(flux*5.4+.22*v.z);
  float edge = max(0.,cos(band)), hollow = max(0.,cos(band+1.66));
  float tuft = smoothstep(.28,.71,loops)*(.6+.8*n3(turn*2.5+9.));
  float strand = max(0.,cos(2.5*band+2.4*w.y+.8*v.x));
  // The cooler underside lies next to a bank of light. At a distance the
  // bright and dark sides merge, retaining the star's original luminosity.
  color.r = clamp(color.r+(.28+.64*tuft)*(.104*edge*edge-.081*hollow),0.,1.);
  color.g = clamp(.78*color.g+.10+.53*tuft*(strand*strand-.25),0.,1.);
#endif
}`;
// Where the magnetic field holds the heat back there are spots. They come in ragged groups along two belts, as on the Sun: some large ones, drawn out from east to west and grown together, and small pores around them.
const spots = Array.from({ length:15 }, (_, i) => {
  const chance = k => { const v = Math.sin(i*127.1+k*311.7+4.3)*43758.5453; return v-Math.floor(v); }, high = (i%2 ? -1 : 1)*(.10+.46*chance(1)), a = 2.39996*i+.4, flat = Math.sqrt(1-high*high), size = .017+.026*chance(2)**1.5;
  const middle = [flat*Math.cos(a), high, flat*Math.sin(a)], east = [-Math.sin(a), 0, Math.cos(a)], north = [-high*Math.cos(a), flat, -high*Math.sin(a)];
  return Array.from({ length:6 }, (_, k) => { const x = (k === 0 ? 0 : k === 1 ? .9 : 5.6*(chance(10+k)-.32))*size, y = (k === 0 ? 0 : 1.7*(chance(20+k)-.5))*size, v = middle.map((m, c) => m+x*east[c]+y*north[c]), long = Math.hypot(...v); return [...v.map(c => c/long), size*(k === 0 ? 1 : k === 1 ? .72 : .16+.42*chance(30+k)**2)]; });
}).flat();
/** The cells in which the gas wells up: r how far a place is from the dark lane between two cells, g when it is the turn of this cell. And b how dark a spot is there, a how bright the field makes the gas beside it. */
const cellShader = head+`
in vec2 uv; out vec4 color;
${cubeWay}
${solidNoise}
${cells}
const vec4 spots[${spots.length}] = vec4[${spots.length}](${spots.map(s => `vec4(${s.map(v => v.toFixed(5)).join(',')})`).join(',')});
void main() {
  vec3 m = normalize(wayOn(uv*2.-1.)); vec2 well = cellAt(m*26.+.7*(vec3(n3(m*60.),n3(m*60.+9.),n3(m*60.+17.))-.5)); float dark = 0., bright = 0.;
  // What the spots of a group hold back adds up, so near ones grow together. PULL points from where it is strongest.
  float holds = 0.; vec3 pull = vec3(0.), heart_ = vec3(0.); vec3 bent = m+.0075*(vec3(n3(m*42.),n3(m*42.+9.),n3(m*42.+17.))-.5)*2.+.0032*(vec3(n3(m*130.),n3(m*130.+9.),n3(m*130.+17.))-.5)*2.;
  for (int k=0; k<${spots.length}; k++) { vec4 s = spots[k]; vec3 d = bent-s.xyz; float far = dot(d,d); if (far > .05) continue; float own_ = s.w*s.w/max(far,1e-6); holds += own_; pull += d*own_/max(far,1e-6); heart_ += s.xyz*own_; }
  if (holds > .02) {
    float far = inversesqrt(holds); vec3 along = normalize(pull+1e-6), q = (m-heart_/holds)*250.; q -= along*dot(q,along)*.93;
    // In the ring around a black heart fine bright threads run inwards.
    float threads = smoothstep(.22,.78,.66*n3(q+7.)+.34*n3(q*2.1+31.)), heart = smoothstep(.62,.44,far+.20*(threads-.5)), ring = smoothstep(1.12,.92,far+.24*(threads-.5));
    dark = max(heart,ring*(.76-.60*threads));
    // Beside it the field opens: bright and dark fibres sweep out of the spot, all bent the same way, and between them lie bright grains.
    vec3 sweep = normalize(along+.62*(far-1.)*cross(m,along)), w = (m-heart_/holds)*190.; w -= sweep*dot(w,sweep)*.90;
    float fibres = 1.-abs(2.*(.62*n3(w+3.)+.38*n3(w*2.2+17.))-1.), net = 1.-abs(2.*fbm(m*46.+7.)-1.), there = smoothstep(.98,1.35,far)*smoothstep(4.8,1.4,far);
    bright = there*(1.15*pow(fibres,4.)+.8*pow(net,7.)); dark = max(dark,there*.34*smoothstep(.45,.12,fibres));
  }
  // Long dark ribbons of cooler gas hang over the surface here and there.
  vec3 winds = vec3(fbm(m*3.2+3.),fbm(m*3.2+13.),fbm(m*3.2+23.))-.5; float ridge = 1.-abs(2.*fbm(m*2.3+1.9*winds+5.)-1.), ribbon = smoothstep(.925,.990,ridge+.030*(n3(m*120.)-.5))*smoothstep(.50,.60,n3(m*4.6+11.));
  dark = max(dark,.50*ribbon*(.60+.40*n3(m*70.)));
  color = vec4(well,clamp(dark,0.,1.),clamp(bright,0.,1.));
}`;
/** The programs that paint what `livingFire` reads, each as [fragment, vertex]. */
export const starPrograms = { heat:[heatShader, frameVertex], cells:[cellShader, frameVertex] };

/** An empty cube, SIZE texels wide. */
export function cubeOf(gl, size, format) {
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, image);
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1+Math.floor(Math.log2(size)), format, size, size);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, name, value);
  return image;
}
/** So many milliseconds a step of the painting takes. */
const step = 4;
// Where the two pictures are handed over, on units that nobody else here uses.
const units = { heatMap:5, cellMap:7 };
/**
 * Paints them in small parts, for the film goes on meanwhile. Each part waits for the card: it costs the processor nothing, and several of them at once would hold the film up.
 * SIZE is how many texels a side of the cube of the heat has. USE begins one of the programs above by its name, and AT finds its uniforms. At the end it gives
 *   hand(at)   gives the pictures to the program in use, whose shader has `livingFire`. AT finds its uniforms by their name. The rest of them, the look, is up to the caller.
 *   letGo()    takes them off the units again.
 */
export function *paintStar(gl, size, use, at) {
  const empty = gl.createVertexArray(), frames = { heat:gl.createFramebuffer(), cells:gl.createFramebuffer() }, rows = 32;
  // Whoever asks for the next parts does so once for each picture on the screen. So there are as many of them in a step as fit into a few milliseconds.
  // The time until the next picture is not ours: the clock begins again after each `yield`.
  let begun = performance.now();
  const enough = () => performance.now()-begun > step;
  const paint = (name, size, onto, uniform, from) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frames[name]);
    onto();
    gl.viewport(0, 0, size, size);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, from, size, rows);
    use(name);
    uniform();
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    waitForCard(gl);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  function *paintCube(name, cube, size) {
    for (let i=0; i<6; i++) for (let from=0; from<size; from+=rows) {
      paint(name, size, () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X+i, cube, 0), () => gl.uniform1i(at(name, 'side'), i), from);
      if (enough()) { yield; begun = performance.now(); }
    }
    smaller(gl.TEXTURE_CUBE_MAP, cube);
    if (enough()) { yield; begun = performance.now(); }
  }
  const smaller = (kind, image) => { gl.bindTexture(kind, image); gl.generateMipmap(kind); gl.bindTexture(kind, null); };

  const heatMap = cubeOf(gl, size, gl.RG8);
  yield* paintCube('heat', heatMap, size);
  const cellMap = cubeOf(gl, size/2, gl.RGBA8);
  yield* paintCube('cells', cellMap, size/2);
  for (const frame of Object.values(frames)) gl.deleteFramebuffer(frame);
  gl.deleteVertexArray(empty);
  yield;

  const pictures = [['heatMap', gl.TEXTURE_CUBE_MAP, heatMap], ['cellMap', gl.TEXTURE_CUBE_MAP, cellMap]];
  return {
    hand(at) {
      for (const [name, kind, image] of pictures) { gl.activeTexture(gl.TEXTURE0+units[name]); gl.bindTexture(kind, image); gl.uniform1i(at(name), units[name]); }
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(at('heatFine'), size*2/Math.PI);
    },
    letGo() {
      for (const [name, kind] of pictures) { gl.activeTexture(gl.TEXTURE0+units[name]); gl.bindTexture(kind, null); }
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}

// The shell in the window (alone) is baked ahead of time and cached between
// mirror turns. Give every part of that picture the same finish, including the
// star in reflection. The moving face and the live camera use the frame budget.
export const starDetail = `
${filmDetail}
uniform float alone;
#ifdef FILM_DETAIL
bool fineStar() { return alone > .5 || filmDetail() > 0.; }
#endif`;

/**
 * The face of the star at M, as an amount of light, dark red in its depth and white where it wells up. LEVEL is 1 where we look straight down on it. LOD says how
 * coarse: how many texels of the cube of its heat are under a pixel, as a power of two. LIVES is 0 for an even face, on which a living one can be laid later.
 */
export const livingFire = `
${starDetail}
${solidNoise}
uniform samplerCube heatMap, cellMap;
uniform float heatFine; // how many texels the cube of the heat has for each radian
/** The look: how bright it is, its clock, how much darker its dark places are, the finest level at which it is read, and 0 for an even face. */
uniform float starGain, seconds, grain, patches, alive;
vec3 fireOf(vec3 m, float level, float lod, float lives) {
  float heat = .70, fine_ = 0.;
  if (lives > 0.) {
    // The gas streams along currents that wind around each other. What they carry would be drawn out more and more, so it is followed twice, half a turn apart,
    // and each time only seen while it is still in shape. Each region starts anew at its own time, or the whole face would beat.
    lod = max(lod,patches);
    float t = seconds, turns = t/11.+.5*sin(m.x*3.1+m.y*2.3)+.4*sin(m.z*3.7-m.y*1.9+2.), a = fract(turns), b = fract(turns+.5), share = abs(2.*a-1.);
    vec3 stream = cross(m,vec3(sin(m.y*7.+m.z*3.+.06*t)+.6*sin(m.z*13.-m.x*5.-.08*t),sin(m.z*6.-m.x*4.+1.7-.05*t)+.6*sin(m.x*12.+m.y*6.+.07*t),sin(m.x*7.5+m.y*2.+4.+.05*t)+.6*sin(m.y*14.-m.z*4.-.06*t)))*.115;
    vec3 early = m+stream*(a-.5), late = m+stream*(b-.5);
    // Where the two mix they are paler than each alone, which is put right.
    vec2 first_ = textureLod(heatMap,early,lod).rg, second_ = textureLod(heatMap,late,lod).rg; float mean_ = .5; heat = mean_+(mix(first_.r,second_.r,share)-mean_)/sqrt(share*share+(1.-share)*(1.-share));
    // Its folds have a depth: their one side is brighter than their other.
    float reach = max(.0022,1.6*exp2(lod)/heatFine); vec3 aside = normalize(cross(m,vec3(.28,.86,.42)))*reach; float leading = share > .5 ? textureLod(heatMap,late+aside,lod).r-second_.r : textureLod(heatMap,early+aside,lod).r-first_.r;
    fine_ = clamp(2.1*leading,-.20,.20)*abs(2.*share-1.)*smoothstep(4.,1.,lod);
    // Surges of hot gas from the depth roam over all of it, each for some seconds.
    vec2 roll = vec2(cos(.021*t),sin(.021*t)); vec3 deep = vec3(roll.x*m.x-roll.y*m.z,m.y,roll.y*m.x+roll.x*m.z).yzx;
    float surge = textureLod(heatMap,deep+.10*stream,max(lod,5.)).r; heat += .02+.62*(surge-.5);
    // Now and then one of the hot regions flares up, brightest in its fine threads, and dies down again within seconds.
    heat += .55*min(1.,grain*grain)*smoothstep(.54,.68,surge)*pow(.5+.5*sin(t*.62+m.x*8.+m.y*6.5+m.z*7.2),7.)*max(0.,heat-.28);
    heat *= 1.4*mix(.86,1.05,sqrt(level));
    // It boils: hot gas wells up in the middle of a cell, spreads, cools and sinks in the dark lanes, and then another one wells up.
    float seen = smoothstep(2.5,6.,heatFine/26.*exp2(-lod)); // so many pixels a cell has
    if (seen > 0.) {
      vec2 one = textureLod(cellMap,early,max(0.,lod-1.)).rg, two = textureLod(cellMap,late,max(0.,lod-1.)).rg, age = .5+.5*sin(6.2831853*(vec2(one.g,two.g)+t*.13));
      vec2 wells = smoothstep(vec2(.20)-.20*age,vec2(.95)-.35*age,vec2(one.r,two.r))*(.35+.65*age);
      heat += seen*.30*(mix(wells.x,wells.y,share)-.20);
    }
    // The granules, as soon as they are a few pixels wide.
    float grains = smoothstep(2.6,5.5,heatFine/88.*exp2(-lod)); if (grains > 0.) fine_ += grains*.42*(mix(first_.g,second_.g,share)-.46);
    // From close by its picture is too coarse, and finer threads of gas come in.
    if (lod < .6) { vec3 q = m*330.+27.*vec3(sin(m.y*9.+m.z*4.),sin(m.z*8.+m.x*5.),sin(m.x*7.+m.y*6.))+vec3(0.,0.,seconds*.6); q += 1.7*vec3(n3(q*.5),n3(q*.5+9.),n3(q*.5+17.)); float threads = 1.-abs(2.*n3(q)-1.), small_ = 1.-abs(2.*n3(q*2.3+5.)-1.); heat += smoothstep(.6,-1.4,lod)*(.17*(threads*threads-.40)+.10*(small_*small_-.40)); }
    // A coarse picture is flat, so what is left in it gets its full range back.
    heat = .70+(heat-.70)*grain*(1.+.26*patches);
    // Also the coolest regions glow.
    heat = mix(heat,.30,.45*smoothstep(.34,.02,heat));
    // The fine things keep their strength also where the large ones are calmed.
    heat += fine_;
    // The spots stay where they are, and so do the bright veins beside them. A spot is not black: it glows too, only less than all around it.
    vec2 marks = textureLod(cellMap,m,max(0.,lod-1.)).ba; heat = mix(heat,.10+.16*heat,.86*marks.x)+.27*min(1.,grain*grain)*marks.y*(1.-marks.x);
#ifdef FILM_DETAIL
    if (fineStar()) {
      // The top layer of gas hangs above the denser one. Looking obliquely
      // through it reveals a hotter fringe beside each dark filament.
      float arc = exp2(lod)/heatFine;
      float slant = 1.-min(1.,level);
      float activity = min(1.,grain*grain)*(1.-smoothstep(.003,.012,arc));
      vec3 rise = .0075*slant*cross(m,vec3(.37,.80,-.46));
      float high = mix(textureLod(heatMap,early+rise,lod).r,textureLod(heatMap,late+rise,lod).r,share);
      float low = mix(first_.r,second_.r,share);
      float facula = clamp((high-low)*1.7,-.12,.18);
      float flare = marks.y*(1.-marks.x);
      heat += activity*(facula+.22*flare*slant-.10*marks.x);
      // Below the resolution of the cubemap, a filament splits into fibres.
      // Their positions follow both currents. Fade before the Nyquist limit.
      float fineGas = activity*(1.-smoothstep(.00045,.00195,arc));
      if (fineGas > 0.) {
        vec3 bend = 2.*vec3(n3(27.*m+7.),n3(27.*m+17.),n3(27.*m+23.));
        vec2 lanes = vec2(n3(early*182.+bend),n3(late*182.+bend));
        vec2 rifts = abs(lanes-.5);
        float thread = mix(rifts.x,rifts.y,share);
        heat += fineGas*(.10*(smoothstep(.006,.10,thread)-.72)+.045*(mix(lanes.x,lanes.y,share)-.5));
      }
      // Keep structure in the white cores. Gradual darkening over the disc
      // gives the glowing atmosphere at the limb a cooler layer behind it.
      heat -= min(1.,grain)*(.18*max(0.,heat-.86)+.108*slant*slant);
    }
#endif
    // Towards its edge one looks through cooler gas: so it is a ball.
    heat *= mix(.80,1.,smoothstep(0.,.62,level));
  }
  vec3 c = mix(vec3(.60,.080,.007),vec3(1.02,.175,.012),smoothstep(.02,.20,heat)); c = mix(c,vec3(1.75,.46,.036),smoothstep(.16,.42,heat)); c = mix(c,vec3(3.2,1.35,.17),smoothstep(.38,.64,heat)); c = mix(c,vec3(6.2,3.9,1.15),smoothstep(.62,.88,heat)); c = mix(c,vec3(11.,8.8,4.6),smoothstep(.86,1.12,heat));
  // A bright rim, where one looks along the glowing air. It is as uneven as the gas itself.
  // Where it only smoulders through the cracks of the shut shell it is red.
  return (c+vec3(9.,3.9,.70)*pow(1.-level,4.4)*(.30+.80*clamp(heat,0.,1.2)))*starGain*mix(vec3(1.,.42,.20),vec3(1.),smoothstep(.10,.50,starGain));
}
vec3 fireAt(vec3 m, float level, float lod) { return fireOf(m,level,lod,alive); }`;

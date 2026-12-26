import { girderLow, girderTop, ribWays, starSize } from './cathedral-shape.mjs';

// The shaders of cathedral.mjs. The star is in the middle and the shell has the radius 1, see cathedral-shape.mjs.
//
// Everything is drawn with four samples in a pixel. The star is a hundred times as bright as the metal before it, and the mean of the two would be as good as white: every edge would have steps. So each colour is
// squeezed by `packed` before the card takes the mean, and opened again in `filmShader`.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n', S = starSize.toFixed(6);
const camera = `
uniform mat3 look; // right, up and ahead
uniform vec3 from;
uniform vec4 lens; // focal length, half the height of the picture, and its middle, in a picture 1600 wide
uniform float nearest, pixelAt; // what lies nearer is cut off; how wide a pixel is at the distance 1
vec4 put(vec3 p) { vec3 e = (p-from)*look; return vec4((lens.x*e.xy+lens.zw*e.z)/vec2(800.,lens.y),e.z-2.*nearest,e.z); }`;
/** `packed` for a colour that goes onto the sheet of cathedral.mjs, and `unpacked` for one that is read from it. */
export const packing = `
vec3 packed(vec3 c) { return c/(1.+.4*max(c.r,max(c.g,c.b))); }
vec3 unpacked(vec3 c) { return c/max(.02,1.-.4*max(c.r,max(c.g,c.b))); }`;
const noise = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }`;
const solidNoise = `
float hash3(vec3 p) { p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+1.),f.x),f.y),f.z); }
float fbm(vec3 p) { float s = 0., w = .5; for (int i=0; i<6; i++) { s += w*n3(p); p = p.zxy*2.03+7.1; w *= .5; } return s; }`;

/** For the pass that draws what a mirror shows: it leaves out what lies behind the mirror. Only there, for a shader that can drop pixels takes longer. */
export const clipped = (source, yes) => source.replace('CLIPS', yes ? 'uniform vec4 cutAway;' : '').replace(/CUT\((.*?)\);/, yes ? 'if (dot(cutAway,vec4($1,1.)) < 0.) discard;' : '');

export const frameVertex = head+'out vec2 uv;\nvoid main() { uv = vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2)); gl_Position = vec4(uv*2.-1.,1.,1.); }';

// ---- The star. Its gas gets painted once, on the six sides of two cubes: how hot each place is, and the cells in which it boils. -----------------------------------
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
export const heatShader = head+`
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
}`;
// Where the magnetic field holds the heat back there are spots. They come in ragged groups along two belts, as on the Sun: some large ones, drawn out from east to west and grown together, and small pores around them.
const spots = Array.from({ length:15 }, (_, i) => {
  const chance = k => { const v = Math.sin(i*127.1+k*311.7+4.3)*43758.5453; return v-Math.floor(v); }, high = (i%2 ? -1 : 1)*(.10+.46*chance(1)), a = 2.39996*i+.4, flat = Math.sqrt(1-high*high), size = .017+.026*chance(2)**1.5;
  const middle = [flat*Math.cos(a), high, flat*Math.sin(a)], east = [-Math.sin(a), 0, Math.cos(a)], north = [-high*Math.cos(a), flat, -high*Math.sin(a)];
  return Array.from({ length:6 }, (_, k) => { const x = (k === 0 ? 0 : k === 1 ? .9 : 5.6*(chance(10+k)-.32))*size, y = (k === 0 ? 0 : 1.7*(chance(20+k)-.5))*size, v = middle.map((m, c) => m+x*east[c]+y*north[c]), long = Math.hypot(...v); return [...v.map(c => c/long), size*(k === 0 ? 1 : k === 1 ? .72 : .16+.42*chance(30+k)**2)]; });
}).flat();
/** The cells in which the gas wells up: r how far a place is from the dark lane between two cells, g when it is the turn of this cell. And b how dark a spot is there, a how bright the field makes the gas beside it. */
export const cellShader = head+`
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
export const fire = `
${solidNoise}
uniform samplerCube heatMap, cellMap;
uniform vec2 finest; // how many texels the cubes of the heat and of the skeleton have for each radian
uniform float starGain, seconds, grain, patches;
/** The face of the star at M, dark red in its depth and white where it wells up. LEVEL is 1 where we look straight down on it. LOD says how coarse. */
vec3 fireAt(vec3 m, float level, float lod) {
  // The gas streams along currents that wind around each other. What they carry would be drawn out more and more, so it is followed twice, half a turn apart,
  // and each time only seen while it is still in shape. Each region starts anew at its own time, or the whole face would beat.
  lod = max(lod,patches);
  float t = seconds, turns = t/11.+.5*sin(m.x*3.1+m.y*2.3)+.4*sin(m.z*3.7-m.y*1.9+2.), a = fract(turns), b = fract(turns+.5), share = abs(2.*a-1.);
  vec3 stream = cross(m,vec3(sin(m.y*7.+m.z*3.+.06*t)+.6*sin(m.z*13.-m.x*5.-.08*t),sin(m.z*6.-m.x*4.+1.7-.05*t)+.6*sin(m.x*12.+m.y*6.+.07*t),sin(m.x*7.5+m.y*2.+4.+.05*t)+.6*sin(m.y*14.-m.z*4.-.06*t)))*.115;
  vec3 early = m+stream*(a-.5), late = m+stream*(b-.5);
  // Where the two mix they are paler than each alone, which is put right.
  vec2 first_ = textureLod(heatMap,early,lod).rg, second_ = textureLod(heatMap,late,lod).rg; float mean_ = .5, heat = mean_+(mix(first_.r,second_.r,share)-mean_)/sqrt(share*share+(1.-share)*(1.-share));
  // Its folds have a depth: their one side is brighter than their other.
  float reach = max(.0022,1.6*exp2(lod)/finest.x); vec3 aside = normalize(cross(m,vec3(.28,.86,.42)))*reach; float leading = share > .5 ? textureLod(heatMap,late+aside,lod).r-second_.r : textureLod(heatMap,early+aside,lod).r-first_.r;
  float fine_ = clamp(2.1*leading,-.20,.20)*abs(2.*share-1.)*smoothstep(4.,1.,lod);
  // Surges of hot gas from the depth roam over all of it, each for some seconds.
  vec2 roll = vec2(cos(.021*t),sin(.021*t)); vec3 deep = vec3(roll.x*m.x-roll.y*m.z,m.y,roll.y*m.x+roll.x*m.z).yzx;
  float surge = textureLod(heatMap,deep+.10*stream,max(lod,5.)).r; heat += .02+.62*(surge-.5);
  // Now and then one of the hot regions flares up, brightest in its fine threads, and dies down again within seconds.
  heat += .55*min(1.,grain*grain)*smoothstep(.54,.68,surge)*pow(.5+.5*sin(t*.62+m.x*8.+m.y*6.5+m.z*7.2),7.)*max(0.,heat-.28);
  heat *= 1.4*mix(.86,1.05,sqrt(level));
  // It boils: hot gas wells up in the middle of a cell, spreads, cools and sinks in the dark lanes, and then another one wells up.
  float seen = smoothstep(2.5,6.,finest.x/26.*exp2(-lod)); // so many pixels a cell has
  if (seen > 0.) {
    vec2 one = textureLod(cellMap,early,max(0.,lod-1.)).rg, two = textureLod(cellMap,late,max(0.,lod-1.)).rg, age = .5+.5*sin(6.2831853*(vec2(one.g,two.g)+t*.13));
    vec2 wells = smoothstep(vec2(.20)-.20*age,vec2(.95)-.35*age,vec2(one.r,two.r))*(.35+.65*age);
    heat += seen*.30*(mix(wells.x,wells.y,share)-.20);
  }
  // The granules, as soon as they are a few pixels wide.
  float grains = smoothstep(2.6,5.5,finest.x/88.*exp2(-lod)); if (grains > 0.) fine_ += grains*.42*(mix(first_.g,second_.g,share)-.46);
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
  // Towards its edge one looks through cooler gas: so it is a ball.
  heat *= mix(.80,1.,smoothstep(0.,.62,level));
  vec3 c = mix(vec3(.60,.080,.007),vec3(1.02,.175,.012),smoothstep(.02,.20,heat)); c = mix(c,vec3(1.75,.46,.036),smoothstep(.16,.42,heat)); c = mix(c,vec3(3.2,1.35,.17),smoothstep(.38,.64,heat)); c = mix(c,vec3(6.2,3.9,1.15),smoothstep(.62,.88,heat)); c = mix(c,vec3(11.,8.8,4.6),smoothstep(.86,1.12,heat));
  // A bright rim, where one looks along the glowing air. It is as uneven as the gas itself.
  // Where it only smoulders through the cracks of the shut shell it is red.
  return (c+vec3(9.,3.9,.70)*pow(1.-level,4.4)*(.30+.80*clamp(heat,0.,1.2)))*starGain*mix(vec3(1.,.42,.20),vec3(1.),smoothstep(.10,.50,starGain));
}`;
export const starVertex = head+`layout(location=0) in vec3 at;\n${camera}\nuniform vec3 starAt;\nout vec3 m;\nvoid main() { m = at; gl_Position = put(starAt+at*${S}); }`;
export const starShader = head+`
in vec3 m; out vec4 color; uniform vec3 fromEye, starAt; uniform float pixelAt;
${packing}
${fire}
CLIPS
void main() {
  CUT(starAt+m*${S});
  vec3 n = normalize(m), way = starAt+n*${S}-fromEye; float far = length(way), level = max(0.,-dot(n,way)/far);
  color = vec4(packed(fireAt(n,level,log2(far*pixelAt/${S}*finest.x/sqrt(max(level,.08))))),1.);
}`;

// ---- What a mirror meets ----------------------------------------------------------------------------------------------------
const surroundings = `
uniform mat3 heavensLie;
uniform vec3 fromEye;
uniform vec4 ball; // the ball on which the ground lies here: its middle, and its radius. It is the shell itself, unless cathedral-stretch.mjs lays it out wider
uniform float opened, pixelAt; // how far the mirrors stand open, 0 to 1; how wide a pixel is at the distance 1
const float S = ${S};
const vec3 starlight = vec3(15.,6.9,1.9);
${packing}
SKY
${noise}
${fire}
CLIPS
vec3 night(vec3 ray, float blur) { return skyAll(heavensLie*ray,blur); }
vec3 bronzeOf(float bright) { return mix(vec3(.004,.004,.006),vec3(1.5,.62,.135),bright*bright)+vec3(2.6,1.3,.36)*bright*bright*bright*bright; }`;
const meeting = `
uniform float gleam; // how much of the star the mirrors throw to us, less than 1 while they turn in a calm picture
uniform float bare; // 1 if the skeleton is drawn into the mirror itself afterwards
uniform samplerCube bones; // the skeleton as the star sees it: r how much the girders cover and g the arches, b how bright all of it is and a how much it covers
/** What a mirror at P shows along R. SPREAD is how wide the piece is that one pixel shows, as an angle, and STARAT where the star is for it, see oneStar. */
vec3 meets(vec3 p, vec3 r, float spread, vec3 starAt) {
  vec3 s_ = p-starAt; float near_ = dot(s_,r), beside = dot(s_,s_)-near_*near_, off = sqrt(max(0.,beside))/S;
  float b = dot(p,r), c = dot(p,p)-b*b, t = -b+sqrt(max(0.,1.-c)), lod = log2(spread*finest.y);
  if (near_ < 0. && off < 1.) { vec3 m = (s_+r*(-near_-sqrt(S*S-beside)))/S; return fireAt(m,max(.02,-dot(m,r)),log2(spread*finest.x/S)+.6)*gleam+vec3(.010,.005,.004)*(1.-gleam); }
  vec3 sky = night(r,max(0.,log2(spread/pixelAt)+uBlur));
  if (dot(p-ball.xyz,r) > 0.) {
    // Out into the night, past the arches.
    float s = -b+sqrt(max(0.,1.02*1.02-c)), low = -b+sqrt(max(0.,1.007*1.007-c)); float known = (1.-bare)*step(ball.w,1.001); vec4 all = textureLod(bones,p+r*low,lod), over = textureLod(bones,p+r*s,lod); float girder = all.r*known, arch = over.g*known;
    return (sky*(1.-arch)+bronzeOf(over.b)*arch*.35*opened)*(1.-girder)+bronzeOf(all.b)*girder*.25*opened;
  }
  // Across the inside: there stand the ribs of the far side, and between them mirrors, more or less from their edges, with the light of the star on them.
  vec3 q = p+r*t; vec2 rib = textureLod(bones,q,lod).ba*(1.-bare); float slant = 1.-min(1.,abs(dot(r,normalize(q)))), faces = mix(1.,min(1.,.12+1.3*slant),opened)*(1.-.5*bare);
  vec3 plates_ = vec3(.012,.006,.006)*slant+vec3(.005,.009,.034);
  return mix(mix(sky,plates_,faces),bronzeOf(rib.x)*1.5,rib.y)+(near_ < 0. ? vec3(2.4,.80,.12)*exp(-(off-1.)*26.)*starGain : vec3(0.));
}`.replace('uBlur', '.3');

// ---- The mirrors ------------------------------------------------------------------------------------------------------------
export const mirrorVertex = head+`
layout(location=0) in vec3 tip; layout(location=1) in vec3 h1; layout(location=2) in vec3 h2; layout(location=3) in float own;
${camera}
uniform vec4 ball;
uniform ivec4 grid; // for a lattice of mirrors that is not in the list: where its numbers begin, how many there are in a row, and 1
uniform vec3 gridAt, gridU, gridV; uniform vec4 bounds[3]; // its origin, its steps, and the sides of the frame
uniform int first; // the number of the first one that is drawn
uniform float swing; // how far they are turned out of the net
uniform vec2 aim; // one can lean in a way of its own: which, and how far
out vec3 place, bary; flat out vec3 normal, along; flat out vec2 mine;
void main() {
  vec3 a = tip, b = h1, c = h2; float mark = own;
  if (mark < 0. && grid.w == 0) { gl_Position = vec4(2.,2.,2.,1.); return; }
  if (grid.w > 0) {
    int k = (gl_InstanceID+first)/2; bool down = ((gl_InstanceID+first)&1) == 1; float i = float(grid.x+k/grid.z), j = float(grid.y+k%grid.z);
    vec3 p = gridAt+i*gridV+j*gridU; a = down ? p+gridU : p+gridV; b = down ? p+gridV : p; c = down ? p+gridU+gridV : p+gridU; mark = fract(sin(i*12.9898+j*78.233+(down ? 37.7 : 0.))*4375.85);
    // Only whole ones within the frame.
    bool whole = true; for (int s=0; s<3; s++) whole = whole && dot(bounds[s],vec4(a,1.)) > 0. && dot(bounds[s],vec4(b,1.)) > 0. && dot(bounds[s],vec4(c,1.)) > 0.;
    if (!whole) { gl_Position = vec4(2.,2.,2.,1.); return; }
  }
  vec3 middle = (a+b+c)/3.; along = normalize(c-b);
  vec3 out_ = normalize(cross(along,a-.5*(b+c))); if (dot(out_,middle-ball.xyz) < 0.) out_ = -out_;
  float turn = grid.w == 0 && int(aim.x) == gl_InstanceID+first ? aim.y : swing;
  vec3 side = cross(out_,along), way = side*cos(turn)+out_*sin(turn), v = ((gl_VertexID == 0 ? a : gl_VertexID == 1 ? b : c)-middle)*mix(.985,1.,smoothstep(.97,1.,cos(turn)));
  place = middle+along*dot(v,along)+way*dot(v,side); normal = cross(way,along)*sign(dot(cross(side,along),out_)); bary = vec3(gl_VertexID == 0,gl_VertexID == 1,gl_VertexID == 2); mine = vec2(mark,turn);
  gl_Position = put(place);
}`;
export const mirrorShader = head+`
in vec3 place, bary; flat in vec3 normal, along; flat in vec2 mine;
out vec4 color;
uniform float bent, skyIn, shimmer, flash, seams, hems, coat, astray; uniform vec3 seamAt, seamTo;
uniform vec4 oneStar; // with 1 at the end: the mirrors show the star as if all of them stood at this place. Then its image is one round disc, over however many it goes // COAT draws only what lies on a near mirror: its edge, its panels, and a trace of colour
${surroundings}
${meeting}
/**
 * Between shut mirrors is a dark slender gap, as deep as their girder, and in it burns the light inside: a white-gold core as thin as a razor, warm gold beside it, and a glow that lies along the gap on the faces of
 * the mirrors. MOST is how wide a pixel is, in heights of the mirror. In alpha: how much it covers.
 */
vec4 gapAt(vec3 bary, float most) {
  const float wide = .013, thin = .0017; // At the very edge a sample can lie a little outside of the mirror.
  float e = max(0.,min(bary.x,min(bary.y,bary.z))), corner = max(0.,1.-max(bary.x,max(bary.y,bary.z))), soft_ = .75*most, far_ = smoothstep(.45,.10,most);
  float covers = (1.-smoothstep(wide-soft_,wide+soft_,e))*min(1.,1.5*wide/most)*far_*(1.-min(.85,seams)); // where light burns in it, no dark slit is left beside it
  // One line can be brighter than the others.
  float spot = dot(seamTo,seamTo) > 0. ? 6.*exp(-pow(length(cross(place-seamAt,seamTo))/.008,2.))*far_ : 0.;
  // The core never gets thinner than a pixel, and then shines less. Where six gaps meet stands a small soft star.
  float core = max(thin,.62*most), knot = max(.016,1.1*most), light = 14.*exp(-pow(e/core,2.))*sqrt(thin/core)+3.*exp(-e/.011)+.50*exp(-e/.085)+11.*exp(-pow(corner/knot,2.))*(.016/knot)+1.5*exp(-corner/.055);
  // Where a mirror is only a few pixels large, the mean of all that over its face: there the lines run together into a golden shimmer.
  light = mix(light,.42,smoothstep(.07,.34,most))*.17*seams*(1.+.35*spot);
  // Weak light is a deep orange, stronger light gold, and only the strongest white.
  vec3 tint = mix(mix(vec3(1.,.30,.034),vec3(1.,.54,.15),smoothstep(.25,2.2,light)),vec3(1.,.85,.60),smoothstep(2.,10.,light));
  return vec4(light*tint,covers*.94);
}
void main() {
  CUT(place);
  vec3 way = place-fromEye; float far = length(way); vec3 ray = way/far, up = normalize(place-ball.xyz), n = dot(ray,normal) > 0. ? -normal : normal;
  float lies = abs(cos(mine.y)); vec2 rand = fract(mine.x*vec2(911.,577.))-.5;
  // From afar the shut shell is one round mirror. Each mirror points a few minutes of arc beside where it should.
  vec3 g = normalize(mix(n,dot(n,up) < 0. ? -up : up,bent*smoothstep(.90,1.,lies))+astray*(rand.x*along+rand.y*cross(normal,along))), r = reflect(ray,g); float c = abs(dot(ray,g)), graze = pow(1.-c,5.);
  vec3 w = fwidth(bary), e = bary/max(w,vec3(1e-6)); float most = min(8.,max(w.x,max(w.y,w.z))), edge = min(e.x,min(e.y,e.z)), rim = exp(-edge*edge*.35)*smoothstep(.30,.05,most), coarse = 1.+min(most,6.)*2.5, wide = 1./most, near_ = smoothstep(90.,220.,wide), closed = smoothstep(.97,1.,lies); vec4 gap = closed > 0. ? gapAt(bary,most)*closed : vec4(0.);
  if (coat > .5) {
    float ajar = 1.-closed;
    // From close by one sees that a mirror was put together and is old: its 25 fields do not shine quite alike, small bolts sit where they meet, fine hairlines run over it, and here and there dust has left a pit.
    float fine = smoothstep(.0085,.0028,most); vec4 worn = vec4(0.);
    if (fine > 0.) {
      vec3 five = bary*5., cell = floor(five), rest = min(fract(five),1.-fract(five)); vec2 lies2 = vec2(bary.y-bary.z,bary.x*1.7321), a2 = mat2(.94,.34,-.34,.94)*lies2, b2 = mat2(.42,-.91,.91,.42)*lies2;
      float tone = hash(cell.xy*7.3+cell.z*31.7+mine.x*97.)-.5, line_ = pow(n2(a2*vec2(7.,620.)+mine.x*50.),16.)*smoothstep(.45,.75,n2(a2*vec2(3.,40.)))+.7*pow(n2(b2*vec2(9.,760.)+mine.x*80.),18.)*smoothstep(.5,.8,n2(b2*vec2(4.,30.)+9.));
      float bolt = length(rest)/max(.020,1.6*most*5.), head_ = exp(-pow(bolt,4.)), pits = smoothstep(.90,1.,n2(lies2*160.+mine.x*30.))*smoothstep(.55,.8,n2(lies2*9.+4.));
      worn = vec4(vec3(.034,.036,.052)*max(0.,tone)*(.5+opened)+vec3(1.2,.86,.42)*line_*(.05+.20*opened)*(.5+graze*4.)+vec3(.95,.52,.16)*head_*.32*(.25+opened),max(0.,-tone)*.42+.08*line_+.80*head_*smoothstep(1.4,.6,bolt)+.55*pits)*fine*mix(.40,1.,ajar);
    }
    vec3 beside = abs(fract(bary*5.+.5)-.5)/(5.*w); float panel = exp(-pow(min(beside.x,min(beside.y,beside.z)),2.)*.8)*.30*near_*ajar, groove = exp(-pow((edge-3.2)/1.3,2.))*.75*near_*ajar, hem = exp(-edge*edge*.30)*ajar;
    vec3 light = vec3(2.6,1.9,.95)*hem*mix(.05,.45,near_)*mix(.25,1.,opened)+vec3(.0035,.0050,.0120)*(.4+c)*ajar+gap.rgb+worn.rgb;
    color = vec4(packed(light),max(max(max(panel,groove),max(gap.a,worn.a)),max(hem*.5*near_,.05*ajar)));
    // Before the fire of the star an edge is lost. So it can get a line of gold, about a pixel wide, and a dark groove just inside it.
    // It is a gleam, not a frame: the sides that look to the star have it, and those that cross its glow, and along each side it dies away.
    float keen = clamp((hems-1.)*.5,0.,1.)*ajar*smoothstep(40.,90.,wide);
    if (keen > 0.) {
      vec3 which = e.x <= min(e.y,e.z) ? vec3(1.,0.,0.) : e.y <= e.z ? vec3(0.,1.,0.) : vec3(0.,0.,1.), outwards = -dFdx(place)*dot(which,dFdx(bary))-dFdy(place)*dot(which,dFdy(bary)), toStar = ray*dot(ray,place)-place;
      float beside_ = length(toStar)/S, looks = dot(outwards,toStar)*inversesqrt(max(1e-20,dot(outwards,outwards)*dot(toStar,toStar))), strikes = mix(smoothstep(.1,.95,looks),1.,.7*smoothstep(1.5,.95,beside_))*exp(-max(0.,beside_-1.)*1.3)*(.35+.65*smoothstep(-.6,.8,looks));
      color = mix(color,vec4(0.,0.,0.,.93),keen*smoothstep(1.1,1.7,edge)*smoothstep(3.3,2.4,edge)*mix(.45,1.,strikes)); color = mix(color,vec4(packed(vec3(5.2,2.7,.72)*(.25+.75*strikes)),1.),keen*strikes*smoothstep(1.6,.8,edge));
    }
    return;
  }
  vec3 seen = meets(place+n*2e-4,r,pixelAt*(1.+bent*3.*lies)*coarse,oneStar.w*2.*dot(place-oneStar.xyz,n)*n); bool inside = dot(n,up) < 0. || dot(r,up) < 0.;
  // A thin film lies on them. Its colour goes from blue to violet with the angle.
  float film = c*2.4+mine.x*.35*(1.-closed)+dot(place,vec3(2.1,1.3,-1.7)); vec3 tint = .5+.5*cos(6.2831853*(film*vec3(1.,.86,.72)+vec3(.62,.40,.10)));
  vec3 rgb = seen*mix(vec3(.80,.86,1.),vec3(1.),graze)*(inside ? 1. : skyIn);
  rgb += (inside ? .5 : 1.)*vec3(.0036,.0080,.0420)*shimmer*(.35+1.6*tint*vec3(1.5,.7,1.5))*(.35+.65*c);
  // Light that comes up between them runs over some, where the angle fits, in groups along a curve.
  float tilt = abs(sin(mine.y)), fits = .5+.25*sin(dot(place,vec3(9.,4.,-6.))+2.2*sin(dot(place,vec3(-3.,8.,5.))))+.25*sin(dot(place,vec3(-13.,17.,9.))), wreath = exp(-abs(length(cross(fromEye,ray))/S-1.03)*7.)*step(1.,length(fromEye)), takes = smoothstep(.80-.22*wreath,.93-.16*wreath,fits+.20*(mine.x-.5)+.12*wreath*(fract(mine.x*37.)-.3))*smoothstep(.04,.30,tilt)*opened;
  // It is a piece of the star again, that another mirror threw there, cut off by a sharp round edge.
  vec2 lies_ = vec2(bary.y-bary.z,bary.x*1.732-.577)-vec2(sin(mine.x*40.),cos(mine.x*40.))*.35-vec2(3.05,-.6); float field = smoothstep(-1.,1.,(3.3-length(lies_))/max(.02,most*1.5));
  if (takes > 0.) rgb = mix(rgb,fireAt(normalize(vec3(lies_*.2,.5)+place),.8,3.+log2(coarse))*1.5+vec3(2.6,1.7,.75),takes*field*flash*gleam);
  rgb += starlight*vec3(1.,.72,.42)*rim*(1.-closed)*(.003+.007*opened*tilt+.03*takes);
  rgb = rgb*(1.-gap.a)+gap.rgb*(1.-bare); // near ones get it with their coat
  color = vec4(packed(rgb),1.);
}`;

// ---- The skeleton -----------------------------------------------------------------------------------------------------------
export const boneVertex = head+`
layout(location=0) in vec3 at; layout(location=1) in vec3 off; layout(location=2) in vec3 n_; layout(location=3) in vec4 own; // see cathedral-shape.mjs
layout(location=4) in vec3 start; layout(location=5) in vec3 x_; layout(location=6) in vec3 y_; layout(location=7) in vec3 z_;
${camera}
uniform vec4 ball;
uniform vec3 bow; // how much an arch is drawn out along the ground, how much larger its ball is, and how many times as high it stands on it
uniform vec3 grows; // the size of an arch in the picture from which on it is drawn in the next fineness, twice, and what gives its size at the distance 1
uniform float slender; // how thick a bar is drawn, 1 for as thick as it is
uniform float thinnest; // no bar gets thinner than so many pixels. It covers less instead.
out vec3 place, n, onBar, spot; flat out vec4 metal; out float covers, shaded; // SPOT is the place in the part's own frame
const vec4 metals[4] = vec4[4](vec4(.040,.029,.022,.10),vec4(.062,.045,.034,.24),vec4(.62,.36,.135,.85),vec4(.86,.54,.23,1.));
void main() {
  mat3 lies = mat3(x_,y_,z_); vec3 a = at, o = off, m = n_;
  if (bow.y > 0.) { float t = atan(at.x,at.y), later = t*bow.x, r = 1.+bow.y+(length(at.xy)-1.)*bow.z, c = cos(t-later), s = sin(t-later); a.xy = r*vec2(sin(later),cos(later)); mat2 back = mat2(c,s,-s,c); o.xy = back*off.xy*bow.z; m.xy = back*n_.xy; }
  vec3 middle = start+lies*a;
  // Girders are the only parts that are stretched along x. Their upper bars bend with the ball.
  if (length(x_) < .9) { vec3 line = start+x_*at.x-ball.xyz; middle += normalize(line)*(ball.w-length(line))*clamp((at.z-${girderLow.toFixed(5)})/(${girderTop.toFixed(5)}-${girderLow.toFixed(5)}),0.,1.); }
  if (length(x_) < .9) o.x *= .29/length(x_); // what is thin along a girder stays thin
  float ahead = max(nearest,dot(middle-from,look[2])), foot = ahead*pixelAt, size = grows.z/ahead; int code = int(own.x+.5), kind = code/4;
  // What comes in with a fineness grows from nothing, and the sheet that stood for it goes.
  float grown = kind == 1 ? smoothstep(grows.x,grows.x*1.9,size) : kind == 2 ? smoothstep(grows.y,grows.y*1.6,size) : kind == 3 ? 1.-smoothstep(grows.x*1.2,grows.x*2.1,size) : 1.; grown *= slender;
  float least = .5*thinnest*foot/own.y, wider = grown < .01 ? 0. : max(grown,least);
  covers = min(1.,grown/max(least,1e-6)); shaded = own.w; place = middle+lies*o*wider; spot = at+off; n = normalize(x_)*m.x+normalize(y_)*m.y+normalize(z_)*m.z; metal = metals[code%4]; onBar = vec3(at.x*length(x_)+at.z+at.y,own.z,own.y);
  gl_Position = put(place);
}`;
export const boneShader = head+`
in vec3 place, n, onBar, spot; flat in vec4 metal; in float covers, shaded;
out vec4 color;
uniform float ember, warmth, cool, within, ribs, glows; uniform vec3 warmWay; uniform mat3 look; uniform float alone;
const vec3 ribWays[6] = vec3[6](${ribWays.map(v => `vec3(${v.map(x => x.toFixed(6)).join(',')})`).join(',')}); // across the planes of the great circles
${surroundings}
uniform samplerCube bones;
uniform int kind; // 1 for a rib of the vault, 2 for a boss, 0 for all else
/**
 * The metal at Q, along a part and across it. It is clad in plates, laid in rows like the skin of a ship, each of its own cut, shade and polish, and brushed along the part. TONE and SHINE are around 1, LINE is how
 * dark a joint is there, and LEANS how the plate lies, for no two lie quite alike: what is mirrored in them breaks at the joints. What is finer than a pixel, FOOT wide, is left out.
 */
void clad(vec2 q, vec2 size, float foot, out float tone, out float shine, out float line, out vec2 leans) {
  tone = shine = 1.; line = 0.; leans = vec2(0.); if (foot > .34*size.y) return;
  float seen = smoothstep(.30,.10,foot/size.y), fine = smoothstep(.0011,.00028,foot); vec2 c = q/size+vec2(0.,40.); float row = floor(c.y); c.x += 7.*hash(vec2(row,3.))+60.;
  float cell = floor(c.x), joint = .25+.5*hash(vec2(cell,row)), x = fract(c.x); float id = x < joint ? cell-1. : cell; vec2 own = vec2(hash(vec2(id,row+11.)),hash(vec2(id+5.,row+29.)));
  vec2 to = vec2(abs(x-joint)*size.x,min(fract(c.y),1.-fract(c.y))*size.y); float wide = max(.00011,.75*foot), thin = .00011/wide; line = seen*min(1.,1.7*thin)*max(exp(-pow(to.x/wide,2.)),exp(-pow(to.y/wide,2.)));
  // Some plates are cut into fine fins.
  float fins = own.x > .80 ? fine*smoothstep(.0004,.0009,min(to.x,to.y)) : 0.; if (fins > 0.) line = max(line,.65*fins*smoothstep(.55,.80,abs(fract(q.x/.00125)-.5)*2.));
  float cloudy = n2(q*vec2(34.,60.)+9.)*.6+n2(q*vec2(110.,190.))*.4, brushed = fine > 0. ? n2(vec2(q.x*46.,q.y*1900.))-.5 : 0., streaks = smoothstep(.0030,.0008,foot)*(n2(vec2(q.x*15.,q.y*420.+5.))-.5);
  tone = 1.+seen*.30*(own.x-.5)+.34*(cloudy-.5)+.16*fine*brushed; shine = 1.+seen*.7*(own.y-.5)+1.1*(cloudy-.5)+.75*streaks+.6*fine*brushed; leans = seen*(own-.5)*.075+vec2(0.,.05*fine*brushed);
}
/** Tracery as in a cathedral's windows: how far P is from its lines, in widths of a bay. In each bay stand two lancets in a larger one, with a ring above them. P.y is 0 at their foot, and the arch begins at SPRING. */
float tracery(vec2 p, float spring) {
  float x = abs(fract(p.x)-.5), half_ = abs(x-.25), low = spring-.12;
  float great = p.y < spring ? .5-x : abs(length(vec2(x+.5,p.y-spring))-1.), small = p.y < low ? .25-half_ : abs(length(vec2(half_+.25,p.y-low))-.5), eye = abs(length(vec2(x,p.y-spring-.47))-.165);
  float inner = p.y < low ? abs(half_-.15) : abs(length(vec2(half_+.25,p.y-low))-.40);
  return p.y < 0. ? 1. : min(min(great,small),min(eye,inner+.003));
}
/** Light that far mirrors throw on the metal. Each spot is a picture of the round star, so they are soft and round, overlap, and lie in drifts, like light under leaves. */
float spot_(vec2 p) { vec2 i = floor(p), to = fract(p)-.5-.28*(vec2(hash(i+3.),hash(i+41.))-.5); float wide = .20+.25*hash(i+87.); return smoothstep(wide,0.,length(to*vec2(.72,1.)))*step(.42,hash(i+7.))*(.4+.6*hash(i+19.)); }
float thrown(vec2 q) { return smoothstep(.40,.85,n2(q*.21+17.))*(spot_(q)+spot_(mat2(.8,.6,-.6,.8)*q*1.7+31.)); } // no loop: on Apple's cards it would make hidden places cost as much as seen ones
void main() {
  CUT(place);
  vec3 way = place-fromEye; float far = length(way), R = length(place-ball.xyz)-ball.w+1., foot = far*pixelAt; vec3 ray = way/far, f = normalize(n), up = normalize(place-ball.xyz), base = metal.rgb, r = reflect(ray,f); float d = dot(f,-up), polish = metal.a;
  // A bar is not a flat board: towards its sides it turns away a little, like a thing that was ground by hand. From close by one sees the brushing along it.
  bool bar = onBar.z < .5, mass = bar && onBar.z > .0061; float fine_ = bar ? foot/onBar.z : 1., close = smoothstep(.10,.02,fine_), brushed = close > 0. ? n2(vec2(onBar.y*34.,onBar.x*42.))*.6+n2(vec2(onBar.y*90.,onBar.x*17.+40.))*.4-.5 : 0.;
  if (kind > 0) brushed = 0.; // they are clad, see below
  if (bar) { vec3 slope = dFdx(place)*dFdx(onBar.y)+dFdy(place)*dFdy(onBar.y); float steep = dot(slope,slope); if (steep > 0.) { f = normalize(f+slope*inversesqrt(steep)*(.26*onBar.y*abs(onBar.y)+.10*close*brushed)); r = reflect(ray,f); d = dot(f,-up); } }
  if (mass) {
    // The calm flanks of the vault have shallow panels, one after the other, each with a soft edge that catches the light.
    float deep = metal.r < .05 ? 1. : 0.; vec2 c = vec2((abs(fract(onBar.x*26.)-.5)-.5)*-2.,1.-abs(onBar.y)), e = c/vec2(.10,.16), wide = max(fwidth(e),vec2(1e-4)); float edge = min(e.x,e.y), lip = exp(-pow((edge-1.)/max(.16,max(wide.x,wide.y)),2.))*smoothstep(1.2,.3,max(wide.x,wide.y));
    base *= mix(1.,mix(.72,1.12,smoothstep(.9,1.1,edge)),deep); if (kind == 1) lip = 0.; polish += .55*deep*lip; base += vec3(.10,.060,.026)*deep*lip;
    polish = max(polish,.26)*mix(1.,.45,smoothstep(.2,.5,metal.r)); base *= mix(1.15,.52,smoothstep(.2,.5,metal.r))*mix(vec3(1.,1.42,1.75),vec3(1.,1.12,1.2),smoothstep(.2,.5,metal.r));
  }
  // Where on the part this is: around a ring, along a rib, or along a bar.
  float round_ = length(spot.xz); vec2 on_ = kind == 2 && round_ > .012 ? vec2(atan(spot.z,spot.x)*max(.016,floor(round_*200.)/200.),spot.y+round_) : kind == 1 ? vec2(atan(spot.x,spot.y)*.9,(.962-length(spot.xy))/(.045+.046*pow(min(1.,abs(atan(spot.x,spot.y))/.46),2.4))*.052+abs(spot.z)) : vec2(onBar.x*(kind == 2 ? 1. : .5),onBar.y*min(onBar.z,.012));
  float tone, shine, line; vec2 leans; clad(on_,kind == 2 ? vec2(.0230,.0052) : kind == 1 ? vec2(.0300,.0064) : vec2(.0260,.0050),foot,tone,shine,line,leans);
  { vec3 one = normalize(cross(f,abs(f.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))); f = normalize(f+leans.x*one+leans.y*cross(one,f)); r = reflect(ray,f); d = dot(f,-up); }
  shine = clamp(shine,.15,1.9)*(1.-.8*line); base *= max(.3,tone)*(1.-.85*line); base *= 1.+(kind > 0 ? .10 : .22)*close*brushed; polish *= 1.+.4*close*brushed;
  float large = kind > 0 ? 1. : 0.;
  // On the calm dark faces of the vault runs tracery, inlaid in gold.
  float gold_ = 0.; if (kind > 0 && metal.r < .05 && foot < (kind == 2 ? .0056 : .0029)) {
    float bay = kind == 2 ? .0218 : .0112, spring = kind == 2 ? .85 : .78; vec2 p = kind == 2 ? vec2(atan(spot.z,spot.x)/6.2831853*24.,(spot.y-.8905)/bay) : vec2(on_.x/bay,(.0448-on_.y)/bay);
    float away = tracery(p,spring)*bay, thick = kind == 2 ? .00026 : .00015, wide = max(thick,.8*foot), much = min(1.,thick/wide*1.15)*smoothstep(.26,.07,foot/bay); if (kind == 2 && round_ < .078) much = 0.;
    gold_ = much*smoothstep(wide*1.35,wide*.65,away); float shade_ = much*smoothstep(wide*4.5,wide*1.2,away)*(1.-gold_);
    base = mix(base*(1.-.7*shade_),vec3(.80,.50,.20)*tone,gold_); polish = mix(polish*(1.-.6*shade_),1.05,gold_);
    // The gold is a rounded wire that stands out a little: one flank catches the light and the other lies in the shade.
    if (much > 0.) { vec3 px = dFdx(place), py = dFdy(place), rises = cross(py,f)*dFdx(away)+cross(f,px)*dFdy(away); float steep = dot(rises,rises); if (steep > 0.) { rises *= inversesqrt(steep)*sign(dot(px,cross(py,f))); f = normalize(f+rises*(1.1*gold_*clamp(away/wide,0.,1.)-.35*shade_)*smoothstep(.9,.35,foot/thick)); r = reflect(ray,f); d = dot(f,-up); } } shine = mix(shine,max(shine,.8),gold_);
  }
  // Bronze, not wood: its own colour is quiet, and what one sees of it is mostly what it mirrors. Its edges are worn bright, never evenly.
  base = mix(vec3(dot(base,vec3(.35,.5,.15))),base,mix(1.,.80,large))*mix(1.,.80,large); float glint = kind > 0 ? smoothstep(.80,.97,abs(onBar.y))*smoothstep(.55,1.35,shine)*smoothstep(.0011,.0003,foot) : 0.;
  // Where bars meet, they keep the light from each other.
  float clear_ = 1.-shaded, stepsBack = 1.;
  // The star is wide, so its light reaches around the edges. What stands outside gets what the mirrors let through.
  float lets = mix(opened,1.,within*smoothstep(1.02,1.,R)), wraps = pow(max(0.,(d+.35)/1.35),2.2);
  // Girders stand between the star and what lies over them. The star is wide, so their shadows are soft.
  if (R > 1.0075 && ball.w < 1.001 && opened > 0.) lets *= 1.-.72*textureLod(bones,up,log2(max(finest.y*max(.6*(R-1.),foot),1.))).r;
  if (within > .5 && ball.w < 1.001) {
    // Inside there are three layers: the vault, the wall behind it, and the night. The wall steps back into darker bronze with the distance, and the ribs throw soft shadows on it, for the star is wide.
    float wall = smoothstep(.966,.974,R); vec3 a = abs(vec3(dot(up,ribWays[0]),dot(up,ribWays[1]),dot(up,ribWays[2]))), a2 = abs(vec3(dot(up,ribWays[3]),dot(up,ribWays[4]),dot(up,ribWays[5]))); float beside_ = min(min(a.x,min(a.y,a.z)),min(a2.x,min(a2.y,a2.z)));
    // Deep in the vault, between its rings and up at the wall, less of the light gets in.
    if (R < .966) lets *= mix(.42,1.,smoothstep(.958,.890,R));
    lets *= mix(1.,mix(.62,.20,smoothstep(.10,1.5,far))*(1.-.70*exp(-pow(beside_/.052,2.))),wall); stepsBack = mix(1.,.16,wall);
  }
  float b = dot(place,r), off = sqrt(max(0.,dot(place,place)-b*b))/S, mirrored = b < 0. ? smoothstep(1.7,.6,off) : 0., glow = b < 0. ? exp(-max(0.,off-1.)*1.8) : 0.;
  // Inside, the light runs to and fro between the mirrors and comes from all sides, so it reaches around the edges there, nearly twice as strong as the star alone. For an eye outside it is strongest beside the star.
  float beside = mix(exp(-max(0.,length(cross(fromEye,ray))/S-1.)*1.5),1.,within), bounced = 1.9*smoothstep(-.45,.55,d)*mix(.30,1.,beside), flat_ = pow(1.-abs(dot(ray,f)),4.);
  vec3 rgb = starlight*lets*mix(1.,ribs,within)*mix(1.,clear_,.8)*(base*(wraps*.34*(1.+bounced)*mix(1.,.62,large*within)+polish*mix(1.,shine,.35+.65*large)*(1.05*mirrored*mix(1.,.50+1.15*smoothstep(1.12,.70,off),large*within)+.16*glow*(1.+beside)))+flat_*(.16*mirrored+.030*glow*beside));
  if (within > .5 && ball.w < 1.001) {
    // Polished metal shows what is around it: the lattice of the dome over there, the night between it, and light where the mirrors stand.
    float c_ = dot(place,place)-b*b; vec3 there = place+r*(-b+sqrt(max(0.,1.-c_))); vec4 far_ = textureLod(bones,there,log2(finest.y*(.012+.020*clamp(1.6-shine,0.,1.5)+foot))); float edge_ = .35+.65*pow(1.-abs(dot(ray,f)),3.);
    rgb += (1.-mirrored*.8)*clear_*(.30+polish)*shine*edge_*(metal.rgb*1.3+.11)*mix(vec3(.022,.036,.115),vec3(1.55,.70,.20)*far_.b*lets*starlight*.42,far_.a)*(1.-.8*line);
    // And the star itself, nearly white, where a face throws it to us, and along the worn edges.
    rgb += starlight*lets*clear_*vec3(1.,.80,.52)*(polish*shine*.55*smoothstep(1.02,.55,off)*step(b,0.)*large+.42*glint*wraps);
    // What the mirrors throw on it, and the cold of the night along the edges that turn away from the star.
    float patches_ = kind > 0 && foot < .0020 && lets > .02 ? thrown(on_/.0150+vec2(.010*seconds,3.)) : 0.; rgb += starlight*lets*clear_*patches_*(base*.50+vec3(.0085,.0048,.0019))*(.55+.45*shine)*smoothstep(.0020,.0005,foot);
    rgb += clear_*large*pow(1.-abs(dot(ray,f)),3.)*(1.-smoothstep(-.25,.45,d))*vec3(.045,.085,.26)*(.4+.6*shine);
    rgb += vec3(1.1,.52,.14)*gold_*.045*(.35+.65*opened);
  }
  // Outside: on one side a warm dusk, on the other the cold of the night.
  float side = dot(f,warmWay), shows = dot(r,warmWay), fresnel = pow(1.-abs(dot(ray,f)),4.), rests = 1.-within;
  rgb += clear_*base*vec3(1.5,.66,.22)*warmth*opened*rests*(.5*max(0.,side)+(.5+3.*polish)*(2.2*pow(max(0.,.5+.5*shows),5.)+9.*pow(max(0.,shows),26.)));
  rgb += clear_*(base*(.5+.5*dot(f,up))+.05*fresnel)*mix(vec3(.16,.30,.78),vec3(.13,.19,.40)*max(.2,tone)*mix(.45,1.35,clamp(shine,0.,1.))*(1.-.7*line),large)*cool*((.5+1.5*polish)*(1.3*pow(max(0.,.5-.5*shows),4.)+2.*pow(max(0.,dot(r,normalize(look*vec3(.75,.35,.35)))),12.))+.10);
  // So near the star the thick dark metal is about a thousand kelvin hot and glows red by itself, on its inner flanks most. It goes on glowing when the mirrors shut.
  // It is no metal that we know: it has no joints and no wear, and where it is hot, a light runs in its grain. One sees that only from close by.
  float veins = 0.; if (bar && !mass) { float s = onBar.y*3.5, wide = fwidth(s); veins = exp(-pow((fract(s)-.5)/max(.05,wide),2.))*smoothstep(.40,.12,wide)*smoothstep(.35,.9,sin(onBar.x*160.+floor(s)*2.4)*.5+.5); }
  float hot = smoothstep(-.55,.75,d)*exp(-max(0.,R-1.)*46.)*(1.-.75*polish)*mix(.35,1.,beside);
  // An ember is never one even strip: it is darkest at its edges, and here and there the heat has gone.
  float embers = 1.; if (bar) { float seen_ = smoothstep(.55,.12,fine_), lies = n2(vec2(onBar.x*19.,onBar.y*.8+3.))*.65+n2(vec2(onBar.x*61.,onBar.y*2.2+9.))*.35; float broad = n2(vec2(onBar.x*6.5+7.,2.)), glowing_ = .10+1.05*smoothstep(.22,.85,broad); embers = glowing_*(1.-.72*onBar.y*onBar.y)*mix(.62,(.10+2.*lies*lies)*(1.+.7*close*brushed),seen_); if (mass) embers = mix(embers,.42,.75); else embers *= mix(1.1,3.2,opened); }
  rgb += vec3(1.15,.085,.010)*glows*hot*mix(.62,1.,opened)*mix(.30,1.,smoothstep(.1,1.2,far))*stepsBack*embers*(.55+4.*base.r+2.6*veins)+vec3(1.7,.165,.018)*embers*ember*rests*pow(max(0.,d),2.)*(.03+base*.8);
  color = vec4(packed(rgb),max(covers,alone));
}`;
/** The skeleton for the cube `bones`: how bright it is, and that it is there. */
export const boneMapShader = head+`
in vec3 place, n, onBar; flat in vec4 metal; in float covers, shaded; out vec4 color;
void main() { float d = max(0.,dot(normalize(n),-normalize(place))); float v = sqrt(clamp(metal.r*1.1*(.25+.75*d)+.05,0.,1.)); color = vec4(1.,1.,v,1.); }`;

// ---- Sky, lights and film ---------------------------------------------------------------------------------------------------
export const nightShader = head+`
in vec2 uv; out vec4 color; uniform mat3 look; uniform vec4 lens; uniform float corona, halo, drown, glows, alone; // ALONE leaves out what lies beside the ball
${surroundings}
void main() {
  vec3 ray = normalize(look*vec3((uv*2.-1.)*vec2(800.,lens.y)-lens.zw,lens.x)), p = fromEye; float b = dot(p,ray), c = dot(p,p)-b*b, off = sqrt(max(0.,c)); bool outside = dot(p,p) > 1.;
  vec3 rgb = night(ray,-.45);
  if (b < 0.) {
    vec3 e = normalize(p-ray*b), one = normalize(cross(ray,vec3(.3,.9,.2))), two = cross(ray,one); float a = atan(dot(e,one),dot(e,two)), k = max(0.,off/S-1.), rays = .5*n2(vec2(a*7.+30.,1.))+.3*n2(vec2(a*19.+90.,k*1.2+4.))+.2*n2(vec2(a*53.+200.,k*2.+9.));
    // Beside us it ends softly, or a line would run through the sky there.
    float ahead = smoothstep(0.,.35,-b);
    rgb *= 1.-ahead*drown*exp(-k*1.5);
    // Its edge is no line: small flames stand on it, close together, and each lives for some seconds.
    float flames = .55*n2(vec2(a*95.+300.,seconds*.22))+.45*n2(vec2(a*260.+900.,seconds*.40)), tall_ = .0035+.030*flames*flames;
    rgb += ahead*mix(vec3(3.4,.95,.22),vec3(3.2,.26,.14),smoothstep(0.,1.6,k/tall_))*glows*exp(-k/tall_)*1.1;
    rgb += ahead*corona*(outside ? smoothstep(1.,.80,off) : 1.)*(vec3(3.6,1.1,.15)*exp(-k*48.)+vec3(.45,.125,.016)*exp(-k*8.)*(.35+1.3*rays)+vec3(.12,.036,.007)*exp(-k*1.5)*(.15+1.7*rays*rays));
    if (outside) { float q = max(0.,off-1.); rgb += ahead*halo*opened*exp(-max(0.,1.-off)*14.)*(vec3(.40,.14,.026)*exp(-q*22.)+vec3(.14,.047,.010)*exp(-q*5.)*(.3+1.6*rays*rays)); }
  }
  float there = alone > .5 ? smoothstep(1.,.99,off) : 1.;
  color = vec4(packed(rgb)*there,there);
}`;
/** Arches of red gas that rise from the star. FOOT is where one stands, ALONG the way from one foot to the other, and SIZE half its width and its height. */
export const gasVertex = head+`
${camera}
uniform vec3 foot, along; uniform vec2 size; uniform float glows, bright; out vec2 q; out float strong;
void main() {
  vec2 k = vec2(gl_VertexID&1,gl_VertexID>>1); q = vec2((k.x*2.-1.)*1.4,k.y*1.45-.10); gl_Position = put(foot*(${S}+q.y*size.y)+along*q.x*size.x);
  // One sees them where they stand out beyond the edge. Before the face of the star they are lost in its light.
  strong = glows*bright*(1.-smoothstep(.02,.30,dot(foot,normalize(from))-${S}/length(from)));
}`;
export const gasShader = head+`
in vec2 q; in float strong; out vec4 color; uniform float own, seconds;
${packing}
${noise}
void main() {
  // Gas that streams along the field from one foot to the other: many fine threads side by side, uneven, torn, with a thin veil between them.
  float s = length(q), way = atan(q.y,q.x)/3.14159, fall = abs(way-.5)*2., runs = own > .5 ? 1. : -1.; s += .20*(n2(vec2(way*2.6+own*31.+9.,.4+seconds*.03))-.5)+.06*(n2(vec2(way*9.+own*11.+30.,2.+seconds*.07))-.5);
  float thick = 1.-abs(2.*n2(vec2(way*3.4+own*40.,s*23.+own*9.))-1.), thin = 1.-abs(2.*n2(vec2(way*7.+own*70.,s*61.))-1.), hair = 1.-abs(2.*n2(vec2(way*12.+9.,s*140.+own*5.))-1.);
  float veil = smoothstep(.42,.74,s)*smoothstep(1.16,.92,s+.10*(n2(vec2(way*17.+own*50.,seconds*.10))-.5)), flows = n2(vec2(way*5.5-runs*seconds*.30+40.,s*5.+own*9.)), knots = n2(vec2(way*34.-runs*seconds*.95+60.,s*26.));
  float k = veil*(.07+.85*pow(thick,5.)+.62*pow(thin,5.)+.34*pow(hair,4.))*(.12+1.75*flows*flows)*(1.+1.6*pow(knots,6.))*(1.+1.1*smoothstep(.45,1.,fall))*smoothstep(-.03,.06,q.y);
  // At its feet, where the gas is dense, it burns orange.
  vec3 burns = mix(vec3(2.6,.27,.15),vec3(3.1,.92,.20),smoothstep(1.05,-.05,q.y));
  color = vec4(packed((burns*k+vec3(2.2,.95,.30)*k*k*.10)*strong),0.);
}`;
/**
 * Glowing dust that the star drives out. Its grains hang in the shell itself: they fill a box around the camera, and one that is left behind comes back on the other side, far off and unseen. So near ones glide past
 * faster than far ones. BOX is how wide it is, and MUCH how brightly they glow.
 */
export const dustVertex = head+`
${camera}
uniform float seconds, box, much; out vec2 q; out vec3 light;
vec3 chances(float k) { return fract(sin(vec3(k*12.9898+1.7,k*78.233+4.1,k*37.719+9.3))*43758.5453); }
void main() {
  float id = float(gl_InstanceID)+box*977.; vec3 h = chances(id), g = chances(id+517.3), out_ = normalize(from);
  // They stream away from the star, and each wavers on its own way.
  vec3 p = h*box+out_*seconds*box*(.010+.016*g.x)+box*.030*vec3(sin(seconds*(.21+.3*g.y)+h.x*40.),sin(seconds*(.17+.3*g.z)+h.y*40.),sin(seconds*(.19+.3*g.x)+h.z*40.));
  p = from+(fract((p-from)/box)-.5)*box; vec4 e = put(p); float far = length(p-from)/box;
  // Towards the star they shine through, as dust does before a lamp. Far ones are small and faint, and very near ones large, soft and faint.
  float before = max(0.,dot(normalize(p-from),-out_)), soft_ = 1.6*smoothstep(.16,.03,far), wide = max(.85,(.0007+.0010*g.x)*box*lens.x/max(e.w,1e-6))*(1.+2.2*soft_);
  float glows = (.16+.60*pow(before,3.))*(.35+.65*sin(seconds*(.5+1.3*g.y)+h.z*50.)*sin(seconds*(.5+1.3*g.y)+h.z*50.))*smoothstep(.50,.30,far)*smoothstep(.015,.06,far)/((1.+2.2*soft_)*(1.+2.2*soft_));
  light = mix(vec3(2.3,.80,.16),vec3(2.8,1.75,.75),g.z)*glows*much; q = vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  e.xy += q*min(wide,5.)/vec2(800.,lens.y)*e.w; gl_Position = e.w < nearest*3. || much <= 0. ? vec4(2.,2.,2.,1.) : e;
}`;
export const dustShader = head+'in vec2 q; in vec3 light; out vec4 color; void main() { float r = dot(q,q); color = vec4(light*exp(-r*3.2)*smoothstep(1.,.7,r),0.); }';
export const lightVertex = head+`
layout(location=0) in vec4 own;
${camera}
uniform vec4 cutAway;
out vec2 q; out float strong;
void main() { q = vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec4 p = put(own.xyz); float true_ = .0011*lens.x/max(p.w,1e-4), r = max(1.1,true_); strong = own.w*min(1.,.25+true_*true_/(r*r)); p.xy += q*r*sqrt(own.w)/vec2(800.,lens.y)*p.w; // It lies just before the metal it is fixed to, by a true distance, so that all that stands farther before it hides it.
  p.z = p.w-2.*nearest*p.w/max(p.w-.0016,.5*p.w); gl_Position = dot(cutAway,vec4(own.xyz,1.)) < 0. ? vec4(2.,2.,2.,1.) : p; }`;
export const lightShader = head+'in vec2 q; in float strong; out vec4 color; uniform float gain; void main() { float r = dot(q,q); color = vec4(vec3(1.9,1.05,.42)*gain*strong*exp(-r*4.)*step(r,1.),0.); }';
/** Makes the picture smaller, for the glow. The first time it is still squeezed. */
export const smallerShader = head+`
in vec2 uv; out vec4 color; uniform sampler2D scene; uniform vec2 px; uniform float squeezed;
${packing}
vec3 at(vec2 o) { vec3 c = textureLod(scene,uv+o*px,0.).rgb; return squeezed > .5 ? min(vec3(30.),unpacked(c)) : c; }
void main() { color = vec4(.25*at(vec2(0.))+.125*(at(vec2(1.2,0.))+at(vec2(-1.2,0.))+at(vec2(0.,1.2))+at(vec2(0.,-1.2)))+.0625*(at(vec2(1.2))+at(vec2(-1.2))+at(vec2(1.2,-1.2))+at(vec2(-1.2,1.2))),1.); }`;
export const filmShader = head+`
in vec2 uv; out vec4 color; uniform sampler2D scene, glow; uniform float glowing, exposure, vignette, alone;
${packing}
float grain(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main() {
  vec4 seen = texelFetch(scene,ivec2(gl_FragCoord.xy),0); float covers = alone > .5 ? seen.a : 1.; if (covers <= 0.) { color = vec4(0.); return; }
  vec3 c = unpacked(seen.rgb/covers), g = .40*textureLod(glow,uv,0.).rgb+.26*textureLod(glow,uv,1.).rgb+.17*textureLod(glow,uv,2.).rgb+.10*textureLod(glow,uv,3.).rgb+.07*textureLod(glow,uv,4.).rgb;
  c = (c+g*glowing)*exposure;
  // Hot gold: from deep orange over gold to a warm white, never olive. What glows red stays red.
  float h = max(c.r,1.15*c.g), warm = smoothstep(1.35,2.6,c.r/max(c.b,1e-4))*smoothstep(.13,.32,c.g/max(c.r,1e-4)); c = mix(c,h*mix(vec3(1.,.40,.055),vec3(1.,.80,.46),smoothstep(.7,7.,h)),.60*warm*smoothstep(.25,1.2,h));
  c = 1.-exp(-1.15*c); c = mix(c,c*c*(3.-2.*c),.35);
  vec2 v = uv-.5; color = vec4(c*(1.-vignette*dot(v,v))+(grain(gl_FragCoord.xy)-.5)/255.,1.)*covers;
}`;
/** A blue world at the lower edge of the picture. WORLD is its middle and radius in the picture, 1600 wide, y up from the middle, and the width of its air. */
export const worldShader = head+`
in vec2 uv; out vec4 color; uniform vec4 world, lens; uniform vec2 lit;
${packing}
${noise}
${solidNoise}
void main() {
  vec2 p = (uv*2.-1.)*vec2(800.,lens.y)-world.xy; float r = length(p)/world.z; vec2 dir = p/length(p); float side = .30+.70*smoothstep(-.35,.9,dot(dir,normalize(lit)));
  float h = (r-1.)*world.z/world.w; if (h > 9.) { color = vec4(0.); return; } vec3 air = vec3(.10,.42,1.25)*exp(-max(0.,h)*1.1)*step(0.,h)+vec3(.55,.95,1.5)*exp(-abs(h)*4.5);
  if (r > 1.) { color = vec4(packed(air*side),0.); return; }
  float z = sqrt(1.-r*r); vec3 n = vec3(p/world.z,z), q = n*9.+vec3(3.,1.,0.), w = vec3(fbm(q*1.3),fbm(q*1.3+9.),fbm(q*1.3+17.))-.5; float cloud = smoothstep(.47,.74,fbm(q*2.2+3.2*w));
  vec3 c = mix(vec3(.0040,.030,.052),vec3(.010,.062,.070),fbm(q*1.1+5.))+vec3(.20,.25,.33)*cloud*(.35+.65*fbm(q*7.)); c = c*(.5+1.6*exp(-(1.-r)*world.z/210.))+vec3(.05,.24,.75)*exp(h*.22)*.55+air;
  color = vec4(packed(c*side),1.);
}`;

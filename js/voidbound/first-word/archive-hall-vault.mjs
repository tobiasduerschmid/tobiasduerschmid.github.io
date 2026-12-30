// What closes the hall above and behind: the dark blue rock of the vault with its stars of nacre, the rock around the clear floor, the ends of the clefts and the core of each pier.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createDeep } from './archive-hall-deep.mjs';
import { hallLight, inHall, wordLook } from './archive-hall-light.mjs';
import { inThree, netsOf } from './archive-hall-shapes.mjs';
import { aroundPanes, lunettePanes, onField } from './archive-hall-plan.mjs';
import { herBay } from './glass-scenes.mjs';
import { archAt, around, bayAt, behindFans, cleft, eye, fanAt, meets, mouthAt, opened, pier, pierAt, real, well, window_ } from './hall-measures.mjs';
import { bronze, rock } from '../other-astronomers/materials.mjs';

const round = 2*Math.PI, steps = (many, of) => Array.from({ length:many+1 }, (_, i) => of(i/many));
/** The vault is a cross vault as in a cathedral. Behind each fan lies a shell that opens as the fan does. Where the outermost ribs of two fans have not met yet, the rock goes on level to the wall and ends there in a pointed arch. */
function vaultNets(bay) {
  const wall = well.radius+.06, shell = (share, opens) => { const [far, height] = fanAt(share); return around(far+behindFans, pierAt(bay)+opens*opened(share), height+behindFans*Math.min(1, share*8)); };
  return [steps(26, share => steps(8, j => shell(.985*share, 2*j-1))), ...[-1, 1].map(side => steps(18, share => [shell(meets*share, side), around(wall, pierAt(bay)+side*opened(meets*share), archAt(meets*share)[1]+.02)]))];
}
/** The rock around the clear floor from below. */
function ceilingNets() {
  const { half } = window_, far = 9, low = -.09, flat = (x0, x1, z0, z1) => [[[x0, low, z0], [x1, low, z0]], [[x0, low, z1], [x1, low, z1]]];
  return [flat(-far, -half, -far, far), flat(half, far, -far, far), flat(-half, half, -far, -half), flat(-half, half, half, far)];
}
const beside = (far, turn, aside, y) => around(far, turn, y).map((v, i) => v+(i === 1 ? 0 : around(aside, turn+round/4, 0)[i]));
const upright = (far, turn, half, high, low) => [high, low].map(y => [-half, half].map(aside => beside(far, turn, aside, y)));

// --- The stars -------------------------------------------------------------------------------------------------------------------
const chance = seed => { let a = seed >>> 0; return () => { a = a+0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t^t >>> 15, t|1); t ^= t+Math.imul(t^t >>> 7, t|61); return ((t^t >>> 14) >>> 0)/4294967296; }; };
/** Small polished domes in the enamel of the fields, denser towards the eye and along one band, their Milky Way. */
function starShape(many) {
  const next = chance(157), places = [], looks = [], made = [];
  while (made.length < 4*many) {
    const far = eye.ring+.5+(well.radius-eye.ring-1.2)*Math.sqrt(next()), turn = round*next(), [x, z] = [far*Math.cos(turn), far*Math.sin(turn)];
    // The band is uneven and torn as the real one.
    const [along, across] = [.77*x-.64*z, .64*x+.77*z], off = Math.abs(across-3+1.5*Math.sin(along*.31)+.7*Math.sin(along*.83+1)), band = Math.exp(-((off/1.9)**2)), close = Math.max(0, 1-(far-eye.ring)/9);
    if (next() > .16+.84*band+.25*close) continue;
    const star = onField([x, z]), large = next();
    if (!star) continue;
    places.push(...star.place);
    looks.push(...star.look);
    made.push(.006+.004*next()+.036*large**8, next(), next(), next());
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('look', new T.Float32BufferAttribute(looks, 3));
  shape.setAttribute('made', new T.Float32BufferAttribute(made, 4));
  return shape;
}
const starVertex = `
attribute vec3 look; attribute vec4 made; uniform float pixels, glimmer; varying vec3 vLight; varying float vSharp;
${hallLight}
${wordLook}
void main() {
  vec4 seen=viewMatrix*vec4(position,1.); float size=2.*made.x*pixels/-seen.z, drawn=max(size,1.7); vec3 way=normalize(cameraPosition-position);
  gl_Position=projectionMatrix*seen; gl_PointSize=drawn+1.; vSharp=drawn;
  // A dome mirrors every light somewhere on its round, so from afar it gives a share of all that falls on it. None is set quite true: as we go by, each gets a little brighter and darker, slowly.
  float turns=.55+.45*sin(dot(way,vec3(9.,13.,11.))*(1.+made.y)+made.z*40.); vec3 tint=made.w > .72 ? vec3(1.,.72,.40) : mix(vec3(.78,.95,1.),vec3(1.,.90,.88),made.y);
  vLight=(hallFalls(position,look)+.12*nightLight*.06)*tint*(.7+60.*pow(made.z,11.)*turns)*min(size*size/(drawn*drawn),1.)*step(0.,dot(way,look));
  // Where the great word lies on them, each throws a spark of it to us.
  vec3 toWord; vLight+=wordFalls(position,look,toWord)*tint*step(0.,dot(way,look))*(.12+2.3*made.z*made.z)*min(size*size/(drawn*drawn),1.);
  // In the dark they come out as the edges of the plates do, see archive-hall-walls.mjs.
  vLight+=tint*vec3(.66,.83,1.)*(smoothstep(made.y*.75,made.y*.75+.25,glimmer)*turns*step(0.,dot(way,look))*(.054+4.*pow(made.z,12.))*min(size*size/(drawn*drawn)*3.,1.));
}`;
const starFragment = `
varying vec3 vLight; varying float vSharp;
void main() { vec2 p=(gl_PointCoord-.5)*(vSharp+1.); float inside=smoothstep(.5*vSharp+.5,.5*vSharp-.5,length(p)); gl_FragColor=vec4(vLight*inside,0.); }`;

/** The nine panes of the clear floor from below. Dust lies on them, and it glows where the star comes through, most of all for whoever looks along its light. */
const spots = `float spots(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5453); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }`;
const paneFragment = `
varying vec3 vPlace; uniform float clears, glows;
${hallLight}
${spots}
void main() {
  vec3 way=normalize(vPlace-cameraPosition); vec2 p=vPlace.xz; float dust=.30*spots(p*1.3)+.26*spots(p*3.1+7.)+.22*spots(p*7.7)+.22*spots(p*23.), swept=smoothstep(.25,.75,dust), along=max(dot(way,toStar),0.);
  // The star stands behind them, out of focus in the dust: a white heart, and amber around it. When the whole hall is written on, all the gold for it comes through here, so they are the brightest thing in it.
  float heart=exp(-(1.-along)*900.), round_=exp(-(1.-along)*150.), wide=exp(-(1.-along)*18.);
  vec3 light=starLight.r*swings(vPlace,toStar,swingClock)*(.25+.75*swept)*(vec3(1.,.88,.64)*.016*heart+vec3(1.,.64,.24)*.0022*round_+vec3(1.,.46,.11)*(.00042*wide+.00011)+vec3(1.,.72,.38)*.0021*glows)+nightLight*.018*(1.-.6*swept);
  // In the moonlight one sees through them. What is left of the dust is a thin veil, thicker where nobody has swept it and towards the bars.
  vec2 toBar=${real(window_.half)}-abs(p); float veil=.05+.30*(1.-swept)+.35*exp(-min(toBar.x,toBar.y)*2.6);
  gl_FragColor=vec4(inTheAir(light,distance(vPlace,cameraPosition)),mix(1.,min(veil,1.),clears));
}`;
/**
 * Where a cleft ends, great rings open into the next room, here and there one, for in most storeys the wall was never pierced. None has come through the ages as it was: one was closed halfway up, one has lost bars, and behind one it has gone dark. Nobody ever sees that room: only that there are shelves in it, too, and that the night has got in there. They are built as the ring of the clear floor is: twelve bars grow out of an open mouth, bent like gills, and
 * between them stand panes as large as the plates. The mouth lies low, where a swimmer comes in. Between two rings the wall is pierced with their word: comes back.
 */
const endFragment = `
varying vec3 vPlace;
${hallLight}
${spots}
const float STOREY=${real(well.storey)}, TOP=${real(well.top)}, RING=1.22, MOUTH=.26;
float chance(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
// How far it is to the line of their word, as in archive-letters.mjs; inside it is less than nothing.
float wordAt(vec2 h) { h/=.82; float bent=h.x > .25 ? abs(length(h-vec2(.25,0.))-.42) : 9., high=length(vec2(h.x-clamp(h.x,-.55,.25),h.y-.42)), foot_=length(vec2(h.x-clamp(h.x,-.42,.25),h.y+.42)); return .82*min(min(min(high,foot_),bent)-.052,length(h-vec2(-.60,-.42))-.12); }
void main() {
  float turn=floor(atan(vPlace.z,vPlace.x)/.52359878+.5)*.52359878; vec3 into=vec3(cos(turn),0.,sin(turn)), aside=vec3(-into.z,0.,into.x);
  float x=dot(vPlace,aside), which=floor((vPlace.y-TOP)/STOREY), y=mod(vPlace.y-TOP,STOREY)-.5*STOREY, pixel=max(fwidth(x),fwidth(vPlace.y));
  // Circles lead from the mouth, 0, over to the ring, 1: each a little larger than the one before, and a little higher.
  vec2 low=vec2(0.,-.36), q=vec2(x,y)-low; float a=dot(low,low)-(RING-MOUTH)*(RING-MOUTH), b=dot(q,low)-MOUTH*(RING-MOUTH), c=dot(q,q)-MOUTH*MOUTH, share=(-b-sqrt(max(b*b-a*c,0.)))/a, around=mix(MOUTH,RING,share); vec2 out_=vec2(x,y)-low*(1.-share);
  // Each bar bends as it goes out and gets thinner. Panes lie between the bars, one behind the other, as long as a plate is.
  float edge=RING-length(vec2(x,y)), inMouth=MOUTH-length(q), sector=(atan(out_.y,out_.x)+.75*share)/.52359878, bar=inMouth > 0. ? inMouth : min(-inMouth,abs(fract(sector)-.5)*.52359878*around), thick=mix(.034,.016,clamp(share,0.,1.));
  vec2 cell=vec2(floor(sector+.5),floor(share*3.2))+which*17.; float lead=inMouth > 0. ? 1. : abs(fract(share*3.2+.5)-.5)*.30, open_=smoothstep(-pixel,pixel,edge)*smoothstep(thick,thick+pixel,bar)*mix(.35,1.,smoothstep(.006,.006+pixel,lead));
  // The wall is as thick as a hand is long, and more. So of every opening one sees also its side, and through it only what the far border leaves free.
  vec3 way=normalize(vPlace-cameraPosition); vec2 slope=vec2(dot(way,aside),way.y)/max(dot(way,into),.15), deeper=clamp(slope,-1.2,1.2)*.24; 
  // What has become of this ring: 0 never opened, 1 dark behind, 2 closed halfway, 3 broken, 4 whole. In her cleft it is known, elsewhere it is chance.
  bool hers=dot(into,vec3(${inThree(around(1, bayAt(herBay), 0)).map(real)})) > .99; float lot=chance(vec2(floor(turn*2.+.5),which+40.)); int fate=hers ? (which == -2. ? 2 : which == -4. ? 3 : which == -1. ? 1 : 0) : lot < .55 ? 0 : lot < .70 ? 1 : lot < .82 ? 2 : lot < .94 ? 3 : 4;
  // Where bars and panes have broken out, a jagged hole is left, and one sees straight into the room.
  float hole=fate == 3 ? smoothstep(-.02,.02,.44+.07*sin(atan(y-.35,x-.42)*7.)+.05*sin(atan(y-.35,x-.42)*17.)-length(vec2(x-.42,y-.35)))*smoothstep(-pixel,pixel,edge) : 0.; open_=max(open_,hole);
  // Sheets of bronze, one over the other, close the lower part of a ring.
  float over=.16*x-y-.02, sheets=fate == 2 ? smoothstep(-pixel,pixel,over) : 0.; open_*=(1.-sheets)*(fate == 0 ? 0. : 1.);
  open_*=smoothstep(-pixel,pixel,RING-length(vec2(x,y)+deeper));
  // The word: comes back. Most of these have long been full of dust, and only here and there one still lets a little light through.
  vec2 h=vec2(x,(abs(y)-.5*STOREY)*sign(y)); float sign_=wordAt(h), through=(1.-smoothstep(-pixel,pixel,max(sign_,wordAt(h+deeper))))*(chance(vec2(floor(turn*2.+.5),which+step(0.,y))) > .86 ? .45 : 0.), side=(1.-smoothstep(-pixel,pixel,sign_))*.018; open_=max(open_,through+side);
  // The room behind, as one sees it through this pane: a gallery in every storey, posts, and between them the shelves, all of it soft in the gas.
  vec2 askew=vec2(chance(cell),chance(cell+5.3))-.5, there=vec2(x,vPlace.y)+(slope+askew*.022)*9.; float blur=pixel*2.+.05;
  float gallery=1.-.62*(1.-smoothstep(.10,.10+blur,abs(fract((there.y-TOP)/STOREY)-.5)*STOREY)), post=1.-.40*(1.-smoothstep(.06,.06+blur,abs(fract(there.x/2.52)-.5)*2.52)), shelves=.78+.44*spots(vec2(there.x*6.,there.y*.8));
  float mist=.26+1.05*exp(-there.x*there.x*.085), slow=.45+1.10*spots(there*vec2(.24,.13)+3.), dust=spots(vec2(x,vPlace.y)*2.3+7.)*.6+spots(vec2(x,vPlace.y)*8.)*.4, old=mix(.50,1.35,chance(cell+9.1))*mix(1.25,.35,smoothstep(.35,.75,dust))*mix(.40,1.,smoothstep(0.,.55,edge)), deep=.25+.75*exp(-.045*max(TOP-vPlace.y,0.));
  vec3 light=(nightLight*vec3(.9,1.05,1.)*.0105+moonLight*.0045+goldLight*.0000016)*deep*.36, beyond=light*mist*slow*mix(old,1.5,hole)*gallery*post*shelves*(fate == 1 ? .16 : 1.);
  // The wall around it is laid of large blocks, and where it slopes towards the opening it catches some of that light.
  vec2 block=vec2(x+floor(vPlace.y/.54)*.31,vPlace.y)/vec2(.72,.54); vec2 seam=min(fract(block),1.-fract(block))*vec2(.72,.54); float joint=smoothstep(.004,.012+pixel,min(seam.x,seam.y));
  vec3 wall=(nightLight*.0011+goldLight*.00000028)*(.80+.40*chance(floor(block)+3.))*mix(.45,1.,joint)*(.8+.4*spots(vec2(x,vPlace.y)*6.))+(fate == 0 ? 0. : fate == 1 ? .15 : 1.)*(light*.16*exp(-max(-edge,0.)*9.)*step(edge,0.)+light*.07*exp(-bar*22.)*step(0.,edge));
  // An opening that was never made is still marked in the stone, and the sheets catch a little light at their upper edges.
  wall*=fate == 0 ? 1.-.45*exp(-abs(edge)*60.) : 1.; wall+=sheets*step(0.,edge)*(nightLight*.0016+goldLight*.0000004)*vec3(1.2,.95,.7)*(.35+exp(-fract(over/.31)*.31*70.));
  gl_FragColor=vec4(inTheAir(mix(wall,beyond,open_),distance(vPlace,cameraPosition)),1.);
}`;
/** The small panes between the square of the clear floor and the ring. Above them lies rock, so they are dark but for what goes into the glass from the clear floor beside them and comes out at their edges, and for what they mirror of the hall. */
const lunetteFragment = `
varying vec3 vPlace; flat varying vec4 vPane;
${hallLight}
${spots}
void main() {
  vec3 way=normalize(vPlace-cameraPosition); vec2 p=vPlace.xz; float pixel=max(length(fwidth(p)),1e-4); vec4 own=fract(sin((vPane.x*7.+vPane.z*3.+1.)*vec4(12.9898,78.233,37.719,94.673))*43758.5453);
  // How far it is to the bars on both sides, and to those across.
  float far_=length(p), turn=atan(p.y,p.x)-vPane.x; turn-=6.2831853*floor(turn/6.2831853+.5); float quarter=atan(p.y,p.x)/1.5707963, inner=${real(aroundPanes.square)}/cos((quarter-floor(quarter+.5))*1.5707963), wide=${real(aroundPanes.collar)}-inner, share=(far_-inner)/wide;
  float edge=max(min(far_*sin(max(vPane.y-abs(turn),0.)),min(share-vPane.z,vPane.w-share)*wide),0.);
  // Cast glass is never quite flat, and each pane sits a little askew in its putty. So each mirrors another piece of the hall.
  vec2 wave=vec2(spots(p*5.+own.xy*40.),spots(p*5.+own.yx*70.+9.))-.5; vec3 look_=normalize(vec3((own.x-.5)*.09+wave.x*.10,-1.,(own.y-.5)*.09+wave.y*.10)), back=reflect(way,look_);
  float mirrors=.045+.955*pow(1.-min(abs(dot(way,look_)),1.),5.); vec3 mirrored=hallFalls(vPlace+back*3.,back)*.32;
  // On it lies the dust of the plain, here thick and there slid away. Where it is thin, some of the day comes through.
  float drift=.55*spots(p*1.9+own.zw*30.)+.30*spots(p*5.3+own.wz*20.)+.15*spots(p*15.), thin=(1.-smoothstep(.28,.62,drift)), grain=mix(1.,.72+.56*spots(p*210.),(1.-smoothstep(.0010,.004,pixel)));
  // Light runs along in the glass and comes out at its borders. One pane in nine is cracked, and there it comes out, too.
  float slant=6.3*own.w; vec2 along=vec2(cos(slant),sin(slant)), middle=vec2(cos(vPane.x),sin(vPane.x))*(inner+wide*.5*(vPane.z+vPane.w)), off=p-middle;
  float rim=exp(-edge*24.), near_=exp(-share*1.9), crack=own.z > .88 ? 1.-smoothstep(0.,max(pixel*1.3,.0016),abs(dot(off,along)+.03*sin(dot(off,vec2(-along.y,along.x))*11.))) : 0.;
  vec3 through=(starLight*vec3(1.,.76,.44)*.00105+nightLight*.0052+moonLight*.0075)*near_*(.10+.62*thin+.75*rim+.8*crack)*(.55+.90*own.w), lit=hallFalls(vPlace,vec3(0.,-1.,0.))*vec3(.040,.037,.033)*grain*(1.-.55*thin);
  gl_FragColor=vec4(inTheAir((through+lit)*mix(vec3(.88,.98,1.),vec3(.84,1.,.94),own.x)+mirrored*mirrors,distance(vPlace,cameraPosition)),1.);
}`;
/** For whatever only wants to know where it is in the hall. */
const onlyPlace = 'varying vec3 vPlace; void main() { vPlace=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vPlace,1.); }';
/** The rock and the stars in the light of UNIFORMS, see archive-hall-light.mjs, and the clear floor with bars of METAL, over a hall that is so many STOREYS deep. */
export function createVault(uniforms, metal, storeys) {
  const root = new T.Group(), bays = Array.from({ length:well.bays }, (_, k) => k), low = well.top-well.storey*storeys, own = { pixels:{ value:1000 } };
  const add = (shape, material, name) => { const mesh = new T.Mesh(shape, material); mesh.name = name; mesh.receiveShadow = true; root.add(mesh); return mesh; };
  // Rock hardly mirrors, and nobody comes near it.
  const stone = { mirrors:.12, fromWall:.35, far:true };
  const dark = inHall(rock({ color:new T.Color(.3, .5, 1.1), silt:0, side:T.DoubleSide }), uniforms, stone);
  // Rock that no light reaches. Only the gas before it is not black.
  const black = new T.ShaderMaterial({ uniforms, side:T.DoubleSide, vertexShader:onlyPlace, fragmentShader:`varying vec3 vPlace; ${hallLight}
    void main() { gl_FragColor=vec4(inTheAir(vec3(.0004,.0009,.003),distance(vPlace,cameraPosition)),1.); }` });
  add(netsOf([...bays.flatMap(vaultNets), ...bays.map(k => upright(well.radius, pierAt(k), pier.half, well.top+2.1, well.top))], [0, -14, 0]), black, 'vault');
  add(netsOf(ceilingNets(), [0, -14, 0]), dark, 'ceiling').castShadow = true;
  add(netsOf(bays.map(k => upright(well.radius+cleft.deep, bayAt(k), cleft.half, mouthAt(meets)[1], low)), [0, -20, 0]), new T.ShaderMaterial({ uniforms, side:T.DoubleSide, vertexShader:onlyPlace, fragmentShader:endFragment }), 'ends of the clefts');
  add(netsOf(bays.map(k => upright(well.radius, pierAt(k), pier.half, well.top, low)), [0, -20, 0]), inHall(bronze({ silt:0, roughness:1.2, color:0x8a7a66, side:T.DoubleSide }), uniforms), 'cores of the piers');
  const panes = new T.Mesh(new T.PlaneGeometry(2*window_.half, 2*window_.half).rotateX(Math.PI/2), new T.ShaderMaterial({ uniforms, vertexShader:onlyPlace, fragmentShader:paneFragment, transparent:true }));
  panes.name = 'panes';
  root.add(panes);
  const { places, panes:ofPanes } = lunettePanes(), small = new T.BufferGeometry();
  small.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  small.setAttribute('pane', new T.Float32BufferAttribute(ofPanes, 4));
  add(small, new T.ShaderMaterial({ uniforms, side:T.DoubleSide, vertexShader:'attribute vec4 pane; flat varying vec4 vPane; '+onlyPlace.replace('{ ', '{ vPane=pane; '), fragmentShader:lunetteFragment }), 'small panes');
  // Round all of it lies the rock. Without it single points look out through the seams of the clefts, and there the gas has no end, which Firefox shows as black boxes.
  const wide = well.radius+cleft.deep+1;
  add(new T.CylinderGeometry(wide, wide, -low, 48, 1, true).translate(0, low/2-.12, 0), black, 'rock around');
  root.add(createDeep(uniforms, low, wide));
  // The bars between them, and the frame. They throw their shadows into the beam.
  const bars = [-window_.half, -window_.pane, window_.pane, window_.half].flatMap(at => [[at, true], [at, false]]);
  for (const [at, along] of bars) {
    const wide = Math.abs(at) > 2 ? .16 : 2*window_.bar, bar = new T.Mesh(new T.BoxGeometry(along ? wide : 2*window_.half, .10, along ? 2*window_.half : wide), metal);
    bar.position.set(along ? at : 0, -.055, along ? 0 : at);
    Object.assign(bar, { name:'bar', castShadow:true });
    root.add(bar);
  }
  const stars = new T.Points(starShape(5200), new T.ShaderMaterial({ uniforms:{ ...uniforms, ...own }, vertexShader:starVertex, fragmentShader:starFragment, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor }));
  stars.name = 'stars';
  root.add(stars);
  return { root, uniforms:own, dispose() { for (const { material } of root.children) material.dispose(); } };
}

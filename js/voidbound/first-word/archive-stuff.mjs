// What everything in the archive is made of: one library of surfaces, so that the bronze of the lock is the bronze of the hall. tools/*.py let them grow, tools/layers.json says how wide a tile is and how steep its slopes are.
//
//   const stuff = await readStuff(renderer);                      once for each renderer; whoever asks again gets the same
//   Object.assign(shader.uniforms, stuff.uniforms);               two pictures in all, whatever you use
//   shader.fragmentShader = ....replace('#include <common>', '#include <common>\n'+stuffPars)
//   Stuff s = bronze(p, n, hands, open);                          P: the place on the thing in metres, with y up, moving with it. N: which way it faces there, in the same axes.
//   normal = stuffNormal(normal, s.climb, inAxes);                INAXES: mat3 that turns the axes of P into those of the camera
//
// Each of them also says how dull a surface looks from far away, where its slopes have become smaller than a pixel, so nothing glitters.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { answer } from '../other-astronomers/assets.mjs';
import { stuffLayers as layers } from './archive-stuff-layers.mjs';

const film = name => new URL(`../../../assets/voidbound/film/first-word-archive-stuff-${name}.webp`, import.meta.url).href;
/** The layers of the two arrays, in their order. */
const large = Object.keys(layers).filter(name => layers[name].size === 2048), small = Object.keys(layers).filter(name => layers[name].size === 1024), all = [...large, ...small], levels = 12;
const real = number => { const text = String(+number.toFixed(6)); return /[.e]/.test(text) ? text : text+'.'; };

// --- From the files to the card -------------------------------------------------------------------------------------------------------------------
const unpack = { vertexShader:'varying vec2 at; void main() { at=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader:'varying vec2 at; uniform sampler2D a, b, c, d; void main() { gl_FragColor=vec4(texture2D(a,at).r,texture2D(b,at).r,texture2D(c,at).r,texture2D(d,at).r); }' };
async function grays(name, side) {
  const file = await (await answer(film(name))).blob();
  return Promise.all([0, 1, 2, 3].map(k => createImageBitmap(file, 0, k*side, side, side, { colorSpaceConversion:'none', premultiplyAlpha:'none' })));
}
/** Four gray pictures of each file become the four measures of a layer. The card does this, so no copy stays in the memory of the page. */
async function arrayOf(renderer, names, side) {
  const target = new T.WebGLArrayRenderTarget(side, side, Math.max(names.length, 1), { depthBuffer:false, generateMipmaps:false, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, anisotropy:8 });
  const material = new T.ShaderMaterial({ ...unpack, uniforms:Object.fromEntries([...'abcd'].map(k => [k, { value:null }])), depthTest:false, depthWrite:false, toneMapped:false }), whole = new T.Mesh(new T.PlaneGeometry(2, 2), material), stage = new T.Scene().add(whole), eye = new T.Camera(); whole.frustumCulled = false;
  for (const [layer, name] of names.entries()) {
    const four = (await grays(name, side)).map(image => Object.assign(new T.Texture(image), { format:T.RedFormat, internalFormat:'R8', generateMipmaps:false, minFilter:T.NearestFilter, magFilter:T.NearestFilter, flipY:false, unpackAlignment:1, needsUpdate:true }));
    [...'abcd'].forEach((k, i) => material.uniforms[k].value = four[i]);
    const before = renderer.getRenderTarget(), clears = renderer.autoClear; target.texture.generateMipmaps = layer === names.length-1; renderer.autoClear = false; renderer.setRenderTarget(target, layer); renderer.render(stage, eye); renderer.setRenderTarget(before); renderer.autoClear = clears;
    four.forEach(one => { one.dispose(); one.image.close(); });
  }
  material.dispose(); whole.geometry.dispose();
  return target.texture;
}
const kept = new WeakMap();
/** The library on the card of this RENDERER, as { uniforms }. */
export function readStuff(renderer) {
  if (!kept.has(renderer)) kept.set(renderer, Promise.all([arrayOf(renderer, large, 2048), arrayOf(renderer, small, 1024)]).then(([stuffLarge, stuffSmall]) => ({ uniforms:{ stuffLarge:{ value:stuffLarge }, stuffSmall:{ value:stuffSmall }, stuffLost:{ value:Float32Array.from(all.flatMap(name => Array.from({ length:levels }, (_, i) => layers[name].lost[i] ?? layers[name].lost.at(-1)))) } } })));
  return kept.get(renderer);
}

// --- In the shader ---------------------------------------------------------------------------------------------------------------------------------
const reading = `
uniform highp sampler2DArray stuffLarge, stuffSmall; uniform float stuffLost[${all.length*levels}];
${all.map((name, k) => `const int ${name.toUpperCase().replaceAll('-', '_')}_STUFF=${k};`).join(' ')}
/** COVER: for things one looks through, how much of the light a place scatters, 0 clear, 1 white. HIGH: how high it lies, .5 on the whole. */
struct Stuff { vec3 colour, climb; float rough, metal, high, cover; };
float stuffWide(int k) { ${all.map((name, k) => `if (k==${k}) return ${real(layers[name].wide)};`).join(' ')} return 1.; }
float stuffMost(int k) { ${all.map((name, k) => `if (k==${k}) return ${real(layers[name].most)};`).join(' ')} return 1.; }
vec4 stuffTexel(int k,vec2 q,vec2 qx,vec2 qy) { return k<${large.length} ? textureGrad(stuffLarge,vec3(q,k),qx,qy) : textureGrad(stuffSmall,vec3(q,k-${large.length}),qx,qy); }
float stuffHash(vec2 i) { return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453); }
float stuffSlow(vec2 q) { vec2 i=floor(q), f=q-i; f*=f*(3.-2.*f); return mix(mix(stuffHash(i),stuffHash(i+vec2(1,0)),f.x),mix(stuffHash(i+vec2(0,1)),stuffHash(i+1.),f.x),f.y); }
/** A tile without its repeats: the ground is a patchwork of the same tile, moved by chance from patch to patch, and where two meet the higher one wins. Slopes, third and fourth measure. */
vec4 stuffAt(int k,vec2 metres,vec2 mx,vec2 my) {
  float w=1./stuffWide(k); vec2 q=metres*w, qx=mx*w, qy=my*w; float turn=stuffSlow(q*.83)*7., i=floor(turn), f=turn-i;
  vec4 a=stuffTexel(k,q+sin(vec2(3.,7.)*i),qx,qy); f=smoothstep(.38,.62,f);
  if (f>.001) { vec4 b=stuffTexel(k,q+sin(vec2(3.,7.)*(i+1.)),qx,qy); a=mix(a,b,clamp(f+(b.a-a.a)*4.*f*(1.-f),0.,1.)); }
  return vec4((a.xy*(255./127.)-1.)*stuffMost(k),a.zw);
}
/** The same where no patchwork is needed: one look. */
vec4 stuffPlain(int k,vec2 metres,vec2 mx,vec2 my) { float w=1./stuffWide(k); vec4 a=stuffTexel(k,metres*w,mx*w,my*w); return vec4((a.xy*(255./127.)-1.)*stuffMost(k),a.zw); }
/** How much of the slopes is smaller than a pixel here. */
float stuffLostAt(int k,vec2 mx,vec2 my) { float side=k<${large.length}?2048.:1024., level=clamp(.5*log2(max(max(dot(mx,mx),dot(my,my))*.5,1e-14))+log2(side/stuffWide(k)),0.,${real(levels-1.01)}); int i=k*${levels}+int(level); return mix(stuffLost[i],stuffLost[i+1],fract(level)); }
float stuffDull(float rough,float lost) { float a=rough*rough; return clamp(sqrt(sqrt(a*a+lost)),.03,1.); }
/** From two sides at once, so nobody needs coordinates on the thing. CLIMB gets the slopes in the axes of the place. */
vec4 stuffOn(int k,vec3 p,vec3 n,out vec3 climb,out float lost) {
  vec3 dx=dFdx(p), dy=dFdy(p), m=abs(n); int first=m.x>m.y&&m.x>m.z?0:m.y>m.z?1:2, last=m.x<m.y&&m.x<m.z?0:m.y<m.z?1:2, second=3-first-last; float share=smoothstep(.30,.70,.5+(m[second]-m[first])*1.6);
  climb=vec3(0.); vec4 whole=vec4(0.); lost=0.;
  { vec2 q=first==0?p.zy:first==1?p.xz:p.xy, qx=first==0?dx.zy:first==1?dx.xz:dx.xy, qy=first==0?dy.zy:first==1?dy.xz:dy.xy; vec4 a=stuffAt(k,q+float(first)*vec2(.371,.173),qx,qy)*(1.-share); lost=stuffLostAt(k,qx,qy); climb+=first==0?vec3(0.,a.y,a.x):first==1?vec3(a.x,0.,a.y):vec3(a.xy,0.); whole+=a; }
  if (share>.004) { vec2 q=second==0?p.zy:second==1?p.xz:p.xy, qx=second==0?dx.zy:second==1?dx.xz:dx.xy, qy=second==0?dy.zy:second==1?dy.xz:dy.xy; vec4 a=stuffAt(k,q+float(second)*vec2(.371,.173),qx,qy)*share; climb+=second==0?vec3(0.,a.y,a.x):second==1?vec3(a.x,0.,a.y):vec3(a.xy,0.); whole+=a; }
  return whole;
}
/** The way a surface faces that climbs like this. INAXES turns the axes of the place into those of the camera. */
vec3 stuffNormal(vec3 n,vec3 climb,mat3 inAxes) { vec3 c=inAxes*climb; return normalize(n-(c-n*dot(c,n))); }
`;

const bronzes = `
/** SEEN: how much of the metal one sees, as in tools/bronze.py. All colours are without light: bare bronze throws back .85 .56 .33, the thick brown 3 %. */
Stuff bronzeOf(float seen,float dull) {
  Stuff s; vec3 green=vec3(.050,.092,.076), crust=vec3(.034,.026,.021), brown=vec3(.078,.041,.021), tan_=vec3(.300,.170,.080), bare=vec3(.850,.560,.325);
  s.colour=seen<.14 ? mix(green,crust,smoothstep(.02,.13,seen)) : seen<.42 ? mix(crust,brown,smoothstep(.14,.42,seen)) : seen<.74 ? mix(brown,tan_,smoothstep(.42,.74,seen)) : mix(tan_,bare,smoothstep(.74,.97,seen));
  // The brown is a thin layer that one looks through to the metal, until it is thick.
  s.metal=smoothstep(.02,.24,seen); s.rough=seen<.14 ? mix(.95,.66,smoothstep(.02,.13,seen)) : mix(.62,.40,smoothstep(.14,.74,seen)); s.rough=mix(s.rough,dull,smoothstep(.74,.92,seen)); s.climb=vec3(0.); s.high=.5; s.cover=1.; return s;
}
/** Bronze at a place P that faces N. HANDS, 0 to 1: how much it was held and rubbed. OPEN, 0 to 1: how much of the sky it sees; in corners the brown is thick. */
Stuff bronze(vec3 p,vec3 n,float hands,float open) {
  vec3 climb, soft_; float lost, less; vec4 old=stuffOn(AGED_STUFF,p,n,climb,lost); float slow=stuffSlow(p.xz*1.7+p.y*vec2(.9,1.3));
  // Hands reach the ridges first and the hollows last, but never in patches: the brown gets thinner everywhere, long before the metal is bare.
  float touched=smoothstep(.25,1.,hands*1.20-.06+(old.a-.5)*.45), seen=old.z+(slow-.5)*.10-.42*pow(1.-open,1.6); seen=clamp(mix(seen,.66,.70*smoothstep(0.,.6,hands)),0.,.93); float dull=.34;
  if (touched>.004) { vec4 new_=stuffOn(RUBBED_STUFF,p.zxy,n.zxy,soft_,less); seen=mix(seen,new_.z,touched); dull=new_.w; climb=mix(climb,soft_.yzx,touched); lost=mix(lost,less,touched); }
  // Blue-green stays where moisture stood: in corners, never on what stands free.
  seen=max(seen,(.27+.10*(old.a-.5))*smoothstep(.62,.82,open)); Stuff s=bronzeOf(seen,dull); s.climb=climb; s.rough=stuffDull(s.rough,lost); s.high=old.a; return s;
}
/**
 * How the bronze S of large members looks, in the hall and on the curtain, after bronze() or bronzeFar(): where nobody has touched it a calm brown lies over its spots, so that from some metres away it stays metal and does not turn into bark, and the edges lead, bare where wings and hands have kept them so.
 * RUBBED and OPEN are the measures of the part, 0 to 1; HANDS for bronze() is smoothstep(.34,.92,rubbed). MEMBER: how light this member was cast, about .62 to 1.18.
 */
Stuff calmBronze(Stuff s,float rubbed,float open,float member) {
  float calm=.62*(1.-smoothstep(.30,.60,rubbed)), edge=.55*smoothstep(.42,.80,rubbed)*open;
  s.colour=mix(mix(s.colour,vec3(.120,.068,.034)*(.4+.6*open),calm)*member,vec3(.850,.560,.325),edge); s.rough=mix(mix(s.rough,.44,calm),.30,edge); s.metal=mix(s.metal,1.,calm); s.climb*=1.-.6*calm; return s;
}
/** The same bronze from so far away that nothing of its skin is seen: one look, only its colour and dullness. */
Stuff bronzeFar(vec3 p,vec3 n,float hands,float open) {
  vec3 m=abs(n); vec2 q=m.x>m.y&&m.x>m.z?p.zy:m.y>m.z?p.xz:p.xy, dx=dFdx(q), dy=dFdy(q); vec4 old=stuffPlain(AGED_STUFF,q,dx,dy); float slow=stuffSlow(p.xz*1.7+p.y*vec2(.9,1.3)), touched=smoothstep(.25,1.,hands*1.20-.06+(old.a-.5)*.45);
  Stuff s=bronzeOf(mix(clamp(mix(old.z+(slow-.5)*.10-.42*pow(1.-open,1.6),.66,.70*smoothstep(0.,.6,hands)),0.,.93),.93,touched),.32); s.rough=stuffDull(s.rough,stuffLostAt(AGED_STUFF,dx,dy)); return s;
}`;

// Every function below stands only in the shader if its layers have been grown, so the library can also be used while it is still growing.
const has = (...names) => names.every(name => name in layers);
const enamels = `
/** Enamel on bronze. BORDER, 0 to 1: how near the end of the field is; from .15 on chips break out, and what shows there is the bronze UNDER. It has the gloss of glass and mirrors white, its blue comes from inside. */
Stuff enamel(vec3 p,vec3 n,float border,float open,Stuff under) {
  Stuff s; vec3 climb; float lost; vec4 a=stuffOn(ENAMEL_STUFF,p,n,climb,lost); float deep=clamp((a.z-.12)/.88,0.,1.), chip=border*1.06-a.w, broken=smoothstep(-.004,.012,chip);
  s.colour=mix(vec3(.0025,.0045,.022),vec3(.0075,.021,.115),smoothstep(.05,.50,deep)); s.colour=mix(s.colour,vec3(.024,.066,.235),smoothstep(.45,1.,deep)); s.colour*=smoothstep(.0,.10,a.z)*mix(.55,1.,open);
  s.rough=stuffDull(mix(.13,.20,deep)+.30*(1.-smoothstep(.0,.12,a.z))+.14*(1.-open),lost); s.metal=.12; s.climb=climb; s.high=a.w; s.cover=1.;
  // Along a fresh border the glass is white and dull for a hair's breadth.
  float brink=smoothstep(-.030,-.004,chip)*(1.-broken); s.colour=mix(s.colour,vec3(.16,.20,.27),.45*brink); s.rough=mix(s.rough,.45,brink);
  if (broken>0.) { s.colour=mix(s.colour,under.colour,broken); s.rough=mix(s.rough,under.rough,broken); s.metal=mix(s.metal,under.metal,broken); s.climb=mix(s.climb,under.climb,broken); }
  return s;
}`, plates = `
/** The face of a plate at AT, in metres on it. TOUCHED, 0 to 1: how many prints lie on it, .5 is a plate that was read now and then. COVER is what fat and dust scatter: a grazing light shows it, seen straight on it is next to nothing. */
Stuff plateFace(vec2 at,float touched) {
  Stuff s; vec2 dx=dFdx(at), dy=dFdy(at); vec4 a=stuffPlain(PLATE_STUFF,at,dx,dy); a.w*=.62; float fat=a.z*touched*1.1; s.colour=mix(vec3(.80,.86,.92),vec3(.42,.44,.47),smoothstep(.10,.45,a.w)); s.climb=vec3(a.xy,0.); s.metal=0.; s.high=.5;
  s.rough=stuffDull(clamp(.035+.55*fat+.5*a.w,0.,.8),stuffLostAt(PLATE_STUFF,dx,dy)); s.cover=clamp(.10*fat+.55*a.w*a.w+.05*a.w,0.,1.); return s;
}`, edges = `
/** The ground edge of a plate and its corners. ALONG: metres along it. FROM: metres from the corner, above 0 on the ground edge, below 0 on the face; the other corner takes the same with another ALONG. COVER: matt, so white in light; in a shell (HIGH above 0) clear, with a bright border. CLIMB.x along, .y away from the corner. */
Stuff plateEdge(float along,float from) {
  Stuff s; vec2 q=vec2(along/.096,clamp(from/.012+.5,.003,.997)), dx=dFdx(q), dy=dFdy(q); vec4 a=stuffTexel(EDGE_STUFF,q,dx,dy); s.climb=vec3((a.xy*(255./127.)-1.)*stuffMost(EDGE_STUFF),0.); s.rough=stuffDull(clamp(a.z,.04,1.),stuffLostAt(EDGE_STUFF,vec2(dFdx(along)),vec2(dFdy(along)))*.5); s.colour=vec3(.52,.70,.67); s.metal=0.; s.high=a.w; s.cover=clamp((a.z-.03)*.95,0.,.85); return s;
}
/** A whole plate: a box of glass, HALF_ so wide, tall and thick to each side of its middle, its faces to z. P and N in its own axes, OWN another number for each plate, TOUCHED as in plateFace. The light it scatters is COLOUR times COVER; what it mirrors is that of clear glass, as dull as ROUGH says. */
Stuff plate(vec3 p,vec3 n,vec3 half_,float own,float touched) {
  vec2 left=half_.xy-abs(p.xy); bool side=left.x<left.y; float along=(side?p.y:p.x)+own*.0731+(side?.021:0.)+(p.z>0.?.0437:0.); vec2 out_=side?vec2(sign(p.x),0.):vec2(0.,sign(p.y)), way=side?vec2(0.,1.):vec2(1.,0.);
  if (abs(n.z)<.7) { Stuff e=plateEdge(along,half_.z-abs(p.z)); e.climb=vec3(way*e.climb.x,-sign(p.z)*e.climb.y); return e; }
  Stuff f=plateFace(p.xy+vec2(own*.0917,own*.0531),touched); float in_=min(left.x,left.y);
  if (in_<.0055) { Stuff e=plateEdge(along,-in_); float on=1.-smoothstep(.0045,.0055,in_); f.climb.xy+=(way*e.climb.x+out_*e.climb.y)*on; f.rough=max(f.rough,e.rough*on); f.cover=max(f.cover,e.cover*on*.8); f.high=mix(.5,e.high,on); }
  return f;
}`, paints = `
/** White paint on metal. WEAR, 0 to 1: how much this place was knocked: 0 on calm faces, .5 to .8 on corners; below .1 nothing ever breaks out; first the gray primer shows, then the metal. DIRTY, 0 to 1. TINT: the colour of the paint. */
Stuff paint(vec3 p,vec3 n,float wear,float dirty,vec3 tint) {
  Stuff s; vec3 climb; float lost; vec4 a=stuffOn(PAINT_STUFF,p,n,climb,lost); float gone=wear*smoothstep(.10,.30,wear)-a.w, primer=smoothstep(-.003,.006,gone), metal=smoothstep(.055,.070,gone), dirt=clamp((.97-a.z)*2.6*dirty,0.,1.), brink=smoothstep(-.035,.0,gone)*(1.-primer);
  s.colour=mix(tint,tint*vec3(.47,.455,.435),dirt); s.colour*=1.-.25*brink; s.colour=mix(s.colour,vec3(.21,.235,.215)*(1.-.4*dirt),primer); s.colour=mix(s.colour,vec3(.62,.62,.61)*(1.-.45*dirt),metal);
  s.rough=mix(mix(.33,.62,dirt),.72,primer); s.rough=stuffDull(mix(s.rough,.38,metal),lost); s.metal=metal; s.climb=climb*(1.-.6*metal); s.high=a.w; s.cover=1.; return s;
}`, visors = `
/** The clear plastic of a visor at AT, in metres on it. COVER: what its scratches, smears and dust scatter. */
Stuff visorFace(vec2 at,float dirty) {
  Stuff s; vec2 dx=dFdx(at), dy=dFdy(at); vec4 a=stuffPlain(VISOR_STUFF,at,dx,dy); s.colour=mix(vec3(.85,.88,.92),vec3(.40,.42,.46),smoothstep(.12,.5,a.w)); s.climb=vec3(a.xy,0.); s.metal=0.; s.high=.5; s.rough=stuffDull(clamp(.03+.35*a.z*dirty+.4*a.w*dirty,0.,.8),stuffLostAt(VISOR_STUFF,dx,dy)); s.cover=clamp(dirty*(.055*a.z+.45*a.w*a.w),0.,1.); return s;
}`, rubbers = `
/** Black rubber of seals and cables. OLD, 0 to 1: how gray it has bloomed. */
Stuff rubber(vec3 p,vec3 n,float old) { Stuff s; vec3 climb; float lost; vec4 a=stuffOn(RUBBER_STUFF,p,n,climb,lost); s.colour=mix(vec3(.012,.012,.013),vec3(.085,.083,.080),clamp((a.z-.10)*(.2+1.4*old),0.,1.)); s.rough=stuffDull(mix(.48,.86,clamp(a.z*1.4,0.,1.)),lost); s.metal=0.; s.climb=climb; s.high=a.w; s.cover=1.; return s; }`, alloys = `
/** Anodised aluminium in the colour TINT (black .020 .021 .024). WEAR, 0 to 1: how much of the skin the edge has lost; .1 on faces, .6 and more on corners. */
Stuff alloy(vec3 p,vec3 n,float wear,vec3 tint) { Stuff s; vec3 climb; float lost; vec4 a=stuffOn(ALLOY_STUFF,p,n,climb,lost); float bare=clamp(1.-a.z,0.,1.), worn=clamp(bare*(.55+wear)+smoothstep(.55,1.05,wear+.55*(.5-a.w)+.25*bare),0.,1.); s.colour=mix(tint*mix(1.,1.7,a.w),vec3(.74,.75,.76),worn); s.metal=mix(.55,1.,worn); s.rough=stuffDull(mix(.30+.38*a.w,.30,worn),lost); s.climb=climb; s.high=a.w; s.cover=1.; return s; }`, leathers = `
/** Worn leather in the colour TINT (the gray palm: .20 .205 .215). */
Stuff leather(vec3 p,vec3 n,vec3 tint) { Stuff s; vec3 climb; float lost; vec4 a=stuffOn(LEATHER_STUFF,p,n,climb,lost); s.colour=tint*mix(.35,1.55,a.z); s.rough=stuffDull(mix(.72,.46,smoothstep(.45,.75,a.z)),lost*.6); s.metal=0.; s.climb=climb; s.high=a.w; s.cover=1.; return s; }`, soils = `
/** What a day of work has left on white cloth: x dirt, y how rubbed it is. */
vec2 soiled(vec3 p,vec3 n) { vec3 climb; float lost; return stuffOn(SOIL_STUFF,p,n,climb,lost).zw; }`, dusts = `
/** The dust of this moon as a ground: gray, a little blue, 12 % bright. */
vec3 dustColour(float tone) { return vec3(.262,.284,.330)*tone; }
Stuff dust(vec3 p,vec3 n) { Stuff s; vec3 climb; float lost; vec4 a=stuffOn(DUST_STUFF,p,n,climb,lost); s.colour=dustColour(a.z); s.rough=.96; s.metal=0.; s.climb=climb; s.high=a.w; s.cover=1.; return s; }
/** Thin dust on a thing S. MUCH, 0 to 1: from single grains to a closed coat; hollows of the thing fill first. */
Stuff dusted(Stuff s,vec3 p,vec3 n,float much) {
  if (much<.004) return s; vec3 climb; float lost; vec4 a=stuffOn(DUST_STUFF,p*2.3,n,climb,lost); float lies=smoothstep(.0,.22,much*1.25-.10-(1.-a.w)*.62+(.5-s.high)*.35*step(.004,s.high)), veil=.55*much;
  float on=max(lies,veil*veil); s.colour=mix(s.colour,dustColour(a.z),on); s.rough=mix(s.rough,.96,on); s.metal*=1.-on; s.climb=mix(s.climb,climb*.45,lies); s.cover=max(s.cover,on); return s;
}`, stones = `
/** Stone that was cut, and the raw rock it comes from: lava, dark gray, 6 to 9 % bright. */
vec3 lavaColour(float tone) { return mix(vec3(.030,.031,.034),vec3(.140,.140,.146),tone); }
Stuff dressedStone(vec3 p,vec3 n) { Stuff s; vec3 climb; float lost; vec4 a=stuffOn(DRESSED_STUFF,p,n,climb,lost); s.colour=lavaColour(a.z); s.rough=.90; s.metal=0.; s.climb=climb; s.high=a.w; s.cover=1.; return s; }
Stuff crag(vec3 p,vec3 n) { Stuff s; vec3 climb, fine; float lost, less; vec4 a=stuffOn(CRAG_STUFF,p,n,climb,lost), b=stuffOn(DRESSED_STUFF,p.zxy*1.7,n.zxy,fine,less); s.colour=lavaColour(clamp(a.z+.5*(b.z-.46),0.,1.)); s.rough=.93; s.metal=0.; s.climb=climb+.30*fine.yzx; s.high=a.w; s.cover=1.; return s; }`, linings = `
/** Nacre. TOWARDS: how much it faces us, 0 to 1. Its thin sheets mirror another colour in each depth and from each side, but weakly: it is a pale thing first. */
Stuff nacre(vec3 p,vec3 n,float towards) {
  Stuff s; vec3 climb; float lost; vec4 a=stuffOn(NACRE_STUFF,p,n,climb,lost); float path=6.2832*(a.z*.70-.42+1.15*(1.-towards)); vec3 shines=.5+.5*cos(path+vec3(0.,2.1,4.2)); s.colour=vec3(.74,.70,.63)*mix(vec3(1.),.72+.56*shines,.42); s.colour=mix(s.colour,vec3(.30,.215,.12),smoothstep(.20,.85,a.w)); s.colour*=1.-.18*a.w;
  s.rough=stuffDull(mix(.20,.45,a.w),lost); s.metal=.28; s.climb=climb; s.high=.5; s.cover=1.; return s;
}
/** Pressed felt in the colour TINT (undyed: .24 .20 .15). */
Stuff felt(vec3 p,vec3 n,vec3 tint) { Stuff s; vec3 climb; float lost; vec4 a=stuffOn(FELT_STUFF,p,n,climb,lost); s.colour=tint*mix(.30,1.7,a.z); s.rough=1.; s.metal=0.; s.climb=climb*.7; s.high=a.w; s.cover=1.; return s; }`;
/** Everything for the head of a fragment shader. */
export const stuffPars = reading+[[has('aged', 'rubbed'), bronzes], [has('enamel'), enamels], [has('plate'), plates], [has('edge'), edges], [has('paint'), paints], [has('visor'), visors], [has('rubber'), rubbers], [has('alloy'), alloys], [has('leather'), leathers], [has('soil'), soils], [has('dust'), dusts], [has('dressed', 'crag'), stones], [has('nacre', 'felt'), linings]].filter(([grown]) => grown).map(([, text]) => text).join('');

/**
 * The short way, for a MATERIAL of three.js's standard kind whose thing is built in metres: it gets the look that LOOK writes into `s`, for instance 's=paint(p,n,.15,.6,vec3(.80,.79,.75));'. P is the place on the thing and N the way it faces, both in its own axes; copies of an InstancedMesh get
 * other parts of the tiles. HEAD is what LOOK needs besides: varyings, functions. Whatever the material was taught before stays.
 */
export function wearsStuff(material, stuff, look, head = '') {
  const own = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material), needs = (shader, text) => { if (!shader.includes(text)) throw new Error('archive-stuff.mjs misses '+text+' in a shader of three.js'); };
  Object.assign(material, { roughness:1, metalness:1 });
  material.customProgramCacheKey = () => `stuff ${look} ${head} ${key()}`;
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer); Object.assign(shader.uniforms, stuff.uniforms);
    for (const text of ['#include <map_fragment>', '#include <roughnessmap_fragment>', '#include <metalnessmap_fragment>', '#include <normal_fragment_maps>']) needs(shader.fragmentShader, text);
    needs(shader.vertexShader, '#include <project_vertex>');
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStuffAt, vStuffFaces; varying mat3 vStuffAxes;').replace('#include <project_vertex>', `#include <project_vertex>
      { mat3 turn_=normalMatrix; vec3 aside_=vec3(0.);
      #ifdef USE_INSTANCING
        turn_=mat3(viewMatrix)*mat3(modelMatrix)*mat3(instanceMatrix); turn_=mat3(normalize(turn_[0]),normalize(turn_[1]),normalize(turn_[2])); aside_=instanceMatrix[3].yzx*.731;
      #endif
      vStuffAt=position+aside_; vStuffFaces=normal; vStuffAxes=turn_; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vStuffAt, vStuffFaces; varying mat3 vStuffAxes;\n${stuffPars}\n${head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n  Stuff s; { vec3 p=vStuffAt, n=normalize(vStuffFaces); ${look} } diffuseColor.rgb=s.colour;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=s.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=s.metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal=stuffNormal(normal,s.climb,vStuffAxes);');
  };
  return material;
}

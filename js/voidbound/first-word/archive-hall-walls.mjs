// The walls of the hall: thousands of glass plates on edge, storey under storey. The wall itself is a flat surface, and what stands behind it is worked out for each pixel, see archive-hall-cells.mjs. A plate is half a centimetre thick: as
// shapes they would flicker from everywhere but close by.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bodiesLook, bodyInputs } from './archive-bodies.mjs';
import { hallLight, lampLook } from './archive-hall-light.mjs';
import { inThree } from './archive-hall-shapes.mjs';
import { herBay } from './glass-scenes.mjs';
import { archAt, bayAt, cleft, highAt, meets, mouthAt, pier, plates, real, well } from './hall-measures.mjs';
import { cellsLook } from './archive-hall-cells.mjs';
import { orderPicture } from './archive-hall-order.mjs';
import { noWriters } from './archive-hall-writers.mjs';

const vertex = `
attribute vec2 shelf; attribute float wall;
varying vec3 vPlace; varying vec2 vShelf; flat varying int vWall;
void main() { vPlace=position; vShelf=shelf; vWall=int(wall+.5); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const fragment = `
varying vec3 vPlace; varying vec2 vShelf; flat varying int vWall;
uniform vec3 middles;
uniform vec3 wordAt; uniform float watched, glares, moonMirrored, nightMirrored, dayMirrored, goldMirrored, shaftMirrored, starMirrored, goldShare, glimmer, glows, behindHer, clears;
${hallLight}
${lampLook}
${cellsLook}
const float every=${real(plates.every)}, rowHigh=${real(plates.row)};
${bodiesLook}
// When our eyes have got used to the dark, a sky comes out of it. The little moonlight there is falls through the clear floor, and here and there the ground edge of a plate stands just so that it throws it to us: a fine line of light, like a star. As with
// the stars there are many faint ones for each bright one, and between them nothing. Near ones are short clear strokes, no two of one length, and lean as their plates do; far ones are points. Whoever gets used to the dark sees the brightest first. FEW is how many plates in one do it, and FAINT is for the dust of
// light between the others. Of so many plates that they stand closer than some pixels only one counts; a SHARE of a level goes over into the next one.
float glimmerIn(vec2 at,vec2 foot,int wall,float level,vec3 way,float few,bool faint) {
  vec2 field=vec2(every,rowHigh)*vec2(exp2(level),exp2(max(level-1.,0.))), cell=floor(at/field), in_=at-cell*field; uint own=mixed(uvec3(uint(int(cell.x)+4096),uint(int(cell.y)+64),uint(wall)+64u*uint(level+8.)+(faint ? 40960u : 4096u))); vec4 r=fourOf(own), q=fourOf(mixed(uvec3(own,3u,7u)));
  if (q.x > few) return 0.;
  float strong=faint ? .020+.075*r.x*r.x : min(.060*pow(max(r.x,.002),-.78),6.), first=faint ? .35+.38*r.y : .72*clamp(sqrt(r.x)+.24*(r.y-.5),0.,1.), comes=smoothstep(first,first+.26,glimmer), long_=max(faint ? .02 : .022+.27*r.w*r.w*r.w,1.1*foot.y), low=(field.y-long_)*q.w, tilt=(q.y-.5)*(q.z > .86 ? .55 : .11), x=field.x*(.12+.76*r.z)+tilt*(in_.y-low);
  // Each is as fine as it is, and as a line of light never thinner than a pixel. Its edges are soft: with hard ones it would be one pixel wide in one picture and two in the next, and pulse. As we move, each gets brighter and darker in its own time.
  float wide=max(.0040,.78*foot.x), off=(in_.x-x)/wide, ends_=max(.75*foot.y,.006), line=exp(-off*off)*min(.0050/(.78*foot.x),1.)*smoothstep(low-ends_,low+ends_,in_.y)*smoothstep(low+long_+ends_,low+long_-ends_,in_.y), turns=.62+.38*sin(dot(way,vec3(31.,23.,27.))*(.9+1.6*r.z)+r.y*50.);
  return line*comes*turns*strong*27.;
}
// They are not strewn evenly, but in clouds and empty places, as the stars are. ROUND_ is where on the wall of the well this is: around it, and down.
float cloudsAt(vec2 round_) {
  float a=sin(round_.x*3.+1.7*sin(round_.y*.13+round_.x*2.))+sin(round_.y*.21+2.1*sin(round_.x*5.+round_.y*.07)), b=sin(round_.x*11.+round_.y*.43+1.3*sin(round_.y*.31)); float c=smoothstep(-1.9,2.2,a+.6*b); return .10+2.1*c*c;
}
float glimmerAt(vec2 at,vec2 foot,int wall,vec3 way) {
  float level=max(log2(max(6.*foot.x/every,1.)),0.), whole=floor(level), sky=mix(glimmerIn(at,foot,wall,whole,way,.15,false),glimmerIn(at,foot,wall,whole+1.,way,.15,false),level-whole);
  level=max(log2(max(3.6*foot.x/every,1.)),0.); whole=floor(level); return sky+mix(glimmerIn(at,foot,wall,whole,way,.34,true),glimmerIn(at,foot,wall,whole+1.,way,.34,true),level-whole);
}
void addLight(inout Falls all_,inout float much,vec3 light,vec3 to,vec3 along,vec3 into) {
  float before=max(-dot(to,into),0.), aside=abs(dot(to,along)), bright=light.r+light.g+light.b;
  all_.edges+=light*(before > 0. ? .06+.94*before : 0.); all_.faces+=light*aside*step(1e-5,before); all_.boards+=light*max(to.y,0.);
  all_.fades+=bright*min(aside/max(before,.03)*.09/every,60.); much+=bright;
}
vec2 glintWay(vec3 to,vec3 way,vec3 along,vec3 into) { vec3 h=to-way; float out_=abs(dot(to,into))+dot(way,into); return vec2(dot(h,along),h.y)/max(out_,.05); }
// Something bright at a place, so large to the side and up and down, as an upright edge that looks straight out of the wall would mirror it.
Bright brightAt(vec3 place,vec2 half_,vec3 light,vec3 way,vec3 along,vec3 into) { vec3 to=place-vPlace; float far_=length(to); to/=far_; return Bright(glintWay(to,way,along,into),.42*half_/far_,light*step(0.,-dot(to,into))); }
void main() {
  int kind=vWall&3; vec3 along, into;
  if (kind < 2) { float a=float(vWall >> 2)*.5235988; along=vec3(cos(a),0.,-sin(a)); into=vec3(-sin(a),0.,-cos(a))*(kind == 0 ? -1. : 1.); }
  else { into=normalize(vec3(vPlace.x,0.,vPlace.z)); along=vec3(into.z,0.,-into.x); }
  // Behind the plates is the rock.
  if (dot(vPlace-cameraPosition,into) < 0.) { gl_FragColor=vec4(inTheAir(vec3(0.),distance(vPlace,cameraPosition)),1.); return; }
  vec3 way=normalize(vPlace-cameraPosition), seen=vec3(dot(way,along),way.y,dot(way,into)), to; vec2 right=dFdx(vShelf), down=dFdy(vShelf), foot=vec2(length(vec2(right.x,down.x)),length(vec2(right.y,down.y)));
  Falls light=Falls(vec3(0.),vec3(0.),0.,vec3(0.),vec3(0.),vec3(0.),vec3(0.),vec3(0.),0.,vec3(0.),vec3(0.,1.,1.),0.); float much=0.;
  float in_=max(length(vPlace.xz)-wellRadius,0.), open_=kind < 2 ? .5*(1.-in_/sqrt(in_*in_+4.*cleftHalf*cleftHalf)) : 1.;
  // The moonlight that has got into a cleft goes to and fro between its two walls of glass, so it comes farther in than the rest.
  float inMoon=kind < 2 ? max(open_,.62*sqrt(open_)+.17) : 1.;
  // Written out: a loop would make the card work out even those places that something else hides.
  vec3 one=lampOn(lampAt[0],lampAim[0],lampLight[0],lampCone[0],vPlace,to); one=lampLeft(one,vPlace,lampAt[0]); addLight(light,much,one,to,along,into); one=lampOn(lampAt[1],lampAim[1],lampLight[1],lampCone[1],vPlace,to); one=lampLeft(one,vPlace,lampAt[1]); addLight(light,much,one,to,along,into);
  // What the blazing wall of her bay throws across the hall comes from one side, so it gives every plate a bright and a dark side.
  vec3 at=netAt(vPlace-into*.4); vec4 g=texture(goldNet,at), n=texture(nightNet,at), m=texture(moonNet,at); vec3 moon=moonLight*fallsFrom(m,-into)*inMoon, cold=nightLight*fallsFrom(n,-into)*open_;
  // Whoever comes close to the wall that the star burns on closes the aperture. Otherwise all of it would be one white, and nobody could see what the light writes there.
  float far_=distance(vPlace,cameraPosition), nearby=1.-smoothstep(3.,24.,far_), near_=.28+.72*nearby, blaze=near_*g.x*goldLight.r, closes=1./(1.+.030*blaze);
  // Where it burns, most of the gold that the net knows of comes from this wall itself. Its boards and the polished edges of its plates do not see that: they look at the other side of the hall.
  float others_=1./(1.+.06*g.x*goldLight.r); vec3 falls=goldFalls_(g,-into,vPlace)*open_*closes, warm=falls*goldShare;
  // The two throw their shade on it.
  vec2 hid=hidesAt(vPlace,-into,normalize(patchAt-vPlace)); moon*=hid.x; cold*=hid.x; warm*=hid.y*mix(1.,hid.x,.6); falls*=hid.y;
  // While the whole hall is full of writing, the glass itself glows, wherever the gold comes to, and all other light on its edges steps back, so that nothing is as bright as the writing.
  light.burns=max(light.burns,vec3(1.,.93,.80)*glows*(.05+.12*warm.r/(warm.r+.9))); warm*=mix(vec3(1.),vec3(.46,.38,.27),glows); cold*=1.-.30*glows; falls*=1.-.60*glows;
  to=normalize(patchAt-vPlace); addLight(light,much,warm*.8,to,along,into); light.edges+=cold*(kind < 2 ? 1.5 : .95)+moon*(kind < 2 ? 1.9 : .7); light.faces+=warm*.05+cold*.22+moon*.05; light.boards+=(goldLight*fallsFrom(g,vec3(0.,1.,0.))*closes*others_+nightLight*fallsFrom(n,vec3(0.,1.,0.)))*open_*.5;
  // What the ground edges mirror: the clear floor, which is the brightest thing in the moonlight, the wall that burns, and the shaft of gold in the gas. So on the glass lie great soft patches of light in many small pieces, and they wander as we move.
  Bright window=brightAt(vec3(0.,-.2,0.),vec2(3.,2.),(moon*moonMirrored+vec3(.42,.66,1.)*cold.b*nightMirrored+falls*vec3(1.,1.05,1.1)*dayMirrored)*(1.-.5*clears),way,along,into), blazing=brightAt(patchAt,vec2(3.2,2.8),falls*goldMirrored,way,along,into), shaft=brightAt(-toStar*13.,vec2(3.,9.),falls*shaftMirrored,way,along,into);
  light.burns=max(light.burns,vec3(1.,.93,.80)*nearby*.42*smoothstep(8.,150.,g.x*goldLight.r)); light.boards*=mix(vec3(1.),vec3(1.10,.86,.58),near_);
  float direct=starAt(vPlace)*max(-dot(into,toStar),0.); if (direct > 0.) { direct*=hidesAt(vPlace,-into,toStar).y; float stays=mix(closes,.85,watched); vec3 star=starLight*direct*.045*stays*mix(mix(vec3(1.),vec3(1.12,.88,.66),near_),vec3(.32,.275,.21)*mix(.55,1.,glares),watched)*(1.+1.1*glows); light.burns=max(light.burns,vec3(min(direct*1.6,1.)*min(starLight.r/2800.,1.))); light.star=star; light.from=vec3(dot(toStar,along),toStar.y,-dot(toStar,into)); much+=star.r; shaft=Bright(glintWay(toStar,way,along,into),vec2(.03,.05),starLight*direct*starMirrored*stays); }
  // The plates that write are ground so that they throw the star to the word on the vault. Whoever is near that way sees them flare.
  light.throws=.22+.78*pow(max(dot(-way,normalize(wordAt-vPlace)),0.),6.);
  light.fades/=max(much,1e-6);
  // Light runs down through the boards of glass and gets bluer on its way.
  light.led=(nightLight*n.x*vec3(.17,.37,.54)+goldLight*g.x*vec3(.10,.10,.12))*open_;
  vec3 back_=way-2.*dot(way,into)*into; light.mirror=(goldLight*fallsFrom(g,back_)*closes*others_+nightLight*fallsFrom(n,back_)+moonLight*fallsFrom(m,back_))*.35*open_;
  vec3 beside_=way-2.*dot(way,along)*along; light.side=(goldFalls_(g,beside_,vPlace)*closes*others_*.030)*open_+(nightLight*fallsFrom(n,beside_)*.7+moonLight*fallsFrom(m,beside_)*1.5)*inMoon;
  // Where the star itself burns, its gold is all that one sees in the glass.
  float drowns=1.-.85*watched*min(direct*3.,1.); light.side*=drowns; light.edges*=drowns; window.light*=drowns;
  // While we look at the page in her hands, the aperture is closed for the gold on it, and the panes behind it step back.
  light.side*=1.-.60*behindHer; light.led*=1.-.60*behindHer;
  light.golden=clamp(warm.r/(warm.r+cold.b+1e-5)+direct,0.,1.);
  vec3 all_=softened(cells(vShelf,seen,foot,vWall,light,window,blazing,shaft))*inTheDeep(vPlace.y);
  if (glimmer > 0.) all_+=vec3(.66,.83,1.)*glimmerAt(vShelf,foot,vWall,way)*cloudsAt(vec2(atan(-vPlace.z,vPlace.x),vPlace.y))*pow(clamp(m.x/middles.z,.0004,2.),.34)*(kind < 2 ? .5 : 1.);
  gl_FragColor=vec4(inTheAir(all_,far_),1.);
}`;

/** Where the shelves are real things while the two are near them, see archive-shelf.mjs: in her cleft, so many sections from its mouth, and these storeys. */
export const nearby = { sections:8, storeys:[1, 2] };
/** Those shelves as flat surfaces, for all other times. */
function nearbyShape() { return wallShape(0, true); }
/** All walls of the hall as one shape. Each corner says where it is, how far along its shelf and how far down, and on which wall: 0 and 1 are the two sides of a cleft, 2 and 3 the curtain beside it. */
function wallShape(storeys, onlyNearby = false) {
  const { radius, top, bays, storey } = well, places = [], shelf = [], wall = [], order = [], deepest = storey*storeys, long = cleft.deep-.1;
  const corner = (place, along, down, which) => { places.push(...inThree(place)); shelf.push(along, down); wall.push(which); return wall.length-1; };
  const strip = columns => columns.reduce((one, other) => { order.push(one[0], one[1], other[0], other[0], one[1], other[1]); return other; });
  const whole = plates.every*Math.round(64/2), from = (cleft.half+.10)/radius, to = Math.PI/bays-pier.half/radius+.04/radius;
  for (let bay = 0; bay < bays; bay++) {
    const middle = bayAt(bay), [c, s] = [Math.cos(middle), Math.sin(middle)], cleftPlace = (out, side, y) => [c*out-s*side, y, s*out+c*side];
    for (const [n, side] of [-1, 1].entries()) {
      const sheet = (fromAlong, toAlong, high, low) => strip([fromAlong, toAlong].map(along => [high, low].map(down => corner(cleftPlace(radius+.1+along, side*cleft.half, top-down), along, down, n+4*bay)))), reaches = nearby.sections*plates.toPost*plates.every, [high, low] = [nearby.storeys[0]*storey, (nearby.storeys.at(-1)+1)*storey];
      if (onlyNearby) { if (bay === herBay) sheet(0, reaches, high, low); continue; }
      if (bay === herBay) { sheet(0, long, 0, high); sheet(reaches, long, high, low); sheet(0, long, low, deepest); } else sheet(0, long, 0, deepest);
      // Over the first storey the shelves of the cleft go on up to its pointed roof.
      strip(Array.from({ length:15 }, (_, i) => { const [aside, height] = mouthAt(meets*i/14); return [0, long].map(along => corner(cleftPlace(radius+.1+along, side*aside*radius, height), along, top-height, n+4*bay)); }));
      const round = (angle, y, along) => corner([radius*Math.cos(middle+side*angle), y, radius*Math.sin(middle+side*angle)], side > 0 ? along : whole-along, top-y, 2+n+4*bay);
      strip(Array.from({ length:9 }, (_, i) => { const angle = from+(to-from)*i/8; return [top, top-deepest].map(y => round(angle, y, (angle-from)*radius)); }));
      strip(Array.from({ length:41 }, (_, i) => { const angle = to*i/40; return [angle < cleft.half/radius ? highAt(mouthAt, angle) : top, highAt(archAt, angle)].map(y => round(angle, y, (angle-from)*radius)); }));
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('shelf', new T.Float32BufferAttribute(shelf, 2));
  shape.setAttribute('wall', new T.Float32BufferAttribute(wall, 1));
  shape.setIndex(order);
  shape.computeBoundingSphere();
  return shape;
}

/** How much brighter than the light that falls on them the ground edges show what it comes from: the window by moonlight and in the blue night, the wall that burns, the shaft of gold, and the star itself. */
const mirrored = { moonMirrored:30, nightMirrored:16, dayMirrored:3, goldMirrored:3, shaftMirrored:3, starMirrored:.5 };

/** The walls, STOREYS deep, whose uniform `watched` is 1 from the moment on in which the two are in the light of the star, so that our aperture is set for the wall that burns beside them, and whose uniform `glares`, 0 to 1, says how many of its edges stand right for us, in the light of UNIFORMS, see archive-hall-light.mjs. Its `writers`, `wordAt` and `written` are for the plates that write, see archive-hall-writers.mjs. */
export function createWalls(uniforms, storeys) {
  const own = { ...bodyInputs(), goldShare:{ value:.10 }, watched:{ value:0 }, glares:{ value:1 }, writers:{ value:noWriters() }, written:{ value:0 }, wordAt:{ value:new T.Vector3(0, -3, 0) }, ...Object.fromEntries(Object.entries(mirrored).map(([name, value]) => [name, { value }])), order:{ value:orderPicture(storeys) } };
  const root = Object.assign(new T.Mesh(wallShape(storeys), new T.ShaderMaterial({ uniforms:{ ...uniforms, ...own }, vertexShader:vertex, fragmentShader:fragment, side:T.DoubleSide })), { name:'walls' });
  root.add(Object.assign(new T.Mesh(nearbyShape(), root.material), { name:'walls nearby' }));
  return { root, dispose() { for (const { geometry } of [root, ...root.children]) geometry.dispose(); own.order.value.dispose(); own.writers.value.dispose(); root.material.dispose(); } };
}

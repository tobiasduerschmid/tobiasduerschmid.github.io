import { ground } from '../crater-shape.mjs';
import { glowLook } from './library-valley-glow.mjs';
import { nightWay } from './library-valley-heavens.mjs';
import { landLook, ring } from './library-valley-land.mjs';
import { clipping, developing, head, lights, setting, vec } from './library-valley-light.mjs';
import { floorLooks, reliefLook } from './library-valley-near.mjs';
import { city } from './library-valley-places.mjs';

// The floor of the crater and its wall. The floor is dust with craters of many ages, and it meets the foot of every monolith in a small bank. The wall is the landscape of library-valley-land.mjs: rock where
// it is steep, rubble and dust where something can lie. What all of that looks like from near by comes from the pictures of library-valley-dust.mjs.

export const groundVertex = `${head}
uniform sampler2D columns;
uniform sampler2D rows;
uniform int firstColumn;
uniform int firstRow;
uniform int perRow;
uniform sampler2D wallCoarse;
${setting}
${reliefLook}
${clipping}
out vec3 place;
out vec2 heap;
out float dark;
float coarse(ivec2 at) { ivec2 s=textureSize(wallCoarse,0); vec4 c=texelFetch(wallCoarse,ivec2((at.x+s.x)%s.x,clamp(at.y,0,s.y-1)),0); return c.x+c.y; }
void main() {
  float a=texelFetch(columns,ivec2(firstColumn+gl_VertexID%perRow,0),0).r, r=texelFetch(rows,ivec2(firstRow+gl_VertexID/perRow,0),0).r, high;
  vec2 q=r*vec2(cos(a),sin(a)), at=vec2(a/6.28318531,(r-${ring.from.toFixed(3)})/${(ring.to-ring.from).toFixed(3)})*vec2(textureSize(wallCoarse,0))-.5, f=fract(at);
  ivec2 i=ivec2(floor(at));
  high=r < ${(ring.from+.05).toFixed(3)} ? craterGround(q) : mix(mix(coarse(i),coarse(i+ivec2(1,0)),f.x),mix(coarse(i+ivec2(0,1)),coarse(i+1),f.x),f.y);
  place=vec3(q.x,high-sunkAt(q),q.y); heap=vec2(0.); dark=0.;
  gl_Position=clipped(place);
}`;

export const groundFragment = `${head}
in vec3 place;
in vec2 heap; // how the dust leans that lies against the foot of a monolith, see library-valley-banks.mjs
in float dark; // how much of the light of the plates a pebble takes away, see library-valley-near.mjs
out vec4 color;
uniform vec3 eye;
uniform sampler2D dust;
uniform sampler2D scree;
uniform sampler2D crag;
uniform sampler2D wallWear;
uniform sampler2D standing; // for each place of the grid X: whether a monolith stands there, Z: how wide it is, and W: how far beside its place, plus a half
${setting}
${lights}
${developing}
${glowLook}
const vec3 nightWay=${vec(nightWay)};
vec4 stoneAt(vec2 n) { return texelFetch(standing,ivec2(n)+ivec2(64),0); }
// The pictures of the ground hold the x and z of a normal. Several of them add up as leanings.
vec2 leaning(vec4 look) { vec2 n=look.xy*2.-1.; return n/sqrt(max(.05,1.-dot(n,n))); }
// The floor OFTEN times in a kilometre. It is never turned, because its shadows belong to the light of the plates.
vec4 floorAt(vec2 q,float often,vec2 from,vec2 dx,vec2 dy) { return textureGrad(dust,q*often+from,dx*often,dy*often); }
// Rubble or rock on the wall, OFTEN times in a kilometre and turned by the angle whose cosine and sine are C.
vec4 turned(sampler2D what,vec2 w,float often,vec2 c,vec2 dx,vec2 dy) {
  mat2 m=mat2(c.x,-c.y,c.y,c.x)*often; vec4 look=textureGrad(what,m*w+often*vec2(.37,.71),m*dx,m*dy); vec2 l=leaning(look);
  return vec4(l.x*c.x-l.y*c.y,l.x*c.y+l.y*c.x,look.zw);
}
void main() {
  vec2 q=place.xz, dx=dFdx(q), dy=dFdy(q);
  vec3 px=dFdx(place), py=dFdy(place);
  float r=length(q), across=length(dx)+length(dy);
  vec3 to=normalize(eye-place), up=vec3(0.,1.,0.), slope=up, albedo=vec3(.1);
  float lampHere=1., starHere=0., shipHere=1., sky=1., ember=0., contact=1., hollow=1., onWall=smoothstep(32.5,32.9,r);
  if (r < 32.9) {
    vec2 k=straight(q), n=vec2(nearestLine(k.x,apart.x,inField.x),nearestLine(k.y,apart.y,inField.y));
    vec4 ${Object.entries(floorLooks).map(([name, { often, from }]) => `${name}_=floorAt(q,${often.toFixed(5)},vec2(${from}),dx,dy)`).join(', ')};
    float empty=emptyAt(q);
    vec2 lean=leaning(huge_)*.45*(1.-.8*empty)+leaning(wide_)*.85*(1.-.7*empty)+leaning(near_)*(1.-.3*empty)+leaning(fine_)*.75;
    float tone=huge_.z*.22+wide_.z*.28+near_.z*.32+fine_.z*.18;
    albedo=vec3(.046,.0445,.043)*(.16+2.9*tone);
    lampHere=mix(1.,wide_.w,.9-.7*empty)*near_.w*mix(1.,fine_.w,.85)*(1.-dark)*overRim(q,place.y);
    if (r < monolithsEnd+1.) {
      vec4 one=stoneAt(n);
      vec2 middle=vec2(lineAt(n.x,apart.x,inField.x),lineAt(n.y,apart.y,inField.y)+one.w-.5), e=abs(k-middle)-vec2(monolithHalf.x,.5*one.z);
      if (one.x > .5) {
        // Whatever has hit the floor in a very long time has thrown dust against the foot, higher here and lower there. Right at the stone it is dark.
        float d=length(max(e,0.))+min(0.,max(e.x,e.y)), bank=.022+.085*wide_.z+.045*near_.z, rises=smoothstep(bank*1.9,.0,d);
        vec2 away=vec2(e.x > 0. ? sign(k.x-middle.x) : 0.,e.y > 0. ? sign(k.y-middle.y) : 0.);
        lean+=away/max(1.,length(away))*.92*rises*(1.-rises)*smoothstep(.02,.006,across);
        contact=mix(.34,1.,smoothstep(-.004,.034+.05*smoothstep(.002,.02,across),d))*mix(.72,1.,smoothstep(.0,.26,d));
        albedo*=(1.+.22*rises)*(1.-.22*min(1.,length(heap)));
      }
      // Before every lit face the floor glows.
      float left=k.x > middle.x ? n.x : n.x-1., u=k.x-lineAt(left,apart.x,inField.x)-monolithHalf.x;
      if (u > 0.) { vec4 behind=stoneAt(vec2(left,n.y)); if (behind.x > .5) ember=exp(-u/.42)*(.35+.65*smoothstep(.5*behind.z+.19,.5*behind.z-.06,abs(k.y-lineAt(n.y,apart.y,inField.y)-behind.w+.5))); }
    }
    lean+=heap;
    up=slope=normalize(vec3(lean.x,1.,lean.y));
    sky=contact*mix(.75,1.,smoothstep(33.,27.,r));
  }
  if (r > 32.5) {
    vec2 at=onRing(q), ax=vec2((q.x*dx.y-q.y*dx.x)/(r*r*6.28318531),dot(q,dx)/(r*ringWide)), ay=vec2((q.x*dy.y-q.y*dy.x)/(r*r*6.28318531),dot(q,dy)/(r*ringWide));
    vec4 land=textureGrad(wallLight,at,ax,ay), wear=textureGrad(wallWear,at,ax,ay);
    vec2 s=land.xy*2.-1., way=q/r;
    vec3 plain=normalize(vec3(s.x,sqrt(max(.02,1.-dot(s,s))),s.y)), round_=vec3(-way.y,0.,way.x), out_=vec3(way.x,0.,way.y), uphill=normalize(out_-plain*dot(out_,plain));
    // A place on the slope as one would walk it: around, and up along it. So nothing is stretched, however steep it is.
    vec2 w=vec2(at.x*238.76,(r-32.)+place.y*.86), wx=vec2(ax.x*238.76,dot(q,dx)/r+px.y*.86), wy=vec2(ay.x*238.76,dot(q,dy)/r+py.y*.86);
    float steep=1.-plain.y;
    // Two pictures of different sizes, each turned another way, never come together twice in the same manner.
    vec4 crags=turned(crag,w,.311,vec2(.990,.139),wx,wy), chips=turned(crag,w,1.23,vec2(.988,-.156),wx,wy), heaps=turned(scree,w,.47,vec2(.8,.6),wx,wy), stones_=turned(scree,w,1.93,vec2(-.454,.891),wx,wy);
    float rock=smoothstep(.36,.66,wear.z+1.1*(crags.z-.40)+.7*(chips.z-.40)+.5*(steep-.30));
    vec2 lean=mix(heaps.xy*1.1+stones_.xy*.9+chips.xy*.30+crags.xy*.25,crags.xy*1.0+chips.xy*.8,rock);
    // Layers of rock come out where the wall is steep, and where rubble runs down each stream of it has its own tone.
    float level=place.y*6.7+2.2*crags.z+1.1*chips.z+.35*sin(w.x*.31), i=floor(level), band=mix(lattice(vec2(i+9.,3.)).x,lattice(vec2(i+10.,3.)).x,smoothstep(.10,.90,fract(level)));
    band=mix(.5,band,smoothstep(.25,.55,steep));
    // Each hard layer hangs over the soft one under it: a bright edge and a dark line below.
    float bed=level*.5+.7*chips.z, n=floor(bed), sill=bed-n, shows=rock*smoothstep(.25,.50,steep)*smoothstep(.25,.75,lattice(vec2(n,71.)).x)*smoothstep(-.6,.9,sin(w.x*.83+n*2.1)+sin(w.x*.31-n*5.3)+3.*(crags.z-.4)); lean.y+=.65*shows*(1.1*smoothstep(.62,.76,sill)*smoothstep(1.,.86,sill)-.35*smoothstep(.0,.2,sill)*smoothstep(.62,.4,sill));
    vec3 there=normalize(plain+round_*lean.x+uphill*lean.y);
    float runs=textureGrad(scree,vec2(w.x*1.7+.12*crags.z,w.y*.11),vec2(wx.x*1.7,wx.y*.11),vec2(wy.x*1.7,wy.y*.11)).z;
    vec3 stone_=vec3(.086,.086,.086)*(.62+.52*band)*(.25+1.9*(crags.z*.55+chips.z*.45)), loose=vec3(.069,.068,.067)*(.10+1.10*(heaps.z+stones_.z))*(.55+.90*wear.w)*(.55+1.10*runs), body=mix(loose,stone_,rock);
    float opens=mix(heaps.w*stones_.w,crags.w*chips.w,rock); hollow=mix(1.,mix(.35,1.,smoothstep(.10,.55,opens)),onWall);
    up=normalize(mix(up,there,onWall)); slope=up;
    if (flood.w > 0.) {
      // The ship's many lamps stand in a wide row and look straight at the wall. On it they show the large forms, and fill each other's small shadows: if every thin ledge were black, the wall would look drawn.
      vec2 large_=textureGrad(wallLight,at,ax*7.,ay*7.).xy*2.-1.; float clear=textureGrad(wallWear,at,ax*7.,ay*7.).y;
      slope=normalize(mix(up,normalize(vec3(large_.x,sqrt(max(.02,1.-dot(large_,large_))),large_.y)),.80*onWall));
      shipHere=mix(1.,mix(.25,1.35,smoothstep(.36,.62,clear)),onWall);
    }
    albedo=mix(albedo,body,onWall);
    // The lights have a size: the plates, the star and the lamps of the ship. The border of a shadow is only as soft as that.
    lampHere=mix(lampHere,openTo(land.z,.012,fwidth(land.z)),onWall);
    starHere=onWall*openTo(wear.x,.0050,fwidth(wear.x));
    sky=mix(sky,land.w*(.35+.65*land.w)*(.35+.80*opens),onWall);
  }
  float in_=max(0.,dot(up,lampWay)), gold=platesAt(place,0.), open=0.;
  if (lampHere > 0. && in_ > 0. && gold > 0.) open=lampHere*(r < 35. ? pastPods(place)*unshaded(place,vec3(0.,1.,0.)) : 1.);
  // Dust throws light back towards where it comes from, so it does not get darker towards its edges as paint would.
  float lit=hollow*mix(in_,1.12*in_/(in_+max(.06,dot(up,to))),.40);
  vec3 c=goldKey*gold*open*albedo*lit;
  // What the lit side throws back into the shade is weak and warm.
  c+=goldKey*vec3(1.,.62,.36)*albedo*(gold*.030+.012*returned)*sky*(.55+.45*max(0.,dot(up,normalize(vec3(-lampWay.x,.5,-lampWay.z)))))*mix(.35,1.,onWall);
  c+=goldKey*vec3(1.,.56,.27)*gold*lampHere*albedo*ember*.30;
  // Most of the light of the night comes from the Milky Way, so that a ridge has a bright and a dark side.
  float towards=max(0.,dot(up,nightWay)); c+=albedo*starlight(up)*sky*1.7*mix(.30+1.25*towards*towards,.80+1.15*towards*towards,onWall);
  // The star itself only touches the crest.
  float sunny=max(0.,dot(up,starWay)+.04); c+=star*starKey*albedo*starHere*hollow*sunny*(.15+1.9*sunny);
  c+=albedo*(lampOn(place,up)+smallLampsOn(place,up)+shipHere*floodOn(place,slope)*(r < 33. ? contact : 1.));
  if (glow.x > 0.) {
    float blue=glowAt(q)*smoothstep(0.,dense.y,awakeAt(q));
    // The faces throw it on the floor before them. The middle of an avenue stays dark, and on the empty place it fades from the border inwards. The map of it is read for every place, because at the border
    // of a question asked place by place the card would not know how finely to read it.
    c+=glowKey*blue*albedo*(.03+3.1*fromStones(q))*mix(.5,1.,contact)*(.5+.5*up.y)*smoothstep(monolithsEnd+4.,monolithsEnd+2.,r);
    // The whole library together shines on the wall behind it, most of all on its foot.
    if (onWall > 0.) c+=glowKey*blue*onWall*albedo*.62*max(0.,dot(up,normalize(vec3(-q.x/r,-.10,-q.y/r))))*(.25+.75*exp(-(place.y-1.6)/2.2))*(.3+.7*sky);
  }
  color=vec4(developed(c),1.);
}`;

/** The angles and radii at which the ground has its corners. PERROW corners and PERPART rings make a part, which is left out when nobody sees it. */
function meshes(small) {
  const strips = small ? 24 : 56, step = small ? .12 : .055, perPart = 23, angles = strips*64;
  return [
    { angles:Array.from({ length:193 }, (_, i) => i*2*Math.PI/192), radii:Array.from({ length:34 }, (_, i) => 32.5*i/33), perRow:193, perPart:33 },
    { angles:Array.from({ length:angles+1 }, (_, i) => i*2*Math.PI/angles), radii:Array.from({ length:Math.ceil(13.9/step/perPart)*perPart+1 }, (_, i) => 32.4+i*step), perRow:65, perPart },
  ];
}
/** Points between which a part of the wall lies, however rough it is there. */
function around([a, b], [near, far]) {
  const points = [];
  for (const angle of [a, (a+b)/2, b]) for (const r of [near, (near+far)/2, far]) for (const rough of [-2, 2]) {
    const x = r*Math.cos(angle), z = r*Math.sin(angle);
    points.push([x, ground(x, z)+rough, z]);
  }
  return points;
}
/** A part is drawn unless all of it lies outside one side of the picture. */
function inSight(points, { eye, look, focal }) {
  const out = [0, 0, 0, 0, 0];
  // It runs for thousands of places in every picture, so it makes no lists.
  for (const [x, y, z] of points) {
    const dx = x-eye[0], dy = y-eye[1], dz = z-eye[2], right = dx*look[0]+dy*look[1]+dz*look[2], up = dx*look[3]+dy*look[4]+dz*look[5], back = dx*look[6]+dy*look[7]+dz*look[8], wide = -back*800/focal, high = -back*450/focal;
    out[0] += right > wide;
    out[1] += -right > wide;
    out[2] += up > high;
    out[3] += -up > high;
    out[4] += back > 0;
  }
  return !out.includes(points.length);
}

/** Hands the ground to the graphics card. DRAW draws it with the program PASS, which is in use. */
export function* uploadGround(gl, store, tell, small) {
  function table(values) {
    const made = store.texture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, values.length, 1, 0, gl.RED, gl.FLOAT, new Float32Array(values));
    for (const name of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+name], gl.NEAREST);
    return made;
  }
  const grids = [];
  for (const [which, { angles, radii, perRow, perPart }] of meshes(small).entries()) {
    yield;
    const index = new Uint32Array((perRow-1)*perPart*6), array = store.array(), parts = [];
    let n = 0;
    for (let y = 0; y < perPart; y++) for (let x = 0; x < perRow-1; x++) {
      const a = y*perRow+x, b = a+1, c = a+perRow, d = c+1;
      index.set([a, c, b, b, c, d], n);
      n += 6;
    }
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bindVertexArray(null);
    for (let column = 0; column < angles.length-1; column += perRow-1) for (let row = (yield, 0); row < radii.length-1; row += perPart) {
      parts.push({ column, row, corners:which && around([angles[column], angles[column+perRow-1]], [radii[row], radii[row+perPart]]) });
    }
    grids.push({ columns:table(angles), rows:table(radii), perRow, count:n, array, parts });
  }
  return {
    draw(camera, pass, firstUnit) {
      for (const { columns, rows, perRow, count, array, parts } of grids) {
        tell.pictures(pass, { columns, rows }, firstUnit);
        tell.whole(pass, 'perRow', perRow);
        gl.bindVertexArray(array);
        for (const { column, row, corners } of parts) if (!corners || inSight(corners, camera)) {
          tell.whole(pass, 'firstColumn', column);
          tell.whole(pass, 'firstRow', row);
          gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
        }
      }
      gl.bindVertexArray(null);
    },
  };
}
/** Where monoliths stand, as a small picture of the grid. */
export function paintStanding(gl, store) {
  const size = 128, there = new Uint8Array(4*size*size), at = (i, j) => 4*((j+size/2)*size+i+size/2);
  for (const { i, j, wide, aside } of city) {
    there[at(i, j)] = 255;
    there.set([255*wide, 255*(aside+.5)].map(Math.round), at(i, j)+2);
  }
  const standing = store.texture();
  gl.bindTexture(gl.TEXTURE_2D, standing);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, there);
  for (const name of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+name], gl.LINEAR);
  for (const side of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_WRAP_'+side], gl.CLAMP_TO_EDGE);
  return standing;
}

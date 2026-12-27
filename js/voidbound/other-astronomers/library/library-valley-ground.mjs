import { ground } from '../../crater-shape.mjs';
import { glowLook } from './library-valley-glow.mjs';
import { landLook, ring } from './library-valley-land.mjs';
import { clipping, developing, head, lights, setting } from './library-valley-light.mjs';
import { city } from './library-valley-places.mjs';
import { skinLook } from './library-valley-skin.mjs';

// The floor of the crater and its wall. The floor is dust with craters of many ages, see library-valley-dust.mjs, and it meets the foot of every monolith in a small bank. The wall is the landscape of
// library-valley-land.mjs: rock where it is steep, scree and dust where something can lie.

export const groundVertex = `${head}
uniform sampler2D columns;
uniform sampler2D rows;
uniform int firstColumn;
uniform int firstRow;
uniform int perRow;
uniform sampler2D wallCoarse;
${setting.split('const vec2 monolithHalf')[0]}
${clipping}
out vec3 place;
float coarse(ivec2 at) { ivec2 s=textureSize(wallCoarse,0); vec4 c=texelFetch(wallCoarse,ivec2((at.x+s.x)%s.x,clamp(at.y,0,s.y-1)),0); return c.x+c.y; }
void main() {
  float a=texelFetch(columns,ivec2(firstColumn+gl_VertexID%perRow,0),0).r, r=texelFetch(rows,ivec2(firstRow+gl_VertexID/perRow,0),0).r, high;
  vec2 q=r*vec2(cos(a),sin(a)), at=vec2(a/6.28318531,(r-${ring.from.toFixed(3)})/${(ring.to-ring.from).toFixed(3)})*vec2(textureSize(wallCoarse,0))-.5, f=fract(at);
  ivec2 i=ivec2(floor(at));
  high=r < ${(ring.from+.05).toFixed(3)} ? craterGround(q) : mix(mix(coarse(i),coarse(i+ivec2(1,0)),f.x),mix(coarse(i+ivec2(0,1)),coarse(i+1),f.x),f.y);
  place=vec3(q.x,high,q.y);
  gl_Position=clipped(place);
}`;

export const groundFragment = `${head}
in vec3 place;
out vec4 color;
uniform vec3 eye;
uniform sampler2D dust;
uniform sampler2D standing; // for each place of the grid X: whether a monolith stands there, Z: how wide it is, and W: how far beside its place, plus a half
${setting}
${lights}
${developing}
${skinLook}
${glowLook}
vec4 stoneAt(vec2 n) { return texelFetch(standing,ivec2(n)+ivec2(64),0); }
// The dust at a place, OFTEN times in a kilometre and turned by the angle whose cosine and sine are C. X and Y how it leans, Z how pale it is, W pebbles.
vec4 dustAt(vec2 q,float often,vec2 c,vec2 dx,vec2 dy) {
  mat2 m=mat2(c.x,-c.y,c.y,c.x)*often;
  vec4 d=textureGrad(dust,m*q+often*vec2(.37,.71),m*dx,m*dy);
  vec2 s=(d.xy*2.-1.)*.8;
  return vec4(s.x*c.x-s.y*c.y,s.x*c.y+s.y*c.x,d.zw);
}
void main() {
  vec2 q=place.xz, dx=dFdx(q), dy=dFdy(q);
  vec3 px=dFdx(place), py=dFdy(place);
  float r=length(q), across=length(dx)+length(dy);
  vec3 to=normalize(eye-place), up=vec3(0.,1.,0.), broadly=vec3(0.,1.,0.), albedo=vec3(.1);
  float lampHere=1., starHere=0., sky=1., ember=0., contact=1., onWall=smoothstep(32.5,32.9,r);
  vec2 k=straight(q), n=vec2(nearestLine(k.x,apart.x,inField.x),nearestLine(k.y,apart.y,inField.y));
  if (r < 32.9) {
    vec4 wide=dustAt(q,.31,vec2(.936,.352),dx,dy), wide2=dustAt(q,.137,vec2(.276,-.961),dx,dy), middling=dustAt(q,1.33,vec2(-.545,.838),dx,dy), small_=dustAt(q,6.1,vec2(.788,.616),dx,dy), fine=dustAt(q,27.,vec2(.31,.951),dx,dy);
    float empty=emptyAt(q);
    vec2 slope=(wide.xy*.95+wide2.xy*.95)*(1.-.75*empty)+middling.xy*.80*(1.-.35*empty)+small_.xy*.62+fine.xy*.42;
    float tone=wide.z*.30+wide2.z*.20+middling.z*.24+small_.z*.16+fine.z*.10, stones_=max(small_.w*smoothstep(.0012,.0004,across),fine.w*smoothstep(.0003,.0001,across));
    albedo=vec3(.058,.057,.056)*(.30+2.8*tone)*(1.+.35*stones_);
    if (r < monolithsEnd+1.) {
      vec4 one=stoneAt(n);
      vec2 near=vec2(lineAt(n.x,apart.x,inField.x),lineAt(n.y,apart.y,inField.y)+one.w-.5), e=abs(k-near)-vec2(monolithHalf.x,.5*one.z);
      if (one.x > .5) {
        // Dust has drifted against the foot. The bank is never quite even, and right at the stone it is dark.
        float d=length(max(e,0.))+min(0.,max(e.x,e.y)), bank=.030+.050*middling.z+.020*small_.z, rises=smoothstep(bank*1.9,.0,d);
        vec2 away=vec2(e.x > 0. ? sign(k.x-near.x) : 0.,e.y > 0. ? sign(k.y-near.y) : 0.);
        slope-=away/max(1.,length(away))*.92*rises*(1.-rises)*smoothstep(.02,.006,across);
        contact=mix(.34,1.,smoothstep(-.004,.034+.05*smoothstep(.002,.02,across),d))*mix(.72,1.,smoothstep(.0,.26,d));
        albedo*=1.+.22*rises;
      }
      // Before every lit face the floor glows.
      float left=k.x > near.x ? n.x : n.x-1., u=k.x-lineAt(left,apart.x,inField.x)-monolithHalf.x;
      if (u > 0.) { vec4 behind=stoneAt(vec2(left,n.y)); if (behind.x > .5) ember=exp(-u/.42)*(.35+.65*smoothstep(.5*behind.z+.19,.5*behind.z-.06,abs(k.y-lineAt(n.y,apart.y,inField.y)-behind.w+.5))); }
    }
    up=normalize(vec3(-slope.x,1.,-slope.y));
    lampHere=overRim(q,place.y); sky=contact*mix(.75,1.,smoothstep(33.,27.,r));
  }
  if (r > 32.5) {
    vec2 at=onRing(q), ax=vec2((q.x*dx.y-q.y*dx.x)/(r*r*6.28318531),dot(q,dx)/(r*ringWide)), ay=vec2((q.x*dy.y-q.y*dy.x)/(r*r*6.28318531),dot(q,dy)/(r*ringWide));
    vec4 land=textureGrad(wallLight,at,ax,ay);
    vec2 s=land.xy*2.-1., way=q/r;
    // Her lamps hang in a row a kilometre long. Such light goes round small ridges, so it only sees the larger forms.
    if (flood.w > 0.) { vec2 l=textureGrad(wallLight,at,8.*ax+vec2(.0016,0.),8.*ay+vec2(0.,.016)).xy*2.-1.; broadly=mix(broadly,normalize(vec3(l.x,sqrt(max(.02,1.-dot(l,l))),l.y)),onWall); }
    vec3 plain=normalize(vec3(s.x,sqrt(max(.02,1.-dot(s,s))),s.y)), round_=vec3(-way.y,0.,way.x), out_=vec3(way.x,0.,way.y), uphill=normalize(out_-plain*dot(out_,plain));
    // A place on the slope as one would walk it: around, and up along it. So nothing is stretched, however steep it is.
    vec2 w=vec2(at.x*238.76,(r-32.)+place.y*.86), wx=vec2(ax.x*238.76,dot(q,dx)/r+px.y*.86), wy=vec2(ay.x*238.76,dot(q,dy)/r+py.y*.86);
    float steep=1.-plain.y;
    // Two pictures of different sizes, each turned another way, never come together twice in the same manner.
    mat2 aslant=mat2(.848,.530,-.530,.848);
    vec4 broad=skinAt(w,.093,vec4(.7,.2,.6,.3),wx,wy), rough=skinAt(aslant*w,.317,vec4(.2,.8,.3,.7),aslant*wx,aslant*wy);
    rough.xy=rough.xy*aslant;
    vec4 lies=dustAt(w,.71,vec2(.8,.6),wx,wy), lies2=dustAt(w,2.9,vec2(-.454,.891),wx,wy), grit=vec4(lies2.xy*1.2,lies2.z+.10,0.);
    float rock=smoothstep(.13,.34,steep+.30*(broad.z-.47)+.16*(rough.z-.47));
    vec2 lean=mix(lies.xy*.75+lies2.xy*.6,broad.xy*.85+rough.xy*1.25+lies.xy*.60+grit.xy*.95,rock);
    vec3 there=normalize(plain-round_*lean.x-uphill*lean.y);
    // Layers of rock come out where the wall is steep.
    float level=place.y*6.7+2.6*broad.z+1.3*rough.z+.35*sin(w.x*.31), i=floor(level), band=mix(lattice(vec2(i+9.,3.)).x,lattice(vec2(i+10.,3.)).x,smoothstep(.10,.90,fract(level)));
    band=mix(.5,band,smoothstep(.30,.62,steep)*smoothstep(.40,.58,broad.z+.25*(grit.z-.47)));
    float tone=broad.z*.45+rough.z*.35+grit.z*.20;
    vec3 stone_=vec3(.106,.103,.100)*(.76+.36*band)*(1.+1.7*(tone-.47))*(1.-.12*max(broad.w,rough.w)), loose=vec3(.118,.115,.111)*(.55+1.6*(lies.z*.6+lies2.z*.4)), body=mix(loose,stone_,rock);
    up=normalize(mix(up,there,onWall));
    albedo=mix(albedo,body,onWall);
    lampHere=mix(overRim(q,place.y),smoothstep(.15,.85,land.z),onWall);
    starHere=onWall*texture(wallCoarse,at).z;
    sky=mix(sky,land.w*land.w*1.25,onWall);
  }
  float in_=max(0.,dot(up,lampWay)), gold=platesAt(place,0.), open=0.;
  if (lampHere > 0. && in_ > 0. && gold > 0.) open=lampHere*(r < 35. ? pastPods(place)*unshaded(place,vec3(0.,1.,0.)) : 1.);
  // Dust throws light back towards where it comes from, so it does not get darker towards its edges as paint would.
  float lit=mix(in_,1.12*in_/(in_+max(.06,dot(up,to))),.40);
  vec3 c=goldKey*gold*open*albedo*lit;
  // What the lit side throws back into the shade is weak and warm.
  c+=goldKey*vec3(1.,.62,.36)*albedo*(gold*.030+.012*returned)*sky*(.55+.45*max(0.,dot(up,normalize(vec3(-lampWay.x,.5,-lampWay.z)))))*mix(.35,1.,onWall);
  c+=goldKey*vec3(1.,.56,.27)*gold*lampHere*albedo*ember*.30;
  c+=albedo*starlight(up)*sky*1.7;
  // The star itself only touches the crest.
  float sunny=max(0.,dot(up,starWay)+.04); c+=star*starKey*albedo*starHere*sunny*sunny*(.5+2.6*sunny);
  c+=albedo*(lampOn(place,up)+smallLampsOn(place,up)+floodOn(place,normalize(mix(up,broadly,.42*onWall)))*(r < 33. ? contact : 1.)*mix(1.,.30+1.55*max(0.,dot(up,normalize(flood.xyz-place))),onWall));
  float blue=glowAt(q);
  if (blue > 0. && r < monolithsEnd+4.) {
    // The faces throw it on the floor before them. The middle of an avenue stays dark, and on the empty place it fades from the border inwards.
    c+=glowKey*blue*smoothstep(0.,dense.y,awakeAt(q))*albedo*(.03+3.1*fromStones(q))*mix(.5,1.,contact)*(.5+.5*up.y);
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
  for (const point of points) {
    const d = point.map((v, i) => v-eye[i]), [right, up, back] = [0, 3, 6].map(i => d[0]*look[i]+d[1]*look[i+1]+d[2]*look[i+2]), wide = -back*800/focal, high = -back*450/focal;
    [right > wide, -right > wide, up > high, -up > high, back > 0].forEach((outside, i) => { if (outside) out[i]++; });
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
    draw(pass, camera, firstUnit) {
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

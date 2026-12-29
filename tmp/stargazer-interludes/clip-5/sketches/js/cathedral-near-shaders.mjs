import { girderLow, girderTop, ribWays, starSize } from '/js/voidbound/cathedral-shape.mjs';
import { livingFire, solidNoise, spicules } from './cathedral-near-star.mjs';

// The shaders of cathedral-near.mjs, a copy of cathedral-shaders.mjs of the game. Changed are the metal (ages, mended plates, lamps, embers), the mirrors (25 fields, joints, axle, scars, edges) and the edge of the star.
// The star is in the middle and the shell has the radius 1, see cathedral-shape.mjs.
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

/** For the pass that draws what a mirror shows: it leaves out what lies behind the mirror. Only there, for a shader that can drop pixels takes longer. */
export const clipped = (source, yes) => source.replace('CLIPS', yes ? 'uniform vec4 cutAway;' : '').replace(/CUT\((.*?)\);/, yes ? 'if (dot(cutAway,vec4($1,1.)) < 0.) discard;' : '');

export const frameVertex = head+'out vec2 uv;\nvoid main() { uv = vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2)); gl_Position = vec4(uv*2.-1.,1.,1.); }';

// ---- The star. How it looks is in star-gas.mjs. ---------------------------------------------------------------------------------
export const starVertex = head+`layout(location=0) in vec3 at;\n${camera}\nuniform vec3 starAt;\nout vec3 m;\nvoid main() { m = at; gl_Position = put(starAt+at*${S}); }`;
export const starShader = head+`
in vec3 m; out vec4 color; uniform vec3 fromEye, starAt; uniform float pixelAt;
${packing}
${livingFire}
CLIPS
void main() {
  CUT(starAt+m*${S});
  vec3 n = normalize(m), way = starAt+n*${S}-fromEye; float far = length(way), level = max(0.,-dot(n,way)/far);
  color = vec4(packed(fireAt(n,level,log2(far*pixelAt/${S}*heatFine/sqrt(max(level,.08))))),1.);
}`;

// ---- What a mirror meets ----------------------------------------------------------------------------------------------------
const surroundings = `
uniform mat3 heavensLie;
uniform float bonesFine; // how many texels the cube of the skeleton has for each radian
uniform vec3 fromEye;
uniform vec4 ball; // the ball on which the ground lies here: its middle, and its radius. It is the shell itself, unless cathedral-stretch.mjs lays it out wider
uniform float opened, pixelAt; // how far the mirrors stand open, 0 to 1; how wide a pixel is at the distance 1
const float S = ${S};
const vec3 starlight = vec3(15.,6.9,1.9);
${packing}
SKY
${noise}
${livingFire}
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
  float b = dot(p,r), c = dot(p,p)-b*b, t = -b+sqrt(max(0.,1.-c)), lod = log2(spread*bonesFine);
  if (near_ < 0. && off < 1.) { vec3 m = (s_+r*(-near_-sqrt(S*S-beside)))/S; return fireAt(m,max(.02,-dot(m,r)),log2(spread*heatFine/S)+.6)*gleam+vec3(.010,.005,.004)*(1.-gleam); }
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
uniform float bent, skyIn, shimmer, flash, seams, hems, coat, astray, matte; uniform vec3 seamAt, seamTo;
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
  float lies = abs(cos(mine.y)); vec2 rand = fract(mine.x*vec2(911.,577.))-.5; vec3 w = fwidth(bary); float most = min(8.,max(w.x,max(w.y,w.z)));
  // It was put together from 25 fields. None lies quite like its neighbour, none is quite as clear, and dark joints run between them. What is mirrored breaks there. One sees it as soon as a field is a few pixels wide.
  float made = coat > .5 ? 0. : smoothstep(.085,.030,most), clearer = 0., joint = 0.; vec2 leans = vec2(0.);
  if (made > 0.) { vec3 five = bary*5., cell = floor(five), to = min(fract(five),1.-fract(five))/(5.*w); vec2 h = vec2(hash(cell.xy*7.3+cell.z*31.7+mine.x*97.),hash(cell.yz*5.1+cell.x*17.3+mine.x*53.)); leans = made*(h-.5)*mix(.0007,.0105,smoothstep(.0,.2,1.-lies)); clearer = made*(h.x+h.y-1.); joint = made*smoothstep(1.1,.2,min(to.x,min(to.y,to.z)))*min(1.,.013/most); }
  // From afar the shut shell is one round mirror. Each mirror points a few minutes of arc beside where it should.
  vec3 g = normalize(mix(n,dot(n,up) < 0. ? -up : up,bent*smoothstep(.90,1.,lies))+(astray*rand.x+leans.x)*along+(astray*rand.y+leans.y)*cross(normal,along)), r = reflect(ray,g); float c = abs(dot(ray,g)), graze = pow(1.-c,5.);
  vec3 e = bary/max(w,vec3(1e-6)); float edge = min(e.x,min(e.y,e.z)), rim = exp(-edge*edge*.35)*smoothstep(.30,.05,most), coarse = 1.+min(most,6.)*2.5, wide = 1./most, near_ = smoothstep(90.,220.,wide), closed = smoothstep(.97,1.,lies); vec4 gap = closed > 0. ? gapAt(bary,most)*closed : vec4(0.);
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
    vec3 beside = abs(fract(bary*5.+.5)-.5)/(5.*w); float panel = exp(-pow(min(beside.x,min(beside.y,beside.z)),2.)*.8)*.30*near_*ajar, groove = exp(-pow((edge-5.)/1.5,2.))*.75*near_*ajar, hem = exp(-pow(edge-1.9*near_,2.)*mix(.30,.42,near_))*ajar; // on a near one the whole line lies inside the edge: half cut off it would flicker from one row of pixels to the next
    vec3 light = vec3(2.6,1.9,.95)*hem*mix(.05,.37,near_)*mix(.25,1.,opened)+vec3(.0035,.0050,.0120)*(.4+c)*ajar+gap.rgb+worn.rgb;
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
  // From where nobody can tell what they are, they show only a dark smooth side, and on the one that looks to the star a dull warm light.
  if (matte > 0.) {
    float lit = max(0.,dot(n,-up)), across = .5+.5*dot(g,normalize(vec3(-.45,.75,.5)));
    vec3 dull = vec3(.024,.029,.044)*(.4+1.1*across*across)*(.7+.6*mine.x)+vec3(.62,.27,.075)*pow(lit,1.4)*(.75+.5*mine.x);
    rgb = mix(rgb,dull,matte);
  }
  // Light that comes up between them runs over some, where the angle fits, in groups along a curve.
  float tilt = abs(sin(mine.y)), fits = .5+.25*sin(dot(place,vec3(9.,4.,-6.))+2.2*sin(dot(place,vec3(-3.,8.,5.))))+.25*sin(dot(place,vec3(-13.,17.,9.))), wreath = exp(-abs(length(cross(fromEye,ray))/S-1.03)*7.)*step(1.,length(fromEye)), takes = smoothstep(.80-.22*wreath,.93-.16*wreath,fits+.20*(mine.x-.5)+.12*wreath*(fract(mine.x*37.)-.3))*smoothstep(.04,.30,tilt)*opened;
  // It is a piece of the star again, that another mirror threw there, cut off by a sharp round edge.
  vec2 lies_ = vec2(bary.y-bary.z,bary.x*1.732-.577)-vec2(sin(mine.x*40.),cos(mine.x*40.))*.35-vec2(3.05,-.6); float field = smoothstep(-1.,1.,(3.3-length(lies_))/max(.02,most*1.5));
  // What stands in them is the star itself: each shows a small piece of its face, and its neighbour the piece beside it.
  if (takes > 0.) rgb = mix(rgb,(fireAt(normalize(place.zxy*1.7+vec3(1.1,-.4,.3)+vec3(vec2(bary.y-bary.z,bary.x)*.045+leans*6.,0.)),.85,max(.6,log2(pixelAt*far*heatFine/S)-.4))*1.25+vec3(1.5,.86,.30))*(1.+.30*clearer)*mix(vec3(1.35,.62,.24),vec3(1.),gleam),takes*field*flash*gleam);
  rgb += starlight*vec3(1.,.72,.42)*rim*(1.-closed)*(.003+.007*opened*tilt+.03*takes);
  if (made > 0.) {
    float ajar = 1.-closed;
    rgb *= (1.+.20*clearer)*(1.-.55*joint*mix(.45,1.,ajar));
    // Some are old: a dull patch where dust has scoured the film, and here and there a scar that somebody has closed with a strip.
    vec2 on = vec2(bary.y-bary.z,bary.x*1.7321-.5774); float old = fract(mine.x*53.7), turns = mine.x*41.;
    if (old < .16) { vec2 heart = .30*vec2(sin(turns*3.1),cos(turns*4.3)); float patch_ = smoothstep(.34,.10,length((on-heart)*vec2(1.,1.5))+.22*(n2(on*7.+turns*20.)-.5)); rgb = mix(rgb,vec3(dot(rgb,vec3(.33)))*vec3(1.05,.86,.66)*.55+vec3(.010,.008,.009),made*patch_*.62); }
    else if (old < .22) { vec2 way_ = vec2(cos(turns*7.),sin(turns*7.)); float across_ = abs(dot(on,vec2(-way_.y,way_.x))-.12+.05*sin(dot(on,way_)*9.+turns)), long_ = abs(dot(on,way_)); float scar = smoothstep(.030+most*.7,.012,across_)*smoothstep(.50,.42,long_); rgb = mix(rgb,rgb*.35+vec3(.055,.034,.020)*(.4+opened),made*scar*.85); }
    // The axle on which it turns runs through its middle.
    float axle = smoothstep(max(.013,.75*most)*1.3,max(.013,.75*most)*.6,abs(bary.x-.3333))*min(1.,.013/(.75*most)*1.2); rgb = mix(rgb,vec3(.013,.010,.010)+rgb*.12,made*axle*.80*ajar);
    // Its edge is as thin as film. Where it looks to the star it burns as a fine line of gold.
    vec3 which = e.x <= min(e.y,e.z) ? vec3(1.,0.,0.) : e.y <= e.z ? vec3(0.,1.,0.) : vec3(0.,0.,1.), outwards = -dFdx(place)*dot(which,dFdx(bary))-dFdy(place)*dot(which,dFdy(bary)), toStar = -place; float looks = dot(outwards,toStar)*inversesqrt(max(1e-20,dot(outwards,outwards)*dot(toStar,toStar)));
    rgb += starlight*vec3(1.,.70,.40)*made*ajar*smoothstep(1.35,.35,edge)*(.0035+.085*max(0.,looks)*opened)*(.6+.4*mine.x);
  }
  rgb = rgb*(1.-gap.a)+gap.rgb*(1.-bare); // near ones get it with their coat
  color = vec4(packed(rgb),1.);
}`;

// ---- The skeleton -----------------------------------------------------------------------------------------------------------
export const boneVertex = head+`
layout(location=0) in vec3 at; layout(location=1) in vec3 off; layout(location=2) in vec3 n_; layout(location=3) in vec4 own; layout(location=4) in vec4 more; // see cathedral-near-shape.mjs
layout(location=5) in vec3 start; layout(location=6) in vec3 x_; layout(location=7) in vec3 y_; layout(location=8) in vec3 z_;
${camera}
uniform vec4 ball;
uniform vec3 bow; // how much an arch is drawn out along the ground, how much larger its ball is, and how many times as high it stands on it
uniform vec4 grows; // the size of an arch in the picture from which on it is drawn in the next fineness, three times, and what gives its size at the distance 1
uniform float slender; // how thick a bar is drawn, 1 for as thick as it is
uniform float thinnest; // no bar gets thinner than so many pixels. It covers less instead.
out vec3 place, n, onBar_, spot, skin; flat out vec4 metal, fate; out float covers, shaded; // SPOT is the place in the part's own frame, SKIN the place on its surface and how much light of the lamps falls there
const vec4 metals[7] = vec4[7](vec4(.040,.029,.022,.10),vec4(.062,.045,.034,.24),vec4(.62,.36,.135,.85),vec4(.86,.54,.23,1.),vec4(.30,.16,.06,2.),vec4(.016,.015,.017,.20),vec4(.038,.039,.046,.34));
float chance(float a, float b) { vec2 q = fract(vec2(a,b)*vec2(127.1,311.7)+vec2(.13,.71)); q += dot(q,q.yx+19.19); return fract((q.x+q.y)*q.x*7.3+q.y*3.1); }
void main() {
  mat3 lies = mat3(x_,y_,z_); vec3 a = at, o = off, m = n_;
  if (bow.y > 0.) { float t = atan(at.x,at.y), later = t*bow.x, r = 1.+bow.y+(length(at.xy)-1.)*bow.z, c = cos(t-later), s = sin(t-later); a.xy = r*vec2(sin(later),cos(later)); mat2 back = mat2(c,s,-s,c); o.xy = back*off.xy*bow.z; m.xy = back*n_.xy; }
  vec3 middle = start+lies*a;
  // Girders are the only parts that are stretched along x. Their upper bars bend with the ball.
  if (length(x_) < .9) { vec3 line = start+x_*at.x-ball.xyz; middle += normalize(line)*(ball.w-length(line))*clamp((at.z-${girderLow.toFixed(5)})/(${girderTop.toFixed(5)}-${girderLow.toFixed(5)}),0.,1.); }
  if (length(x_) < .9) o.x *= .29/length(x_); // what is thin along a girder stays thin
  float ahead = max(nearest,dot(middle-from,look[2])), foot = ahead*pixelAt, size = grows.w/ahead; int code = int(own.x+.5), kind = code/8;
  // What comes in with a fineness grows from nothing, and the sheet that stood for it goes.
  float grown = kind == 1 ? smoothstep(grows.x,grows.x*1.9,size) : kind == 2 ? smoothstep(grows.y,grows.y*1.6,size) : kind == 3 ? 1.-smoothstep(grows.x*1.2,grows.x*2.1,size) : kind == 4 ? smoothstep(grows.z,grows.z*1.4,size) : 1.;
  // No two arches are alike: what kind of piece this is, and what has become of it here.
  float piece = floor(more.x), seed = fract(dot(start+y_,vec3(12.9898,78.233,37.719))*4.3758), luck = piece > 0. ? chance(fract(more.x)*97.,seed*53.) : .5, other = piece > 0. ? chance(fract(more.x)*31.+7.,seed*71.) : .5;
  bool gone = piece == 1. ? luck < .022 : piece == 2. ? luck < .10 : piece == 4. ? luck > .07 : false; if (gone) grown = 0.;
  fate = vec4(piece == 1. ? other : .5,piece == 1. && luck > .955 ? 1. : 0.,piece == 3. && luck < .07 ? 0. : 1.,seed);
  bool faint = dot(off,off) == 0.; float shows = grown; if (faint && (gone || kind == 4)) grown = grown > .001 ? 1. : 0.; grown *= slender;
  float least = .5*thinnest*foot/own.y, wider = grown < .01 ? 0. : max(grown,least);
  covers = min(1.,grown/max(least,1e-6))*(faint ? min(1.,shows*1.5) : 1.); shaded = own.w; skin = vec3(more.zw,more.y); place = middle+lies*o*wider; spot = at+off; n = normalize(x_)*m.x+normalize(y_)*m.y+normalize(z_)*m.z; metal = metals[code%8]; onBar_ = vec3(at.x*length(x_)+at.z+at.y,own.z,own.y);
  gl_Position = put(place);
}`;
export const boneShader = head+`
in vec3 place, n, onBar_, spot, skin; flat in vec4 metal, fate; in float covers, shaded;
out vec4 color;
uniform float lamps; // how brightly the small lamps burn
uniform float ember, warmth, cool, within, ribs, glows; uniform vec3 warmWay; uniform mat3 look; uniform float alone;
const vec3 ribWays[6] = vec3[6](${ribWays.map(v => `vec3(${v.map(x => x.toFixed(6)).join(',')})`).join(',')}); // across the planes of the great circles
${surroundings}
uniform samplerCube bones;
uniform int kind; // 1 for a rib of the vault, 2 for a boss, 0 for all else
uniform int part; // 1 an arch, 2 a rose window, 3 a girder, 4 a hub, 5 a machine, 0 anything else
uniform float nearby; // 1 for the shapes of cathedral-near-shape.mjs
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
  // The glass of a lamp shines by itself, and that is all there is to it.
  if (polish > 1.5) { color = vec4(packed(vec3(3.6,1.9,.72)*lamps*fate.z*(.35+.65*abs(dot(ray,f)))+.004),max(covers,alone)); return; }
  // It was built over many generations. An arch has twelve lengths, each of its own time, girders differ from each other, and among the plates some have been changed since then.
  float length_ = part == 1 ? floor((atan(spot.x,spot.y)/.24178*.5+.5)*12.) : part == 2 ? floor(atan(spot.z,spot.x)*1.9099) : 0.; vec2 times = part > 0 && part < 4 ? vec2(hash(vec2(length_+3.,fate.w*91.)),hash(vec2(length_+17.,fate.w*53.))) : vec2(.5);
  base *= (.80+.40*times.x)*(1.+.70*(fate.x-.5)); base = mix(base,base.bgr,.10*times.y*step(polish,.5)); base = mix(base,vec3(.125,.083,.052),fate.y*.75); if (polish < .8) polish *= (.62+.76*times.y)*(1.+.9*(.5-fate.x))*(1.+.8*fate.y);
  // Edges are worn bright where something has rubbed on them, and dull in between.
  else if (nearby > .5) polish *= .50+.85*n2(vec2(skin.x*150.+fate.w*70.,skin.y*30.));
  // A bar is not a flat board: towards its sides it turns away a little, like a thing that was ground by hand. From close by one sees the brushing along it.
  // At the rim of a thin bar a pixel can lie a little outside of it, and there its numbers run on.
  vec3 onBar = vec3(onBar_.x,clamp(onBar_.y,-1.,1.),onBar_.z);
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
  float round_ = length(spot.xz); vec2 on_ = kind == 2 && round_ > .012 ? vec2(atan(spot.z,spot.x)*max(.016,floor(round_*200.)/200.),spot.y+round_) : kind == 1 ? vec2(atan(spot.x,spot.y)*.9,(.962-length(spot.xy))/(.045+.046*pow(min(1.,abs(atan(spot.x,spot.y))/.46),2.4))*.052+abs(spot.z)) : nearby > .5 ? skin.xy+fate.w*vec2(.7,.3) : vec2(onBar.x*(kind == 2 ? 1. : .5),onBar.y*min(onBar.z,.012));
  float tone, shine, line; vec2 leans; clad(on_,kind == 2 ? vec2(.0230,.0052) : kind == 1 ? vec2(.0300,.0064) : nearby > .5 ? vec2(.0052,.0021) : vec2(.0260,.0050),foot,tone,shine,line,leans);
  { vec3 one = normalize(cross(f,abs(f.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))); f = normalize(f+leans.x*one+leans.y*cross(one,f)); r = reflect(ray,f); d = dot(f,-up); }
  shine = clamp(shine,.15,1.9)*(1.-.8*line); base *= max(.3,tone)*(1.-.85*line); base *= 1.+(kind > 0 ? .10 : .22)*close*brushed; polish *= 1.+.4*close*brushed;
  float large = kind > 0 ? 1. : 0.;
  // On the calm dark faces of the vault runs tracery, inlaid in gold.
  float gold_ = 0.; if (kind > 0 && metal.r < .05 && foot < (kind == 2 ? .0056 : .0029)) {
    float bay = kind == 2 ? .0218 : .0112, spring = kind == 2 ? .85 : .78; vec2 p = kind == 2 ? vec2(atan(spot.z,spot.x)/6.2831853*24.,(spot.y-.8905)/bay) : vec2(on_.x/bay,(.0448-on_.y)/bay);
    float away = tracery(p,spring)*bay, thick = kind == 2 ? .00026 : .00015, wide = max(thick,.8*foot), much = min(1.,thick/wide*1.15)*smoothstep(.26,.07,foot/bay); if (kind == 2 && round_ < .078) much = 0.;
    gold_ = much*smoothstep(wide*1.35,wide*.65,away); float shade_ = much*smoothstep(wide*4.5,wide*1.2,away)*(1.-gold_);
    base = mix(base*(1.-.7*shade_),vec3(.80,.50,.20)*tone,gold_); polish = mix(polish*(1.-.6*shade_),1.05,gold_);
    // The gold is a rounded wire that stands out a little: one flank catches the light and the other lies in the shade. On its very crest four neighbouring pixels cannot tell which way it falls.
    if (much > 0.) { vec3 px = dFdx(place), py = dFdy(place), rises = cross(py,f)*dFdx(away)+cross(f,px)*dFdy(away); float steep = dot(rises,rises); if (steep > 0.) { rises *= inversesqrt(steep)*sign(dot(px,cross(py,f))); f = normalize(f+rises*(1.1*gold_*clamp(away/wide,0.,1.)-.35*shade_)*smoothstep(.9,.35,foot/thick)*smoothstep(.7,1.7,away/foot)); r = reflect(ray,f); d = dot(f,-up); } } shine = mix(shine,max(shine,.8),gold_);
  }
  // Bronze, not wood: its own colour is quiet, and what one sees of it is mostly what it mirrors. Its edges are worn bright, never evenly.
  base = mix(vec3(dot(base,vec3(.35,.5,.15))),base,mix(1.,.80,large))*mix(1.,.80,large); float glint = kind > 0 ? smoothstep(.80,.97,abs(onBar.y))*smoothstep(.55,1.35,shine)*smoothstep(.0011,.0003,foot) : 0.;
  // Where bars meet, they keep the light from each other.
  float clear_ = 1.-shaded, stepsBack = 1.;
  // The star is wide, so its light reaches around the edges. What stands outside gets what the mirrors let through.
  float lets = mix(opened,1.,within*smoothstep(1.02,1.,R)), wraps = pow(max(0.,(d+.35)/1.35),2.2);
  // Girders stand between the star and what lies over them. The star is wide, so their shadows are soft.
  if (R > 1.0075 && ball.w < 1.001 && opened > 0.) lets *= 1.-.72*textureLod(bones,up,log2(max(bonesFine*max(.6*(R-1.),foot),1.))).r;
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
    float c_ = dot(place,place)-b*b; vec3 there = place+r*(-b+sqrt(max(0.,1.-c_))); vec4 far_ = textureLod(bones,there,log2(bonesFine*(.012+.020*clamp(1.6-shine,0.,1.5)+foot))); float edge_ = .35+.65*pow(1.-abs(dot(ray,f)),3.);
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
  else if (part > 0) {
    // On broad faces it glows in the grooves and between the ribs, and here and there not at all.
    float seen_ = smoothstep(.0034,.0011,foot), turns = atan(spot.z,spot.x); vec2 q = part == 4 ? vec2(turns*4.,round_*900.) : skin.xy*vec2(170.,420.)+fate.w*37.; float lies = n2(q*.55+5.)*.6+n2(q*1.7+11.)*.4;
    embers = mix(.50,(.10+1.9*lies*lies)*(part == 4 ? (.45+.55*smoothstep(-.3,.5,sin(round_*2100.)))*(.55+.45*smoothstep(-.75,-.1,cos(turns*12.))) : 1.),seen_);
  }
  rgb += vec3(1.15,.085,.010)*glows*hot*mix(.62,1.,opened)*mix(.30,1.,smoothstep(.1,1.2,far))*stepsBack*embers*(.55+4.*base.r+2.6*veins)+vec3(1.7,.165,.018)*embers*ember*rests*pow(max(0.,d),2.)*(.03+base*.8);
  // What the small lamps shine on.
  rgb += skin.z*nearby*(metal.rgb*2.2+.014)*vec3(1.9,1.02,.40)*lamps*(1.-.6*line)*tone;
  color = vec4(packed(rgb),max(covers,alone));
}`;
/** The skeleton for the cube `bones`: how bright it is, and that it is there. */
export const boneMapShader = head+`
in vec3 place, n, onBar_; flat in vec4 metal; in float covers, shaded; out vec4 color;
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
    // Its edge is no line. What stands on it has a pass of its own.
    rgb += ahead*corona*(outside ? smoothstep(1.,.80,off) : 1.)*(vec3(3.6,1.1,.15)*exp(-k*48.)+vec3(.45,.125,.016)*exp(-k*8.)*(.35+1.3*rays)+vec3(.12,.036,.007)*exp(-k*1.5)*(.15+1.7*rays*rays));
    if (outside) { float q = max(0.,off-1.); rgb += ahead*halo*opened*exp(-max(0.,1.-off)*14.)*(vec3(.40,.14,.026)*exp(-q*22.)+vec3(.14,.047,.010)*exp(-q*5.)*(.3+1.6*rays*rays)); }
  }
  float there = alone > .5 ? smoothstep(1.,.99,off) : 1.;
  color = vec4(packed(rgb)*there,there);
}`;
/** The fringe of the star, on a ring around its edge as we see it, so that it stands before all that is beyond the star. */
export const fringeVertex = head+`
${camera}
out vec3 p;
void main() {
  float a = float(gl_VertexID>>1)/96.*6.2831853, far = length(from), c = min(.999,${S}/far), r = (gl_VertexID&1) == 0 ? .985 : 1.17; vec3 out_ = from/far, one = normalize(cross(out_,vec3(.31,.90,.22))), two = cross(out_,one);
  p = out_*${S}*c+(one*cos(a)+two*sin(a))*${S}*sqrt(1.-c*c)*r; gl_Position = put(p);
}`;
export const fringeShader = head+`
in vec3 p; out vec4 color; uniform vec3 fromEye; uniform float pixelAt, glows, seconds, starGain;
${packing}
${solidNoise}
${spicules}
void main() {
  vec3 ray = normalize(p-fromEye), near_ = fromEye-ray*dot(fromEye,ray); float off = length(near_), k = max(0.,off/${S}-1.); vec3 e = near_/off;
  color = vec4(packed(fringeAt(e,cross(e,ray),k,pixelAt*abs(dot(fromEye,ray))/${S})*glows*smoothstep(.02,.3,starGain)*smoothstep(.165,.10,k)*smoothstep(.0,.3,length(fromEye)-${S})),0.);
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
/** How an amount of light looks in the finished picture. */
const developing = `
vec3 developed(vec3 c) {
  // Hot gold: from deep orange over gold to a warm white, never olive. What glows red stays red.
  float h = max(c.r,1.15*c.g), warm = smoothstep(1.35,2.6,c.r/max(c.b,1e-4))*smoothstep(.13,.32,c.g/max(c.r,1e-4)); c = mix(c,h*mix(vec3(1.,.40,.055),vec3(1.,.80,.46),smoothstep(.7,7.,h)),.60*warm*smoothstep(.25,1.2,h));
  c = 1.-exp(-1.15*c); c = mix(c,c*c*(3.-2.*c),.35);
  return c;
}`;
export const filmShader = head+`
in vec2 uv; out vec4 color; uniform sampler2D scene, glow; uniform float glowing, exposure, vignette, alone;
${packing}
${developing}
float grain(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main() {
  vec4 seen = texelFetch(scene,ivec2(gl_FragCoord.xy),0); float covers = alone > .5 ? seen.a : 1.; if (covers <= 0.) { color = vec4(0.); return; }
  vec3 c = unpacked(seen.rgb/covers), g = .40*textureLod(glow,uv,0.).rgb+.26*textureLod(glow,uv,1.).rgb+.17*textureLod(glow,uv,2.).rgb+.10*textureLod(glow,uv,3.).rgb+.07*textureLod(glow,uv,4.).rgb;
  c = (c+g*glowing)*exposure;
  c = developed(c);
  vec2 v = uv-.5; color = vec4(c*(1.-vignette*dot(v,v))+(grain(gl_FragCoord.xy)-.5)/255.,1.)*covers;
}`;
/**
 * Lays the living face of the star on a finished picture of the ball in which it is even. So the ball needs to be drawn anew only when its mirrors
 * move. The brighter a place is there, the more of the star one sees in it, between the girders and mirrors before it.
 */
export const faceShader = head+`
in vec2 uv; out vec4 color;
uniform sampler2D ball; uniform mat3 look; uniform vec4 lens; uniform vec3 fromEye; uniform float pixelAt, exposure;
${livingFire}
${developing}
void main() {
  color = texelFetch(ball,ivec2(gl_FragCoord.xy),0);
  vec3 ray = normalize(look*vec3((uv*2.-1.)*vec2(800.,lens.y)-lens.zw,lens.x)); float b = dot(fromEye,ray), c = dot(fromEye,fromEye)-b*b;
  if (c < ${S}*${S} && color.a > 0.) {
    float far = -b-sqrt(${S}*${S}-c), level; vec3 m = (fromEye+ray*far)/${S}; level = max(0.,-dot(m,ray));
    float lod = log2(far*pixelAt/${S}*heatFine/sqrt(max(level,.08))); const vec3 seen = vec3(.3,.6,.1);
    vec3 even = developed(fireOf(m,level,lod,0.)*exposure), lives = developed(fireOf(m,level,lod,1.)*exposure); float bright = dot(even,seen);
    if (bright > .03) color.rgb = max(vec3(0.),color.rgb+clamp((dot(color.rgb,seen)/bright-.16)/.78,0.,1.)*(lives-even));
  }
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

import { brush, fromElsewhere, inSteps, pastDeck, plate, room, roomMasks, target, throughCut } from './bridge-room.mjs';
import { createDarkBridge } from './night-watch.mjs';

// The main screen of the ship: a wide, slightly curved display that hangs before the window of the bridge, and
// the light that its picture throws into the dark hall. The hall itself is the one by night from night-watch.mjs.

/** The display in two sizes: as it always hangs there, and grown until it fills the window. */
const sizes = { usual:{ halfWide:1.90, lower:-.115, upper:1.715, corner:.11 }, grown:{ halfWide:2.55, lower:-.225, upper:1.70, corner:.44 } };
const glsl = v => v.toFixed(4);
const display = ({ halfWide, lower, upper, corner }) => `
// ---- the display in depth: part of a round wall around us, in the units of the room, y up from the eye
const float middleAt = 8.8, bend = 5.33, halfWide = ${glsl(halfWide)}, lower = ${glsl(lower)}, upper = ${glsl(upper)}, corner = ${glsl(corner)}, rimWide = .066;
const float halfHigh = .5*(upper-lower), high = .5*(upper+lower);
// Where the picture lies in the glass. Beside and below it the scales have their place.
const vec4 shows = vec4(.115-halfWide,lower+.063,halfWide-.115,upper-.025);
// Where the view through a place of the painting meets the display: along it, up, and how far away.
vec3 onDisplay(vec2 p) {
  vec2 v = vec2(p.x-eye.x,eye.y-p.y)/lens;
  float d = middleAt-bend, k = 1.+v.x*v.x, t = (d+sqrt(max(0.,d*d-k*(d*d-bend*bend))))/k;
  return vec3(bend*asin(clamp(t*v.x/bend,-1.,1.)),t*v.y,t);
}
vec3 inRoom(vec2 at) { float turn = at.x/bend; return vec3(bend*sin(turn),at.y,middleAt-bend*(1.-cos(turn))); }
vec2 seenAt(vec3 q) { return vec2(eye.x+lens*q.x/q.z,eye.y-lens*q.y/q.z); }
// The picture keeps its shape, so a little of it is cut off above and below. PART of it is shown: its left edge, its middle height, its width.
uniform vec3 part;
vec2 inPicture(vec2 at) {
  vec2 st = (at-shows.xy)/(shows.zw-shows.xy);
  float kept = (shows.w-shows.y)/(shows.z-shows.x)*16./9.;
  return vec2(part.x+st.x*part.z,part.y+(st.y-.5)*kept*part.z);
}
`;

// How much of the light of each part of the display reaches what lies flat: four parts side by side, ROW 0 below and 1 above.
// ROW 2: how free the way is from the polish to the mirrored picture.
const shineShader = size => `${room}
${display(size)}
uniform sampler2D areas;
uniform sampler2D ground;
uniform float row;
${pastDeck}
float freeWay(vec2 p,vec3 from,float height,vec3 to) {
  vec3 d = to-from;
  float free = pastDeck(p,from.z,height,vec2(d.x/d.z,1.),lens*d.y/d.z);
  if (from.z < seatAt) free *= 1.-textureLod(areas,toUV(seenAt(from+d*(seatAt-from.z)/d.z)),1.).b;
  if (from.z < sheSits) free *= 1.-textureLod(ground,toUV(seenAt(from+d*(sheSits-from.z)/d.z)),1.).g;
  return free;
}
void main() {
  vec2 p = onPlate(), here = flatAt(p,texture(ground,uv).r);
  float height = here.x*(p.y-eye.y);
  vec3 from = vec3((p.x-eye.x)*here.x/lens,-height/lens,here.x);
  vec4 sum = vec4(0.);
  if (here.y > 0. && row < 1.5) for (int i = 0; i < 4; i++) {
    // Each part in nine places, so that its shadows are soft.
    for (int k = 0; k < 9; k++) {
      vec2 at = vec2((float(i)+(float(k%3)+.5)/3.)/4.,(row+(float(k/3)+.5)/3.)/2.);
      vec3 to = inRoom(mix(shows.xy,shows.zw,at)), d = to-from;
      float r2 = dot(d,d), turn = mix(shows.x,shows.z,at.x)/bend;
      float leaves = max(0.,dot(d,vec3(sin(turn),0.,cos(turn)))), lands = max(0.,d.y);
      sum[i] += freeWay(p,from,height,to)*leaves*lands/(r2*r2)/9.;
    }
  }
  if (here.y > 0. && row > 1.5) for (int k = 0; k < 9; k++) {
    float along = onDisplay(vec2(p.x,eye.y)).x+.10*(float(k%3)-1.);
    sum += freeWay(p,from,height,inRoom(vec2(clamp(along,shows.x,shows.z),.1+.3*float(k/3))))/9.;
  }
  color = sqrt(clamp(sum*(row < 1.5 ? 9. : 1.),0.,1.))+dither();
}`;

// The picture as the display shows it, for its light on the room: with all smaller sizes.
const takeShader = `${room}
uniform sampler2D picture;
void main() { color = vec4(texture(picture,uv).rgb,1.); }`;

// What the display is made of.
const panel = size => `${room}
${display(size)}
uniform sampler2D picture;
uniform sampler2D small;
uniform float seconds;
uniform float pixel;
uniform float glow;
uniform float exposure;
vec3 linear(vec3 c) { return pow(max(c,0.),vec3(2.2)); }
vec3 display_(vec3 c) { return pow(max(c,0.),vec3(1./2.2)); }
float brightness(vec3 c) { return dot(c,vec3(.22,.70,.08)); }
// The light of the picture around a place of the display.
vec3 light(vec2 at,float blur) { return linear(textureLod(small,clamp(inPicture(at),vec2(.03),vec2(.97)),blur).rgb); }
// A line of a width, as sharp as the pixels are. ONE is a pixel in units of the display.
float stroke(float d,float wide,float one) { return smoothstep(.5*wide+.6*one,.5*wide-.6*one,abs(d))*min(1.,wide/one+.15); }

// The fine scales in the glass, and what moves on them.
vec3 scales(vec2 at,float one) {
  const vec3 blue = vec3(.10,.52,.86);
  float sum = 0.;
  // Beside the picture, left and right.
  float side = sign(at.x), x = abs(at.x)-halfWide+.097, y = at.y-high;
  if (x > 0. && x < .085 && abs(y) < .80) {
    float n = floor(y/.032+.5), long_ = mod(abs(n),5.) < .5 ? .040 : .020;
    sum += .55*stroke(y-n*.032,.0035,one)*smoothstep(long_+one,long_-one,x);
    sum += .35*stroke(x,.003,one);
    // A second, coarser one, and between them the needle.
    float m = floor(y/.16+.5);
    sum += .30*stroke(y-m*.16,.003,one)*step(.060,x)*step(x,.082);
    float level = side > 0. ? .31+.05*sin(.41*seconds)+.02*sin(1.3*seconds) : -.18+.09*sin(.23*seconds+1.);
    sum += 1.5*smoothstep(one,-one,abs(y-level)-.45*(x-.044))*step(.044,x)*step(x,.066);
    sum += .16*step(.070,x)*step(x,.078)*step(y,level)*step(-.80,y);
  }
  // Below the picture.
  y = at.y-lower-.012;
  if (y > 0. && y < .044 && abs(at.x) < halfWide-.20) {
    float n = floor(at.x/.034+.5), long_ = mod(abs(n),10.) < .5 ? .026 : mod(abs(n),5.) < .5 ? .018 : .010;
    float ends = smoothstep(halfWide-.20,halfWide-.45,abs(at.x));
    sum += ends*(.50*stroke(at.x-n*.034,.0035,one)*smoothstep(long_+one,long_-one,y)+.30*stroke(y,.003,one));
    float runs = 1.2*sin(.11*seconds+.6);
    sum += 1.4*smoothstep(one,-one,abs(at.x-runs)-.5*(y-.028))*step(.028,y)*step(y,.042);
  }
  return blue*sum;
}

// How far outside the glass, negative inside. The corners are cut.
float beyond(vec2 at) {
  vec2 q = abs(at-vec2(0.,high))-vec2(halfWide,halfHigh);
  return max(max(q.x,q.y),(q.x+q.y+corner)*.7071);
}

// The frame: a lip of gold inside, a channel of dark brushed steel, a gold edge outside.
vec3 frame(vec2 p,vec2 at,float out_,float one) {
  vec2 q = abs(at-vec2(0.,high))-vec2(halfWide,halfHigh);
  bool upright = q.x > q.y;
  float run = upright ? at.y-high : at.x, across = out_/rimWide;
  // Brushed along the frame, with wear.
  float brushed = cloud(vec2(run*9.,out_*900.))*.6+cloud(vec2(run*31.,out_*1700.)+7.)*.4, worn = cloud(at*vec2(7.,9.)+3.)*.6+cloud(at*31.)*.4;
  vec3 near = 2.6*light(at,4.5), wide = 2.6*light(at,6.5);
  // Above and below the frame turns another side to the lamps of the hall than left and right.
  vec3 steel = vec3(.0065,.0085,.011)*(.45+1.1*brushed)*(at.y > high ? .8 : 1.15);
  steel += (.030*near+.018*wide)*(.3+brushed)*exp(-2.2*across);
  // A long soft light in the bend of the channel.
  steel += vec3(.016,.020,.026)*exp(-pow((across-.40)/.10,2.))*(.35+.9*cloud(vec2(run*1.7,2.)))*(.5+brushed);
  vec3 rgb = steel;
  // The hall is not evenly dark: her console shines on the lower left, and towards the middle of the top it gets lost.
  rgb *= .55+.9*cloud(vec2(run*.9+4.,upright ? 3. : 8.));
  rgb += vec3(.0010,.020,.030)*exp(-length((p-vec2(300.,590.))/vec2(150.,110.)))*(.4+brushed);
  // Its pieces, and the screws beside each joint.
  float piece = upright ? .455 : .475, n = floor(run/piece+.5), joint = run-n*piece;
  float channel = step(.17,across)*step(across,.80);
  rgb *= 1.-.85*channel*stroke(joint,.0045,one);
  rgb += channel*vec3(.012,.015,.018)*stroke(joint-.0050,.0025,one);
  vec2 screw = vec2(abs(joint)-.026,out_-.033);
  float r = length(screw)/.0068;
  rgb = mix(rgb,vec3(.0035,.0045,.006)+vec3(.05,.045,.035)*smoothstep(.2,1.,dot(screw,vec2(-.4,.9))/.0068),smoothstep(1.+one/.0068,1.-one/.0068,r));
  // Between the joints a rib is milled into it.
  rgb *= 1.-.55*channel*stroke(across-.62,.05,one/rimWide)*smoothstep(.05,.08,abs(joint));
  // Gold. Inside it takes the light of the picture, outside that of the star behind it.
  const vec3 brass = vec3(1.,.56,.20);
  float lip = smoothstep(.185+one/rimWide,.185-one/rimWide,across), edge = smoothstep(.80-one/rimWide,.80+one/rimWide,across);
  float inside = exp(-pow((across-.09)/.05,2.)), outside = exp(-pow((across-.90)/.045,2.));
  rgb = mix(rgb,brass*(vec3(.006)+(.10*near+.05*wide)*(.5+inside*3.2))*(.6+.7*worn),lip);
  float star_ = exp(-length(p-vec2(1068.,204.))/620.);
  rgb = mix(rgb,brass*(.010+.012*brushed+(.075+.60*star_*star_)*outside*(.35+worn)),edge);
  // Small lamps where the instruments sit.
  if (!upright && at.y < high) for (int i = 0; i < 3; i++) {
    float d = length(vec2(abs(at.x)-1.18-.042*float(i),out_-.033));
    float on = i == 1 ? .55+.45*sin(1.7*seconds) : 1.;
    rgb += (i == 2 ? vec3(1.,.42,.08) : vec3(.10,.62,1.))*on*(.55*smoothstep(.0062+one,.0062-one,d)+.05*exp(-d/.012));
  }
  return rgb;
}

// The display over RGB, the hall behind it, at a place P of the painting. PRESENT is how much of it nothing hides. PLAINLY is how far it shows
// the picture as it is, without its glass, and FLAT_ how far the picture lies in a plane, where the view meets it at LEVEL.
vec3 withDisplay(vec3 rgb,vec2 p,vec3 hit,float one,float out_,float glass,float present,float plainly,float flat_,vec2 level) {
  float solidFrame = smoothstep(rimWide+one,rimWide-one,out_);
  // Two arms hold it from above.
  float arm = abs(abs(hit.x)-1.02)-.030, hangs = smoothstep(one,-one,arm)*step(high,hit.y)*(1.-solidFrame)*glass;
  rgb = mix(rgb,vec3(.0045,.006,.008)*(1.+2.*exp(-pow((arm+.045)/.008,2.)))+vec3(.09,.045,.014)*exp(-pow((out_-rimWide-.020)/.006,2.)),hangs);
  if (solidFrame*present > 0.) {
    vec3 panel = frame(p,hit.xy,max(0.,out_),one);
    if (out_ < 2.*one) {
      vec2 st = inPicture(mix(hit.xy,level,flat_));
      vec4 edge = vec4(hit.xy-shows.xy,shows.zw-hit.xy);
      float inside = min(min(edge.x,edge.y),min(edge.z,edge.w)), lit = smoothstep(-one,one,inside);
      vec3 image = linear(texture(picture,st).rgb);
      // It is a little brighter where it looks straight at us, and its black is not quite black.
      image = 1.-exp(-image*exposure*mix(1.75,2.5,glow)*(1.-.34*pow(abs(hit.x)/halfWide,2.5)-.12*pow(abs(hit.y-high)/halfHigh,3.)));
      image = mix(image+vec3(.0004,.0007,.0011),linear(texture(picture,st).rgb),plainly);
      // The glass lies before the picture: its edge throws a shadow on it.
      float sunk = 1.-(1.-plainly)*(.55*exp(-max(0.,inside)/.016)+.30*exp(-max(0.,shows.w-hit.y)/.035));
      vec3 pane = mix(vec3(.0012,.0018,.0027)+.012*light(hit.xy,5.),image*sunk,lit);
      pane += vec3(.004,.010,.016)*stroke(inside+.006,.004,one);
      pane += scales(hit.xy,one)*(.16+.05*glow);
      pane = mix(pane,image,plainly);
      // What the pane mirrors of the hall behind us: the platform's gold low down, one long soft light, and her screen.
      vec3 reflected = vec3(0.);
      float slant = hit.x*.62+hit.y;
      reflected += vec3(.0040,.0052,.0068)*(exp(-pow((slant+.55)/.16,2.))+.55*exp(-pow((slant+.20)/.05,2.)))*smoothstep(lower,upper,hit.y);
      reflected += vec3(.0058,.0030,.0010)*exp(-pow((hit.y-lower)/.20,2.)-pow((hit.x-.25)/.9,2.));
      reflected += vec3(.0004,.0040,.0058)*exp(-pow((hit.x+1.42)/.17,2.)-pow((hit.y-.18)/.10,2.));
      pane += reflected*(1.-plainly);
      // The cut edge of the glass carries light.
      pane += (vec3(.010,.020,.028)+.22*light(hit.xy,5.))*exp(-pow((out_+.007)/.0035,2.));
      panel = mix(pane,panel,smoothstep(-one,one,out_));
    }
    rgb = mix(rgb,panel,solidFrame*present);
  }
  return rgb;
}
`;

const scene = size => `${panel(size)}
uniform sampler2D night;
uniform sampler2D deck;
uniform sampler2D areas;
uniform sampler2D ground;
uniform sampler2D below;
uniform sampler2D above;
uniform sampler2D way;
uniform vec3 tint;
uniform float left;
uniform float bare;
float paintedAt(vec2 p) { return brightness(linear(texture(deck,toUV(p)).rgb)); }
void main() {
  vec2 p = onPlate();
  vec3 rgb = linear(texture(night,uv).rgb), painted = linear(cleanDeck(deck,p));
  float blur = max(0.,log2(pixel))+.35;
  vec3 area = textureLod(areas,uv,blur).rgb;
  float glass = area.r, chair = area.b*(1.-glass);
  vec2 stand = textureLod(ground,uv,blur).rg, here = flatAt(p,stand.r);
  float she = stand.g;
  here.y *= (1.-glass)*(1.-chair)*(1.-she);
  vec3 hit = onDisplay(p);
  float one = hit.z/lens*pixel, out_ = beyond(hit.xy), gain = mix(1.5,3.4,glow);
  vec3 whole = light(vec2(0.,high),8.);

  // Nobody sits at the lit console any more: its screen and keys as by day, and an even gleam on the floor before it.
  if (left > 0.) {
    float gone = smoothstep(1.,.72,length((p-vec2(262.,668.))/vec2(100.,122.)));
    vec3 desk = painted*vec3(.05,.34,.44)*smoothstep(700.,590.,p.y)+painted*.016;
    rgb = mix(rgb,desk,left*gone);
    float gleam = smoothstep(1.,.6,length((p-vec2(258.,872.))/vec2(72.,92.)));
    rgb = mix(rgb,linear(textureLod(night,uv+vec2(-.030,0.),3.).rgb)*(.75+3.*min(painted.r,painted.b)),left*gleam);
    she *= 1.-left; here.y = max(here.y,left*stand.g*step(750.,p.y));
  }

  // ---- the window goes dark like tinted glass, so that the picture is all one looks at
  float veil = exp(-max(0.,out_)/.35);
  rgb = mix(rgb,rgb*vec3(.40,.50,.62)*(1.-.45*veil)+whole*gain*vec3(.8,1.,1.2)*.022*veil,glass);

  // ---- its light in the hall
  float plain = min(painted.r,painted.b), lamp = smoothstep(.16,.50,painted.r)*smoothstep(.10,.32,painted.r-painted.b), strip = smoothstep(.55,.95,painted.r);
  vec3 add = vec3(0.);
  if (here.y > 0.) {
    // What falls on the steps was worked out in pixels of the painting. Four places of it leave no stairs at their edges.
    vec2 half_ = .5/plate;
    vec4 low = vec4(0.), top = vec4(0.);
    for (int i = 0; i < 4; i++) { vec2 st = uv+half_*(vec2(i&1,i>>1)*2.-1.); low += .25*texture(below,st); top += .25*texture(above,st); }
    low *= low; top *= top;
    vec3 falls = vec3(0.);
    for (int i = 0; i < 4; i++) {
      float x = mix(shows.x,shows.z,(float(i)+.5)/4.);
      falls += low[i]*light(vec2(x,mix(shows.y,shows.w,.25)),7.)+top[i]*light(vec2(x,mix(shows.y,shows.w,.75)),7.);
    }
    float steel = (.10+7.*plain+.42*painted.r/(1.+3.*painted.r))*(1.-.5*strip);
    add += here.y*falls*steel*.62;
    // The polish shows the picture itself, turned over. Many feet have made it rough, so it is drawn out towards us.
    float height = here.x*(p.y-eye.y)/lens, turned = hit.z*(p.y-eye.y)/lens-2.*height;
    float rough = cloud(p*vec2(.030,.11))*.6+cloud(p*vec2(.09,.31))*.4, free = texture(way,uv).r;
    float along = hit.x+.030*(rough-.5);
    vec3 mirrored = vec3(0.);
    for (int i = 0; i < 7; i++) {
      float y = mix(shows.y,shows.w,(float(i)+.5)/7.), d = (y-turned)/.62;
      mirrored += exp(-d*d)*light(vec2(along,y),4.1);
    }
    float sides = smoothstep(shows.z+.10,shows.z-.16,abs(hit.x));
    add += here.y*mirrored*(shows.w-shows.y)/7./(.62*1.772)*free*free*sides*(.35+.75*rough)*(.24+5.5*plain+.10*smoothstep(.02,.3,painted.r))*(1.-.5*strip)*1.45;
  }
  // The consoles at the sides stand nearer than the display and look towards it. Those below it stand behind it and get next to nothing.
  float far = wall(p.x);
  vec3 place = vec3((p.x-eye.x)*far/lens,(eye.y-p.y)*far/lens,far), nearest = inRoom(vec2(clamp(place.x,shows.x,shows.z),clamp(place.y,shows.y,shows.w)));
  vec3 off = nearest-place;
  vec2 toScreen = normalize(seenAt(inRoom(vec2(0.,.55)))-p);
  float sharp = max(0.,paintedAt(p)-paintedAt(p+toScreen*2.4))+.5*max(0.,paintedAt(p)-paintedAt(p-vec2(0.,2.6)));
  float solid = (1.-glass)*(1.-here.y)*(1.-she)*(1.-chair), faces = smoothstep(-.7,.9,off.z)/(1.+1.4*dot(off,off));
  vec3 beside = light(vec2(clamp(place.x,shows.x,shows.z),.5),6.5);
  add += solid*(1.-.9*lamp)*(1.-.85*smoothstep(.02,.12,painted.b-painted.r))*beside*(plain*2.6+max(0.,sharp-.006)*6.)*(faces+.03);

  // The chair is black before the picture. Light creeps round its edge, and round her shoulder.
  float cover = area.b*(1.-glass), round = textureLod(areas,uv,2.).b;
  rgb *= 1.-.55*chair;
  vec2 up = normalize(vec2(eye.x+.35*(p.x-eye.x),330.)-p);
  float turns = smoothstep(.85,.10,textureLod(areas,toUV(p+up*2.6),1.2).b);
  add += cover*turns*light(hit.xy,5.)*.95*smoothstep(790.,600.,p.y)*(.6+.8*cloud(p*.21));
  add += she*smoothstep(.75,.1,textureLod(ground,toUV(p+vec2(2.2,-1.)),1.).g)*light(vec2(shows.x+.3,.5),6.)*.45*smoothstep(700.,650.,p.y);
  // Against the gold of the star on the platform this light is cool.
  rgb += add*gain*tint;

  // ---- the display, with the chair before it
  if (bare < .5) rgb = withDisplay(rgb,p,hit,one,out_,glass,(1.-chair)*step(p.y,597.)*glass,0.,0.,hit.xy);
  color = vec4(display_(clamp(rgb,0.,1.))+dither(),1.);
}`;

// The same from a place AT in the room, on the way from the painter's eye over the chair to the display. The hall is its picture without the display.
const flightShader = size => `${panel(size)}
${fromElsewhere}
uniform float plainly;
uniform float level;
void main() {
  vec2 p = onPlate();
  vec3 v = wayTo(p), rgb = hallAt(meets(v,p));
  // Where the view meets the display, and the plane in the middle of it.
  float d = at.z-middleAt+bend, a = dot(v.xz,v.xz), b = dot(vec2(at.x,d),v.xz);
  float t2 = (-b+sqrt(max(0.,b*b-a*(at.x*at.x+d*d-bend*bend))))/a;
  vec3 on = at+v*t2, hit = vec3(bend*asin(clamp(on.x/bend,-1.,1.)),on.y,t2);
  vec2 back = seenAt(on);
  rgb = withDisplay(rgb,back,hit,t2/lens*pixel,beyond(hit.xy),textureLod(areas,toUV(back),1.).g,1.,plainly,level,(at+v*(middleAt-at.z)).xy);
  rgb = withChair(rgb,v);
  color = vec4(display_(clamp(rgb,0.,1.))+dither(),1.);
}`;

/**
 * A flight towards the usual display until a part of its picture fills the sheet. FRAMED is that part: left, top and width in a picture of 1600 by 900, and WAY how
 * far we have come, 0 to 1. AT is where we are in the room, SEEN the part of the picture that we still see, given like FRAMED.
 */
export function flightInto(framed, way) {
  const { halfWide, lower, upper } = sizes.usual, middleAt = 8.8, lens = 2283, eye = [836, 515], wide = 2*halfWide-.23, from = lower+.063, high = upper-.025-from, kept = high/wide*16/9;
  const toRoom = ([left, top]) => [(left/1600-.5)*wide, from+high*((.5-top/900)/kept+.5)], toPicture = ([x, y]) => [1600*(x/wide+.5), 900*(.5-((y-from)/high-.5)*kept)];
  const last = framed[2]/1600*wide*lens/plate[0], away = middleAt*(last/middleAt)**way, share = (middleAt-away)/(middleAt-last), corner = toRoom(framed);
  const at = [(corner[0]+last*eye[0]/lens)*share, (corner[1]-last*eye[1]/lens)*share, middleAt-away];
  const size = Math.min(1600, away*plate[0]/lens/wide*1600), [left, top] = toPicture([at[0]-away*eye[0]/lens, at[1]+away*eye[1]/lens]), within = (v, most) => Math.min(most, Math.max(0, v));
  return { at, seen:[within(left, 1600-size), within(top, 900-size*9/16), size] };
}

/** The bridge behind the Captain's chair, with a picture on the main screen before the window. */
export function createMainScreen(gl, compile, { size = 'usual' } = {}) {
  const paint = brush(gl, compile, scene(sizes[size])), throwLight = brush(gl, compile, shineShader(sizes[size])), take = brush(gl, compile, takeShader), fly = size === 'usual' && brush(gl, compile, flightShader(sizes[size])), byNight = createDarkBridge(gl, compile);
  const shine = [0, 1, 2].map(() => target(gl, ...plate)), small = target(gl, 1024, 576, true);
  let masks, night, hall, wideNow = 0;
  function *prepare() {
    masks = roomMasks(gl, 1);
    for (const [row, one] of shine.entries()) { yield; one.fill(() => throwLight.stroke({ ...masks, row })); }
  }
  const own = inSteps([paint, throwLight, take, ...fly ? [fly] : []], prepare());
  return {
    pictures: byNight.pictures,
    advance:textures => byNight.advance(textures) && own(),
    /** FILM is the engine's picture of the bridge, PICTURE what the screen shows, 16 to 9. GLOW is how bright that picture shines
     *  into the hall, 0 to 1, over its own brightness, EXPOSURE how bright it is on the screen itself, and TINT the colour of that light. SHUT and STARLIGHT are those
     *  of the star, see night-watch.mjs, and LIGHT is the exposure of the hall and its window behind the screen.
     *  With LEFT 1 Sophia has left her console. PART of the picture fills the screen: its left edge, its middle height from
     *  below, its width, as shares. CUT is the part of the painting that fills the sheet: left, top, width, in its pixels. FLIGHT
     *  is a place before the usual display, `at` as flightInto gives it, with `plainly`, how far the display shows the picture as it is, and `level`, how far flat. */
    draw(seconds, textures, { film, picture, glow = 1, shut = 0, starlight, light = .25, tint = [.74, .95, 1.22], left = 0, exposure = 1, part = [0, .5, 1], cut = [0, 0, plate[0]], flight }) {
      const wide = gl.drawingBufferWidth;
      if (wide !== wideNow) { night?.release(); hall?.release(); hall = undefined; night = target(gl, wide, Math.round(wide*9/16), true); wideNow = wide; }
      night.fill(() => byNight.draw(seconds, textures, { film, starlight, light }));
      small.fill(() => take.stroke({ picture:{ image:picture } }));
      const shown = { picture:{ image:picture }, small, seconds, pixel:cut[2]/wide, glow, exposure, part };
      const paintIt = bare => throughCut(gl, cut, wide, apart => paint.stroke({ ...shown, apart, night, deck:{ image:textures.get('bridge') }, ...masks, below:shine[0], above:shine[1], way:shine[2], tint, left, bare }));
      if (!flight) return paintIt(0);
      hall ??= target(gl, wide, Math.round(wide*9/16));
      hall.fill(() => paintIt(1));
      fly.stroke({ ...shown, hall, areas:masks.areas, cut, ...flight });
    },
    release() { for (const one of [paint, throwLight, take, fly, byNight, ...shine, small, masks?.areas, masks?.ground, night, hall]) one?.release?.(); },
  };
}

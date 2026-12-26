import { glassOutline } from './bridge-glass.mjs';
import { brush, chairLine, fromElsewhere, inSteps, room, target, throughCut } from './bridge-room.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { surfaces } from './receiver-surfaces.mjs';

// Two paintings of the film by night: the Captain at his console, twelve light-years from
// home, and the dark bridge with one lit console. People and rooms stay as they are painted.
// Only the light changes, through masks that follow the painted shapes.

// Both paintings are this wide and high. All places below are pixels of them, y down.
const plate = [1672, 941];

const paint = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
const vec2 plate = vec2(${plate.map(v => v+'.').join(',')});
vec2 onPlate() { return vec2(uv.x,1.-uv.y)*plate; }
vec2 toUV(vec2 p) { return vec2(p.x,plate.y-p.y)/plate; }
// The paintings hold display values. Light adds up only when it is linear.
vec3 linear(vec3 c) { return pow(max(c,0.),vec3(2.2)); }
vec3 display(vec3 c) { return pow(max(c,0.),vec3(1./2.2)); }
float brightness(vec3 c) { return dot(c,vec3(.22,.70,.08)); }
float spot(vec2 q,vec2 size) { q /= size; return exp(-dot(q,q)); }
// Dark tones on a wide screen show steps without a trace of dither.
float dither() { return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; }
`;

// ---------------------------------------------------------------- tools

const softenShader = `${paint}
uniform sampler2D from;
uniform vec2 along;
uniform vec3 soft;
void main() {
  vec3 sum = vec3(0.), whole = vec3(0.);
  for (int i = -24; i <= 24; i++) {
    float x = float(i);
    // In units of each channel's own softness.
    vec3 weight = exp(-.5*(x*3./24.)*(x*3./24.)*vec3(1.));
    vec3 reach = x*3./24.*soft;
    sum += weight*vec3(texture(from,uv+along*reach.r).r,texture(from,uv+along*reach.g).g,texture(from,uv+along*reach.b).b);
    whole += weight;
  }
  color = vec4(sum/whole,1.);
}`;

/** Masks: one list of outlines for red, green and blue, each softened by so many pixels. A generator, so that it can be
 *  done in steps between other pictures; it returns the finished picture. */
function *masks(gl, soften, channels) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = plate;
  const pen = canvas.getContext('2d'), sharp = gl.createTexture();
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, ...plate);
  pen.globalCompositeOperation = 'lighter';
  for (const [i, { shapes }] of channels.entries()) {
    // All shapes of one channel as one, so that overlaps do not add up.
    const one = document.createElement('canvas');
    [one.width, one.height] = plate;
    const own = one.getContext('2d');
    own.fillStyle = own.strokeStyle = ['#f00', '#0f0', '#00f'][i];
    own.lineJoin = 'round';
    for (const { path, at = [0, 0], grown = 0 } of shapes) {
      own.setTransform(1, 0, 0, 1, ...at);
      own.fill(new Path2D(path));
      if (grown) { own.lineWidth = grown; own.stroke(new Path2D(path)); }
    }
    pen.drawImage(one, 0, 0);
    yield;
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, sharp);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  yield;
  const middle = target(gl, ...plate), done = target(gl, ...plate, true), soft = [0, 1, 2].map(i => channels[i]?.soft ?? 1);
  middle.fill(() => soften.stroke({ from:{ image:sharp }, along:[1/plate[0], 0], soft }));
  done.fill(() => soften.stroke({ from:middle, along:[0, 1/plate[1]], soft }));
  middle.release();
  gl.deleteTexture(sharp);
  return done;
}
const outline = points => 'M'+points.map(p => p.join(' ')).join('L')+'Z';
const smooth = (from, to, x) => { const u = Math.min(1, Math.max(0, (x-from)/(to-from))); return u*u*(3-2*u); };

// ---------------------------------------------------------------- the Captain at night

// The star that is the Sun. It stands where the opening had the sunrise.
const home = [420, 160];
// The world's edge lies this much lower than Earth's did, so that home stands clear of its
// air: a star on the edge itself would drown in the blue line.
const lowered = 25;

// The glass inside the painted frame. The lower part is `pane` of cabin-view.mjs, the upper
// one follows the struts under the ceiling. At the right it ends behind his hair.
const cabinGlass = [
  [185,146],[167,161],[133,206],[103,244],[78,278],[64,311],[57,344],[57,371],[100,378],[222,397],[300,406],[389,417],
  [435,421],[500,425],[567,429],[640,430],[700,433],[770,431],[785,417],[801,397],[821,379],[834,367],
  [847,348],[854,327],[861,308],[869,288],[877,268],[886,248],[891,237],[908,204],[926,168],[942,138],[946,122],
  [900,111],[860,101],[830,90],[800,80],[767,70],[733,62],[700,53],[650,41],[610,30],[567,17],[520,-8],
  [401,-8],[385,20],[367,41],[350,54],[330,63],[305,72],[270,84],[240,95],[222,103],[205,121],
];
// A small piece of sky between the two struts at the top.
const cabinGap = [[299,-8],[345,-8],[343,6],[325,22],[300,33],[272,43]];

/** The Sun as one star in the window, as linear light. The first picture of the clip ends with the same star at the same place. P is a place of the painting, and it needs PIXEL. */
export const homeStar = `
vec3 homeStar(vec2 p) {
  float away = length(p-vec2(${home.map(v => v+'.').join(',')})), wide = max(1.15,1.1*pixel);
  return vec3(1.,.72,.38)*(3.2*exp(-away*away/(wide*wide))+.085*exp(-away/3.4)+.012*exp(-away/13.));
}`;
/** The place of the painting at UV of a picture that shows all of it. */
export const laidLikeHome = `vec2(uv.x,1.-uv.y)*vec2(${plate.map(v => v+'.').join(',')})`;
const nightView = `
${latticeNoise}
uniform sampler2D clouds;
uniform float seconds;
uniform float pixel;
float grain(vec2 p) {
  vec4 n = lattice(floor(p));
  vec2 f = fract(p);
  f = f*f*(3.-2.*f);
  vec2 row = mix(n.xz,n.yw,f.x);
  return mix(row.x,row.y,f.y);
}
// One star at most in each square. A star is a point: only its light tells a large one from a small one.
vec3 starField(vec2 p,float square,float share,float light) {
  vec2 tile = p/square;
  vec4 seed = lattice(floor(tile));
  vec2 off = (fract(tile)-.15-.7*seed.xy)*square;
  float wide = max(.62,.95*pixel), bright = smoothstep(1.-share,1.,seed.z);
  vec3 tint = mix(vec3(.55,.74,1.),vec3(1.,.80,.58),smoothstep(.25,1.,seed.w));
  return tint*light*bright*bright*exp(-dot(off,off)/(wide*wide))*min(1.,.62/wide*1.4);
}
${homeStar}
// What is seen from the ship, in linear light: stars, and the night side of the green world.
vec3 nightOutside(vec2 p) {
  const float far = 1316., tangent = .432, radius = .9019;
  // The camera of the painting, turned to the highest point of the edge.
  vec2 off = p-vec2(156.,${147+lowered}.);
  vec3 ray = normalize(vec3(off.x,-off.y,far));
  float reach = radius*-ray.y+tangent*ray.z, depth = (reach-tangent)*far/radius;
  // The band of the Milky Way crosses the window as hardly more than denser stars.
  float across = dot(p-vec2(640.,60.),normalize(vec2(.42,1.)))/105.;
  float band = exp(-across*across);
  vec3 sky = vec3(.0007,.0010,.0021)+vec3(.0034,.0036,.0052)*band*(.35+.9*grain(p*.017)*grain(p*.041+9.));
  sky += starField(p+31.,7.5,.12+.25*band,.075)+starField(p+118.,17.,.16,.16)+starField(p+636.,52.,.20,.62);
  // Low stars shine through the air and lose light in it.
  vec3 rgb = sky*smoothstep(1.,-9.,depth);
  float along = smoothstep(0.,900.,p.x);
  if (depth > 0.) {
    float distance = reach-sqrt(max(0.,reach*reach-tangent*tangent));
    vec3 normal = distance*ray-vec3(0.,-radius,tangent);
    vec2 ground = vec2(normal.x,normal.z)*vec2(5.2,5.2)+vec2(.004*seconds,-.009*seconds);
    vec2 dx = dFdx(ground), dy = dFdy(ground);
    float cover = textureGrad(clouds,ground*.33,dx*.33,dy*.33).r*.72+textureGrad(clouds,ground.yx*1.07+.3,dx.yx*1.07,dy.yx*1.07).r*.28;
    cover = smoothstep(.22,.92,cover);
    float near = 1.-exp(-depth/60.);
    vec3 sea = vec3(.0008,.0072,.0066)*(.55+.45*near), vapor = vec3(.0105,.0240,.0290);
    rgb = mix(sea,vapor,cover*(.30+.55*near))*(.55+.75*along);
    // Straight below lies the deep night, so the light gathers at the edge.
    rgb *= mix(1.25,.34,smoothstep(20.,265.,depth));
    // The air over the edge, seen from above, is a veil that gets thinner towards us.
    rgb += vec3(.0014,.0075,.0170)*exp(-depth/30.)*(.4+.8*along);
  }
  // The thin blue edge, brighter to the right where day is not far.
  float edge = depth > 0. ? exp(-depth/3.2) : exp(depth/2.4);
  rgb += vec3(.012,.105,.29)*edge*(.18+.82*along*along);
  rgb += vec3(.0012,.0105,.026)*(depth > 0. ? exp(-depth/14.) : exp(depth/9.))*(.3+.9*along);
  // Curtains of a faint aurora stand on the edge, away from the star.
  float bend = p.x*.021+.75*grain(vec2(p.x*.013,.05*seconds)), foot = -4.+7.*grain(vec2(p.x*.011+4.,.07*seconds));
  float up = -(depth+foot), rays = .35+1.1*grain(vec2(bend*13.,.16*seconds))*grain(vec2(bend*4.1+7.,.09*seconds));
  float curtain = smoothstep(-5.,1.,up)*exp(-max(0.,up)/11.)*rays;
  float where = smoothstep(560.,690.,p.x)*smoothstep(905.,800.,p.x);
  rgb += mix(vec3(.004,.060,.031),vec3(.012,.020,.040),smoothstep(6.,30.,up))*curtain*where;
  return rgb;
}`;

const captainShader = `${paint}
uniform sampler2D film;
uniform sampler2D around;
uniform sampler2D empty;
uniform sampler2D person;
uniform sampler2D things;
uniform sampler2D glass;
uniform sampler2D view;
uniform float given;
uniform float drawnHome;
uniform float voice;
uniform float turn;
uniform float skyComes;
uniform float gaze;
uniform float release;
${nightView}
// How far a place lies inside the glass, in pixels.
float inside(vec2 p) { return (texture(glass,toUV(p)).r-.5)*32.; }

// The line of the sound: groups of waves that run along the glass, as the painting has them.
const float waveLeft = 508.6, waveFall = .0862;
float swell(float x,float at,float wide,float size,float length,float speed) {
  float q = (x-at)/wide;
  return size*exp(-q*q)*sin(6.2832*(x-at)/length-speed*seconds);
}
float sound(float x) {
  float y = swell(x,38.,26.,34.,31.,3.1)+swell(x,122.,24.,17.,38.,2.3)+swell(x,166.,14.,9.,13.,-2.9);
  y += swell(x,262.,34.,44.,29.,3.7)+swell(x,300.,30.,41.,21.,-3.1);
  y += swell(x,369.,17.,17.,16.,2.7)+swell(x,438.,13.,10.,12.,-2.2);
  return y*(.035+.965*voice);
}
// ROUGH is how far a surface that mirrors it spreads it.
vec3 soundWave(vec2 p,float rough) {
  if (p.x > 540. || p.y < 420. || p.y > 640.) return vec3(0.);
  float level = waveLeft+waveFall*p.x, y = p.y-level;
  // The nearest place of the line, looked for along it: the glow has to follow its bends.
  float away = 1e3, wide = max(1.,.8*pixel)+rough, last = sound(p.x-14.);
  for (float x = -12.; x <= 14.; x += 2.) {
    float next = sound(p.x+x);
    vec2 a = vec2(x-2.,-last), e = vec2(2.,last-next), w = vec2(0.,y)-a;
    away = min(away,length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)));
    last = next;
  }
  // It fades where it leaves the panel, behind the wing of the bird.
  float fade = smoothstep(512.,405.,p.x)*mix(.55,1.,smoothstep(0.,40.,p.x));
  float group = exp(-pow((p.x-280.)/92.,2.))+.55*exp(-pow((p.x-45.)/55.,2.))+.2;
  float line = exp(-away*away/(wide*wide))/(1.+.35*rough), halo = exp(-away/5.5);
  float carrier = exp(-abs(y)/1.6)*(.30+.25*exp(-pow((p.x-280.)/70.,2.)));
  float cloud = exp(-pow(y/(16.+34.*voice),2.))*group*(.35+.65*voice);
  return fade*(vec3(.12,.86,.72)*line*(.62+.38*voice)+vec3(.004,.23,.19)*(halo*.42+carrier)+vec3(.0008,.040,.034)*cloud);
}

// How far a place of him has moved, in pixels of the painting. He breathes, he lifts head and eyes to the window (GAZE), and the
// finger lets go of the earpiece (RELEASE).
vec2 moved(vec2 p) {
  float breath = .5-.5*cos(1.43*seconds), chest = mix(.35,1.,smoothstep(395.,500.,p.y))*smoothstep(642.,596.,p.y);
  vec2 way = breath*chest*vec2(.004*(p.x-1190.),-2.9);
  // The head turns on the neck, and what lies nearer to us moves farther. The hand at the ear goes with it.
  vec2 r = p-vec2(1190.,440.), nearer = (p-vec2(1075.,285.))/vec2(125.,150.);
  float head = smoothstep(490.,385.,p.y);
  way += gaze*head*(.022*vec2(-r.y,r.x)+vec2(-2.,-2.5)+vec2(-1.,-3.)*exp(-dot(nearer,nearer)));
  vec2 left = (p-vec2(1027.,233.))/vec2(20.,10.), right = (p-vec2(1138.,207.))/vec2(23.,11.);
  // The eyes go to the star, and the upper lids open for them. The lower lids lie at the rim of both ovals and stay.
  way += gaze*vec2(-3.0,-6.2)*(exp(-dot(left,left))+exp(-dot(right,right)));
  return way;
}
// The finger on the earpiece, from the tip to the knuckle: how far outside of it a place of the painting lies.
float finger(vec2 p) {
  const vec2 tip = vec2(1331.5,226.), knuckle = vec2(1393.,287.);
  vec2 along = knuckle-tip, d = p-tip;
  float t = clamp(dot(d,along)/dot(along,along),0.,1.);
  return length(d-t*along)-mix(8.8,19.5,t);
}
// It opens at the knuckle. What it leaves free shows the dark case of the earpiece from below, without its lamp.
vec3 opened(vec2 p) {
  vec3 closed = linear(texture(film,toUV(p)).rgb);
  if (release <= 0. || finger(p) > 14.) return closed;
  vec2 d = p-vec2(1396.,284.);
  vec2 there = p-release*.105*vec2(-d.y,d.x)*smoothstep(4.,46.,-dot(d,vec2(.732,.681)));
  float is = smoothstep(1.2,-1.2,finger(there)), was = finger(p);
  vec2 off = normalize(vec2(finger(p+vec2(1.,0.))-was,finger(p+vec2(0.,1.))-was)+1e-4);
  vec3 beside = linear(texture(film,toUV(max(p+off*(2.-was),vec2(1323.,246.)))).rgb)+vec3(.001,.012,.014)*smoothstep(26.,4.,length(p-vec2(1322.,232.)));
  float leaves = smoothstep(.05,.45,release);
  return mix(mix(closed,beside,smoothstep(2.5,-2.5,was)*leaves),linear(texture(film,toUV(there)).rgb),is);
}

void main() {
  vec2 p = onPlate(), him = p-moved(p), himUV = toUV(him);
  vec3 body = texture(person,himUV).rgb, old = linear(texture(empty,uv).rgb);
  // Where he has just been, the empty cabin shows.
  float bared = clamp(texture(person,uv).r-body.r,0.,1.);
  vec3 shown = mix(mix(linear(texture(film,uv).rgb),old,bared),opened(him),smoothstep(0.,.25,body.r));
  // A warm lamp has hardly any blue and a cyan one hardly any red. What both have is what
  // white light would show, so the smaller of the two is the set without its lamps.
  float plain = min(shown.r,shown.b);
  float gold = max(0.,shown.r-shown.b), cyan = max(0.,shown.b-shown.r);
  vec3 thing = texture(things,uv).rgb;
  // The painted line, and the one that the film draws over it, make way for ours.
  float panelHere = smoothstep(430.,450.,p.y)*smoothstep(612.,600.,p.y)*smoothstep(560.,500.,p.x);
  plain = mix(plain,.0045,smoothstep(.002,.022,cyan)*panelHere);
  float someone = body.r, skin = body.g, hair = body.b*(1.-skin);
  float depth = inside(p);
  float blueNear = textureLod(things,uv,0.).b;
  float level = .30+.70*voice;

  // ---- the cabin. Its bright bars were the sunrise in the metal: now they mirror a dim blue edge.
  float metal = plain/(1.+7.*plain)+.05*gold/(1.+3.*gold);
  float faces = .10+.90*exp(-max(0.,-depth)/70.);
  vec3 cabin = metal*vec3(.20,.42,.74)*(.16+.95*faces);
  cabin += shown*.010*(1.-panelHere);
  // The lamps far behind him: a few stay, at a third.
  float behind = smoothstep(1390.,1450.,p.x)*smoothstep(480.,440.,p.y);
  float few = spot(p-vec2(1586.,108.),vec2(62.,34.))+.75*spot(p-vec2(1480.,230.),vec2(26.,30.))+.8*spot(p-vec2(1612.,392.),vec2(34.,34.));
  cabin += vec3(1.,.50,.17)*gold*behind*(.030+.27*min(1.,few));
  cabin += vec3(.05,.55,.62)*cyan*.10*step(620.,p.x);

  // ---- the desk and the panel under the window
  float low = smoothstep(600.,618.,p.y);
  // Its bright spots were the sunrise too. What is left of them is no brighter than what lies around.
  vec3 round_ = linear(textureLod(around,uv,3.6).rgb);
  float even = min(round_.r,round_.b), calm = clamp(plain,.7*even,.003+.45*even+.7*even);
  vec3 desk = calm*vec3(.30,.50,.66)*.75;
  cabin = mix(cabin,desk,low);
  // The painted reflections of the line on the desk glow with it.
  float mirrored = max(0.,old.g-1.15*old.r)*smoothstep(604.,612.,p.y)*smoothstep(385.,345.,p.x);
  vec3 wave = soundWave(p,0.);
  cabin += vec3(.05,.80,.70)*mirrored*.80*level;
  cabin += vec3(.0006,.0125,.0108)*level*low*spot(p-vec2(270.,618.),vec2(250.,88.))*(.5+6.*min(.1,plain));
  // The desk is polished. It shows the line and the sky behind the window upside down, drawn out towards us and broken by its wear.
  if (low > 0.) {
    float away = p.y-608., worn = grain(p*vec2(.045,.012))+.5*grain(p*vec2(.21,.035)+9.);
    vec2 up = vec2(p.x+(worn-.75)*(1.5+.035*away),608.-away*1.25);
    vec3 sky_ = vec3(0.);
    // The desk leans towards us, so all of the window finds place in it.
    if (given > .5) for (int i = -3; i <= 3; i++) {
      vec2 q = vec2(up.x+float((i&1)*2-1)*2.5,608.-away*1.85+float(i)*(3.+.022*away));
      sky_ += linear(textureLod(view,toUV(q),2.6).rgb)*smoothstep(-8.,8.,inside(q))/7.;
    }
    float shine = (.55+.6*worn)*exp(-away/330.);
    cabin += low*shine*(soundWave(up,1.4+.022*away)*.34*level+sky_*1.05);
  }
  // The panel itself catches the glow of the line.
  float panel = smoothstep(430.,450.,p.y)*(1.-low)*smoothstep(760.,420.,p.x);
  cabin += vec3(.01,.60,.52)*level*(.010+.45*plain)*panel*spot(p-vec2(270.,535.),vec2(250.,74.))*.35;

  // ---- the bird and its stand
  float paper = thing.r, stand = thing.g;
  float green = smoothstep(640.,430.,p.x);
  vec3 bird = plain*(vec3(.012,.190,.165)*level*(.12+1.15*green)+vec3(.032,.044,.062)+vec3(.075,.052,.030));
  cabin = mix(cabin,bird,paper);
  vec3 base = plain/(1.+2.*plain)*(vec3(.02,.30,.27)*level*green+vec3(.05,.07,.10))+vec3(.03,.70,.62)*cyan*.30+vec3(1.,.44,.12)*gold*.045;
  cabin = mix(cabin,base,stand*(1.-paper));
  // His line lies behind the bird.
  cabin += wave*(1.-paper)*(1.-stand);

  // ---- the Captain
  // The head as an egg, for the direction from which light meets it.
  vec2 egg = (him-vec2(1140.,255.))/vec2(190.,262.);
  vec3 normal = normalize(vec3(egg.x,-egg.y,sqrt(max(.04,1.-dot(egg,egg)))));
  // Grain and colour of what is lit, without the painted light.
  vec3 wide = linear(textureLod(around,himUV,3.2).rgb);
  float relief = clamp(brightness(shown)/max(.012,brightness(wide)),0.,2.2);
  // Warm light of the console before him, from below left and a little towards us.
  float key = max(0.,dot(normal,normalize(vec3(-.62,-.28,.73))));
  float glow = brightness(shown);
  vec3 flesh = shown/(1.+1.25*glow);
  // The painting has flat patches of cyan with hard edges on his brow and cheek. Skin comes back there, and the light on it is soft.
  float flat_ = smoothstep(.02,.24,(shown.g-.56*shown.r)/max(.012,glow))*smoothstep(.022,.06,shown.g)*smoothstep(1215.,1150.,him.x);
  vec3 paintedLight = linear(textureLod(around,himUV,4.6).rgb);
  float softCyan = mix(cyan,.62*max(0.,paintedLight.b-paintedLight.r)*(.55+.45*relief),smoothstep(1215.,1150.,him.x));
  flesh = mix(flesh,vec3(.135,.062,.036)*(.45+.55*relief)*mix(1.,.6,smoothstep(300.,350.,him.y)),flat_);
  // The rim that the sunrise drew along his cheek is brighter and more golden than skin.
  float rim = smoothstep(.10,.42,gold-.30)*smoothstep(1190.,1085.,p.x);
  flesh = mix(flesh,flesh*vec3(.30,.44,.80),rim);
  vec3 face = flesh*vec3(1.,.92,.84)*(.085+.56*key*key);
  float below = max(0.,dot(normal,normalize(vec3(-.80,-.52,.32))));
  face += vec3(.006,.100,.084)*level*below*below*relief*.36*smoothstep(1420.,1180.,p.x);
  // The window's blue on the edge that faces it. The painting has that light on his brow already.
  face += vec3(.02,.16,.24)*softCyan*.42;
  // His eyes: the pupil and the iris get an edge, and the line of the sound lies in them, small and curved. An eye is darker than
  // the lid that comes down over it, so nothing of this is ever drawn on a lid.
  float uncovered = smoothstep(.062,.036,glow);
  for (int k = 0; k < 2; k++) {
    vec2 q = him-(k == 0 ? vec2(1027.8,237.) : vec2(1140.3,208.5));
    float r = length(q), eye = smoothstep(11.,9.6,r)*smoothstep(-6.4,-4.6,q.y-.12*q.x)*smoothstep(6.8,5.2,q.y+.16*q.x)*uncovered;
    face *= mix(1.,mix(.30,1.55,smoothstep(3.4,4.7,r))*(1.-.62*exp(-(r-9.)*(r-9.)/2.2)),eye);
    float bend = q.y-1.9+.05*q.x*q.x*.4-.9*sin(1.9*q.x)*exp(-(q.x+2.)*(q.x+2.)/9.)*(.3+.7*voice);
    face += vec3(.012,.36,.30)*eye*level*.16*exp(-bend*bend/.55-(q.x+1.8)*(q.x+1.8)/17.);
  }
  vec3 locks = plain/(1.+.8*plain)*vec3(.72,.86,1.10)*(.10+.30*key);
  float left = smoothstep(1190.,960.,p.x), right = smoothstep(1290.,1385.,p.x);
  locks += gold*(vec3(.055,.115,.21)*left+vec3(.17,.075,.025)*right);
  locks += vec3(.02,.14,.20)*cyan*.40;
  // The sunrise lay on the edge of his sleeve: there it becomes the window's blue. Braid and buttons are gold themselves.
  float sleeve = max(spot(him-vec2(778.,585.),vec2(62.,84.)),spot(him-vec2(1040.,456.),vec2(20.,22.)));
  vec3 cloth = (plain*vec3(.60,.80,1.15)*.34+shown*.055*(1.-sleeve))*(.6+.9*smoothstep(1500.,900.,p.x));
  cloth += gold*vec3(.018,.050,.095)*sleeve;
  cloth += vec3(.12,.066,.022)*(1.-sleeve)*gold*(.35+.65*smoothstep(1300.,900.,p.x));
  cloth += vec3(.002,.105,.092)*level*brightness(shown)*spot(p-vec2(770.,640.),vec2(210.,170.));
  vec3 man = mix(mix(cloth,locks,hair),face,skin);
  // His teeth lie in the shade of the moustache. The painting has them as one pale band: here every tooth has its edge.
  vec2 row = mat2(.986,.167,-.167,.986)*(him-vec2(1130.,365.));
  // Lips and gums are redder than teeth.
  float ivory = smoothstep(.52,.68,shown.g/max(.01,shown.r));
  float teeth = ivory*smoothstep(.02,.05,glow)*smoothstep(46.,38.,abs(row.x))*smoothstep(9.,6.,abs(row.y)), between = abs(fract(row.x/9.5)-.5)*9.5;
  man *= mix(vec3(1.),vec3(.50,.44,.38)*(1.-.45*exp(-between*between/.9))*(1.-.35*smoothstep(8.,40.,abs(row.x))),teeth);
  // The small light in his ear stays on.
  man += vec3(.02,.62,.78)*cyan*spot(him-vec2(1322.,234.),vec2(20.,30.))*.55;
  // The desk stands before him.
  float along = max(0.,p.x-730.), brink = 642.+.135*along-.00007*along*along;
  cabin = mix(cabin,man,someone*smoothstep(brink+2.,brink-4.,p.y));

  // It fades up around the star: first the line, then what it lights.
  float wake = smoothstep(0.,1.,turn);
  vec3 rgb = cabin*wake*wake;

  // ---- the window
  vec3 outside = given > .5 ? linear(texture(view,uv).rgb) : nightOutside(p);
  // First there is only the Sun, then the sky around it.
  outside = outside*skyComes+homeStar(p)*drawnHome;
  // A strand of his hair before the sky.
  float strand = smoothstep(884.,900.,p.x)*smoothstep(.030,.11,shown.r+.3*shown.g)*body.r;
  float pane = smoothstep(-2.6,2.6,depth)*(1.-strand);
  // In the soft edge the old sky still shines through the frame. It must not.
  rgb *= 1.-.85*smoothstep(-6.5,-1.,depth)*(1.-someone);
  rgb = mix(rgb,outside,pane);
  color = vec4(display(rgb)+dither(),1.);
}`;

// The distance to an outline, for a clean edge at every size.
const distanceShader = `${paint}
${[['glassPane', cabinGlass], ['gap', cabinGap]].map(([name, points]) => `
float ${name}(vec2 p) {
  const vec2 edge[${points.length}] = vec2[](${points.map(p => `vec2(${p.map(v => v.toFixed(1)).join(',')})`).join(',')});
  float best = 1e9, side = 1.;
  for (int i = 0, j = ${points.length-1}; i < ${points.length}; j = i++) {
    vec2 a = edge[i], e = edge[j]-a, w = p-a, d = w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
    best = min(best,dot(d,d));
    if ((a.y > p.y) != (edge[j].y > p.y) && p.x < e.x*w.y/e.y+a.x) side = -side;
  }
  return -side*sqrt(best);
}`).join('')}
void main() { vec2 p = onPlate(); color = vec4(.5+max(glassPane(p),gap(p))/32.); }`;

const copyShader = `${paint}
uniform sampler2D from;
void main() {
  vec2 d = .25*vec2(1./512.,1./288.);
  color = .25*(texture(from,uv+d)+texture(from,uv-d)+texture(from,uv+d*vec2(1.,-1.))+texture(from,uv+d*vec2(-1.,1.)));
}`;

// Skin, by the painting: his face with the beard, his ear and his hand.
const faceLine = [[1000,96],[1040,70],[1100,52],[1160,50],[1215,78],[1250,118],[1262,170],[1280,225],[1306,190],[1326,166],[1352,172],
  [1360,205],[1352,262],[1312,290],[1290,330],[1286,395],[1300,440],[1262,452],[1200,472],[1150,478],[1106,462],[1076,424],[1060,378],[1040,330],[1018,290],[1006,244],[988,190],[992,130]];
const handLine = [[1322,214],[1340,214],[1386,250],[1422,300],[1446,326],[1452,400],[1478,464],[1440,492],[1398,530],[1372,484],[1340,470],[1322,412],[1296,424],[1276,384],[1278,344],[1304,310],[1338,292],[1346,268]];
const birdLine = [[439,487],[470,492],[532,511],[556,541],[570,519],[580,514],[592,517],[605,526],[592,532],[586,556],[574,578],[566,597],[545,598],[520,590],[463,590],[500,574],[520,567],[498,550],[491,536],[471,516],[455,502]];
const standLine = [[356,632],[376,594],[404,591],[470,592],[560,598],[626,598],[646,602],[664,637],[540,637],[400,634]];

/** The Captain at his console by night, with the Sun as one small star in the window.
 *  state: { film, view, sun, voice, turn }, see `draw`. */
export function createCaptainsWatch(gl, compile) {
  const scene = brush(gl, compile, captainShader), copy = brush(gl, compile, copyShader), measure = brush(gl, compile, distanceShader), soften = brush(gl, compile, softenShader);
  const small = target(gl, 512, 288, true), glass = target(gl, ...plate);
  let person, things;
  const minho = surfaces('signal'), at = [752, 0];
  function *prepare() {
    glass.fill(() => measure.stroke({}));
    yield;
    const silhouette = ['body', 'head', 'hair', 'arm'].map(name => ({ path:minho[name], at }));
    person = yield *masks(gl, soften, [
      { shapes:[...silhouette, { path:minho.strays, at }], soft:4 },
      { shapes:[{ path:outline(faceLine) }, { path:outline(handLine) }], soft:6 },
      { shapes:[{ path:minho.hair, at }, { path:minho.strays, at }, { path:minho.head, at }], soft:7 },
    ]);
    yield;
    things = yield *masks(gl, soften, [
      { shapes:[{ path:outline(birdLine), grown:3 }], soft:.9 },
      { shapes:[{ path:outline(standLine) }], soft:2 },
    ]);
  }
  return {
    pictures: ['signal', 'signal-empty', 'clouds'],
    advance: inSteps([scene, copy, measure, soften], prepare()),
    /** FILM is the film's picture of the scene `signal`, else the painting. VIEW is what is seen from the ship, for the
     *  whole frame, else a view of its own. SUN 0 leaves out the small star if the view has it. VOICE is how loud he is,
     *  TURN how far the cabin has come up around the star, SKY how far the other stars around it. GAZE lifts his head and eyes to the window, RELEASE takes his finger
     *  off the earpiece, both from 0 to 1. */
    draw(seconds, textures, state = {}) {
      const width = gl.drawingBufferWidth, film = { image:state.film ?? textures.get('signal') };
      small.fill(() => copy.stroke({ from:film }));
      scene.stroke({
        film, around:small, empty:{ image:textures.get('signal-empty') }, person, things, glass, clouds:{ image:textures.get('clouds') },
        view:{ image:state.view ?? textures.get('signal-empty') }, given:state.view ? 1 : 0, drawnHome:state.sun ?? 1,
        seconds, pixel:plate[0]/width, skyComes:state.sky ?? 1, voice:state.voice ?? .22+.12*Math.sin(1.1*seconds), turn:state.turn ?? 1, gaze:state.gaze ?? 0, release:state.release ?? 0,
      });
    },
    release() { for (const one of [scene, copy, measure, soften, small, glass, person, things]) one?.release(); },
  };
}

// ---------------------------------------------------------------- the dark bridge

// Sophia at her console, a calculated still (work-crew/browser/crew-sophia-console.json). Boxes are left, top, width, height in the painting,
// PIXELS how many of the still lie in one of the painting.
const she = { box:[219, 602, 83, 170], pixels:4, screen:0.08894*20, lamp:0.3145*8, room:0.07068, sun:0.85642*2.6, floor:[196, 740, 130, 52] };
const film = new URL('../../assets/voidbound/film/', import.meta.url).href;
// The light of her screen on her, of the lamp and of the room, each the fourth power of what is stored, and what she leaves of the light on the floor.
const layers = ['screen', 'lamp', 'room', 'floor'],
// Her second still: she looks up to the star. SUN is the light of the star on her, WAY how far each of her places goes, in quarters of a pixel, for half of the way.
  looksUp = ['looks-screen', 'looks-lamp', 'looks-room', 'looks-sun', 'looks-way'], shownAs = layer => `${film}crew-sophia-console-${layer}.webp`;

// The light that comes through the window, small, for all that it falls on.
const windowShader = `${paint}
uniform sampler2D film;
uniform sampler2D areas;
void main() {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 16; i++) {
    vec2 at = uv+(vec2(float(i&3),float(i>>2))-1.5)/4./vec2(256.,144.);
    sum += linear(texture(film,at).rgb)*texture(areas,at).r;
  }
  color = vec4(display(sum/16.),1.);
}`;

const bridgeShader = `${paint}
uniform sampler2D film;
uniform sampler2D deck;
uniform sampler2D areas;
uniform sampler2D light;
uniform sampler2D herScreen;
uniform sampler2D herLamp;
uniform sampler2D herRoom;
uniform sampler2D herFloor;
uniform sampler2D upScreen;
uniform sampler2D upLamp;
uniform sampler2D upRoom;
uniform sampler2D upSun;
uniform sampler2D upWay;
uniform float looks;
uniform float gone; // 1 when nobody sits on the stool
uniform float seconds;
uniform float pixel;
uniform float hall;
uniform float standing;
uniform float starlight;
uniform float ring;
uniform float night; // 1 when only the starlit sea and the aurora are in the window: the eye has opened for them
uniform float desk_; // how far her console has come up out of the dark
vec3 through(vec2 p,float blur) { return linear(textureLod(light,toUV(p),blur).rgb)*(1.+7.*night); }
// The open star, as the hall finds it in the window by day.
const vec3 openStar = vec3(.335,.188,.070);
// Four soft samples hide the squares of the small picture.
vec3 falling(vec2 p,float blur) {
  float d = 3.3*exp2(blur);
  return .25*(through(p+vec2(d,d),blur)+through(p+vec2(-d,d),blur)+through(p+vec2(d,-d),blur)+through(p-vec2(d,d),blur));
}
// Inside of an ellipse 1, outside 0.
float disc(vec2 p,vec2 at,vec2 size,float soft) { return smoothstep(1.+soft,1.-soft,length((p-at)/size)); }

// Where a place of the painting lies in her pictures. She breathes: the ribs widen and the shoulders rise. Her head rests in her right
// hand, so head, hand and forearm nod together, slowly.
vec2 inHer(vec2 p) {
  float breath = .5-.5*cos(1.45*seconds), above = smoothstep(692.,652.,p.y);
  float leans = max(smoothstep(646.,630.,p.y),smoothstep(270.,284.,p.x)*smoothstep(676.,660.,p.y)), nods = sin(.61*seconds)+.4*sin(1.07*seconds+1.);
  p.y += .85*breath*above;
  p.x -= .020*breath*(p.x-260.)*exp(-pow((p.y-662.)/15.,2.))*smoothstep(26.,14.,abs(p.x-260.));
  p -= vec2(.45,.35)*nods*leans;
  vec2 st = (p-vec2(${she.box[0]}.,${she.box[1]}.))/vec2(${she.box[2]}.,${she.box[3]}.);
  return vec2(st.x,1.-st.y);
}
// LOOKS leads her from the first still to the second. Half way both have the same outline, and there one takes the place of the other.
float swaps() { return smoothstep(.36,.64,looks); }
vec2 goes(vec2 st) { return looks > 0. ? (textureLod(upWay,st,0.).rg*255.-128.)/4./vec2(${she.box[2]}.,-${she.box[3]}.) : vec2(0.); }
vec4 hers(sampler2D one,sampler2D other,vec2 st,float blur) {
  vec2 way = goes(st);
  vec4 now = textureLod(one,st-looks*way,blur);
  return looks > 0. ? mix(now,textureLod(other,st+(1.-looks)*way,blur),swaps()) : now;
}
float isHer(vec2 p,float blur) { vec2 st = inHer(p); return gone < .5 && clamp(st,0.,1.) == st ? hers(herScreen,upScreen,st,blur).a : 0.; }
// Her empty stool: seat, post, foot ring and base. X is how much of a pixel it fills, Y how much of the light of the screen a place of it gets.
vec2 stool(vec2 p) {
  p.x -= 258.; float soft = .7*pixel, seat = max(abs(p.y-708.)-2.6,length(vec2(p.x,(p.y-706.)*4.6))-22.5), post = max(abs(p.x)-2.1,abs(p.y-736.)-29.);
  float ring_ = abs(length(vec2(p.x,(p.y-751.)*4.4))-17.)/2.6-.5, foot_ = length(vec2(p.x,(p.y-765.)*4.8))-25.5;
  float all = min(min(seat,post),min(ring_,foot_)), top = seat <= all+.01 ? smoothstep(709.,704.,p.y) : ring_ <= all+.01 ? .5 : foot_ <= all+.01 ? smoothstep(768.,761.,p.y)*.35 : .16*smoothstep(2.4,.5,abs(p.x+.9));
  return vec2(smoothstep(soft,-soft,all),top);
}
vec3 light4(vec3 c,float scale) { c *= c; return c*c*scale; }

// One grain of dust in every square of so many pixels, on its own small way.
float motes(vec2 p,float every,vec2 drift,float other) {
  vec2 q = (p-drift*seconds)/every, id = floor(q);
  vec3 luck = fract(sin(vec3(dot(id,vec2(12.99,78.23)),dot(id,vec2(39.35,11.14)),dot(id,vec2(73.16,52.24)))+other)*43758.55);
  vec2 off = (fract(q)-.2-.6*luck.xy-.08*sin(seconds*(.5+luck.yz)+6.3*luck.xy))*every;
  float wide = max(.55+.45*luck.z,.7*pixel);
  return step(.45,luck.z)*exp(-dot(off,off)/(wide*wide))*max(0.,.5+.6*sin(1.3*seconds*(.4+luck.x)+6.3*luck.y));
}
float stem(vec2 p,vec2 a,vec2 b) { vec2 e = b-a, w = p-a; return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)); }

/** The film where the camera comes close to it: with a cubic curve through sixteen texels, for the usual four would make it soft. */
vec3 crisp(vec2 st) {
  vec2 size = vec2(textureSize(film,0)), at = st*size, low = floor(at-.5)+.5, f = at-low;
  vec2 a = f*(-.6+f*(1.2-.6*f)), b = 1.+f*f*(-2.4+1.4*f), c = f*(.6+f*(1.8-1.4*f)), d = f*f*(-.6+.6*f), two = b+c;
  vec2 first = (low-1.)/size, both = (low+c/two)/size, last = (low+2.)/size;
  vec4 sum = vec4(texture(film,both).rgb,1.)*two.x*two.y+vec4(texture(film,vec2(both.x,first.y)).rgb,1.)*two.x*a.y+vec4(texture(film,vec2(both.x,last.y)).rgb,1.)*two.x*d.y
    +vec4(texture(film,vec2(first.x,both.y)).rgb,1.)*a.x*two.y+vec4(texture(film,vec2(last.x,both.y)).rgb,1.)*d.x*two.y;
  return clamp(sum.rgb/sum.a,0.,1.);
}

void main() {
  vec2 p = onPlate();
  vec3 area = texture(areas,uv).rgb;
  vec3 shown = linear(area.r > .01 && pixel*float(textureSize(film,0).x) < 1.3*plate.x ? crisp(uv) : texture(film,uv).rgb), painted = linear(texture(deck,uv).rgb);
  float glass = area.r, floorHere = area.g*(1.-glass);
  // A warm lamp has hardly any blue and a cyan screen hardly any red: the smaller of the two is the set with its lamps out.
  float plain = min(painted.r,painted.b);
  plain /= 1.+5.*plain;
  float gold = max(0.,painted.r-painted.b);
  // The lenses of lamps that are off are dull.
  plain *= 1.-.72*smoothstep(.35,.8,painted.r)*smoothstep(.2,.5,gold);

  // ---- the hall, lit by the window alone
  vec2 middle = vec2(836.,300.), inwards = normalize(middle-p);
  vec3 sky = falling(p+inwards*70.,3.)+.8*falling(p+inwards*170.,4.);
  float side = smoothstep(150.,980.,p.x);
  vec3 dark = vec3(0.);
  // Frames and consoles catch it on the edges that turn to the glass.
  float beside = textureLod(areas,uv,4.5).r;
  dark += plain*sky*vec3(1.05,.95,.85)*(1.4+16.*beside);
  // The painted edges of brass, where the old sun met them. Lamps are whiter than that.
  float brass = gold*smoothstep(.62,.30,painted.g/max(.02,painted.r)-.10)*smoothstep(.75,.25,painted.r);
  dark += brass*sky*vec3(1.,.62,.30)*(.30+11.*beside)*step(p.y,600.);
  dark += plain*vec3(.010,.014,.022);

  // The round deck stands high enough for the star to reach it. It comes flat from the front right.
  float top = disc(p,vec2(836.,761.),vec2(386.,41.),.012);
  float second = disc(p,vec2(836.,800.),vec2(434.,53.),.012)*(1.-disc(p,vec2(836.,795.),vec2(387.,42.),.02));
  float third = disc(p,vec2(836.,838.),vec2(484.,60.),.012)*(1.-disc(p,vec2(836.,833.),vec2(435.,54.),.02));
  float level = clamp(top+.62*second+.45*third,0.,1.);
  // Once it stands in its place STARLIGHT says how bright it is: the picture of its plates in the window is no measure for that.
  vec3 star = mix(through(vec2(1080.,170.),4.2),openStar*starlight,standing);
  // The shadow of the chair runs towards us, away from the star. The star is wide, so it softens on its way.
  float down = max(0.,p.y-742.), soft = 6.+.30*down;
  float shadow = smoothstep(-soft,soft,p.x-(716.-1.35*down))*smoothstep(-soft,soft,(960.-.45*down)-p.x)*smoothstep(738.,752.,p.y);
  float grain = plain+.42*painted.r/(1.+2.5*painted.r);
  float sheen = spot(p-vec2(1035.-.10*(p.y-760.),765.),vec2(230.,90.))+.8*spot(p-vec2(1062.-.12*(p.y-760.),800.),vec2(62.,150.))+.20;
  dark += level*grain*star*vec3(1.05,.70,.38)*9.5*sheen*(1.-.93*shadow);
  // The world outside is a wide, weak, green light on everything that lies flat.
  vec3 world = through(vec2(1150.,430.),6.);
  dark += (level+.55*floorHere)*(plain+.004)*world*vec3(.7,1.,1.1)*2.2*(1.-.55*shadow);

  // The floor is dark steel, polished by many feet: it draws the window out into long streaks.
  if (floorHere > 0. || level > 0.) {
    vec3 long_ = vec3(0.);
    float whole = 0.;
    for (int i = 0; i < 9; i++) {
      float t = float(i)/8., w = exp(-3.2*(t-.35)*(t-.35));
      // Mirrored at the height of our eyes, 515 in the painting.
      long_ += w*falling(vec2(p.x,mix(60.,470.,t)+.35*(860.-p.y)),2.6);
      whole += w;
    }
    long_ /= whole;
    float polish = .30+7.*plain+.6*painted.r;
    float reach = smoothstep(742.,930.,p.y);
    dark += long_*(floorHere*.50*reach+(second+third)*.11)*polish*(1.-.75*shadow);
  }

  // A lit ring that stands low on the left of the window: its light lies on the platform and the floor before it, and the chair's shadow in it runs to the right.
  vec3 low = ring*through(vec2(440.,455.),4.6);
  if (ring > 0.) {
    float shade = smoothstep(-9.,9.,p.x-(706.+.87*(p.y-780.)))*smoothstep(14.,-14.,p.x-(968.+1.95*(p.y-765.)))*smoothstep(740.,756.,p.y);
    float shine = exp(-pow((p.x-520.+.55*(p.y-760.))/(250.+.5*(p.y-740.)),2.));
    dark += low*vec3(1.,.50,.22)*(level+.75*floorHere*(1.-level))*(plain*1.5+.30*painted.r/(1.+2.5*painted.r)+.006)*shine*(1.-.9*shade)*14.;
  }

  // The chair is a black shape. The star draws its edge, on the right more than on the left.
  float chair = area.b*(1.-glass);
  float edge = smoothstep(.16,.62,painted.r)*smoothstep(690.,560.,p.y);
  vec3 seatLight = plain*sky*.30+painted*vec3(1.,.80,.55)*star*edge*mix(.45,3.6,smoothstep(760.,905.,p.x));
  float turnsLeft = chair*smoothstep(.92,.25,textureLod(areas,toUV(p+vec2(-5.,-2.)),1.6).b)*smoothstep(800.,740.,p.y);
  seatLight += low*vec3(1.,.52,.23)*(turnsLeft*1.5+painted.r*smoothstep(836.,700.,p.x)*1.1);
  // Leather and steel: the light of the room finds its seams and frames, cold from the sky and warm from the deck behind it.
  float relief = min(painted.r,.45), leather = .3+18.*min(.05,painted.g);
  seatLight += (.0009*leather+.055*relief)*(vec3(.50,.72,.90)*(.35+9.*dot(sky,vec3(.3,.5,.2)))+vec3(1.,.62,.30)*(5.5*star.r*(1.-night)+22.*low.r));
  // And a fine line of light runs around it, on the left as well.
  float rim = chair*smoothstep(.97,.45,textureLod(areas,uv,1.2).b)*smoothstep(745.,640.,p.y);
  seatLight += rim*(sky*vec3(.8,.95,1.)*.55+vec3(1.,.70,.40)*star*(.20+.55*smoothstep(740.,900.,p.x)));
  // By night the aurora does, green and slow, on the side that turns to it.
  if (night > 0.) {
    vec3 green = night*falling(vec2(300.+60.*sin(.23*seconds),265.),3.4)*vec3(.55,1.,.85);
    seatLight += green*(edge*mix(3.2,.7,smoothstep(760.,905.,p.x))+turnsLeft*.55);
    dark += green*(brass*1.3*beside+plain*.9*smoothstep(1300.,200.,p.x)*smoothstep(330.,40.,p.y));
    dark += green*(floorHere+level)*(plain*1.6+.012)*exp(-pow((p.x-600.-.5*(p.y-780.))/330.,2.))*(.75+.25*sin(.017*p.x+.31*seconds))*(1.-.7*shadow);
  }
  dark = mix(dark,seatLight,chair);
  // A last ember in the lamps.
  float lamp = smoothstep(.45,.95,painted.r)*smoothstep(.25,.6,gold)*(1.-glass);
  vec3 ember = vec3(.0105,.0022,.0004)*lamp*(1.-chair)*step(560.,p.y)*(1.-floorHere);

  vec3 rgb = mix(dark,shown,glass)*hall+ember*(1.-glass)*(.35+.65*hall);

  // ---- her console, which the star does not dim
  vec2 desk = p-vec2(241.,610.);
  float fits = step(p.x,420.);
  if (p.x < 520.) {
    vec3 own = vec3(0.);
    float stuff = plain+.05*painted.r;
    // The screen, as the film draws it.
    float v = clamp((p.y-580.)/61.,0.,1.);
    vec2 a = vec2(174.+16.*v,292.+12.*v);
    float pane = smoothstep(a.x-1.,a.x+1.,p.x)*smoothstep(a.y+1.5,a.y-.5,p.x)*smoothstep(578.5,581.,p.y)*smoothstep(643.,640.5,p.y);
    vec3 screen = shown*1.15+vec3(.0010,.012,.018);
    // Its light on the frame around it, on the keys and the edge of the desk below.
    float spill = spot(desk-vec2(0.,14.),vec2(104.,62.))+.30*spot(desk-vec2(10.,60.),vec2(120.,70.));
    own += stuff*vec3(.03,.62,.85)*spill*1.05;
    own += vec3(.0004,.0050,.0075)*spot(desk,vec2(120.,75.));
    own = mix(own,screen,pane);
    // Some keys under the screen still glow.
    float keys = smoothstep(.30,.85,painted.r)*smoothstep(.18,.5,gold)*smoothstep(648.,654.,p.y)*smoothstep(674.,668.,p.y)*smoothstep(192.,200.,p.x)*smoothstep(330.,322.,p.x);
    own += painted*vec3(1.,.72,.45)*keys*.16;
    // The lamp: a foot, a bent arm, a small shade that looks down on the desk.
    vec2 foot = vec2(327.,657.), elbow = vec2(331.,633.), head = vec2(320.,627.);
    float arm = min(stem(p,foot,elbow),stem(p,elbow,head))-.75;
    arm = min(arm,length((p-foot)*vec2(1.,2.4))-5.2);
    vec2 q = p-head;
    q = mat2(.94,.34,-.34,.94)*q;
    float shade = max(abs(q.x)-(2.2+.62*(q.y+4.)),abs(q.y-.6)-4.6);
    float bulb = spot(q-vec2(0.,6.),vec2(5.4,1.7));
    vec2 pool = p-vec2(309.,655.);
    own += stuff*vec3(1.,.50,.17)*(2.6*spot(pool,vec2(34.,15.))+.75*spot(pool,vec2(64.,34.)));
    own += vec3(.020,.0085,.0024)*spot(p-vec2(316.,642.),vec2(26.,20.));
    float solid = smoothstep(.7*pixel,-.7*pixel,min(arm,shade));
    own = mix(own,vec3(.010,.0066,.0042)+vec3(.62,.225,.050)*smoothstep(-4.5,5.,q.y)*(1.-.35*abs(q.x)/7.)*step(shade,.4),solid);
    own += vec3(1.,.64,.28)*bulb*1.1;

    // On the floor below: the screen and the lamp, drawn out, broken by the plates of the floor.
    float under = floorHere*smoothstep(752.,800.,p.y);
    if (under > 0.) {
      float rough = .55+9.*plain+.35*painted.r;
      float mirrorHer = isHer(vec2(p.x,1532.-p.y),3.6);
      float wide = smoothstep(140.,236.,p.x)*smoothstep(346.,250.,p.x);
      float tall = smoothstep(782.,858.,p.y)*smoothstep(952.,890.,p.y)+.25*smoothstep(765.,800.,p.y);
      vec3 low = vec3(.0025,.050,.068)*wide*tall*(1.-.72*mirrorHer);
      low += vec3(.060,.026,.0075)*exp(-pow((p.x-318.)/(7.+.05*(p.y-770.)),2.))*(smoothstep(800.,868.,p.y)*smoothstep(935.,880.,p.y)+.18);
      low += vec3(.0008,.012,.017)*spot(p-vec2(245.,850.),vec2(140.,70.));
      own += low*rough*under;
    }
    // Under her and the stool less light gets to the floor.
    vec2 low_ = (p-vec2(${she.floor[0]}.,${she.floor[1]}.))/vec2(${she.floor[2]}.,${she.floor[3]}.);
    if (clamp(low_,0.,1.) == low_) { float left = mix(1.,texture(herFloor,vec2(low_.x,1.-low_.y)).r,floorHere*(1.-.65*gone)); own *= left; rgb *= left; }
    // Dust hangs in the light of the lamp and the screen, and wanders.
    float haze = .75*spot(p-vec2(262.,600.),vec2(95.,70.))+.8*spot(p-vec2(312.,646.),vec2(34.,24.));
    own += (vec3(.0010,.0075,.0100)*spot(p-vec2(236.,596.),vec2(150.,95.))+vec3(.0060,.0028,.0009)*spot(p-vec2(312.,646.),vec2(70.,44.)))*(1.-pane);
    own += 1.9*(motes(p,23.,vec2(1.9,-1.1),1.)+motes(p,37.,vec2(-1.3,-1.7),7.))*haze*mix(vec3(.10,.42,.50),vec3(.75,.42,.18),spot(p-vec2(314.,644.),vec2(60.,44.)))*(1.-.7*pane);
    own *= desk_;
    rgb *= 1.-.88*pane;
    rgb = mix(rgb,rgb*.15,solid*(1.-glass));
    rgb += own*(1.-glass)*smoothstep(515.,400.,p.x);

    // ---- Sophia
    float fine = max(0.,log2(pixel*${she.pixels}.)-.35), covers = isHer(p,fine);
    if (gone > .5 && abs(p.x-258.) < 30. && p.y > 696. && p.y < 775.) {
      vec2 there = stool(p);
      rgb = mix(rgb,(vec3(.0012,.0017,.0024)+there.y*(vec3(.004,.030,.040)+vec3(.030,.014,.005)*smoothstep(235.,285.,p.x)))*desk_,there.x);
    }
    if (covers > 0.) {
      vec2 st = inHer(p);
      // Screen and lamp stay as they are. The light of the room changes with the window.
      vec3 lit = light4(hers(herScreen,upScreen,st,fine).rgb,${she.screen.toFixed(4)})+light4(hers(herLamp,upLamp,st,fine).rgb,${she.lamp.toFixed(4)});
      vec3 window = through(vec2(700.,300.),6.)*hall;
      lit += light4(hers(herRoom,upRoom,st,fine).rgb,${she.room.toFixed(4)})*(vec3(.36)+window*20.);
      // The star stands low over the consoles, so it draws no more than the edge of her head and shoulders that turns to it.
      float thin = 1.-smoothstep(.45,.98,isHer(p,3.6)), aside = smoothstep(.9,.2,isHer(p+vec2(2.2,-1.6),2.6));
      vec3 edge = thin*aside*smoothstep(690.,645.,p.y)*vec3(1.,.80,.60)*1.6;
      if (looks > 0.) edge = mix(edge,light4(textureLod(upSun,st+(1.-looks)*goes(st),fine).rgb,${she.sun.toFixed(4)}),swaps());
      lit += edge*star*hall;
      rgb = mix(rgb,lit*desk_,covers);
    }
  }
  color = vec4(display(rgb)+dither(),1.);
}`;

// The floor between the consoles.
const floorLine = [[-9,832],[66,812],[92,796],[165,776],[200,766],[262,756],[312,748],[356,736],[420,731],[500,724],[600,718],[700,714],[836,714]];
const wholeFloor = [...floorLine, ...floorLine.map(([x, y]) => [1672-x, y]).reverse(), [1681,950], [-9,950]];

// The same bridge from another place in it.
const flightShader = `${room}
${fromElsewhere}
uniform vec3 opened; // the cut when the shutter opened
vec3 shot(vec3 c) {
  vec2 p = c.xy+vec2(uv.x,1.-uv.y)*vec2(c.z,c.z*plate.y/plate.x);
  vec3 v = wayTo(p);
  vec2 q = meets(v,p);
  return withChair(hallAt(q),v);
}
void main() {
  // What moves while the shutter is open leaves a short trace, as in every camera.
  vec3 rgb = opened == cut ? shot(cut) : (${Array.from({ length:8 }, (_, k) => `shot(mix(opened,cut,${((k+.5)/8).toFixed(4)}))`).join('+')})/8.;
  color = vec4(pow(rgb,vec3(1./2.2))+dither(),1.);
}`;

/** The bridge by night. On a dim all of it goes dark but one console and who sits there.
 *  state: { film, shut, light }, see `draw`. */
export function createDarkBridge(gl, compile) {
  const scene = brush(gl, compile, bridgeShader), gather = brush(gl, compile, windowShader), soften = brush(gl, compile, softenShader), fly = brush(gl, compile, flightShader);
  const light = target(gl, 256, 144, true);
  let areas, hallNow;
  function *prepare() {
    areas = yield *masks(gl, soften, [
      { shapes:[{ path:glassOutline }], soft:.7 },
      { shapes:[{ path:outline(wholeFloor) }], soft:2.5 },
      { shapes:[{ path:outline(chairLine) }], soft:1.2 },
    ]);
  }
  return {
    pictures: ['bridge', ...[...layers, ...looksUp].map(shownAs)],
    advance: inSteps([scene, gather, soften, fly], prepare()),
    /** FILM is the engine's picture of the bridge. In it the star dims by itself, and all that shines of its own stays. The hall takes
     *  its light from that window. STARLIGHT is how much of the star's light gets here, 1 between its dims. Without it, or as long
     *  as the star RISES by so many pixels (see star-rise.mjs), the window says that, too. LIGHT is the exposure of the whole picture.
     *  LOOKS 0 is Sophia with her cheek in her hand, 1 when she has straightened and looks up to the star. With GONE 1 her stool is empty.
     *  NIGHT is 1 when only the starlit sea and the aurora are in the window. DESK is how far her console has come up out of the dark.
     *  RING is how much a lit ring low on the left of the window shines on the chair and the floor, over the light it has in FILM. CUT is the part of the
     *  painting that fills the sheet: left, top, width, in its pixels. AT is another place in the room than the painter's: x, y up, and how
     *  much nearer, in its units. What is in the window of FILM grows with the room. OPENED is the cut at which the shutter
     *  opened, for a camera that moves fast. */
    draw(seconds, textures, state = {}) {
      const wide = gl.drawingBufferWidth, film = { image:state.film }, { at, starlight, rises = 0, light:hall = 1, ring = 0, looks = 0, gone = 0, night = 0, desk = 1, cut = [0, 0, plate[0]], opened = cut } = state, standing = starlight === undefined ? 0 : Math.max(0, 1-rises/60);
      light.fill(() => gather.stroke({ film, areas }));
      const [herScreen, herLamp, herRoom, herFloor, upScreen, upLamp, upRoom, upSun, upWay] = [...layers, ...looksUp].map(layer => ({ image:textures.get(shownAs(layer)) }));
      const paintIt = (fine = wide) => throughCut(gl, cut, fine, apart => scene.stroke({ apart, film, deck:{ image:textures.get('bridge') }, areas, light, herScreen, herLamp, herRoom, herFloor, upScreen, upLamp, upRoom, upSun, upWay, looks, gone, seconds, pixel:cut[2]/fine,
        hall, standing, starlight:starlight ?? 1, ring, night, desk_:desk }));
      if (!at) return paintIt();
      if (hallNow?.width !== wide) { hallNow?.release(); hallNow = target(gl, wide, Math.round(wide*9/16)); }
      hallNow.fill(() => paintIt());
      fly.stroke({ hall:hallNow, areas, cut, opened, at });
    },
    release() { for (const one of [scene, gather, soften, fly, light, areas, hallNow]) one?.release(); },
  };
}

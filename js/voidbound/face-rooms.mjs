import { brush, glassMask, inSteps, room, target } from './bridge-room.mjs';
import { createDarkBridge } from './night-watch.mjs';

// What stands behind the large faces: the bridge itself, through a fast portrait lens that is sharp on the eyes.
// The same hall as in the wide pictures, cut out near the person. Every light in it opens into a round disc.
// All places on the screen are in a frame of 1600 x 900, y down.

// AT is the place of the wide picture that stands at TO, SCALE times as large. SOFT is the radius of a disc. NIGHT is the light of
// the hall and LAMPS how much of its small lamps is on. SHINES: the main screen beside the picture, its edge, on which side it is and how much of it.
// CALM: an ellipse [x, y, width, height] behind the bright side of a face, where the light stays low.
// LIGHTS are nearer or farther than the hall: [x, y, radius, depth, strength, colour], depth 0 for the stars and 2 for what is close.
// SLABS is the glow of the library's stones, which the screen throws into the haze behind them, and PANNED how far they stand to the side in this view.
// BRASS: the frame of the window catches the light.
// PANE tints the window, which goes dark while the main screen is on, and LEVEL is the exposure of the room.
const teal = [.10, .62, .78], amber = [1, .46, .11], gold = [1, .50, .17], red = [1, .16, .06], clear = [1, 1, 1], tinted = [.20, .27, .36];
const rooms = {
  console: { at:[100, 130], to:[0, 0], scale:1.6, soft:21, night:.95, lamps:.55, level:.62, pane:clear, star:1, shines:[0, 0, 0], calm:[1090, 330, 150, 330],
    lights:[[74,700,40,1.6,.10,teal],[176,742,33,1.5,.08,amber],[262,690,23,1.3,.07,teal],[1330,742,26,1.1,.05,amber],[1430,756,30,1.3,.05,teal],[1548,690,58,2,.035,amber]] },
  // The star is cut by the upper left corner and the edge of the world runs above both heads. On the right the window ends, and his head stands before the dark wall.
  window: { brass:1, at:[1030, 190], to:[10, 8], scale:1.92, soft:31, night:0, lamps:.45, level:.27, pane:clear, star:.55, shines:[0, 0, 0], calm:[500, 440, 340, 250],
    lights:[[60,770,46,2,.05,amber],[1530,470,20,1,.025,teal],[1492,596,30,1.3,.045,amber],[1556,668,38,1.6,.05,teal],[1440,700,24,1.1,.04,amber],[150,800,34,1.7,.05,teal]] },
  // The same window at the beginning and at the end of a slow glide past the two.
  doubt: { brass:1, at:[1030, 190], to:[30, 8], scale:1.92, soft:31, night:0, lamps:.45, level:.27, pane:clear, star:.55, shines:[0, 0, 0], calm:[560, 440, 340, 250],
    lights:[[-70,770,46,2,.05,amber],[1370,470,20,1,.025,teal],[1262,596,30,1.3,.045,amber],[1290,668,38,1.6,.05,teal],[1170,700,24,1.1,.04,amber],[40,800,34,1.7,.05,teal]] },
  'doubt later': { brass:1, at:[1030, 190], to:[190, 8], scale:1.92, soft:31, night:0, lamps:.45, level:.27, pane:clear, star:.55, shines:[0, 0, 0], calm:[720, 440, 340, 250],
    lights:[[250,770,46,2,.05,amber],[1530,470,20,1,.025,teal],[1470,596,30,1.3,.045,amber],[1546,668,38,1.6,.05,teal],[1346,700,24,1.1,.04,amber],[312,800,34,1.7,.05,teal]] },
  'screen-her': { at:[14, 292], to:[0, 0], scale:2.55, soft:27, night:.8, lamps:.42, level:.62, pane:tinted, star:1, slabs:.085, shines:[1560, 1, 1], calm:[1070, 330, 160, 330],
    lights:[[58,664,42,1.7,.10,amber],[150,700,30,1.4,.09,teal],[238,742,24,1.2,.06,red],[1290,716,20,.9,.05,amber],[1356,738,20,.9,.05,teal]] },
  // Behind both of them lies the middle of the dark hall, low consoles under the tinted window.
  'screen-both': { at:[470, 300], to:[0, 0], scale:1.95, soft:30, night:.75, lamps:.5, level:.60, pane:tinted, star:.7, slabs:.045, panned:-800, shines:[0, 0, 0], calm:[800, 360, 330, 300],
    lights:[[92,706,36,1.6,.09,amber],[196,752,27,1.3,.08,teal],[786,690,30,1.5,.07,teal],[846,742,22,1.1,.06,amber],[1500,700,34,1.6,.08,teal],[1422,752,24,1.2,.06,amber]] },
  // The same place at the window, from farther right: the frame of the window stands behind his shoulder.
  'screen-him': { at:[1549, 420], to:[1330, 360], scale:2.12, soft:28, night:.7, lamps:.5, level:.32, pane:tinted, star:1, panned:-1700, shines:[40, -1, 1], calm:[470, 330, 150, 330],
    lights:[[1424,322,46,1.5,.20,gold],[1482,372,34,1.7,.09,amber],[1372,392,25,1.2,.08,gold],[1530,706,40,1.7,.07,teal],[1440,742,28,1.4,.07,amber],[210,730,20,.9,.04,teal]] },
};
// What a room does not say.
for (const one of Object.values(rooms)) Object.assign(one, { slabs:0, panned:0, brass:0, nightly:one.night ? 1 : 0, ...one });
const most = Math.max(...Object.values(rooms).map(({ lights }) => lights.length));

const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : a+(b-a)*t;
/** The lamps of a room, as the shader takes them. */
const lampsOf = lights => ({
  lights:new Float32Array(Array.from({ length:most }, (_, i) => lights[i]?.slice(0, 4) ?? [0, 0, 1, 0]).flat()),
  colours:new Float32Array(Array.from({ length:most }, (_, i) => lights[i] ? [...lights[i][5], lights[i][4]] : [0, 0, 0, 0]).flat()),
});
/** What the camera sees on its WAY, 0 to 1, from one place in the hall to another: the frame of the window goes evenly across the picture, and everything else goes with it. */
function between(a, b, way) {
  const frame = [1549, 420], placed = ({ at, to, scale }) => frame.map((v, i) => (v-at[i])*scale+to[i]), both = key => mix(a[key], b[key], way);
  // Two lamps of one colour are the same lamp. Of the others the first goes out before the second lights up.
  const out = [0, 0, 1, 0, 0, clear], lights = Array.from({ length:most }, (_, i) => {
    const one = a.lights[i] ?? out, next = b.lights[i] ?? out;
    if (one[5] === next[5]) return [...mix(one.slice(0, 5), next.slice(0, 5), way), one[5]];
    const share = 1-2*way;
    return share > 0 ? [...one.slice(0, 4), one[4]*share, one[5]] : [...next.slice(0, 4), -next[4]*share, next[5]];
  });
  return { ...Object.fromEntries(['soft','lamps','level','pane','star','calm','slabs','panned','brass','nightly'].map(key => [key, both(key)])), at:frame, to:mix(placed(a), placed(b), way), scale:1/mix(1/a.scale, 1/b.scale, way),
    night:a.night && b.night ? both('night') : a.night || b.night, shines:a.shines[2] ? [a.shines[0], a.shines[1], mix(1, b.shines[2], way)] : [b.shines[0], b.shines[1], way*b.shines[2]], lights };
}

// The wide picture by night, and in it her console and the small lamps of the hall as they burn by day. Nobody sits there: she is here, before us.
const sourceShader = `${room}
uniform sampler2D film;
uniform sampler2D hall;
uniform float nightly; // how much of the hall is seen as it is by night
uniform float lamps;
uniform vec3 pane;
uniform float star;
uniform sampler2D areas;
vec3 linear(vec3 c) { return pow(max(c,0.),vec3(2.2)); }
void main() {
  vec2 p = onPlate();
  vec3 day = linear(texture(film,uv).rgb), dark = linear(texture(hall,uv).rgb);
  float below = smoothstep(560.,592.,p.y);
  vec3 rgb = day;
  // By day the hall below the window is full of light; only its lamps and screens are left.
  float peak = max(day.r,max(day.g,day.b)), colour = peak-min(day.r,min(day.g,day.b));
  vec3 small = day*smoothstep(.10,.45,colour)*smoothstep(.12,.5,peak)*lamps;
  rgb = mix(mix(rgb,day*.10+small,below),dark,nightly);
  float her_ = smoothstep(1.,.72,length((p-vec2(262.,668.))/vec2(108.,128.)));
  rgb = mix(rgb,day*vec3(.10,.42,.55),her_);
  rgb = max(rgb,small*below);
  rgb *= mix(vec3(1.),pane,texture(areas,uv).r);
  rgb *= mix(1.,star,smoothstep(1.25,.95,length(p-vec2(1076.,198.6))/165.)*texture(areas,uv).r);
  color = vec4(pow(min(rgb,1.),vec3(1./2.2)),1.);
}`;

// What the shaders of the hall have in common: where it is in the picture, and what lies beyond the painting.
const hallAt = `
uniform sampler2D source;
uniform vec4 crop;
uniform float scale;
uniform vec3 shines;
uniform float brass;
const vec2 frame_ = vec2(1600.,900.);
vec3 linear(vec3 c) { return pow(max(c,0.),vec3(2.2)); }
// The hall at a place of the screen.
vec3 hall(vec2 p,float blur) {
  vec2 st = (crop.xy+(p-crop.zw)/scale)/frame_;
  // Beyond the painting lies the unlit wall beside the window.
  float ends = smoothstep(1.,.965,st.x)*smoothstep(0.,.035,st.x);
  // The frame between them has a brass edge.
  vec3 edge = vec3(.42,.19,.05)*exp(-pow((st.x-.968)/.0065,2.))*(.35+.65*smoothstep(.62,.1,st.y));
  return edge*brass+mix(vec3(.0045,.0062,.0088),linear(textureLod(source,vec2(st.x,1.-st.y),blur).rgb),ends);
}`;

// The hall through the round opening of the lens: what is bright spreads as a disc. So soft a picture is drawn small.
const taps = 90;
const blurShader = `${room}
${hallAt}
uniform float soft;
uniform vec2 shift;
uniform float finer;
void main() {
  vec2 far = vec2(uv.x,1.-uv.y)*frame_+shift;
  vec3 sum = vec3(0.);
  float whole = 0.;
  for (int i = 0; i < ${taps}; i++) {
    float r = sqrt((float(i)+.5)/${taps}.), a = 2.39996*float(i);
    vec3 c = hall(far+soft*r*vec2(cos(a),sin(a)),finer);
    float w = .82+.30*r*r, l = max(c.r,max(c.g,c.b));
    sum += c*(1.+3.*l*l)*w;
    whole += w;
  }
  // Bright discs go beyond white.
  color = vec4(pow(sum/whole/4.,vec3(1./2.2)),1.);
}`;

const scene = `${room}
${hallAt}
uniform sampler2D blurred;
uniform vec4 calm;
uniform vec4 lights[${most}];
uniform vec4 colours[${most}];
uniform vec2 breath;
uniform float seconds;
uniform float pixel;
uniform float dims;
uniform float glow;
uniform float level;
uniform float slabs;
uniform float panned;
// A light that is out of focus: a disc with a slightly brighter rim and the faint rings of ground glass. Towards the
// corners of the picture the barrel of the lens cuts into it.
float opened(vec2 p,vec2 at,float r) {
  vec2 d = p-at, out_ = (at-.5*frame_)/800.;
  float a = length(d)/r, w = max(.045,1.2*pixel/r), b = length(d+out_*r*.24)/(1.04*r);
  float body = smoothstep(1.+w,1.-w,a)*smoothstep(1.+w,1.-w,b);
  return body*(.52+.34*smoothstep(.30,.97,a)+.16*smoothstep(.88,.98,a)+.030*sin(a*26.)+.10*cloud(p*.05+at));
}
void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*frame_, far = p+breath*.8;
  vec3 rgb = 4.*linear(texture(blurred,uv).rgb);
  // A wide weak veil: light that is scattered in the glass and in the air of the bridge.
  vec3 wide = .25*(hall(far+vec2(70.,40.),5.)+hall(far+vec2(-70.,40.),5.)+hall(far+vec2(50.,-60.),5.)+hall(far+vec2(-50.,-60.),5.));
  float air = .55+.9*(.6*cloud(p*.0032+vec2(.035,.01)*seconds)+.4*cloud(p*.0081+vec2(-.05,.02)*seconds+5.));
  rgb += wide*.16*air;

  // ---- the main screen, just outside the picture, lights the haze from the side they look at
  if (shines.y != 0.) {
    // One feels where it is, but it is no object in the picture.
    float in_ = (p.x+breath.x*1.3-shines.x)*shines.y, tall = exp(-pow((p.y-330.)/360.,2.));
    rgb += vec3(1.,.66,.31)*shines.z*glow*air*tall*(.040*exp(min(0.,in_-60.)/210.)+.016*exp(min(0.,in_-60.)/480.));
  }

  // Behind the dark side of the head the air is a little lighter, so that its outline stands.
  if (shines.y != 0.) rgb += vec3(.0022,.0046,.0068)*shines.z*air*exp(-pow((p.x-800.+shines.y*430.)/250.,2.)-pow((p.y-350.)/330.,2.));

  // ---- the lit stones of the library, tall and pale gold, far out of focus. They pass slowly, as on the screen that she looks at.
  if (slabs > 0.) for (int k = 0; k < 6; k++) {
    float n = float(k), wide = 34.+13.*mod(n*2.,3.), at = mod(n*331.+90.*mod(n,2.)-15.*seconds+panned,1986.)-190., middle = 330.+70.*sin(n*2.4);
    vec2 d = (vec2(p.x+breath.x-.16*(p.y-middle),p.y)-vec2(at,middle))/vec2(wide,190.+34.*mod(n,3.));
    float stone = smoothstep(1.7,.3,abs(d.x))*smoothstep(1.45,.55,abs(d.y));
    rgb += vec3(1.,.62,.25)*slabs*glow*stone*(.55+.45*air)*(.6+.4*sin(n*1.7+1.));
  }

  // ---- near and far lights
  for (int i = 0; i < ${most}; i++) {
    vec4 one = lights[i], c = colours[i];
    if (c.a <= 0.) continue;
    vec2 at = one.xy-breath*(.4+1.6*one.w);
    if (abs(p.x-at.x) > 5.*one.z || abs(p.y-at.y) > 5.*one.z) continue;
    float own = one.w > .05 ? 1. : dims*.7+.3, breathes = 1.+.05*sin(seconds*(.5+.13*float(i))+float(i)*2.1);
    rgb += c.rgb*c.a*own*breathes*(opened(p,at,one.z)+.05*exp(-length(p-at)/(1.1*one.z))*smoothstep(5.,3.,length(p-at)/one.z));
  }

  // ---- behind the bright side of a face it stays quiet, and under the words it is dark
  rgb *= 1.-.62*exp(-pow(abs((p.x-calm.x)/calm.z),2.4)-pow(abs((p.y-calm.y)/calm.w),2.4));
  rgb *= mix(1.,.30,smoothstep(690.,850.,p.y));
  vec2 corner = (p-.5*frame_)/vec2(1000.,640.);
  rgb *= 1.-.42*dot(corner,corner);
  rgb = 1.-exp(-rgb*1.25*level);
  color = vec4(pow(max(rgb,0.),vec3(1./2.2))+dither(),1.);
}`;

/** The rooms behind the large faces. */
export function createFaceRooms(gl, compile, { small = false } = {}) {
  const paint = brush(gl, compile, scene), blur = brush(gl, compile, blurShader), gather = brush(gl, compile, sourceShader), byNight = createDarkBridge(gl, compile);
  // Half and less than half of the picture: the lens leaves nothing finer. Ten bits a colour, or the dark would show steps.
  const hall = target(gl, 800, 450), source = target(gl, 800, 450, true), blurred = target(gl, small ? 480 : 640, small ? 270 : 360, false, gl.RGB10_A2);
  let glass;
  function *prepare() { glass = glassMask(gl); }
  const own = inSteps([paint, blur, gather], prepare());
  const pass = Object.fromEntries(Object.entries(rooms).map(([name, { lights }]) => [name, lampsOf(lights)]));
  return {
    pictures: byNight.pictures,
    advance:textures => byNight.advance(textures) && own(),
    /** ROOM is one of those above. If the camera is still on its WAY there, 0 to 1, CAMEFROM is the room that it left. FILM the engine's picture of the bridge (800 wide is enough), SHUT how far the plates of the star are shut, STARLIGHT as in night-watch.mjs,
     *  GLOW how bright the main screen is. */
    draw(seconds, textures, { room:name, cameFrom, way = 1, film, shut = 0, starlight, glow = 1 }) {
      const { at, to, scale, soft, night, lamps, shines, calm, level, pane, star, slabs, panned, brass, nightly, lights } = way < 1 ? between(rooms[cameFrom], rooms[name], way) : rooms[name], dims = (1-.83*shut)**2.2;
      if (nightly) hall.fill(() => byNight.draw(seconds, textures, { film, starlight, light:night }));
      source.fill(() => gather.stroke({ film:{ image:film }, hall, areas:glass, nightly, lamps, pane, star }));
      // Somebody holds the camera: it breathes by a few pixels.
      const breath = [5.5*Math.sin(.47*seconds)+2.2*Math.sin(.91*seconds+1), 3.4*Math.sin(.39*seconds+2)+1.4*Math.sin(.83*seconds)];
      const where = { source, crop:[...at, ...to], scale, shines, brass };
      // As coarse a copy of the hall as the gaps between the samples of the disc.
      const finer = Math.max(0, Math.log2(soft*1.9/Math.sqrt(taps)/scale)-.4);
      blurred.fill(() => blur.stroke({ ...where, soft, shift:breath.map(v => .8*v), finer }));
      paint.stroke({ ...where, blurred, calm, breath, seconds, pixel:1600/gl.drawingBufferWidth, dims, glow, level, slabs, panned, ...way < 1 ? lampsOf(lights) : pass[name] });
    },
    release() { for (const one of [paint, blur, gather, byNight, hall, source, blurred, glass]) one?.release(); },
  };
}

import { createCathedralSheet } from './cathedral-sheet.mjs';
import { filmDetail } from './film-detail.mjs';
import { deskMaterials } from './night-desk-materials.mjs';
import { programsAhead } from './programs-ahead.mjs';
import { shellLook, shellPicture } from './shell-picture.mjs';
import { eye, lens, level, pane, sheet, things } from './night-desk-layout.mjs';

// Two cups on Sophia's console at night. Nothing in the picture moves but the lines on her panel, the steam and a slow drift of
// the camera. So the things on the desk were traced once, by tools/bake-night-desk.mjs, each into a part of one sheet. A frame
// lays them over each other, each shifted as far as its distance asks for. The star shines all the time in this shot.

// The panel's record shows the end of the longest burst of the count, 157 dims, and then a star that rests. The paper runs to the left under
// pens that stand still. COMB is where on it the burst ends and how far apart its dims stand there. After it the record of the hidden light begins, THIRD LINE is when.
// Places on the paper are counted from where it was under the pens at 0 s.
const paper = { speed:22, pens:446 }, comb = { ends:86, apart:10.9 }, thirdLine = 6.2, shotLasts = 8.3;

const vec = values => `vec3(${values.map(v => v.toFixed(5)).join(',')})`, vec2 = values => `vec2(${values.map(v => v.toFixed(1)).join(',')})`;
const thing = name => { const { box, corner, fine } = things[name]; return `Thing(vec4(${box.map(v => v.toFixed(1)).join(',')}),${vec2(corner)},${fine.toFixed(2)})`; };

function layer(name, cup = 0) {
  const { distances, distance, nearer = 0 } = things[name];
  return `lay(rgb,${thing(name)},${vec2(distances)},${distance-nearer}.,p,${cup});`;
}

const grains = `
float spot(vec2 c) { uvec2 q = uvec2(ivec2(c)); uint h = q.x*1597334677u+q.y*3812015801u; h ^= h>>16; h *= 2246822519u; h ^= h>>13; return float(h*3266489917u)*(1./4294967296.); }
float grain(vec2 p) { vec2 i = floor(p), f = p-i; f = f*f*(3.-2.*f); return mix(mix(spot(i),spot(i+vec2(1,0)),f.x),mix(spot(i+vec2(0,1)),spot(i+1.),f.x),f.y); }
`;

// The steam: thin sheets of droplets that the rising air bends and folds. Where one looks along a sheet it is dense, so each is
// drawn as the ridge of a slow noise that is itself carried along and bent, more and more the higher it has risen.
const steamInk = `#version 300 es
precision highp float; precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
${filmDetail}
${grains}
float soft(vec2 p) { return .62*grain(p)+.38*grain(mat2(1.5,1.1,-1.1,1.5)*p+5.); }
// A veil: air that turns in itself carries it along, first in broad folds, then in finer ones.
float veil(vec2 q, float number, float high) {
  vec2 a = q*vec2(.0170,.0078)+number*vec2(17.,31.);
  vec2 broad = vec2(soft(a*.9+vec2(.06*time,2.)),soft(a*.9+vec2(9.,-.05*time)))-.5;
  a += broad*vec2(2.3,1.1)*(.20+1.3*high);
  vec2 small = vec2(soft(a*2.6+vec2(3.,.10*time)),soft(a*2.6+vec2(-.08*time,14.)))-.5;
  a += small*vec2(.55,.35)*(.1+1.2*high);
  float n = soft(a), fold = 1.-smoothstep(0.,.17+.12*high,abs(n-.5));
  return .55*fold*fold*soft(a*3.+5.)*1.5+.42*smoothstep(.38,.72,n);
}
void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*vec2(1600.,900.); float high = (424.-p.y)/340.;
  if (high < 0. || high > 1.) { color = vec4(0.); return; }
  float x = p.x-1190.-high*high*34.*sin(.45*time-2.2*high)+16.*high; float wide = 50.+34.*high;
  vec2 q = vec2(x/(1.+.7*high),p.y+58.*time);
  float body = exp(-pow(abs(x)/wide,2.6));
  float some = .8*veil(q,1.,high)+.6*veil(q*1.3+vec2(0.,10.*time),2.3,high);
#ifdef FILM_DETAIL
  if (filmDetail()>0. && body>.004) {
    // Fold a finer wisp into each moving plume. Both are carried by
    // the authored draft. No independent noise in screen time.
    vec2 flow=q*vec2(.040,.015);
    float turn=soft(flow+4.3);
    float wisp=soft(vec2(flow.x+turn*2.6,flow.y)*2.3);
    float thread=exp2(-220.*(wisp-.46)*(wisp-.46));
    some*=.83+.33*turn+.61*thread;
  }
#endif
  // It comes in breaths, and thins out as it mixes with the air.
  some *= .30+1.1*smoothstep(.30,.68,grain(vec2(x*.012+4.,(p.y+58.*time)*.0095)));
  color = vec4(1.-exp(-1.7*some*body*smoothstep(0.,.10,high)*pow(1.-high,1.5)));
}`;

const film = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D sheet, steam;
uniform float time, drift, pan, pixel; // the size of a pixel in units
${filmDetail}
${grains}
${deskMaterials}
const vec2 sheetSize = ${vec2(sheet.size)};
// How far a dim has come at a place of the comb, 0 to 1 from one to the next.
float dipAt(float x) { float k = abs(fract(x)-.5); return smoothstep(.34,.10,k); }
vec3 exposed(vec3 c) { return 1.-exp(-c*1.32); }
vec3 beforeExposure(vec3 shown) { return -log(max(1.-shown,.004))/1.32; }
// A thing's picture in the sheet: the part of the frame that it holds, its first texel, and the texels for a unit.
struct Thing { vec4 box; vec2 corner; float fine; };
// What the screen shows there, and how much of the place it covers.
vec4 look(Thing a, vec2 p) {
  vec2 q = clamp((p-a.box.xy)*a.fine,vec2(.5),floor(a.box.zw*a.fine+.5)-.5)+a.corner;
  vec4 c = textureLod(sheet,vec2(q.x,sheetSize.y-q.y)/sheetSize,log2(max(1.,a.fine*pixel))); return vec4(c.rgb*c.rgb,c.a);
}
bool holds(Thing a, vec2 p) { vec2 q = (p-a.box.xy)/a.box.zw; return all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(1.))); }
// Lays one thing over the picture, each part of it shifted by its own distance. USUAL is where the thing stands, FAR the
// corner of the picture of its distances.
void lay(inout vec3 rgb, Thing a, vec2 far, float usual, vec2 p, int cup) {
  vec2 at = vec2(p.x-pan+drift*${lens}./usual,p.y);
  if (any(lessThan(at,a.box.xy-20.)) || any(greaterThan(at,a.box.xy+a.box.zw+20.))) return;
  float z = usual-128.+255.*textureLod(sheet,vec2(far.x+clamp((at.x-a.box.x)*a.fine*.25,.5,a.box.z*a.fine*.25-.5),sheetSize.y-far.y-clamp((at.y-a.box.y)*a.fine*.25,.5,a.box.w*a.fine*.25-.5))/sheetSize,0.).g;
  at.x = p.x-pan+drift*${lens}./z;
  if (holds(a,at)) {
    vec4 c = look(a,at);
#ifdef FILM_DETAIL
    if (filmDetail()>0. && cup!=0) c.rgb=glaze(c.rgb,at,cup==2);
#endif
    rgb = mix(rgb,c.rgb,c.a);
  }
}
const vec3 paneAt = ${vec(pane.at)}, paneAlong = ${vec(pane.along)}, paneUp = ${vec(pane.up)};
const vec2 paneSize = ${vec2(pane.size)};
// Where the panel is met behind a place of the frame, in units along it and up it.
vec2 onPane(vec2 p, float upside, out float z) {
  vec3 o = vec3(drift,${eye}.,0.), d = vec3((p.x-pan-800.)/${lens}.,upside*(${level}.-p.y)/${lens}.,1.); o.y *= upside;
  vec3 n = cross(paneAlong,paneUp), h = o+d*dot(paneAt-o,n)/dot(d,n); z = h.z; h -= paneAt; return vec2(dot(h,paneAlong),dot(h,paneUp));
}
// A thin line of light as wide as the lens blurs it.
float stroke(float d, float blur) { float w = blur*blur+2.2; return exp(-d*d/w)*2.0/sqrt(w)+.10*exp(-abs(d)/(blur*2.6)); }
vec3 traces(vec2 q, float blur) {
  const float pen = ${paper.pens}.;
  // Where on the paper this is.
  float there = q.x-pen+${paper.speed}.*time;
  float drawn = smoothstep(pen+blur,pen-blur,q.x)*smoothstep(20.,44.,q.x);
  float line;
  // Out of focus the dims of the burst run into one another.
  if (blur > 6. && there < ${comb.ends}.) line = .30*stroke(max(0.,abs(q.y-264.)-28.),blur);
  else {
    // The nearest piece of the line, or its steep parts would throw a glow far up and down.
    float near = 1e9, high = 0.; vec2 last = vec2(0.), step_ = vec2(there < ${comb.ends+3}. ? .72 : 1.2,0.);
    for (int i = -7; i <= 7; i++) {
      float s = min(float(i)*step_.x,pen-q.x+float(i)*.01), x = there+s; vec2 b = vec2(s,292.-(x < ${comb.ends}. ? 56.*dipAt((x-${comb.ends}.)/${comb.apart.toFixed(1)}) : 0.)-q.y);
      if (i > -7) { vec2 w = b-last; near = min(near,length(last+w*clamp(-dot(last,w)/dot(w,w),0.,1.))); }
      last = b;
    }
    // The dims stand close, so the pen draws finer there.
    line = there < ${comb.ends}. ? .62*stroke(near,1.1) : stroke(near,blur);
  }
  vec3 c = vec3(.42,.92,1.)*1.45*line*drawn;
  c += vec3(.045,.22,.95)*1.9*stroke(q.y-172.,blur)*drawn;
  c += vec3(.16,.85,.42)*1.25*stroke(q.y-96.,blur)*smoothstep(-blur,blur,there-${(paper.speed*thirdLine).toFixed(1)})*drawn;
  // The pens are small points of light, one under the other.
  float tip = blur*blur+5., x = (q.x-pen)*(q.x-pen);
  c += vec3(.7,.97,1.)*2.2*exp(-(x+pow(q.y-292.,2.))/(tip*1.6))+vec3(.18,.42,1.)*1.7*exp(-(x+pow(q.y-172.,2.))/(tip*1.6));
  if (time > ${thirdLine}) c += vec3(.35,1.,.6)*1.6*exp(-(x+pow(q.y-96.,2.))/(tip*1.6));
  return c;
}
${shellLook}
/** The ball at Q, 1 at the shell, y down, as the lens blurs it: light over how much it covers. */
vec4 starBehind(vec2 q) {
  const float wide = .125; vec4 sum = vec4(0.);
  for (int i=0; i<40; i++) {
    float a = 2.39996*float(i), s = wide*sqrt((float(i)+.5)/40.);
    vec4 seen = shellBlurred((q+s*vec2(cos(a),sin(a)))*vec2(1.,-1.),3.5); if (seen.a > 0.) sum += vec4(-log(1.-min(seen.rgb/seen.a,vec3(.985)))*seen.a,seen.a);
  }
  return sum/40.*vec4(vec3(.85,.80,.78),1.);
}
void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*vec2(1600.,900.);
  vec3 rgb = beforeExposure(look(${thing('far')},vec2(p.x-pan,p.y)).rgb);
  // The star in its shell, out of focus. It is the real one, and every point of it spreads to a disc in the lens. Below, the edge of the world stands before it.
  vec2 off = vec2(p.x-pan,p.y)-vec2(1311.,182.); float r = length(off)/128., before = smoothstep(26.,-26.,p.y-(283.-.20*off.x));
  vec4 net = r < 1.5 ? starBehind(off/128.) : vec4(0.);
  rgb = mix(rgb,net.rgb/max(net.a,.001),net.a*before)+vec3(.26,.115,.022)*exp(-max(0.,r-.9)*2.6)*mix(.35,1.,before);
  // The desk lies flat: every row has its distance.
  if (p.y > ${things.desk.box[1]}.) {
    float z = ${eye*lens}./(max(p.y,556.)-${level}.);
    vec2 desk=vec2(p.x-pan+drift*${lens}./z,p.y);
    vec4 c = look(${thing('desk')},desk);
#ifdef FILM_DETAIL
    if (filmDetail()>0.) c.rgb=waxedWood(c.rgb,desk,z);
#endif
    rgb = mix(rgb,beforeExposure(c.rgb),c.a);
    // It mirrors the lines of the panel, softly and only where the housing does not stand before them.
    float far; vec2 g = onPane(p,-1.,far);
    if (g.y > -30. && g.y < paneSize.y && g.x > 0. && g.x < paneSize.x) rgb += traces(g,13.)*.085*smoothstep(-20.,30.,g.y)*smoothstep(0.,14.,g.x)*smoothstep(0.,14.,paneSize.x-g.x);
  }
  // The panel's glass: it darkens what lies behind it and glows a little by itself.
  float z; vec2 g = onPane(p,1.,z), e = min(g,paneSize-g); float soft = 3.6, pane = smoothstep(-soft,soft,min(e.x,e.y));
  if (pane > 0.) {
    float grid = 0.; vec2 m = abs(fract(g/vec2(50.,40.)+.5)-.5)*vec2(50.,40.); grid = exp(-m.x*m.x/9.)+exp(-m.y*m.y/9.);
    float rim = exp(-min(e.x,e.y)/16.);
    vec3 glow = vec3(.0035,.020,.027)*(.55+.9*g.y/paneSize.y)+vec3(.004,.022,.028)*grid*.42+vec3(.012,.055,.066)*rim*.5;
    // The window lies as a faint gleam in the glass.
    float gleam = smoothstep(.0,.5,g.x/paneSize.x-.35*g.y/paneSize.y-.25)*smoothstep(1.1,.6,g.x/paneSize.x-.35*g.y/paneSize.y);
    // Fine marks along two edges, the cut edge of the glass that carries the light, and where a finger has wiped it.
    float tick = smoothstep(1.7,.4,abs(fract(g.x/12.5+.5)-.5)*12.5)*smoothstep(1.,-1.,abs(g.y-21.)-(mod(floor(g.x/12.5+.5),4.) < .5 ? 5.5 : 2.6))*step(40.,g.x)*step(g.x,paneSize.x-40.);
    tick += smoothstep(1.7,.4,abs(fract(g.y/10.+.5)-.5)*10.)*smoothstep(1.,-1.,abs(g.x-24.)-(mod(floor(g.y/10.+.5),4.) < .5 ? 5.5 : 2.6))*step(40.,g.y)*step(g.y,paneSize.y-30.);
    float smear = .55*smoothstep(.38,.85,grain(mat2(.9,.42,-.42,.9)*g*vec2(.010,.021)+3.)*.7+.3*grain(mat2(.9,.42,-.42,.9)*g*vec2(.03,.12)))*smoothstep(0.,60.,min(e.x,e.y));
    vec3 marks = vec3(.03,.20,.25)*tick*.8+vec3(.05,.36,.44)*exp(-pow((min(e.x,e.y)-1.5)/1.8,2.))*(.35+.65*g.y/paneSize.y)+smear*(vec3(.010,.016,.018)+vec3(.050,.028,.012)*g.x/paneSize.x);
    vec3 glass = rgb*.42+glow+vec3(.030,.016,.007)*gleam+marks+traces(g,2.7)*smoothstep(0.,10.,min(e.x,e.y));
    rgb = mix(rgb,glass,pane);
  }
  rgb = exposed(rgb);
  ${layer('pane')}
  ${layer('bird')}
  ${layer('cold', 1)}
  ${layer('fresh', 2)}
  // Steam scatters the light onwards, so it shines most right before the star.
  vec2 at = vec2(p.x-pan+drift*${lens}./1139.,p.y); float s = texture(steam,vec2(at.x/1600.,1.-at.y/900.)).r;
  float lit = .30+.95*exp(-length(at-vec2(1270.,220.))/190.);
  rgb = 1.-(1.-rgb*(1.-.10*s))*exp(-vec3(1.,.63,.31)*s*lit*1.25);
  color = vec4(rgb,1.);
  // Half a step of noise keeps the dark slopes from showing bands.
  color.rgb += (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
}`;

export function createNightDesk(gl, compile, { small = false, targetWidth, fineFrame = () => false } = {}) {
  const empty = gl.createVertexArray();
  const programs = programsAhead(gl, compile, { show:[film], vapour:[steamInk] }), shell = createCathedralSheet(gl, compile);
  const own = new Map();
  let steam, buffer, steamWide, steamHigh;
  function sizeSteam(width) {
    const wide = small ? 640 : width >= 2560 ? 1920 : 1200;
    if (wide === steamWide) return;
    steamWide = wide;
    steamHigh = wide*9/16;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, steam);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, wide, steamHigh, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  }
  function makeRoomForSteam() {
    steam = gl.createTexture(); buffer = gl.createFramebuffer();
    sizeSteam(targetWidth);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    const screen = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, steam, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, screen);
  }
  return {
    pictures:['night-desk','space'],
    advance() { if (!steam) makeRoomForSteam(); const there = shell.advance(); return programs.advance() && there; },
    /** SECONDS are those of the panel's record, which began before the shot does. */
    draw(seconds, textures) {
      const screen = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT), before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
      // Its plates stay open, so only the face of the star moves.
      own.set('space', textures.get('space')); shell.expose(own, 0, 256, false, seconds);
      gl.bindFramebuffer(gl.FRAMEBUFFER, screen); gl.viewport(...view);
      for (const off of [gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.BLEND]) gl.disable(off);
      sizeSteam(fineFrame() ? view[2] : 0);
      gl.colorMask(true, true, true, true); gl.bindVertexArray(empty);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.viewport(0, 0, steamWide, steamHigh); programs.use('vapour'); gl.uniform1f(programs.at('vapour', 'time'), seconds+20); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, screen); gl.viewport(...view); programs.use('show');
      [['steam', steam], ['sheet', textures.get('night-desk')], [shellPicture, own.get(shellPicture)]].forEach(([name, picture], unit) => { gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D, picture); gl.uniform1i(programs.at('show', name), unit); });
      // The film holds the picture longer than the shot was planned, so the drift goes on.
      const drift = -20+40*Math.min(1.75, Math.max(-.1, seconds/shotLasts));
      for (const [name, value] of Object.entries({ time:seconds, drift, pan:.4*drift, pixel:1600/view[2] })) gl.uniform1f(programs.at('show', name), value);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(before); gl.activeTexture(gl.TEXTURE0);
    },
    release() {
      programs.release(); shell.release();
      gl.deleteTexture(steam); gl.deleteFramebuffer(buffer); gl.deleteVertexArray(empty);
    },
  };
}

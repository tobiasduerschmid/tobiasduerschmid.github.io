import { uniformLocation } from './shader-program.mjs';
import { aim, outsideVertex, shipInPicture } from './orbit-view.mjs';
import { focal, shipView } from './night-voyage-path.mjs';
import { createWanderer } from './wanderer.mjs';
import { steel } from './wanderer-steel.mjs';
import { filmDetail } from './film-detail.mjs';

// The ship in the first picture of the clip. She lies in the shadow of the world: the aurora below throws a soft green light on her belly, the sky a hint
// of blue on her back, and everything else is her own: rows of warm windows, running lights, and lamps on her name. She is drawn by herself, twice as fine
// as the picture, and then laid into it.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
const nightFragment = `${head}
in vec3 eye;
in vec3 aboard;
in vec2 local;
flat in float material;
flat in float shade;
uniform sampler2D ship;
uniform vec2 size;
uniform mat3 look;
uniform float time;
uniform float glows, sunk; // how strong the aurora is below her, and how far she has sunk into the dark
out vec4 color;
${filmDetail}
float chance(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main() {
  vec3 flat_ = normalize(cross(dFdx(aboard),dFdy(aboard))), n = normalize(cross(dFdx(eye),dFdy(eye))), view = normalize(-eye); if (dot(n,view) < 0.) { n = -n; flat_ = -flat_; }
  vec3 c = texture(ship,gl_FragCoord.xy/size).rgb; float blue = smoothstep(.02,.25,c.b-c.r), plate = dot(c,vec3(.3,.55,.15)); plate = .13+1.15*plate;
  float edge = pow(1.-max(0.,dot(n,view)),3.), down = max(0.,-n.y), up = max(0.,n.y);
  // From below the aurora, a wide soft light. Along her edges steel mirrors what is behind her.
  // The curtains wander, and their light wanders along her keel.
  float wanders = .62+.30*sin(aboard.z*.0062-.55*time)+.20*sin(aboard.z*.0137+.38*time+2.);
  vec3 green = vec3(.10,.92,.52)*glows*wanders, seen = plate*(green*(1.25*pow(down,1.5)+.012)+vec3(.050,.095,.20)*(.045+.13*up*up));
  seen += edge*(green*.95*smoothstep(.0,-.8,n.y)+vec3(.13,.21,.36)*smoothstep(.25,.9,n.y))*(.35+.65*plate);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // The brightest stripe of the curtain is reflected from below. Its
    // colour travels over the plates with the same light as the aurora.
    vec3 ray = reflect(-view,n);
    float reflected = exp2(-28.*pow(abs(ray.y+.32+.07*ray.x),2.));
    float edgeLight = mix(.28,1.,edge)*(1.-blue);
    seen += edgeLight*plate*(.33*green*reflected+vec3(.075,.145,.29)*up*up);
    seen += .092*c*vec3(.42,.69,1.)*(.28+.72*up);
  }
#endif
  // People live here: rows of small windows, most of them warm, some rooms dark.
  float foot = max(.2,.5*(length(dFdx(aboard))+length(dFdy(aboard)))); vec3 warm = vec3(0.);
  if (material == 5. || material == 19.) warm += vec3(1.,.44,.12)*2.*step(.22,chance(floor(vec2(local.x*.5,3.))))*(aboard.y > 95. ? 1.7 : 1.);
  if (abs(flat_.y) < .5 && material != 4. && aboard.z > 150. && aboard.z < 1500.) {
    vec2 cell = vec2(23.,17.), at = vec2(aboard.z,aboard.y), id = floor(at/cell), q = (fract(at/cell)-.5)*cell; float on = chance(id+.5*floor(id.x/7.)), row = step(.42,chance(vec2(id.y,floor(id.x/9.))));
    float wide = max(3.2,.60*foot), tall = max(2.2,.60*foot), pane = exp(-pow(q.x/wide,2.)-pow(q.y/tall,2.))*min(1.,3.2*2.2/(wide*tall)*2.2);
    warm += mix(vec3(1.,.38,.09),vec3(1.,.58,.25),chance(id+9.))*(chance(id+4.) > .96 ? vec3(.35,.8,1.6) : vec3(1.))*pane*row*step(.46,on)*(3.4+6.*chance(id+2.));
    // What falls out of them lies on the plates around.
    seen += plate*vec3(1.,.50,.18)*.05*row*step(.46,on);
  }
  // Her name, with lamps on it.
  if (material == 23. && shade > .5) warm += vec3(1.,.60,.24)*2.9;
  seen += c*blue*1.1+vec3(1.,.64,.30)*plate*.42*exp(-pow((aboard.z-1112.)/62.,2.))*smoothstep(.2,.8,abs(flat_.x));
  color = vec4((1.-exp(-1.32*(seen+warm)))*sunk,1.);
}`;
// Running lights: two white ones that flash twice, at the bow and over the stern, a red one on the mast that breathes, and faint ones along the flank.
const lights = [[0, 22, 1648, 0], [0, 118, 300, 1], [0, 196, 1004, 2], [116, 26, 640, 3], [122, -6, 470, 3], [118, -40, 40, 4]];
const lampVertex = `${head}
uniform mat3 look;
uniform vec3 from;
uniform float time, pixel, sunk;
out vec3 light;
const vec4 lights[${lights.length}] = vec4[](${lights.map(l => `vec4(${l.map(v => v.toFixed(1)).join(',')})`).join(',')});
float flash(float late) { float s = mod(time-late,2.6); return exp(-s/.07)+(s > .22 ? .8*exp(-(s-.22)/.09) : 0.); }
void main() {
  vec4 l = lights[gl_VertexID]; vec3 e = (l.xyz-from)*look; gl_Position = vec4(e.xy*${focal.toFixed(1)}/vec2(800.,450.),0.,e.z);
  light = (l.w == 0. ? vec3(.88,.93,1.)*flash(.9) : l.w == 1. ? vec3(.88,.93,1.)*flash(1.5) : l.w == 2. ? vec3(1.,.20,.10)*(.15+.85*pow(.5+.5*sin(2.3*time),5.)) : l.w == 3. ? vec3(1.,.72,.40)*.22 : vec3(.12,1.,.45)*.35)*sunk;
  gl_PointSize = 26./pixel;
}`;
const lampFragment = `${head}
in vec3 light;
out vec4 color;
void main() { vec2 q = gl_PointCoord*2.-1.; float r = dot(q,q); color = vec4(1.-exp(-1.32*light*max(0.,3.2*exp(-120.*r)+.14*exp(-9.*r)-.0002)),1.); }`;
const layVertex = `${head}
uniform vec4 part; // the lower left corner of her part of the picture and its size, from -1 to 1
out vec2 at;
const vec2 corners[6] = vec2[6](vec2(0.),vec2(1.,0.),vec2(1.),vec2(0.),vec2(1.),vec2(0.,1.));
void main() { at = corners[gl_VertexID]; gl_Position = vec4(part.xy+at*part.zw,0.,1.); }`;
const layFragment = `${head}
in vec2 at;
uniform sampler2D ship;
out vec4 color;
void main() { vec2 d = .5*fwidth(at)-.28/vec2(textureSize(ship,0)), e = vec2(d.x,-d.y); color = .25*(textureLod(ship,at+d,0.)+textureLod(ship,at-d,0.)+textureLod(ship,at+e,0.)+textureLod(ship,at-e,0.)); }`;

export const shipPictures = ['yard', 'alloy', 'machinery', 'hull'];
const plain = { expose() {}, place:() => false };

/** HULL is the ship of uploadShip. */
export function createNightShip(gl, compile, { hull, small = false }) {
  let view, rooms, part, shadow; const dense = small ? 1 : 2, place = (pass, name) => uniformLocation(gl, pass, name), made = [], known = (_, ...code) => { const pass = compile(gl, ...code); made.push(pass); return pass; };
  const wanderer = createWanderer(gl, known, plain, { ship:hull, vertexSource:outsideVertex, aim:pass => aim(gl, pass, view), within:small ? undefined : () => shipInPicture(view), finish:small ? undefined : steel });
  const night = known(gl, nightFragment, outsideVertex), lamps = known(gl, lampFragment, lampVertex), lay = known(gl, layFragment, layVertex);
  function makeRooms(width, height) {
    if (rooms?.width === width && rooms.height === height) return; leaveRooms();
    const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    rooms = { width, height, depth, sheets:[0, 1].map(() => {
      const image = gl.createTexture(), frame = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, image); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return { image, frame };
    }) };
  }
  function leaveRooms() { if (!rooms) return; gl.deleteRenderbuffer(rooms.depth); for (const { image, frame } of rooms.sheets) { gl.deleteTexture(image); gl.deleteFramebuffer(frame); } rooms = undefined; }
  return {
    /** Draws her by herself. Call it before the picture is begun. GLOWS is how strong the aurora is below her, SUNK 1 as long as she can be seen. */
    expose(seconds, textures, { glows, sunk }) {
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; view = shipView(seconds);
      const [l, b, r, t] = shipInPicture(view), low = [l, b].map((v, i) => Math.max(0, Math.floor(.5*(v+1)*[W, H][i])-4)), wide = 64*Math.ceil((.5*(r+1)*W+4-low[0]+48)/64), tall = 32*Math.ceil((.5*(t+1)*H+4-low[1]+24)/32);
      makeRooms(wide*dense, tall*dense); part = [2*low[0]/W-1, 2*low[1]/H-1, 2*wide/W, 2*tall/H];
      wanderer.expose(40+seconds, textures, 4, false);
      const [alone, lit] = rooms.sheets, begin = sheet => { gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame); gl.viewport(-low[0]*dense, -low[1]*dense, W*dense, H*dense); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); };
      begin(alone); wanderer(40+seconds, textures, 4, false);
      // Her shadow is a large picture that the wanderer keeps to herself. It is still bound, so it can be given back in the end.
      if (!shadow) { gl.activeTexture(gl.TEXTURE4); shadow = gl.getParameter(gl.TEXTURE_BINDING_2D); }
      begin(lit); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.useProgram(night.program); aim(gl, night, view);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, alone.image); gl.uniform1i(place(night, 'ship'), 0); gl.uniform2f(place(night, 'size'), rooms.width, rooms.height); gl.uniform1f(place(night, 'amount'), 1); gl.uniform1f(place(night, 'phase'), 4); gl.uniform1f(place(night, 'time'), 40+seconds); gl.uniform1f(place(night, 'glows'), glows); gl.uniform1f(place(night, 'sunk'), sunk);
      gl.bindVertexArray(hull.vao); gl.drawArrays(gl.TRIANGLES, 0, hull.resting); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
    },
    /** Lays her into the picture. */
    draw(seconds, { sunk }) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(lay.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rooms.sheets[1].image); gl.uniform1i(place(lay, 'ship'), 0); gl.uniform4fv(place(lay, 'part'), part); gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.useProgram(lamps.program); gl.uniformMatrix3fv(place(lamps, 'look'), false, view.look); gl.uniform3fv(place(lamps, 'from'), view.from); gl.uniform1f(place(lamps, 'time'), seconds); gl.uniform1f(place(lamps, 'pixel'), 1600/gl.drawingBufferWidth); gl.uniform1f(place(lamps, 'sunk'), sunk); gl.drawArrays(gl.POINTS, 0, lights.length); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() { leaveRooms(); if (shadow) gl.deleteTexture(shadow); for (const { program } of made) gl.deleteProgram(program); },
  };
}

// The dark hall of the bridge as a space with depth, in which pictures of the library hang as light: shelves of thin glass, one for each flash that the ship has kept. Everything in it is a flat
// panel that looks at us, near or far, sharp or not, over a polished deck that mirrors it. The camera never turns, it only travels, so a painted face can stand in the same space.
// Places are [to the right, down, away] as in standsAt: what stands one unit away shows 1000 units of the layout for each of its own.
import { brush, inSteps } from '../bridge-room.mjs';
import { isRehearsal } from '../first-draws.mjs';
import { layout } from '../film-stage.mjs';

/** The glass that a row hangs on is so thick. */
const thick = .045;
/** So many rows are kept on the graphics card, and so large. A row is much wider than high. */
export const kept = { layers:24, wide:2048, high:240 };
const { width:W, height:H } = layout, scale = 1000, numbers = 16;

// Keeps one row. Where a second picture of it without the one shape is given, the difference is that shape, exactly as it is carved. It goes into alpha.
const keepShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D picture, bare;
uniform vec4 region; // left, low, width and height of the row in its picture, from 0 to 1
uniform vec4 shape;  // where the shape may stand in the row: left, low, right, high
uniform float marked;
// The shadow of a carving belongs to it, so the places around count a little, too.
float differsNear(vec2 at,vec2 step_) {
  float most = 0.;
  for (int i=0;i<5;i++) { vec2 near = at+1.5*step_*(i == 0 ? vec2(0.) : i == 1 ? vec2(1.,0.) : i == 2 ? vec2(-1.,0.) : i == 3 ? vec2(0.,1.) : vec2(0.,-1.)); vec3 d = abs(texture(picture,near).rgb-texture(bare,near).rgb); most = max(most,max(d.r,max(d.g,d.b))); }
  return smoothstep(.03,.12,most);
}
void main() {
  vec2 at = region.xy+uv*region.zw;
  vec3 seen = texture(picture,at).rgb;
  float other = 0.;
  vec2 in_ = smoothstep(shape.xy-.012,shape.xy+.004,uv)*smoothstep(shape.zw+.012,shape.zw-.004,uv);
  if (marked > 1.5) other = in_.x*in_.y;
  else if (marked > .5) {
    // Whether the shape is there is asked at sixteen places around, and the share of those that say yes makes its edge soft over two or three pixels.
    vec2 step_ = vec2(1.)/vec2(textureSize(picture,0));
    for (int i=0;i<16;i++) other += differsNear(at+step_*(.45+1.5*sqrt(float(i)/15.))*vec2(cos(2.4*float(i)),sin(2.4*float(i))),step_)/16.;
    other = smoothstep(.12,.92,other)*in_.x*in_.y;
  }
  color = vec4(seen,other);
}`;

const panelVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 place; // its middle on the layout, and half its size
layout(location=1) in vec4 part;  // which part of the picture it shows: left, low, width, height; of a lamp its colour
layout(location=2) in vec4 look;  // the row, how bright it is, how far out of focus in units of the layout, how much it hides what is behind it
layout(location=3) in vec4 marks; // how deep it lies in the shade, how bright its one shape is, how strong the edge of the glass, and 1 where only the shape is shown, or else minus the share by which the back of the glass looks smaller
out vec2 at, inside, behind; // BEHIND is the place on the back of the glass
flat out vec4 of, kind, more;
flat out vec2 halves;
void main() {
  vec2 off = vec2(place.x-${W/2}.,${H/2}.-place.y)*min(0.,marks.w);
  vec2 corner = vec2(gl_VertexID%2,gl_VertexID/2)*2.-1., half_ = place.zw+look.z+2.+abs(off);
  inside = corner*half_;
  behind = inside-off;
  at = part.xy+part.zw*(.5+.5*inside/place.zw);
  of = part; kind = look; more = marks; halves = place.zw;
  gl_Position = vec4((place.x+inside.x)/${W/2}.-1.,1.-(place.y-inside.y)/${H/2}.,0.,1.);
}`;
// How much of the soft disc of the lens lies on the glass, and the four other places on that disc from which light comes.
const lens = `
uniform float pixel; // how many units of the layout one pixel is wide
float onGlass(vec2 inside,vec2 halves,float blur) { vec2 over=clamp(.5+.5*(halves-abs(inside))/max(blur,.6*pixel),0.,1.); over=over*over*(3.-2.*over); return over.x*over.y; }
float line(vec2 inside,vec2 halves,float blur) { vec2 off=halves-abs(inside); float soft=.55*pixel+.5*blur, near=min(off.x,off.y); return exp(-near*near/(2.*soft*soft))*min(1.,.9*pixel/soft); }
float edgeOf(vec2 inside,vec2 halves,float blur) { vec2 off=halves-abs(inside); float soft=max(blur,.6*pixel); return smoothstep(1.2+pixel+soft,.2,min(off.x,off.y))*min(1.,1.5*pixel/soft); }`;
const rowFragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 at, inside, behind;
flat in vec4 of, kind, more;
flat in vec2 halves;
out vec4 color;
uniform sampler2DArray rows;
${lens}
void main() {
  if (kind.x < -.5) { // a small lamp far away: the lens makes a disc of it
    float wide=halves.x+kind.z, r=length(inside);
    color=vec4(of.rgb*kind.y*clamp((wide-r)/(.10*wide+pixel)+.5,0.,1.)*(.82+.18*r/wide),0.);
    return;
  }
  vec2 fine=vec2(max(1.,.8*kind.z/pixel)), dx=dFdx(at)*fine, dy=dFdy(at)*fine, reach=.25*kind.z/halves*of.zw;
  vec4 seen=textureGrad(rows,vec3(at,kind.x),dx,dy);
  // Out of focus the picture is read from its smaller copies, at five places, so that nobody sees their squares.
  if (kind.z > 2.) seen=.2*(seen+textureGrad(rows,vec3(at+reach*vec2(1.,.4),kind.x),dx,dy)+textureGrad(rows,vec3(at+reach*vec2(-.4,1.),kind.x),dx,dy)+textureGrad(rows,vec3(at+reach*vec2(-1.,-.4),kind.x),dx,dy)+textureGrad(rows,vec3(at+reach*vec2(.4,-1.),kind.x),dx,dy));
  float covered=onGlass(inside,halves,kind.z), grey=dot(seen.rgb,vec3(.30,.55,.15));
  // In the shade gold is gone, and only the blue of the night lies on the stone.
  vec3 stone=mix(seen.rgb*kind.y,grey*vec3(.30,.35,.50)*min(1.,kind.y),more.x), shape=seen.rgb*more.y;
  vec3 light=more.w > .5 ? shape*seen.a : mix(stone,shape,seen.a*min(1.,more.y));
  // The light of the picture runs in the glass and comes out at its edges: bright beside a bright stone, weak beside a gap. One sees the edge in front, the one at the back, and the narrow side between them.
  vec2 back=halves*(1.+min(0.,more.w));
  vec3 held=textureLod(rows,vec3(clamp(at,of.xy+.01*of.zw,of.xy+.99*of.zw),kind.x),5.).rgb;
  held=mix(held*kind.y,vec3(.30,.35,.50)*dot(held,vec3(.30,.55,.15))*min(1.,kind.y),more.x)+vec3(.10,.07,.03);
  float side=abs(covered-onGlass(behind,back,kind.z)), front=line(inside,halves,kind.z), rear=line(behind,back,kind.z);
  color=vec4(light*covered+held*(1.7*front+.55*rear+.28*side)*more.z,covered*kind.w);
}`;
const pictureFragment = `#version 300 es
precision highp float;
in vec2 at, inside;
flat in vec4 of, kind, more;
flat in vec2 halves;
out vec4 color;
uniform sampler2D picture;
uniform vec3 tint, rim;
${lens}
// Light that is stronger than a screen can show gets paler, but it keeps its colour. If each of its three parts simply ended at its most, gold would have a yellow rim.
vec3 onFilm(vec3 light) { float most=max(light.r,max(light.g,light.b)), over=max(0.,most-1.); return light/max(1.,most)+(1.-light/max(1.,most))*(.72*over/(1.+over)); }
// Light is added up as light, not as the colours of a screen. So a bright point out of focus stays a bright disc.
vec4 kept(vec2 at,vec2 dx,vec2 dy) { vec4 seen=textureGrad(picture,at,dx,dy); return vec4(seen.rgb*seen.rgb*seen.a,seen.a); }
void main() {
  // A picture that is sharp is read a little finer than its pixels, or it would get softer here.
  vec2 fine=vec2(max(.6,.9*kind.z/pixel)), dx=dFdx(at)*fine, dy=dFdy(at)*fine, reach=.42*kind.z/halves*of.zw;
  vec4 seen=kept(at,dx,dy);
  // Out of focus every point becomes the disc of the lens, which is asked at thirteen places. With fewer of them one sees squares.
  if (kind.z > 1.) seen=(seen+kept(at+reach*vec2(.45,.10),dx,dy)+kept(at+reach*vec2(-.14,.44),dx,dy)+kept(at+reach*vec2(-.42,-.18),dx,dy)+kept(at+reach*vec2(.10,-.45),dx,dy)
    +kept(at+reach*vec2(.80,.46),dx,dy)+kept(at+reach*vec2(.18,.91),dx,dy)+kept(at+reach*vec2(-.60,.71),dx,dy)+kept(at+reach*vec2(-.93,.04),dx,dy)
    +kept(at+reach*vec2(-.58,-.73),dx,dy)+kept(at+reach*vec2(.16,-.92),dx,dy)+kept(at+reach*vec2(.78,-.50),dx,dy)+kept(at+reach*vec2(.93,-.02),dx,dy))/13.;
  seen.rgb=sqrt(seen.rgb/max(seen.a,1e-4))*seen.a;
  float covered=onGlass(inside,halves,kind.z);
  // A picture that is no panel but a view runs out into the dark.
  if (more.x > 0.) { vec2 way=smoothstep(vec2(0.),vec2(more.x*halves.y),halves-abs(inside)); covered*=way.x*way.y; }
  color=vec4((onFilm(seen.rgb*tint*kind.y)+rim*edgeOf(inside,halves,kind.z)*more.z)*covered,seen.a*covered*kind.w);
}`;

// The deck: plates of worn metal, which weaken and break up what has been mirrored in them, and take on some light of what hangs over them. It is drawn over the mirrored pictures.
const deckVertex = `#version 300 es
precision highp float;
out vec2 at;
void main() { at=vec2(gl_VertexID%2,gl_VertexID/2); gl_Position=vec4(at.x*2.-1.,-at.y,0.,1.); }`;
const deckShader = `#version 300 es
precision highp float;
in vec2 at; // from the left to the right, and from the horizon down
out vec4 color;
uniform sampler2D plates;
uniform vec4 eye;    // where the camera stands, and how far the deck lies below it
uniform vec3 lens;   // at which distance it is sharp, how far it is open, and how many units of the layout a pixel is wide
uniform vec4 light;  // a line of light over the deck: its middle to the right, how far away it is, how far over the deck, and half its length
uniform vec3 shines; // its colour
void main() {
  float down=max(at.y*${(layout.height/2000).toFixed(3)},.0012), far=eye.w/down;
  vec2 place=vec2(eye.x+(at.x-.5)*${(layout.width/1000).toFixed(3)}*far,eye.z+far), tile=place/${7.6.toFixed(1)};
  float blur=lens.y*abs(1./far-1./lens.x)/lens.z, fine=max(1.,.8*blur);
  vec3 plate=textureGrad(plates,tile,dFdx(tile)*fine,dFdy(tile)*fine).rgb;
  // Far away one no longer sees single plates, and the deck is only a little dull.
  plate=mix(plate,vec3(.70,.45,.10),smoothstep(14.,40.,far));
  vec3 to=vec3(max(0.,abs(place.x-light.x)-light.w),light.z,place.y-light.y);
  float fromIt=light.z*light.w/(dot(to,to)+light.w*light.w*.4);
  color=vec4(shines*fromIt*(.55*plate.g+1.3*plate.b),plate.r);
}`;

const there = new WeakMap();
/** Which rows the graphics card of a stage has already. */
export const keptBy = stage => there.get(stage.scenery.getContext('webgl2')) ?? new Set();

/** How far something at a distance is out of focus, in units of the layout, when the lens is SHARP at another one. WIDE is how far it is open. */
export const blurAt = (away, sharp, wide = 14) => Math.min(46, wide*Math.abs(1/Math.max(.2, away)-1/sharp));

/** How finely a view behind the people has to be painted if it is out of focus by BLUR: nobody sees more than that leaves over. */
export const finenessFor = blur => blur > 5 ? .5 : 1;

export function createShelves(gl, compile) {
  const keeper = brush(gl, compile, keepShader), rowPass = compile(gl, rowFragment, panelVertex), picturePass = compile(gl, pictureFragment, panelVertex), deckPass = compile(gl, deckShader, deckVertex), known = new Set(), asked = [rowPass, picturePass, deckPass].filter(({ settled }) => settled);
  const flat = gl.getExtension('EXT_texture_filter_anisotropic');
  let linked = !asked.length, stack, frame, array, buffer;
  Promise.all(asked.map(({ settled }) => settled)).then(() => { linked = true; });
  function *prepare() {
    stack = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1+Math.floor(Math.log2(kept.wide)), gl.RGBA8, kept.wide, kept.high, kept.layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, side, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    frame = gl.createFramebuffer();
    yield;
    array = gl.createVertexArray();
    buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let slot = 0; slot < numbers/4; slot++) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 4*numbers, 16*slot);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    there.set(gl, known);
  }
  const steps = inSteps([keeper], prepare()), places = new Map(), passes = [rowPass, picturePass, deckPass];
  const place = (pass, name) => { const key = passes.indexOf(pass)+name; if (!places.has(key)) places.set(key, gl.getUniformLocation(pass.program, name)); return places.get(key); };

  /** Keeps the REGION [left, top, width, height] of a PICTURE, from 0 to 1, as the row number LAYER. BARE is the same picture without the one shape, and SHAPE where in the row that may stand, also [left, top, width, height]. */
  function keep({ layer, picture, region:[left, top, across, down], bare, shape }) {
    const [x, y, w, h] = shape ?? [0, 0, 1, 1];
    const sheet = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, stack, 0, layer);
    gl.viewport(0, 0, kept.wide, kept.high);
    keeper.stroke({ picture:{ image:picture }, bare:{ image:bare ?? picture }, region:[left, 1-top-down, across, down], shape:[x, 1-y-h, x+w, 1-y], marked:bare ? 1 : shape ? 2 : 0 });
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet);
    gl.viewport(...view);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    if (!isRehearsal(gl)) known.add(layer);
  }

  function draw(pass, panels) {
    if (!panels.length) return;
    gl.useProgram(pass.program);
    gl.uniform1f(place(pass, 'pixel'), W/gl.getParameter(gl.VIEWPORT)[2]);
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(panels.flat()), gl.STREAM_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, panels.length);
    gl.bindVertexArray(null);
  }
  function drawRows(rows) {
    gl.useProgram(rowPass.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack);
    gl.uniform1i(place(rowPass, 'rows'), 0);
    draw(rowPass, rows);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  }
  /** The plates of the deck under the eye of a CAMERA. OVER is the line of light that hangs over it. */
  function drawDeck([x, y, z], sharp, wide, { down, over, plates }) {
    const { at:[right, high, away] = [0, 0, 8], half = 1, colour = [0, 0, 0] } = over ?? {};
    gl.useProgram(deckPass.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, plates);
    // The piece of the deck repeats for ever, and one looks along it at a flat angle.
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.REPEAT);
    if (flat) gl.texParameterf(gl.TEXTURE_2D, flat.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.uniform1i(place(deckPass, 'plates'), 0);
    gl.uniform4f(place(deckPass, 'eye'), x, y, z, down-y);
    gl.uniform3f(place(deckPass, 'lens'), sharp, wide ?? 14, W/gl.getParameter(gl.VIEWPORT)[2]);
    gl.uniform4f(place(deckPass, 'light'), right, away, down-high, half);
    gl.uniform3f(place(deckPass, 'shines'), ...colour);
    gl.bindVertexArray(null);
    gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  function drawPicture({ picture, tint = [1, 1, 1], rim = [.62, .44, .20] }, panel) {
    gl.useProgram(picturePass.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.uniform1i(place(picturePass, 'picture'), 0);
    gl.uniform3f(place(picturePass, 'tint'), ...tint);
    gl.uniform3f(place(picturePass, 'rim'), ...rim);
    draw(picturePass, [panel]);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /**
   * One moment of the hall. CAMERA is where it stands, SHARP at which distance its lens is sharp, and WIDE how far it is open.
   * ROWS are { at, size, layer, part, light, solid, shade, shape, edge, only }, LAMPS { at, size, colour, light }, PICTURES { at, size, picture, part, light, solid, edge, tint, front, fades, mirrored }: one that is `front` lies over the rows, any other one behind them. It runs out into the dark over
   * so many shares of its height as FADES says, and MIRRORED is how strongly the deck gives it back. DECK is how far below the eye the polished deck lies and how much light it mirrors.
   */
  function hang({ camera, sharp, wide, rows = [], lamps = [], pictures = [], deck = { down:2.86, mirrors:0 } }) {
    const [x0, y0, z0] = camera, seen = ({ at:[x, y, z], size:[w, h], blur }) => { const far = z-z0; return { far, x:W/2+(x-x0)/far*scale, y:H/2+(y-y0)/far*scale, w:w/far*scale/2, h:h/far*scale/2, blur:blur ?? blurAt(far, sharp, wide) }; };
    const onScreen = ({ far, x, y, w, h, blur }) => far > .25 && Math.abs(x-W/2) < W/2+w+blur+2 && Math.abs(y-H/2) < H/2+h+blur+2;
    const panel = ({ far, x, y, w, h, blur }, { layer = 0, part:[left, top, across, down] = [0, 0, 1, 1], light = 1, solid = .92, shade = 0, shape = 0, edge = .5, only = false, fades }, mirrored) => [x, y, w, h, left, mirrored ? 1-top : 1-top-down, across, mirrored ? -down : down, layer, light, blur, solid, fades ?? shade, shape, edge, only ? 1 : mirrored ? 0 : -thick/far];
    // The deck is polished, not a mirror: what it shows is softer the farther it stands over it, and weaker the steeper one looks down.
    const below = (p, one, k = 1) => { const floor = H/2+(deck.down-y0)/p.far*scale; return panel({ ...p, y:2*floor-p.y, blur:p.blur+5+.05*(floor-p.y) }, { ...one, light:(one.light ?? 1)*deck.mirrors*k*Math.min(1, p.far/9), solid:0, edge:0, shape:(one.shape ?? 0)*deck.mirrors }, true); };
    const all = list => list.map(one => [seen(one), one]).filter(([p]) => onScreen(p)).sort(([a], [b]) => b.far-a.far), shown = all(rows), views = all(pictures);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (deck.mirrors) {
      for (const [p, one] of views.filter(([, { flat }]) => !flat)) drawPicture(one, below(p, one, one.mirrored ?? (one.front ? 1 : .8)));
      drawRows(shown.filter(([p, one]) => !one.only && p.far > 3.5).map(([p, one]) => below(p, one)));
      if (deck.plates) drawDeck(camera, sharp, wide, deck);
    }
    for (const [p, one] of views.filter(([, { front }]) => !front)) drawPicture(one, panel(p, one));
    drawRows([
      ...lamps.map(one => [seen({ ...one, size:[one.size, one.size] }), one]).filter(([p]) => onScreen(p)).map(([p, { colour, light = 1 }]) => [p.x, p.y, p.w, p.h, ...colour, 0, -1, light*(p.w/(p.w+p.blur))**2, p.blur, 0, 0, 0, 0, 0]),
      ...shown.map(([p, one]) => panel(p, one)),
    ]);
    for (const [p, one] of views.filter(([, { front }]) => front)) drawPicture(one, panel(p, one));
    gl.disable(gl.BLEND);
  }
  return {
    pictures:[],
    advance:() => linked && steps(),
    /** Either keeps a row (`keep`) or shows a moment of the hall (`hall`). */
    draw:(seconds, textures, { keep:one, hall }) => one ? keep(one) : hang(hall),
    release() {
      there.delete(gl);
      keeper.release();
      for (const { program } of [rowPass, picturePass]) gl.deleteProgram(program);
      gl.deleteTexture(stack);
      gl.deleteFramebuffer(frame);
      gl.deleteVertexArray(array);
      gl.deleteBuffer(buffer);
    },
  };
}

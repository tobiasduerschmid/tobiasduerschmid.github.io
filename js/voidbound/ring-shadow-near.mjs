import { asteroidShape, folded } from './asteroid.mjs';
import { focal } from './ring-shadow-path.mjs';

// What drifts past close before the window of the bridge: blocks of the ring's rock, a little out of focus, and fine ice.
// Lengths are those of a picture of 1600 x 900 that stands at the distance `focal`.

const unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); };
const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
// Blocks of the rock of clip 1: its shapes and its colours, see ring-stones.mjs, only finer, because they are so near.
const cell = 384, across = 4, down = 2;
const blockShader = `${head}
out vec4 color;
${asteroidShape}
${folded}
void main() {
  ivec2 place=ivec2(gl_FragCoord.xy)/${cell}; float number=float(place.y*${across}+place.x%${across}), rock=22000.+64.*(number+1.);
  vec3 d=openBall((fract(gl_FragCoord.xy/${cell}.)*2.-1.)/inner); float pixel=${(2/cell).toFixed(6)}, e=1.2*pixel; vec3 here=rockSurface(d,rock,0.,pixel);
  if (place.x < ${across}) { vec3 u=normalize(abs(d.y) < .9 ? cross(d,vec3(0.,1.,0.)) : cross(d,vec3(1.,0.,0.))), v=cross(d,u); float du=rockSurface(normalize(d+e*u),rock,0.,pixel).x-here.x, dv=rockSurface(normalize(d+e*v),rock,0.,pixel).x-here.x; color=vec4(normalize(d-1.7*(u*du+v*dv)/(e*here.x))*.5+.5,(1.-.6*here.z)*(.72+.28*clamp(4.*(here.x-.75),-1.,1.))); return; }
  float patchy=rockNoise(d*2.3+rock*.01), fleck=rockNoise(d*23.+rock*.02), fine=rockNoise(d*61.+rock*.03);
  vec3 old=mix(vec3(.24,.20,.17),vec3(.47,.41,.35),patchy)*(.62+.45*fleck+.35*fine), bare=mix(vec3(.50,.47,.44),vec3(.74,.72,.70),fleck)*(.75+.4*fine);
  color=vec4(mix(mix(old,vec3(.60,.52,.43),.7*smoothstep(.25,.9,here.z)),bare,here.y*.30),here.x/1.7);
}`;
const rockVertex = `${head}
layout(location=0) in vec3 way;
layout(location=1) in vec4 spot; // the place in the picture, its distance and size
layout(location=2) in vec4 chance;
uniform float time;
uniform vec3 moved; // the way of the camera
uniform sampler2D blocks;
${folded}
out vec3 stone;
out vec3 point;
flat out float kind;
flat out mat3 turned;
mat3 about(vec3 a,float w) { float c=cos(w),s=sin(w),t=1.-c; return mat3(t*a.x*a.x+c,t*a.x*a.y+s*a.z,t*a.x*a.z-s*a.y,t*a.x*a.y-s*a.z,t*a.y*a.y+c,t*a.y*a.z+s*a.x,t*a.x*a.z+s*a.y,t*a.y*a.z-s*a.x,t*a.z*a.z+c); }
void main() {
  kind=floor(chance.x*7.99); turned=about(normalize(chance.yzw-.5),6.28*chance.y+time*(.03+.10*chance.w));
  vec2 at=(foldBall(way)*inner*.5+.5+vec2(mod(kind,${across}.),floor(kind/${across}.)))/vec2(${2*across}.,${down}.);
  stone=way*textureLod(blocks,at+vec2(.5,0.),2.).a*1.7; point=spot.xyz-moved*(1.+.25*(chance.y-.5))+turned*stone*spot.w;
  gl_Position=vec4(point.xy*${focal}./vec2(800.,450.),point.z-.2,point.z);
}`;
const rockFragment = `${head}
in vec3 stone;
in vec3 point;
flat in float kind;
flat in mat3 turned;
uniform sampler2D blocks;
uniform vec3 starSeen;
uniform float shade;
uniform vec3 arcAt; // the middle of the bright arc of the ring
uniform float ringShines;
out vec4 color;
${folded}
void main() {
  vec3 d=normalize(stone), view=normalize(-point); vec2 at=(foldBall(d)*inner*.5+.5+vec2(mod(kind,${across}.),floor(kind/${across}.)))/vec2(${2*across}.,${down}.);
  float level=log2(max(1.,.6*length(fwidth(d))*${cell/2}.)); vec4 relief=textureLod(blocks,at,max(0.,level-.5)); vec3 n=normalize(turned*(relief.xyz*2.-1.)), tone=textureLod(blocks,at+vec2(.5,0.),level).rgb*vec3(.78,.58,.42), round=turned*d;
  // The light of clip 1's stones: gold along the edges that look towards the star, embers and the lit ring below in the shade.
  float day=mix(dot(n,starSeen),dot(round,starSeen),.2), lit=smoothstep(-.12,.42,day)*(.25+.75*max(0.,day))*smoothstep(-.30,.12,dot(round,starSeen)), open=relief.w*relief.w;
  // The thin edge follows the shape as a whole. With every bump in it, it would break into beads.
  vec3 whole=normalize(turned*(textureLod(blocks,at,max(level,4.6)).xyz*2.-1.)); float edge=pow(1.-clamp(dot(whole,view),0.,1.),5.)*(.30+.55*relief.w+.9*tone.g), behind=smoothstep(-.1,.9,-dot(view,starSeen)), rim=edge*behind*smoothstep(.05,.75,dot(whole,starSeen));
  float left=mix(1.,.10,shade);
  vec3 c=tone*(vec3(3.3,2.25,1.30)*mix(vec3(1.),vec3(1.,.72,.45),shade)*lit*left+open*(mix(vec3(.30,.185,.095),vec3(.10,.125,.19),shade)*(.55-.45*n.y)*.55+vec3(.045,.050,.075)*(.6+.4*n.y)+vec3(.16,.030,.008)*max(0.,n.x*.8-.2*n.y)))+vec3(1.,.66,.34)*rim*2.*left;
  // The other edge comes from the lit ring, only on the side of its bright arc.
  c+=vec3(1.,.66,.33)*edge*smoothstep(.10,.80,dot(whole,normalize(arcAt-point)))*.95*ringShines;
  color=vec4(1.-exp(-1.32*c),1.);
}`;
const grainVertex = `${head}
layout(location=0) in vec4 spot;
layout(location=1) in vec4 chance;
uniform float time, pixel, shade;
uniform vec3 starSeen, moved;
out vec3 radiance;
out float ring;
void main() {
  vec3 p=spot.xyz-moved; p.x+=.010*time*(chance.x-.3); p.y+=.005*time*(chance.z-.5); gl_Position=vec4(p.xy*${focal}./vec2(800.,450.),p.z-.05,p.z);
  float blur=max(0.,1./p.z-.42)*6.5, wide=max(spot.w*${focal}./p.z,1.5*pixel)+blur, off=acos(clamp(dot(normalize(p),starSeen),-1.,1.));
  float glint=pow(.5+.5*sin(6.28*chance.x+time*(.7+2.0*chance.y)),40.), ahead=.25+1.6*exp(-off/.22);
  radiance=mix(vec3(1.,.70,.42),vec3(1.,.93,.84),step(.7,chance.z))*(.012+3.0*glint)*ahead*mix(1.,.30,shade)*min(1.,6.*pixel*pixel/(blur*blur+.01)+.10); ring=blur/wide;
  gl_PointSize=2.*wide/pixel;
}`;
const grainFragment = `${head}
in vec3 radiance;
in float ring;
out vec4 color;
void main() { vec2 q=gl_PointCoord*2.-1.; float r=length(q), a=mix(exp(-4.*r*r)*1.6,smoothstep(1.,.86,r)*(.6+.5*r),smoothstep(.3,.8,ring)); color=vec4(1.-exp(-1.32*radiance*a*step(r,1.)),1.); }`;
// A block that is out of focus: every place gathers a disc of the sharp picture of it, where bright places count for more.
const blurVertex = `${head}
uniform vec4 around; // the part of the picture that DRAWN shows: its lower left corner and its size, on 1600 x 900
out vec2 at;
const vec2 corners[6]=vec2[6](vec2(0.),vec2(1.,0.),vec2(1.),vec2(0.),vec2(1.),vec2(0.,1.));
void main() { at=corners[gl_VertexID]; gl_Position=vec4((around.xy+at*around.zw)/vec2(800.,450.)-1.,0.,1.); }`;
const blurFragment = looks => `${head}
in vec2 at;
uniform sampler2D drawn;
uniform vec4 around;
uniform float wide;
out vec4 color;
void main() {
  vec4 s=vec4(0.); vec2 reach=wide/around.zw;
  for (int i=0;i<${looks};i++) { float r=sqrt((float(i)+.5)/${looks}.), a=2.399963*float(i); vec4 one=texture(drawn,at+r*vec2(cos(a),sin(a))*reach); s+=one*vec4(vec3(1.+2.5*max(one.r,one.b)),1.); }
  color=vec4(min(s.rgb/${looks}.,vec3(1.)),s.a/${looks}.);
}`;

function ball(grid) {
  const corners = [], triangles = [];
  for (let side = 0; side < 6; side++) { const first = corners.length/3, way = side%2 ? -1 : 1;
    for (let j = 0; j <= grid; j++) for (let i = 0; i <= grid; i++) { const [u, v] = [i, j].map(k => Math.tan((2*k/grid-1)*Math.PI/4)); corners.push(...unit(side < 2 ? [way, u, v] : side < 4 ? [u, way, v] : [u, v, way])); }
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) { const a = first+j*(grid+1)+i, b = a+grid+1; triangles.push(a, b+1, a+1, a, b, b+1); } }
  return { corners, triangles };
}
const chances = seed => () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15, 1|seed); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
// The rocks that drift past the window: the place at the beginning, the distance, the size in the picture, four of chance, and how far out of focus.
const atWindow = [[330, 400, 2.2, 30, .10,.62,.30,.40, 1.6], [610, 520, 1.7, 44, .30,.22,.75,.9, 2.4], [130, 330, 2.9, 17, .55,.40,.15,.7, 1.2], [770, 440, 3.2, 14, .80,.71,.55,.2, 1.1], [215, 505, 2.6, 21, .45,.31,.85,.6, 1.4]];

/** The rock that all these stones are made of, on a sheet. */
export const nearPicture = 'near-blocks';
export const nearPlate = (gl, compile) => { const size = [2*across*cell, down*cell]; return { name:nearPicture, painter:{ background:compile(gl, blockShader) }, size, corner:[0, 0], unit:size.map(v => 1/v), repeat:true }; };

export function createNearStones(gl, later, { small = false } = {}) {
  const passes = { rock:later(gl, rockFragment, rockVertex), blur:later(gl, blurFragment(14), blurVertex), grain:later(gl, grainFragment, grainVertex) }, made = [], buffers = [];
  const at = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name), buffer = (kind, data) => { const one = gl.createBuffer(); buffers.push(one); gl.bindBuffer(kind, one); gl.bufferData(kind, data, gl.STATIC_DRAW); };
  const put = (data, slots, divisor) => { buffer(gl.ARRAY_BUFFER, new Float32Array(data)); const stride = 4*slots.reduce((s, [, n]) => s+n, 0); let o = 0; for (const [slot, n] of slots) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, gl.FLOAT, false, stride, o); gl.vertexAttribDivisor(slot, divisor); o += 4*n; } };
  const shape = () => { const vao = gl.createVertexArray(); made.push(vao); gl.bindVertexArray(vao); return vao; };
  const stones = (list, grid) => { const { corners, triangles } = ball(grid), vao = shape(); put(corners, [[0, 3]], 0); put(list.flat(), [[1, 4], [2, 4]], 1); buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles)); gl.bindVertexArray(null); return { vao, n:triangles.length, count:list.length }; };
  const frame = gl.createFramebuffer(); let rocks, ice, room;
  const steps = [
    () => { rocks = atWindow.map(([x, y, z, size, ...c]) => ({ ...stones([[(x-800)*z/focal, (450-y)*z/focal, z, size*z/focal, ...c.slice(0, 4)]], small ? 24 : 40), size:size*z/focal, blur:c[4], middle:[(x-800)*z/focal, (450-y)*z/focal, z], bent:1+.25*(c[1]-.5) })); },
    () => {
      const chance = chances(5), data = []; for (let i = 0; i < 2200; i++) { const z = 1.1+11*Math.pow(chance(), .8), x = -100+1800*chance(), y = 905-360*Math.pow(chance(), 1.6)-.16*(x-800); data.push((x-800)*z/focal, (450-y)*z/focal, z, (.18+1.1*Math.pow(chance(), 9))*z/focal, chance(), chance(), chance(), chance()); }
      ice = shape(); put(data, [[0, 4], [1, 4]], 0); gl.bindVertexArray(null);
    },
  ];
  // A large block is drawn by itself, one pixel for a unit of the picture, on a sheet that is only as large as it needs.
  function sheet(size) {
    if (room?.size === size) return; if (room) { gl.deleteTexture(room.image); gl.deleteRenderbuffer(room.depth); }
    room = { size, image:gl.createTexture(), depth:gl.createRenderbuffer() }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, room.image); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindRenderbuffer(gl.RENDERBUFFER, room.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, room.image, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, room.depth);
  }
  const reach = 110, ringArc = [[430, 470], 2.3], arc = [(ringArc[0][0]-800)*ringArc[1]/focal, (450-ringArc[0][1])*ringArc[1]/focal, ringArc[1]];
  /** STATE: STARSEEN, the way to the star in the picture, SHADE, how much of its light is gone, MOVED, how far the camera has gone, and RINGSHINES, how bright the ring is. */
  function use(pass, seconds, { starSeen, shade, moved, ringShines }, blocks_) {
    gl.useProgram(pass.program); gl.uniform1f(at(pass, 'time'), seconds); gl.uniform3fv(at(pass, 'starSeen'), starSeen); gl.uniform1f(at(pass, 'shade'), shade); gl.uniform3fv(at(pass, 'moved'), moved); gl.uniform1f(at(pass, 'pixel'), 1600/gl.drawingBufferWidth);
    if (!blocks_) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blocks_); gl.uniform1i(at(pass, 'blocks'), 0);
    gl.uniform3fv(at(pass, 'arcAt'), arc); gl.uniform1f(at(pass, 'ringShines'), ringShines);
  }
  return {
    waitsFor:Object.values(passes),
    advance() { steps.shift()?.(); return !steps.length; },
    /** The ice, and before all the large blocks, each as far out of focus as it is near. */
    draw(seconds, state, maps) {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, cut = gl.isEnabled(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); use(passes.grain, seconds, state); gl.bindVertexArray(ice); gl.drawArrays(gl.POINTS, 0, small ? 1200 : 2200); gl.bindVertexArray(null); gl.disable(gl.BLEND);
      const fine = W/1600; sheet(Math.ceil(2*reach*fine));
      for (const { vao, n, blur, middle, size, bent } of rocks) {
        const [x, y, z] = middle.map((v, i) => v-state.moved[i]*bent), wide = Math.min(reach, 1.35*size*focal/z+blur+4), px = 800+focal*x/z, py = 450+focal*y/z;
        if (z < .1 || px+wide < 0 || px-wide > 1600 || py+wide < 0 || py-wide > 900) continue;
        const around = [px-wide, py-wide, room.size/fine, room.size/fine];
        gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(-Math.round(around[0]*fine), -Math.round(around[1]*fine), Math.round(1600*fine), Math.round(900*fine)); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        around[0] = Math.round(around[0]*fine)/fine; around[1] = Math.round(around[1]*fine)/fine;
        gl.enable(gl.DEPTH_TEST); use(passes.rock, seconds, state, maps.get(nearPicture)); gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0, 1); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); if (cut) gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const { blur:pass } = passes; gl.useProgram(pass.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, room.image); gl.uniform1i(at(pass, 'drawn'), 0); gl.uniform4fv(at(pass, 'around'), around); gl.uniform1f(at(pass, 'wide'), blur); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.disable(gl.BLEND);
      }
      gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() { for (const one of buffers) gl.deleteBuffer(one); for (const one of made) gl.deleteVertexArray(one); for (const { program } of Object.values(passes)) gl.deleteProgram(program); gl.deleteFramebuffer(frame); if (room) { gl.deleteTexture(room.image); gl.deleteRenderbuffer(room.depth); } },
  };
}

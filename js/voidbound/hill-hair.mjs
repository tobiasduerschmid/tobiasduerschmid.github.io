import { chance, windAt } from './hill-wind.mjs';
import { firstMoment, living, setAir } from './night-air.mjs';
import { blend, createPonytail, joints, plantLocks } from './hill-ponytail.mjs';
import { headLightShader } from './hill-head-light.mjs';
import { headLampShader } from './hill-head.mjs';
import { jointPicture, segments, strandBuffer, strandFragment, strandShader } from './hill-strands.mjs';
import { paintedCamera, plateShader } from './hill-plate.mjs';
import { blowLoose, looseHairs, tieWindings } from './hill-loose-hair.mjs';
import { headPoint } from './hill-stance.mjs';
import { growScalp, headMiddle } from './hill-scalp.mjs';
import { nightCamera } from './discovery.mjs';
import { lampLight } from './night-materials.mjs';

const mix = (a,b,t) => a+(b-a)*t;

// A lock is a few bunches of hair, and each bunch comes to a point of its
// own. Uneven numbers and lengths keep it from looking combed by a machine.
// Fewer hairs are WIDER, so that the ponytail keeps its body.
function growTail(locks, count, wider) {
  const all = locks.reduce((sum,{ weight }) => sum+weight,0);
  const strands = [];
  locks.forEach((lock,n) => {
    const own = Math.max(lock.wisp ? 5 : 9,Math.round(count*lock.weight/all)), bunches = 1+Math.floor(2.7*chance(n,32));
    for (let i = 0; i < own; i++) {
      const vary = k => chance(i+n*4096,200+k);
      const bunch = Math.floor(bunches*vary(0)**1.3), b = k => chance(bunch+n*64,300+k);
      const loose = vary(1) < .05 ? mix(.35,1,vary(2)) : .10*vary(2)**2;
      const angle = 6.2832*b(0), radius = Math.sqrt(b(1));
      strands.push({
        depth:lock.seat[1]*.7+radius*Math.sin(angle)*.35+.15*(vary(4)-.5),
        values:[n,radius*Math.cos(angle),radius*Math.sin(angle),mix(.66,1,b(2))*mix(.40,1,1-vary(5)**1.35),
          vary(7),Math.sqrt(lock.weight),wider*mix(.3,.5,vary(9)),loose,
          6.2832*vary(3),Math.sqrt(vary(4)),6.2832*b(3),b(4),
          6.2832*vary(6),vary(8),6.2832*chance(n,33),chance(n,34)],
      });
    }
  });
  // Far strands first, so near ones lie on top.
  return strands.sort((a,b) => a.depth-b.depth).map(({ values }) => values);
}

// The live hair is drawn once for a frame into a picture of its own, a window
// around the tie, and laid over every look at the scene. In pixels of the
// painting from the tie: left, below, width, height.
const windowAt = [128,196,322,300];
// Where thousands of soft hairs lie over each other their edge turns hard
// again. So the window is this many times finer than the film each way.
const perPixel = 2;
const windowShader = `
uniform float finer;    // pixels of the film per pixel of the painting
const vec2 gateHalf=vec2(836.,470.5), corner=vec2(${windowAt[0]}.,${windowAt[1]}.), extent=vec2(${windowAt[2]}.,${windowAt[3]}.);
// The pixel in which the tie lies. The window keeps to whole pixels.
vec2 anchor(vec3 root) {
  vec4 clip=expose(root,false);
  return floor(clip.xy/clip.w*gateHalf*finer)/finer;
}`;

const outputs = `
out vec4 skyLit;
out vec3 lampLit;
`;

const scalpVertex = box => `#version 300 es
precision highp float;
precision highp int;
uniform float story;
uniform float density;
${paintedCamera}
${lampLight}
${strandShader}
${headLightShader}
${headLampShader}
${plateShader(box)}
${outputs}
float lump(float t) { float i=floor(t), f=t-i; f=f*f*(3.-2.*f); return mix(fract(sin(i*12.9898)*43758.5453),fract(sin((i+1.)*12.9898)*43758.5453),f); }
void main() {
  float s=float(gl_VertexID>>1)/${segments}., grain=b.x, shine=b.w;
  float edge=float(gl_VertexID&1)*2.-1.;
  vec3 p, way;
  follow(int(a.x),s,p,way);
  vec3 up=normalize((p-skull)/vec3(1.,1.,1.1)), across=normalize(cross(way,up));
  float gather=1.-.6*smoothstep(.65,1.,s), broad=min(1.,b.y*4.);
  p+=across*(a.y*b.y*gather+broad*(.4+.5*grain)*sin(6.*s+6.28*a.w)*(1.-s)*.7)+up*a.z*.8*broad;
  float near=1.-p.z/focal(false);
  vec2 q=centre+p.xy/near;
  // The light of the painting, along the outline that of the sky behind her.
  vec2 fromMiddle=q-vec2(${headMiddle.join('.,')}.);
  float inside=rimAt(q)-length(fromMiddle), rim=smoothstep(8.5,1.5,inside)*smoothstep(268.,240.,q.y);
  vec3 light=mix(hairLight(q)*1.25,crownLight(q)*1.15,rim);
  // Where it is bright, one hair shines and the next does not, and no line
  // runs through. In the dark there is hardly a line at all.
  float clear=smoothstep(.02,.13,light.b), broken=.5+1.1*lump(4.*s+31.*a.w+7.*a.x);
  float round_=1.-.5*sq(a.y)-.22*a.y;
  light*=mix(1.,(.42+1.9*grain*grain)*broken,clear)*mix(1.,shine,.35+.65*clear)*mix(.72,1.2,a.z)*mix(1.,round_,broad*(.45+.55*clear));
  light+=skyOnOutline(q,inside)*(.3+1.7*grain*grain);
  light+=vec3(.006,.008,.011)*(.4+1.2*grain);
  lampLit=lampOnHead(q,up)*(.35+1.3*grain)*mix(2.1,1.,broad)*mix(.75,1.15,a.z);
  float drawn=ribbon(b.z,1./density,edge), cover=smoothstep(0.,c.x,s)*smoothstep(-6.,1.,p.z);
  // A hair that ends in the open comes to a point.
  cover*=1.-(1.-broad)*smoothstep(.55,1.,s)*step(b.y,.72);
  skyLit=vec4(light,cover);
  vec2 dir=normalize(way.xy+1e-5);
  q+=.5*drawn*edge*vec2(-dir.y,dir.x);
  gl_Position=vec4(plateUV(q)*2.-1.,0.,1.);
}`;

const tailVertex = `#version 300 es
precision highp float;
${nightCamera}
uniform vec3 root;
uniform float pitch;
uniform float gust;
${lampLight}
${strandShader}
${windowShader}
${outputs}
void main() {
  float s=float(gl_VertexID>>1)/${segments}., loose=max(0.,b.w), at=s*a.w;
  float edge=float(gl_VertexID&1)*2.-1.;
  vec3 p, way, light;
  follow(int(a.x),at,p,way);
  // Across the lock in the picture, and towards the viewer.
  vec3 n=normalize(vec3(-way.y,way.x,0.)), m=cross(way,n);
  float widen=smoothstep(0.,.28,at), close=smoothstep(.2,.95,at), thick=b.y;
  // Hair is never quite straight. The lock swings to and fro on its way, its
  // bunches part towards the end, and each comes to a point.
  float turns=mix(5.4,8.6,d.w), swing=at*smoothstep(-.1,.7,at)*mix(3.,10.,fract(d.w*7.3))/mix(.8,1.25,thick);
  if (thick==0.) swing=0.;
  vec2 seat=swing*${living(air => `vec2(sin(turns*at+d.z-${air}*mix(.7,1.9,d.w)),.8*cos(.8*turns*at+1.7*d.z-${air}*mix(.5,1.5,fract(d.w*3.1))))`)};
  // Most ends curl up, some down.
  seat.x-=min(1.,thick*4.)*at*at*at*mix(-7.,20.,fract(d.w*5.7+c.w*.35));
  float part=at*at*(2.2+5.5*c.w)*thick;
  seat+=a.yz*mix(.8,4.4,widen)*thick*mix(1.,.62,close);
  seat+=part*vec2(sin(6.9*at+c.z),cos(6.2*at+1.7*c.z));
  float spread=c.y*mix(.6,2.4,widen)*thick*mix(1.,.08,close*(1.-loose))+loose*at*at*11.;
  seat+=spread*vec2(cos(c.x),sin(c.x));
  // Fine hair trembles on top of the movement of its lock.
  seat+=min(1.,thick)*at*(.3+3.2*loose*at)*vec2(sin(8.*at+d.x),cos(7.*at+2.*d.x));
  float tremble=min(1.,thick)*at*at*(.3+2.6*loose)*gust;
  seat+=tremble*${living(air => `vec2(sin(${air}*(21.+9.*d.y)-9.*at+d.x*6.),cos(${air}*(17.+8.*b.x)-8.*at+d.x*9.))`)};
  // The windings of the tie are no hair. Their threads lie side by side.
  if (b.w<0.) seat=.4*vec2(cos(c.x),sin(c.x));
  vec3 place=root+p+n*seat.x+m*seat.y;
  vec3 outward=normalize(n*a.y+m*(a.z+.35)+n*.3*cos(c.x)+.001);
  float open=smoothstep(-1.,1.1,a.z+.3*c.y*sin(c.x));
  lightHair(place,way,outward,open,b.x,max(0.,-b.w),light,lampLit);
  vec4 clip=expose(place,false), ahead=expose(place+way,false);
  vec2 dir=normalize((ahead.xy/ahead.w-clip.xy/clip.w)*vec2(836.,470.5)+1e-5);
  float drawn=ribbon(b.z*mix(1.,.5,close)/clip.w,pitch,edge), cover=(1.-.85*smoothstep(.75,1.,s));
  clip.xy+=.5*drawn*edge*vec2(-dir.y,dir.x)/vec2(836.,470.5)*clip.w;
  // Where the hair grows thin the sky behind it shines through, brown.
  light+=vec3(.062,.052,.056)*close*close*(.3+b.x)*step(0.,b.w);
  skyLit=vec4(light+lampLit*flame(),cover);
  gl_Position=vec4((clip.xy/clip.w*gateHalf-anchor(root)+corner)/extent*2.-1.,0.,1.);
}`;

const layVertex = `#version 300 es
precision highp float;
${nightCamera}
uniform vec3 root;
${windowShader}
out vec2 uv;
void main() {
  uv=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
  vec4 tie=expose(root,false);
  gl_Position=vec4((anchor(root)-corner+uv*extent)/gateHalf+aside,tie.z/tie.w,1.);
}`;
const layFragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D hair;
void main() {
  // The mean of the fine pixels around, wherever this look falls on them.
  vec2 half_=.5/vec2(textureSize(hair,0));
  color=.25*(texture(hair,uv+half_)+texture(hair,uv-half_)+texture(hair,uv+half_*vec2(1.,-1.))+texture(hair,uv+half_*vec2(-1.,1.)));
  if (color.a<.004) discard;
}`;

const blendHair = gl => {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
};

// Paints the combed hair into the two pictures of a plate over BOX.
export function scalpPainter(gl, compile, compact, box) {
  const { joints:locks,strands } = growScalp(compact), buffer = strandBuffer(gl,strands);
  const pass = compile(gl,strandFragment,scalpVertex(box)), picture = jointPicture(gl,locks.length);
  picture.put(locks.flat(2));
  picture.show();
  return (density, light) => {
    gl.useProgram(pass.program);
    [picture.texture,light].forEach((image,i) => {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,image);
      gl.uniform1i(gl.getUniformLocation(pass.program,['joints','headLight'][i]),i);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(gl.getUniformLocation(pass.program,'density'),density);
    blendHair(gl);
    buffer.draw();
    gl.disable(gl.BLEND);
  };
}

// A hair on its own follows its curve exactly.
const singleHair = (row, wide, grain) => [row,0,0,1, grain,0,wide,0, 0,0,0,0, 0,0,0,0];
function windTie(row, winding) {
  return Array.from({ length:9 },(_,n) => {
    const vary = k => chance(n+16*winding,850+k), angle = 6.2832*n/9;
    return [row,0,0,1, vary(0),.42,.55,-1, angle,.9,0,0, 0,0,0,0];
  });
}

export function createHair(gl, compile, compact) {
  // The locks cost little, and with the same ones the hair moves alike on
  // every device.
  const locks = plantLocks(32), tail = createPonytail(locks), waitingTail = createPonytail(locks);
  const loose = looseHairs(compact), windings = tieWindings();
  const tieRow = locks.length, looseRow = tieRow+windings.length, rows = looseRow+loose.length;
  const strands = strandBuffer(gl,[...(compact ? growTail(locks,1000,1.9) : growTail(locks,2400,1)),
    ...windings.flatMap((_,n) => windTie(tieRow+n,n)),
    ...loose.map(({ wide,grain },n) => singleHair(looseRow+n,wide,grain))]);
  const pass = compile(gl,strandFragment,tailVertex), lay = compile(gl,layFragment,layVertex), picture = jointPicture(gl,rows);
  const blown = new Float64Array(loose.length*joints*3), leaving = new Float64Array(blown.length);
  const framebuffer = gl.createFramebuffer();
  let film, width;

  function openWindow() {
    const finer = gl.drawingBufferWidth/1672, [w,h] = [windowAt[2],windowAt[3]].map(c => Math.ceil(c*finer*perPixel));
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    if (width !== gl.drawingBufferWidth) {
      width = gl.drawingBufferWidth;
      gl.deleteTexture(film);
      film = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,film);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,film,0);
    }
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function aim(pass, story, air, root) {
    const { program,uniforms } = pass;
    gl.useProgram(program);
    setAir(gl,pass,air);
    const at = name => uniforms[name] ??= gl.getUniformLocation(program,name);
    gl.uniform1f(at('story'),story);
    gl.uniform1f(at('finer'),gl.drawingBufferWidth/1672);
    gl.uniform3fv(at('root'),root);
    return at;
  }

  return {
    // Draws the hair of a moment into its window.
    blow(story, air, root, stance) {
      gl.activeTexture(gl.TEXTURE0);
      const { now,before,share,waiting } = air;
      // The hair of the film is worked out while the start page shows, not
      // when somebody presses play.
      if (waiting) tail(firstMoment);
      const places = (waiting ? waitingTail : tail)(now);
      if (share) blend(places,waitingTail(before),share,locks);
      picture.put(places);
      picture.put(windings.flat().flatMap(point => headPoint(point,headMiddle[1],stance).map((c,k) => c-root[k])),tieRow);
      blowLoose(loose,now,stance,root,blown);
      if (share) {
        blowLoose(loose,before,stance,root,leaving);
        blown.forEach((v,i) => { blown[i] = mix(v,leaving[i],share); });
      }
      picture.put(blown,looseRow);
      picture.show();
      openWindow();
      const at = aim(pass,story,air,root);
      gl.bindTexture(gl.TEXTURE_2D,picture.texture);
      gl.uniform1i(at('joints'),0);
      gl.uniform1f(at('gust'),mix(windAt(now),windAt(before),share));
      gl.uniform1f(at('pitch'),1672/(gl.drawingBufferWidth*perPixel));
      gl.disable(gl.DEPTH_TEST);
      blendHair(gl);
      strands.draw();
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    },
    // Lays the window over the film.
    draw(story, air, aside, root) {
      const at = aim(lay,story,air,root);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,film);
      gl.uniform1i(at('hair'),0);
      gl.uniform2f(at('aside'),2*aside[0]/gl.drawingBufferWidth,2*aside[1]/gl.drawingBufferHeight);
      blendHair(gl);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.disable(gl.BLEND);
    },
  };
}

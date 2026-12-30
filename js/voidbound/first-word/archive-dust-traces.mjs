// Advance the same powder for the view from above and the light coming
// through the glass. Neither view sees the outcome of a future stroke.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass, transparentPass } from '../other-astronomers/light-pass.mjs';
import { clearance, contact } from './archive-dust-strokes.mjs';

/** The part of the floor where this happens, in the x and z of three.js: its middle, how wide it is, and in how many places it is kept. */
export const field = { middle:[-.03, -.07], wide:[1.12, .70], places:[1280, 800] };
const real = v => Number(v).toFixed(5), pair = v => `vec2(${v.map(real).join(',')})`, [many, rows] = field.places, metre = many/field.wide[0];
/** For shaders: chance by place, soft clouds of it, and how high the dust lies where nobody has been, in millimetres. */
export const untouched = `
  float chance(vec2 p) { p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float cloudy(vec2 p) { vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f); return mix(mix(chance(i),chance(i+vec2(1.,0.)),f.x),mix(chance(i+vec2(0.,1.)),chance(i+1.),f.x),f.y); }
  float untouched(vec2 p) { return 6.2+3.4*(cloudy(p*5.3+3.)-.5)+2.0*(cloudy(p*17.+9.)-.5)+.9*(cloudy(p*52.)-.5); }`;
const inField = `const vec2 middle_=${pair(field.middle)}, wide_=${pair(field.wide)}, places_=vec2(${many}.,${rows}.);
  vec2 placeOf(vec2 at) { return middle_+(at-.5)*wide_; }`;
// The first pass holds the remaining height and the actual excess at each
// contact. The second throws that excess a short distance out of the pad.
// Only grains that have been hit can move, even when crossing a clear path.
const press = () => pass(`
  uniform sampler2D state;
  in vec2 at; out vec4 now;
  ${untouched} ${inField} ${contact}
  void main(){
    vec4 was=texelFetch(state,ivec2(gl_FragCoord.xy),0);
    vec2 p=placeOf(at);
    float excess=max(0.,was.r-under(p));
    // Fresh powder loses some volume as the grains pack together.
    // A mound that is already packed retains its volume on the next pass.
    float moved=excess*mix(.66,1.,was.b);
    now=vec4(was.r-excess,moved,min(1.,was.b+excess/6.),excess>.01 ? localAt(p).x : was.a);
  }`, { state:null, glove:null, hand:null, lift:0 });

function createShove() {
  const most = 270*270, paper = new T.BufferGeometry();
  const uniforms = { pressed:{ value:null }, glove:{ value:null }, hand:{ value:new T.Vector4() },
    lift:{ value:0 }, box:{ value:new T.Vector4() }, movement:{ value:new T.Vector4() } };
  paper.setAttribute('position', new T.BufferAttribute(new Float32Array(3*most), 3));
  const material = new T.ShaderMaterial({
    uniforms, glslVersion:T.GLSL3, transparent:true, depthTest:false, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:`
      uniform sampler2D pressed;
      uniform vec4 box, movement;
      flat out float much, radius;
      ${untouched} ${inField} ${contact}
      void main() {
        int wide=int(box.z)/2;
        ivec2 p=ivec2(box.xy)+2*ivec2(gl_VertexID%wide,gl_VertexID/wide);
        much=0.; gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=1.; radius=0.;
        for (int j=0;j<2;j++) for(int i=0;i<2;i++) much+=texelFetch(pressed,p+ivec2(i,j),0).g;
        if(much < .002) return;
        // A larger pile comes to rest on a wider base. Its projected
        // radius scales with the square root of the volume it carries.
        radius=min(31.,floor(7.+4.4*sqrt(much)));
        gl_PointSize=2.*radius+1.;
        vec2 at=placeOf((vec2(p)+1.)/places_), own=localAt(at);
        // The leading side of each finger changes when the glove turns.
        vec2 v=movement.xy+own.y*movement.zw+own.x*vec2(movement.w,-movement.z);
        vec2 radial=at-hand.xy-.105*hand.zw;
        vec2 direction=normalize(v+.002*radial+vec2(.000001));
        float a=chance(vec2(p)), b=chance(vec2(p.yx)+7.);
        direction=normalize(direction+vec2(-direction.y,direction.x)*(.65*(a-.5)));
        // Pile up at the nearest free edge, not at the end of a rectangle.
        for(int k=0;k<9;k++) {
          if(under(at)>9.) break;
          at+=direction*.003;
        }
        at+=direction*(.001+.003*b);
        gl_Position=vec4((floor(((at-middle_)/wide_+.5)*places_)+.5)/places_*2.-1.,0.,1.);
      }`,
    fragmentShader:`
      flat in float much, radius; out vec4 more;
      void main() {
        // A normalized tent over the last few millimetres of travel.
        // The weights add up to one for each incoming group of grains.
        float size=radius+1.;
        vec2 k=(size-abs(floor(gl_PointCoord*(2.*radius+1.))-radius))/(size*size);
        more=vec4(much*k.x*k.y,0.,0.,1.);
      }`,
  });
  const points = Object.assign(new T.Points(paper, material), { frustumCulled:false });
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    draw(renderer, target, values) {
      if (values) {
        for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
        const { z, w } = values.box;
        paper.setDrawRange(0, z*w/4);
      }
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(points, eye);
    },
    dispose() { paper.dispose(); material.dispose(); },
  };
}

// Only the adjoining slope of a disturbed cell can slip. Equal and
// opposite flux keeps the two sides of a ridge in balance.
const settle = () => pass(`
  uniform sampler2D pressed, thrown;
  in vec2 at; out vec4 now; ${untouched} ${inField}
  float height(ivec2 p) {
    return texelFetch(pressed,p,0).r+texelFetch(thrown,p,0).r;
  }
  void main() {
    ivec2 p=ivec2(gl_FragCoord.xy), end=ivec2(places_)-1;
    vec4 mark=texelFetch(pressed,p,0);
    float added=texelFetch(thrown,p,0).r, high=mark.r+added, gets=0.;
    vec2 place=placeOf(at);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
      if(i==0 && j==0) continue;
      ivec2 delta=ivec2(i,j)*2, q=clamp(p+delta,ivec2(0),end);
      // The boundary of an older print must not relax just because
      // a new tile of the simulation has come into view.
      if (mark.g+added+texelFetch(pressed,q,0).g+texelFetch(thrown,q,0).r<.002) continue;
      float falls=height(q)-high;
      if(abs(falls)<.85) continue;
      vec2 between=place+.5*vec2(delta)/${real(metre)};
      float holds=(.57+.29*cloudy(between*230.)+.27*cloudy(between*38.))*length(vec2(delta))*${real(1000/metre)};
      gets+=sign(falls)*max(0.,abs(falls)-holds);
    }
    now=vec4(max(0.,high+.091*gets),0.,min(1.,mark.b+added/6.),mark.a);
  }`, { pressed:null, thrown:null });

export function preparePushing() {
  return {
    shove:createShove(), down:press(), slides:settle(),
    begin:pass(`uniform sampler2D earlier; uniform vec4 domain;
      in vec2 at; out vec4 now; ${untouched} ${inField}
      void main(){
        vec2 p=placeOf(at);
        vec2 uv=(p-domain.xy)/domain.zw+.5;
        float mm=texture(earlier,uv).r;
        // The old scuffs have already settled. Preserve the thin film on
        // the glass, and leave a fresh fringe in front of her fingertips.
        float prior=-.085+.167*smoothstep(-.055,.168,p.x);
        float fringe=smoothstep(prior,prior+.072,p.y+.063*(cloudy(p*16.)-.5)+.023*(cloudy(p*71.)-.5));
        float deep=mix(mm,untouched(p),fringe);
        now=vec4(deep,0.,.7*(1.-smoothstep(.1,5.,deep)),0.);
      }`, { earlier:null, domain:new T.Vector4() }),
    copy:pass('uniform sampler2D state; out vec4 now; void main(){now=texelFetch(state,ivec2(gl_FragCoord.xy),0);}', { state:null }),
  };
}

function within(target, box, margin, draw) {
  const { x, y, z, w } = box;
  target.scissor.set(x+margin,y+margin,z-2*margin,w-2*margin);
  target.scissorTest = true;
  try { draw(); } finally { target.scissorTest = false; }
}

// Bound the whole hand and any loose grains beside it. Clamp to even
// pixels because a point in the scatter pass collects four source cells.
function region({ x, z, dx, dz }) {
  const pixel = (v, k) => ((v-field.middle[k])/field.wide[k]+.5)*field.places[k];
  const left = Math.floor(pixel(x+.10*dx, 0)/2)*2, top = Math.floor(pixel(z+.10*dz, 1)/2)*2;
  const a = Math.max(0, left-212), b = Math.max(0, top-212);
  return new T.Vector4(a, b, Math.min(many, left+212)-a, Math.min(rows, top+212)-b);
}

/** Prehistory is painted once. During the shot we advance along the same
 * fixed substeps for playback, export and seeking. A backward seek restores
 * the pristine state, so no later part of the wipe can leak into the frame. */
export function pushDust(renderer, tools, { strokes, history, glove }) {
  const { shove, down, slides, begin, copy } = tools;
  const make = () => {
    const target = canvas({ minFilter:T.NearestFilter, magFilter:T.NearestFilter });
    target.setSize(many, rows);
    return target;
  };
  const state = make(), pressed = make(), thrown = make(), initial = make();
  function goes(from, to) {
    if (to.lift >= clearance) return;
    const box = region(to);
    if (box.z < 8 || box.w < 8) return;
    const pad = { hand:new T.Vector4(to.x, to.z, to.dx, to.dz), lift:to.lift*1000, glove:glove.texture };
    const movement = new T.Vector4(to.x-from.x, to.z-from.z, to.dx-from.dx, to.dz-from.dz);
    within(pressed, box, 0, () => down.draw(renderer, pressed, { state:state.texture, ...pad }));
    within(thrown, box, 0, () => shove.draw(renderer, thrown, { pressed:pressed.texture, box, movement, ...pad }));
    within(state, box, 2, () => slides.draw(renderer, state, { pressed:pressed.texture, thrown:thrown.texture }));
  }
  transparentPass(renderer, () => {
    begin.draw(renderer, initial, history);
    copy.draw(renderer, state, { state:initial.texture });
  });
  let cursor = 0;
  return {
    through(time) {
      transparentPass(renderer, () => {
        if (cursor && time+1e-8 < strokes[cursor-1].time) {
          copy.draw(renderer, state, { state:initial.texture });
          cursor = 0;
        }
        while (cursor < strokes.length && strokes[cursor].time <= time+1e-8) {
          goes(strokes[Math.max(0, cursor-1)], strokes[cursor]);
          cursor++;
        }
      });
      return state.texture;
    },
    dispose() {
      for (const thing of [glove, initial, state, pressed, thrown, ...Object.values(tools)]) thing.dispose();
    },
  };
}

export function createMoment(renderer) {
  const now = canvas({ generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 });
  const painter = pass(`
    uniform sampler2D state; in vec2 at; out vec4 now; ${inField}
    const vec2 one=1./places_;
    float high(vec2 q){ return texture(state,q).r; }
    void main() {
      float right=high(at+vec2(one.x,0.)), left=high(at-vec2(one.x,0.));
      float down=high(at+vec2(0.,one.y)), up=high(at-vec2(0.,one.y));
      vec4 dust=texture(state,at);
      now=vec4(dust.r,vec2(right-left,down-up)*${real(metre/2000)},dust.r>.35 ? dust.b : 2.3+dust.a);
    }`, { state:null });
  now.setSize(many, rows);
  let shown, pushed;
  return {
    texture:now.texture, passes:[painter],
    shows(dust) { pushed = dust; },
    at(time) {
      if (shown === time) return;
      const state = pushed.through(time);
      transparentPass(renderer, () => painter.draw(renderer, now, { state }));
      shown = time;
    },
    dispose() { now.dispose(); painter.dispose(); },
  };
}

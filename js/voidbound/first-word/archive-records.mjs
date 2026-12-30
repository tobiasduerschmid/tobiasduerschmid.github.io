// What lies under the dust: the clear floor, and in it, flat and side by side, the records of the library with the fine writing of the builders in the glass.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { untouched } from './archive-dust-traces.mjs';
import { pagesOf, writingLook } from './archive-pages.mjs';
import { firstRecord, record } from './glass-measures.mjs';
import { window_ } from './hall-measures.mjs';

const real = v => v.toFixed(4);
/** The records in this part of the floor have been moved together a little, so that one of them lies right before her face when we see it from below. */
const recordsMoved = [.102, -.087];
/**
 * DUST is `dustOver` of archive-dust-below.mjs. The records as they lie in the clear floor, flat and side by side. Light only gets into them where the dust is gone. There it runs inside of the glass to all their sides, so that those that lie partly open have bright rims, and the others stay dark.
 */
export function createRecords(renderer, dust) {
  const half = record.tall/2, rows = [-3, -2, -1, 0, 1, 2, 3], uniforms = { ...dust.uniforms, pages:{ value:pagesOf(renderer) }, soft:{ value:1 }, strong:{ value:1 }, before:{ value:new T.Vector4() }, lampAt:{ value:new T.Vector3() }, lamp:{ value:0 } }, own = [];
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 own; varying vec2 at; varying vec3 world, eye, own_;
      void main() { at=position.xy; own_=own; mat4 lies=modelMatrix*instanceMatrix; vec4 p=lies*vec4(position,1.); world=p.xyz; eye=transpose(mat3(lies))*(cameraPosition-lies[3].xyz); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader:`varying vec2 at; varying vec3 world, eye, own_; uniform float soft, strong; uniform vec4 before; uniform vec3 lampAt; uniform float lamp; ${dust.glsl}
      float chance(float n) { return fract(sin(n*127.1)*43758.5453); }
      float uneven(float x) { float i=floor(x), f=fract(x); f*=f*(3.-2.*f); return mix(chance(i),chance(i+1.),f); }
      ${writingLook}
      void main() {
        vec3 toLamp=lampAt-world; vec2 beside=abs(at); float near_=lamp/(.05+dot(toLamp,toLamp)), rim=${real(half)}-max(beside.x,beside.y), along=beside.x > beside.y ? at.y : at.x, side_=beside.x > beside.y ? sign(at.x)+3. : sign(at.y)+7.;
        // No rim is quite even: it has been melted and has chips.
        float flaws=.35+.90*uneven(along*31.+side_*17.+own_.x*9.)*(.5+uneven(along*140.+side_*5.+own_.x*31.)), wide=.00055+fwidth(rim)*.6;
        // The layers of the writing lie under each other, so they slide when we move. SOFT makes its points larger and fainter.
        vec3 look=eye-vec3(at,0.); vec2 slides=-look.xy/(look.z+sign(look.z)*.02)*${real(record.thick/record.tall/1.5)};
        float written=writingIn(uint(own_.y),at/${real(record.tall)}+.5,slides,fwidth(at)*${real(1/record.tall)}*soft);
        // Before her face, at BEFORE, the points have less against which they could shine, because her lamp is behind the glass there, and we want to see her.
        vec3 toHer=normalize(before.xyz-cameraPosition), here_=world-cameraPosition; written*=mix(1.,mix(.5,1.,smoothstep(.10,.20,length(here_-toHer*dot(here_,toHer)))),before.w);
        float lit=own_.z; vec3 inside=(vec3(.16,.34,.50)+vec3(.30,.44,.54)*min(near_*.03,1.))*lit;
        // Seen from below, under dust that nobody has wiped away no light gets to them.
        lit*=mix(1.,exp(-1.6*dustOver(world.xz)),before.w); inside*=mix(1.,.65*exp(-1.6*dustOver(world.xz)),before.w);
        // From below our lens is sharp on the glass. So what shines there says so, and what is only dark glass leaves it to the two behind it to say how soft they are, see archive-soft.mjs.
        if (before.w > .5 && written*lit < .02 && exp(-rim/wide)*lit < .12) discard;
        gl_FragColor=vec4(inside*(exp(-rim/wide)*flaws*.85+.030*exp(-rim/.010))+inked(vec3(.80,.90,1.))*written*lit*strong*(.34+near_*.16),1.);
      }`,
  });
  const all = new T.InstancedMesh(new T.PlaneGeometry(record.tall, record.tall), material, rows.length**2), pose = new T.Object3D();
  rows.forEach((i, n) => rows.forEach((j, k) => {
    const x = firstRecord.at[0]+recordsMoved[0]+i*firstRecord.step, z = -(firstRecord.at[1]+recordsMoved[1]+j*firstRecord.step), number = n*rows.length+k, open = Math.exp(-(((x+.04)/.40)**2+((z+.12)/.34)**2)), page_ = (i*5+j*3+44)%4, turned = (i+j+6)%2;
    pose.position.set(x, -.004, z);
    pose.rotation.set(-Math.PI/2, 0, Math.PI/2*((i*3+j*5+40)%4));
    pose.updateMatrix();
    all.setMatrixAt(number, pose.matrix);
    // Which record it is, which of the four pages it has and whether that is turned over, as archive-pages.mjs wants it, and how much light there is in it.
    own.push(number, 64*page_+32*turned, .05+.90*open);
  }));
  all.geometry.setAttribute('own', new T.InstancedBufferAttribute(new Float32Array(own), 3));
  // They are drawn before the clear floor over them, which would hide them.
  return Object.assign(all, { frustumCulled:false, renderOrder:-1 });
}
/**
 * The clear floor over them. One sees it only by what it mirrors, by the lamp in it, and by the last fine film of dust that her glove has drawn over it, in the lines in which it went. RELIEF is GLSL with `vec4 momentAt(vec2 p)`, the picture of the moment of
 * archive-dust-traces.mjs, and UNIFORMS are what it needs. MIRROR is that of archive-floor-mirror.mjs, and the uniform `mirrors` how much of it one sees, 0 or 1. When they come back the floor is clean, but for what gloves and
 * knees have left on it: `smeared` is how much of that.
 */
/** Where knees, boots and toes press on the clear floor beside the case, in the x and z of three.js, and how large each is, see glass-farewell.mjs. Dust has fallen off them there. */
const rests = [[-1.80, -.02, .075], [-1.42, -.26, .115], [-2.04, -.31, .05], [-1.29, -.41, .075], [-.94, -.17, .115], [-1.02, -.71, .05]];
export function createClearFloor({ relief, uniforms, mirror }) {
  const material = new T.ShaderMaterial({
    uniforms:{ ...uniforms, lampAt:{ value:new T.Vector3() }, lamp:{ value:0 }, mirrored:{ value:mirror.texture }, toMirror:{ value:mirror.toMirror }, mirrors:{ value:0 }, smeared:{ value:0 } }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:'varying vec3 world; void main(){ vec4 p=modelMatrix*vec4(position,1.); world=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader:`varying vec3 world; uniform vec3 lampAt; uniform float lamp, mirrors, smeared; uniform sampler2D mirrored; uniform mat4 toMirror;
      ${untouched} ${relief}
      void main() {
        vec3 look=normalize(cameraPosition-world), toLamp=lampAt-world; float far_=dot(toLamp,toLamp), near_=lamp/(.02+far_), flat_=pow(1.-abs(look.y),5.); toLamp=normalize(toLamp);
        // The lines run where the hand went: M.A says how far across the hand a place was.
        vec4 m=momentAt(world.xz); float across=m.a-2.3, wiped=smoothstep(1.7,2.,m.a)*step(m.a,2.6), lines=wiped*(.10+.55*pow(cloudy(vec2(across*620.,world.x*5.)),3.)+.45*pow(cloudy(vec2(across*2300.+7.,world.x*14.)),4.)), film_=clamp(lines+1.6*max(0.,m.r-.12)*wiped+smeared*(.05+.75*pow(cloudy(world.xz*vec2(9.,31.)+3.*cloudy(world.xz*4.)),4.)+.35*pow(cloudy(world.zx*vec2(140.,17.)),5.)),0.,1.);
        if (smeared > 0.) { ${rests.map(([x, z, wide]) => `{ float far=length(world.xz-vec2(${real(x)},${real(z)}))-${real(wide)}*(.85+.3*cloudy(world.xz*23.)); film_=max(film_,.95*exp(-abs(far)/(far > 0. ? .030 : .010))*(.35+.9*cloudy(world.xz*61.))); }`).join(' ')} }
        vec2 cell=world.xz*1900.; float seen_=1.-smoothstep(.5,1.6,fwidth(cell.x)), grain=step(.990,chance(floor(cell)))*seen_*wiped;
        // The lamp stands in the glass as in a mirror. The lines of dust draw its light out across them, as they do on every window that somebody has wiped.
        vec3 half_=normalize(look+toLamp); float glint=step(0.,look.y)*(.080*exp(-dot(half_.xz,half_.xz)*1900.)+.030*wiped*(.35+.65*pow(cloudy(vec2(across*900.,world.x*3.)),2.))*exp(-half_.x*half_.x*1500.-half_.z*half_.z*42.));
        // The builders have polished it by hand, so what stands in it wavers a little, and the farther off it is, the softer it gets.
        vec4 s=toMirror*vec4(world,1.); vec2 waves=vec2(cloudy(world.xz*7.)-.5,cloudy(world.zx*9.+4.)-.5)*.004; vec3 there=textureLod(mirrored,s.xy/s.w*.5+.5+waves,.4+1.2*film_).rgb;
        gl_FragColor=vec4(vec3(.80,.90,1.)*near_*((.0085*film_+.016*grain)*max(toLamp.y,0.)+glint)+(.03+.97*flat_)*mix(vec3(.010,.026,.070),there*(1.-.45*film_),mirrors),1.);
      }`,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(2*window_.half, 2*window_.half), material);
  floor.rotation.x = -Math.PI/2;
  return floor;
}

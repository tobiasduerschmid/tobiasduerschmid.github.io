import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { writingLook } from './archive-pages.mjs';
import { lock, ring, wall } from './glass-lock-measures.mjs';
import { real } from './glass-measures.mjs';

// The glass of the lock, in which the two lamps stand again and again: the plates on its shelves, the panes that close its wall, and those in its floor and in its ceiling.

/** The two lamps for the shaders of the glass: where they are, which way they shine, and how much. A lamp is bright in its beam, and a little of it goes to all sides. */
const twoLamps = `
  uniform vec3 lampsAt[2], lampsAim[2]; uniform float lampsOn[2];
  float reaches(int k,vec3 p) { return lampsOn[k]*(.35+30.*smoothstep(.955,.985,dot(lampsAim[k],normalize(p-lampsAt[k])))); }`;
/** A page of writing is so wide and tall, in metres, as archive-pages.mjs has it. The plates in here are as tall, and a little less deep. */
const page = .30;
/**
 * Plates only add what they throw back, so they need no order. The writing in them, that of clip 4, scatters what falls on it. Their edges are ground by hand and nod a little up and down, as in archive-hall-plates.mjs, so each of them mirrors a lamp only in one or two
 * gleams, and those run along it when the lamp or we move.
 */
export function createPlates(shared, stands) {
  const shape = new T.BoxGeometry(1, 1, 1), material = new T.MeshStandardMaterial({ roughness:.16, metalness:0, transparent:true, depthWrite:false, blending:T.AdditiveBlending, envMapIntensity:0 });
  shape.setAttribute('number', new T.InstancedBufferAttribute(Float32Array.from(stands, ({ number }) => number), 1));
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float number; varying vec3 vBox, vSide, vToLamp[2], vToEye; varying float vReached[2]; flat varying float vNumber;\n${twoLamps}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vBox=position; vSide=normal; vNumber=number; mat4 stands_=modelMatrix*instanceMatrix; vec3 p_=(stands_*vec4(position,1.)).xyz; mat3 ways_=mat3(normalize(stands_[0].xyz),normalize(stands_[1].xyz),normalize(stands_[2].xyz));
      vToEye=(cameraPosition-p_)*ways_; for (int k=0;k<2;k++) { vToLamp[k]=(lampsAt[k]-p_)*ways_; vReached[k]=reaches(k,p_); }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBox, vSide, vToLamp[2], vToEye; varying float vReached[2]; flat varying float vNumber;\n${writingLook}
      vec4 ownOf(float n) { return fract(sin(vNumber*vec4(12.9898,78.233,37.719,93.989)+n)*43758.5453); }
      // How bright the lamp stands in this edge, so far ALONG it, 0 to 1. The edge runs up at the front of a plate, and inwards on its top.
      float gleam(vec3 toLamp,float along,bool top,float soft_) {
        vec3 h=normalize(toLamp)+normalize(vToEye); float asked=(top ? h.z : h.y)/max(length(top ? h.xy : h.xz),.05); vec4 r=ownOf(1.), q=ownOf(5.);
        float nods=.36*sin(6.2832*(along*(.45+.55*r.x)+r.y))+.17*sin(6.2832*(along*(1.3+1.1*q.x)+q.y)), off=(nods-asked)/soft_; return exp(-off*off);
      }`).replace('#include <opaque_fragment>', `
      vec3 falls=reflectedLight.directDiffuse*3.14, shines=reflectedLight.directSpecular; vec3 at=vBox*vec3(${real(wall.thick)},${real(wall.tall)},${real(wall.deep)});
      if (abs(vSide.x) > .5) {
        // A look goes in at one face and slides aside in the glass until it comes out of the other.
        vec2 q=at.zy, w=fwidth(q), slides=-vToEye.zy/max(abs(vToEye.x),.05)*${real(wall.thick/1.5)}; float foot=max(w.x,w.y), edge=min(${real(wall.deep/2)}-abs(q.x),${real(wall.tall/2)}-abs(q.y)), rim=exp(-edge/max(.0014,.7*foot));
        // The writing, the bright inner side of its edges, and a breath of green in its depth.
        outgoingLight=inked(falls)*writingIn(uint(vNumber)*37u+64u,(q+${real(page/2)})/${real(page)},slides/${real(page)},w/${real(page)})*.60+falls*(rim*vec3(.050,.080,.080)+vec3(.0006,.0014,.0015))+shines*.8;
      } else {
        // From far away the gleams of many plates run together into a glimmer.
        // On the far side of a plate comes out what it has led there from the lamps.
        bool top=abs(vSide.y) > .5; float led=step(.5,vSide.z)*(.10+.55*ownOf(9.).x*ownOf(9.).x), along=(top ? vBox.z : vBox.y)+.5, far_=smoothstep(.02,.10,fwidth(along)); outgoingLight=falls*vec3(.70,.95,1.)*.045;
        ${[0, 1].map(k => `{ float d2=dot(vToLamp[${k}],vToLamp[${k}]), g=mix(gleam(vToLamp[${k}],along,top,.085)+.20*gleam(vToLamp[${k}],along,top,.30),.16,far_); outgoingLight+=(vec3(.80,.95,1.)*g*1.25+vec3(.42,.80,.72)*led)*vReached[${k}]/(d2+.30); }`).join('\n        ')}
      }
      #include <opaque_fragment>`);
  };
  const mesh = new T.InstancedMesh(shape, material, stands.length);
  stands.forEach(({ matrix }, k) => mesh.setMatrixAt(k, matrix));
  mesh.renderOrder = 4;
  return mesh;
}

/**
 * For the shader of whatever lies on the petals: `onPetal` takes a place on the shut floor to where it is while each petal hangs down by its number of `turns`, in radians, and `turnsWith` does so with a direction that pointed up. LIES says how far out from the middle a place is, 1 at the ring, and how far
 * aside of the middle line of its petal, and WAY where this line points. What lies farther out than the ring does not move.
 */
export const petalOf = `
  uniform float turns[${lock.stems}]; attribute vec2 lies, way;
  float turnOf(vec2 way_) { float n=floor(atan(way_.y,way_.x)*${real(lock.stems/2/Math.PI)}); return turns[int(n < 0. ? n+${real(lock.stems)} : n)]; }
  vec3 turnsWith(vec3 up) { float turn=turnOf(way); return lies.x > 1. ? up : vec3(-way.x*sin(turn),cos(turn),way.y*sin(turn)); }
  vec3 onPetal(vec3 p) { if (lies.x > 1.) return p; float turn=turnOf(way), from=${real(ring.inner)}*(1.-lies.x), far_=${real(ring.inner)}-from*cos(turn); return vec3(way.x*far_-way.y*lies.y,-from*sin(turn),-(way.y*far_+way.x*lies.y))+p.y*turnsWith(vec3(0.,1.,0.)); }`;
/**
 * Panes of clear glass, drawn by hand, 14 mm thick. SHAPE has for each point the way `out` of its room, whether it lies on a petal, and in `own` where in its pane it is, -1 to 1, and the number of the pane. They swell a little, so the lamps stand small in nearly each of them, twice, on its
 * front and on its back. When the gas streams in, the panes of the wall give way a little and tremble, and the lamps in them run to and fro. All panes tell the lens how far away they are, because the plates behind them leave no depth, and take a SHARE of the light from what is behind.
 */
export function createPanes(shape, shared, share, trembles = 0) {
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({ uniforms:shared, transparent:true, side:T.DoubleSide, premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`attribute vec3 own; varying vec3 vOwn, world, out_, along; ${petalOf}
      void main(){ vOwn=own; world=(modelMatrix*vec4(onPetal(position),1.)).xyz; out_=mat3(modelMatrix)*turnsWith(normal); along=normalize(cross(abs(normal.y) > .5 ? vec3(way.x,0.,-way.y) : vec3(0.,1.,0.),normal)); gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }`,
    fragmentShader:`varying vec3 vOwn, world, out_, along; uniform float after; ${twoLamps}
      float chance(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float soft_(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(chance(i),chance(i+vec2(1.,0.)),f.x),mix(chance(i+vec2(0.,1.)),chance(i+1.),f.x),f.y); }
      void main(){
        vec3 seen=normalize(world-cameraPosition), face=normalize(out_), aside=normalize(along), up_=cross(face,aside); float k=vOwn.z, bulge=.050+${real(trembles)}*exp(-1.15*max(after,0.))*(1.-exp(-7.*max(after,0.)))*sin(after*(17.+2.*sin(k*3.1))+k*2.3);
        // Drawn glass is never quite flat: slow waves go through it.
        vec2 at=vOwn.xy*3.+k*7., waves=.022*sin(at.xy*vec2(1.7,2.3)+1.6*sin(at.yx*vec2(1.3,.9)+k)); vec3 n=normalize(face+aside*(vOwn.x*bulge+waves.x)+up_*(vOwn.y*bulge+waves.y)); if (dot(n,seen) > 0.) n=-n;
        float facing=abs(dot(seen,n)), once=.04+.96*pow(1.-facing,5.); vec3 ray=reflect(seen,n), back=reflect(seen,normalize(n+aside*.011+up_*.006)), light=vec3(.0005,.0009,.0019);
        // Fine dust and smears of old hands catch what falls on them.
        float smears=soft_(vOwn.xy*vec2(9.,4.)+k*3.)*(.6+.4*sin(at.x*3.1+2.*sin(at.y*2.2))), edge=max(abs(vOwn.x),abs(vOwn.y));
        ${[0, 1].map(k => `{ vec3 d=lampsAt[${k}]-world; float far_=length(d), wide=.036/far_, front=.10+.90*smoothstep(-.10,.60,-dot(lampsAim[${k}],d/far_)); d/=far_;
          for (int side_=0;side_<2;side_++) { float off=length((side_ == 0 ? ray : back)-d); light+=vec3(.80,.92,1.)*lampsOn[${k}]*front*once*(side_ == 0 ? 1. : .7)*(300.*smoothstep(1.15*wide,.75*wide,off)+14.*exp(-off*off/(wide*wide*7.))); }
          light+=vec3(.80,.92,1.)*reaches(${k},world)*abs(dot(face,d))/(far_*far_+.3)*(.0016+.010*smears+.030*smoothstep(.90,1.,edge)); }`).join('\n        ')}
        gl_FragColor=vec4(light,${real(share)}+once*(1.-${real(share)}));
      }` }));
  mesh.renderOrder = 3;
  return mesh;
}

// Small things round the builders in space: the line that holds them, the breath of their nozzles, mirrors that turn before the star, and pictures of ships that are far away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { build, rests } from './light-prepare.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';

/** A line from the back of one to another place. It hangs in no direction, because nothing pulls it; it keeps slow bends of its own. */
export function tether() {
  const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color:0xb89a6c, roughness:.55, metalness:.2 })), out = new T.Vector3();
  if (film.ultra) {
    mesh.material.defines={ USE_UV:'' };
    mesh.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        // Two lays of counter-wound cord cross one another round the cable.
        float roll=vUv.y*37.69911, run=vUv.x*848.23;
        float weave=cos(run+roll)+cos(run-roll);
        float visible=1.-smoothstep(.9,3.12,fwidth(run)+fwidth(roll));
        diffuseColor.rgb*=1.+.145*weave*visible;
      `);
    };
  }
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  function lay(who, end, seconds) {
    who.root.updateWorldMatrix(true, true);
    const start = who.hold.getWorldPosition(new T.Vector3());
    // It leaves the eye on the back upwards and to the rear, clear of the wings, and is slack in between.
    const [a, b] = [[0,.30,.40], [0,.45,1.1]].map(way => out.set(...way).applyQuaternion(who.root.getWorldQuaternion(new T.Quaternion())).add(start).clone());
    const between = [.35, .7].map((k, i) => b.clone().lerp(end, k).add(out.set(.3*Math.sin(2.1*i + .22*seconds), .35*Math.cos(1.7*i + .17*seconds), .2)));
    mesh.geometry.dispose();
    mesh.geometry = new T.TubeGeometry(new T.CatmullRomCurve3([start, a, b, ...between, end], false, 'centripetal'), opticsSize(120,360), .0065, opticsSize(7,24));
  }
  return { mesh, lay };
}

/** Steam that freezes as it leaves the nozzle: a short cone of ice dust that flies on for ever, thinner and thinner. */
export function breathOfIce(star) {
  const many = opticsSize(900,3600);
  const shape = new T.BufferGeometry(), lots = Float32Array.from({ length:many*4 }, (_, i) => { const x = Math.sin(i*91.7 + 3.1)*43758.5453; return x - Math.floor(x); });
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array(many*3), 3));
  shape.setAttribute('lot', new T.BufferAttribute(lots, 4));
  const uniforms = { since:{ value:-1 }, high:{ value:1080 }, starColour:{ value:star.colour } };
  const mesh = new T.Points(shape, new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 lot; uniform float since, high; varying float shines;
      void main() {
        // Four nozzles at the two ends of the harness, two at a time. Each grain leaves at its own moment and keeps its speed.
        float left = lot.x*.42, t = since - left, side = lot.y < .5 ? -1. : 1., turn = 6.2831853*fract(lot.y*37.), wide = .30*sqrt(lot.z);
        vec3 way = normalize(vec3(side*.45 + wide*cos(turn), -.90, -.15 + wide*sin(turn)));
        vec3 p = vec3(side*.215,-.10,-.43) + way*max(t,0.)*(.55 + 1.5*lot.w);
        vec4 e = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*e;
        // They tumble, and each flashes when a face of it turns to the star.
        float flash = pow(clamp(.5 + .5*sin(t*(5. + 14.*lot.w) + lot.z*40.), 0., 1.), 12.);
        shines = t < 0. ? 0. : (.10 + 1.6*flash)*exp(-t*1.5)*smoothstep(0.,.04,t);
        gl_PointSize = t < 0. ? 0. : clamp(high*.0032/-e.z, 1.2, 4.5)*(1. + .6*flash);
        ${engrave(`
          shines*=.25;
          gl_PointSize*=.82+.33*lot.w;
        `)}
      }`,
    fragmentShader:`
      uniform vec3 starColour; varying float shines;
      void main() { vec2 q = gl_PointCoord*2. - 1.; gl_FragColor = vec4(starColour*vec3(.6,.72,.9)*shines*exp(-dot(q,q)*3.)*.5, 1.); }`,
  }));
  mesh.frustumCulled = false;
  if (film.ultra) mesh.onBeforeRender = renderer => {
    uniforms.high.value=renderer.getRenderTarget()?.height ?? 2160;
    mesh.material.uniformsNeedUpdate=true;
  };
  /** A breath that WHO has given at the moment BEGAN. */
  function blow(who, seconds, began) {
    who.root.updateWorldMatrix(true, false);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(who.root.matrixWorld);
    mesh.matrixWorldNeedsUpdate = true;
    uniforms.since.value = seconds - began;
  }
  return { mesh, blow };
}

const far = 3000;
/** One of the great mirrors, far away. It covers the right half of the star, and then it turns out of its light: a sunrise without a sky. */
export function turningMirror(star) {
  const uniforms = { starWay:{ value:star.way }, wide:{ value:.2 } };
  const mesh = new T.Mesh(new T.PlaneGeometry(far*2, far*4).translate(far, 0, 0), new T.ShaderMaterial({
    uniforms, side:T.DoubleSide, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor, blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor,
    vertexShader:'varying vec3 at; varying float inwards; void main(){ vec4 w=modelMatrix*vec4(position,1.); at=w.xyz; inwards=position.x; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader:`
      uniform vec3 starWay; uniform float wide; varying vec3 at; varying float inwards;
      void main() {
        float off=acos(clamp(dot(normalize(at-cameraPosition),starWay),-1.,1.))/wide, along=exp(-max(0.,off-.3)*1.1), d=inwards/${far}.;
        // It mirrors the same sky that lies behind it, so away from the star nobody can tell that it is there. Along the hem the light of the star creeps round.
        vec3 c=vec3(.0014,.0024,.0085)+vec3(1.,.50,.14)*(3.4*exp(-d*900.)*along+.10*exp(-d*60.)*along*along);
        gl_FragColor=vec4(c,max((1.-smoothstep(1.15,1.55,off)),exp(-d*900.)*along*along));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -90;
  const way = new T.Vector3(), right = new T.Vector3();
  /** Puts its edge so many radii of the star BESIDE the middle of it. GONE goes from 0 to 1 while it turns away. */
  function place(camera, { way:toStar, wide }, beside, gone) {
    mesh.visible = gone < 1;
    uniforms.wide.value = wide;
    camera.updateMatrixWorld();
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    way.copy(toStar).addScaledVector(right, Math.tan(wide)*(beside + 1.15*gone) + .9*gone**4).normalize();
    mesh.position.copy(camera.position).addScaledVector(way, far);
    mesh.lookAt(camera.position);
  }
  return { mesh, place };
}

/** The last mirror, so near that one sees no end of it. It is drawn up before us and shows the face of the star. */
export function goldenMirror() {
  const uniforms = { drawn:{ value:0 }, seconds:{ value:0 } };
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms, glslVersion:T.GLSL3, depthTest:false, depthWrite:false, transparent:true,
    vertexShader:'out vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:`
      in vec2 at; out vec4 color; uniform float drawn, seconds;
      float lot(vec2 p) { vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float soft(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(lot(i),lot(i+vec2(1,0)),f.x),mix(lot(i+vec2(0,1)),lot(i+1.),f.x),f.y); }
      const mat2 on=mat2(1.6,1.2,-1.2,1.6);
      float folds(vec2 p) { float s=.5*soft(p); p=on*p; s+=.27*soft(p); p=on*p; s+=.14*soft(p); p=on*p; return s+.09*soft(p); }
      void main() {
        // Its hem runs up over the picture, a little slanted. Under it the film still trembles in long soft waves, and what it shows is drawn out by them.
        vec2 p=(at-.5)*vec2(1.778,1.); float hem=-.95+2.1*drawn+.30*p.x, d=hem-p.y;
        if (d < 0.) { float line=exp(d*70.); color=vec4(vec3(1.,.55,.16)*2.2*line,line); return; }
        float slack=exp(-d*2.2)*(1.-.5*drawn), wave=sin(p.x*5.+d*9.+seconds*2.)*.6+sin(p.x*9.-d*17.+2.-seconds*3.)*.3;
        vec2 q=vec2(p.x*1.6+slack*.35*wave,p.y*2.2+slack*.2*wave)+vec2(.10*seconds,0.), bent=q+1.4*vec2(folds(q+3.),folds(q+9.));
        float heat=folds(bent*1.5), thin=1.-abs(2.*folds(bent*3.1+7.)-1.), glows=smoothstep(.36,.92,heat)+.30*pow(thin,4.);
        vec3 face=mix(vec3(.16,.045,.004),mix(vec3(.92,.40,.045),vec3(1.9,1.12,.24),smoothstep(.45,1.1,glows)),smoothstep(.0,.6,glows));
        color=vec4(face*(1.+.40*wave*slack)*(1.-.45*dot(p,p))+vec3(1.,.62,.22)*2.6*exp(-d*60.),1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  return { mesh, state:uniforms };
}

/** Something that is so far away that it looks the same all the time: it is drawn once, from the place EYE, and then only its picture stands there. LIGHTS shine on it. */
export async function farPicture(renderer, thing, { eye, lights, environment, turn, wide = 1024 }) {
  const stage = new T.Scene(), looks = new T.PerspectiveCamera(), box = new T.Box3().setFromObject(thing), middle = box.getCenter(new T.Vector3()), far = middle.distanceTo(eye);
  stage.add(thing, ...lights);
  stage.environment = environment;
  stage.environmentRotation.copy(turn);
  looks.position.copy(eye);
  looks.lookAt(middle);
  looks.updateMatrixWorld();
  // How much room it takes, seen from there.
  const half = new T.Vector2(), corner = new T.Vector3();
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(looks.matrixWorldInverse);
    half.max(new T.Vector2(Math.abs(corner.x/corner.z), Math.abs(corner.y/corner.z)));
  }
  half.multiplyScalar(1.04);
  if (film.ultra) wide = Math.min(wide*2,Math.floor(4096*Math.min(1,half.x/half.y)));
  Object.assign(looks, { fov:2*Math.atan(half.y)*180/Math.PI, aspect:half.x/half.y, near:far*.2, far:far*3 });
  looks.updateProjectionMatrix();
  const picture = new T.WebGLRenderTarget(wide, Math.max(16, Math.round(wide*half.y/half.x)), { type:T.HalfFloatType, samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  // Everything of it goes to the card in small portions first, so that the film beside it runs on.
  const tiny = new T.WebGLRenderTarget(16, 16, { type:T.HalfFloatType });
  await build(renderer, stage, looks, tiny, rests());
  tiny.dispose();
  const before = renderer.getRenderTarget(), colour = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(picture);
  renderer.clear();
  renderer.render(stage, looks);
  renderer.setRenderTarget(before);
  renderer.setClearColor(colour, alpha);
  const mesh = new T.Mesh(new T.PlaneGeometry(2*half.x*far, 2*half.y*far), new T.ShaderMaterial({
    uniforms:{ picture:{ value:picture.texture } }, depthWrite:false, transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:'varying vec2 at; void main(){ at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'uniform sampler2D picture; varying vec2 at; void main(){ gl_FragColor=texture2D(picture,at); }',
  }));
  mesh.position.copy(middle);
  mesh.quaternion.copy(looks.quaternion);
  return { mesh, dispose() { picture.dispose(); } };
}

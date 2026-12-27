// The glowing fog of the first second, as a real volume of light: a ray through every point of the picture gathers what the gas
// sends towards us, and thick gas hides what is behind it. The particles in it bounce and cannot get away until the fog thins.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

let loading;
/** A cube of turbulent gas that repeats without a seam. Red: how dense, green: how hot. */
export const turbulence = () => loading ??= fetch((fileRoot + 'models/cosmos-fog.bin')).then(answer => answer.arrayBuffer()).then(bytes => {
  const cube = new T.Data3DTexture(new Uint8Array(bytes), 80, 80, 80);
  cube.format = T.RGFormat;
  cube.wrapS = cube.wrapT = cube.wrapR = T.RepeatWrapping;
  cube.magFilter = T.LinearFilter;
  cube.minFilter = T.LinearMipmapLinearFilter;
  cube.generateMipmaps = true;
  cube.needsUpdate = true;
  return cube;
});

export const wholeScreen = `
  out vec2 at;
  void main(){at=uv;gl_Position=vec4(position.xy,1.,1.);}`;

const fragmentShader = `
  precision highp sampler3D;
  in vec2 at;
  out vec4 color;
  uniform sampler3D gas;
  uniform mat4 toWorld;
  uniform vec2 lens;
  uniform vec3 eye;
  uniform float seconds, thick, heat, stride;
  uniform vec3 place; // where in the cube of gas the flight begins
  uniform int steps;
  // What gas of this heat sends out: ember, gold, white.
  vec3 fire(float t){
    vec3 c=vec3(.10,.012,.0015)*smoothstep(.02,.30,t);
    c=mix(c,vec3(.62,.135,.018),smoothstep(.22,.48,t));
    c=mix(c,vec3(1.35,.60,.16),smoothstep(.42,.70,t));
    c=mix(c,vec3(1.75,1.15,.52),smoothstep(.64,.92,t));
    return mix(c,vec3(3.4,2.75,1.85),smoothstep(.90,1.30,t));
  }
  float gasAt(vec3 q,out float hot){
    vec2 wide=textureLod(gas,q,0.).rg;
    vec3 bent=q*2.7+vec3(.09,-.06,.05)*(wide.g-.5)*3.+seconds*vec3(.006,-.013,.004);
    vec2 fine=textureLod(gas,bent,0.).rg, small=textureLod(gas,bent*3.1-seconds*vec3(.011,.02,-.008),0.).rg;
    hot=wide.g*.44+fine.g*.34+small.g*.22;
    return wide.r*.55+fine.r*.30+small.r*.15;
  }
  void main(){
    vec3 way=normalize(mat3(toWorld)*vec3((at*2.-1.)*lens,-1.));
    float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 light=vec3(0.);
    float through=1., t=.12;
    for(int i=0;i<steps&&through>.012;i++){
      float s=(.040+.048*t)*stride, h=t+s*grain;
      vec3 q=(eye+way*h)*.105+place+seconds*vec3(-.0060,.0110,.0045);
      float hot, d=gasAt(q,hot);
      float body=smoothstep(.40,.70,d);
      // Towards the hot side a fold is bright, away from it it is in its own shade.
      float side=textureLod(gas,q+vec3(.022,.034,-.014),0.).r;
      float lit=clamp(.55+2.4*(d-side),.06,1.4);
      float k=thick*(.10+2.6*body);
      float part=1.-exp(-k*s);
      light+=through*part*fire(heat*(.16+.92*smoothstep(.26,.84,hot))*mix(.50,1.22,lit));
      through*=1.-part;
      t+=s;
    }
    color=vec4(light,1.-through);
  }`;

/** The volume, marched on a sheet of half the size or less and laid over the scene. */
export async function createFog() {
  const small = new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, depthBuffer:false }), size = new T.Vector2();
  const uniforms = { gas:{value:await turbulence()}, toWorld:{value:new T.Matrix4()}, lens:{value:new T.Vector2()}, eye:{value:new T.Vector3()}, seconds:{value:0}, thick:{value:1}, heat:{value:1}, place:{value:new T.Vector3(.26, .74, .22)}, steps:{value:60}, stride:{value:1} };
  let shrink = 2;
  const march = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion:T.GLSL3, uniforms, vertexShader:wholeScreen, fragmentShader, depthTest:false, depthWrite:false }));
  march.frustumCulled = false;
  const alone = new T.Scene();
  alone.add(march);
  const sheet = new T.Mesh(march.geometry, new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms:{ small:{value:small.texture} }, vertexShader:wholeScreen, depthTest:false, depthWrite:false, transparent:true,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    // The grain of the steps is even in every square of three by three points, so their mean takes it away.
    fragmentShader:`in vec2 at; out vec4 color; uniform sampler2D small;
      void main(){ vec2 p=1./vec2(textureSize(small,0)); color=vec4(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) color+=texture(small,at+p*vec2(x,y)); color/=9.; }`,
  }));
  sheet.frustumCulled = false;
  sheet.onBeforeRender = (renderer, _, camera) => {
    const target = renderer.getRenderTarget();
    target ? size.set(target.width, target.height) : renderer.getDrawingBufferSize(size);
    const w = Math.round(size.x/shrink), h = Math.round(size.y/shrink);
    if (small.width !== w || small.height !== h) small.setSize(w, h);
    uniforms.toWorld.value.copy(camera.matrixWorld);
    uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);
    uniforms.lens.value.set(1/camera.projectionMatrix.elements[0], 1/camera.projectionMatrix.elements[5]);
    renderer.setRenderTarget(small);
    renderer.render(alone, camera);
    renderer.setRenderTarget(target);
  };
  /** How finely it is marched: 2, 1 or 0. */
  function setFineness(fineness) {
    shrink = [4, 3, 2][fineness];
    uniforms.steps.value = [16, 32, 60][fineness];
    uniforms.stride.value = [2.9, 1.75, 1][fineness];
  }
  return { sheet, uniforms, setFineness, dispose() { small.dispose(); } };
}

/** The particles. Each goes from one collision to the next until it is FREE, and then for ever straight on. */
export function createParticles({ count = 9000, room = 13 } = {}) {
  const random = sequence(7367), shape = new T.BufferGeometry(), numbers = many => new T.Float32BufferAttribute(Float32Array.from({ length:count*many }, random), many);
  shape.setAttribute('position', numbers(3));
  shape.setAttribute('own', numbers(4));
  const uniforms = { seconds:{value:0}, free:{value:0}, flown:{value:0}, middle:{value:new T.Vector3()}, room:{value:room}, thick:{value:1}, heat:{value:1}, amount:{value:1}, pixels:{value:1000} };
  const cloud = new T.Points(shape, new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms, transparent:true, depthWrite:false, depthTest:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:`
      in vec4 own;
      uniform vec3 middle;
      uniform float seconds, free, flown, room, thick, heat, amount, pixels;
      out vec3 light;
      vec3 chance(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
      vec3 stop(float n){return chance(vec3(n,own.x*917.,own.y*613.))-.5;}
      void main(){
        // Between two collisions it flies straight: from one stop of its walk to the next.
        float beat=seconds*(1.6+2.2*own.w)+own.z*40., n=floor(beat), s=beat-n;
        vec3 walk=mix(stop(n),stop(n+1.),s)*(.34+.4*own.w);
        vec3 course=normalize(own.xyz-.5+1e-3);
        vec3 p=position*room+walk*(1.-free)+course*flown*(1.2+own.w);
        p=mod(p-middle+.5*room,room)-.5*room;
        float far=length(p);
        vec4 eye=viewMatrix*vec4(p+middle,1.);
        gl_Position=projectionMatrix*eye;
        float big=.010+.020*pow(own.w,6.), wide=big*pixels/-eye.z, shown=clamp(wide,1.5,26.);
        gl_PointSize=2.*shown;
        // Gas hides it: in the thick fog only the nearest are seen.
        float seen=exp(-far*thick*.62)*smoothstep(.5*room,.32*room,far)*smoothstep(.12,.55,-eye.z);
        light=mix(vec3(3.2,1.5,.62),vec3(5.,4.3,3.4),clamp(heat,0.,1.))*amount*seen*(.35+2.4*pow(own.w,5.))*min(1.,wide*wide/(shown*shown));
      }`,
    fragmentShader:`
      in vec3 light;
      out vec4 color;
      void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); color=vec4(light*max(0.,exp(-14.*r)+.16*exp(-3.5*r)-.005),0.); }`,
  }));
  cloud.frustumCulled = false;
  cloud.onBeforeRender = (renderer, _, camera) => {
    uniforms.pixels.value = renderer.getCurrentViewport(new T.Vector4()).w*camera.projectionMatrix.elements[5]*.5;
    cloud.material.uniformsNeedUpdate = true;
  };
  return { cloud, uniforms };
}

// The glowing fog of the first second, as a real volume of light: a ray through every point of the picture gathers what the gas
// sends towards us, and thick gas hides what is behind it. The particles in it bounce and cannot get away until the fog thins.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { formatOf, opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';
import { sequence } from './sea.mjs';
import { gentle } from '../gentle-light.mjs';
import { followLast, neutrino, soloCamera, trail } from './cosmos-traveller.mjs';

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
  uniform float seconds, thick, heat, stride, drift;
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
    ${engrave(`
    // Shear the fourth octave across the hot folds, carrying heat and
    // density together. Keep the same column density through the cloud.
    vec2 filaments=textureLod(gas,bent*7.1+vec3(small.yx,small.y)*.086,0.).rg;
    hot+=.073*(filaments.g-.5);
    small.r+=.31*(filaments.r-.5);
    `)}
    return wide.r*.55+fine.r*.30+small.r*.15;
  }
  void main(){
    vec3 way=normalize(mat3(toWorld)*vec3((at*2.-1.)*lens,-1.));
    vec3 gasEye=eye+vec3(0.,0.,drift);
    float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 light=vec3(0.);
    float through=1., t=.12;
    for(int i=0;i<steps&&through>.012;i++){
      float s=(.040+.048*t)*stride, h=t+s*grain;
      vec3 q=(gasEye+way*h)*.105+place+seconds*vec3(-.0060,.0110,.0045);
      float hot, d=gasAt(q,hot);
      float body=smoothstep(.40,.70,d);
      // Towards the hot side a fold is bright, away from it it is in its own shade.
      float side=textureLod(gas,q+vec3(.022,.034,-.014),0.).r;
      float lit=clamp(.55+2.4*(d-side),.06,1.4);
      ${engrave(`
      float shade=textureLod(gas,q+vec3(.010,.015,-.006),0.).r;
      float broad=textureLod(gas,q+vec3(.047,.072,-.030),0.).r;
      lit*=clamp(1.+.66*(side-.57*shade-.43*broad),.73,1.28);
      `)}
      float k=thick*(.10+2.6*body);
      float part=1.-exp(-k*s);
      light+=through*part*fire(heat*(.16+.92*smoothstep(.26,.84,hot))*mix(.50,1.22,lit));
      through*=1.-part;
      t+=s;
    }
    color=vec4(light,1.-through);
  }`;

/** The volume is integrated on its own sheet, at full size for the master. */
export async function createFog() {
  const small = new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, depthBuffer:false }), size = new T.Vector2();
  const uniforms = { gas:{value:await turbulence()}, toWorld:{value:new T.Matrix4()}, lens:{value:new T.Vector2()}, eye:{value:new T.Vector3()}, seconds:{value:0}, thick:{value:1}, heat:{value:1}, place:{value:new T.Vector3(.26, .74, .22)}, steps:{value:60}, stride:{value:1}, drift:{value:0} };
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
    // This full-resolution march uses the eye and focal length only.
    // Subpixel offsets affect the particles, never the fog behind them.
    if (formatOf(renderer).capture?.repeat) return;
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
    shrink = opticsSize([4, 3, 2][fineness],1);
    uniforms.steps.value = opticsSize([16, 32, 60][fineness],120);
    // Two geometric steps must reach exactly as far as one online step.
    uniforms.stride.value = opticsSize([2.9, 1.75, 1][fineness],(Math.sqrt(1.048)-1)/.048);
  }
  return { sheet, uniforms, setFineness, dispose() { small.dispose(); } };
}

/** The particles. Each goes from one collision to the next until it is FREE, and then for ever straight on. */
export function createParticles(cue, contact) {
  const count = 18000, room = 13;
  const random = sequence(7367), shape = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  // The seeded stream already has a left-to-right crossing at cue.gone.
  // Move its complete pair of attributes to the front so all quality tiers
  // retain that same ordinary member as the population dwindles to one.
  const last = 14610;
  for (const name of ['start', 'own']) {
    const data = Float32Array.from({ length:count*4 }, random);
    const first = data.slice(0,4);
    data.copyWithin(0,4*last,4*last+4);
    data.set(first,4*last);
    shape.setAttribute(name, new T.InstancedBufferAttribute(data, 4));
  }
  shape.instanceCount = count;
  const solo = soloCamera(cue, contact);
  const uniforms = { ...solo.uniforms, seconds:{value:0}, free:{value:0}, flown:{value:0}, speed:{value:0}, advance:{value:0}, middle:{value:new T.Vector3()}, observer:{value:new T.Matrix4()}, room:{value:room}, thick:{value:1}, motion:{value:1}, remaining:{value:1}, pixels:{value:1000} };
  const cloud = new T.Mesh(shape, new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms, transparent:true, depthWrite:false, depthTest:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      in vec4 start, own;
      ${trail}
      ${followLast}
      uniform mat4 observer;
      uniform vec3 middle;
      uniform float seconds, free, flown, speed, advance, room, thick, remaining, pixels;
      vec3 chance(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
      vec3 stop(float n){return chance(vec3(n,own.x*917.,own.y*613.))-.5;}
      void main(){
        // Between two collisions it flies straight: from one stop of its walk to the next.
        float beat=seconds*(1.6+2.2*own.w)+own.z*40., n=floor(beat), s=beat-n;
        vec3 walk=mix(stop(n),stop(n+1.),s)*(.34+.4*own.w);
        vec3 course=normalize(own.xyz-.5+1e-3);
        // Two crossing streams make the change of motion visible against the expanding gas.
        if(start.w<.45) course=normalize(vec3(1.,.17,-.4)+course*.13);
        if(start.w>.77) course=normalize(vec3(-.89,.28,.71)+course*.10);
        course*=1.2+own.w;
        vec3 p=start.xyz*room+walk*(1.-free)+course*flown;
        p=mod(p-middle+.5*room,room)-.5*room;
        float far=length(p);
        vec4 eye=observer*vec4(p+middle,1.);
        if(-eye.z<=.12 || far>=.5*room){gl_Position=vec4(0.,0.,2.,1.);return;}
        float size=pow(own.w,6.), wide=(.018+.046*size)*pixels/-eye.z, shown=clamp(wide,3.5,.054*pixels);
        // Project the velocity relative to the moving camera. A particle coming straight
        // at the eye stays a point, one crossing close to it leaves a long tapered image.
        vec3 relative=mat3(observer)*(course*speed+vec3(0.,0.,advance));
        vec2 axis=relative.xy-relative.z*eye.xy/eye.z;
        // Gas hides it: in the thick fog only the nearest are seen.
        float seen=exp(-far*thick*.62)*(1.-smoothstep(.32*room,.5*room,far))*smoothstep(.12,.55,-eye.z);
        phase=seconds/.96+own.y;
        float density=1.-smoothstep(.5*remaining,remaining,float(gl_InstanceID));
        power=.85*density*seen*(.14+1.05*pow(own.w,4.))*min(1.,wide*wide/(shown*shown));
        float radius=shown*(-eye.z)/pixels, exposure=(.018+.021*size)*free;
        follow(eye,radius,axis,exposure);
        trace(eye,radius,axis,exposure);
      }`,
    fragmentShader:neutrino,
  }));
  cloud.frustumCulled = false;
  cloud.onBeforeRender = (renderer, _, camera) => {
    uniforms.motion.value = gentle() ? .25 : 1;
    uniforms.pixels.value = renderer.getCurrentViewport(new T.Vector4()).w*camera.projectionMatrix.elements[5]*.5;
    cloud.material.uniformsNeedUpdate = true;
  };
  function draw(camera, group, time, level, fade, values) {
    cloud.visible = time < contact.time;
    if (!cloud.visible) return;
    const limit = [4500, 9500, count][level];
    const remaining = 1 + 2*limit*(1-fade);
    shape.instanceCount = Math.min(limit, Math.ceil(remaining));
    uniforms.remaining.value = remaining;
    uniforms.middle.value.copy(group.position);
    uniforms.observer.value.copy(group.matrixWorldInverse);
    uniforms.seconds.value = time+.7;
    for (const name in values) uniforms[name].value = values[name];
    cloud.renderOrder = time >= cue.gone ? 7 : 2;
    cloud.material.depthTest = time >= cue.gone;
    solo.follow(camera,time);
  }
  return { cloud, draw };
}

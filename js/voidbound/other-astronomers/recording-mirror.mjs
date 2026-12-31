// The same operator is visible in the glass of the instruments. Work in
// camera space so the centre of the objective is always the shooting eye.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { patched } from './reef-surface.mjs';
import { wetGlass } from './glass-optics.mjs';
import { createRecordingSwimmer } from './swimmer.mjs';
import { recordingCamera } from './recording-camera.mjs';
import { formatOf } from './light-fineness.mjs';

const vector = (...xyz) => new T.Vector3(...xyz);
async function operator(format) {
  const rig = recordingCamera(), swimmer = await createRecordingSwimmer({ seed:17, best:format.best });
  const catchlight = { value:0 };
  // Only lift light already reflected by the cornea. In the mirror the
  // operator's right eye is on the right of the lens.
  patched(swimmer.mesh.material, 'operator catchlight', {
    uniforms:{ catchlight }, fragmentDeclare:'uniform float catchlight;\n',
    fragment:{ lights_fragment_end:`
      if (skin.eye>.5 && vViewPosition.x>0.)
        reflectedLight.directSpecular*=1.+catchlight*vec3(.32,.76,1.05);` },
  });
  const {root} = swimmer, pivot=vector(), scale=1.18;
  const {x_center, depth, radius} = rig.userData.handle;
  // The luminous collars throw a little light across the curled fingers.
  for (const side of [-1,1]) {
    const spill = new T.PointLight(0x84dfff, .43, .26, 2);
    spill.position.set(side*(x_center-.026),.032,depth-radius-.078);
    rig.add(spill);
  }
  // Centreline of each fluted grip in the camera model. The wrist trails
  // the knuckles, one barrel radius and a pad's thickness to the outside.
  const wristDepth = depth + .226;
  const wrist = vector((x_center+radius+.020)/scale,-.185,-.920);
  const grip = { wrist, pitch:0, offset:wrist.x-x_center/scale, depth:(wristDepth-depth)/scale, radius:radius/scale };
  root.scale.setScalar(scale);
  rig.add(root);
  function operate(t, glint) {
    catchlight.value=glint;
    const pitch = -.61+.053*Math.sin(1.6*t);
    root.rotation.x = pitch;
    // Pivot on the handles as each wingstroke lifts the swimmer.
    root.position.set(0,0,wristDepth).sub(pivot.copy(wrist).setX(0).applyQuaternion(root.quaternion).multiplyScalar(scale));
    grip.pitch = pitch;
    swimmer.draw(format.level);
    swimmer.swim(t,{ grip, energy:.44, look:.39, speak:.55, tone:1 });
    rig.userData.tally.emissiveIntensity=4.6+.7*Math.sin(t*3);
  }
  return {rig,operate};
}

// The reflected ray meets a plane through the objective. Project that
// intersection into the view of the operator from behind the glass. Each
// surface supplies its own normal, including the bulge of the detector.
export const inGlass = `
  ${wetGlass}
  uniform sampler2D operatorImage;
  uniform mat3 toOperator;
  uniform float silver, operatorSpan;
  // Reconstruct a magnified mip level with a cubic B-spline. Each bilinear
  // fetch covers four of the sixteen neighbours, including their alpha.
  vec4 smoothLevel(vec2 uv, float level) {
    vec2 size=vec2(textureSize(operatorImage,int(level)));
    vec2 p=uv*size-.5, f=fract(p), t=1.-f;
    vec2 first=t*t*t/6., last=f*f*f/6.;
    vec2 right=last+(1.+3.*f+3.*f*f-3.*f*f*f)/6.;
    vec2 lo=(floor(p)+.5-first/(1.-right))/size;
    vec2 hi=(floor(p)+1.5+last/right)/size;
    vec4 a=mix(textureLod(operatorImage,lo,level),textureLod(operatorImage,vec2(hi.x,lo.y),level),right.x);
    vec4 b=mix(textureLod(operatorImage,vec2(lo.x,hi.y),level),textureLod(operatorImage,hi,level),right.x);
    return mix(a,b,right.y);
  }
  // Premultiplied scene light. Scatter is the angular width of the reflection
  // in radians. A worn pane blurs fine details before it erases the silhouette.
  vec4 reflectionOfOperator(vec3 atGlass, vec3 outward, float scatter, bool magnified) {
    if (silver<=0.) return vec4(0.);
    vec3 toward = toOperator*(cameraPosition-atGlass);
    vec3 ray = reflect(-toward,normalize(toOperator*outward));
    float path=length(toward), width=operatorSpan;
    vec2 uv=(ray.xy*(toward.z/min(ray.z,-.001))-toward.xy)/width;
    // Filter the reflected footprint, including the magnification of curved
    // surfaces. Evaluate derivatives before clipping the virtual image.
    vec2 dx=dFdx(uv), dy=dFdy(uv);
    float blur=path*scatter/width;
    float footprint=sqrt(max(dot(dx,dx),dot(dy,dy))+blur*blur);
    float lod=log2(max(1.,footprint*float(textureSize(operatorImage,0).x)));
    float edge=1.-smoothstep(.43,.50,max(abs(uv.x),abs(uv.y)));
    float present=edge*silver*step(.001,-ray.z)*step(.001,-toward.z);
    if (present<=0.) return vec4(0.);
    // The main scene handles the leg from the pane to the lens. On the way
    // to the pane the water loses the warmer colours first.
    vec4 image;
    if (magnified) {
      // Blend adjacent levels continuously as the camera moves in.
      float last=floor(log2(float(textureSize(operatorImage,0).x)));
      float level=min(lod,last);
      image=mix(smoothLevel(.5+uv,floor(level)),smoothLevel(.5+uv,ceil(level)),fract(level));
    } else image=textureLod(operatorImage,.5+uv,lod);
    image.rgb*=exp(-vec3(.039,.018,.011)*path);
    return image*present;
  }
  vec4 reflectionOfOperator(vec3 atGlass, vec3 outward, float scatter) {
    return reflectionOfOperator(atGlass,outward,scatter,false);
  }
`;

/** Record one layer of reflected light against clear water. The main
 *  shot may itself be inside another render pass. */
export function reflectedView(renderer, samples = 2) {
  const colour = new T.Color();
  const format = formatOf(renderer);
  const target = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, samples, generateMipmaps:true,
    magFilter:T.LinearFilter, minFilter:T.LinearMipmapLinearFilter,
  });
  function draw(scene,eye,size) {
    const count = format.capture ? 4 : Math.min(samples, [0,2,4][format.level]);
    if (target.samples !== count) { target.dispose(); target.samples = count; }
    const side = size ?? (format.capture ? 1536 : [320,448,512][format.level]);
    target.setSize(side,side);
    const last=renderer.getRenderTarget(), alpha=renderer.getClearAlpha(), clear=renderer.autoClear;
    renderer.getClearColor(colour);
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0,0);
      renderer.autoClear=true;
      renderer.render(scene,eye);
    } finally {
      renderer.setClearColor(colour,alpha);
      renderer.autoClear=clear;
      renderer.setRenderTarget(last);
    }
  }
  return { target, draw };
}

/** One camera, held by a swimmer behind the lens. The upper window and
 *  the glass eye share the rig. Neither scene needs a separate mirror prop. */
export async function recordingMirror(renderer, { close = false } = {}) {
  // The front element alone fills more than 200 pixels in the deep close-up.
  const { target, draw } = reflectedView(renderer, close ? 4 : 2);
  const uniforms = {operatorImage:{value:target.texture},toOperator:{value:new T.Matrix3()},silver:{value:0},operatorSpan:{value:3.6}};
  const reflected = new T.Scene(), eye = new T.PerspectiveCamera(40,1,.04,90);
  const format = formatOf(renderer);
  const {rig,operate} = await operator(format);
  reflected.add(rig,new T.HemisphereLight(0xc6faff,0x496fa6,1.32));
  for (const [colour, power, place] of [[0xffc884,6.8,[-2.5,2.6,-2]],[0x60caff,5.8,[2,-1,-1]],[0x82dfff,10.4,[.35,2,2.8]]]) {
    const light = new T.DirectionalLight(colour,power);
    light.position.set(...place);
    rig.add(light,light.target);
  }
  const normal=vector();
  function update(camera,t,active,meters,{ axis, span=3.6, catchlight=0 }={}) {
    uniforms.silver.value=0;
    if (!active || !renderer || meters<=0 || meters>=32) return;
    const eyePoint=camera.position;
    if (axis) normal.copy(axis).normalize();
    else camera.getWorldDirection(normal).negate();
    uniforms.silver.value=Number(active)*(1-T.MathUtils.smoothstep(meters,18,32));
    const width=renderer.domElement.width;
    const size=width>2304 ? 2048 : width>1280 ? 1536 : 768;
    const side=format.capture ? 3072 : Math.min(size,[512,768,2048][format.level]);
    const distance=Math.max(.14,meters);
    eye.position.copy(eyePoint).addScaledVector(normal,-2*distance);
    eye.lookAt(eyePoint);
    eye.updateMatrixWorld();
    uniforms.toOperator.value.setFromMatrix4(eye.matrixWorldInverse);
    // The reflected camera and the surface shader use the same span in
    // metres. A narrower view gives the front element more source pixels.
    uniforms.operatorSpan.value=span;
    eye.fov=T.MathUtils.radToDeg(2*Math.atan(span/(4*distance)));
    eye.updateProjectionMatrix();
    rig.position.copy(eyePoint);
    rig.quaternion.copy(camera.quaternion);
    operate(t,catchlight);
    draw(reflected,eye,close ? side : undefined);
  }
  function dispose(){
    target.dispose();
    rig.traverse(mesh=>{
      if (!mesh.isMesh) return;
      mesh.material.dispose();
      mesh.customDepthMaterial?.dispose();
      mesh.customDistanceMaterial?.dispose();
    });
  }
  return { uniforms, update, dispose };
}

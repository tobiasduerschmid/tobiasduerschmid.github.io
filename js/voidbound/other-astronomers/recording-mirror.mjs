// The same operator is visible in the glass of the instruments. Work in
// camera space so the centre of the objective is always the shooting eye.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createRecordingSwimmer } from './swimmer.mjs';
import { recordingCamera } from './recording-camera.mjs';

const vector = (...xyz) => new T.Vector3(...xyz);
async function operator() {
  const rig = recordingCamera(), swimmer = await createRecordingSwimmer({ seed:17 });
  const {root} = swimmer, pivot=vector(), scale=1.18;
  const {x_center, depth, radius} = rig.userData.handle;
  // Centreline of each fluted grip in the camera model. The wrist trails
  // the knuckles, one barrel radius and a pad's thickness to the outside.
  const wristDepth = depth + .226;
  const wrist = vector((x_center+radius+.020)/scale,-.185,-.920);
  const grip = { wrist, pitch:0, offset:wrist.x-x_center/scale, depth:(wristDepth-depth)/scale, radius:radius/scale };
  root.scale.setScalar(scale);
  rig.add(root);
  function operate(t) {
    const pitch = -.61+.053*Math.sin(1.6*t);
    root.rotation.x = pitch;
    // Pivot on the handles as each wingstroke lifts the swimmer.
    root.position.set(0,0,wristDepth).sub(pivot.copy(wrist).setX(0).applyQuaternion(root.quaternion).multiplyScalar(scale));
    grip.pitch = pitch;
    swimmer.swim(t,{ grip, energy:.44, look:.39, speak:.55, tone:1 });
    rig.userData.tally.emissiveIntensity=4.6+.7*Math.sin(t*3);
  }
  return {rig,operate};
}

// The reflected ray meets a plane through the objective. Project that
// intersection into the view of the operator from behind the glass. Each
// surface supplies its own normal, including the bulge of the detector.
export const inGlass = `
  uniform sampler2D operatorImage;
  uniform mat3 toOperator;
  uniform float silver;
  vec4 reflectionOfOperator(vec3 atGlass, vec3 outward) {
    if (silver<=0.) return vec4(0.);
    vec3 toward = toOperator*(cameraPosition-atGlass);
    vec3 ray = reflect(-toward,toOperator*outward);
    // Keep the texture derivatives defined across the glass silhouette.
    vec2 uv=(ray.xy*(toward.z/min(ray.z,-.001))-toward.xy)/3.6;
    float edge=1.-smoothstep(.43,.50,max(abs(uv.x),abs(uv.y)));
    return texture(operatorImage,.5+uv)*edge*silver*step(.001,-ray.z);
  }
`;

/** One camera, held by a swimmer behind the lens. The upper window and
 *  the glass eye share the rig. Neither scene needs a separate mirror prop. */
export async function recordingMirror(renderer, { close = false } = {}) {
  // In the deep close-up the front element alone fills more than 200
  // screen pixels. Sample the entire swimmer accordingly, with anti-aliasing
  // on the lacquer and iris and mipmaps for the receding image.
  const target = new T.WebGLRenderTarget(512,512,{
    type:T.HalfFloatType, samples:close ? 4 : 2, generateMipmaps:true,
    magFilter:T.LinearFilter, minFilter:T.LinearMipmapLinearFilter,
  });
  const uniforms = {operatorImage:{value:target.texture},toOperator:{value:new T.Matrix3()},silver:{value:0}};
  const reflected = new T.Scene(), eye = new T.PerspectiveCamera(40,1,.04,90);
  const {rig,operate} = await operator();
  reflected.add(rig,new T.HemisphereLight(0xc6faff,0x496fa6,1.05));
  for (const [colour, power, place] of [[0xffc06b,4.2,[-2,3,-2]],[0x53c6ff,4.7,[2,-1,-1]],[0x74daff,6,[0,2,3]]]) {
    const light = new T.DirectionalLight(colour,power);
    light.position.set(...place);
    rig.add(light,light.target);
  }
  const normal=vector(), colour=new T.Color();
  function update(camera,t,active,meters,axis) {
    uniforms.silver.value=0;
    if (!active || !renderer) return;
    const eyePoint=camera.position;
    if (axis) normal.copy(axis).normalize();
    else camera.getWorldDirection(normal).negate();
    uniforms.silver.value=Number(active);
    if (close) {
      const width=renderer.domElement.width;
      const size=width>2304 ? 2048 : width>1280 ? 1536 : 768;
      target.setSize(size,size);
    }
    const distance=Math.max(.14,meters);
    eye.position.copy(eyePoint).addScaledVector(normal,-2*distance);
    eye.lookAt(eyePoint);
    eye.updateMatrixWorld();
    uniforms.toOperator.value.setFromMatrix4(eye.matrixWorldInverse);
    eye.fov=T.MathUtils.radToDeg(2*Math.atan(3.6/(4*distance)));
    eye.updateProjectionMatrix();
    rig.position.copy(eyePoint);
    rig.quaternion.copy(camera.quaternion);
    operate(t);
    const last=renderer.getRenderTarget(), alpha=renderer.getClearAlpha(), clear=renderer.autoClear;
    renderer.getClearColor(colour);
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0,0);
      renderer.autoClear=true;
      renderer.render(reflected,eye);
    } finally {
      renderer.setClearColor(colour,alpha);
      renderer.autoClear=clear;
      renderer.setRenderTarget(last);
    }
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

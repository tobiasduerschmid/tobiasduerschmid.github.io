// A builder whose hand is where a picture needs it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** Where the palm of an arm that is stretched forward lies, in units of the animal: aside, up and back. */
const palmAt = [.500, -.045, -1.075], grown = 1.25;

// Trace the reflection in the wet skin back to a finite pane. A rougher
// surface sees a less distinct edge. Through the thin pads the returning
// light picks up the colour of the tissue. Leave the unlit shadow pass black.
const bounce = /* glsl */`
#if NUM_SPOT_LIGHTS > 0
  {
    float hand = step(.634,vSkin.x)*(1.-smoothstep(.03,.15,vRest.z-palmAt.z));
    mat3 toPane = mat3(paneFromWorld)*transpose(mat3(viewMatrix));
    vec3 pos = (paneFromWorld*vec4(cameraPosition,1.)).xyz-toPane*vViewPosition;
    float gap = max(0.,pos.z-paneSize.z);
    vec2 outside = max(abs(pos.xy)-paneSize.xy,vec2(0.));
    vec3 ray = toPane*reflect(-geometryViewDir,normal);
    vec2 hit = pos.xy+gap*ray.xy/max(.08,-ray.z);
    vec2 edge = abs(hit)-paneSize.xy;
    float blur = .018+gap*(.32+skin.rough);
    float pane = smoothstep(.02,.48,-ray.z)*(1.-smoothstep(-blur,blur,max(edge.x,edge.y)));
    // At contact the pad hides its own reflection. The wider pool of
    // scattered light still wraps round the joint above it.
    float uncovered = .09+.91*smoothstep(.016,.080,gap);
    float falloff = hand*uncovered*paneSize.w/(1.+34.*(gap*gap+dot(outside,outside)));
    vec3 toward = normalize(vec3(-.4*pos.xy,-gap-.03));
    float wrap = smoothstep(-1.,.45,dot(toPane*normal,toward));
    vec3 fill = vec3(.014,.052,.100)*(.26+.74*wrap);
    reflectedLight.indirectSpecular += vec3(.044,.16,.27)*pane*falloff;
    reflectedLight.indirectDiffuse += (fill+skin.through*vec3(.24,.22,.11))*falloff;
  }
#endif
`;

/** The engraving lights the working hand, without adding another lamp
 * to the room or brightening the metal supports behind the fingers. */
export function glassLight(swimmer, frame, { wide, high, thick }, strength) {
  const { material } = swimmer.mesh;
  const skin = material.onBeforeCompile, key = material.customProgramCacheKey();
  const paneFromWorld = { value:frame.clone().invert() };
  const paneSize = { value:new T.Vector4(wide/2, high/2, thick/2, strength) };
  material.customProgramCacheKey = () => key+'glassLight';
  material.onBeforeCompile = (shader, renderer) => {
    skin.call(material, shader, renderer);
    Object.assign(shader.uniforms, { paneFromWorld, paneSize });
    shader.fragmentShader = 'uniform mat4 paneFromWorld; uniform vec4 paneSize;\n' + shader.fragmentShader
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n'+bounce);
  };
  material.needsUpdate = true;
}

/**
 * Lays the animal so that the palm of its left or right arm is AT a place. AHEAD is where its head points and BACK where its back looks, both in the world. ARM is 'left' or 'right'.
 */
export function layHand(root, arm, at, ahead, back, anchor = palmAt) {
  const z = new T.Vector3(...ahead).normalize().negate(), y = new T.Vector3(...back);
  y.addScaledVector(z, -y.dot(z)).normalize();
  const x = new T.Vector3().crossVectors(y, z), [aside, up, behind] = anchor;
  root.scale.setScalar(grown);
  root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  root.position.copy(at).addScaledVector(x, -grown*aside*(arm === 'left' ? -1 : 1)).addScaledVector(y, -grown*up).addScaledVector(z, -grown*behind);
}

/** The six pad paths and the palm share the instrument's coordinates.
 * A target is the point on the glass under the pad, plus its clearance
 * along the surface normal. Leave just enough room for the rounded skin. */
export function workingHand(swimmer, frame) {
  const centre = new T.Vector3(.50,-.045,-1.035);
  const pads = Array.from({ length:6 }, () => new T.Vector3());
  const ahead = new T.Vector3().setFromMatrixColumn(frame,0);
  const back = new T.Vector3().setFromMatrixColumn(frame,2);
  // The six tips taper differently. Radii measured at the rounded end
  // of each digit on the detailed mesh, including the roll of each pad
  // across the glass during a press. Values are in rig-local metres.
  const at = new T.Vector3(), radii = [.00624,.00572,.00564,.00561,.00564,.00589];
  return (time, [x,y,z], tips) => {
    const { root } = swimmer;
    root.visible = true;
    layHand(root,'left',at.set(x,y,z).applyMatrix4(frame),ahead,back,centre);
    // The rig works on a right arm before mirroring it. Its X points
    // up the sheet, Y out of it and -Z along the direction of the hand.
    tips.forEach(([a,b,c], i) => {
      pads[i].set(b-y,c+grown*radii[i]-z,x-a).divideScalar(grown).add(centre);
    });
    swimmer.swim(time*.7, { energy:.15, glide:.5, touch:{ centre, pads } });
    root.updateMatrixWorld(true);
  };
}

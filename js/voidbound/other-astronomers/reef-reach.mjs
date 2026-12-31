// The close reach at the asking stone. The wrist and elbow are in the
// swimmer's own frame, so the last part of the approach comes from the glide.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

export const touched = 2;
const { smootherstep } = T.MathUtils;
const path = new T.CubicBezierCurve3(
  new T.Vector3(.23,-.455,.25), new T.Vector3(.355,-.67,-.15),
  new T.Vector3(.45,-.285,-.94), new T.Vector3(.44,-.039,-.98),
);
const trailing = new T.Quaternion(-.02,-.16,.97,.17).normalize();
const reaching = new T.Quaternion(.08,.991,.03,.07).normalize();

/** Lead with the elbow, roll the palm out and let the long fingers
 * unfold last. Keep the pads still while the stone answers. */
export function stoneGesture(seconds, release) {
  const held = 1-release*release*(2-release);
  const reach = smootherstep(seconds,-.84,touched)*held;
  const turn = smootherstep(seconds,-.94,touched-.34)*held;
  const open = smootherstep(seconds,-.18,touched-.04)*held;
  return {
    hand:{
      wrist:path.getPoint(reach),
      turn:trailing.clone().slerp(reaching,turn),
      out:[.62-.36*reach,-.21-.69*reach,.6-.45*reach],
    },
    right:.14+.86*open,
    spread:.29+.22*open,
  };
}

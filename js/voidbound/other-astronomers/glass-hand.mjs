// A builder whose hand is where a picture needs it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** Where the palm of an arm that is stretched forward lies, in units of the animal: aside, up and back. */
const palmAt = [.500, -.045, -1.075], grown = 1.25;

/**
 * Lays the animal so that the palm of its left or right arm is AT a place. AHEAD is where its head points and BACK where its back looks, both in the world. ARM is 'left' or 'right'.
 */
export function layHand(root, arm, at, ahead, back) {
  const z = new T.Vector3(...ahead).normalize().negate(), y = new T.Vector3(...back);
  y.addScaledVector(z, -y.dot(z)).normalize();
  const x = new T.Vector3().crossVectors(y, z), [aside, up, behind] = palmAt;
  root.scale.setScalar(grown);
  root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  root.position.copy(at).addScaledVector(x, -grown*aside*(arm === 'left' ? -1 : 1)).addScaledVector(y, -grown*up).addScaledVector(z, -grown*behind);
}

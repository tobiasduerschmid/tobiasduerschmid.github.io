// The bodies of the builders, shared by all who draw one: with eyes, ears and soft hands. scripts/voidbound-other-astronomers/builder_face.py makes them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { webModel } from './assets.mjs';
import { look } from './builder-face.mjs';
import { softHands } from './builder-soft-hands.mjs';
import { film } from './light-fineness.mjs';

// A small computer never asks for the close body, and only the recorder asks for the finest.
const [light, close, finest] = await Promise.all([webModel('builder-heads'), film.best > 1 && webModel('builder-heads-close'), film.ultra && webModel('builder-heads-finest')]);
/** The bones of the right arm, as they lie in the resting body. */
export const skeleton = light.about.bones;

// On the intermediate mesh two narrow faces at each wing root fold across the trunk on a strong stroke.
// Spread the vertex along its existing edge by 2.4 mm, carrying pigment and normal with the skin.
function wingRoots(body) {
  const { position } = body.attributes, seams = [[4808,4810],[11267,11268]];
  if (seams.some(([i, j]) => Math.abs(Math.abs(position.getX(i)) - .18619) > .001 || Math.abs(position.getZ(i) + .53890) > .001 || Math.abs(position.getZ(j) + .52041) > .001)) throw Error('The middle body of the builders has other corners now.');
  for (const [from, to] of seams) for (const key of ['position','normal','uv']) {
    const attribute = body.attributes[key], put = key === 'uv' ? ['x','y'] : ['x','y','z'];
    const at = (key === 'uv' ? new T.Vector2() : new T.Vector3()).fromBufferAttribute(attribute, from);
    at.lerp(at.clone().fromBufferAttribute(attribute, to), .12);
    if (key === 'normal') at.normalize();
    put.forEach((axis, k) => attribute.setComponent(from, k, at[axis]));
  }
  return body;
}
const reaches = new T.Sphere(new T.Vector3(0,0,.75), 2.3);
function finished(body) {
  const soft = softHands(body, skeleton, look);
  soft.boundingSphere = reaches;
  return soft;
}
const near1 = finished(wingRoots(light.near1)), near2 = close ? finished(close.near2) : near1;
/** From coarse to fine, for the levels 0, 1 and 2: NEARBY for somebody, DISTANT for schools and those far away. */
export const nearby = [finished(light.near0), near1, finest ? finished(finest.operator) : near2];
export const distant = [light.far0, light.far1, light.far2].map(finished);

const { at:wrist, axes:[, , along], long } = skeleton[2];
/** The middle of the right palm of the resting body. */
export const palm = new T.Vector3(...wrist).addScaledVector(new T.Vector3(...along), long);

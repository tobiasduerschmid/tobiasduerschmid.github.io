import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { stagedAt, there } from './archive-staging.mjs';
import { bitmap } from '../other-astronomers/assets.mjs';

// Malik, small, in Sophia's visor, while she turns to him: he comes with his hand held out. He is a picture that tools/archive_malik.mjs takes from the stage as she sees him, and stands in the glass where he really is.

/** Half as wide as the picture of him is, for each metre that he is away. */
export const wide = .25;
/** So much larger he stands in the glass than he would by his distance. A visor makes everything around it so small that one would not know him. */
const nearer = 2.0;
/** For a shader: puts him over the LIGHT that comes this WAY to her, and how strongly he is SHOWN. */
export const otherLook = `
uniform sampler2D other; uniform vec4 otherAt;
vec3 withOther(vec3 light,vec3 way,float shown) {
  float near_=dot(way,otherAt.xyz); if (shown <= 0. || near_ < .5) return light;
  vec3 right=normalize(cross(otherAt.xyz,vec3(0.,1.,0.))), up=cross(right,otherAt.xyz); vec2 at=vec2(dot(way,right),dot(way,up))/(near_*otherAt.w)*.5+.5; if (min(at.x,at.y) < 0. || max(at.x,at.y) > 1.) return light;
  vec4 c=texture2D(other,at); return mix(light,-log(1.-min(c.rgb*c.rgb,vec3(.988))),c.a*shown);
}`;
/** The picture as a texture, and a way to say where he is as seen from her. */
export async function createOther() {
  const picture = await bitmap(new URL('../../../assets/voidbound/film/first-word-archive-malik.webp', import.meta.url).href), uniforms = { other:{ value:picture }, otherAt:{ value:new T.Vector4(0, 0, 1, wide*nearer) } }, him = new T.Vector3();
  return {
    uniforms,
    live(seconds, head) { him.copy(there(stagedAt(seconds).people[1].pose.trunk.slice(3, 6))).sub(head).normalize(); uniforms.otherAt.value.set(him.x, him.y, him.z, wide*nearer); },
    dispose() { picture.dispose(); },
  };
}

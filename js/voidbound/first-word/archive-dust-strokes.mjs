// The pads keep their pitch and roll against the pane. Project the dressed
// right glove from underneath once. Its lowest surface, including the holes
// between fingers, is a height field we can turn and lift with the wrist.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, transparentPass } from '../other-astronomers/light-pass.mjs';
import { padHeight } from './archive-grip.mjs';
import { bendsFingers } from './archive-suit-fingers.mjs';
import { drawn } from './archive-suit-nets.mjs';
import { bones } from './glass-suit-kinds.mjs';

// Includes room above the loose layer for the highest ridge made by
// a sweep. The same clearance bounds the lookup, substeps and press.
export const clearance = .060;
const heightMM = (1000*clearance).toFixed(1);
const start = 12*bones.rightHand, extent = .26, centre = .09;
const width = extent.toFixed(4), mid = centre.toFixed(4);

/** X,Z of the wrist, the horizontal direction of the fingers in the
 * renderer and how far the lowest points have lifted off the glass. */
export function handPrint({ bones:all, size }) {
  const [x, y, z] = all.slice(start+9, start+12);
  const dx = all[start+6], dz = -all[start+8], span = Math.hypot(dx, dz);
  return { x, z:-z, dx:dx/span, dz:dz/span, lift:Math.max(0, y-size*padHeight) };
}

export function soleOfGlove(renderer, pose, nets) {
  const { dx, dz } = handPrint(pose), frame = new T.Matrix3().fromArray(pose.bones, start);
  const target = canvas({ depthBuffer:true, format:T.RedFormat });
  target.setSize(384, 384);
  const fingers = Array.from({ length:10 }, (_, i) => new T.Vector4(...(pose.fingers[i < 5 ? 0 : 1]?.[i%5] ?? [0, 0, 0, 0])));
  const material = new T.ShaderMaterial({
    uniforms:{ fingers:{ value:fingers }, pose:{ value:frame },
      wrist:{ value:pose.size*padHeight }, along:{ value:new T.Vector2(dx, dz) } },
    glslVersion:T.GLSL3, side:T.DoubleSide, blending:T.NoBlending,
    vertexShader:`
      uniform mat3 pose; uniform float wrist; uniform vec2 along;
      in vec4 surface; in vec3 moved; out float height;
      ${bendsFingers}
      void main() {
        vec3 p=position, n=normal;
        if (surface.z < 0.) bendFinger(p,n,1,surface.z,moved.z);
        p=pose*p;
        height=wrist+p.y;
        vec2 q=p.xz*vec2(1.,-1.);
        vec2 pad=vec2(dot(q,vec2(along.y,-along.x)),dot(q,along)-${mid});
        gl_Position=vec4(pad*(2./${width}),height*10.-.5,1.);
      }`,
    fragmentShader:`in float height; out vec4 pressed;
      void main(){ pressed=vec4(max(0.,${clearance}-height),0.,0.,1.); }`,
  });
  const view = new T.OrthographicCamera(), group = new T.Group();
  for (const net of [nets.rightFingers, nets.rightPalm]) {
    drawn(net, 0);
    group.add(Object.assign(new T.Mesh(net, material), { frustumCulled:false }));
  }
  transparentPass(renderer, () => {
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(group, view);
  });
  material.dispose();
  return target;
}

// A lookup in the actual pad, in millimetres. The thin layer that remains
// varies along the weave. The furrows turn with the wrist, not the camera.
export const contact = `
  uniform sampler2D glove;
  uniform vec4 hand;
  uniform float lift;
  vec2 localAt(vec2 p) {
    return vec2(dot(p-hand.xy,vec2(hand.w,-hand.z)),dot(p-hand.xy,hand.zw));
  }
  float under(vec2 p) {
    vec2 own=localAt(p), uv=(own-vec2(0.,${mid}))/${width}+.5;
    // Out-of-bounds samples must not repeat a texel on the glove cuff.
    if (any(greaterThan(abs(uv-.5),vec2(.5)))) return ${heightMM}+lift;
    float low=${heightMM}+lift-1000.*textureLod(glove,uv,0.).r;
    return max(low-.36-1.1*(1.-smoothstep(0.,1.5,lift)),.11+.75*pow(cloudy(own*vec2(330.,60.)),11.));
  }`;

// Subdivide the sweep of the *tips*, not just the path of the wrist.
// Every requested frame sees exactly the prefix ending at that instant.
export function strokesOf(poseAt, from, to) {
  const strokes = [];
  let prev, time;
  for (let i = 0; from+i/60 < to; ++i) {
    const t = from+i/60, next = handPrint(poseAt(t));
    if (!prev || Math.min(next.lift, prev.lift) >= clearance) {
      strokes.push({ ...next, time:t });
    } else {
      const dx = next.x-prev.x, dz = next.z-prev.z;
      const ax = next.dx-prev.dx, az = next.dz-prev.dz;
      const length = Math.hypot(dx, dz)+.2*Math.hypot(ax, az)+Math.abs(next.lift-prev.lift);
      const steps = Math.ceil(length/.0028);
      for (let k = 1; k <= steps; k++) {
        const u = k/steps, x = prev.dx+u*ax, z = prev.dz+u*az, norm = Math.hypot(x, z);
        strokes.push({ time:time+(t-time)*u, x:prev.x+dx*u, z:prev.z+dz*u,
          dx:x/norm, dz:z/norm, lift:prev.lift+(next.lift-prev.lift)*u });
      }
    }
    prev = next;
    time = t;
  }
  return strokes;
}

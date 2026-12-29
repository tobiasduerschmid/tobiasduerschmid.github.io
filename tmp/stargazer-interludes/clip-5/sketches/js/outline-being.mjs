// What came to the light. It gives nothing back: no light of the star is seen on it, so it is a hole in the picture, with an outline and eight eyes.
//
//   const being = createBeing(pose);  scene.add(being.root);  being.see(camera, heightInPixels)  once in every picture
//
// All in the frame of the shell: the star in the middle, the radius of the shell is 1.
import * as T from '/three/three.module.js';
import { hubs, girders, girderTop, parts, archEnds } from '/js/voidbound/cathedral-shape.mjs';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { lerp, clamp } = T.MathUtils;

/** Places on which a tip can rest: along the upper chords of the girders, and along both outer rails of the great arches. */
const rests = [
  ...girders.flatMap(([i, j]) => { const a = V(...hubs[i]), b = V(...hubs[j]); return Array.from({ length:33 }, (_, k) => a.clone().lerp(b, .08 + .84*k/32)).map(p => p.addScaledVector(p.clone().normalize(), girderTop)); }),
  ...parts.arch.flatMap(({ place }) => { const [along, up, side] = [3, 6, 9].map(i => V(...place.slice(i, i+3)));
    return Array.from({ length:61 }, (_, k) => (k-30)/33).flatMap(x => [-1, 1].map(s => V().addScaledVector(along, 1.0256*Math.sin(archEnds.ends*x)).addScaledVector(up, 1.0256*Math.cos(archEnds.ends*x)).addScaledVector(side, s*(.0225 + .0065*Math.abs(x)**3)))); }),
];
/**
 * Places in a picture 1600 wide, counted from its middle, to places at the shell. The being is posed in the picture and stands in space.
 */
export function posing({ eye, look:[right, up, ahead], focal }) {
  const seen = p => { const d = p.clone().sub(eye), z = d.dot(ahead); return [focal*d.dot(right)/z, focal*d.dot(up)/z]; };
  return {
    /** Where the way through [x, y] first comes as near to the star as FAR. */
    over([x, y], far) {
      const way = ahead.clone().multiplyScalar(focal).addScaledVector(right, x).addScaledVector(up, y).normalize(), b = eye.dot(way), under = b*b - eye.lengthSq() + far*far;
      return eye.clone().addScaledVector(way, -b - Math.sqrt(Math.max(0, under)));
    },
    rest([x, y]) {
      let best, least = Infinity;
      for (const p of rests) {
        if (p.dot(eye) < p.lengthSq()) continue;
        const [a, b] = seen(p), far = (a-x)**2 + (b-y)**2;
        if (far < least) { least = far; best = p; }
      }
      return best.clone();
    },
  };
}

const around = 10;
/** One limb as a chain of thin, hard, slightly bowed parts. JOINTS: places, WIDTHS: half the width at each of them. */
function limb(joints, widths, bow) {
  const spine = [], thick = [];
  joints.slice(1).forEach((to, i) => {
    const from = joints[i], along = to.clone().sub(from), out = bow.clone().addScaledVector(along, -bow.dot(along)/along.lengthSq()).normalize(), many = 22;
    for (let k = i ? 1 : 0; k <= many; k++) {
      const t = k/many, a = widths[i], b = widths[i+1];
      spine.push(from.clone().addScaledVector(along, t).addScaledVector(out, .022*along.length()*Math.sin(Math.PI*t)));
      // Each part is a little stronger just after its joint and slim before the next one.
      // At the body they flow into each other instead.
      const flows = i < 3, soft = t*t*(3 - 2*t);
      thick.push(flows ? lerp(a, b, lerp(soft, t, .4)) : lerp(a, b, t)*(1 + .22*Math.sin(Math.PI*Math.min(1, t*1.7))*(1 - t) - .16*Math.exp(-(((t - 1)/.05)**2))));
    }
  });
  const centre = [], off = [], index = [], side = V(.31, .72, .62), N = spine.length;
  for (let i = 0; i < N; i++) {
    const way = spine[Math.min(N-1, i+1)].clone().sub(spine[Math.max(0, i-1)]).normalize();
    side.addScaledVector(way, -side.dot(way)).normalize();
    const other = way.clone().cross(side);
    for (let k = 0; k < around; k++) {
      const a = 2*Math.PI*k/around, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      centre.push(...spine[i].toArray()); off.push(n.x, n.y, n.z, thick[i]);
      if (i < N-1) { const p = i*around+k, q = i*around+(k+1)%around; index.push(p, q, p+around, q, q+around, p+around); }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(centre, 3));
  shape.setAttribute('off', new T.Float32BufferAttribute(off, 4));
  shape.setIndex(index);
  return shape;
}

/** Nothing. A limb never gets thinner than the finest line that the picture can hold. */
const nothing = () => new T.ShaderMaterial({
  uniforms:{ pixel:{ value:.001 } }, side:T.DoubleSide,
  vertexShader:'attribute vec4 off; uniform float pixel; void main(){ vec4 at=modelViewMatrix*vec4(position,1.); float r=max(off.w,-at.z*pixel*.62); at.xyz+=normalMatrix*off.xyz*r; gl_Position=projectionMatrix*at; }',
  fragmentShader:'void main(){ gl_FragColor=vec4(0.,0.,0.,1.); }',
});

/** A calm, cold light: a small disc with a sharp edge, and close around it the little that every lens adds. */
const light = () => new T.ShaderMaterial({
  transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ bright:{ value:1 }, pixel:{ value:.001 } },
  vertexShader:`attribute vec3 at; attribute float size; varying vec2 on; varying float edge; uniform float pixel;
    void main(){ vec4 p=modelViewMatrix*vec4(at,1.); on=position.xy*14.; edge=-p.z*pixel/size; p.xy+=position.xy*14.*size; p.z+=size*2.; gl_Position=projectionMatrix*p; }`,
  fragmentShader:`varying vec2 on; varying float edge; uniform float bright;
    void main(){ float r=length(on), disc=1.-smoothstep(1.-edge,1.+edge,r);
      float glow=.030/(.35+r*r)*(1.-smoothstep(5.,14.,r));
      gl_FragColor=vec4(bright*(disc*vec3(.85,1.75,2.3)*(1.-.45*r*r)+glow*vec3(.42,.80,1.25)),1.); }`,
});

/**
 * Everything in the picture of VIEW, see posing(): at, where its front is; high, how far that stands over the shell; size; tilt, how it leans its head;
 *   limbs [{ from, where it leaves the body, in sizes; knee:[x, y, how high over the shell]; ankle:[how far along to the tip, how far outside the straight way]; tip:[x, y], wide }]
 */
export function createBeing({ view, at, high, size, tilt = 0, turn = [0,0], limbs, eyes = 1, slim = 1 }) {
  const { over, rest } = posing(view), root = new T.Group(), dark = nothing(), glow = light();
  const heart = over(at, 1 + high), ahead = view.eye.clone().sub(heart).normalize().addScaledVector(view.look[0], turn[0]).addScaledVector(view.look[1], turn[1]).normalize();
  const right = view.look[1].clone().cross(ahead).normalize(), top = ahead.clone().cross(right), turned = new T.Quaternion().setFromAxisAngle(ahead, tilt);
  for (const axis of [right, top]) axis.applyQuaternion(turned);
  const body = (x, y, z) => heart.clone().addScaledVector(right, x*size).addScaledVector(top, y*size).addScaledVector(ahead, z*size);

  for (const { from, knee:[x, y, lift], ankle:[far, out] = [.62, .06], tip, wide = 1 } of limbs) {
    const begin = body(...from), bent = over([x, y], 1 + lift), end = rest(tip), thigh = bent.clone().sub(begin), shin = end.clone().sub(bent);
    // The outside of the bend, square to the shin.
    const outside = thigh.clone().normalize().sub(shin.clone().normalize()).addScaledVector(bent.clone().normalize(), .3);
    outside.addScaledVector(shin, -outside.dot(shin)/shin.lengthSq()).normalize();
    const cap = bent.clone().addScaledVector(shin, .13).addScaledVector(outside, .035*shin.length()), ankle = bent.clone().addScaledVector(shin, far).addScaledVector(outside, out*shin.length()), w = size*wide*slim;
    root.add(new T.Mesh(limb([body(from[0]*.35, from[1]*.35, from[2]), begin, begin.clone().addScaledVector(thigh, .10), begin.clone().addScaledVector(thigh, .24), bent, cap, ankle, end], [.26*size, .23*size, .125*w, .088*w, .060*w, .054*w, .031*w, .010*w], outside), dark));
  }
  // A small front that carries the eyes. The limbs flow into it as the girders flow into a hub. Whatever else there is lies behind it, where we cannot see it.
  const lump = (x, y, z, a, b, c) => {
    const ball = new T.SphereGeometry(1, 64, 40), basis = new T.Matrix4().makeBasis(...[[right, a], [top, b], [ahead, c]].map(([axis, long]) => axis.clone().multiplyScalar(long*size)));
    ball.setAttribute('off', new T.Float32BufferAttribute(new Float32Array(ball.attributes.position.count*4), 4));
    root.add(new T.Mesh(ball.applyMatrix4(basis.setPosition(body(x, y, z))), dark));
  };
  lump(0, -.05, 0, .68, .52, .6);
  lump(0, .13, -.05, .53, .44, .6);

  // Two in the middle, larger. Two small ones below and outside, two above, and two far to the sides, that look past us.
  const places = [[.148,.15,.86,.064],[.350,.100,.78,.032],[.235,.385,.74,.038],[.480,.300,.60,.030]];
  const each = places.flatMap(([x, y, z, s]) => [-1, 1].map(side => [body(side*x*1.12, y*1.12 - .09, z), s*size*eyes]));
  const cards = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  cards.instanceCount = each.length;
  cards.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(each.flatMap(([p]) => p.toArray())), 3));
  cards.setAttribute('size', new T.InstancedBufferAttribute(new Float32Array(each.map(([, s]) => s)), 1));
  const eight = new T.Mesh(cards, glow);
  eight.renderOrder = 5;
  root.add(eight);
  root.traverse(part => { part.frustumCulled = false; });
  return { root, see(camera, high_, bright = 1) { const pixel = 2*Math.tan(camera.fov*Math.PI/360)/high_; dark.uniforms.pixel.value = glow.uniforms.pixel.value = pixel; glow.uniforms.bright.value = bright; } };
}

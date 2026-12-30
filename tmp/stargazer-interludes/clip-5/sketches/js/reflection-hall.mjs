// The hall of the Architects, and the instrument in the middle of it. Everything is grown bronze and stone, nearly black: only the light of the
// reflection shows it. The hall is round. Its ribs stand on a floor of wide steps and meet high above, where no light reaches.
import * as T from '/three/three.module.js';
import { bronze, sand } from '/js/materials.mjs';

const V = (...xyz) => new T.Vector3(...xyz);

/** A grown limb along CURVE. THICK(t) is its half width; KEEL(t) stretches it towards TOWARDS (a rib is deep and narrow); knots swell a little. */
export function limb(curve, { thick, keel = () => 1, towards, around = 14, steps = 90, knots = 0, ridge = 0 }) {
  const places = [], index = [], uv = [], at = V(), way = V(), side = V(), out = V(), aim = V();
  for (let i = 0; i <= steps; i++) {
    const t = i/steps;
    curve.getPointAt(t, at); curve.getTangentAt(t, way);
    aim.copy(towards).addScaledVector(way, -towards.dot(way)).normalize();
    side.crossVectors(way, aim).normalize();
    const swell = 1 + knots*Math.exp(-((((t*9) % 1 - .5)*7)**2)), r = thick(t)*swell, k = keel(t);
    for (let j = 0; j <= around; j++) {
      const a = 2*Math.PI*j/around, c = Math.cos(a), s = Math.sin(a), groove = 1 + ridge*Math.cos(3*a)*Math.cos(3*a);
      out.copy(at).addScaledVector(aim, c*r*k*groove).addScaledVector(side, s*r*groove*(1 - .35*Math.max(0, c)));
      places.push(out.x, out.y, out.z); uv.push(t, j/around);
      if (i < steps && j < around) { const n = i*(around + 1) + j, m = n + around + 1; index.push(n, m, n + 1, m, m + 1, n + 1); }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

const curved = points => new T.CatmullRomCurve3(points.map(p => V(...p)), false, 'centripetal');

/** The hall: RIBS ribs on a circle of radius WIDE round the origin. */
export function hall({ ribs = 20, wide = 36, high = 46 } = {}) {
  const root = new T.Group(), dark = bronze({ scale:3.2, wear:.9, silt:.25, color:0xc4b8ac, metalness:.45 }), thin = bronze({ scale:1.6, wear:.6, silt:.1, color:0x6e6c70 });
  const line = curved([[wide - 3.4, -1.5, 0], [wide - .6, 3.5, 0], [wide + 2, 12, 0], [wide + .5, 23, 0], [wide*.80, 34, 0], [wide*.46, high - 3.5, 0], [0, high, 0]]);
  const rib = limb(line, { thick:t => .95 - .5*t + 1.1*Math.exp(-t*26), keel:t => 2.3 - .8*t, towards:V(-1, -.25, 0), around:10, steps:64, knots:.10, ridge:.10 });
  const all = new T.InstancedMesh(rib, dark, ribs), pose = new T.Object3D();
  // Behind the first circle of ribs stand two wider ones, seen only as a breath of blue between them.
  const far = new T.MeshStandardMaterial({ color:0x3c4560, roughness:.9, metalness:0 }), coarse = limb(line, { thick:t => 1.05 - .5*t + 1.1*Math.exp(-t*26), keel:t => 2.3 - .8*t, towards:V(-1, -.25, 0), around:7, steps:28 });
  const second = new T.InstancedMesh(coarse, far, 30), third = new T.InstancedMesh(coarse, far, 40);
  for (let i = 0; i < ribs; i++) { pose.rotation.y = 2*Math.PI*(i + .5)/ribs; pose.updateMatrix(); all.setMatrixAt(i, pose.matrix); }
  for (const [circle, count, size, tall] of [[second, 30, 1.62, 1.75], [third, 40, 2.35, 2.6]]) for (let i = 0; i < count; i++) {
    pose.rotation.y = 2*Math.PI*(i + .27)/count; pose.scale.set(size, tall, size); pose.updateMatrix(); circle.setMatrixAt(i, pose.matrix);
  }
  root.add(all, second, third);
  // Hoops that hold the ribs together, closer to each other near the floor.
  for (const t of [.19, .40, .62]) {
    const p = line.getPointAt(t), hoop = new T.Mesh(new T.TorusGeometry(p.x + .7, .20, 6, 120), thin);
    hoop.rotation.x = Math.PI/2; hoop.position.y = p.y;
    root.add(hoop);
  }
  for (const mesh of root.children) mesh.frustumCulled = false;

  // The floor is a wide shallow bowl of dark silt that the slow water has laid in ripples, like the bed of the sea. Three low sills lie in it.
  const across = 270, round = 168, places = [], index = [], shade = [];
  const bed = (r, a) => {
    const wander = 1.7*Math.sin(3*a + .11*r) + .8*Math.sin(7*a - .23*r) + .35*Math.sin(17*a + .5*r), wave = r*7.2 + wander*2.2;
    const deep = Math.min(r, 27);
    return .0042*deep*deep + .045*(Math.sin(wave) + .3*Math.sin(2*wave + 1))*Math.min(1, r/5)*(.6 + .4*Math.sin(2*a + .3*r));
  };
  for (let i = 0; i <= across; i++) for (let j = 0; j <= round; j++) {
    const r = 66*(i/across)**1.35, a = 2*Math.PI*j/round;
    const x = r*Math.cos(a), z = r*Math.sin(a), out = Math.hypot(x - 3.2, (z - 3.5)*.8);
    places.push(x, bed(r, a), z);
    // Pale silt has gathered in the middle. Outwards the floor is bare and dark.
    const pale = .10 + .90*T.MathUtils.smoothstep(-out, -11.5, -3.5); shade.push(pale, pale, pale);
    if (i < across && j < round) { const n = i*(round + 1) + j, m = n + round + 1; index.push(n, n + 1, m, m, n + 1, m + 1); }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
  shape.setIndex(index); shape.computeVertexNormals();
  const floor = new T.Mesh(shape, sand({ scale:2.2, color:0x39435a, roughness:.7, vertexColors:true }));
  root.add(floor);
  for (const [r, thick] of [[8.2, .16], [14.5, .20], [22, .26]]) {
    const sill = new T.Mesh(new T.TorusGeometry(r, thick, 6, 150), thin);
    sill.rotation.x = Math.PI/2; sill.position.y = .0042*r*r + thick*.45;
    root.add(sill);
  }
  return { root, floor };
}

const round = (radius, bow = 0) => curved(Array.from({ length:33 }, (_, i) => { const a = 2*Math.PI*i/32; return [bow*Math.sin(2*a), radius*Math.cos(a), radius*Math.sin(a)]; }));

/** What holds the source: a small flawed crystal at the origin inside three hoops that can turn in each other. Light leaves along the axis x. */
export function gimbal(size = 1) {
  const root = new T.Group(), metal = bronze({ scale:.8, wear:1.1, silt:0, color:0xb8aa98 });
  const add = (shape, parent = root) => { const mesh = new T.Mesh(shape, metal); parent.add(mesh); return mesh; };
  [[1.0, .040, .35, .5], [1.32, .055, -.40, .22], [1.70, .080, .12, -.28]].forEach(([radius, thick, x, y]) => {
    const hoop = new T.Group(); hoop.rotation.set(0, x, y);
    add(limb(round(radius), { thick:() => thick, keel:() => 1.9, towards:V(1, 0, 0), around:8, steps:72, knots:.18 }), hoop);
    for (const side of [-1, 1]) { const pin = add(new T.CylinderGeometry(.035, .06, .40, 10), hoop); pin.position.y = side*(radius + .15); }
    root.add(hoop);
  });
  // Six fine claws keep the crystal in the middle. They come from behind, out of the way of the light.
  for (let i = 0; i < 6; i++) {
    const a = 2*Math.PI*(i + .3)/6, c = Math.cos(a), s = Math.sin(a);
    add(limb(curved([[-.35, .98*c, .98*s], [-.5, .66*c, .66*s], [-.36, .34*c, .34*s], [-.07, .15*c, .15*s]]), { thick:t => .040 - .028*t, towards:V(1, 0, 0), around:8, steps:24 }));
  }
  root.scale.setScalar(size);
  return root;
}

/** Thin glass. Nothing is seen of it but its edges and the lamps that it mirrors, each at the place where it stands. */
function thinGlass(lamps) {
  return new T.ShaderMaterial({
    uniforms:{ gold:{ value:lamps[0] }, blue:{ value:lamps[1] } }, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    vertexShader:'varying vec3 at, out_; void main(){ mat4 all=modelMatrix*instanceMatrix; vec4 p=all*vec4(position,1.); at=p.xyz; mat3 m=mat3(all); out_=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))); gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader:`
      uniform vec3 gold, blue; varying vec3 at, out_;
      vec3 lit(vec3 lamp, vec3 colour, vec3 n, vec3 v, float edge) {
        vec3 l=lamp-at; float d2=dot(l,l); l/=sqrt(d2);
        // Mirrored on the near face, or gathered through the body on the far side of the lamp.
        float mirrored=pow(abs(dot(n,normalize(l+v))),190.), through=pow(max(dot(-v,normalize(l+n*.55*sign(dot(n,l)))),0.),26.);
        return colour*(edge*9.+mirrored*60.+through*2.*(.15+edge))/(9.+d2);
      }
      void main(){
        vec3 n=normalize(out_), v=normalize(cameraPosition-at); float side=1.-abs(dot(n,v)), edge=side*side*side*smoothstep(1.,.80,side);
        gl_FragColor=vec4(lit(gold,vec3(1.,.56,.20),n,v,edge)+lit(blue,vec3(.12,.30,.80),n,v,edge),1.);
      }`,
  });
}

/** The great ring of the instrument, round the axis z. Three slender strands grow round each other, a fine ring runs inside them, and in the bays
 *  between the two hang thin lenses of glass, each turned a little on its own. LAMPS: where the gold and the blue light come from. */
export function greatRing(wide, lamps) {
  const root = new T.Group(), old = bronze({ scale:1.1, wear:.9, silt:0, color:0xb0aaa0 }), metal = bronze({ scale:.8, wear:.8, silt:0, color:0xb5aa98 });
  const bays = 48, inner = wide - 1.35, turns = 15;
  const strand = (phase, thick) => {
    const line = new T.CatmullRomCurve3(Array.from({ length:240 }, (_, i) => {
      const a = 2*Math.PI*i/240, q = turns*a + phase, r = wide + .23*Math.cos(q) + .05*Math.sin(5*a + phase);
      return V(r*Math.cos(a), r*Math.sin(a), .34*Math.sin(q));
    }), true);
    root.add(new T.Mesh(limb(line, { thick:t => thick*(1 + .22*Math.sin(2*Math.PI*(7*t) + phase)), towards:V(0, 0, 1), around:7, steps:420 }), old));
  };
  strand(0, .165); strand(2.1, .135); strand(4.2, .10);
  const fine = new T.CatmullRomCurve3(Array.from({ length:96 }, (_, i) => { const a = 2*Math.PI*i/96; return V(inner*Math.cos(a), inner*Math.sin(a), 0); }), true);
  root.add(new T.Mesh(limb(fine, { thick:() => .05, keel:() => 1.8, towards:V(0, 0, 1), around:6, steps:240 }), metal));
  // Thin curved stays, like the rays of a fin.
  const stay = limb(curved([[wide - .12, 0, 0], [wide - .55, .10, 0], [wide - 1.0, .06, 0], [inner, 0, 0]]), { thick:t => .034 + .05*(1 - t)**3, towards:V(0, 0, 1), around:5, steps:10 });
  const stays = new T.InstancedMesh(stay, metal, bays), panes = new T.InstancedMesh(new T.SphereGeometry(1, 20, 12), thinGlass(lamps), bays), pose = new T.Object3D();
  // Reflection is procedural, but each lens occupies the full curved pane.
  panes.userData.solid = true;
  for (let i = 0; i < bays; i++) {
    const a = 2*Math.PI*i/bays, b = a + Math.PI/bays, lot = Math.sin(i*12.9898)*43758.5453 % 1;
    pose.position.set(0, 0, 0); pose.scale.setScalar(1); pose.rotation.set(0, 0, a); pose.updateMatrix(); stays.setMatrixAt(i, pose.matrix);
    pose.position.set((inner + .56)*Math.cos(b), (inner + .56)*Math.sin(b), 0); pose.rotation.set(.55*lot, .5*Math.sin(i*2.4), b, 'ZYX'); const size = .72 + .28*Math.sin(i*1.7 + .6); pose.scale.set(.46*size, .60*size, .09);
    pose.updateMatrix(); panes.setMatrixAt(i, pose.matrix);
  }
  stays.frustumCulled = panes.frustumCulled = false;
  panes.renderOrder = 45; panes.userData.throwsShadow = false;
  root.add(stays, panes);
  return root;
}

/** What such light throws on floor and walls: the same optics, a wave front bent by uneven water and caught on a square. For SpotLight.map. */
export function thrown(random, size = 1536, rays = 2000) {
  const waves = Array.from({ length:26 }, (_, i) => { const k = 2*Math.PI*(6 + 34*((i + random())/26)**1.5), a = 6.283*random(); return [k*Math.cos(a), k*Math.sin(a), 6.283*random(), .0062/(1 + .006*k)]; });
  const sum = new Float32Array(size*size), per = (size/rays)**2;
  for (let j = 0; j < rays; j++) for (let i = 0; i < rays; i++) {
    const u = (i + .5)/rays, v = (j + .5)/rays;
    let x = u, y = v;
    for (const [kx, ky, phase, much] of waves) { const s = much*Math.sin(kx*u + ky*v + phase), k = Math.hypot(kx, ky); x += s*kx/k; y += s*ky/k; }
    x = x*size - .5; y = y*size - .5;
    const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b;
    if (a < 0 || b < 0 || a >= size - 1 || b >= size - 1) continue;
    const n = b*size + a;
    sum[n] += (1 - f)*(1 - g)*per; sum[n + 1] += f*(1 - g)*per; sum[n + size] += (1 - f)*g*per; sum[n + size + 1] += f*g*per;
  }
  const data = new Uint8Array(size*size*4);
  for (let n = 0; n < size*size; n++) {
    const light = Math.min(1, .16*sum[n]**1.35 + .035);
    data[4*n] = data[4*n + 1] = data[4*n + 2] = 255*Math.sqrt(light)**2; data[4*n + 3] = 255;
  }
  const map = new T.DataTexture(data, size, size);
  Object.assign(map, { magFilter:T.LinearFilter, minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true, needsUpdate:true });
  return map;
}

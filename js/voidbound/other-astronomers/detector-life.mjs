// What lives on the wall of the trench: feathers that comb the water, and pale worms in their tubes. Their tips have a faint light of their own.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { deepen } from './detector-light.mjs';
import { film, opticsSize } from './light-fineness.mjs';

/** Collects triangles. Every corner has a height above the ground, which bends in the current, and a share of light. */
function sketch() {
  const position = [], normal = [], life = [];
  const corner = (p, n, light) => { position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); life.push(light); };
  return {
    leaf(a, b, c, light) { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); corner(a, n, light[0]); corner(b, n, light[1]); corner(c, n, light[2]); },
    tube(way, radius, sides, light) {
      if (film.ultra) {
        sides*=2;
        way=new T.CatmullRomCurve3(way).getPoints((way.length-1)*2);
      }
      const rings = way.map((p, i) => {
        const d = way[Math.min(i + 1, way.length - 1)].clone().sub(way[Math.max(i - 1, 0)]).normalize(), x = new T.Vector3(0, 0, 1).cross(d).normalize(), z = d.clone().cross(x);
        return Array.from({ length:sides + 1 }, (_, k) => { const a = k/sides*2*Math.PI, out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); return { p:p.clone().addScaledVector(out, radius(i/(way.length - 1))), n:out }; });
      });
      for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) for (const [r, s] of [[i, k], [i, k + 1], [i + 1, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]]) corner(rings[r][s].p, rings[r][s].n, light(r/(rings.length - 1)));
    },
    geometry() {
      const shape = new T.BufferGeometry();
      for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['life', life, 1]]) shape.setAttribute(name, new T.Float32BufferAttribute(values, size));
      return shape;
    },
  };
}

/** Ten arms open like a bowl, each with two rows of fine combs. */
function feather(seed, combs) {
  const random = sequence(seed), s = sketch();
  s.tube(Array.from({ length:6 }, (_, i) => new T.Vector3(.03*Math.sin(i), i*.05, 0)), t => .016 - .006*t, 6, () => 0);
  for (let arm = 0; arm < 10; arm++) {
    const a = arm*Math.PI/5 + .3*random(), long = .34 + .16*random(), out = new T.Vector3(Math.cos(a), 0, Math.sin(a)), side = new T.Vector3(-Math.sin(a), 0, Math.cos(a));
    const at = t => out.clone().multiplyScalar(long*(t*.95 - .25*t*t*t)).add(new T.Vector3(0, .25 + long*(1.25*t - .62*t*t), 0)).addScaledVector(side, .05*Math.sin(t*3 + arm));
    s.tube(Array.from({ length:7 }, (_, i) => at(i/6)), t => .007*(1 - .8*t), 3, t => t*t*.5);
    for (let k = 1; k < combs; k++) for (const hand of [-1, 1]) {
      const t = k/combs, p = at(t), next = at(t + .6/combs), wide = .085*Math.sin(Math.PI*Math.min(1, t*.85 + .12));
      const tip=p.clone().addScaledVector(side, hand*wide).add(new T.Vector3(0, .45*wide, 0));
      if (film.ultra) {
        // A narrow spine lifts both translucent halves of each comb.
        const centre=p.clone().lerp(next,.5).lerp(tip,.47).addScaledVector(out,.043*wide);
        const base=t*t*.30, lit=.25+.75*t;
        s.leaf(p,next,centre,[base,base,lit*.36]);
        s.leaf(next,tip,centre,[base,lit,lit*.36]);
        s.leaf(tip,p,centre,[lit,base,lit*.36]);
      } else s.leaf(p,next,tip,[t*t*.3,t*t*.3,.25+.75*t]);
    }
  }
  return s.geometry();
}

function worms(seed) {
  const random = sequence(seed), s = sketch();
  for (let i = 0; i < 6; i++) {
    const x = .22*(random() - .5), z = .22*(random() - .5), tall = .16 + .30*random(), lean = .5*(random() - .5), way = Array.from({ length:7 }, (_, k) => { const t = k/6; return new T.Vector3(x + lean*tall*t*t + .012*Math.sin(t*5 + i), tall*t - .03, z + .4*lean*tall*t); });
    s.tube(way, t => .014*(1 + .25*t), 7, () => 0);
    const top = way.at(-1);
    if (film.ultra) {
      // The soft crown emerges through a calcified mouth.
      const collar=[-.018,-.012,-.004,0].map(d=>top.clone().add(new T.Vector3(0,d,0)));
      s.tube(collar,t=>.017+.004*Math.sin(Math.PI*t),8,t=>.13*t);
    }
    for (let k = 0; k < 14; k++) {
      const a = k*Math.PI/7, out = new T.Vector3(Math.cos(a), 0, Math.sin(a)), side = new T.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(.009), mid = top.clone().addScaledVector(out, .035).add(new T.Vector3(0, .045, 0)), tip = top.clone().addScaledVector(out, .085).add(new T.Vector3(0, .055, 0));
      s.leaf(top.clone().add(side), top.clone().sub(side), mid, [.1, .1, .5]);
      s.leaf(mid.clone().add(side), mid.clone().sub(side), tip, [.5, .5, 1]);
      if (film.ultra) {
        s.leaf(top.clone().add(side),mid,mid.clone().add(side),[.1,.5,.5]);
        s.leaf(top.clone().sub(side),mid.clone().sub(side),mid,[.1,.5,.5]);
      }
    }
  }
  return s.geometry();
}

/** HOMES are places on the wall with the way they look to, as tools/models/deep-rock.py found them. */
export function settle(homes) {
  const seconds = { value:0 };
  const flesh = deepen(new T.MeshStandardMaterial({ side:T.DoubleSide, roughness:.6, metalness:0 }), {
    uniforms:{ deepSeconds:seconds }, declareVertex:'attribute float life; varying float deepLife, deepOwn, driftGlow; uniform float deepSeconds;\n', declare:'varying float deepLife, deepOwn, driftGlow;\n',
    vertex:`
      deepLife = life; deepOwn = fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9,78.2,37.7)))*43758.5);
      { float bend = transformed.y*transformed.y, t = deepSeconds*.55+deepOwn*6.3+instanceMatrix[3].y*.4; driftGlow = .67+.33*sin(t); transformed.x += bend*(.16*sin(t)+.10); transformed.z += bend*.12*sin(t*.73+1.); }`,
    surface:`
      { vec3 kind = mix(vec3(.18,.32,.30),vec3(.35,.16,.24),deepOwn); diffuseColor.rgb = kind*(.55+.7*deepLife);
        totalEmissiveRadiance = mix(vec3(.031,.83,.81),vec3(.60,.17,.79),step(.55,deepOwn))*deepLife*deepLife*(.18+.76*driftGlow*deepLife); }`,
  });
  return { ...colonies(homes,flesh), live(time) { seconds.value = time; } };
}

/** Reuse the same growths and footholds in the wide view of the shaft. */
export function colonies(homes, flesh) {
  const group = new T.Group(), random = sequence(9);
  const combs=opticsSize(17,24);
  const kinds = [feather(3, combs), feather(8, combs), worms(5), worms(12)], simple = [feather(3, 8), feather(8, 8)], up = new T.Vector3(0, 1, 0), way = new T.Vector3(), pose = new T.Object3D();
  // Each stretch of forty metres is a group of its own, so that what lies behind the camera costs nothing.
  const those = new Map();
  for (const home of homes) {
    const kind = Math.floor(4*random()), key = kind + ' ' + Math.floor(home[1]/40);
    those.set(key, [...those.get(key) ?? [], home]);
  }
  for (const [key, places] of those) {
    const mesh = new T.InstancedMesh(kinds[key[0]], flesh, places.length);
    places.forEach(([x, y, z, a, b, c], k) => {
      pose.position.set(x, y, z);
      pose.quaternion.setFromUnitVectors(up, way.set(a*.6 + .25, b + .55, c*.6).normalize());
      pose.rotateY(6.28*random());
      pose.scale.setScalar(.75 + 1.1*random());
      pose.updateMatrix();
      mesh.setMatrixAt(k, pose.matrix);
    });
    mesh.computeBoundingSphere();
    mesh.userData.many = places.length;
    mesh.userData.forms = [kinds[key[0]], simple[key[0]] ?? kinds[key[0]]];
    group.add(mesh);
  }
  return { group, share(part) { for (const mesh of group.children) { mesh.count = Math.ceil(mesh.userData.many*part); mesh.geometry = mesh.userData.forms[Number(part < 1)]; } } };
}

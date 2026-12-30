// Lays the parts of the kit (archive-hall-kit.mjs) along the plan of the hall. A part is a straight bay; the graphics card bends it between the frames at its two ends, so that bays that follow each other make one curve without a seam.
// Every few bays that lie beside each other are a stretch. It is drawn when it is in the picture, and as fine as one can see it from where we are, so what is near has every rivet and what is far only its bars.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** For each bay five numbers of four: the place and the width at its beginning, its turn there, the same at its end, and how deep it is at both ends, how long the part is, and a number by chance. */
const perBay = 5, inRow = 256;
const grades = ['full', 'plain', 'far'];
/** What stands so many metres beside the picture is drawn, too, and a grade is kept until we are so much beyond its end, so that nothing goes to and fro. */
const beside = .6, keeps = .06, keepsLonger = .30;

/** For the vertex shader: layBay(position) works out `bayPlace`, `bayTurn` and `bayScale`. */
export const laysBays = `
attribute float bay; uniform highp sampler2D bays; vec4 bayTurn; vec3 bayPlace; float bayScale;
vec3 turnedBy(vec4 q,vec3 v) { return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void layBay(vec3 p,out float chance,out vec4 field) {
  int n=int(bay+.5); ivec2 from=ivec2((n&${inRow-1})*${perBay},n/${inRow});
  vec4 a=texelFetch(bays,from,0), qa=texelFetch(bays,from+ivec2(1,0),0), b=texelFetch(bays,from+ivec2(2,0),0), qb=texelFetch(bays,from+ivec2(3,0),0), more=texelFetch(bays,from+ivec2(4,0),0);
  float far_=distance(a.xyz,b.xyz), t=p.y/abs(more.z); chance=more.w; field=vec4(0.);
  // A field, which has no length of its own, keeps the borders it has and grows in the middle.
  if (more.z < 0.) { float y=p.y < .5 ? p.y : p.y+far_-1.; t=y/far_; }
  float wide=mix(a.w,b.w,t), deep=mix(more.x,more.y,t), x=more.z < 0. ? p.x+sign(p.x)*max(wide-1.,-2.*abs(p.x))*.5 : p.x*wide, t2=t*t, t3=t2*t; bayScale=more.z < 0. ? 1. : wide;
  // Where in its field a place is, and how large half of the field is there: the ribs and hoops around it throw their shade into it.
  if (more.z < 0.) field=vec4(x,(t-.5)*far_,.5*wide,.5*far_);
  bayTurn=normalize(mix(qa,qb,t));
  bayPlace=(2.*t3-3.*t2+1.)*a.xyz+(3.*t2-2.*t3)*b.xyz+far_*((t3-2.*t2+t)*turnedBy(qa,vec3(0.,1.,0.))+(t3-t2)*turnedBy(qb,vec3(0.,1.,0.)))+turnedBy(bayTurn,vec3(x,0.,p.z*deep));
}`;

/** The same corners once more, for bays of its own. The card keeps only one copy of them. */
function shared({ attributes, index }) {
  const shape = new T.InstancedBufferGeometry();
  for (const [name, values] of Object.entries(attributes)) shape.setAttribute(name, values);
  return shape.setIndex(index);
}
/** A number from 0 to 1 by chance. */
const chanceOf = n => { const x = Math.sin(n*127.1+311.7)*43758.5453; return x-Math.floor(x); };

/** A place to lay the parts of a KIT. MATERIALS has `near` and `far`, and UNIFORMS gets the numbers of all bays as `bays`. */
export function createSet(kit, { near, far }, uniforms) {
  const numbers = [], stretches = [], used = new Set(), basis = new T.Matrix4(), turn = new T.Quaternion(), [across, ahead, out] = [0, 1, 2].map(() => new T.Vector3());
  /** A frame at a PLACE: y goes AHEAD, z as far as possible OUT. All are vectors of three. */
  function frameAt(place, ahead_, out_) {
    ahead.copy(ahead_).normalize();
    across.crossVectors(ahead, out_).normalize();
    out.crossVectors(across, ahead);
    turn.setFromRotationMatrix(basis.makeBasis(across, ahead, out));
    return { place:place.clone(), turn:turn.clone() };
  }
  /** One bay between two frames, each with how WIDE and how DEEP it is there. CHANCE, from 0 to 1, is what makes each piece a little different from the next one. */
  function bay(part, a, b, chance, long = kit.parts[part].long) {
    const q = b.turn.clone();
    if (q.dot(a.turn) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    numbers.push(...a.place, a.wide, ...a.turn, ...b.place, b.wide, ...q, a.deep, b.deep, long, chance);
    return numbers.length/4/perBay-1;
  }
  /** Bays that lie beside each other, by the numbers FIRST to first+MANY. UNTIL says up to how many metres they are drawn in full and in plain, when a metre has 1000 pixels at a distance of one metre, and HIDES from where on not at all. WHOLE is the number of a bay that stands for all of them far away. */
  function stretch(part, first, many, { until = [6, 22], hides = Infinity, whole } = {}) {
    const ball = new T.Box3();
    for (let n = first; n < first+many; n++) { const from = 4*perBay*n; for (const k of [0, 8]) ball.expandByPoint(across.set(...numbers.slice(from+k, from+k+3))); }
    const { center, radius } = ball.getBoundingSphere(new T.Sphere()), size = Math.max(...[3, 11].map(k => numbers[4*perBay*first+k]));
    used.add(part);
    stretches.push({ part, first, many, until, hides, whole, middle:center, radius, ball:new T.Sphere(center, radius+.3*size+beside), chosen:-1 });
  }
  return {
    frameAt,
    /** Lays a PART along frames that follow each other, in stretches of so many bays. What runs straight and is only a line from far away can have one bay as long as the WHOLE stretch there. */
    along(part, frames, { inOne = 8, whole = false, ...more } = {}) {
      const first = numbers.length/4/perBay, many = frames.length-1, own = i => chanceOf(first)*.8+chanceOf(first+i)*.2;
      for (let i = 0; i < many; i++) bay(part, frames[i], frames[i+1], own(i));
      for (let i = 0; i < many; i += inOne) { const inThis = Math.min(inOne, many-i); stretch(part, first+i, inThis, { ...more, whole:whole ? bay(part, frames[i], frames[i+inThis], own(i)) : undefined }); }
    },
    /** A piece that does not bend stands with the beginning of its length at a frame. SIZE is how large it is, or how wide, how long and how deep. */
    piece(part, frame, size = 1, more) {
      const [wide, high, deep] = Array.isArray(size) ? size : [size, size, size], { long } = kit.parts[part], end = { ...frame, place:frame.place.clone().addScaledVector(across.set(0, 1, 0).applyQuaternion(frame.turn), long*high), wide, deep };
      stretch(part, bay(part, { ...frame, wide, deep }, end, chanceOf(numbers.length)), 1, more);
    },
    /** A field between two frames that say how wide it is at both ends, in metres. */
    field(part, a, b, { chance = chanceOf(numbers.length), ...more }) { stretch(part, bay(part, a, b, chance, -1), 1, more); },
    /** Everything that has been laid, as { root, live(eye, frustum, pixels) }. */
    build() {
      const many = numbers.length/4/perBay, high = Math.ceil(many/inRow), kept = new Float32Array(4*perBay*inRow*high), root = new T.Group(), meshes = {};
      kept.set(numbers);
      const texture = new T.DataTexture(kept, perBay*inRow, high, T.RGBAFormat, T.FloatType);
      texture.needsUpdate = true;
      uniforms.bays.value = texture;
      for (const part of used) meshes[part] = grades.map(grade => {
        const most = stretches.reduce((sum, one) => sum+(one.part === part ? one.many : 0), 0), shape = shared(kit.parts[part][grade]), which = new T.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(T.DynamicDrawUsage), mesh = new T.Mesh(shape, grade === 'far' ? far : near);
        shape.setAttribute('bay', which);
        // Until the card has had it once it is drawn in any case, so nothing is made for the first time while somebody looks.
        shape.instanceCount = 1;
        Object.assign(mesh, { name:`${part} ${grade}`, frustumCulled:false, receiveShadow:grade !== 'far' });
        mesh.onAfterRender = () => { mesh.userData.ready = true; };
        root.add(mesh);
        return { mesh, shape, which };
      });
      numbers.length = 0;
      root.name = 'kit';
      const laid = {
        root, stretches,
        /** Chooses for an EYE and the FRUSTUM of what it sees. PIXELS is how many a metre has at a distance of one metre. What lies in the ball STEADY, if there is one, is plain from near and from far, so that nothing changes there while our lens moves, and all the rest keeps its grade longer. The card is told only what has changed. */
        live(eye, frustum, pixels, steady) {
          const finer = pixels/1000, margin = steady ? keepsLonger : keeps, all = Object.values(meshes).flat();
          let changed = all.some(({ mesh }) => !mesh.userData.ready);
          for (const one of stretches) {
            const away = frustum.intersectsSphere(one.ball) ? Math.max(0, eye.distanceTo(one.middle)-one.radius)/finer : Infinity, last = one.chosen, slack = n => 1+(last < 0 ? 0 : n < last ? -margin : margin);
            const grade = away === Infinity || away > one.hides*slack(2) ? -1 : steady?.intersectsSphere(one.ball) ? 1 : away < one.until[0]*slack(0) ? 0 : away < one.until[1]*slack(1) ? 1 : 2;
            if (grade !== last) { one.chosen = grade; changed = true; }
          }
          if (!changed) return;
          for (const one of all) one.shape.instanceCount = 0;
          for (const { part, first, many, chosen, whole } of stretches) if (chosen >= 0) {
            const { shape, which } = meshes[part][chosen];
            if (chosen === 2 && whole !== undefined) { which.array[shape.instanceCount++] = whole; continue; }
            for (let i = 0; i < many; i++) which.array[shape.instanceCount+i] = first+i;
            shape.instanceCount += many;
          }
          for (const { mesh, shape, which } of all) {
            mesh.visible = shape.instanceCount > 0 || !mesh.userData.ready;
            if (!shape.instanceCount) { if (!mesh.userData.ready) shape.instanceCount = 1; continue; }
            which.clearUpdateRanges();
            which.addUpdateRange(0, shape.instanceCount);
            which.needsUpdate = true;
          }
        },
        dispose() { texture.dispose(); for (const { shape } of Object.values(meshes).flat()) shape.dispose(); },
      };
      // For whoever looks at the grades one by one.
      root.userData.laid = laid;
      return laid;
    },
  };
}

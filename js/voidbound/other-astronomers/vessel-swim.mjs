// In hull coordinates the rail is a horizontal circle. In the builder's
// coordinates +Y is out towards the glass and -Z is up towards the nose.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { moments } from './launch-path.mjs';

// The rail's outer radius is 52 mm. Allow for the pads widening under
// skinning at the knuckles on the outside of the bend.
const scale = 1.25, clearance = .55, wire = .052 + .0045;
const { smoothstep } = T.MathUtils;

/** One station on the ring. Give the two hands opposite tangents, with
 * enough elbow bend to keep both wrists within reach of the shoulders. */
export function station({ height, radius }, bearing) {
  const radial = (radius+clearance)/scale;
  const angle = .122, offset = (wire+.020)/scale, reach = radius/scale+offset;
  const wrist = new T.Vector3(reach*Math.sin(angle), reach*Math.cos(angle)-radial, -.865);
  const depth = .19;
  const grip = { wrist, pitch:0, roll:Math.PI/2-angle, offset, depth, radius:wire/scale };
  const base = new T.Object3D();
  base.rotation.set(Math.PI/2,bearing,0,'YXZ');
  base.scale.setScalar(scale);
  base.position.set((radius+clearance)*Math.sin(bearing),height+scale*(wrist.z-depth),(radius+clearance)*Math.cos(bearing));
  base.updateMatrix();
  return { base, grip, bearing };
}

/** At cutoff the closest builder lets go, strokes once and coasts into
 * the next bay. Reconstruct the whole pose on every seek, including before
 * release. Keep the fingers clear of the tube before the body passes it. */
export function swimFree({ base, grip, bearing }, root, seconds) {
  const t = seconds-moments.out;
  // Unhook the four fingers, slide down, then free the opposed thumbs.
  // Keep the thumbs opposed as the hands trail back. Straightening them
  // as far as the longer fingers would fold the web onto the next digit.
  const release = smoothstep(t,.16,.37), thumbs = .5*smoothstep(t,.49,.71);
  const fold = smoothstep(t,.55,1.92);
  const wrist = grip.wrist.clone();
  // Let the pads lift a few millimetres clear on both sides of the bar.
  const liftOff = .002*release;
  wrist.y += liftOff + .15*smoothstep(t,.48,.79)-.048*fold;
  wrist.z += .17*smoothstep(t,.37,.55)+.93*fold;
  wrist.x += .085*Math.sin(Math.PI*fold)-.084*fold;
  // Integrate a smooth push into a glide with a little drag, without
  // coming to a stop just before the cut to Sophia.
  const u = Math.max(0,t-.51), lift = u*u/(u+.44);
  const turn = -.388*lift*smoothstep(t,.61,1.76);
  const radius = Math.hypot(base.position.x,base.position.z) + .53*smoothstep(t,.53,1.54);
  root.position.set(radius*Math.sin(bearing+turn),base.position.y+1.78*lift,radius*Math.cos(bearing+turn));
  root.rotation.set(Math.PI/2,bearing+turn,0,'YXZ');
  root.rotateY(.84*smoothstep(t,.66,1.68));
  const stroke = smoothstep(t,.28,.83)*(1-smoothstep(t,1.97,2.35));
  return {
    grip:{ ...grip, wrist, release, thumbs, offset:grip.offset+liftOff, radius:grip.radius+liftOff,
      pitch:2.89*fold, roll:grip.roll*(1-fold) },
    energy:.09+.82*stroke, bank:-.32*stroke, look:.19*fold*(1-stroke),
    strokeTime:2.32*(t-.35),
  };
}

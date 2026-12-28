// The recording sees the mouths of the cups across the lagoon. Even in the
// wide shot the wall turns over into the bowl, with one continuous skin.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { measured, patched } from './reef-surface.mjs';
import { finishFor } from './surface-detail.mjs';

// The oldest cup stands upright. Each younger mouth opens away from the
// shared foot. Narrow mouths need fewer samples around the same curve.
const grown = [
  { height:.98, spread:0,   radius:.282, sides:32 },
  { height:.62, spread:.43, radius:.218, sides:24 },
  { height:.82, spread:.53, radius:.256, sides:28 },
  { height:.48, spread:.50, radius:.211, sides:24 },
  { height:.39, spread:.58, radius:.180, sides:20 },
  { height:.76, spread:.68, radius:.251, sides:28 },
].map(stem);
const young = [
  { height:.76, spread:0,   radius:.245, sides:28 },
  { height:.47, spread:.38, radius:.185, sides:20 },
  { height:.34, spread:.45, radius:.155, sides:16 },
].map(stem);

// Height, radius and signed distance along the skin from the crest. Keep
// the entire roll even at a distance or the normals turn inside out.
const wall = [
  [-.21,.49,-1.16], [.38,.44,-.62], [.70,.60,-.32], [.89,.84,-.136],
  [.963,.985,-.052], [.992,.992,-.018], [1,.946,0], [.99,.895,.021],
  [.953,.83,.063], [.85,.57,.161], [.77,.265,.251],
];

function stem({ height, spread, radius, sides }, i) {
  const angle = 2.4*i, outward = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const root = outward.clone().multiplyScalar(.24*spread);
  const rise = outward.clone().multiplyScalar(.76*spread).setY(height);
  const axis = rise.clone().normalize(), across = new T.Vector3(-outward.z, 0, outward.x);
  const radial = new T.Vector3().crossVectors(axis, across);
  return { root, rise, axis, across, radial, radius, sides, seed:(.43+.63*i)%1 };
}

// Several other species can share a foothold in the source mesh. Let the
// biggest cups grow first so a new rim cannot pierce an existing bowl.
function colony(cluster, foot) {
  const mouths = cluster.map(({ root, rise, radius }) => new T.Sphere(root.clone().addScaledVector(rise,.96),radius*1.1));
  const stems = cluster.map(({ root, rise, radius }) => new T.Sphere(root.clone().addScaledVector(rise,.66),radius*.66));
  const clearance = [...mouths, ...stems, foot];
  const reach = Math.max(...clearance.map(s => s.center.length()+s.radius));
  return { cluster, clearance, reach, plants:[] };
}

// Only index the rock around the footholds, in half-metre cells. A lone
// vertex cannot tell us whether a broad face cuts through a narrow rim.
function survey(candidates, terrain, reach) {
  const cells = new Map(), box = new T.Box3(), bounds = new T.Box3();
  const key = (x,y,z) => x+1024*(y+1024*z);
  const face = new T.Triangle(), closest = new T.Vector3();
  function read({ attributes, index }, i) {
    const v = index.array;
    return face.setFromAttributeAndIndices(attributes.position,v[i],v[i+1],v[i+2]);
  }
  function visit(action) {
    const lo = box.min.multiplyScalar(2).floor(), hi = box.max.multiplyScalar(2).floor();
    for (let x = lo.x; x <= hi.x; x++) for (let y = lo.y; y <= hi.y; y++) for (let z = lo.z; z <= hi.z; z++) {
      if (action(key(x,y,z))) return true;
    }
    return false;
  }
  function reserve(id) {
    if (!cells.has(id)) cells.set(id,[]);
  }
  for (const { at, scale } of candidates) {
    new T.Sphere(at,reach*scale).getBoundingBox(box);
    bounds.union(box);
    visit(reserve);
  }
  for (const shape of Object.values(terrain)) {
    if (!shape.isBufferGeometry) continue;
    for (let i = 0; i < shape.index.count; i+=3) {
      const { a, b, c } = read(shape,i);
      box.min.copy(a).min(b).min(c);
      box.max.copy(a).max(b).max(c);
      if (bounds.intersectsBox(box)) visit(id => { cells.get(id)?.push(shape,i); });
    }
  }
  // Return immediately on contact, or accumulate the direction to the rock
  // around a root to find a possible direction of growth.
  return (area, toward) => {
    area.getBoundingBox(box);
    return visit(id => {
      const rock = cells.get(id);
      if (!rock) return false;
      for (let i = 0; i < rock.length; i+=2) {
        read(rock[i],rock[i+1]).closestPointToPoint(area.center,closest);
        if (!area.containsPoint(closest)) continue;
        if (!toward) return true;
        toward.add(closest.sub(area.center));
      }
      return false;
    });
  };
}
// The foot stays anchored. If a mouth hits the cliff, lean the whole
// colony toward open water before trying a smaller size.
function orientations({ at, matrix, scale }, probe, reach) {
  const up = new T.Vector3().setFromMatrixColumn(matrix,1).normalize();
  const away = new T.Vector3();
  probe(new T.Sphere(at,reach*scale),away);
  away.negate().normalize();
  const poses = [matrix];
  if (away.lengthSq()) for (const lean of [.4,.82]) {
    const to = up.clone().addScaledVector(away,lean).normalize();
    const tilt = new T.Quaternion().setFromUnitVectors(up,to);
    poses.push(new T.Matrix4().makeRotationFromQuaternion(tilt).multiply(matrix).setPosition(at));
  }
  return poses;
}

const turns = Array.from({ length:8 }, (_, i) => new T.Matrix4().makeRotationY(i*2.4));
function fit(plant, { reach, cluster, clearance }, probe, occupied) {
  const near = occupied.filter(other => other.distanceToPoint(plant.at) < reach*plant.scale);
  const poses = orientations(plant,probe,reach);
  for (const fraction of [1,.77,.56]) for (const pose of poses) for (const turn of turns) {
    const matrix = pose.clone().multiply(turn).scale(new T.Vector3().setScalar(fraction));
    const bounds = clearance.map(part => part.clone().applyMatrix4(matrix));
    if (bounds.some(part => near.some(other => other.intersectsSphere(part)))) continue;
    if (cluster.some((_, i) => probe(bounds[i]))) continue;
    occupied.push(...bounds);
    return { ...plant, matrix, scale:plant.scale*fraction };
  }
}

// Smaller groups of young cups fill the crevices left between the adults.
function settle(candidates, terrain) {
  const adults = colony(grown, new T.Sphere(new T.Vector3(0,.21,0),.455));
  const buds = colony(young, new T.Sphere(new T.Vector3(0,.16,0),.36));
  const probe = survey(candidates,terrain,adults.reach);
  const occupied = [], open = new Set(candidates.toSorted((a,b) => b.scale-a.scale));
  for (const group of [adults,buds]) for (const plant of open) {
    const placed = fit(plant,group,probe,occupied);
    if (!placed) continue;
    group.plants.push(placed);
    open.delete(plant);
  }
  return [adults,buds];
}

function contour(cup, [height, width, arc], angle) {
  const phase = cup.seed*2*Math.PI, x = Math.cos(angle), z = Math.sin(angle);
  const fold = Math.cos(4*angle+phase+.4*Math.sin(3*angle+phase));
  const radius = cup.radius*width*(1+.055*fold+.048*Math.sin(3*angle+2*phase));
  const scallop = .088*fold+.081*Math.sin(2*angle+phase)+.023*Math.cos(7*angle-phase);
  const at = cup.root.clone().addScaledVector(cup.rise,height)
    .addScaledVector(cup.radial,x*radius).addScaledVector(cup.across,z*radius)
    .addScaledVector(cup.axis,scallop*radius*width);
  const sky = (.37+.59*height)*(1-.66*T.MathUtils.smoothstep(arc,.035,.32));
  const tissue = Math.exp(-85*arc*arc);
  return { at, light:[sky,sky*sky,tissue,0], skin:[x*width,z*width,arc,cup.seed] };
}

function addPoint(mesh, { at, light, skin }) {
  mesh.points.push(...at);
  mesh.light.push(...light);
  mesh.skin.push(...skin);
  return mesh.points.length/3-1;
}

function addCup(mesh, cup, sides) {
  for (const [j, ring] of wall.entries()) {
    const start = mesh.points.length/3;
    for (let k = 0; k < sides; k++) {
      const u = addPoint(mesh, contour(cup,ring,2*Math.PI*k/sides));
      const v = start+(k+1)%sides;
      if (j) mesh.faces.push(u-sides,u,v-sides, v-sides,u,v);
    }
  }
  const centre = addPoint(mesh, contour(cup,[.747,0,.32],0));
  const last = centre-sides;
  for (let k = 0; k < sides; k++) mesh.faces.push(last+k,centre,last+(k+1)%sides);
}

function formOf(cluster, extraSides) {
  const mesh = { points:[], light:[], skin:[], faces:[] };
  for (const cup of cluster) addCup(mesh,cup,cup.sides+extraSides);
  const form = new T.BufferGeometry();
  form.setAttribute('position', new T.Float32BufferAttribute(mesh.points,3));
  form.setAttribute('light', new T.Float32BufferAttribute(mesh.light,4));
  form.setAttribute('skin', new T.Float32BufferAttribute(mesh.skin,4));
  form.setIndex(mesh.faces);
  form.computeVertexNormals();
  form.computeBoundingSphere();
  return form;
}

// The soft tissue swells by a few millimetres. Anchor pigment and pores
// to the resting wall so the markings travel with it through the current.
const swell = /* glsl */`
  vec3 root=instanceMatrix[3].xyz;
  float age=fract(root.x*7.31+root.z*3.17);
  float phase=.83*seconds-.13*root.x-.09*root.z+2.9*skin.w;
  float breath=.78*sin(phase)+.22*sin(1.27*seconds+skin.w*5.+age*3.);
  colonyLife=vec3(age,skin.w,breath);
  calyx=skin.xyz;
  rooted=position+age;
  transformed+=objectNormal*(.0032*breath*light.b);
`;

const septa = /* glsl */`
  // The derivative of the direction is continuous across the angular seam.
  // Suppress first the fine branches, then the main ribs as they converge.
  float arc=clamp(calyx.z,-1.16,.32);
  float a=atan(calyx.y,calyx.x+1.e-7);
  vec2 tangent=vec2(-calyx.y,calyx.x)/max(.0001,dot(calyx.xy,calyx.xy));
  vec2 da=vec2(dot(tangent,dFdx(calyx.xy)),dot(tangent,dFdy(calyx.xy)));
  float seed=(colonyLife.y+.45*colonyLife.x)*6.283185;
  float count=11.+floor(7.*fract(3.4*colonyLife.x+1.7*colonyLife.y));
  float current=sin(3.*a+seed)+.55*sin(5.*a-2.*seed);
  float twist=.93*current+seed+arc*(5.6+3.2*cos(4.*a));
  float size=count*length(da)+fwidth(twist);
  float visibleRibs=1.-smoothstep(.78,2.78,size);
  float vein=count*a+twist;
  float branches=cos(2.*vein+.6*sin(5.*a+seed)+arc*4.)*(1.-smoothstep(.78,2.78,2.*size));
  float ribs=cos(vein)*visibleRibs;
  float rings=lineAt(114.*arc+1.8*current);
  float cells=0.;
  #ifdef CALICES
    vec2 uv=vec2(a*.15915494,arc*.48)+colonyLife.xy;
    vec4 pores=textureGrad(calices,uv,vec2(da.x*.15915494,dFdx(arc)*.48),
                                    vec2(da.y*.15915494,dFdy(arc)*.48));
    cells=pores.b-.264;
  #endif
  float marbling=(mineral(rooted*10.)-.5)*seenAt(rooted*10.);
  float lip=exp(-480.*arc*arc), mantle=exp(-30.*arc*arc);
  float hollow=smoothstep(.075,.29,arc);
  vec3 pigment=mix(vec3(.012,.051,.098),vec3(.018,.10,.104),colonyLife.x);
  pigment=mix(pigment,vec3(.085,.26,.21),.42*mantle+.38*lip);
  pigment*=1.+.19*ribs+.09*branches+.10*rings+.5*marbling+.74*cells;
  diffuseColor.rgb=pigment*(1.-.83*hollow);
`;

const fluorescence = /* glsl */`
  float age=colonyLife.x, hue=.63*colonyLife.y+.37*fract(age*8.17);
  float blush=smoothstep(.82,.96,age)*smoothstep(.53,.76,hue);
  vec3 light=mix(vec3(.011,.31,.61),vec3(.036,.82,.52),hue);
  light=mix(light,vec3(1.65,.63,.09),blush);
  float glow=mantle*(.39+.18*ribs+.09*branches+.05*rings)+lip*(.31+.085*ribs);
  glow*=1.+.20*current+.67*marbling+.91*cells+.05*colonyLife.z;
  float skirt=exp(-2.6*arc*arc)*(1.-hollow)*(.144+.035*ribs+.022*rings+.026*current+.08*marbling);
  float pearl=arc-.122-.026*current;
  float tips=exp(-1520.*pearl*pearl)*smoothstep(.35,.94,ribs)*(1.-smoothstep(.025,.091,fwidth(pearl)));
  vec3 gleam=light*max(0.,glow)+vec3(.028,.44,.63)*(.009+skirt);
  gleam+=vec3(.14,.31,.19)*tips;
  totalEmissiveRadiance+=gleam*(.12+.88*day)*(.48+.5*age);
`;

/** All groups share one material for the entire camera path. */
export function recordingCups(candidates, { calices }, terrain = {}) {
  const material = measured(new T.MeshStandardMaterial({ roughness:.64 }));
  if (calices) material.defines.CALICES = 1;
  patched(material, 'recording cups', {
    uniforms:calices ? { calices } : {},
    declare:'varying vec3 calyx,rooted; flat varying vec3 colonyLife;\n',
    vertexDeclare:'attribute vec4 skin; uniform float seconds;\n',
    vertex:{ begin_vertex:swell },
    fragmentDeclare:'uniform sampler2D calices; uniform float day;\n'+finishFor(),
    fragment:{
      color_fragment:septa,
      normal_fragment_maps:`
        normal=raisedBy(normal,-vViewPosition,.0035*cos(vein),visibleRibs);
        roughnessFactor=clamp(.7-.19*mantle-.13*cells,.38,.8);`,
      emissivemap_fragment:fluorescence,
    },
  });
  return settle(candidates,terrain).map(({ cluster, plants }) => ({
    material, plants, forms:[formOf(cluster,12),formOf(cluster,0)],
  }));
}

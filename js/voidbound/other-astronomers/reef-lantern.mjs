// The lantern as one sees it from the city: the model of the observatory, inside and outside, in the light of the sea by day and of its own lamps by night.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { lanternShapes } from './lantern-model.mjs';
import { bronze, nacre } from './materials.mjs';
import { patched } from './reef-surface.mjs';

const golden = 'vec3(1.,.60,.26)';

/** Adds the light of the lamps that Blender has followed through the room, on every surface that has a place in the picture of it. */
function lamplit(material, map, most, lamps, strength) {
  return patched(material, 'lamplit ' + strength, {
    uniforms:{ lampPicture:{ value:map }, lampMost:{ value:most }, lamps },
    declare:'varying vec2 lampAt;\n', vertexDeclare:'attribute vec2 uv1;\n', vertex:{ begin_vertex:'lampAt=uv1;' },
    fragmentDeclare:'uniform sampler2D lampPicture;uniform float lampMost,lamps;\n',
    fragment:{ lights_fragment_begin:`{ float l=texture2D(lampPicture,lampAt).r; irradiance+=${golden}*l*l*lampMost*lamps*${strength.toFixed(2)}; }` },
  });
}

/** Panes of nacre on the side of the city: the whole room glows through them, brighter where a lamp hangs near. */
function glowing(material, map, most, lamps) {
  return patched(material, 'glowing', {
    uniforms:{ lampPicture:{ value:map }, lampMost:{ value:most }, lamps },
    declare:'varying vec2 lampAt;varying vec3 paneAt;\n', vertexDeclare:'attribute vec2 uv1;\n', vertex:{ begin_vertex:'lampAt=uv1;paneAt=position;' },
    fragmentDeclare:'uniform sampler2D lampPicture;uniform float lampMost,lamps;\n',
    fragment:{ emissivemap_fragment:`
      float l=texture2D(lampPicture,lampAt).r, height=exp(-.05*(paneAt.y+1.)*(paneAt.y+1.));
      totalEmissiveRadiance+=mix(vec3(1.,.40,.07),vec3(1.,.56,.17),height)*(.30+.55*height+l*l*lampMost*.4)*lamps*exp((water.clear-lampTakes())*distance(vWet,cameraPosition)*water.here);` },
  });
}

/** Clear panes: only what they mirror. Their edges are a little green. */
const clear = () => new T.MeshStandardMaterial({ color:0x0a1614, roughness:.08, metalness:0, transparent:true, opacity:.10, depthWrite:false, side:T.DoubleSide });

/** A copy of SHAPE without the triangles whose first corner GONE(x, y, z) names. The room of the night watch uses the same shapes, so they stay as they are. */
function without(shape, gone) {
  const own = shape.clone(), { array } = shape.index, at = shape.attributes.position, kept = new array.constructor(array.length), grades = [];
  let many = 0;
  for (let i = 0; i < array.length; i += 3) {
    while (shape.userData.grades[grades.length] <= i) grades.push(many);
    if (!gone(at.getX(array[i]), at.getY(array[i]), at.getZ(array[i]))) for (let k = 0; k < 3; k++) kept[many++] = array[i+k];
  }
  while (grades.length < 3) grades.push(many);
  own.setIndex(new T.BufferAttribute(kept.slice(0, many), 1));
  // A clone shares its userData with the original.
  own.userData = { ...shape.userData, grades };
  return own;
}

/** The bays at which children look in have nothing but glass between two ribs: no truss and no rose. BAYS in degrees from -x towards -z. */
const inBays = bays => (x, y, z) => Math.hypot(x,z) > 5.8 && Math.abs(y) < 3.7 && bays.some(bay => Math.abs(Math.atan2(-z,-x)*180/Math.PI-bay) < 13.9);

/** A child's drawing, as they draw: points of light in a small plate of glass. A swimmer with three spots, and above it the instrument with its star. */
function drawing(scene) {
  const holder = new T.Group(), dots = [], angle = 39.2*Math.PI/180, radius = 7.32;
  const line = (from, to, many) => { for (let i = 0; i < many; i++) { const q = i/(many-1); dots.push([from[0]+(to[0]-from[0])*q, from[1]+(to[1]-from[1])*q, 1]); } };
  // A child's hand is not quite steady, so the lines are not quite straight.
  line([.06,-.02],[-.10,-.07],7); line([-.10,-.07],[.045,-.085],6); line([.06,-.02],[.115,-.105],5); line([.115,-.105],[.045,-.085],4); line([.045,-.085],[.015,-.145],4);
  dots.push([-.035,-.055,2], [-.052,-.069,2], [-.028,-.072,2]);
  for (const [r, many] of [[.030,9],[.058,15]]) for (let i = 0; i < many; i++) { const a = i/many*6.28; dots.push([-.045+r*Math.cos(a)*(1+.05*Math.sin(3*a)), .085+r*.55*Math.sin(a), .8]); }
  dots.push([-.045,.085,3.2]);
  const bead = new T.InstancedMesh(new T.IcosahedronGeometry(.0028, 1), new T.MeshBasicMaterial({ color:new T.Color(11,7,2.9) }), dots.length), place = new T.Matrix4();
  dots.forEach(([x,y,size], i) => bead.setMatrixAt(i, place.makeScale(size,size,size).setPosition(x, y, 0)));
  const plate = new T.Mesh(new T.BoxGeometry(.32,.36,.016), new T.MeshStandardMaterial({ color:0x16302a, roughness:.08, transparent:true, opacity:.34, depthWrite:false }));
  const edge = new T.MeshStandardMaterial({ color:0x4d7f68, roughness:.2, emissive:0x2c5a44, emissiveIntensity:.35 }), cord = new T.MeshStandardMaterial({ color:0x2a2015, roughness:.9 });
  const bar = (w, h, x, y, material) => { const mesh = new T.Mesh(new T.BoxGeometry(w, h, .017), material); mesh.position.set(x, y, 0); holder.add(mesh); };
  bar(.324,.005,0,.18,edge); bar(.324,.005,0,-.18,edge); bar(.005,.36,.16,0,edge); bar(.005,.36,-.16,0,edge);
  bar(.005,.42,-.10,.39,cord); bar(.005,.42,.10,.39,cord);
  // Years later: soft growth along its lower edge and up one side, but the drawing has been kept clean.
  const growth = new T.InstancedMesh(new T.IcosahedronGeometry(.011, 1), new T.MeshStandardMaterial({ color:0x4a4a26, roughness:1 }), 90), turned = new T.Object3D();
  for (let i = 0; i < 90; i++) {
    const q = (i*.618)%1, below = i < 58, lot = n => { const v = Math.sin(i*n)*437.58; return v-Math.floor(v); };
    turned.position.set(below ? -.16+.32*q : .155+.012*lot(3.1), below ? -.178-.012*lot(5.3) : -.17+.26*q*q, .012*(lot(7.7)-.5));
    turned.scale.set(.5+lot(2.3), .6+1.8*lot(9.1)*(below ? 1 : .6), .8);
    turned.updateMatrix();
    growth.setMatrixAt(i, turned.matrix);
  }
  holder.add(plate, bead, growth);
  holder.scale.setScalar(1.35);
  holder.position.set(-radius*Math.cos(angle), .1, -radius*Math.sin(angle));
  holder.rotation.y = Math.PI*1.5-angle;
  scene.add(holder);
  return old => { growth.visible = old; };
}

/** Light that leaves the room between the ribs and stands in the water outside, in long soft shapes that widen and fade. */
function beams(scene, lamps) {
  const shells = 5, made = [], material = new T.ShaderMaterial({
    uniforms:{ lamps }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:'varying vec3 at,facing;varying float far;void main(){at=position;facing=normalize(vec3(position.x,0.,position.z));vec4 v=modelViewMatrix*vec4(position,1.);far=length(v.xyz);gl_Position=projectionMatrix*v;}',
    fragmentShader:`varying vec3 at,facing;varying float far;uniform float lamps;
      void main(){
        float r=length(at.xz),a=atan(at.z,at.x)/6.2831853*12.,soft=.10+.035*(r-7.);
        float between=abs(fract(a)-.5);                        // 0 at a rib, .5 in the middle of a pane
        float shade=smoothstep(.02,soft+.14,.5-between);
        float high=abs(at.y)/(3.9*r/7.2), tall=1.-smoothstep(.62,1.,high);
        vec3 v=normalize(cameraPosition-at);
        float front=abs(dot(facing,v));
        float light=shade*tall*exp(-(r-7.)*.30)*front*smoothstep(.4,2.5,far);
        // From below one would look along them and see curtains.
        light*=smoothstep(-4.6,-1.5,cameraPosition.y);
        gl_FragColor=vec4(vec3(1.,.50,.17)*light*.026*lamps,1.);
      }`,
  });
  for (let i = 0; i < shells; i++) {
    const r = 7.8*1.17**i, mesh = new T.Mesh(new T.CylinderGeometry(r, r, 9*r/7.2, 72, 1, true), material);
    mesh.renderOrder = 950;
    scene.add(mesh);
    made.push(mesh);
  }
  // Each layer costs as much as the whole lantern, so small computers do without them.
  return shown => { for (const mesh of made) mesh.visible = shown; };
}

/** The rope of glass fibres that brings the light of the stars down from the surface. A faint light runs in it, seen only when it is dark. */
function starlit(seconds) {
  return patched(new T.MeshStandardMaterial({ color:0x9fc4d8, roughness:.12, metalness:0 }), 'star rope', {
    uniforms:{ clock:seconds }, declare:'varying float ropeAt;\n', vertex:{ begin_vertex:'ropeAt=position.y*.9+position.x*2.;' }, fragmentDeclare:'uniform float clock;\n',
    fragment:{ emissivemap_fragment:'totalEmissiveRadiance+=vec3(.45,.68,1.)*(.05+.35*pow(.5+.5*sin(ropeAt*1.7+clock*1.3),12.));' },
  });
}

// The outline of the caps, as tools/models/lantern.py has it: radius and height. The lower cap is its mirror image and ends sooner.
const outline = [[9.06,4.12],[8.2,4.55],[7,5],[5.6,5.62],[4.3,6.42],[3.2,7.4],[2.3,8.7],[1.55,10.4],[1,12.5],[.6,15],[.32,18],[.13,21],[.02,23.6]];
/** Caps, ribs and arches as one sees them from far away. */
function plainHouse(material) {
  const house = new T.Group(), rim = [[6.7,3.9],[8.98,4]], cap = points => new T.LatheGeometry(points.map(([r,y]) => new T.Vector2(r,y)), 48);
  house.add(new T.Mesh(cap([...rim, ...outline]), material));
  house.add(new T.Mesh(cap([...rim, ...outline.slice(0,7)].map(([r,y]) => [r,-y]).reverse()), material));
  for (let k = 0; k < 12; k++) {
    const angle = (k+.5)/12*Math.PI*2, rib = new T.Mesh(new T.BoxGeometry(.24,8,.34), material);
    rib.position.set(Math.sin(angle)*7.05, 0, Math.cos(angle)*7.05);
    rib.rotation.y = angle;
    house.add(rib);
    // The crossing arches of each bay, and its rose.
    for (const hand of [-1,1]) {
      const arch = new T.CatmullRomCurve3(Array.from({ length:7 }, (_, i) => {
        const q = i/6*1.45, a = angle+Math.PI/12+hand*(-Math.PI/12+Math.PI/6*.82*(1-Math.cos(q))/(1-Math.cos(1.45)));
        return new T.Vector3(Math.sin(a)*7.12, -3.9+7.6*Math.sin(q)/Math.sin(1.45), Math.cos(a)*7.12);
      }));
      house.add(new T.Mesh(new T.TubeGeometry(arch, 10, .06, 3), material));
    }
    const rose = new T.Mesh(new T.CylinderGeometry(.46, .46, .3, 14), material);
    rose.position.set(Math.sin(angle+Math.PI/12)*7.1, 0, Math.cos(angle+Math.PI/12)*7.1);
    rose.rotation.set(Math.PI/2, angle+Math.PI/12, 0, 'YXZ');
    house.add(rose);
  }
  // Its caps throw the shadow of the lantern, also when the rich one is drawn in its place.
  for (const mesh of house.children) mesh.userData.throwsShadow = false;
  for (const mesh of house.children.slice(0, 2)) {
    mesh.userData.throwsShadow = true;
    mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, Infinity);
    mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, house.userData.shown ? Infinity : 0);
  }
  /** Draws it, or only its shadow. */
  house.userData.show = shown => {
    house.userData.shown = shown;
    house.children.forEach((mesh, i) => { if (i < 2) mesh.geometry.setDrawRange(0, shown ? Infinity : 0); else mesh.visible = shown; });
  };
  return house;
}

export async function reefLantern(scene, rest) {
  const [{ outside, inside }, map, { most }, relief] = await Promise.all([lanternShapes(rest), picture('lantern-glow'),
    fetch((fileRoot + 'textures/lantern-glow.json')).then(answer => answer.json()), picture('lantern-metal-relief', { repeat:1/1.6 })]);
  const ribs = without(outside.ribs, inBays([0,30,60])), seconds = { value:0 }, graded = [], room = [], lamps = { value:1 }, root = new T.Group(), instrument = new T.Group(), hoops = [], { rings } = outside.about;
  scene.add(root);
  instrument.position.set(...rings.at);
  root.add(instrument);
  const metal = lamplit(bronze({ normalMap:relief }), map, most[0], lamps, 1), plain = bronze({ normalMap:relief }), shell = glowing(nacre({ side:T.DoubleSide, scale:4 }), map, most[0], lamps);
  const plates = lamplit(new T.MeshStandardMaterial({ color:0x24403a, roughness:.15, side:T.DoubleSide }), map, most[0], lamps, 1), dark = new T.MeshStandardMaterial({ color:0x05080a, roughness:.3 });
  const globes = new T.MeshBasicMaterial({ color:0xffffff });
  const skins = { 'panes-nacre':shell, 'panes-clear':clear(), plates, sky:dark, globes, slits:globes, rope:starlit(seconds) };
  for (const [name, shape] of [...Object.entries({ ...outside, ribs, stem:without(outside.stem, (x, y) => y < -24.9) }), ...Object.entries(inside)]) {
    // The cables belong to the way down, which detector-dive.mjs draws.
    if (name === 'about' || name === 'cables') continue;
    const ring = /^rings-\d/.test(name), mesh = new T.Mesh(shape, skins[name] ?? (shape.attributes.uv1 ? metal : plain));
    graded.push(shape);
    // The shadow comes from the plain house.
    mesh.userData.throwsShadow = name === 'stem';
    // From the city one sees only the nacre, not what stands behind it.
    if (ring || name in inside || name === 'rings-stand') room.push(mesh);
    if (ring) {
      const holder = new T.Group();
      instrument.add(holder);
      hoops.push(holder);
      holder.add(mesh);
    } else root.add(mesh);
    // The wall of the trench rises on this side, and there the stem finds its hold. The plates below its feet would hang free, so they are left out.
    if (name === 'stem') mesh.rotation.y = -Math.PI/2;
  }
  // What the lamps throw on whoever hangs before the panes, and on the rock below.
  const hung = [[-3.9,1.1,-2,95], [2.2,1,2,90], [0,-6.2,1.5,14]].map(([x,y,z,strength]) => {
    const lamp = new T.PointLight(new T.Color(1,.60,.26), strength, 0, 2);
    lamp.position.set(x,y,z);
    scene.add(lamp);
    return { lamp, strength };
  });
  const plainOne = plainHouse(plain), rich = root.children.filter(mesh => mesh.geometry === ribs || mesh.geometry === outside.caps || mesh.geometry === outside.rails);
  scene.add(plainOne);
  const years = drawing(scene);
  const shine = beams(scene, lamps);
  let grade;
  return {
    /** GLOW: how brightly the lamps burn, 1 in the evening. */
    update({ time, glow = 1, old = false, fineness = 2, camera, way }) {
      const far = camera.position.length(), level = far > 34 ? 0 : fineness;
      for (const mesh of room) mesh.visible = far < 26;
      shine(fineness === 2 && far < 40 && camera.position.y > -4.6);
      // Decided for the whole way of the camera through a shot, so that it never changes before our eyes.
      const simple = way.every(point => point.length() > 44);
      plainOne.userData.show(simple);
      for (const mesh of rich) mesh.visible = !simple;
      years(old);
      seconds.value = time;
      if (level !== grade) for (const shape of graded) shape.setDrawRange(0, shape.userData.grades[level]);
      grade = level;
      lamps.value = glow;
      globes.color.setRGB(9,5,1.9).multiplyScalar(glow);
      for (const { lamp, strength } of hung) lamp.intensity = strength*glow;
      // Years later the lamp that hangs below the lantern hangs beside the pane, so that one knows the three spots again.
      const { lamp } = hung[2];
      lamp.position.set(...(old ? [-10.2,2.3,-6] : [0,-6.2,1.5]));
      if (old) lamp.intensity = 26;
      lamp.userData.noHaze = old;
      hoops.forEach((hoop, i) => { hoop.rotation[rings.turnOn[i]] = [.35,1.75,2.1,4,.6][i]+time*[.006,-.004,.020,.034,.066][i]; });
    },
  };
}

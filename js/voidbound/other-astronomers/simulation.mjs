// The thought of the Architects: what one takes for the sea is one vessel among thousands. We are close to a builder in sunlit water, and
// draw back through the glass, until the vessel is one small light in an endless store of little worlds.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { alongPath } from './cosmos-path.mjs';
import { RADIUS, createVessel, farBronze, hours, setHour } from './cosmos-vessel.mjs';
import { copies, view } from './set.mjs';
import { ease, sequence } from './sea.mjs';

const APART = 11.5, painted = { across:4, down:3, wide:7.6, fine:320 };

/** Shares of the shot, eye, target, lean. After the glass the way leads straight back through the lane that the store leaves open before our vessel. */
const path = [
  [.00, [ 1.05, .52, 1.75], [ .15, .20, .10], -.05],
  [.13, [ 1.00, .55, 2.05], [ .10, .18, .00], -.04],
  [.29, [ 1.60, 1.00, 6.20], [ .00, .05, .00], -.02],
  [.46, [ 2.30, 1.50, 17.0], [ .00, .00, .00], .00],
  [.70, [ 2.30, 1.60, 46.0], [ .00, .00, .00], .01],
  [1.0, [ 1.90, 1.40, 92.0], [ .00, .00, .00], .02],
];

const ourHour = { ...hours.noon, lamp:[1.5, .92, .36], upper:[.055, .245, .200], deep:[.0010, .0085, .0230] };
const days = ['noon','evening','night','morning','blue','noon','evening','night','morning','night','evening','blue'];

/** A dozen worlds, each with a swimmer and an hour of its own, painted anew for every picture. All the others show one of them. */
function patterns() {
  const { across, down, wide, fine } = painted, h = wide/2, camera = new T.OrthographicCamera(-h, h, h, -h, 1, 40);
  camera.position.set(0, 0, 20);
  const worlds = Array.from({ length:across*down }, (_, i) => {
    const world = createVessel({ seed:i+1, far:true }), scene = new T.Scene(), [sun, water] = lights(), hour = hours[days[i]];
    sun.color.setRGB(...hour.lamp);
    sun.intensity = 4.2*hour.shine;
    water.intensity = .5*hour.shine+.05;
    scene.add(world.root, sun, water);
    return { ...world, scene, hour };
  });
  let cell = fine, kinds = across*down;
  const sheet = new T.WebGLRenderTarget(across*fine, down*fine, { type:T.HalfFloatType, samples:2, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, anisotropy:4 });
  const stepOf = new Float64Array(across*down).fill(NaN);
  return {
    sheet,
    /** Cells of CELL points, and only the first KINDS of worlds. */
    setSize(points, many) {
      cell = points; kinds = many;
      sheet.setSize(across*cell, down*cell);
      stepOf.fill(NaN);
    },
    paint(renderer, seconds) {
      const target = renderer.getRenderTarget();
      const clears = renderer.autoClear;
      renderer.setRenderTarget(sheet);
      renderer.setClearColor(0, 0);
      renderer.autoClear = false;
      sheet.scissorTest = true;
      worlds.slice(0, kinds).forEach((world, i) => {
        // They are small and move slowly. Each takes a new step twelve times in a second, and never all of them in the same picture.
        const step = Math.floor(seconds*12+i*.377);
        if (step === stepOf[i]) return;
        stepOf[i] = step;
        world.swim((step-i*.377)/12);
        setHour(world.hour);
        sheet.viewport.set(i%across*cell, (down-1-Math.floor(i/across))*cell, cell, cell);
        sheet.scissor.copy(sheet.viewport);
        renderer.setRenderTarget(sheet);
        renderer.clear();
        renderer.render(world.scene, camera);
      });
      renderer.autoClear = clears;
      renderer.setRenderTarget(target);
    },
  };
}

/** Every vessel has its lamp above it. Seen as a whole that is one light from above, and the green light of the water from all sides. */
function lights() {
  const sun = new T.DirectionalLight(0xffe2b0, 2.6);
  sun.position.set(.5, 6, 1.2);
  return [sun, new T.HemisphereLight(0x4fb59c, 0x06201f, .45)];
}

/** Far vessels are round pictures that turn to the camera. */
function store(scene, sheet, places) {
  const disc = new T.CircleGeometry(RADIUS*1.06, 28), shape = new T.InstancedBufferGeometry(), random = sequence(1541);
  shape.index = disc.index;
  shape.setAttribute('position', disc.attributes.position);
  shape.setAttribute('place', new T.InstancedBufferAttribute(new Float32Array(places.flat()), 3));
  shape.setAttribute('own', new T.InstancedBufferAttribute(Float32Array.from({ length:places.length*2 }, random), 2));
  shape.instanceCount = places.length;
  const { across, down, wide } = painted;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms:{ worlds:{value:sheet.texture}, shown:{value:0}, kinds:{value:across*down} },
    vertexShader:`
      in vec3 place; in vec2 own;
      out vec2 at; out float light; out vec3 glow;
      uniform float shown, kinds;
      void main(){
        vec4 eye=viewMatrix*vec4(place,1.);
        float far=length(eye.xyz);
        // It faces the camera and not the picture, or the vessels at its edges would look too narrow.
        vec3 to=normalize(-eye.xyz), side=normalize(cross(viewMatrix[1].xyz,to)), up=cross(to,side);
        eye.xyz+=side*position.x+up*position.y;
        gl_Position=projectionMatrix*eye;
        float n=floor(own.x*kinds);
        vec2 cell=vec2(mod(n,${across.toFixed(1)}),${(down-1).toFixed(1)}-floor(n/${across.toFixed(1)}));
        glow=mix(vec3(.10,.034,.010),vec3(.010,.045,.055),step(.45,fract(own.x*37.)))*.5;
        // Half of them swim the other way round.
        vec2 p=position.xy*vec2(own.y<.5?1.:-1.,1.);
        at=(cell+.5+p/${wide.toFixed(2)})/vec2(${across.toFixed(1)},${down.toFixed(1)});
        light=(.95+1.05*fract(own.y*7.3))*exp(-far*.0105)*shown;
      }`,
    fragmentShader:`
      in vec2 at; in float light; in vec3 glow;
      out vec4 color;
      uniform sampler2D worlds;
      void main(){
        // The neighbours behind it light the rim of its glass.
        vec2 p=(fract(at*vec2(${across.toFixed(1)},${down.toFixed(1)}))-.5)*${(wide/RADIUS).toFixed(3)};
        float r=length(p), rim=smoothstep(.80,.99,r)*(1.-smoothstep(1.0,1.03,r));
        color=vec4((texture(worlds,at).rgb+rim*glow*(.4+.6*abs(p.x)))*light,1.);
      }`,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

/** The bronze that holds the rows: slender bars from foot to cap and from belt to belt. */
function lattice(scene, places) {
  const metal = farBronze(), bar = new T.CylinderGeometry(.045, .045, APART-2*RADIUS-.1, 8), near = places.filter(([x, y, z]) => Math.abs(x) < 50 && Math.abs(y) < 36 && z > -50), held = new Set(near.map(String));
  const bars = near.flatMap(([x, y, z]) => [[x+APART, y], [x, y+APART]].filter(end => held.has(String([...end, z]))).map(([u, v]) => ({ at:[(x+u)/2, (y+v)/2, z], flat:v === y })));
  const belt = new T.TorusGeometry(RADIUS+.07, .042, 4, 36).rotateX(Math.PI/2);
  const beams = copies(scene, bar, metal, bars.length, (pose, i) => {
    pose.position.set(...bars[i].at);
    pose.rotation.set(0, 0, bars[i].flat ? Math.PI/2 : 0);
  });
  return { bars:beams, belts:copies(scene, belt, metal, near.length, (pose, i) => pose.position.set(...near[i])) };
}

export async function createSimulation({ renderer }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 16/9, .06, 420);
  scene.background = new T.Color(.0006, .0024, .0040);
  scene.fog = new T.FogExp2(new T.Color(.0006, .0024, .0040), .0105);
  scene.userData.look = { shade:.7, warmth:.6 };
  const places = [];
  for (let z = -13; z <= 9; z++) for (let y = -8; y <= 8; y++) for (let x = -13; x <= 13; x++) if (x || y || z < 0) places.push([x*APART, y*APART, z*APART]);
  // First come those that every computer draws, then the next, and last those at the dark ends of the rows. Among each the nearest
  // are painted first, so that the card need not paint what they hide.
  const rank = ([x, y, z]) => { const far = Math.hypot(x*.62, y, z < 0 ? z*1.1 : z*.45); return far < 47 ? 0 : far < 76 ? 1 : 2; };
  places.sort((a, b) => rank(a)-rank(b) || b[2]-a[2]);
  const upTo = [1, 2, 3].map(next => { const end = places.findIndex(place => rank(place) >= next); return end < 0 ? places.length : end; });
  const others = patterns(), far = store(scene, others.sheet, places), { bars, belts } = lattice(scene, places);
  const ours = createVessel({ seed:0, marked:true });
  const [sun, water] = lights();
  // Ours has its sun low behind the swimmer, so that its wings let the light through.
  sun.position.set(-3.4, 3.6, -3.8);
  sun.color.setRGB(1, .74, .40);
  sun.intensity = 8;
  scene.add(ours.root, sun, water);

  let drawn;
  function setFineness(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    const kinds = [6, 12, 12][fineness];
    others.setSize([200, 280, painted.fine][fineness], kinds);
    far.material.uniforms.kinds.value = kinds;
    far.geometry.instanceCount = upTo[fineness];
  }

  function update({ seconds, progress, fineness = 2 }) {
    // At this moment of its rounds our swimmer turns its open wings to us.
    const time = seconds+223.26;
    setFineness(fineness);
    const [eye, target, lean] = alongPath(path, progress), out = Math.hypot(...eye);
    view(camera, eye, target, lean);
    camera.userData.focus = progress < .3 ? camera.position.distanceTo(ours.swimmer.root.position) : camera.position.length();
    camera.userData.aperture = 1.1-.5*ease(.16, .34, progress);
    // Nothing betrays the glass before we pass through it.
    ours.shell.visible = out > RADIUS;
    // As long as we are inside, the glass hides all the others.
    const shown = far.material.uniforms.shown.value = ease(.13, .34, progress);
    far.visible = bars.visible = shown > 0;
    belts.visible = shown > 0 && fineness > 0;
    if (shown > 0) others.paint(renderer, time);
    // In ours it is late in the afternoon.
    setHour(ourHour);
    ours.swimmer.draw(out > 8 ? Math.min(1, fineness) : fineness);
    ours.swim(time);
    const nod = ease(0, .34, progress);
    ours.swimmer.root.position.lerp(new T.Vector3(.1, .22, -.1), 1-nod*.6);
  }
  return { scene, camera, update, dispose() { others.sheet.dispose(); } };
}

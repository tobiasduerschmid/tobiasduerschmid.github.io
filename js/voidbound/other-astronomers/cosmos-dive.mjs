// The last way of the particle: down through the green sea, past the lights of the city, through the rock, and between the lines of the
// great telescope into one of its glass eyes. The places are those of the dive in detector-path.mjs, in metres.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { NET, crewLamp } from './detector-light.mjs';
import { createArray } from './detector-array.mjs';
import { recordingMirror } from './recording-mirror.mjs';
import { halos, snowfall } from './detector-water.mjs';
import { wholeScreen } from './cosmos-fog.mjs';
import { curve } from './cosmos-path.mjs';
import { ease, sequence } from './sea.mjs';

/** About there, on a line beside the knot, hangs the eye that catches it. */
const wanted = new T.Vector3(7*2*Math.sqrt(3)/2, NET.height-3.4-3.3*4, 7*(3+2/2));
/** All moments are seconds since the beginning of the shot. At this one we go through the surface. */
export const surface = 14.75;
const moments = { in:17.02, lamp:17.21 };
const height = curve([surface-.1, surface, 15.1, 15.45, 15.75, 16, 16.25, 16.5, 16.75, 17.05, 17.6, 19.7], [44, 38, 27, 6, -20, -78, -262, -326, -342.3, -345.85, -346.32, -346.36]);
const beside = curve([surface, 16.3, 16.8, 17.3, 19.7], [.9, .9, .95, .98, .84]);

/** Where the sun stands over the water: before us and to the left, late in the afternoon. */
const sunWay = new T.Vector3(-.46, .62, -.64).normalize();

const sea = `
  in vec2 at;
  out vec4 color;
  uniform vec2 lens;
  uniform mat3 toWorld;
  uniform vec3 sun;
  uniform float high, seconds, clears;
  float hash(float n){return fract(sin(n*91.7)*43758.5453);}
  float smooth_(float x){float i=floor(x),f=x-i;return mix(hash(i),hash(i+1.),f*f*(3.-2.*f));}
  void main(){
    vec3 way=normalize(toWorld*vec3((at*2.-1.)*lens,-1.));
    float deep=max(0.,38.-high);
    // Rust takes the blue, water takes the red: what is left is jade, and then nothing.
    vec3 light=exp(-deep*vec3(.050,.026,.029)), jade=vec3(.034,.270,.275)*light;
    float up=way.y*.5+.5, near=dot(way,sun);
    vec3 c=mix(vec3(.0014,.0115,.0215)+jade*.05,jade,pow(up,2.4));
    // The sun is a broken bright place in the surface, gold near us and green from deep down.
    vec3 gold=vec3(2.6,1.45,.46)*exp(-deep*vec3(.034,.040,.075));
    float wander=smooth_(near*60.+seconds)*.3+.85;
    c+=gold*(pow(max(0.,near),90.)*3.2*wander+pow(max(0.,near),9.)*.42);
    // Its beams all run away from it, each through a gap between two waves.
    vec3 one=normalize(cross(sun,vec3(0.,1.,0.))), two=cross(sun,one), side=normalize(way-sun*near);
    float a=atan(dot(side,one),dot(side,two)), wide=sqrt(max(0.,1.-near*near));
    float beams=smooth_(a*9.+seconds*.16)*(.35+.65*smooth_(a*23.-seconds*.21+40.))*(.4+.6*smooth_(a*3.1+7.))*(.7+.6*smooth_(wide*9.+a*4.));
    c+=(gold*.55+jade*1.2)*beams*sqrt(beams)*2.5*smoothstep(.03,.30,wide)*exp(-wide*2.3)*step(0.,38.-high);
    // Just under the surface there is only light. It takes a moment until one sees into the depth.
    color=vec4(mix(vec3(.034,.185,.155),c,clears),1.);
  }`;

/** A school of small silver fish. It opens a gate for us, though nobody has touched it. */
function school(count = 950) {
  const body = new T.OctahedronGeometry(1, 2), at = body.attributes.position, random = sequence(61);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), taper = Math.sqrt(Math.max(0, 1-x*x)), fin = x < -.72 ? (-.72-x)*2.4 : 0;
    at.setXYZ(i, x*.082, at.getY(i)*.024*(.5+.5*taper)+Math.sign(at.getY(i))*fin*.034, at.getZ(i)*.010);
  }
  body.computeVertexNormals();
  const fish = new T.InstancedMesh(body, new T.MeshBasicMaterial(), count), own = Array.from({ length:count }, () => [random()*Math.PI*2, random(), random(), random()]), pose = new T.Object3D(), tint = new T.Color(), way = new T.Vector3();
  fish.frustumCulled = false;
  return {
    fish,
    /** THROUGH is the height at which we fall, IN the place where our way crosses the school. */
    swim(seconds, through, middle) {
      const near = Math.exp(-(((through-middle.y)/11)**2));
      own.slice(0, fish.count).forEach(([turn, far, high, size], i) => {
        const a = turn+seconds*(.34+.10*size), r = (1.4+5.4*Math.sqrt(far))*(1+.10*Math.sin(seconds*1.3+turn*5))+1.9*near*(1-far*.6), y = middle.y+(high-.5)*4.6+.4*Math.sin(a*2+far*5);
        pose.position.set(middle.x+Math.cos(a)*r, y, middle.z+Math.sin(a)*r);
        pose.rotation.set(0, -a-Math.PI/2, .16*Math.sin(seconds*9+turn*9)+.2*near, 'YXZ');
        pose.scale.setScalar(.75+.6*size);
        pose.updateMatrix();
        fish.setMatrixAt(i, pose.matrix);
        // A scale is a mirror: a fish flashes gold when its side stands right, and is dark against the light otherwise.
        way.set(Math.cos(a+.25*Math.sin(seconds*2+turn*7)), .25, Math.sin(a));
        const flash = Math.max(0, way.dot(sunWay))**5;
        fish.setColorAt(i, tint.setRGB(.012+1.9*flash, .060+1.25*flash, .055+.55*flash));
      });
      fish.instanceMatrix.needsUpdate = fish.instanceColor.needsUpdate = true;
    },
  };
}

function city() {
  const random = sequence(88), lamps = [], places = [];
  for (let tower = 0; tower < 30; tower++) {
    const turn = tower*2.39996, far = 13+58*Math.sqrt((tower+.5)/30), x = wanted.x+Math.cos(turn)*far, z = wanted.z+Math.sin(turn)*far, tall = 10+26*random();
    places.push([x, z, tall]);
    for (let y = -25; y < -25+tall; y += 2.6) for (let k = 0; k < 2; k++) {
      const a = 6.283*random(), r = 1.6+.8*random();
      lamps.push({ at:[x+r*Math.cos(a), y+random(), z+r*Math.sin(a)], size:1.5+1.6*random(), strength:1.2+2.4*random() });
    }
  }
  // The towers themselves: round storeys, one over the other, dark against the light.
  const storeys = [];
  for (let y = 0; y <= 40; y++) { const k = y%4; storeys.push(new T.Vector2(1.35+.16*Math.sin(Math.PI*(k+.5)/4)-.020*y, y*.72)); }
  const towers = new T.InstancedMesh(new T.LatheGeometry([...storeys, new T.Vector2(.02, 31)], 20), new T.ShaderMaterial({
    glslVersion:T.GLSL3, transparent:true,
    vertexShader:'out vec3 at, n; void main(){ vec4 w=instanceMatrix*vec4(position,1.); at=w.xyz; n=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader:`in vec3 at, n; out vec4 color; uniform vec3 sun;
      void main(){
        float far=length(at-cameraPosition);
        vec3 stone=vec3(.005,.016,.015)+vec3(.10,.085,.045)*step(.99,n.y)+vec3(.42,.27,.10)*pow(max(0.,dot(normalize(n),sun)),2.)*smoothstep(-34.,8.,at.y)*.5;
        // The farther away it is, the more there is only water to see.
        // As the particle enters the rock, let the last reflected sunlight
        // die away before the camera crosses the seabed at y = -27.
        float visible=smoothstep(-26.5,6.,cameraPosition.y);
        color=vec4(stone,visible*exp(-far*.030));
      }`,
    uniforms:{ sun:{value:sunWay} },
  }), places.length), pose = new T.Object3D();
  // The farthest first, for one sees through them a little.
  places.sort((a, b) => Math.hypot(b[0]-wanted.x, b[1]-wanted.z)-Math.hypot(a[0]-wanted.x, a[1]-wanted.z));
  places.forEach(([x, z, tall], i) => { pose.position.set(x, -27, z); pose.scale.set(1.1, (tall+3)/31, 1.1); pose.updateMatrix(); towers.setMatrixAt(i, pose.matrix); });
  towers.frustumCulled = false;
  const town = new T.Group();
  const floor = new T.InstancedMesh(new T.CircleGeometry(190, 48).rotateX(-Math.PI/2).translate(0, -27, 0), towers.material, 1);
  floor.frustumCulled = false;
  floor.renderOrder = -3; towers.renderOrder = -2;
  town.add(floor, towers, halos(lamps));
  return town;
}

/** The particle itself, on its whole way. */
export const createTraveller = () => spark([1, .93, .80]);

/** A round soft light that always turns to the camera. */
function spark(colour) {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion:T.GLSL3, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    uniforms:{ colour:{value:new T.Color(...colour)}, power:{value:0}, size:{value:.1} },
    vertexShader:'out vec2 q; uniform float size; void main(){ q=position.xy; vec4 v=viewMatrix*vec4(modelMatrix[3].xyz,1.); v.xy+=q*size; gl_Position=projectionMatrix*v; }',
    fragmentShader:'in vec2 q; out vec4 color; uniform vec3 colour; uniform float power; void main(){ float r=length(q), e=max(0.,1.-r); color=vec4(colour*power*e*e*(.012/(r*r+.012)+.10*e),0.); }',
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

/** The eye of the telescope that will catch the particle: the one nearest to WANTED whose lamp is still dark, and where that lamp sits on its seam. */
function sleepingEye(root, wanted) {
  let eyes;
  root.traverse(({ geometry }) => { const all = geometry?.getAttribute('place'); if (all && all.count > (eyes?.count ?? 0)) eyes = all; });
  let nearest = Infinity, turn = 0;
  const at = new T.Vector3(), found = new T.Vector3();
  for (let i = 0; i < eyes.count; i++) {
    const own = eyes.getW(i), far = at.fromBufferAttribute(eyes, i).distanceTo(wanted);
    if (own*17%1 < .9 && far < nearest) { nearest = far; turn = own; found.copy(at); }
  }
  const a = turn*43.9823-.52;
  return { caught:found, seat:new T.Vector3(Math.cos(a), .1, Math.sin(a)).multiplyScalar(.238).add(found) };
}

export async function createDive(renderer, rest = async () => {}) {
  const operator = await recordingMirror(renderer, { close:true });
  const root = new T.Group(), array = await createArray(rest, operator), snow = snowfall({ count:2600 }), town = city();
  const uniforms = { lens:{value:new T.Vector2()}, toWorld:{value:new T.Matrix3()}, high:{value:0}, seconds:{value:0}, clears:{value:1}, sun:{value:sunWay} };
  const water = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion:T.GLSL3, uniforms, vertexShader:wholeScreen, fragmentShader:sea, depthTest:false, depthWrite:false }));
  water.frustumCulled = false;
  water.renderOrder = -50;
  const flash = spark([.62, .86, 1.25]), lamp = spark([1, .50, .145]), traveller = createTraveller();
  const bulb = new T.Mesh(new T.SphereGeometry(.0135, 24, 16), new T.MeshBasicMaterial({ color:0 }));
  const { caught, seat } = sleepingEye(array.root, wanted), sunk = caught.y-wanted.y;
  // This eye looks back along a different line from the first close-up.
  // Capture its own surroundings before adding the particle and flash.
  if (renderer) {
    const deep = new T.Scene();
    deep.background = new T.Color(.0008, .0055, .0205);
    deep.add(array.root);
    array.work(moments.in-1.6);
    await array.mirror(renderer,deep,rest,caught);
  }
  flash.position.copy(caught);
  lamp.position.copy(seat); bulb.position.copy(seat);
  flash.renderOrder = 2;
  const shoal = school(), gate = new T.Vector3(caught.x-2.6, 19, caught.z-8.5);
  root.add(water, shoal.fish, town, array.root, snow.mesh, flash, lamp, traveller, bulb);

  /** Sets the camera and everything below the surface for a second of the shot. Returns how much light the lamp gives. */
  function update(camera, time) {
    const y = height(time)+sunk*ease(16.2, 16.7, time), out = beside(time), late = ease(16.3, 17.2, time);
    camera.position.set(caught.x+.36*out, y, caught.z+out*1.02);
    // At first we look ahead into the light, then the depth draws our look down, and at the end it rests on the eye.
    const down = ease(15.05, 16.05, time);
    if (time < 16.05) {
      camera.rotation.set(T.MathUtils.lerp(-.12, -Math.PI/2, down), T.MathUtils.lerp(.34, 0, down), 0, 'YXZ');
      camera.updateMatrixWorld();
    }
    camera.up.set(0, late, -1+late).normalize();
    if (time >= 16.05) camera.lookAt(caught.x-.44*late+.36*out*(1-late), Math.min(y-1e-3, caught.y+.02) , caught.z);
    camera.updateMatrixWorld();
    uniforms.high.value = y;
    uniforms.seconds.value = time;
    uniforms.clears.value = ease(surface-.03, surface+.34, time);
    uniforms.toWorld.value.setFromMatrix4(camera.matrixWorld);
    uniforms.lens.value.set(1/camera.projectionMatrix.elements[0], 1/camera.projectionMatrix.elements[5]);
    town.visible = y > -26.5 && time > surface+.2 && y < 38;
    shoal.fish.visible = y > -14;
    if (shoal.fish.visible) shoal.swim(time, y, gate);
    array.root.visible = snow.mesh.visible = y < -40;
    const speed = (height(time+.02)-height(time-.02))/.04;
    if (array.root.visible) {
      // At these seconds of its work the broad beams of the knot pass far from our eye, which is dark until its own lamp comes on.
      array.work(time-1.6);
      array.observe(camera,time,caught,Math.abs(speed));
    }
    snow.fall(time, new T.Vector3(0, speed, 0).clampLength(0, 60));
    // It never slows down. While we stay behind, it goes on into the glass.
    const last = ease(16.55, moments.in, time), ahead = new T.Vector3(0, 0, -2.2).applyMatrix4(camera.matrixWorld);
    traveller.position.lerpVectors(ahead, caught, last);
    traveller.visible = time < moments.in;
    traveller.material.uniforms.size.value = .055;
    traveller.material.uniforms.power.value = 1.6;
    const since = time-moments.in, burst = since < 0 ? 0 : Math.exp(-since*9)*ease(0, .03, since);
    flash.visible = burst > .002;
    flash.material.uniforms.size.value = .34;
    flash.material.uniforms.power.value = 18*burst;
    const on = ease(moments.lamp, moments.lamp+.22, time);
    lamp.material.uniforms.size.value = .30;
    lamp.material.uniforms.power.value = 1.0*on;
    bulb.material.color.setRGB(.02+6*on, .015+2.5*on, .01+.62*on);
    return on;
  }
  /** The lamp shines on everything near it. The telescope belongs to other scenes too, so it is only lit while this one is drawn. */
  const shine = on => { on > 0 ? crewLamp.value.set(seat.x+.02, seat.y+.03, seat.z+.10, .32*on) : crewLamp.value.set(0, 1e4, 0, 0); };
  /** How many of the fish and flakes are drawn: 2 all, 0 a few. */
  function setFineness(fineness) {
    shoal.fish.count = [320, 600, 950][fineness];
    snow.mesh.geometry.instanceCount = [700, 1500, 2600][fineness];
    array.refine(fineness);
  }
  return { root, update, shine, setFineness, dispose() { operator.dispose(); array.dispose(); } };
}

// The last way of the particle: down through the green sea, past the lights of the city, through the rock, and between the lines of the
// great telescope into one of its glass eyes. The places are those of the dive in detector-path.mjs, in metres.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';
import { NET, crewLamp } from './detector-light.mjs';
import { createArray } from './detector-array.mjs';
import { recordingMirror } from './recording-mirror.mjs';
import { revisit } from './cosmos-return.mjs';
import { snowfall } from './detector-water.mjs';
import { wholeScreen } from './cosmos-fog.mjs';
import { curve } from './cosmos-path.mjs';
import { ease, sequence } from './sea.mjs';

/** About there, on a line beside the knot, hangs the eye that catches it. */
const wanted = new T.Vector3(7*2*Math.sqrt(3)/2, NET.height-3.4-3.3*4, 7*(3+2/2));
/** All moments are seconds since the beginning of the shot. At this one we go through the surface. */
export const surface = 14.75;
const moments = { in:17.02, lamp:17.21 };
const crossing = curve([surface-.1, surface, 15.1, 15.45, 15.75, 16, 16.25, 16.5, 16.75, 17.05, 17.6, 19.7], [44, 38, 27, 6, -23, -98, -253, -322, -342.3, -345.85, -346.32, -346.36]);
// During the speed ramp, average positions over a symmetric interval.
// A centred kernel preserves constant motion, has no lag and can be sought
// in either direction. Return to the original path before the eye fills
// the lens so its registration and the contact instant stay exact.
function height(t) {
  const width = .072*ease(14.74,15.54,t)*(1-ease(16.31,16.83,t));
  if (width===0) return crossing(t);
  return (crossing(t-2*width)+4*crossing(t-width)+6*crossing(t)+4*crossing(t+width)+crossing(t+2*width))/16;
}

// Ease into a long, nearly constant angular velocity and ease out again.
// This lets the eye follow the roofs when the view is turning fastest.
function tilt(t) {
  const progress = T.MathUtils.clamp((t-14.74)/(16.05-14.74),0,1);
  const edge = .275, p = Math.min(progress,1-progress);
  const u = Math.min(1,p/edge);
  const turn = (p<edge ? edge*u*u*u*(1-.5*u) : p-.5*edge)/(1-edge);
  return progress<.5 ? turn : 1-turn;
}
const beside = curve([surface, 16.3, 16.8, 17.3, 19.7], [.9, .9, .95, .98, .84]);

/** Where the sun stands over the water: before us and to the left, late in the afternoon. */
const sunWay = new T.Vector3(-.46, .62, -.64).normalize();

const waterColour = `
  uniform vec3 sun;
  uniform float high, seconds, clears;
  float hash(float n){return fract(sin(n*91.7)*43758.5453);}
  float smooth_(float x){float i=floor(x),f=x-i;return mix(hash(i),hash(i+1.),f*f*(3.-2.*f));}
  vec3 waterColour(vec3 way){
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
    ${engrave(`
    float narrow=smooth_(a*111.+wide*9.-seconds*1.2)-.5;
    float current=smooth_(a*59.+wide*5.+seconds*.46)-.5;
    beams*=1.+(.28*narrow+.36*current)*(1.-smoothstep(.003,.01,fwidth(a)));
    `)}
    c+=(gold*.55+jade*1.2)*beams*sqrt(beams)*2.5*smoothstep(.03,.30,wide)*exp(-wide*2.3)*smoothstep(-6.,1.,38.-high);
    // Just under the surface there is only light. It takes a moment until one sees into the depth.
    return mix(vec3(.034,.185,.155),c,clears);
  }`;

const sea = `
  in vec2 at;
  out vec4 color;
  uniform vec2 lens;
  uniform mat3 toWorld;
  ${waterColour}
  void main(){
    vec3 way=normalize(toWorld*vec3((at*2.-1.)*lens,-1.));
    color=vec4(waterColour(way),1.);
  }`;

/** A school of small silver fish. It opens a gate for us, though nobody has touched it. */
function school(count = 950) {
  const body = new T.OctahedronGeometry(1, opticsSize(2,8)), at = body.attributes.position, random = sequence(61);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), taper = Math.sqrt(Math.max(0, 1-x*x)), fin = x < -.72 ? (-.72-x)*2.4 : 0;
    at.setXYZ(i, x*.082, at.getY(i)*.024*(.5+.5*taper)+Math.sign(at.getY(i))*fin*.034, at.getZ(i)*.010);
    if (film.ultra) {
      // A narrow caudal peduncle widens again at the tail fin. Draw the
      // two lobes without splitting the shared vertices across the keel.
      const y=at.getY(i), z=at.getZ(i), neck=1-.61*Math.exp(-((x+.67)**2)*35);
      at.setXYZ(i,x*.082+.009*fin*Math.exp(-y*y*14000),y*neck,z*neck*(1-fin*.42));
    }
  }
  body.computeVertexNormals();
  const fish = new T.InstancedMesh(body, new T.MeshBasicMaterial(), count), own = Array.from({ length:count }, () => [random()*Math.PI*2, random(), random(), random()]), pose = new T.Object3D(), tint = new T.Color(), way = new T.Vector3();
  const beat={value:0};
  if (film.ultra) fish.material.onBeforeCompile = shader => {
    shader.uniforms.beat=beat;
    const rest='varying vec3 flank;\n';
    shader.vertexShader=rest+'uniform float beat;\n'+shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      flank=position/vec3(.082,.024,.010);
      float own=float(gl_InstanceID)*2.4;
      transformed.z+=.012*pow(1.-smoothstep(-1.,.5,flank.x),2.)*sin(beat+own-3.1*flank.x);`);
    shader.fragmentShader=rest+shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float band=exp(-37.*pow(abs(flank.y-.04),2.));
      float eye=length((flank.xy-vec2(.59,.19))*vec2(3.4,1.));
      diffuseColor.rgb*=vec3(.74,.84,.97)+vec3(.16,.25,.28)*band+.32*(1.-flank.y);
      diffuseColor.rgb*=.18+.82*smoothstep(.04,.12+fwidth(eye),eye);`);
  };
  fish.frustumCulled = false;
  return {
    fish,
    /** THROUGH is the height at which we fall, IN the place where our way crosses the school. */
    swim(seconds, through, middle) {
      beat.value=seconds*21;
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

/** The eye of the telescope that will catch the particle: the one nearest to WANTED whose lamp is still dark, and where that lamp sits on its seam. */
function sleepingEye(eyes, wanted) {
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
  const root = new T.Group(), array = await createArray(rest, operator), snow = snowfall({ count:2600 });
  const uniforms = { lens:{value:new T.Vector2()}, toWorld:{value:new T.Matrix3()}, high:{value:0}, seconds:{value:0}, clears:{value:1}, sun:{value:sunWay} };
  const water = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion:T.GLSL3, uniforms, vertexShader:wholeScreen, fragmentShader:sea, depthTest:false, depthWrite:false }));
  water.frustumCulled = false;
  water.renderOrder = -50;
  const { caught, seat } = sleepingEye(array.eyes, wanted), sunk = caught.y-wanted.y;
  const towns = await revisit(caught,uniforms,waterColour,rest);
  const view = new T.PerspectiveCamera();
  aim(view,moments.in);
  const normal = view.position.clone().sub(caught).normalize();
  const contact = { point:caught.clone().addScaledVector(normal,.212), time:moments.in };
  // During the steep drop the whole array comes into view within a second.
  await array.plan(aim, 16.3, 17.2, .025);
  await array.plan(aim, 17.2, 19.7, .25);
  // This eye looks back along a different line from the first close-up.
  // Capture its own surroundings before adding the particle and flash.
  if (renderer) {
    const deep = new T.Scene();
    deep.background = new T.Color(.0008, .0055, .0205);
    deep.add(array.root);
    array.work(moments.in-1.6);
    await array.mirror(renderer,deep,rest,caught);
  }
  const shoal = school(), gate = new T.Vector3(caught.x-2.6, 19, caught.z-8.5);
  root.add(water, shoal.fish, towns.root, array.root, snow.mesh);

  function aim(camera, time) {
    const y = height(time)+sunk*ease(16.2, 16.7, time), out = beside(time), late = ease(16.3, 17.2, time);
    camera.position.set(caught.x+.36*out, y, caught.z+out*1.02);
    // At first we look ahead into the light, then the depth draws our look down, and at the end it rests on the eye.
    const down = tilt(time);
    if (time < 16.05) {
      camera.rotation.set(T.MathUtils.lerp(-.12, -Math.PI/2, down), T.MathUtils.lerp(.34, 0, down), 0, 'YXZ');
      camera.updateMatrixWorld();
    }
    camera.up.set(0, late, -1+late).normalize();
    if (time >= 16.05) camera.lookAt(caught.x-.44*late+.36*out*(1-late), Math.min(y-1e-3, caught.y+.02) , caught.z);
    camera.updateMatrixWorld();
    return y;
  }

  /** Sets the camera and everything below the surface for a second of the shot. Returns how much light the lamp gives. */
  function update(camera, time) {
    const y = aim(camera,time);
    uniforms.high.value = y;
    uniforms.seconds.value = time;
    uniforms.clears.value = ease(surface-.31, surface+.37, time);
    uniforms.toWorld.value.setFromMatrix4(camera.matrixWorld);
    uniforms.lens.value.set(1/camera.projectionMatrix.elements[0], 1/camera.projectionMatrix.elements[5]);
    towns.show(y);
    shoal.fish.visible = y > -14;
    if (shoal.fish.visible) shoal.swim(time, y, gate);
    array.root.visible = y < -40;
    snow.mesh.visible = time>surface;
    const speed = (height(time+.02)-height(time-.02))/.04;
    if (array.root.visible) {
      // At these seconds of its work the broad beams of the knot pass far from our eye, which is dark until its own lamp comes on.
      array.work(time-1.6);
      array.observe(camera,time,caught,Math.abs(speed));
    }
    snow.fall(time, new T.Vector3(0, speed, 0).clampLength(0,60),ease(surface,surface+.63,time));
    const on = ease(moments.lamp, moments.lamp+.22, time);
    array.signal(contact.point, time-contact.time, on);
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
  return { root, update, shine, setFineness, contact, dispose() { operator.dispose(); array.dispose(); } };
}

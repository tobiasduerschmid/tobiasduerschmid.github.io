// The place under the sea from which the vessels leave: the cradle, the two combs that split the water, the ground, and builders who came to look.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { observatory } from './launch-channel.mjs';
import { cradleLights } from './launch-cradle.mjs';
import { createBubbles } from './launch-bubbles.mjs';
import { heightAt, moments } from './launch-path.mjs';
import { channelFloor } from './launch-seabed.mjs';
import { metropolis } from './launch-metropolis.mjs';
import { launchYard } from './launch-yard.mjs';
import { bronze, rock } from './materials.mjs';
import { distantLantern } from './reef-lantern.mjs';
import { play } from './builder-acting.mjs';
import { headOf } from './builder-face.mjs';
import { createSwimmer, signal } from './swimmer.mjs';
import { grownBronze } from './vessel-metal.mjs';

/** The combs stand to the left and to the right of the foot as the lens sees it. */
const across = -27*Math.PI/180, angles = [Math.PI + across + .16, across - .1];
const middle = -90;

// Spectators keep to the observatory, the second bridge and harbour
// railings. The remote cradle and its power station operate unattended.
const lookers = [
  { at:[-49,77,224], tilt:.25 }, { at:[-45,71,206], tilt:-.35 },
  { at:[-43,74,200], tilt:.2 }, { at:[-47,68,193], tilt:-.3 }, { at:[-31,62,193], tilt:.15 },
  { at:[-38,70,162], tilt:-.2 }, { at:[-31,77,143], tilt:.3 }, { at:[-21,58,135], tilt:.1 },
  { at:[22,60,160], tilt:-.15 }, { at:[21,65,145], tilt:.25 }, { at:[18,54,131], tilt:-.1 },
];

function placed(place, { at, tilt }) {
  const from = new T.Vector3(...at), away = new T.Vector3(from.x, 0, from.z).normalize(), up = new T.Vector3(0, 1, 0).applyAxisAngle(away, tilt).addScaledVector(away, .35);
  up.addScaledVector(away, -up.dot(away)).normalize();
  const nose = up.negate(), side = new T.Vector3().crossVectors(away, nose);
  place.matrix.makeBasis(side, away, nose).setPosition(from);
  place.matrix.decompose(place.position, place.quaternion, place.scale);
}

function crowd(root, fineness) {
  const people = lookers.map((looker, i) => {
    // Only the first two are close enough to need the fine model.
    const one = createSwimmer({ seed:5 + i*3, schoolSize:i < 2 && fineness > 1 ? 0 : 1 }), place = new T.Group();
    if (one.mesh.isInstancedMesh) one.mesh.setMatrixAt(0, new T.Matrix4());
    placed(place, looker);
    one.root.scale.setScalar(1.25);
    place.add(one.root);
    root.add(place);
    return { one, place, home:place.position.clone(), i };
  });
  const ship = new T.Vector3(), [first, second] = people;
  /** T: the clock of the flight. SECONDS since the shot began. HULL: where the middle of the ship is. */
  return (t, seconds, hull) => {
    for (const { one, place, home, i } of people) {
      // Wonder spreads through the spectators in the last moments before release.
      const wave = signal(t, .3 + .31*i, 2, .95, 3.8);
      if (one.mesh.isInstancedMesh) one.say(0, wave.speak, wave.tone);
      one.swim(t, { reach:.2 + .15*Math.sin(i*2.1), energy:.25, look:.85, ...wave });
      place.position.set(home.x + .44*Math.sin(t*.39+i), home.y + .25*Math.sin(t*.6+i*1.7), home.z);
    }
    ship.copy(hull);
    play('launch', 'first', first.one, seconds, { ship, other:headOf(second.one) });
    play('launch', 'second', second.one, seconds, { ship });
  };
}

/** Plates under current: they glow at their upper edges, where the gas comes off, and unevenly, as they grew. */
function glimmering(material) {
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'plates of the launch';
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      { float high=clamp((vWet.y+157.)/9.5,0.,1.); totalEmissiveRadiance*=(.025+pow(high,5.))*(.15+1.5*stuffWhat.b*stuffWhat.b)*(.5+stuffWide); }
      #include <lights_physical_fragment>`);
  };
  return material;
}

/** The ground is lost in the haze before it ends. */
function dissolving(material) {
  const before = material.onBeforeCompile;
  material.transparent = true;
  material.customProgramCacheKey = () => 'ground of the launch';
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      gl_FragColor.a=1.-smoothstep(45.,150.,length(vWet.xz));`);
  };
  return material;
}

/** Dawn comes in through gaps between the long waves. Each shaft follows the
 * direction of the sun in the water. Depth testing lets a rib interrupt it. */
function dawn(sun, port) {
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  geometry.instanceCount = 40;
  const galleries = port.localToWorld(new T.Vector3(-23,77,172));
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide, forceSinglePass:true,
    uniforms:{ harbour:{ value:galleries }, toSun:{ value:new T.Vector3() }, seconds:{ value:0 } },
    vertexShader:`
      uniform vec3 toSun, harbour; uniform float seconds;
      varying vec3 path; varying float across, power;
      void main(){
        float i=float(gl_InstanceID), a=fract(i*.618034), b=fract(i*.414214+.31);
        vec3 side=normalize(cross(toSun,vec3(0.,1.,0.)));
        bool town=i>=24.;
        vec3 centre=town?harbour:vec3(0.,-90.,0.);
        vec3 base=centre+side*(116.*a-58.)+vec3(0.,52.*b-26.,0.);
        base+=side*1.6*sin(.4*seconds+17.*i);
        vec3 axis=normalize(cross(toSun,cameraPosition-base));
        across=2.*position.x;
        vec3 here=base-toSun*((base.y+165.*uv.y)/toSun.y)+axis*across*(4.+8.*b);
        path=here-cameraPosition;
        power=(town?.58:1.)*(.68+.32*sin(seconds*.63+23.*i));
        gl_Position=projectionMatrix*viewMatrix*vec4(here,1.);
      }`,
    fragmentShader:`
      varying vec3 path; varying float across, power;
      uniform float seconds;
      void main(){
        float far=length(path), depth=-cameraPosition.y-path.y;
        float veil=(1.-across*across)*smoothstep(0.,30.,depth)*(1.-smoothstep(65.,165.,depth));
        float beam=power*veil*veil*smoothstep(15.,50.,far)*exp(-.007*far);
        // Narrow caustic cores split the broad shafts at dawn. They share
        // the motion of the wave above, disappearing into blue at depth.
        // The finite angular size of the star softens the cores with depth.
        // Small eddies in the suspended silt break up the long, even streaks.
        vec3 p=cameraPosition+path;
        float silt=.78+.13*sin(dot(p,vec3(.12,.19,.21))+.37*seconds)
                      +.09*sin(dot(p,vec3(.29,-.36,.17))-.64*seconds);
        float crest=across+.21*sin(6.*power), width=1.+.00015*depth*depth;
        float focus=(exp(-64.*crest*crest/width)+.42*exp(-142.*(crest-.31)*(crest-.31)/width))*inversesqrt(width);
        vec3 tint=mix(vec3(.094,.054,.016),vec3(.008,.043,.104),smoothstep(30.,112.,depth));
        gl_FragColor=vec4(tint*beam*silt*(.82+1.6*focus),1.);
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, update(t, fineness) {
    mesh.visible = fineness > 0;
    material.uniforms.toSun.value.copy(sun.position).sub(sun.target.position).normalize();
    material.uniforms.seconds.value = t;
  } };
}

export async function createDeep({ axis, lampLight, lampEnds, tanks, sun, fineness }) {
  const shapes = await model('launch-cradle'), root = new T.Group(), standing = new T.Group(), metal = grownBronze({ axis, lampLight, lampEnds }, { silt:.25 });
  // The current in the plates makes them glimmer, so that one sees where the gas comes from.
  const charged = glimmering(grownBronze({ axis, lampLight, lampEnds }, { silt:.1, emissive:0xff9b26, emissiveIntensity:1.08 }));
  standing.position.y = middle;
  root.add(standing);
  const turn = new T.Matrix4(), many = (shape, count, first = 0) => {
    const mesh = new T.InstancedMesh(shape, metal, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, turn.makeRotationY(first - i*2*Math.PI/count));
    mesh.renderOrder = -2;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  };
  const fine = many(shapes.frame, shapes.about.ribs), light = many(shapes.light, shapes.about.ribs);
  standing.add(fine, light, many(shapes.legs, 6));
  for (const angle of angles) for (const [name, material] of [['comb', metal], ['plates', charged]]) {
    const mesh = new T.Mesh(shapes[name], material);
    mesh.rotation.y = -angle;
    mesh.renderOrder = -2;
    mesh.receiveShadow = true;
    mesh.castShadow = fineness > 1;
    standing.add(mesh);
  }
  const ground = new T.Mesh(shapes.ground, dissolving(rock({ silt:.9, color:0x6f7a78 })));
  ground.renderOrder = -2;
  ground.receiveShadow = true;
  // It lies nearly in the dark: small computers leave it out.
  ground.visible = fineness > 1;
  const yard = launchYard(shapes.about, bronze({ silt:.08, wear:1.35, scale:2.6 }), middle);
  const [lantern, traffic, floor] = await Promise.all([distantLantern(),metropolis(yard.root),channelFloor()]);
  yard.root.add(floor);
  lantern.position.fromArray(observatory);
  lantern.rotation.y = .57;
  yard.port.add(lantern);
  standing.add(ground, yard.root);
  const live = crowd(yard.port, fineness), bubbles = createBubbles({ comb:shapes.about.comb, angles, intakes:[tanks[0] + 5, tanks[1] + 3], free:moments.free, rise:moments.nose - moments.free, axis, lampLight, sun });
  const rays = dawn(sun, yard.port), illuminate = cradleLights(standing, shapes.about.ribs);
  root.add(bubbles.root, rays.mesh);
  const window = lantern.localToWorld(new T.Vector3(0,0,6.6));
  return { root, window, update(t, fineness, seconds, hull) {
    rays.update(t, fineness);
    charged.emissiveIntensity = 1.45 + 1.03*T.MathUtils.smoothstep(t,1.2,moments.free);
    illuminate(t);
    yard.track(heightAt(t)-middle, t);
    traffic(t);
    fine.visible = fineness > 1;
    light.visible = !fine.visible;
    live(t, seconds, hull);
    bubbles.update(t, fineness);
  } };
}

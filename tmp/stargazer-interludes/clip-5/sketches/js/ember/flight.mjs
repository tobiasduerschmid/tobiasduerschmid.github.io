// The high orbits in front of the star. These sails turn their unlit backs
// to the camera. The foils catch light from their neighbours as the
// constellations come apart, while their booms cut across the stellar disc.
import * as T from '/three/three.module.js';
import {lots} from '../draft-kit.mjs';
import {fade,pulse} from '../film-architect-camera.mjs';
import {exteriorClock} from './fleet-clock.mjs';
import {vec,tau} from '../film-forms.mjs';
import {scatter} from './scatter.mjs';
import {behindGlass} from './listener-hull.mjs';
import {lifeAboard} from './life-aboard.mjs';
import {glassPassage,passageTime} from './glass-passage.mjs';
import {coatFoil,finishSpars} from './listener-foil.mjs';

function sunlight(scene,star,radius) {
  // Integrate the innermost diffraction halo in angular coordinates. The
  // angular size of the disc is recalculated as the camera approaches it.
  const bearing = {value:vec()}, extent = {value:.3}, energy = {value:1};
  const glow = new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
    transparent:true, side:T.BackSide, blending:T.AdditiveBlending, depthWrite:false,
    uniforms:{bearing,extent,energy},
    vertexShader:`
      varying vec3 way;
      void main() {
        way = position;
        gl_Position = projectionMatrix * vec4(435000.*(mat3(viewMatrix)*position),1.);
      }`,
    fragmentShader:`
      uniform vec3 bearing;
      uniform float extent, energy;
      varying vec3 way;
      void main() {
        vec3 v = normalize(way);
        float d = length(bearing-v)/extent;
        float outside = max(.0,d-.3);
        float amber = .088*exp(-2.34*outside) + .024*exp(-.72*outside);
        float skin = .016*exp(-6.2*abs(d-.95));
        vec3 light = vec3(1.,.373,.073)*amber + vec3(1.,.422,.081)*skin;
        gl_FragColor = vec4(light*energy,1.);
      }`
  }));
  glow.name = 'Scattered starlight';
  glow.frustumCulled = false;
  glow.renderOrder = -96;
  scene.add(glow);
  return (camera,t) => {
    const direction = bearing.value.copy(star).sub(camera.position);
    extent.value = 2*Math.sin(.5*Math.asin(radius/direction.length()));
    direction.normalize();
    energy.value = (.42+1.51*pulse(326.37,327.86,328.11,330.34,t)
      +.51*pulse(328.31,331.55,332.42,335.93,t)) * (1-fade(335.92,337.41,t));
    glow.visible = energy.value > .001;
  };
}

function nearFleet(scene,source,sun,radius) {
  const random = lots(64225);
  const up = vec(0,1,0), axis = vec(19600,9630,712).sub(sun).normalize();
  const east = vec(0,0,1).cross(axis).normalize(), north = axis.clone().cross(east);
  const count = 79;
  const cloth = source.material;
  // Start from the same physical film as the principal sail. Hold back the
  // dark face against the star and keep a narrow specular return at its edge.
  const reverse = new T.ShaderMaterial({
    uniforms:cloth.uniforms, side:T.DoubleSide, vertexShader:cloth.vertexShader,
    fragmentShader:`
      #define main paintFoil
      ${cloth.fragmentShader}
      #undef main
      void main(){
        paintFoil();
        vec3 eye = normalize(cameraPosition-place), incident = normalize(sun-place);
        float dark = smoothstep(.65,.93,-dot(incident,eye));
        vec2 panel = abs(local.xz);
        float edge = abs(panel.x + panel.y - 2152.);
        float thread = min(min(panel.x,panel.y),edge);
        float hem = 1. - smoothstep(.0,5.+.68*fwidth(thread),thread);
        vec3 dim = vec3(.054,.031,.021)+gl_FragColor.rgb*vec3(.041,.034,.018);
        vec3 copper = mix(gl_FragColor.rgb,dim,dark);
        vec3 gold = vec3(1.,.49,.079);
        gl_FragColor = vec4(copper+gold*hem*(.54-.37*dark),1.);
      }`
  });
  const sails = new T.InstancedMesh(source.geometry,reverse,count);
  const hull = scene.getObjectByName('Hull   100%');
  const ships = new T.InstancedMesh(hull.geometry,hull.material,count);
  sails.frustumCulled = ships.frustumCulled = false;
  sails.name = 'Near hemisphere | membranes';
  ships.name = 'Near hemisphere | glass cabins';
  scene.add(sails,ships);
  const paths = Array.from({length:count},(_,i) => {
    // Two flights used to track the open seams for several seconds,
    // making the booms look broken. Turn their entire launch radii.
    const clearance = i===34 || i===68 ? 3.5*Math.PI/180 : 0;
    const azimuth = 2.39996323*i + .28*random() + clearance;
    const latitude = .169 + .986*random();
    const dir = axis.clone().multiplyScalar(Math.cos(latitude))
      .addScaledVector(east,Math.sin(latitude)*Math.cos(azimuth))
      .addScaledVector(north,Math.sin(latitude)*Math.sin(azimuth));
    const turn = new T.Quaternion().setFromUnitVectors(up,dir);
    return {dir,turn,offset:random()*.51-.25,size:.61+.88*random(),velocity:10540+random()*29900,
      roll:tau*random(),rate:.043*(random()-.5)};
  });
  const rot = new T.Quaternion(), roll = new T.Quaternion(), point=vec(), size=vec();
  const matrix = new T.Matrix4();
  return elapsed => {
    ships.visible = sails.visible = elapsed > -1.68;
    for (const [i,p] of paths.entries()) {
      const s = elapsed - p.offset;
      const open = .007 + .993*fade(-1.33,-.03,s);
      const road = Math.max(0,s+.37);
      const d = radius*1.036 + p.velocity*road*(.091+.909*fade(-.32,.65,s));
      point.copy(sun).addScaledVector(p.dir,d);
      rot.copy(p.turn).multiply(roll.setFromAxisAngle(up,p.roll+p.rate*road));
      size.set(p.size*open,p.size,p.size*open);
      matrix.compose(point,rot,size);
      sails.setMatrixAt(i,matrix);
      ships.setMatrixAt(i,matrix);
    }
    sails.instanceMatrix.needsUpdate = ships.instanceMatrix.needsUpdate = true;
  };
}

function glints(scene,source) {
  const sparks = scatter(scene,source.count,'Sun on the deployment spars');
  const pos = vec(), normal = vec(), direction = vec(), corner = vec(), matrix = new T.Matrix4();
  const gilt = new T.Color(1,.60,.162);
  return (camera,t) => {
    const strength = pulse(326.68,327.82,331.55,334.97,t);
    sparks.show(strength>0);
    if (!strength) return;
    for (let i=0; i<source.count; i++) {
      source.getMatrixAt(i,matrix);
      pos.setFromMatrixPosition(matrix);
      normal.setFromMatrixColumn(matrix,1).normalize();
      direction.copy(camera.position).sub(pos).normalize();
      const incidence = Math.abs(normal.dot(direction));
      const gloss = Math.exp(-690*(incidence-.609)**2);
      corner.set(2146,164,0).applyMatrix4(matrix);
      const distance = camera.position.distanceTo(corner);
      const size = Math.min(18600,.046*distance);
      const power = strength*gloss*fade(18000,91000,distance);
      sparks.set(i,corner,size,gilt,.37*power);
    }
  };
}

export async function flight(set) {
  const {scene,camera,update} = set;
  const leader = scene.getObjectByName('Sail   100%');
  const star = leader.material.uniforms.sun.value;
  const radius = star.length()*Math.sin(19.5*Math.PI/180);
  const light = sunlight(scene,star,radius), close = nearFleet(scene,leader,star,radius);
  coatFoil(leader.material);
  coatFoil(scene.getObjectByName('Cold-welded repairs').material);
  finishSpars(scene);
  const swimmers=behindGlass(scene,camera);
  const bays=await lifeAboard(scene,camera);
  const enter = glassPassage(camera), near = camera.near;
  const flash = glints(scene,leader);
  set.update = frame => {
    const t = frame.time, [time] = exteriorClock(t);
    const arrival = frame.view === 'sail' ? frame.from + frame.duration : undefined;
    const path = passageTime(t,arrival);
    camera.near = near + (.08-near)*fade(354.5,355.9,path);
    update({...frame,time}, () => enter(path));
    close(time-327.83);
    swimmers(t,frame.cues.swim ?? arrival);
    bays(t,frame.cues.catch);
    light(camera,t);
    flash(camera,t);
    const look = scene.userData.look;
    look.bloom = .49+.32*pulse(326.96,327.83,328.31,330.17,t)+.17*pulse(343.5,344.66,345.84,348.6,path);
    look.exposure = 1.01-.147*pulse(335,337.69,345,347.4,path);
    look.vibrance = .19;
    look.grain = .46;
  };
  return set;
}

// The builders' home, and the shots that play in it: 'reef', 'spots' and 'window' are one take, 'child' comes back to its end years later.
// 'crowd' is staged in gathering.mjs.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { buildCity } from './city.mjs';
import { shafts } from './detector-water.mjs';
import { createShaft, diveLights, trenchLook } from './detector-dive.mjs';
import { play } from './builder-acting.mjs';
import { eyeDistance, headOf } from './builder-face.mjs';
import { audience, gathering } from './gathering.mjs';
import { fixedInstances } from './field-of-view.mjs';
import { lightWater } from './lighting.mjs';
import { reefGround } from './reef-ground.mjs';
import { reefLife } from './reef-life.mjs';
import { cameraAt, childAt, dayAt, elderAt, handover, opened, starts, wayOf, windowMotion, windowTime, yearsLater } from './reef-journey.mjs';
import { reefLantern, visitorsAtGlass } from './reef-lantern.mjs';
import { recordingMirror } from './recording-mirror.mjs';
import { withMind } from './reef-mind.mjs';
import { reflectionOn } from './reef-reflection.mjs';
import { movingWater } from './reef-road.mjs';
import { patched, shared } from './reef-surface.mjs';
import { formatOf } from './light-fineness.mjs';
import { createSwimmer, signal } from './swimmer.mjs';
import { ease, plankton, sequence } from './sea.mjs';
import { underWater, water } from './water.mjs';

// One scale at both visits keeps the new youngster a measure of how much
// the three-spotted astronomer has grown against the same brass window.
const child = .46, adult = 1.25, HEARTH = 3.2, OPEN_SEA = 6, LOW_SUN = 7;
/** Everybody who has a part of his own. The child and the astronomer are the same being, years apart. */
function family(scene) {
  const cast = {
    child:createSwimmer({ marked:true, seed:0, young:1 }), astronomer:createSwimmer({ marked:true, seed:0 }),
    elder:createSwimmer({ seed:1 }), watcher:createSwimmer({ seed:2 }), little:createSwimmer({ seed:5, young:1 }),
  };
  // The adult wears the same three marks. His light organs have matured beneath them.
  cast.astronomer.mesh.material.defines.MATURE_DISPLAY = 1;
  scene.add(...Object.values(cast).map(one => one.root));
  // Whoever is not placed in a picture is not there.
  function familyAt(time, fineness, shadows) {
    // Shadows that are kept for a while must not show somebody who has swum on.
    for (const [who, { root, mesh, draw }] of Object.entries(cast)) {
      root.visible = false;
      const background = who === 'watcher' || who === 'elder';
      draw(background ? Math.max(0, fineness-1) : fineness);
      mesh.castShadow = shadows;
    }
    return (who, at, turn, size, pose) => {
      const { root, swim } = cast[who];
      root.visible = true;
      root.scale.setScalar(size);
      root.position.set(...at);
      root.quaternion.copy(turn);
      swim(time, pose);
    };
  }
  return { familyAt, cast };
}

/** The one on duty behind the panes. */
const atWork = new T.Quaternion();
function onDuty(move, time) {
  atWork.setFromEuler(new T.Euler(.25, -2.6+.2*Math.sin(time*.17), .1, 'YXZ'));
  move('watcher', [-2.3+.2*Math.sin(time*.21), .35+.12*Math.sin(time*.33), 4.3], atWork, adult, { energy:.22, reach:.8 });
}

/** The shadows of the sun fall where the camera looks. They move in whole steps of their picture, so that their edges stand still. */
function followedBySun(sun, extent) {
  const right = new T.Vector3(), up = new T.Vector3(), towards = new T.Vector3(), middle = new T.Vector3(), sky = new T.Vector3(0,1,0), step = 2*extent/2048;
  const places = { city:new T.Vector3(0,-14,40), lantern:new T.Vector3(-6,-8,6) };
  let drawn;
  // STAYS anchors the shadow map. The sun still moves, even at an anchored view.
  // Preview frames may reuse the map until the centre or sun direction changes appreciably.
  return (camera, stays, thrifty, time) => {
    towards.copy(sun.position).sub(sun.target.position).normalize();
    right.crossVectors(sky, towards).normalize();
    up.crossVectors(towards, right);
    if (stays) middle.copy(places[stays]); else camera.getWorldDirection(middle).multiplyScalar(extent*.72).add(camera.position);
    const wide = thrifty ? step*96 : step, a = Math.round(middle.dot(right)/wide)*wide, b = Math.round(middle.dot(up)/wide)*wide, c = thrifty ? Math.round(middle.dot(towards)/4)*4 : Math.round(middle.dot(towards));
    sun.target.position.set(0,0,0).addScaledVector(right,a).addScaledVector(up,b).addScaledVector(towards,c);
    sun.position.copy(sun.target.position).addScaledVector(towards,80);
    sun.target.updateMatrixWorld();
    const now = thrifty ? [a,b,c,...towards.toArray().map(v => Math.round(v*570))].join() : time;
    sun.shadow.autoUpdate = false;
    if (now !== drawn) sun.shadow.needsUpdate = true;
    drawn = now;
  };
}

function journey({ camera, move, time, take, name, frame, cast, things }) {
  const small = childAt(take, time), elder = elderAt(take, time, name === 'spots');
  // The elder sends a wave, the child tries it one stroke later. At the window a
  // different pattern runs back from the tips as the child studies the instrument.
  const reply = take < 8 ? signal(take, 4.05, 0, 1.25, 2.55)
    : take < 20 ? signal(take, 9.3, 2, .53, 4.8) : signal(take, 29.6, 1, .94, 3.7);
  move('child', small.at, small.turn, child, { energy:T.MathUtils.lerp(.9, .14, Math.max(small.still, .7*small.glide)), reach:.12*small.still, look:.45*small.still, ...reply });
  if (elder.visible) move('elder', elder.at, elder.turn, adult, { energy:.8, ...signal(take, 2.95, 0, 1.15, 2.6) });
  if (take > 20) onDuty(move, time);
  if (name === 'spots') play('spots', 'child', cast.child, frame.seconds, { elder:headOf(cast.elder) });
  if (name === 'window') play('window', 'child', cast.child, frame.seconds, things);
  // The lens is set to the eyes, so the face comes first.
  cameraAt(camera, take, name === 'reef', name === 'window' ? { ...frame, lamp:things.lamp } : undefined, cast.child);
}

const halfway = new T.Vector3();
function secondWindow({ camera, move, time, progress, seconds, cast, things }) {
  const { grown, little } = yearsLater(progress, time);
  // Years later the astronomer gives that first greeting to another child.
  const s = progress*11;
  // Let the greeting cross the adult's wing first. The child's reply
  // reaches the wing tips on “too” and fades before the next cut.
  const answer = s < 6.4 ? signal(s, 3.1, 1, .78) : signal(s, 7.95, 0, 1.18, 3.05);
  move('astronomer', grown.at, grown.turn, adult, { energy:.12+.35*grown.moving, reach:.1, ...signal(s, 4.9, 0, .92, 4.4) });
  move('little', little.at, little.turn, child, { energy:T.MathUtils.lerp(.9, .14, little.still), reach:.12*little.still, look:.45*little.still, ...answer });
  onDuty(move, time);
  const { astronomer, little:small } = cast, wing = astronomer.root.localToWorld(new T.Vector3(.62,0,.1)), places = { ...things, wing, astronomer:headOf(astronomer), little:headOf(small) };
  play('child', 'astronomer', astronomer, seconds, places);
  cameraAt(camera, T.MathUtils.lerp(30.3, 30.75, progress), false, undefined, astronomer);
  // While the two come together, the lens drifts nearer: straight towards a place between them, so nothing turns.
  const nearer = globalThis.tune?.near ?? .13;
  camera.position.lerp(halfway.lerpVectors(places.astronomer, places.little, .55), nearer*ease(4.6, 10.2, seconds));
  camera.updateMatrixWorld();
  camera.userData.focus = eyeDistance(camera, astronomer);
  // Until it has had its look at the grown one, it carries its head round so far that we see its face.
  play('child', 'little', small, seconds, places, { toward:halfway.lerpVectors(camera.position, places.astronomer, .2), show:.5*(1-ease(6.55, 7.8, seconds)) });
}

// Across the trench, the little shell houses stand in three banks. Only
// their silhouettes and the amber slits between their ribs survive the water.
function islands(format) {
  const profile = [[2,-82],[1,-10],[.43,-4]];
  for(let i=0;i<3;i++) {
    const y=4.6*i, w=1-.16*i;
    for(const [r,h] of [[.5,-3],[1.1,-1.7],[2.8,-.95],[3.15,-.25],[2.73,.85],
                        [3.09,1.25],[3.48,1.3],[2.41,1.96],[.93,2.28],[.41,2.59]])
      profile.push([r*w,y+h]);
  }
  profile.push([.30,12.6],[.54,13.3],[.32,13.55],[0,16.8]);
  const section = profile.map(([r,h])=>new T.Vector2(r,h));
  const turn = steps => new T.LatheGeometry(section,steps);
  const forms = (format.capture ? [64] : [12,18,24].slice(0,format.best+1)).map(turn);
  const daylight = { value:1 }, evening = { value:0 };
  const material = new T.ShaderMaterial({
    uniforms:{ daylight, evening },
    vertexShader:`
      // Use the part of the curved roof inside the pixel. An edge-on rib
      // can otherwise extrapolate its normal well beyond unit length.
      centroid varying vec3 detail,sea; flat varying float island;
      void main(){
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        island=instanceMatrix[3].x;
        detail=vec3(uv.x*12.,position.y,length(world-cameraPosition));
        sea=vec3(normal.y,world.y,normal.x);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float daylight,evening; centroid varying vec3 detail,sea; flat varying float island;
      // Keep the light from a narrow slit as it recedes below a pixel.
      float slit(float offset, float width, float pixel) {
        float feather=max(width*.55, .65*pixel);
        float outer=min(.49,width+feather), inner=max(0.,width-feather);
        return (1.-smoothstep(inner,outer,abs(offset)))*min(1.,2.*width/(width+feather));
      }
      void main(){
        float high=smoothstep(-36.,18.,sea.y), haze=smoothstep(88.,160.,detail.z);
        vec3 ink=mix(vec3(.0003,.002,.018),vec3(.001,.032,.115),high*high);
        vec3 blue=mix(ink,vec3(.002,.042,.163),haze*.64);
        vec2 tilt=clamp(sea.xz,-1.,1.);
        float glint=max(0.,tilt.x)*(.8-.6*tilt.y);
        blue+=vec3(.005,.045,.084)*glint*(1.-haze);
        // A window straddles a meridian. Both halves, including the join
        // around the back of the tower, belong to the same household.
        vec2 bay=vec2(detail.x,detail.y/4.6), pixel=fwidth(bay);
        vec2 room=floor(bay+.5), offset=bay-room;
        uint key=uint(island+128.)*36u+uint(clamp(room.y,0.,2.))*12u+uint(mod(room.x,12.));
        key=(key^(key>>16u))*0x7feb352du;
        key=(key^(key>>15u))*0x846ca68bu;
        // The far bank follows the same dusk as the near houses. The last
        // inhabited bays go dark independently before the window is named.
        float home=float(key>>8u)/16777216.;
        float until=.48+.52*fract(home*23.);
        float lit=step(.61,home)*(1.-smoothstep(until,until+.07,evening));
        float glass=slit(offset.y,.068,pixel.y)*step(-1.,detail.y)*step(detail.y,10.);
        float light=lit*glass*slit(offset.x,.15,pixel.x);
        blue+=mix(vec3(.07,.37,.70),vec3(1.35,.58,.068),smoothstep(.15,.36,fract(island*.07)))*light*(1.-haze*.9);
        // The sun picks up the turned lip on the left of each distant roof.
        float eave=slit(offset.y-.30,.028,pixel.y)*smoothstep(.64,1.,glint);
        blue+=vec3(.34,.16,.035)*eave*(1.-haze)*step(1.,detail.y)*step(detail.y,11.);
        gl_FragColor=vec4(blue*daylight,1.);
      }`
  });
  const random = sequence(231);
  const ridge = new T.InstancedMesh(forms.at(-1),material,54), pose = new T.Object3D();
  ridge.userData.forms = forms;
  for(let i=0;i<ridge.count;i++){
    const tier=Math.floor(i/18), x=-91+8.4*(i%18)+5*random();
    // The tallest houses stand on the outer shoulders of the basin.
    const scale=.54+.64*random();
    const peak=tier===2 && (i%18===6 || i%18===13 || i%18===16);
    pose.position.set(x,-24+10*random()+9*tier+5*Math.sin(.112*x+1.7*tier),-25-20*tier-7*random());
    pose.scale.set(scale,scale*(.80+.45*random())+(peak ? .72:0),scale);
    pose.updateMatrix();
    ridge.setMatrixAt(i,pose.matrix);
  }
  ridge.userData.throwsShadow=false;
  return { ridge, daylight, evening, select:fixedInstances(ridge) };
}

// Breaks in the swell pick out two paths through the towers in the wide daylight shots.
// The shaft geometry is shared with the polar set. The city itself cuts off each shaft.
function afternoon(town, format) {
  const sun = shafts([[-31, -11, 12, .38], [-29, -11, 2.6, .37], [-26.5, -10, 1.2, .26],
    [-24.8, -9, 4.2, .33], [-19.4, 2, 7, .16], [-16.8, 1, 1.6, .23], [-16, 1, .74, .11],
    [1.4, -5, 9, .32], [3.6, -5, 2.2, .32], [4.9, -6, .89, .19], [6.8, -6, 3.3, .18]
  ].map(([x, z, wide, strength]) => ({
    at:[x-6, 45, z-12], to:[x+32, -33, z+61], wide, strength,
    colour:wide > 5 ? [.09,.67,1.5] : wide < 3 ? [1.72,.88,.28] : [.38,.90,1.25],
  })), { loss:[.014,.011,.014] });
  const { ridge, daylight, evening, select } = islands(format);
  town.add(sun.mesh,ridge);
  return (time, day, { view, fineness }) => {
    ridge.geometry = ridge.userData.forms[fineness] ?? ridge.userData.forms.at(-1);
    select(view);
    evening.value = day.bed;
    daylight.value = .12+.88*day.sun*(.36+.64*day.clear);
    sun.seconds.value = time;
    sun.power.value = 1.03*day.clear*day.sun;
    sun.mesh.visible = sun.power.value > 0;
  };
}

export async function createReef({ renderer, rest = async () => {} } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .1, 260);
  const sea = underWater(scene, { density:.034 }), { familyAt, cast } = family(scene), town = new T.Group();
  // The last lavender patch of sky between the spires, before the child
  // reaches the brighter pool just outside the observatory window.
  const dusk = reflectionOn(cast.child.mesh.material, [.31,.58,1], 6.4);
  dusk.set(-10, 5, 8, 0);
  // The lantern is a room of glowing walls, far larger than the lamps in it. Whoever hangs before a pane has that broad warm light on the whole side towards the room.
  const hearth = [cast.child, cast.astronomer, cast.little].map(({ mesh }) => reflectionOn(mesh.material, [1,.55,.21], 3.6, 'hearth'));
  for (const room of hearth) room.set(-1.2, .3, -1.2, 0);
  // The sun that still reaches this side of the basin lies golden on the child, from the crown to the tail.
  const lowSun = reflectionOn(cast.child.mesh.material, [1,.60,.22], 5, 'lowSun', .25);
  lowSun.set(0, 0, 0, 0);
  // The stalks of the ears are darker than the head. In that light they take its tone, or they would stand beside it like black slabs.
  patched(cast.child.mesh.material, 'ear stalks and wing in the low sun', { fragment:{
    lights_fragment_end:`
      if (vFace.x>1.5) reflectedLight.indirectDiffuse+=min(lowSunAt.w,1.)*skin.nape*vec3(.050,.085,.100)*(.65+.7*smoothstep(-.6,.9,dot(normal,normalize(mat3(viewMatrix)*vec3(-.1,.9,.1)))));`,
    // Soften only the hottest transmitted light on the unmarked wing.
    opaque_fragment:`
      float highWing=smoothstep(.20,.60,vRest.x)*(1.-skin.limb)*step(vFace.x,.5);
      float sheen=smoothstep(.22,1.20,gl_FragColor.r);
      gl_FragColor.rgb*=1.-.29*highWing*sheen*min(lowSunAt.w,1.);`,
  } });
  // Behind whoever looks in lies the open sea. Its last blue light falls on the back, and on the eyes when a head turns away from the room.
  const openSea = [cast.child, cast.astronomer, cast.little].map(({ mesh }) => reflectionOn(mesh.material, [.20,.52,1], 4, 'openSea', .3));
  for (const sea of openSea) sea.set(-15, 2, -9, 0);
  scene.add(town);
  const format = formatOf(renderer);
  const city = await buildCity(town, rest), beams = afternoon(town,format), sparks = plankton(town);
  const mirror = await recordingMirror(renderer, { close:true });
  const visitors = visitorsAtGlass(renderer, cast);
  const glass = { ...mirror.uniforms, ...visitors.uniforms };
  const paneNormal = new T.Vector3(-1,-.033,.39).normalize(), paneAxis = new T.Vector3();
  const [road, lantern, life, ground] = await Promise.all([movingWater(town, city.material, shared.seconds, rest), reefLantern(scene, rest, glass, format), reefLife(town, rest, format), reefGround(town, rest)]);
  // The take ends on the way down into the trench, where the telescope's own set takes over. So the way down is already here.
  const shaft = await createShaft(), drift = diveLights(shaft.root, plankton(shaft.root));
  scene.add(shaft.root);
  // The open water of the trench has the blue in which the way down begins (detector.mjs).
  const trench = new T.Mesh(new T.SphereGeometry(9, 24, 12), new T.ShaderMaterial({
    uniforms:{ opacity:{ value:0 } }, side:T.BackSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'void main(){gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}',
    fragmentShader:'uniform float opacity; void main(){gl_FragColor=vec4(vec3(.0008,.0055,.0205)*opacity,1.);}',
  }));
  trench.frustumCulled = false;
  trench.renderOrder = 901;
  scene.add(trench);
  // Nothing in the city changes its place as a whole.
  town.traverse(item => { item.updateMatrix(); item.matrixAutoUpdate = false; });
  const crowd = audience(scene);
  await crowd.ready;
  // In the afternoon the sun stands ahead of us, over the trench, a little to the left. Everything in the city has a bright edge and a dark side.
  const sun = scene.userData.sun;
  sun.position.set(-.30,.70,-.66);
  lightWater(scene, sun, 46);
  scene.traverse(item => { if ('throwsShadow' in item.userData) item.castShadow = item.userData.throwsShadow; });
  const white = new T.Color(1,.95,.86), throwShadows = followedBySun(sun, 46);

  // Pale sand throws the sun back up, so that whoever swims above it is not black from below.
  const bounce = new T.HemisphereLight(new T.Color(.022,.24,.62), new T.Color(.65,.45,.32), 1);
  scene.add(bounce);

  const view = new T.Frustum(), all = new T.Matrix4();
  let level = 2;
  // For the assembly, the guide hoops carry commuters and loads below
  // the open wings in front of the observatory. Rejoin the original
  // route at both ends of the plaza.
  const belowGathering = steer => (place, point) => {
    steer?.(place, point);
    point.y -= 9*T.MathUtils.smoothstep(place, 52, 83)*(1-T.MathUtils.smoothstep(place, 106, 139));
  };

  /** For whoever adds to this place: PLACE moves the camera after the shot has been set, STEER, RIDE, FLOW, SHINE and VOICE change the road of moving water (reef-road.mjs),
   *  DAY replaces the hour of the take (dayAt() in reef-journey.mjs). */
  function update(frame, { place, steer, ride, flow, shine, voice, day:other } = {}) {
    const { name, seconds, duration, progress, time, fineness = 2 } = frame, moving = fineness === 2 && (name === 'spots' || name === 'mind'), move = familyAt(time, fineness, moving);
    const take = name === 'window' ? windowTime(frame)
      : name === 'reef' ? seconds/duration*opened : name in starts ? starts[name]+seconds : name === 'mind' ? opened : 31.5;
    const day = other ?? dayAt(take, name === 'reef');
    if (fineness !== level) ground.fine(level = fineness);
    shared.seconds.value = time;
    shared.day.value = day.sun;
    shared.relief_.value = [0,.35,1][fineness];
    const things = lantern.things(time);
    if (name in starts) journey({ camera, move, time, take, name, frame, cast, things });
    if (name === 'child') secondWindow({ camera, move, time, progress, seconds, cast, things });
    crowd(frame);
    if (name === 'crowd') gathering({ ...frame, camera, move });
    place?.(camera);
    // Keep more of the small swimmer sharp through the pull from eyes to wing.
    if (name === 'spots') camera.userData.focusWidth = 1 + .30*day.near;
    // Both visits share the same blue light from the open sea beside the window.
    const atPane = name === 'child' ? 1 : name === 'window'
      ? T.MathUtils.smoothstep(take, 27, 30) * (1-T.MathUtils.smoothstep(take, 32.6, 34.5)) : 0;
    if (atPane > 0) camera.userData.aperture *= 1-.43*atPane;
    const lagoon = day.sun*(.67+.33*day.clear);
    sea(time, { hour:name === 'child' ? .835 : day.hour, light:day.light, lagoon }, .85*day.clear);
    bounce.intensity = (2.85-.91*lagoon)*day.sun;
    // The three spots are ivory, so the sun on them is a little whiter than on the city.
    sun.color.lerp(white, .19*(day.near ?? 0));
    sun.intensity *= 1+.82*day.sun-.24*lagoon;
    // A fixed centre prevents the lantern shadows from crawling across the glass during a close-up.
    throwShadows(camera, fineness === 0 ? 'city' : day.hour > .84 || name === 'child' || name === 'crowd' ? 'lantern' : undefined, fineness < 2, time);
    camera.updateMatrixWorld();
    const way = wayOf(name);
    // At the pane the lantern hides the city, and on the way down it lies behind the camera.
    town.visible = name !== 'child' && !(name === 'window' && take > 30.4);
    if (town.visible) {
      view.setFromProjectionMatrix(all.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seen = { way, view, fineness };
      city.update({ ...seen, evening:day.bed });
      beams(time, day, seen);
      // Leave a few distant lights between the silhouettes at the gathering.
      sparks(time, name === 'crowd' ? .40 : (1.3-.35*day.sun)*(1-T.MathUtils.smoothstep(take,26,30)));
      road({ time, light:day.sun, seen, steer:name === 'crowd' ? belowGathering(steer) : steer, ride, flow, shine, voice });
      life({ time, camera, way, fineness });
    }
    // From here the camera looks down along the wall of the trench, which is part of that set.
    shaft.root.visible = take > 32 && name !== 'crowd';
    const dive = T.MathUtils.smoothstep(take, 33.4, 35.6);
    trench.visible = dive > 0;
    trench.material.uniforms.opacity.value = dive;
    if (shaft.root.visible) {
      shaft.refine(fineness);
      shaft.work(take-handover,camera);
      drift(take-handover, windowMotion(frame), fineness);
      camera.userData.aperture *= 1-dive;
      sun.intensity *= 1-dive;
    }
    const approach = name === 'window' ? T.MathUtils.smoothstep(take,24.9,26.5)*(1-T.MathUtils.smoothstep(take,28.8,30.1)) : 0;
    dusk.w = name === 'window' ? 1.58*T.MathUtils.smoothstep(take,20.8,23.85)*(1-T.MathUtils.smoothstep(take,25,26.55)) : 0;
    for (const room of hearth) room.w = HEARTH*day.lantern*atPane;
    const { x:childX, y:childY, z:childZ } = cast.child.root.position;
    lowSun.set(childX-1, childY+8, childZ+1, name === 'spots' ? LOW_SUN*day.near : 0);
    for (const water of openSea) water.w = OPEN_SEA*atPane;
    lantern.update({ time, glow:day.lantern, atPane, approach, old:name === 'child', crowd:name === 'crowd', fineness, camera, way, dive });
    // Focus a little deeper as the operator crosses the lacquered window.
    const crossing = name === 'window' ? T.MathUtils.smoothstep(seconds,7.2,8.4)*(1-T.MathUtils.smoothstep(seconds,9.68,10.6)) : 0;
    camera.userData.aperture *= 1-.59*crossing;
    // The operator can appear in any clear bay. The distance to the tower
    // and the pane normals choose which ones, even on the return visit.
    const { x, y, z } = camera.position;
    const gap = Math.hypot(x,z)-7;
    const nearPane = Math.hypot(gap, Math.max(0, Math.abs(y)-3.7));
    const backing = T.MathUtils.smoothstep(z, -.5, 2)*T.MathUtils.smoothstep(-x, 7, 12);
    paneAxis.set(x,0,z).normalize().lerp(paneNormal,backing);
    const visible = T.MathUtils.smoothstep(gap,0,.8)*(1-T.MathUtils.smoothstep(nearPane,13,20));
    mirror.update(camera, time, visible, nearPane, { axis:paneAxis });
    visitors.update(camera, paneAxis, backing, visible);
    scene.userData.look = {
      vibrance:name === 'crowd' ? 1 : 0,
      exposure:T.MathUtils.lerp(1.3+.2*(day.near ?? 0)-.18*lagoon+.065*atPane, trenchLook.exposure, dive),
      clarity:T.MathUtils.lerp(.45+.55*day.sun+.53*atPane, trenchLook.clarity, dive),
      haze:(.57-.16*day.clear)*(1-.89*lagoon)*(1-dive)*(1-.40*atPane), lampHaze:(.28-.19*atPane)*(1-dive), shade:1-dive,
      warmth:1-.68*lagoon-.25*atPane, bloom:1+.16*lagoon-.14*atPane,
    };
  }
  // Match the resolution of the descent while the broad rim fills the frame,
  // before the lights of the first wheel appear.
  // Keep the render resolution constant through the dive.
  const share = ({ name }) => name === 'window' || name === 'child' ? 1 : .85;
  return withMind({ scene, camera, update, share, dispose() { mirror.dispose(); visitors.dispose(); } }, rest);
}

// The road of moving water: hoops that keep a fast, smooth stream together through the whole city. Builders and loads travel in it, all at one speed.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { crowd } from './city.mjs';
import { shapes } from './reef-store.mjs';
import { sequence } from './sea.mjs';
import { createSwimmer } from './swimmer.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';

export const builders = 48;
const speed = 4.6, groups = 4, up = new T.Vector3(0,1,0);

/** The middle of the stream as a list of points. WAY is what is drawn now: the road as it was built, or as somebody has steered it. */
function stream({ line, length }) {
  const built = line.map(p => new T.Vector3(...p)), way = built.map(p => p.clone()), at = new T.Vector3(), ahead = new T.Vector3(), step = line.length-1;
  const laid = new Float32Array(line.length*3), next = new T.Vector3();
  let steered = false;
  return {
    way,
    /** STEER(place, point) may move POINT, which lies PLACE metres along the road. It has to be a function of the film's time alone. Returns whether the way has changed. */
    lead(steer) {
      if (!steer && !steered) return false;
      let changed = false;
      way.forEach((point, i) => {
        steer ? steer(i/step*length, point.copy(built[i])) : point.copy(built[i]);
        for (let k = 0; k < 3; k++) {
          const now = Math.fround(point.getComponent(k));
          changed ||= laid[i*3+k] !== now;
          laid[i*3+k] = now;
        }
      });
      steered = Boolean(steer);
      return changed;
    },
    /** The point PLACE metres along the road, and which way the water flows there. */
    on(place) {
      const t = T.MathUtils.clamp(place/length, 0, .9999)*step, i = Math.floor(t);
      at.lerpVectors(way[i], way[i+1], t-i);
      // Blend the same centred tangents as the cords so banking stays smooth across samples.
      next.subVectors(way[Math.min(step,i+2)], way[i]);
      ahead.subVectors(way[i+1], way[Math.max(0,i-1)]).lerp(next, t-i).normalize();
      return { at, ahead };
    },
  };
}

/** Three cords that run from hoop to hoop along the whole road. */
function cords(scene, material, way, radius) {
  const sides = opticsSize(5,24), many = way.length, points = new Float32Array(3*many*sides*3), normals = new Float32Array(points.length), index = [], ahead = new T.Vector3(), side = new T.Vector3(), over = new T.Vector3(), out = new T.Vector3(), middle = new T.Vector3();
  for (let c = 0; c < 3; c++) for (let i = 0; i < many-1; i++) for (let k = 0; k < sides; k++) {
    const row = (c*many+i)*sides, a = row+k, b = row+(k+1)%sides;
    index.push(a, a+sides, b, b, a+sides, b+sides);
  }
  const shape = new T.BufferGeometry(), all = 3*many*sides, constant = (name, values) => shape.setAttribute(name, new T.BufferAttribute(new Float32Array(all*values.length).map((_, i) => values[i % values.length]), values.length));
  shape.setAttribute('position', new T.BufferAttribute(points, 3));
  shape.setAttribute('normal', new T.BufferAttribute(normals, 3));
  constant('light', [.9,.8,0,.4]); constant('skin', [0,0,.5,.5]); constant('habits', [0,0,0]);
  shape.setIndex(index);
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return () => {
    for (let c = 0; c < 3; c++) for (let i = 0; i < many; i++) {
      const angle = Math.PI*(.5+c*2/3);
      ahead.subVectors(way[Math.min(many-1,i+1)], way[Math.max(0,i-1)]).normalize();
      side.crossVectors(ahead, up).normalize();
      over.crossVectors(side, ahead);
      middle.copy(way[i]).addScaledVector(side, Math.cos(angle)*(radius+.06)).addScaledVector(over, Math.sin(angle)*(radius+.06));
      for (let k = 0; k < sides; k++) {
        const a = k/sides*Math.PI*2, place = ((c*many+i)*sides+k)*3;
        // Three strands lie under a continuous skin. Their grooves turn
        // with the guide, independent of how the whole road bends.
        const phase=3*a-i*.52, turn=film.ultra ? .23*Math.sin(phase) : 0;
        out.set(0,0,0).addScaledVector(side, Math.cos(a+turn)).addScaledVector(over, Math.sin(a+turn)).toArray(normals, place);
        if (film.ultra) out.set(0,0,0).addScaledVector(side,Math.cos(a)).addScaledVector(over,Math.sin(a));
        out.multiplyScalar(film.ultra ? .03+.0023*Math.cos(phase) : .03).add(middle).toArray(points, place);
      }
    }
    shape.attributes.position.needsUpdate = shape.attributes.normal.needsUpdate = true;
  };
}

/** Fine dust that the stream carries along. One sees by it how fast and how evenly the water moves. */
function dust(scene, { length, radius }, way, seconds) {
  const random = sequence(88), many = opticsSize(2600,6500), size = way.length, places = new Float32Array(size*4), track = new T.DataTexture(places, size, 1, T.RGBAFormat, T.FloatType);
  const seeds = [], ends = [];
  for (let i = 0; i < many; i++) {
    const one = [random(), random()*Math.PI*2, Math.sqrt(random())*(radius-.5)];
    seeds.push(...one, ...one);
    ends.push(0, 1);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  shape.setAttribute('end', new T.Float32BufferAttribute(ends, 1));
  const material = new T.ShaderMaterial({
    uniforms:{ track:{ value:track }, seconds }, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      uniform sampler2D track; uniform float seconds; attribute float end; varying float gleam;
      vec4 on(float s){float t=clamp(s,0.,.9999)*${(size-1).toFixed(1)}; int i=int(t); return mix(texelFetch(track,ivec2(i,0),0),texelFetch(track,ivec2(i+1,0),0),t-float(i));}
      void main(){
        float s=fract(position.x+seconds*${(speed/length).toFixed(6)})-end*${(.55/length).toFixed(6)};
        vec4 here=on(s); vec3 a=here.xyz, ahead=normalize(on(s+.004).xyz-on(s-.004).xyz), side=normalize(cross(ahead,vec3(0.,1.,0.)));
        vec3 p=a+(side*cos(position.y)+cross(side,ahead)*sin(position.y))*position.z;
        vec4 v=viewMatrix*vec4(p,1.); float far=length(v.xyz);
        gleam=here.w*(1.-end)*.34*exp(-far*.055)*smoothstep(1.,4.,far);
        ${engrave('gleam*=.26+.28*fract(18.*position.y);')}
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:'varying float gleam; uniform float day; void main(){gl_FragColor=vec4(vec3(.55,1.,.85)*day,gleam);}',
  });
  material.uniforms.day = { value:1 };
  let changed = true;
  const lines = new T.LineSegments(shape, material);
  lines.frustumCulled = false;
  scene.add(lines);
  return {
    lit(light) { material.uniforms.day.value = light; },
    lead() { way.forEach((point, i) => point.toArray(places, i*4)); track.needsUpdate = true; },
    // The fourth number of each point of the way is how brightly the dust shows there.
    flow(shown) {
      if (!shown && !changed) return;
      for (let i = 0; i < size; i++) places[i*4+3] = shown ? shown(i/(size-1)*length) : 1;
      changed = Boolean(shown);
      track.needsUpdate = true;
    },
  };
}

/** Builders carried along by the stream. */
function travellers(scene, on, length) {
  const random = sequence(31), pose = new T.Object3D(), look = new T.Matrix4(), side = new T.Vector3(), away = new T.Vector3(), each = builders/groups;
  const schools = Array.from({ length:groups }, (_, g) => {
    const { root, mesh, swim, say, draw } = createSwimmer({ schoolSize:each, seed:40+g });
    mesh.frustumCulled = false;
    mesh.userData.throwsShadow = false;
    scene.add(root);
    // Stagger the four schools along the current. Keep at least three
    // quarters of a slot between noses, including across the loop.
    const riders = Array.from({ length:each }, (_, i) => ({ place:(i*groups+g+.55+.25*random())/(each*groups)*length, angle:random()*Math.PI*2, off:.35+random()*.75, size:random()<.2 ? .7 : 1.12+.2*random(), roll:(random()-.5)*.9 }));
    // Keep outstretched hands and trailing fins in separate lanes as
    // the current banks. Loads follow the centre of the channel.
    const lane = g % 2 ? 1.28 : -1.28;
    let spoke = false;
    return (time, ride, voice, fineness) => {
      draw(fineness >> 1);
      // On a small computer every second one stays at home.
      mesh.count = fineness ? each : each/2;
      if (voice || spoke) riders.forEach(({ place }, i) => say(i, voice?.({ place:(place+speed*time) % length, index:g*each+i }) ?? 0, 1));
      spoke = Boolean(voice);
      riders.forEach(({ place, angle, off, size, roll }, i) => {
        const { at, ahead } = on((place+speed*time) % length);
        side.crossVectors(ahead, up).normalize();
        pose.position.copy(at).addScaledVector(side, Math.cos(angle)*off).addScaledVector(away.crossVectors(side,ahead), lane + .22*Math.sin(angle)*off);
        look.lookAt(at, away.copy(at).add(ahead), up);
        pose.quaternion.setFromRotationMatrix(look);
        pose.rotateZ(roll+.12*Math.sin(time*.4+angle));
        pose.scale.setScalar(size);
        ride?.({ place:(place+speed*time) % length, index:g*each+i, time, pose, on });
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      // Stronger strokes while the current is diverted around the rock.
      if (ride) swim(time*.75, { energy:.4 });
      else swim(time*.35, { energy:.12 });
    };
  });
  return (time, ride, voice, fineness = 2) => schools.forEach(move => move(time, ride, voice, fineness));
}

export async function movingWater(scene, material, seconds, rest) {
  const made = await shapes('reef-road', rest), road = made.about, { way, lead, on } = stream(road), random = sequence(5);
  const four = name => [0,1,2].map(i => made[name+'-'+i]), whole = new T.Vector3(1,1,1), turned = new T.Quaternion();
  // The hoops stand at even distances, as tools/models/reef_road.py has put them.
  const hoops = road.hoops.map((_, i) => ({ place:road.first+i*road.apart, at:new T.Vector3(), matrix:new T.Matrix4(), habits:[.55,.93+.05*((i*7)%5)/5,i/40] }));
  const loads = Array.from({ length:9 }, (_, i) => ({ place:(i+.5*random())*road.length/9, off:random()*.6, at:new T.Vector3(), matrix:new T.Matrix4(), habits:[.5,2,.9], size:.8+.5*random() }));
  const chooseHoops = crowd(scene, four('hoop'), material, hoops), chooseLoads = crowd(scene, four('seed'), material, loads);
  made.lines.setAttribute('habits', new T.BufferAttribute(new Float32Array(made.lines.attributes.position.count*3), 3));
  scene.add(new T.Mesh(made.lines, material));
  const drift = dust(scene, road, way, seconds), draw = cords(scene, material, way, road.radius), travel = travellers(scene, on, road.length), pose = new T.Object3D();
  function lay() {
    for (const { place, at, matrix } of hoops) {
      const here = on(place);
      matrix.compose(at.copy(here.at), turned.setFromUnitVectors(up, here.ahead), whole);
    }
    draw();
    drift.lead();
  }
  lay();
  /** STEER: see stream(). Hoops, cords, dust and everybody who travels follow it.
   *  RIDE({ place, index, time, pose, on }) may change the pose of each traveller before it is drawn; the loads are numbered after the builders.
   *  FLOW(place), from 0 to 1, says how brightly the dust shows the stream there, SHINE(place, load) how much brighter the lamps of the hoop, or with LOAD the shell of the load, burn there,
   *  VOICE({ place, index }), from 0 to 1, how clearly a traveller speaks with its skin. */
  return ({ time, light, seen, steer, ride, flow, shine, voice }) => {
    const { fineness } = seen, moved = lead(steer);
    if (moved) lay();
    drift.flow(flow);
    for (const hoop of hoops) hoop.habits[0] = .55*(shine?.(hoop.place) ?? 1);
    loads.forEach((load, i) => {
      const place = (load.place+speed*time) % road.length, { at, ahead } = on(place);
      load.habits[0] = .5*(shine?.(place, true) ?? 1);
      pose.position.copy(at).y -= load.off;
      pose.quaternion.setFromUnitVectors(up, ahead);
      pose.scale.setScalar(load.size);
      ride?.({ place, index:builders+i, time, pose, on });
      pose.updateMatrix();
      load.at.copy(pose.position);
      load.matrix.copy(pose.matrix);
    });
    chooseHoops({ ...seen, still:!moved });
    chooseLoads({ ...seen, form:2-fineness });
    travel(time, ride, voice, fineness);
    drift.lit(light);
  };
}

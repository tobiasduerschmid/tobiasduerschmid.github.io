// What lives in the reef: kelp, fans, corals, plates, sponges and turf on the rock, small swarms, and single bells that drift.
// tools/models/reef_life.py makes the shapes and has found the places. Colours are muted here once and for all, the water does the rest.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { shapes } from './reef-store.mjs';
import { sequence } from './sea.mjs';
import { castsForAll, measured, patched, shared, threeWays } from './reef-surface.mjs';

// All living colours of the reef, linear: the body, its growing ends, and a second kind of the same species.
const kinds = {
  kelp:   { body:[.115,.085,.022], tip:[.20,.150,.040], other:[.060,.062,.020], thin:1.5, sway:.85, relief:.15, far:[8,55] },
  fan:    { body:[.150,.070,.040], tip:[.36,.25,.14], other:[.200,.150,.085], thin:.5, sway:.10, relief:0, far:[6,30] },
  branch: { body:[.170,.125,.075], tip:[.55,.47,.34], other:[.115,.105,.070], thin:.3, sway:0, relief:.5, far:[3.5,26] },
  plate:  { body:[.120,.095,.055], tip:[.42,.35,.23], other:[.155,.090,.065], thin:.4, sway:0, relief:.8, far:[4,26] },
  sponge: { body:[.230,.140,.050], tip:[.38,.27,.13], other:[.165,.105,.085], thin:.5, sway:0, relief:1, far:[4,24] },
  tuft:   { body:[.085,.075,.026], tip:[.26,.20,.085], other:[.130,.066,.045], thin:1.2, sway:.10, relief:0, far:[5,18] },
  mound:  { body:[.140,.120,.075], tip:[.30,.26,.17], other:[.150,.085,.065], thin:.1, sway:0, relief:.5, far:[5,28] },
  boulder:{ body:[.045,.047,.044], tip:[.10,.09,.07], other:[.060,.050,.040], thin:0, sway:0, relief:1.2, far:[6,36] },
};
const vec = v => 'vec3(' + v.map(x => x.toFixed(4)).join() + ')';

/** The slow swell bends everything from its foot. Each blade follows in its own time. */
const swell = amount => `
  #ifdef USE_INSTANCING
  {
    vec3 stands=instanceMatrix[3].xyz; mat3 own=mat3(instanceMatrix); float h=life.r, late=stands.x*.13+stands.z*.09;
    float push=sin(seconds*.52-late-h*1.1)+.35*sin(seconds*.93-late*1.7+life.g*2.), side=.45*sin(seconds*.41-late*1.3-h*1.6+1.);
    vec3 bend=(vec3(.94,0.,.34)*(push+.55)+vec3(-.34,0.,.94)*side)*h*h*${amount.toFixed(3)};
    bend.y-=dot(bend.xz,bend.xz)*.16;
    transformed+=bend*own/dot(own[0],own[0]);
    transformed+=objectNormal*sin(seconds*1.15+life.g*40.+h*9.)*.05*h*${Math.min(1, amount).toFixed(3)};
  }
  #endif`;

function skin(kind, maps) {
  const { body, tip, other, thin, sway, relief } = kinds[kind], moves = sway ? swell(sway) : '';
  const vertexDeclare = 'attribute vec4 life;uniform float seconds;\n';
  const material = measured(new T.MeshStandardMaterial({ roughness:.72, metalness:0, side:T.DoubleSide }));
  patched(material, 'living ' + kind, {
    uniforms:maps, declare:'varying vec3 livesAt,livesUp;varying vec4 lives;varying float own;\n', vertexDeclare,
    vertex:{ begin_vertex:moves, project_vertex:`
      vec4 placed=vec4(transformed,1.);vec3 turnedUp=objectNormal;own=.5;
      #ifdef USE_INSTANCING
        placed=instanceMatrix*placed;turnedUp=mat3(instanceMatrix)*turnedUp;own=fract(instanceMatrix[3].x*7.31+instanceMatrix[3].z*3.17);
      #endif
      livesAt=(modelMatrix*placed).xyz;livesUp=turnedUp;lives=life;` },
    fragmentDeclare:`uniform sampler2D rockMap,growthMap;${threeWays}\nvec3 slope,flesh;`,
    fragment:{
      color_fragment:`
        vec3 n=normalize(livesUp+vec3(1e-4)),w=facing(n);
        afar=distance(livesAt,cameraPosition)>4.5*relief_;
        vec4 fine=relief(growthMap,livesAt*2.3,n,w);
        flesh=mix(${vec(body)},${vec(other)},smoothstep(.35,.65,own));
        flesh=mix(flesh,${vec(tip)},openness.a*(.55+.45*fine.a));
        flesh*=(.62+.75*fine.a)*(.75+.5*fract(own*13.));
        ${kind === 'kelp' ? 'flesh*=.75+.5*lives.g; flesh=mix(flesh,flesh*.45,smoothstep(.10,.0,abs(lives.b-.5))); flesh=mix(flesh,vec3(.24,.21,.14),.55*smoothstep(.62,.78,fine.a+.12*lives.r));' : ''}
        ${kind === 'boulder' ? 'flesh=mix(flesh,vec3(.20,.17,.11),smoothstep(.45,.75,fine.a*.6+.5*n.y));' : ''}
        diffuseColor.rgb=flesh;slope=fine.xyz*${relief.toFixed(2)};`,
      normal_fragment_maps:'normal=normalize(normal+mat3(viewMatrix)*(slope-n*dot(slope,n))*(gl_FrontFacing?1.:-1.));',
      // Thin flesh lets the sun through: from the dark side a blade is brighter and warmer than from the lit one.
      lights_fragment_begin:thin ? `
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse+=directLight.color*max(dot(-geometryNormal,directLight.direction)*.8+.2,0.)*openness.b*flesh*vec3(1.25,1.1,.5)*${(thin/Math.PI).toFixed(3)};
        #endif` : '',
    },
  });
  const depth = sway > .5 ? patched(new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking, side:T.DoubleSide }), 'living depth ' + kind, { vertexDeclare:vertexDeclare, vertex:{ begin_vertex:'vec3 objectNormal=normal;' + moves } }) : undefined;
  return { material, depth };
}

/** All plants of one shape. Near ones have every leaf, far ones are plainer, and the last ones shrink into the haze instead of vanishing. */
function bed(scene, shapes, { material, depth }, places, [near, last], shadows) {
  const up = new T.Vector3(0,1,0), grows = new T.Vector3(), turn = new T.Quaternion(), spin = new T.Quaternion(), size = new T.Vector3(), ball = new T.Sphere();
  const plants = places.map(([x,y,z,a,b,c,angle,scale]) => {
    turn.setFromUnitVectors(up, grows.set(a,b,c).normalize()).multiply(spin.setFromAxisAngle(up, angle));
    return { at:new T.Vector3(x,y,z), scale, fine:false, matrix:new T.Matrix4().compose(new T.Vector3(x,y,z), turn, size.setScalar(scale)) };
  });
  const reach = shapes[0].boundingSphere.radius+shapes[0].boundingSphere.center.length(), drawn = shapes.map((shape, i) => {
    const mesh = new T.InstancedMesh(shape, material, plants.length);
    mesh.frustumCulled = false;
    mesh.userData.throwsShadow = shadows && i === 1;
    if (i === 1) castsForAll(mesh);
    if (depth) mesh.customDepthMaterial = depth;
    scene.add(mesh);
    return mesh;
  });
  const shrunk = new T.Matrix4(), nearer = [];
  let decided;
  return (eye, view, fineness, way) => {
    nearer.length = 0;
    const filled = [0,0], sees = last*[.45,.7,1][fineness], whole = near*[0,.55,1][fineness];
    // Which plants have every leaf is decided once for the way of the camera through a shot.
    if (decided !== way) for (const plant of plants) plant.fine = way.some(point => point.distanceTo(plant.at) < whole*Math.max(1, plant.scale*.8));
    decided = way;
    for (const { at, scale, matrix, fine } of plants) {
      const far = eye.distanceTo(at);
      if (far > sees) continue;
      ball.center.copy(at);
      ball.radius = reach*scale+2.5+.06*far;
      if (!view.intersectsSphere(ball)) continue;
      const level = fine ? 0 : 1, left = T.MathUtils.smoothstep(sees-far, 0, sees*.2);
      if (!level) nearer.push(matrix);
      drawn[level].setMatrixAt(filled[level]++, left < 1 ? shrunk.copy(matrix).scale(size.setScalar(Math.max(.01, left))) : matrix);
    }
    const all = filled[1]+nearer.length;
    nearer.forEach((matrix, i) => drawn[1].setMatrixAt(filled[1]+i, matrix));
    Object.assign(drawn[1].userData, { shown:filled[1], all });
    drawn.forEach((mesh, i) => {
      const kept = i ? all : filled[0];
      mesh.count = filled[i];
      mesh.visible = kept > 0;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, kept*16);
      mesh.instanceMatrix.needsUpdate = true;
    });
  };
}

/** A small swimmer of the reef: a lens with a long fin above and below, no head to speak of. */
function littleOne() {
  const points = [], index = [], rings = 7, around = 5;
  for (let i = 0; i <= rings; i++) {
    const q = i/rings, body = Math.sin(Math.PI*Math.min(1,q*1.12))**.8*(q < .9 ? 1 : 0)+.03, fin = q > .82 ? (q-.82)*3.2 : 0;
    for (let k = 0; k < around; k++) {
      const a = k/around*Math.PI*2;
      points.push(.062*body*Math.cos(a), (.13*body+fin*.62)*Math.sin(a), q-.45);
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < around; k++) {
    const a = i*around+k, b = i*around+(k+1)%around;
    index.push(a,b,a+around, b,b+around,a+around);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

// Each swarm goes round its own place: middle, how wide, how many seconds for one round, how many swim in it.
const swarms = [
  { at:[-5,-8,42], wide:[7,1.8,8], round:71, many:420, phase:.2 },
  { at:[9,-17,46], wide:[5,1.2,7], round:58, many:260, phase:2.4 },
  { at:[-21,-9,26], wide:[7,2.5,6], round:83, many:320, phase:4.1 },
];
function shoals(scene) {
  const shape = littleOne(), many = swarms.reduce((n, s) => n+s.many, 0), random = sequence(19), mesh = new T.InstancedMesh(shape, undefined, many), place = [], own = [];
  for (const { at, wide, round, many:n, phase } of swarms) for (let i = 0; i < n; i++) {
    const a = random()*Math.PI*2, b = Math.acos(2*random()-1), r = Math.cbrt(random());
    place.push(...at, Math.PI*2/round, ...wide, phase-.30*r*Math.sin(b)*Math.cos(a));
    own.push(r*Math.cos(b)*1.1, r*Math.sin(b)*Math.sin(a)*1.0, .075+.05*random(), random()*6.28);
  }
  const data = new T.InstancedInterleavedBuffer(new Float32Array(place), 8);
  shape.setAttribute('roundIn', new T.InterleavedBufferAttribute(data, 4, 0));
  shape.setAttribute('wideIn', new T.InterleavedBufferAttribute(data, 4, 4));
  shape.setAttribute('ownIn', new T.InstancedBufferAttribute(new Float32Array(own), 4));
  mesh.material = patched(new T.MeshStandardMaterial({ color:0x8a9378, roughness:.32, metalness:.55 }), 'little ones', {
    vertexDeclare:`attribute vec4 roundIn,wideIn,ownIn;uniform float seconds;
      vec3 roundOf(float t){float a=t*roundIn.w+wideIn.w;return roundIn.xyz+wideIn.xyz*vec3(sin(a)+.25*sin(2.*a+1.),sin(1.7*a),cos(a)+.2*sin(3.*a));}
      mat3 swims(){float t=seconds;vec3 f=normalize(roundOf(t+.8)-roundOf(t-.8)+.10*vec3(sin(t*.7+ownIn.w),sin(t*.9+ownIn.w*2.),0.)),s=normalize(cross(vec3(0.,1.,0.),-f));return mat3(s,cross(-f,s),-f);}\n`,
    vertex:{
      beginnormal_vertex:'objectNormal=swims()*objectNormal;',
      begin_vertex:`
        transformed.x+=.12*sin(seconds*7.+ownIn.w-position.z*4.5)*smoothstep(-.3,.6,position.z);
        transformed=swims()*(transformed*ownIn.z*2.+vec3(ownIn.x,ownIn.y,0.)*1.5+.12*vec3(sin(seconds*.8+ownIn.w),cos(seconds*.6+ownIn.w*3.),0.))+roundOf(seconds);`,
    },
  });
  for (let i = 0; i < many; i++) mesh.setMatrixAt(i, new T.Matrix4());
  mesh.frustumCulled = false;
  mesh.userData.throwsShadow = false;
  scene.add(mesh);
  return mesh;
}

/** Bells that let themselves be carried. One sees mostly their edge and the threads below it. */
function bells(scene) {
  const profile = [[.02,.30],[.16,.285],[.28,.23],[.36,.14],[.39,.03],[.375,-.03],[.33,.02],[.26,.12],[.14,.19],[.02,.21]].map(p => new T.Vector2(...p));
  const dome = new T.LatheGeometry(new T.SplineCurve(profile).getPoints(30), 48), threads = [], random = sequence(77);
  for (let k = 0; k < 24; k++) for (let j = 0; j < 22; j++) for (const q of [j,j+1]) {
    const a = k/24*Math.PI*2, r = .37-.004*q;
    threads.push(r*Math.cos(a), -.02-q*(.035+.012*(k%3)), r*Math.sin(a));
  }
  const strings = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(threads, 3));
  const move = `
    float beat=sin(seconds*1.1+offset*6.28), low=max(0.,-p.y);
    p.xz*=1.-.10*beat*smoothstep(.3,-.05,p.y); p.y*=1.+.08*beat;
    p.xz+=vec2(sin(seconds*.7-low*4.+offset*9.),cos(seconds*.6-low*3.+offset*5.))*.10*low;`;
  const make = (line, strength) => new T.ShaderMaterial({
    uniforms:{ ...shared, offset:{ value:0 } }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:`uniform float seconds; attribute float offset_; varying float rim,far; varying vec3 at; void main(){
      float offset=offset_; vec3 p=position; ${move}
      vec4 v=modelViewMatrix*instanceMatrix*vec4(p,1.); far=length(v.xyz); at=position;
      rim=${line ? '1.' : 'pow(1.-abs(dot(normalize(normalMatrix*mat3(instanceMatrix)*normal),normalize(v.xyz))),2.2)'}; gl_Position=projectionMatrix*v; }`,
    fragmentShader:`uniform float day; varying float rim,far; varying vec3 at; void main(){
      float folds=.6+.4*cos(atan(at.z,at.x)*12.);
      gl_FragColor=vec4(vec3(.30,.62,.46)*(.05+day)*rim*${line ? '1.' : 'folds'}*${strength}*exp(-far*.075)*smoothstep(1.,2.5,far)${line ? '*smoothstep(-1.05,0.,at.y)' : ''},1.); }`,
  });
  const places = Array.from({ length:16 }, () => ({ at:[-26+random()*46, -16+random()*15, 6+random()*60], size:.55+random()*.9, own:random() })), pose = new T.Object3D();
  const own = new T.InstancedBufferAttribute(new Float32Array(places.map(p => p.own)), 1);
  dome.setAttribute('offset_', own);
  const hoods = new T.InstancedMesh(dome, make(false, '.55'), places.length), tails = new T.InstancedBufferGeometry();
  tails.setAttribute('position', strings.attributes.position);
  tails.setAttribute('offset_', own);
  tails.instanceCount = places.length;
  const matrix = new T.InstancedBufferAttribute(new Float32Array(places.length*16), 16), lines = new T.LineSegments(tails, make(true, '.16'));
  lines.material.vertexShader = lines.material.vertexShader.replace('attribute float offset_;', 'attribute float offset_; attribute vec4 m0,m1,m2,m3;').replace('instanceMatrix', 'mat4(m0,m1,m2,m3)');
  const shared4 = new T.InstancedInterleavedBuffer(matrix.array, 16);
  [0,1,2,3].forEach(i => tails.setAttribute('m'+i, new T.InterleavedBufferAttribute(shared4, 4, i*4)));
  hoods.frustumCulled = lines.frustumCulled = false;
  scene.add(hoods, lines);
  return time => {
    places.forEach(({ at, size, own:o }, i) => {
      pose.position.set(at[0]+.045*time+Math.sin(time*.08+o*6)*1.2, at[1]+.7*Math.sin(time*.06+o*9), at[2]+Math.cos(time*.05+o*4));
      pose.rotation.set(.28*Math.sin(time*.11+o*7), o*6.28, .28*Math.cos(time*.09+o*5));
      pose.scale.setScalar(size);
      pose.updateMatrix();
      hoods.setMatrixAt(i, pose.matrix);
      pose.matrix.toArray(matrix.array, i*16);
    });
    hoods.instanceMatrix.needsUpdate = shared4.needsUpdate = true;
  };
}

export async function reefLife(scene, rest) {
  const [made, rock, growth] = await Promise.all([shapes('reef-life', rest), picture('reef-rock'), picture('reef-growth')]), maps = { rockMap:{ value:rock }, growthMap:{ value:growth } };
  const skins = Object.fromEntries(Object.keys(kinds).map(kind => [kind, skin(kind, maps)]));
  const beds = Object.entries(made.about.places).map(([name, places]) => {
    const kind = name.split('-')[0];
    return bed(scene, [made[name+'-0'], made[name+'-1']], skins[kind], places, kinds[kind].far, kind !== 'tuft');
  });
  const fish = shoals(scene);
  const drift = bells(scene), view = new T.Frustum(), seen = new T.Matrix4(), eye = new T.Vector3(), ahead = new T.Vector3();
  // What is in the picture is chosen anew only when the camera has moved half a metre or turned by about two degrees. Until then the margins of the beds are enough.
  let chosen;
  return ({ time, camera, way, fineness = 2 }) => {
    eye.copy(camera.position).multiplyScalar(2).round().multiplyScalar(.5);
    camera.getWorldDirection(ahead).multiplyScalar(25).round();
    const now = [...eye, ...ahead, fineness, Math.round(camera.fov), way[0].x].join();
    fish.count = Math.round(fish.instanceMatrix.count*[.35,.7,1][fineness]);
    if (now !== chosen) {
      chosen = now;
      view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const show of beds) show(eye, view, fineness, way);
    }
    drift(time);
  };
}

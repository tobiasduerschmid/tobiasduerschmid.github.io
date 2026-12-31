// The telescope: a net of cables in triangles round a great knot, and from every crossing a taut line of glass eyes, down into the dark.
import { opticsSize, film } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { inGlass } from './recording-mirror.mjs';
import { model } from './assets.mjs';
import { sequence } from './sea.mjs';
import { NET, knotTurn, spokeLamp, metalwork, deepLight, workLamps } from './detector-light.mjs';
import { ropes } from './detector-rope.mjs';
import { halos, shafts } from './detector-water.mjs';
import { arrayCrew, WORKPLACE } from './detector-crew.mjs';

const SIDE = 7, REACH = 104, EYES = 30, APART = 3.3, FIRST = 3.4;

// Distances in metres. Near and middle choose a solid mesh for a whole
// pass. The last two control continuous fades into the water.
const playback = [
  { near:2.2, middle:6, far:18, glass:6 },
  { near:2.4, middle:10, far:30, glass:10 },
  { near:3.2, middle:24, far:70, glass:20 },
];
const recording = { near:7, middle:32, far:87, glass:26 };

/** The eye that comes closest to the camera. */
export const HERO = new T.Vector3(SIDE*Math.sqrt(3)/2, NET.height - FIRST - APART*4, 38.5);

/** The crossings of the net. Under the twelve spokes there are no lines: these are the ways through the telescope. */
function crossings() {
  const all = [];
  for (let i = -26; i <= 26; i++) for (let j = -18; j <= 18; j++) {
    const z = SIDE*(i + j/2), x = SIDE*j*Math.sqrt(3)/2, r = Math.hypot(x, z);
    if (r > REACH || r < 6) continue;
    const a = Math.atan2(z, x)/(Math.PI/6);
    all.push({ x, z, i, j, spoke:Math.abs(a - Math.round(a))*r*Math.PI/6 < .1 });
  }
  return all;
}

function web(points) {
  const at = new Map(points.map(point => [point.i + ' ' + point.j, point])), pieces = [], y = NET.height;
  for (const point of points) for (const [di, dj] of [[1, 0], [0, 1], [-1, 1]]) {
    const other = at.get((point.i + di) + ' ' + (point.j + dj));
    if (other) pieces.push({ from:[point.x, y, point.z], to:[other.x, y, other.z], radius:.022 });
  }
  for (let k = 0; k < 12; k++) {
    const a = k*Math.PI/6, c = Math.cos(a), s = Math.sin(a);
    // Every spoke is a bundle of three.
    for (const [side, up] of [[-.16, 0], [.16, 0], [0, .2]]) for (let r = 6.2; r < REACH; r += 14) {
      const to = Math.min(REACH, r + 14);
      pieces.push({ from:[c*r - s*side, y + up, s*r + c*side], to:[c*to - s*side, y + up, s*to + c*side], radius:.058 });
    }
    // From the knot thinner ones go to the crossings round it.
    for (const point of points) if (Math.hypot(point.x, point.z) < 15 && !point.spoke && Math.abs(Math.atan2(point.z*c - point.x*s, point.x*c + point.z*s)) < Math.PI/12) {
      const b = Math.atan2(point.z, point.x);
      pieces.push({ from:[4.95*Math.cos(b), y, 4.95*Math.sin(b)], to:[point.x, y, point.z], radius:.03 });
    }
  }
  return pieces;
}

const quarter = new T.Object3D();
export function standing(geometry, material, poses) {
  const mesh = new T.InstancedMesh(geometry, material, poses.length);
  poses.forEach((pose, i) => { quarter.position.set(0, 0, 0); quarter.rotation.set(0, 0, 0); quarter.scale.setScalar(1); pose(quarter); quarter.updateMatrix(); mesh.setMatrixAt(i, quarter.matrix); });
  mesh.computeBoundingSphere();
  return mesh;
}

/** Many copies that can change to a simpler shape: returns the mesh, and a switch. */
export function plainly(mesh, simple) {
  const full = mesh.geometry;
  mesh.userData.forms = [full, simple];
  return { mesh, simplify(yes) { mesh.geometry = yes ? simple : full; } };
}

/** Eyes at one level of detail. Which ones these are is written anew for every picture. */
function crowd(geometry, material, most) {
  const shape = new T.InstancedBufferGeometry();
  shape.index = geometry.index;
  for (const [name, attribute] of Object.entries(geometry.attributes)) shape.setAttribute(name, attribute);
  const place = new T.InstancedBufferAttribute(new Float32Array(most*4), 4).setUsage(T.DynamicDrawUsage);
  shape.setAttribute('place', place);
  shape.instanceCount = 0;
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  return { mesh, place, most, many:0 };
}
const turned = {
  declareVertex:'attribute vec4 place; uniform float alone; varying float deepAwake, deepBody;\n',
  turned:'mat3(cos(place.w*43.9823),0.,sin(place.w*43.9823),0.,1.,0.,-sin(place.w*43.9823),0.,cos(place.w*43.9823))',
  vertex:`
    { float a = place.w*43.9823; mat2 m = mat2(cos(a),sin(a),-sin(a),cos(a)); transformed.xz = m*transformed.xz; vec3 o = objectNormal; o.xz = m*o.xz; vNormal = normalMatrix*o; transformed += place.xyz; deepAwake = step(.9,fract(place.w*17.));
      deepBody = 1.-smoothstep(alone*.75,alone,distance(cameraPosition,place.xyz)); }`,
};

function glints(eyes, alone) {
  const square = new T.PlaneGeometry(2, 2), sprites = places => {
    const shape = new T.InstancedBufferGeometry();
    shape.index = square.index;
    shape.setAttribute('position', square.attributes.position);
    shape.setAttribute('place', new T.InstancedBufferAttribute(places, 4));
    shape.instanceCount = places.length/4;
    return shape;
  };
  const awake = Float32Array.from({ length:eyes.length/4 }, (_, i) => i).filter(i => eyes[4*i + 3]*17 % 1 > .89), all = sprites(eyes);
  const few = sprites(Float32Array.from([...awake].flatMap(i => [...eyes.subarray(4*i, 4*i + 4)])));
  const uniforms = { screen:{ value:1080 }, alone, ...workLamps };
  const make = which => {
    const mesh = new T.Mesh(which === 'awake' ? few : all, new T.ShaderMaterial({
      transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms,
      vertexShader:`
        attribute vec4 place; uniform float screen, alone; varying vec2 q; varying vec3 light;
        ${deepLight}
        void main() {
          vec3 c = place.xyz, eye = cameraPosition-c; float d = length(eye); eye /= d;
          ${which === 'awake' ? `
          // One eye in ten shows that it is awake: a small lamp of its own on the seam.
          float a = place.w*43.9823-.52; vec3 out_ = vec3(cos(a),.1,sin(a)); float awake = step(.9,fract(place.w*17.));
          vec3 at = c+out_*.235; light = deepLamp*awake*.62*smoothstep(-.35,.5,dot(out_,eye)); float size = .012;` : `
          vec3 way = ${which === 'knot' ? 'deepKnotWay(c)' : 'deepSpokeWay(c,0.)'};
          vec3 to = normalize(way), half_ = normalize(to+eye);
          // Water and glass are nearly alike, so little comes back, except at a flat angle.
          float back = .035+.6*pow(1.-clamp(dot(half_,eye),0.,1.),3.);
          // Where no sphere is drawn any more, its glint stands for all of it.
          float instead = smoothstep(alone*.75,alone,d); back = mix(back,.030*clamp(d/45.,.30,1.),instead);
          vec3 at = c+half_*.212; light = ${which === 'knot' ? 'deepKnotShine(way)*1.7' : 'deepSpokeShine(way)*1.1'}*back; float size = mix(.012,.12,instead);`}
          vec4 v = viewMatrix*vec4(at,1.); float least = 1.7*-v.z/(projectionMatrix[1][1]*screen), wide = max(size*2.,least);
          // A far glint covers less than a point. The film records it as a small faint disc.
          light *= 1.-vec3(.34,.19,.06)*smoothstep(22.,74.,d);
          light *= exp(-deepLoss*d*.8)*min(1.,pow(size*2./wide,1.1)*2.6)*smoothstep(1.2,4.,d);
          v.z += .05; q = position.xy; v.xy += q*wide; gl_Position = dot(light,vec3(1.)) < .0006 ? vec4(0.,0.,2.,1.) : projectionMatrix*v;
        }`,
      fragmentShader:'varying vec2 q; varying vec3 light; void main() { float r = dot(q,q); gl_FragColor = vec4(light*exp(-r*3.5)*max(0.,1.-r)*1.6,1.); }',
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.onBeforeRender = renderer => { uniforms.screen.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
    return mesh;
  };
  return ['knot', 'spoke', 'awake'].map(make);
}

/** The glass itself: clear in the middle, bright at a flat angle, with the lamps in it, fine scratches, and the picture of the other eyes that the camera of the sphere took. */
function shell(around, operator, glassUntil, signal) {
  return new T.ShaderMaterial({
    // The dishes have already drawn. Leave the front surface in depth so
    // ropes and points of light behind the rim cannot cut across the glass.
    transparent:true, depthWrite:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ around, glassUntil, signal, ...workLamps, ...operator },
    vertexShader:`
      attribute vec4 place; varying vec3 at, n, local; varying float seed, sheen; uniform float glassUntil;
      void main() {
        n = normalize(position); local = n; seed = place.w; at = position+place.xyz;
        sheen = 1.-smoothstep(glassUntil*.68,glassUntil,distance(cameraPosition,place.xyz));
        gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      varying vec3 at, n, local; varying float seed, sheen; uniform samplerCube around; uniform vec4 signal;
      ${deepLight}
      ${inGlass}
      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main() {
        vec3 eye = normalize(cameraPosition-at), m = normalize(n), mirror = reflect(-eye,m), sum = vec3(0.), way, l; float c = clamp(dot(m,eye),0.,1.);
        float back = wetReflection(c,1.76,.006);
        // Scratches of many years lie round the light, as on every polished ball.
        vec2 s = vec2(atan(local.z,local.x)*3.,local.y*3.); float sc = 0.;
        vec2 s1 = mat2(.8,.6,-.6,.8)*s*9., s2 = mat2(.3,.95,-.95,.3)*s*7.;
        float w1 = fwidth(s1.y)+.004, w2 = fwidth(s2.y)+.004;
        float a1 = fract(s1.y+.25*sin(s1.x*.7+seed*9.)), a2 = fract(s2.y+.3*sin(s2.x*.5+seed*5.));
        sc += step(.80,hash(floor(vec2(s1.x*.35,s1.y+.25*sin(s1.x*.7+seed*9.)))+seed))*smoothstep(w1*1.5,0.,abs(a1-.5))*.012/w1;
        sc += step(.84,hash(floor(vec2(s2.x*.4,s2.y+.3*sin(s2.x*.5+seed*5.)))+seed))*smoothstep(w2*1.5,0.,abs(a2-.5))*.012/w2;
        sc = min(sc,1.);
        // The pinprick of a lamp on a small eye can be narrower than a
        // pixel. Broaden both lobes by the normal variance in that pixel
        // and lower their peaks to preserve the integrated light.
        vec3 dx=dFdx(m), dy=dFdy(m);
        float variance=(dot(dx,dx)+dot(dy,dy))/24.;
        vec2 power=vec2(2600.,220.), weight=1./(1.+variance*power);
        #define LAMP(w, light) { way = w; l = light; vec3 h = normalize(normalize(way)+eye); float k = clamp(dot(m,h),0.,1.); sum += l*(dot(pow(vec2(k),power*weight),vec2(60.,.35)*weight)+pow(k,14.)*sc*.16)*(.05+back); }
        LAMP(deepSpokeWay(at,0.),deepSpokeShine(way)) LAMP(deepSpokeWay(at,1.),deepSpokeShine(way)) LAMP(deepKnotWay(at),deepKnotShine(way)) LAMP(deepCrew.xyz-at,deepShine(way,deepCrew.w,.8,11.))
        // Cross-polarize the inspection light. Suppress the direct reflection
        // over the photocathodes while leaving the oblique rim and the
        // light that reaches the metalwork inside the sphere intact.
        float inspectionReturn = 1.-smoothstep(.75,.95,c);
        LAMP(deepNear.xyz-at,deepShine(way,deepNear.w,.5,7.)*inspectionReturn)
        vec3 net=textureCube(around,vec3(-mirror.x,mirror.yz)).rgb;
        ${engrave(`
        // Follow the weak return from the second interface of the sapphire
        // wall. Trace both intersections in units of the 210 mm sphere.
        vec3 ray=refract(-eye,m,1.333/1.76);
        float projection=-dot(m,ray), radius=.188/.210;
        float travel=projection-sqrt(max(0.,projection*projection+radius*radius-1.));
        vec3 hit=m+ray*travel;
        vec3 backRay=reflect(ray,normalize(hit));
        float outward=dot(hit,backRay);
        vec3 exitFace=normalize(hit+backRay*(sqrt(outward*outward+1.-radius*radius)-outward));
        vec3 returnRay=refract(backRay,-exitFace,1.76/1.333);
        if(dot(returnRay,returnRay)>.01) {
          vec3 lining=textureCube(around,vec3(-returnRay.x,returnRay.yz)).rgb;
          net=mix(net,lining*vec3(.91,.97,1.),.18*(1.-back));
        }
        `)}
        vec4 image=reflectionOfOperator(at,m,.002+.006*sc);
        // The housing catches blue light from the net even when the
        // travelling inspection lamp is far away on the other line.
        vec3 lamp=deepNear.xyz-cameraPosition;
        float lit=clamp(deepNear.w/(2.+4.*dot(lamp,lamp)),0.,1.);
        float forward=(mat3(viewMatrix)*eye).z;
        float nearLight=1.-smoothstep(1.1,3.7,distance(cameraPosition,at));
        image*=mix(.09,1.,smoothstep(.79,.902,forward))*(1.-.36*sc);
        float returnLight=(.10+.112*lit)*nearLight*nearLight;
        sum+=net*(back*3.4+.045)*(1.-image.a);
        sum+=image.rgb*vec3(.78,1.,1.08)*(back+(1.-back)*returnLight);
        // The thick wall is seen edge on at the rim: it takes a little light away.
        float rim = 1.-smoothstep(.05,.42,c);
        // Reflected blue from the net lies inside a finer line of gold from
        // the lamp overhead. Keep the shoulder bright and the underside dark.
        float shoulder = smoothstep(-.85,.56,mirror.y);
        sum += vec3(.009,.108,.34)*pow(1.-c,2.6)*(.42+.91*shoulder);
        sum += vec3(.46,.19,.038)*rim*pow(max(0.,dot(mirror,normalize(vec3(-.35,.92,-.20)))),9.);
        // Carry the travelling pulse onto the actual glass, behind the
        // cage ribs. The amber lamp takes over as the crest dissipates.
        if (signal.w>-.034 && signal.w<.42) {
          float t=signal.w, r=distance(at,signal.xyz);
          float front=max(t,0.)*.96, width=.016+front*.13;
          float crest=(r-front)/width;
          float gain=smoothstep(-.034,0.,t)*(1.-smoothstep(.04,.42,t));
          sum+=gain*vec3(.08,.66,1.)*(exp(-crest*crest)*.056/width+exp(-r*r/.008)*.45);
        }
        // Beyond the inner radius of the shell, the view is through solid
        // sapphire. The rows behind it dissolve into the blue shoulder.
        float wall = 1.-smoothstep(.415,.55,c);
        float opacity=1.-(1.-min(1.,wall+back))*(1.-returnLight*image.a);
        gl_FragColor = vec4(deepWater(sum,distance(cameraPosition,at)),opacity)*sheen;
      }`,
  });
}

/** The eighty-eight dishes inside one sphere, set out from the one that is stored. */
function honeycomb(dish, core, directions) {
  const parts = [{ shape:core, turn:new T.Quaternion() }, ...directions.map(d => ({ shape:dish, turn:new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...d)) }))];
  const corners = parts.reduce((sum, { shape }) => sum + shape.attributes.position.count, 0), whole = new T.BufferGeometry(), index = [], v = new T.Vector3();
  const made = { position:new Float32Array(3*corners), normal:new Float32Array(3*corners), tint:new Uint8Array(4*corners), surface:new Uint8Array(4*corners) };
  let first = 0;
  for (const { shape, turn } of parts) {
    const { position, normal, tint, surface } = shape.attributes;
    for (const i of shape.index.array) index.push(first + i);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyQuaternion(turn).toArray(made.position, 3*(first + i));
      v.fromBufferAttribute(normal, i).applyQuaternion(turn).toArray(made.normal, 3*(first + i));
    }
    made.tint.set(tint.array, 4*first);
    made.surface.set(surface.array, 4*first);
    first += position.count;
  }
  for (const [name, values] of Object.entries(made)) whole.setAttribute(name, new T.BufferAttribute(values, values instanceof Uint8Array ? 4 : 3, values instanceof Uint8Array));
  return whole.setIndex(index);
}

// The light of the far spokes scattered into the open water. Fixed to the
// net so the camera turns into this glow as it comes below the lamp plane.
function farLight() {
  const field = new T.Mesh(new T.SphereGeometry(1,24,12), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, transparent:true, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(ray,1.)).xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      void main() {
        vec3 d=normalize(ray);
        float deep=1.-smoothstep(-330.,-275.,cameraPosition.y);
        float high=smoothstep(-.41,.33,d.y);
        float arc=dot(d,normalize(vec3(-.24,.11,-1.)));
        float sheen=pow(max(arc,0.),8.);
        gl_FragColor=vec4(deep*high*(vec3(.0004,.005,.038)+vec3(.0008,.029,.079)*sheen),1.);
      }`,
  }));
  field.frustumCulled = false;
  field.renderOrder = -1;
  return field;
}

export async function createArray(rest = async () => {}, operator) {
  const [eye, works] = await Promise.all([model('deep-eye'), model('deep-works')]);
  await rest();
  const dishes = honeycomb(eye.dish, eye.core, eye.about.directions);
  await rest();
  const plainDishes = honeycomb(eye.dish0, eye.core, eye.about.directions);
  await rest();
  const root = new T.Group(), points = crossings(), random = sequence(5), lines = points.filter(point => !point.spoke);
  const metal = await metalwork({ net:true });
  const around = new T.WebGLCubeRenderTarget(opticsSize(512,1024), { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter }), nothing = new T.WebGLCubeRenderTarget(4), seen = { value:nothing.texture };
  const maximum = film.ultra ? recording : playback[2];
  let detail = maximum;
  const glintsAlone = { value:detail.far }, glassUntil = { value:detail.glass };
  const response = { value:new T.Vector4(0,0,0,-1) }, answer = { value:0 };
  function signal(point, age, on) {
    response.value.set(point.x,point.y,point.z,age);
    answer.value = on;
  }
  const eyeMetal = await metalwork({
    net:true, ...turned, crusted:.6, glow:2.2, uniforms:{ deepAround:seen, alone:glintsAlone, response, answer },
    declare:'uniform samplerCube deepAround; varying float deepAwake, deepBody; uniform vec4 response; uniform float answer;\n',
    more:`
      diffuseColor.a *= deepBody;
      if (lamp) totalEmissiveRadiance *= .02+deepAwake*1.4;
      // The amber light sits deep inside, between the dishes and at the bottom of each. From there it climbs their dark gold and is soon lost.
      float deep = exp(-max(0.,length(laidAt)-.1675)/.0052); bool dish = metal > .97;
      if (!lamp && metal < .01 && laidTint.r < .02) totalEmissiveRadiance += vec3(1.,.42,.08)*(.02+.30*laidSurface.x*laidSurface.x);
      if (dish) {
        diffuseColor.rgb *= vec3(.52,.44,.22);
        // The dishes are mirrors: in them one sees the lamps and the lines all round.
        vec3 back = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); 
        vec3 seen = textureCube(deepAround,vec3(-back.x,back.yz)).rgb; seen *= seen/(seen+.25);
        totalEmissiveRadiance += laidTint*vec3(1.,.95,.58)*(seen*3.2*deepOpen+vec3(1.,.60,.20)*(deep*.40+.004));
        // The dishes themselves carry the amber response, brightest at
        // their bases and fainter up the flared gold walls.
        if (answer>0.) {
          vec3 gap=deepAt-response.xyz;
          float charge=answer*exp(-dot(gap,gap)/.076);
          totalEmissiveRadiance+=vec3(1.,.48,.09)*charge*(.24+.94*deep)*(.58+.42*deepOpen);
        }
      } else if (!lamp) diffuseColor.rgb *= .42;`,
  });
  eyeMetal.transparent = true;

  const height = k => NET.height - FIRST - APART*k, exchanged = ({ x, z }, k) => k === WORKPLACE.eye && Math.hypot(x - WORKPLACE.x, z - WORKPLACE.z) < .1;
  // Leave a diameter of open water above the passing swimmer's tail.
  // The glass, signal light and distant glint all use the same mounting.
  const mounting = ({ i, j }, k) => height(k) + (i === 3 && j === -1 && k === 3 ? .46 : 0);
  // Turn the eye so its nearest cage rib passes beside the reflected lens.
  const turnOf = ({ x, z }, k, chance) => Math.hypot(x - HERO.x, z - HERO.z) < .1 && k === 4 ? .032 : chance;
  const all = Float32Array.from(lines.flatMap(line => Array.from({ length:EYES }, (_, k) => [line.x, mounting(line, k), line.z, turnOf(line, k, random()), exchanged(line, k)])).filter(eye => !eye.pop()).flat());
  const crew = await arrayCrew(lines, height);
  root.add(crew.group, farLight());

  const twelve = Array.from({ length:12 }, (_, k) => pose => { pose.position.y = NET.height; pose.rotation.y = k*Math.PI/6; });
  const heart = new T.Mesh(works.heart, metal);
  heart.position.y = NET.height;
  const knot = plainly(standing(works.knot, metal, twelve), works.knot0);
  root.add(knot.mesh, heart);
  const hangers = plainly(standing(works.hanger, metal, points.map(({ x, z }, i) => pose => { pose.position.set(x, NET.height, z); pose.rotation.y = (i % 6)*Math.PI/3 + Math.PI/6; pose.scale.setScalar(1.1); })), works.hanger0);
  root.add(hangers.mesh);
  const lamps = Array.from({ length:12 }, (_, s) => Array.from({ length:NET.many }, (_, j) => ({ s, at:spokeLamp(s, j) }))).flat();
  root.add(standing(works.lamp0, metal, lamps.map(({ s, at }) => pose => { pose.position.copy(at); pose.rotation.y = -s*Math.PI/6 + Math.PI/2; pose.scale.setScalar(1.7); })));
  root.add(ropes([
    ...web(points),
    ...lines.map(({ x, z }) => ({ from:[x, NET.height - .3, z], to:[x, NET.height - FIRST - APART*EYES - 6, z], radius:.017 })),
  ], { net:true, cuts:4 }));

  const rich = [crowd(dishes, eyeMetal, 40), crowd(eye.cage, eyeMetal, 40)];
  const plain = [crowd(plainDishes, eyeMetal, 40), crowd(eye.cage0, eyeMetal, 40)];
  const middle = [crowd(eye.middle, eyeMetal, opticsSize(2600,all.length/4))];
  const far = [crowd(eye.far, eyeMetal, opticsSize(14000,all.length/4))];
  const glass = crowd(eye.glass, shell(seen, operator.uniforms, glassUntil, response), opticsSize(1600,all.length/4));
  glass.mesh.renderOrder = 2.5;
  const crowds = [...rich, ...middle, ...far, ...plain, glass];
  const sparks = glints(all, glintsAlone);
  root.add(...crowds.map(crowd => crowd.mesh), ...sparks, halos([
    ...lamps.map(({ at }) => ({ at, size:6.4, strength:1.8 })),
    ...Array.from({ length:12 }, (_, k) => { const a = (k + .5)*Math.PI/6; return { at:[2.78*Math.cos(a), NET.height - .56, 2.78*Math.sin(a)], size:3.6, strength:.8 }; }),
    { at:[0, NET.height, 0], size:25, strength:1.5 },
  ]));

  const frustum = new T.Frustum(), matrix = new T.Matrix4(), here = new T.Vector3();
  const add = (crowd, k) => { if (crowd.many < crowd.most) { crowd.place.array.set(all.subarray(k, k + 4), 4*crowd.many++); } };
  /** Visit the visible eyes within reach. Include the nearest just outside
   * the picture in the distance used for the operator's reflection. */
  function visibleEyes(camera, reachSquared, visit, everything = false) {
    let closest = Infinity;
    if (!everything) frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    here.setFromMatrixPosition(camera.matrixWorld);
    const planes = everything ? [] : frustum.planes;
    eyes: for (let k = 0; k < all.length; k += 4) {
      const x = all[k], y = all[k+1], z = all[k+2], away = (x - here.x)**2 + (y - here.y)**2 + (z - here.z)**2;
      if (away > reachSquared) continue;
      closest = Math.min(closest,away);
      for (const { normal, constant } of planes) if (normal.x*x + normal.y*y + normal.z*z + constant < -.45) continue eyes;
      visit(k,away);
    }
    return Math.sqrt(closest)-.21;
  }

  // Choose a single solid mesh for each eye from its closest visible
  // approach in this take. A seek or a shutter sample gets exactly the
  // same mesh. Only glass reflectance and the distant glint change in flight.
  const approach = new Float32Array(all.length/4).fill(Infinity);
  async function plan(aim, from, until, step) {
    const view = new T.PerspectiveCamera(50, 16/9, .05, 400);
    const remember = (k, away) => { approach[k/4] = Math.min(approach[k/4], away); };
    const steps = Math.ceil((until-from)/step);
    for (let i = 0; i <= steps; i++) {
      aim(view,from + (until-from)*i/steps);
      visibleEyes(view, maximum.middle**2, remember);
      if (i%4 === 3) await rest();
    }
  }

  // During adaptive playback, let newly visible eyes use the new budget.
  // Hold the shape of eyes already in view until they disappear. Neither
  // cube-map capture nor offline rendering depends on this history.
  let previous = film.ultra ? [] : Array(all.length/4).fill(null);
  let current = previous.slice(), lastTime = -Infinity;
  function sort(camera, everything = false) {
    for (const crowd of crowds) crowd.many = 0;
    const near = detail === playback[0] ? plain : rich;
    const a = detail.near**2, b = detail.middle**2, d = glassUntil.value**2;
    const remember = !film.ultra && !everything;
    const gap = visibleEyes(camera, glintsAlone.value**2, (k, away) => {
      const range = everything ? away : approach[k/4];
      const shape = (remember && previous[k/4]) || (range < a ? near : range < b ? middle : far);
      if (remember) current[k/4] = shape;
      for (const crowd of shape) add(crowd, k);
      if (away < d) add(glass, k);
    }, everything);
    if (remember) { previous.fill(null); [previous, current] = [current, previous]; }
    for (const { mesh, place, many } of crowds) { mesh.geometry.instanceCount = many; mesh.visible = many > 0; place.clearUpdateRanges(); place.addUpdateRange(0, many*4); place.needsUpdate = true; }
    return gap;
  }

  // Both descents pass many eyes before settling on one. The nearest
  // glass sets perspective, and a fast pass gives only a brief glint.
  const toward = new T.Vector3(), axis = new T.Vector3();
  function observe(camera, time, focus, speed) {
    if (!film.ultra) {
      const dt = time-lastTime;
      lastTime = time;
      const seek = dt < 0 || dt > .5;
      if (seek) previous.fill(null);
      const blend = seek ? 1 : 1-Math.exp(-dt*7);
      glintsAlone.value = T.MathUtils.lerp(glintsAlone.value,detail.far,blend);
      glassUntil.value = T.MathUtils.lerp(glassUntil.value,detail.glass,blend);
    }
    const gap = sort(camera);
    const range = toward.subVectors(camera.position,focus).length();
    camera.getWorldDirection(axis).negate().lerp(toward.normalize(),1-T.MathUtils.smoothstep(range,2,5));
    const steady = 1-.92*T.MathUtils.smoothstep(speed,1.2,4);
    operator.update(camera,time,steady*(1-T.MathUtils.smoothstep(gap,6,11)),gap,{ axis });
  }

  // The beams themselves are faint; one sees them mostly by what answers in them.
  const beams = shafts([0, Math.PI].flatMap(a => [-.10, 0, .10].map(off => ({ at:[3*Math.cos(a), 0, 3*Math.sin(a)], to:[84*Math.cos(a + off), -17, 84*Math.sin(a + off)], wide:9, strength:.085, colour:[.24, .46, .66] }))));
  beams.mesh.position.y = NET.height - 2;
  root.add(beams.mesh);
  function work(seconds) {
    crew.work(seconds);
    beams.seconds.value = seconds;
    // Ease the scanning beam as it reaches the foreground string so it travels
    // across the glass throughout the push in, without abruptly going dark.
    const slowing = Math.max(0, seconds - 18);
    knotTurn.value = T.MathUtils.degToRad(206 - 15.6*(seconds - 12.5 - .074*slowing**2));
    beams.mesh.rotation.y = -knotTurn.value;
  }

  /** Takes, once, the picture that the glass reflects at which the camera stops: all the others round it. */
  async function mirror(renderer, scene, rest, focus = HERO) {
    const camera = new T.CubeCamera(.5, 200, around);
    camera.position.copy(focus);
    camera.updateMatrixWorld();
    sort(camera, true);
    glass.mesh.visible = false;
    await rest();
    camera.update(renderer, scene);
    seen.value = around.texture;
  }
  function refine(fineness) {
    detail = film.ultra ? recording : playback[fineness];
    for (const part of [knot, hangers]) part.simplify(fineness < 2);
    sparks[1].visible = fineness > 0;
    crew.refine(fineness);
  }
  // Only the complete, static list can be used for navigation. Render
  // buffers can be just as large but contain only what's in this frame.
  return { root, eyes:new T.BufferAttribute(all,4), plan, observe, mirror, work, refine, signal, dispose() { around.dispose(); nothing.dispose(); } };
}

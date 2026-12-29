// The hall of the Architects in the rough film: their rows, the dark ring, the reflection of another universe, the row of trials, the Skeptic with its seagrass, the last evening,
// and a few minutes later. The hall comes from reflection-hall.mjs, the light is the calculated one of first-light.mjs, which is made for the camera HOME.
import * as T from '/three/three.module.js';
import { firstLight } from './first-light.mjs';
import { gimbal, greatRing, hall, thrown } from './reflection-hall.mjs';
import { painted } from './draft-worlds.mjs';
import { builder, crowd, ease, facing, halo, littleLamp, look, lots, mix, overlay, seagrass, stands, v3, way, write } from './draft-kit.mjs';

const middle = v3(-1.5, 10.7, -11), home = { at:[5.8, 4.4, 17], to:[.1, 9.3, -9] }, railZ = 12.4, railY = 3.45, lampAt = [3.2, railY + .42, railZ];
const lines = (places, material) => { const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(places, 3)); return new T.LineSegments(shape, material); };
const glowing = () => new T.LineBasicMaterial({ color:0x000000, transparent:true, blending:T.AdditiveBlending, depthWrite:false, fog:false });
/** Six-sided cells, as lines: round the hall with this RADIUS, or flat. */
function honeycomb(cell, columns, rows, place) {
  const places = [];
  for (let row = 0; row < rows; row++) for (let i = 0; i < columns; i++) { const corner = k => { const t = Math.PI*(k/3 + 1/6); return place(i + (row % 2)/2 + Math.cos(t)/Math.sqrt(3), row*cell*1.5 + cell*Math.sin(t)); }; for (let k = 0; k < 6; k++) places.push(...corner(k), ...corner(k + 1)); }
  return lines(places, glowing());
}

/** The other side of the ring: a bright night over a warm, clear sea without an end. The ring stands in the middle, at height 0. */
async function paradise() {
  const root = new T.Group(), lot = lots(41), picture = new Image(), sheet = Object.assign(document.createElement('canvas'), { width:1024, height:1024 }), pen = sheet.getContext('2d'), level = -3.2; picture.src = '/assets/stills/gravity.jpg'; await picture.decode();
  pen.drawImage(picture, picture.naturalWidth*.21875, 0, picture.naturalWidth*.5625, picture.naturalHeight, 0, 0, 1024, 1024); const edge = pen.createRadialGradient(512, 512, 250, 512, 512, 510); edge.addColorStop(0, '#000'); edge.addColorStop(1, 'transparent'); pen.globalCompositeOperation = 'destination-in'; pen.fillStyle = edge; pen.fillRect(0, 0, 1024, 1024);
  const map = new T.CanvasTexture(sheet); map.colorSpace = T.SRGBColorSpace; const heavens = [];
  const places = [], colours = []; for (let i = 0; i < 5200; i++) { const a = 6.283*lot(), up = Math.pow(lot(), 1.25)*1.45 + .01, own = .25 + 1.5*lot()**4, warm = lot() < .35; places.push(900*Math.cos(up)*Math.cos(a), 900*Math.sin(up), 900*Math.cos(up)*Math.sin(a)); colours.push(...(warm ? [1.2, .95, .65] : [.75, .90, 1.3]).map(v => v*own)); }
  const stars = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(places, 3)).setAttribute('color', new T.Float32BufferAttribute(colours, 3)), dot = halo(new T.Color(1, 1, 1), 1).material.map;
  const dome = new T.Mesh(new T.SphereGeometry(1100, 32, 20), new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, vertexShader:'varying vec3 at; void main(){ at=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:'varying vec3 at; void main(){ float up=abs(normalize(at).y); gl_FragColor=vec4(mix(vec3(.030,.075,.27),vec3(.004,.010,.062),smoothstep(0.,.42,up)),1.); }' })); dome.renderOrder = -9; root.add(dome);
  for (const [mirrored, share] of [[1, 1], [-1, .55]]) { const half = new T.Group(); half.scale.y = mirrored; half.position.y = level*(1 - mirrored); for (const [x, y, z, wide, turn, strong] of [[90, 250, -880, 1050, -.5, .95], [-260, 330, 860, 900, .9, .60]]) { const card = new T.Mesh(new T.PlaneGeometry(wide, wide*.62), new T.MeshBasicMaterial({ map, transparent:true, blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide, fog:false, color:new T.Color(strong*share, strong*share, 1.15*strong*share) })); card.position.set(x, y, z); card.lookAt(0, 0, 0); card.rotateZ(turn); card.renderOrder = -8; half.add(card); heavens.push(card); }
    const points = new T.Points(stars, new T.PointsMaterial({ map:dot, size:17, vertexColors:true, transparent:true, opacity:share, blending:T.AdditiveBlending, depthWrite:false, fog:false })); points.renderOrder = -7; points.frustumCulled = false; half.add(points); heavens.push(points); root.add(half); }
  const sea = new T.Mesh(new T.PlaneGeometry(2200, 2200).rotateX(-Math.PI/2), new T.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ time:{ value:0 } }, vertexShader:'varying vec3 at; void main(){ vec4 w=modelMatrix*vec4(position,1.); at=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader:`uniform float time; varying vec3 at; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ float far=length(at.xz-cameraPosition.xz), a=n(at.xz*vec2(.35,.9)+vec2(time*.25,time*.5)), b=n(at.xz*vec2(.9,2.3)-vec2(time*.4,time*.3)), wide=n(at.xz*vec2(.02,.09)+time*.05), fade=exp(-far*.012); float web=pow(1.-abs(a+b-1.),9.)*fade;
      vec3 warm=vec3(.010,.17,.20), deep=vec3(.007,.032,.14), c=mix(warm,deep,smoothstep(4.,120.,far)); c+=vec3(.22,.75,.72)*web*.20; float path=exp(-pow((at.x-at.z*-.10)/(24.+.22*far),2.)); float shines=pow(mix(a*b*1.5,wide,smoothstep(40.,260.,far)),2.2)*(.30+1.1*path); c+=vec3(.55,.70,1.)*shines*.55; gl_FragColor=vec4(c,.66+.2*shines); }` })); sea.position.y = level; sea.renderOrder = -5; root.add(sea);
  const ring = new T.Group(); ring.add(new T.Mesh(new T.TorusGeometry(11.2, .42, 10, 96), new T.MeshBasicMaterial({ color:new T.Color(4.5, 3.6, 6), fog:false })), new T.Mesh(new T.CircleGeometry(11.0, 64), new T.MeshBasicMaterial({ color:new T.Color(.9, .55, 1.5), side:T.DoubleSide, fog:false }))); const shine = halo(new T.Color(.55, .42, .95), 80); shine.material.fog = false; ring.add(shine); root.add(ring);
  return { root, level, shows(time) { sea.material.uniforms.time.value = time; heavens.forEach((one, i) => { if (one.isPoints) one.rotation.y = .0035*(time - 255); }); } };
}

export async function createHall() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(46, 16/9, .1, 200), lot = lots(23), light = await firstLight({ size:'live' });
  const source = v3(...light.plan.source), axis = v3(...light.plan.axis), along = metres => source.clone().addScaledVector(axis, metres);
  scene.background = new T.Color(0x010006);
  scene.fog = new T.FogExp2(0x04010c, .012);
  // The light can take another colour: DYE, and how much of it.
  const dye = { value:v3(1, 1, 1) }, dyed = { value:0 };
  light.root.traverse(({ material }) => { if (!material) return; Object.assign(material.uniforms, { dye, dyed }); material.fragmentShader = material.fragmentShader.replace('uniform float moment', 'uniform vec3 dye; uniform float dyed, moment').replace('gl_FragColor=vec4(c*(', 'c=mix(c,dot(c,vec3(.35,.45,.20))*dye,dyed); gl_FragColor=vec4(c*('); });

  const device = new T.Group(), room = hall({ wide:27, high:36 }), ring = greatRing(11.4, [along(4), along(20)]), crystal = new T.Mesh(new T.IcosahedronGeometry(.13, 2), new T.MeshBasicMaterial());
  device.position.copy(source); device.quaternion.setFromUnitVectors(v3(1, 0, 0), axis); device.add(gimbal(1), crystal);
  ring.position.copy(middle); ring.rotation.y = .16;
  const round_ = Math.round(2*Math.PI*24.6/(2.3*Math.sqrt(3))), cells = honeycomb(2.3, round_, 9, (i, y) => { const a = i*2*Math.PI/round_; return [24.6*Math.sin(a), 1 + y, 24.6*Math.cos(a)]; });
  const bar = new T.Mesh(new T.CylinderGeometry(.13, .13, 60, 6).rotateZ(Math.PI/2), new T.MeshStandardMaterial({ color:0x5a4a70, roughness:.5, metalness:.5 }));
  bar.position.set(0, railY, railZ);
  const posts = Array.from({ length:11 }, (_, i) => { const post = new T.Mesh(new T.CylinderGeometry(.09, .09, railY, 6), bar.material); post.position.set(-25 + 5*i, railY/2, railZ); return post; });
  const rim = new T.Mesh(new T.TorusGeometry(11.4, .13, 6, 120), new T.MeshBasicMaterial({ fog:false })); rim.position.copy(middle); rim.rotation.y = .16;
  // A world in the great ring.
  const world = painted(), disc = new T.Mesh(new T.CircleGeometry(11.1, 64), new T.MeshBasicMaterial({ map:world.map, transparent:true, fog:false, depthWrite:false })); disc.position.copy(middle).add(v3(0, 0, -.6)); disc.rotation.y = .16; disc.renderOrder = 2;
  const big = new T.Group(); big.add(room.root, device, ring, rim, cells, bar, ...posts, disc, light.root); scene.add(big);

  const key = new T.SpotLight(0xffc27a, 0, 0, 1.22, .35, 2), born = new T.PointLight(0xffb050, 0, 0, 2), much = new T.PointLight(0xffc88a, 0, 0, 2), old = new T.PointLight(0x4c86ff, 0, 0, 2), violet = new T.HemisphereLight(0x5a34b0, 0x0a0614, .5), front = new T.PointLight(0x8a5cff, 60, 40, 2);
  key.position.copy(along(9)); key.target.position.set(6, -1, 9); key.map = thrown(lots(77), 512, 700); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 1; key.shadow.camera.far = 70; key.shadow.bias = -.0008;
  born.position.copy(along(.9)); much.position.copy(along(10)); old.position.copy(along(20)).add(v3(0, 1.5, 0)); front.position.set(0, 14, 6);
  scene.add(key, key.target, born, much, old, violet, front);

  // --- Who is there ---
  const architect = builder({ seed:3 }), skeptic = builder({ seed:14 }), few = crowd({ count:36, kind:'architects', seed:12 }), all = crowd({ count:240, kind:'architects', seed:12 });
  const rows = (many, wide, first, deep) => Array.from({ length:many }, (_, i) => { const row = Math.floor(i/wide), x = (i % wide - (wide - 1)/2)*2.75; return [x + (row % 2)*1.3, 1.9 + .62*row, first - deep*row]; }), fewAt = rows(36, 12, 4, 3.0);
  /** All look the same way: to the ring, or TO somebody. */
  // Nobody holds still, and nobody is quite like the next: some lean over to their neighbour, some look up, some turn half away.
  const place = (school, seats, to, time = 0) => seats.forEach((seat, i) => {
    const one = k => Math.sin(i*k + k*k), at = [seat[0] + .30*one(5.1) + .10*Math.sin(time*.45 + i*1.7), seat[1] + .22*one(3.3) + .12*Math.sin(time*.7 + i*2.3), seat[2] + .35*one(7.7)], nose = (to ? v3(...to) : middle.clone()).sub(v3(...at)); if (!to) nose.setX(0); nose.normalize();
    const talks = i % 7 === 2 ? .85 : i % 7 === 3 ? -.85 : 0, aside = to ? 0 : .30*one(4.7) + talks*ease(-.3, .5, Math.sin(time*.33 + Math.floor(i/7))) + .08*Math.sin(time*.6 + i), up = .26*one(2.9), size = 1.06 + .15*one(6.1);
    school.stand(i, to ? facing(at, [nose.x + .12*one(4.7), .55 + up*.6, nose.z*.8], [-.2*nose.x, .75, .62], size) : facing(at, [aside, nose.y + .45 + up, nose.z*.8], [-.35*aside + .10*one(8.3), .8, .62], size));
  });
  place(few, fewAt);
  // On the last evening they stand before the ring, close together, hundreds of them.
  const crowded = rows(240, 24, 7.0, 1.35).map(([x, y, z], i) => [x*.60, y + .25 + .12*Math.sin(i*2.7), z + .3*Math.sin(i*1.9)]), share = i => Math.abs(Math.sin(i*12.9898)*43758.5453) % 1;
  // Whoever has gone in is a small light behind the ring.
  const inside_ = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(crowded.flatMap((_, i) => { const a = 6.283*share(i), r = 9.6*Math.sqrt(share(i + 500)); return [r*Math.cos(a), 1.6 + .82*r*Math.sin(a), .15]; }), 3)).setAttribute('color', new T.Float32BufferAttribute(new Float32Array(720), 3)), new T.PointsMaterial({ map:halo(new T.Color(1, 1, 1), 1).material.map, size:1.15, vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false })); inside_.position.copy(disc.position); inside_.rotation.copy(disc.rotation); inside_.renderOrder = 3; inside_.frustumCulled = false; scene.add(inside_);
  // On the other side everybody is a swimmer with a light that one sees from far away.
  const beyond = await paradise(), far = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(720), 3)), new T.PointsMaterial({ map:inside_.material.map, color:new T.Color(1.7, 1.0, 2.8), size:4.6, transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false })); far.frustumCulled = false; far.renderOrder = 4; scene.add(beyond.root, far);
  /** They swim out of the ring and away from each other over the sea, for so many SECONDS now. */
  function spreads(seconds, time) {
    crowded.forEach((_, i) => {
      const wide = 2*share(i + 90) - 1, out = 4 + seconds*(4.5 + 8.5*share(i + 300)), low = ease(6, 46, out), at = v3(9*wide*(1 - low) + wide*(9 + .52*out)*low, mix(7*(2*share(i + 700) - 1), beyond.level + .55 + .25*Math.sin(time*.8 + i), low), -out), nose = v3(.55*wide, .10 + .08*Math.sin(time + i), -1);
      all.stand(i, facing(at.toArray(), nose.toArray(), [0, 1, .25], .95)); far.geometry.attributes.position.setXYZ(i, at.x, at.y + .2, at.z);
    });
    far.geometry.attributes.position.needsUpdate = true;
  }
  /** They go in, the nearest to the ring first and in groups, all between FROM and TO. */
  function enters(time, from, to) {
    const colour = inside_.geometry.attributes.color, target = v3();
    crowded.forEach((seat, i) => {
      const row = Math.floor(i/24), place_ = Math.floor(Math.min(.999, .75*(9 - row)/9 + .25*share(i + 40))*7)/7, starts = mix(from, to - 2.3, place_ + .055*share(i)), t = ease(starts, starts + 2.3, time), light_ = time - starts - 1.9;
      target.fromBufferAttribute(inside_.geometry.attributes.position, i).applyMatrix4(inside_.matrixWorld);
      const at = v3(seat[0] + .08*Math.sin(time*.5 + i), seat[1] + .10*Math.sin(time*.8 + i*2.3), seat[2]).lerp(target, t); at.y += 1.5*Math.sin(Math.PI*t)*(1 - t);
      all.stand(i, facing(at.toArray(), [.22*Math.sin(i*4.7)*(1 - t) + .5*t*(target.x - seat[0])/12, .85 - .2*t + .15*Math.sin(i*2.9), -.75 - .5*t], [.08*Math.sin(i*8.3), .8, .62], Math.max(.001, (.92 + .12*Math.sin(i*6.1))*(1 - .93*t)*(1 - ease(.96, 1, t)))));
      const shines = ease(0, .3, light_)*(1 + 2.6*Math.exp(-Math.max(0, light_)*2.2)); colour.setXYZ(i, .95*shines, .62*shines, 1.5*shines);
    });
    colour.needsUpdate = true;
  }
  const lamp = littleLamp(.42, { crooked:true }), grass = seagrass(1.1, { blades:26, seed:5, light:1.7 });
  scene.add(architect.root, skeptic.root, few.root, all.root, lamp.root, grass.root); scene.attach(lamp.light);
  architect.wear({ architects:1 }, 1.7); skeptic.wear({ skeptics:1 }, 1.8);
  const silt = new T.BufferGeometry(); silt.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length:900 }, () => [36*lot() - 18, 13*lot(), 30*lot() - 14]).flat(), 3));
  const dust = new T.Points(silt, new T.PointsMaterial({ color:0x9a8ad0, size:.05, transparent:true, opacity:.7, depthWrite:false, blending:T.AdditiveBlending })); big.add(dust);
  // The white ray that goes in, and a young universe that closes itself off.
  const from = v3(7.6, 3.9, 12.6), ray = new T.Mesh(new T.CylinderGeometry(.035, .035, 1, 6).translate(0, .5, 0), new T.MeshBasicMaterial({ color:new T.Color(5, 5.4, 6), fog:false })), hit = halo(new T.Color(1.6, 1.8, 2.2), 5);
  hit.material.fog = false; hit.position.copy(source); ray.position.copy(from); ray.quaternion.setFromUnitVectors(v3(0, 1, 0), source.clone().sub(from).normalize());
  const bubble = new T.Mesh(new T.SphereGeometry(1, 40, 24), new T.ShaderMaterial({ uniforms:{ tint:{ value:v3(1, 1, 1) } }, transparent:true, depthWrite:false, blending:T.AdditiveBlending, vertexShader:'varying vec3 n, v; void main(){ vec4 e=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-e.xyz); gl_Position=projectionMatrix*e; }', fragmentShader:'uniform vec3 tint; varying vec3 n, v; void main(){ float r=1.-abs(dot(n,v)); gl_FragColor=vec4(tint*(.05+1.6*r*r*r*r),1.); }' }));
  scene.add(ray, hit, bubble);

  // --- The gallery: ring beside ring -----------------------------------------------------------------------------------------------
  const gallery = new T.Group(), step = 10, high = 300, bronze = new T.MeshStandardMaterial({ color:0x7a5a38, roughness:.45, metalness:.7, emissive:0x2a1808, emissiveIntensity:.6 });
  gallery.position.y = high; scene.add(gallery);
  const grid = honeycomb(1.5, 60, 16, (i, y) => [-34 + 1.5*Math.sqrt(3)*i, y - 14, -9]); gallery.add(grid);
  const rings = Array.from({ length:5 }, (_, i) => { const own = painted(), group = new T.Group(), shown = new T.Mesh(new T.CircleGeometry(3.42, 56), new T.MeshBasicMaterial({ map:own.map, fog:false })); group.add(new T.Mesh(new T.TorusGeometry(3.6, .20, 10, 72), bronze), new T.Mesh(new T.TorusGeometry(3.86, .06, 8, 72), bronze), shown); for (let k = 0; k < 12; k++) { const knob = new T.Mesh(new T.SphereGeometry(.17, 12, 8), bronze), a = k*Math.PI/6; knob.position.set(3.86*Math.cos(a), 3.86*Math.sin(a), .06); group.add(knob); } group.position.x = step*i; gallery.add(group); return { ...own, group, shown }; });
  const many = Array.from({ length:84 }, (_, i) => [-26 + 6.4*(i % 14) + 3.2*(Math.floor(i/14) % 2), -9.5 + 5.6*Math.floor(i/14), -7.6]), small = new T.InstancedMesh(new T.TorusGeometry(2.0, .10, 6, 36), bronze, many.length), sparks = many.map(([x, y, z], i) => { const spark = halo(new T.Color(...[[1, .75, .35], [.45, .65, 1], [.8, .5, 1]][i % 3]), 5.2); spark.material.fog = false; spark.position.set(x, y, z + .1); gallery.add(spark); return spark; });
  many.forEach((at, i) => small.setMatrixAt(i, new T.Matrix4().setPosition(...at))); gallery.add(small);
  // Three threads with a bead each: what one can choose.
  const threads = [0, 1, 2].map(i => { const thread = new T.Mesh(new T.CylinderGeometry(.018, .018, 6.4, 6), new T.MeshBasicMaterial({ color:0x8a6cc8 })), bead = new T.Mesh(new T.SphereGeometry(.26, 24, 16), new T.MeshBasicMaterial()), shine = halo(new T.Color(...[[.8, .55, 1], [1, .75, .35], [.3, .9, .85]][i]), 1.6); shine.material.fog = false; gallery.add(thread, bead, shine); return { thread, bead, shine }; });
  const workers = [31, 37, 43].map(seed => builder({ seed, size:1 })); for (const one of workers) { one.wear({ architects:1 }, 1.8); gallery.add(one.root); }
  const inside = new T.PointLight(0xffd9a0, 0, 30, 2); gallery.add(inside);
  const beads = (x, values, active) => threads.forEach(({ thread, bead, shine }, i) => { const at = [x + 4.75 + .85*i, 0, .5], on = active === i ? 1 : 0; thread.position.set(...at); bead.position.set(at[0], -2.4 + 4.8*values[i], at[2]); shine.position.copy(bead.position); shine.scale.setScalar(1.3 + 1.3*on); bead.material.color.setRGB(...[[.8, .55, 1], [1, .75, .35], [.3, .9, .85]][i]).multiplyScalar(.9 + 2.2*on); });
  const named = (names, shares) => page.draw(pen => threads.forEach(({ thread }, i) => { const at = thread.position.clone().add(v3(0, high - 3.65, 0)).project(camera); write(pen, names[i], 640 + 640*at.x, 360 - 360*at.y, 22, ['#d9b8ff', '#ffd58a', '#8ff0dd'][i], shares[i]); }));
  const page = overlay(scene, camera);

  scene.traverse(item => { if (item.isMesh && item.material.isMeshStandardMaterial && item.userData.throwsShadow !== false) item.receiveShadow = true; });
  scene.userData.look = { exposure:1, shade:0, haze:0, lampHaze:0, bloom:1.1, vignette:1, grain:.6 };

  // --- What moves ------------------------------------------------------------------------------------------------------------------
  const plainColours = [[1, .54, .20], [1, .43, .08], [1, .57, .25], [.075, .24, 1]], greenColours = [[.35, 1, .42], [.30, 1, .35], [.45, 1, .5], [.10, .9, .45]];
  /** The light of another universe SECONDS after its birth, and what it does to the hall. GREEN: dyed. */
  function shine(seconds, { stands = 1.5, number = 0, counted, green = 0, dim = 1 } = {}) {
    dyed.value = green; dye.value.set(.32, 1.45, .50);
    light.show(seconds, { stands, number, counted });
    const lamps = seconds > 0 ? light.lamps(seconds) : { born:0, middle:0, old:0 };
    [key, born, much, old].forEach((one, i) => one.color.setRGB(...plainColours[i].map((v, k) => mix(v, greenColours[i][k], green))));
    key.intensity = 1500*lamps.middle*dim; born.intensity = 120*lamps.born*dim; much.intensity = 420*lamps.middle*dim; old.intensity = 700*lamps.old*dim;
    crystal.material.color.setRGB(1, .74, .42).multiplyScalar(.02 + 30*lamps.born);
    return lamps.middle;
  }
  const watcher = (time, strength) => { architect.root.visible = true; architect.root.scale.set(1.43, 1.35, 1.35); architect.root.position.set(4.0, 5.35, 7.6); architect.root.rotation.set(.97, .37, .05, 'YXZ'); architect.swim(12.4 + time*.35, { glide:.8, energy:.35, left:.57, right:.37, spread:.9, look:mix(.3, 1, strength) }); };
  const walls = (strong, green = 0) => { cells.material.color.setRGB(mix(.34, .06, green), mix(.17, .62, green), mix(.72, .24, green)).multiplyScalar(strong); rim.material.color.setRGB(mix(.55, .2, green), mix(.40, .9, green), mix(.95, .45, green)).multiplyScalar(.10 + .32*strong); };
  const hanging = (school, time, energy = .30) => { school.root.visible = true; school.swim(time, { energy, reach:.05 }); };
  const seen = (s, drift = .03) => look(camera, [home.at[0] - drift*s, home.at[1], home.at[2] - 1.4*drift*s], home.to, { fov:46 });
  const shoots = (since, to = source) => { ray.visible = since > 0 && since < .62; if (!ray.visible) { hit.visible = since >= .62 && since < 1.1; hit.material.opacity = 1 - (since - .62)/.48; hit.position.copy(to); return; } const way_ = to.clone().sub(from); ray.quaternion.setFromUnitVectors(v3(0, 1, 0), way_.clone().normalize()); ray.scale.set(1, way_.length()*Math.min(1, since/.16), 1); hit.visible = since > .16; hit.material.opacity = 1; hit.position.copy(to); };
  const works = (i, time, x, y = -2.5, z = 3.4, does = {}) => { stands(workers[i], [x, high + y, z], [-.1, .85, -.5], [0, .5, .86], 1.0); workers[i].root.position.y -= high; workers[i].swim(time + 7*i, { energy:.2, left:.6 + .3*Math.sin(time*1.7 + i), right:.45, ...does }); };
  const galleryLook = (x, y, z, to = [x, 0, 0], fov = 42) => look(camera, [x, high + y, z], [to[0], high + to[1], to[2]], { fov });

  /** The light on the other side of the ring. */
  const other = time => { big.visible = false; beyond.root.visible = far.visible = true; beyond.shows(time); scene.fog.density = .0009; camera.far = 2600; camera.updateProjectionMatrix(); violet.color.set(0x90a8ff); violet.intensity = 2.0; front.intensity = 0; key.intensity = born.intensity = much.intensity = old.intensity = 0; all.signs.material.color.setScalar(2.4); };
  const views = {
    arrive(time, s, { from:begins, cues }) {
      const waits = ease(cues.shine + 1.2, cues.dark + .6, time), [x, y, z, a, b, c] = way([begins, 15, 13, 21, -3, 8, -11], [cues.closes, 10, 9, 21, -1.2, 9.4, -10], [cues.dark + .3, ...home.at, ...home.to], [cues.light + 1, ...home.at, ...home.to])(time);
      look(camera, [x, y, z], [a, b, c], { fov:46 });
      shine(0); walls(mix(1.15, .10, waits)); violet.intensity = mix(1.5, .22, waits); front.intensity = mix(420, 14, waits);
      hanging(few, time, .10 + .22*(1 - waits)); few.signs.material.color.setScalar(mix(2.6, 1.0, waits)); watcher(time, 0);
      // A young universe: it is there, and at once it closes itself off.
      const opens = ease(cues.closes - 1.7, cues.closes - .9, time), shuts = ease(cues.closes + .35, cues.closes + 1.0, time), size = 3.4*opens*(1 - shuts); bubble.visible = size > .01; bubble.position.copy(middle); bubble.scale.setScalar(size); bubble.material.uniforms.tint.value.set(1.1, 1.0, 1.6); hit.visible = bubble.visible; hit.position.copy(middle); hit.scale.setScalar(2.4*size); hit.material.opacity = 1;
      if (!bubble.visible) { hit.scale.setScalar(5); shoots(time - cues.ray); }
    },
    light(time, s, { cues }) {
      const again = time > cues.again - .1, n = again ? ease(cues.again + .6, cues.again + 1.4, time) : 0, count = ['one', 'four', 'nine'].map(word => ease(cues[word], cues[word] + .22, time)), squares = ease(cues.squares - .1, cues.squares + .8, time);
      look(camera, home.at, home.to, { fov:46 });
      const strong = again ? shine(1.3 + .25*(time - cues.again)*ease(0, .3, time - cues.again + .1), { stands:1e9, number:n, counted:count, dim:.85 }) : shine(s);
      walls(.10 + .22*strong); violet.intensity = .22; front.intensity = 14;
      hanging(few, again ? cues.again : time, .1); few.signs.material.color.setScalar(1.2); watcher(again ? cues.again : time, strong);
      // One, four, nine: as squares of points.
      if (squares > 0) page.draw(pen => { const knots = light.plan.knots.map(group => (Array.isArray(group[0]) ? group : [group]).map(([x, y]) => [x*2/3, y*2/3])); pen.globalCompositeOperation = 'lighter'; [1, 2, 3].forEach((side, k) => { const at = [[330, 170], [520, 150], [760, 130]][k]; for (let i = 0; i < side*side; i++) { const [x0, y0] = knots[k]?.[i] ?? knots[k]?.[0] ?? at, x = mix(x0, at[0] + 40*(i % side - (side - 1)/2), squares), y = mix(y0, at[1] + 40*(Math.floor(i/side) - (side - 1)/2), squares), g = pen.createRadialGradient(x, y, 0, x, y, 20); g.addColorStop(0, `rgba(255,255,255,${squares})`); g.addColorStop(.35, `rgba(255,236,190,${.8*squares})`); g.addColorStop(1, 'rgba(255,200,120,0)'); pen.fillStyle = g; pen.fillRect(x - 20, y - 20, 40, 40); } }); });
    },
    // --- In the gallery ---
    choose(time, s, { cues }) {
      gallery.visible = true; galleryLook(1.9 - .02*s, .5, 13.2 - .06*s, [1.9, .1, 0]);
      const to = (from, a, b) => mix(a, b, ease(from, from + 1.0, time)), on = time < cues.gravity ? -1 : time < cues.star ? 0 : time < cues.sea ? 1 : 2, tight = to(cues.gravity, 0, .62)*(1 - ease(cues.gravity + 1.3, cues.gravity + 2.1, time)), burns = to(cues.star, .35, 1.3), warm = ease(cues.sea + .3, cues.sea + 2.0, time);
      if (time < cues.sea) rings[0].show('stars', time, { pull:tight, burn:burns*1.3, fog:.8 }); else rings[0].show('water', time, { warm });
      beads(0, [.35 + .45*tight/.62, to(cues.star, .3, .82), to(cues.sea, .22, .78)], on); named(['gravity', 'stars', 'sea'], [cues.gravity, cues.star, cues.sea].map(from => ease(from - .1, from + .3, time)));
      rings[1].show('stars', time, { burn:.15, fog:.2 }); inside.position.set(0, 0, 4); inside.intensity = 30; works(0, time, 3.9, -2.6, 2.6, { right:.95 }); works(1, time, -3.4, -3.0, 4.2);
    },
    trials(time, s, { cues }) {
      gallery.visible = true;
      const near = ease(cues.strong - 1.5, cues.strong - .1, time), next = ease(cues.unlit - .6, cues.unlit + .5, time), last = ease(cues.number - .5, cues.number + .7, time), x = mix(mix(step, 2*step, next), 3*step + 1.6, last);
      galleryLook(mix(15, x, near), mix(3.4, .3, near), mix(34, 13, near), [mix(15, x, near), mix(2.2, 0, near), 0]);
      const falls = ease(cues.strong + .9, cues.strong + 2.0, time); rings[1].show('stars', time, { pull:falls, burn:2.2*(1 - ease(cues.strong + 1.9, cues.strong + 2.2, time)), fog:1.6*(1 - falls), red:1 });
      rings[2].show('stars', time, { burn:.16*Math.max(0, Math.sin((time - cues.unlit)*2.2))*(time > cues.unlit && time < cues.unlit + 1.5 ? 1 : 0), fog:.12 });
      page.draw(pen => { write(pen, 'gravity too strong', 640, 92, 34, '#ffb39c', ease(cues.strong + .4, cues.strong + .8, time)*(1 - ease(cues.unlit - .5, cues.unlit - .2, time))); write(pen, 'no star ever lit up', 640, 92, 34, '#a9b8d8', ease(cues.unlit + .5, cues.unlit + .9, time)*(1 - ease(cues.number - .4, cues.number - .1, time))); });
      const better = ease(cues.number + 1.5, cues.number + 3.0, time); rings[3].show('stars', time, { pull:.25*(1 - better), burn:mix(.4, 2, better), fog:mix(.3, 1.4, better) }); beads(3*step, [mix(.75, .45, better), mix(.3, .7, better), .4], better > 0 && better < 1 ? 0 : -1);
      inside.position.set(mix(x, 15, 1 - near), 0, 4); inside.intensity = 26; works(0, time, 3*step + 3.9, -2.6, 2.6, { right:.6 + .35*Math.sin(time*2) }); works(1, time, step - 3.2, -3.1, 4.0); works(2, time, 2*step + 3.0, -3.2, 4.4);
    },
    /** Into the ring that is perfect for them, until its picture fills the screen. */
    paradise(time, s, { duration, from, cues }) {
      gallery.visible = true; const u = Math.min(1, s/duration), stage = ease(cues.clear - .5, cues.clear + .7, time) + ease(cues.star - .6, cues.star + .8, time) + ease(cues.night - .6, cues.night + 1.0, time);
      const z = way([from, 13.5], [cues.clear, 9.6], [cues.star, 6.2], [cues.night, 4.7], [from + duration + .5, 3.1])(time)[0]; galleryLook(4*step - .5*(1 - u), .35*(1 - u), z, [4*step, .1*(1 - u), 0]);
      const comes = ease(.1, 1.5, s); rings[4].show('paradise', time, { stage }); rings[4].shown.material.color.setScalar(.12 + mix(1.12, 1.35, ease(2.2, 3, stage))*comes); rings[3].show('stars', time, { burn:.7, fog:.3 });
      inside.position.set(4*step, .6, 3.2); inside.intensity = 60*comes; const aside = ease(cues.clear - .5, cues.star, time); works(0, time, 4*step - 2.3 - 1.6*aside, -2.5 - .5*aside, 3.3, { left:.5, right:.7, look:.4 }); works(1, time, 4*step + 2.2 + 1.6*aside, -2.9 - .5*aside, 3.0, { look:.4 }); works(2, time, 4*step + .1, -3.5 - 1.4*aside, 4.0, { left:.3, right:.3, look:.5 });
    },
    // --- In the hall ---
    /** The Skeptic comes forward among the violet ones, with seagrass in its hand. */
    asks(time, s, { cues }) {
      const comes = ease(cues.comes - .3, cues.comes + 2.0, time); look(camera, [home.at[0] - .06*s, home.at[1], home.at[2] - .04*s], home.to, { fov:46 }); shine(0); walls(.8); violet.intensity = 1.2; front.intensity = 260; hanging(few, time, .28); few.signs.material.color.setScalar(2.4);
      const at = v3(12.5, 2.0, 13.8).lerp(v3(5.6, 4.7, 9.4), comes); stands(skeptic, at.toArray(), v3(-.9, .4, -.7).lerp(v3(-.35, .9, -.45), comes).toArray(), v3(.3, .8, .6).lerp(v3(.1, .5, .86), comes).toArray(), 1.45); skeptic.swim(time, { energy:mix(.9, .18, comes), left:.9, right:.25 + .2*Math.sin(time*1.6), look:.3 });
      grass.root.visible = true; grass.root.position.copy(at).add(v3(-1.05, 1.0, -.25)); grass.root.scale.setScalar(1.5); grass.waves(time);
    },
    /** With the strike a universe opens in the ring. The seagrass drifts into it, gets tiny in it, and the ring closes. */
    sends(time, s, { cues }) {
      const opens = ease(0, .9, s), shuts = ease(cues.closes - .15, cues.closes + .65, time), dark = ease(cues.closes, cues.closes + 1.2, time), goes = ease(1.5, cues.closes - .5 - (time - s), s), space = opens*(1 - shuts);
      look(camera, [home.at[0] - .36 - .5*ease(.5, 7, s), home.at[1] + .4*ease(.5, 7, s), home.at[2] - .24 - 1.4*ease(.5, 7, s)], home.to, { fov:46 }); shine(0); walls(mix(.8, .10, dark)); violet.intensity = mix(1.2, .22, dark); front.intensity = mix(260, 16, dark); hanging(few, time, .28); few.signs.material.color.setScalar(mix(2.4, 1.0, dark));
      disc.visible = space > .01; disc.scale.setScalar(Math.max(.01, space)); disc.material.opacity = 1; disc.material.color.setScalar(1.5 + 2.2*Math.exp(-s*3) + 2*shuts); world.show('stars', time, { burn:1.7, fog:1.1, pull:.9*shuts }); much.intensity = 260*space; much.color.setRGB(.55, .62, 1); bubble.visible = space > .01; bubble.position.copy(middle); bubble.scale.setScalar(11.2*space); bubble.material.uniforms.tint.value.set(.5, .5, 1.0);
      stands(skeptic, [5.6, 4.7, 9.4], [-.35, .9, -.45], [.1, .5, .86], 1.45); skeptic.swim(time, { energy:.18, left:mix(.95, .35, goes), right:.25, look:.3 });
      const hand = v3(4.55, 5.7, 9.15), deep = middle.clone().add(v3(.3, .2, .2)), at = hand.clone().lerp(deep, goes**.85); at.y += 1.3*Math.sin(Math.PI*goes); grass.root.visible = goes < .995 && shuts < .5; grass.root.position.copy(at); grass.root.scale.setScalar(mix(1.5, .55, ease(.55, 1, goes))); grass.root.rotation.set(.6*goes, 0, 1.1*Math.sin(2.4*goes)); grass.waves(time);
      if (shuts >= 1) { hit.scale.setScalar(5); shoots(time - (cues.green - .95)); }
    },
    green(time, s) {
      const strong = shine(s, { stands:1e9, green:1 }), opens = ease(.25, 1.7, s), turn = ease(1.6, 2.8, s);
      look(camera, home.at, home.to, { fov:46 }); walls(.25 + .9*strong, strong); violet.intensity = .35; violet.color.setRGB(mix(.35, .15, strong), mix(.2, .7, strong), mix(.69, .3, strong)); front.intensity = 70*strong; front.color.setRGB(.4, 1, .5);
      disc.visible = opens > 0; disc.material.opacity = .92*opens; disc.material.color.setScalar(1.25); disc.scale.setScalar(mix(.2, 1, opens)); world.show('green', time);
      hanging(few, time, .15); few.signs.material.color.setScalar(2.2); place(few, fewAt, turn > .5 ? [5.6, 4.7, 9.4] : undefined, time);
      stands(skeptic, [5.6, 4.7, 9.4], [-.35, .9, -.45], [.1, .5, .86], 1.45); skeptic.swim(time, { energy:.2, left:.35 + .4*turn, right:.35 + .4*turn, look:.5 });
    },
    full(time, s, { cues }) {
      // Their universe is open; its light lies on all of them. They go in, group after group.
      const last = cues.through + .4, fills = ease(cues.lamp, last, time);
      disc.visible = inside_.visible = true; disc.scale.setScalar(1); inside_.scale.setScalar(1); inside_.updateMatrixWorld(); disc.material.opacity = 1; disc.material.color.setScalar(.92 - .30*fills + .04*Math.sin(time)); world.show('paradise', time, { stage:3 });
      seen(s*.4); shine(0); walls(.55); violet.intensity = .8; front.intensity = 170; much.intensity = 420*(1 + .5*fills); much.color.setRGB(.62, .74, 1); hanging(all, time, .30); all.signs.material.color.setScalar(2.1); enters(time, cues.lamp - 1.2, last);
      const puts = ease(cues.lamp - .9, cues.lamp + .1, time), turns = ease(cues.lamp + .5, cues.lamp + 1.4, time)*(1 - ease(cues.lamp + 4.4, cues.lamp + 5.8, time)), goes = ease(cues.lamp + 5.6, last, time), deep = ease(.72, 1, goes);
      // Ours puts the lamp down, looks back to us, watches the others for a moment, and goes in with the last of them.
      const at = v3(5.6, 4.7, 11.0).lerp(v3(4.4, 4.4, 11.3), puts).lerp(v3(-1.2, 10.4, -10.6), goes); at.y += 1.2*Math.sin(Math.PI*goes);
      architect.root.visible = goes < .995; stands(architect, at.toArray(), v3(-.45, .85, -.25).lerp(v3(.25, .7, .75), turns).lerp(v3(-.2, .55, -1), goes).toArray(), v3(.1, .35, .95).lerp(v3(0, .55, -.75), turns).lerp(v3(0, .8, .5), goes).toArray(), 1.3*(1 - .8*deep));
      architect.swim(time, { energy:mix(.25, .9, ease(0, .1, goes)), left:mix(.9, .15, puts), right:mix(.7, .15, puts), look:.5*turns });
      lamp.root.visible = true; lamp.root.position.set(...lampAt).lerp(v3(4.7, 5.0, 12.2), 1 - puts); lamp.shines(1, 26);
    },
    /** We go through the ring after them. On the other side their lights spread over a sea without an end. */
    through(time, s, { duration }) {
      const cross = 2.9, veil = ease(cross - .75, cross - .05, s)*(1 - ease(cross, cross + 1.1, s));
      if (s < cross) {
        const u = (s/cross)**1.7, [x, y, z] = [mix(1.6, middle.x, u), mix(8.6, middle.y, u), mix(9.5, middle.z + 1.0, u)]; look(camera, [x, y, z], [middle.x, mix(10.0, middle.y, u), middle.z - 4], { fov:48 });
        disc.visible = inside_.visible = true; disc.scale.setScalar(1); inside_.scale.setScalar(1); inside_.updateMatrixWorld(); disc.material.opacity = 1; disc.material.color.setScalar(.75); world.show('paradise', time, { stage:3 }); shine(0); walls(.5); violet.intensity = .8; front.intensity = 150; much.intensity = 560; much.color.setRGB(.62, .74, 1); hanging(all, time, .3); all.signs.material.color.setScalar(2.1); enters(time, time - 14, time + .4 + .5*s);
      } else {
        const t = s - cross, z = -(1 + 6.5*t + .35*t*t), y = way([0, .4], [2.4, 1.2], [duration - cross + .3, 7.5])(t)[0]; other(time); spreads(t + 2.6, time); hanging(all, time, .55);
        look(camera, [.4*t, y, z], [mix(0, -6, ease(0, 6, t)), mix(-1, -9, ease(0, 5, t)), z - 60], { fov:48, roll:.03*Math.sin(t*.5) });
        const at = v3(2.2 - .1*t, y - 1.7 - .10*t, z - 8.5 - .25*t); stands(architect, at.toArray(), [-.12, .12, -1], [0, 1, .35], 1.25); architect.swim(time, { energy:.75, glide:.3, left:.3, right:.3 });
      }
      if (veil > 0) page.draw(pen => { const g = pen.createRadialGradient(640, 360, 40, 640, 360, 760); g.addColorStop(0, `rgba(206,216,255,${veil})`); g.addColorStop(1, `rgba(92,120,208,${veil})`); pen.fillStyle = g; pen.fillRect(0, 0, 1280, 720); });
    },
    /** Far out on the sea ours looks back once. The ring is a small bright circle. Then it swims on. */
    beyond(time, s, { duration }) {
      other(time); spreads(20 + s, time); hanging(all, time, .55);
      const z = -262 - 1.1*s, turned = ease(.9, 2.7, s)*(1 - ease(6.6, 8.3, s)), on = ease(6.9, duration + 1.2, s), at = v3(1.25 + 1.5*on, beyond.level + 1.75 + .12*Math.sin(s*1.1), z + 5.2 - .5*on);
      look(camera, [-.5 - .08*s, beyond.level + 2.35 + .05*s, z], [.2, beyond.level + 2.9 + .06*s, z + 40], { fov:44 });
      stands(architect, at.toArray(), v3(.55, .35, -.80).lerp(v3(-.10, .62, .80), turned).lerp(v3(.85, .25, -.5), on).toArray(), v3(-.1, .8, .60).lerp(v3(.05, .62, -.78), turned).toArray(), 1.15); architect.swim(time, { energy:mix(.3, .8, on), left:.25 + .6*turned, right:.25, look:.5*turned, spread:1 });
    },
    /** The hall again, nobody is left. With the last chord the ring closes. */
    closes(time, s, { duration, cues }) {
      const shuts = ease(cues.shut - .45, cues.shut + .25, time), open = 1 - shuts;
      disc.visible = inside_.visible = open > .01; disc.scale.setScalar(Math.max(.01, open)); inside_.scale.setScalar(Math.max(.01, open)); inside_.updateMatrixWorld(); disc.material.opacity = 1; disc.material.color.setScalar(.62 + 1.8*shuts); world.show('paradise', time, { stage:3 }); enters(time, time - 30, time - 6 + 4*ease(2, 0, s)); all.root.visible = false;
      seen(.4*19.9 - .4*(duration - s)); shine(0); walls(mix(.42, .12, shuts)); violet.intensity = mix(.6, .26, shuts); front.intensity = mix(120, 14, shuts); much.intensity = 560*open; much.color.setRGB(.62, .74, 1); lamp.root.visible = true; lamp.root.position.set(...lampAt); lamp.shines(1, 24);
    },
    empty(time, s, { cues }) {
      seen(.4*19.9 + .4*s); shine(0); walls(.12); violet.intensity = .26; front.intensity = 14; lamp.root.visible = true;
      const takes = ease(cues.takes + .3, cues.takes + 1.6, time), goes = ease(cues.left - .6, cues.left + 2.4, time), at = v3(5.35, 4.35, 12.6).lerp(v3(4.7, 4.5, 12.5), takes).lerp(v3(9.5, 5.4, 15.5), goes);
      stands(skeptic, at.toArray(), v3(-.12, 1, -.22).lerp(v3(-.30, .9, -.35), takes).lerp(v3(1, .25, .6), goes).toArray(), v3(.02, .25, 1).lerp(v3(.15, .5, .85), takes).toArray(), 1.25); skeptic.swim(time, { energy:.10 + .7*goes, left:mix(.12, .95, takes), right:.12 + .3*takes, look:.15*Math.sin(time*.5) + .3*takes });
      lamp.root.position.set(...lampAt).lerp(v3(3.6, 5.05, 12.2), takes).lerp(v3(8.3, 5.9, 15.0), goes); lamp.shines(1, 22);
    },
  };
  function update(frame) {
    gallery.visible = false; for (const { root } of workers) root.visible = false;
    for (const part of [architect.root, skeptic.root, few.root, all.root, lamp.root, grass.root, disc, inside_, beyond.root, far, ray, hit, bubble, page.root]) part.visible = false; scene.fog.density = .012; if (camera.far !== 200) { camera.far = 200; camera.updateProjectionMatrix(); }
    big.visible = !['choose', 'trials', 'paradise'].includes(frame.view); lamp.light.intensity = inside.intensity = 0; hit.scale.setScalar(5); grass.root.rotation.set(0, 0, 0); violet.color.set(0x5a34b0); front.color.set(0x8a5cff);
    if (frame.view !== 'green') place(few, fewAt, undefined, frame.view === 'light' ? Math.min(frame.time, frame.cues.again) : frame.time);
    if (!big.visible) for (const one of rings) one.show('stars', frame.time, { burn:.25, fog:.2 });
    grid.material.color.setRGB(.34, .17, .72).multiplyScalar(.55); sparks.forEach((spark, i) => { spark.material.opacity = Math.max(0, Math.sin(frame.time*1.1 + i*2.4))**3; });
    if (!big.visible) { violet.intensity = 1.6; front.intensity = 0; key.intensity = born.intensity = much.intensity = old.intensity = 0; for (const { shown } of rings) shown.material.color.setScalar(1.35); }
    views[frame.view](frame.time, frame.seconds, frame);
    lamp.light.position.copy(lamp.root.position).add(v3(.2, .3, .5));
    dust.position.set(.3*Math.sin(frame.time*.2), .25*Math.sin(frame.time*.13), .2*frame.time % 2); dust.material.opacity = frame.view === 'empty' ? .95 : .4;
  }
  return { scene, camera, update, dispose:light.dispose };
}

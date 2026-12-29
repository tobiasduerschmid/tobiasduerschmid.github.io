// The city of clip 4 in the rough film: the three friends at the old window, the garden with its flowers and long tables by day, on the last evening, and today in the dark.
// VIEW of a shot says which. Table, beds and window keep their places in all of them.
import * as T from '/three/three.module.js';
import { createReef } from '/js/reef.mjs';
import { builder, drawSign, ease, fish, flowers, halo, littleLamp, look, lots, mix, overlay, stands, v3, write } from './draft-kit.mjs';

// --- The old window --------------------------------------------------------------------------------------------------------------
const out = [-.866, 0, -.5], left = [.5, 0, -.866];
/** A place before the pane: so far from the middle of the lantern, so far to the left as we see it, so high. */
const pane = (far, aside, y) => [out[0]*far + left[0]*aside, y, out[2]*far + left[2]*aside];
const upright = lean => [left[0]*Math.sin(lean), Math.cos(lean), left[2]*Math.sin(lean)];
const homes = [2.5, .05, -2.4], dusk = { hour:.80, sun:.18, light:1.5, bed:.55, lantern:.9, clear:.2, near:0 };

// --- The garden: beds in ripples, and behind them the long table ------------------------------------------------------------------------
const table = [9, 50];
/** Where the table is, S from -1 to 1 along it, ASIDE metres to our side of it. */
function atTable(s, aside = 0) {
  const x = table[0] + 9.6*s, z = table[1] + 3.4*s*s, along = v3(9.6, 0, 6.8*s).normalize();
  return [x - along.z*aside, 0, z + along.x*aside];
}
/** The star behind its shell as one sees it from below, round, with soft edges. */
async function starDisc() {
  const image = new Image(); image.src = '/pictures/departure-2-through.jpg'; await image.decode();
  const sheet = Object.assign(document.createElement('canvas'), { width:512, height:512 }), pen = sheet.getContext('2d'), f = image.width/1920, soft = pen.createRadialGradient(256, 256, 200, 256, 256, 254);
  pen.drawImage(image, (1120 - 336)*f, (480 - 336)*f, 672*f, 672*f, 0, 0, 512, 512);
  soft.addColorStop(0, 'rgba(0,0,0,1)'); soft.addColorStop(1, 'rgba(0,0,0,0)'); pen.globalCompositeOperation = 'destination-in'; pen.fillStyle = soft; pen.fillRect(0, 0, 512, 512);
  const map = new T.CanvasTexture(sheet); map.colorSpace = T.SRGBColorSpace;
  return new T.Sprite(new T.SpriteMaterial({ map, transparent:true, depthWrite:false, blending:T.AdditiveBlending, color:new T.Color(2.4, 2.1, 1.7), fog:false }));
}

export async function createCity({ renderer, rest }) {
  const [reef, star] = await Promise.all([createReef({ renderer, rest }), starDisc()]), { scene, camera } = reef, own = new T.Group();
  // The ground under what stands on it: the highest corner of the sea bed in every two metres.
  const heights = new Map(), corner = v3();
  scene.traverse(item => {
    if (!item.isMesh || item.isInstancedMesh || item.geometry.attributes.position.count < 500 || item.material.isShaderMaterial) return;
    const { position } = item.geometry.attributes;
    for (let i = 0; i < position.count; i++) { corner.fromBufferAttribute(position, i); if (corner.x > -8 && corner.x < 34 && corner.z > 40 && corner.z < 80 && corner.y < -20.5 && corner.y > -26) { const key = Math.round(corner.x/2) + ' ' + Math.round(corner.z/2); heights.set(key, Math.max(heights.get(key) ?? -99, corner.y)); } }
  });
  const ground = (x, z) => heights.get(Math.round(x/2) + ' ' + Math.round(z/2)) ?? -22.6;
  scene.add(own);
  const lot = lots(17), pose = new T.Object3D(), plain = (color, more) => new T.MeshStandardMaterial({ color, roughness:.8, ...more });
  const add = (shape, material, at) => { const mesh = new T.Mesh(shape, material); mesh.position.set(...at); mesh.castShadow = mesh.receiveShadow = true; own.add(mesh); return mesh; };

  // White flowers open every seven years, coral ones every eleven.
  const bed = (rows, x0, x1, step, high) => rows.flatMap(z0 => Array.from({ length:Math.floor((x1 - x0)/step) }, (_, i) => { const x = x0 + step*(i + .5*lot()), z = z0 + .55*Math.sin(x*1.15) + .16*lot(); return [x, ground(x, z) - .04, z, high*(.7 + .6*lot()), lot()]; }));
  const white = { petal:0xfffaf4, heart:0xffd2c2 }, coral = { petal:0xff6d4a, heart:0xffc27a };
  const near = { seven:[8.05, ground(8, 62), 62.6, 1.02, .3], eleven:[9.55, ground(9.5, 62), 62.5, 1.08, .62] };
  const beds = {
    white:flowers([...bed([55.2, 57.6, 60.0], -3, 22, .62, .62), ...bed([43.6, 45.2], 0, 19, .7, .7)], white), coral:flowers(bed([56.4, 58.8], -3, 22, .66, .52), coral),
    one:flowers([near.seven], { ...white, size:.46, petals:9 }), other:flowers([near.eleven], { ...coral, size:.48, petals:9 }),
    // Today nobody has cut anything for seven years.
    wild:flowers([...bed([53.4, 54.5, 55.4, 56.3, 57.1, 57.9, 58.7, 59.5, 60.3, 61.1, 61.9, 62.7, 63.6, 64.5, 65.4], -6, 25, .56, .78), ...bed([42.6, 43.6, 44.6, 45.6], -2, 21, .7, .8)], { ...white, petals:6 }),
  };
  for (const { root } of Object.values(beds)) own.add(root);
  beds.wild.material.emissiveIntensity = .02; beds.wild.material.color.setScalar(.62);

  // --- The table with everything on it ---
  const top = [], faces = [], parts = 60, tableY = ground(...table) + 1.5;
  for (let i = 0; i <= parts; i++) for (const aside of [1.05, -1.05]) for (const y of [0, -.16]) { const [x, , z] = atTable(2*i/parts - 1, aside); top.push(x, tableY + y, z); }
  for (let i = 0; i < parts; i++) { const a = 4*i, b = a + 4; faces.push(a, b, a + 2, b, b + 2, a + 2, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3, a, a + 1, b, b, a + 1, b + 1, a + 2, b + 2, a + 3, b + 2, b + 3, a + 3); }
  const slab = new T.BufferGeometry(); slab.setAttribute('position', new T.Float32BufferAttribute(top, 3)); slab.setIndex(faces); slab.computeVertexNormals();
  add(slab, plain(0xd9c49a, { side:T.DoubleSide, roughness:.55 }), [0, 0, 0]);
  for (const s of [-.85, -.45, 0, .45, .85]) { const [x, , z] = atTable(s); add(new T.CylinderGeometry(.22, .4, 1.5, 8), plain(0x7d6a48), [x, tableY - .85, z]); }
  const dishes = new T.InstancedMesh(new T.SphereGeometry(.26, 10, 6, 0, 6.3, 1.57, 1.57), plain(0x9fd8c4, { side:T.DoubleSide, roughness:.3 }), 64), food = new T.InstancedMesh(new T.IcosahedronGeometry(.12, 0), plain(0xe7813a, { emissive:0x6a2a08 }), 64), crust = new T.InstancedMesh(new T.ConeGeometry(.12, .5, 5).translate(0, .25, 0), plain(0x3a9c94, { emissive:0x08302f }), 300);
  for (let i = 0; i < 64; i++) { const [x, , z] = atTable(-.95 + 1.9*(Math.floor(i/2) + .5)/32, i % 2 ? .62 : -.62); for (const [mesh, up] of [[dishes, .28], [food, .24]]) { pose.position.set(x, tableY + up, z); pose.rotation.set(0, i, 0); pose.scale.setScalar(.8 + .5*lot()); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); } }
  for (let i = 0; i < 300; i++) { const [x, , z] = atTable(2*lot() - 1, 2.1*lot() - 1.05); pose.position.set(x, tableY - .02, z); pose.rotation.set(.8*(lot() - .5), 6*lot(), .8*(lot() - .5)); pose.scale.setScalar(.25 + .8*lot()**2); pose.updateMatrix(); crust.setMatrixAt(i, pose.matrix); }
  own.add(dishes, food, crust);
  const seats = [-.92, -.78, -.64, -.50, -.36, -.18, 0, .18, .36, .50, .64, .78, .92].map(s => [s, 2.3]).concat([-.86, -.66, -.46, -.26, -.06, .14, .34, .54, .74].map(s => [s, -2.3]));
  for (const [s, aside] of seats) { const [x, , z] = atTable(s, aside); add(new T.CylinderGeometry(.62, .42, .22, 14), plain(0x8d7a55), [x, tableY - .62, z]); add(new T.CylinderGeometry(.08, .13, .9, 6), plain(0x7d6a48), [x, tableY - 1.15, z]); }

  // --- Who is there ---
  const friends = [3, 8, 14].map(seed => builder({ seed })), young = [3, 8, 14].map(seed => builder({ seed, young:1, size:.66 })), gardeners = [21, 26, 33].map(seed => builder({ seed })), diners = seats.map((_, i) => builder({ seed:50 + 3*i, size:.95 }));
  const everybody = [...friends, ...young, ...gardeners, ...diners], visitor = fish(.50, 0xffb765);
  for (const { root } of everybody) own.add(root);
  for (const one of [...gardeners, ...diners]) one.wear({ skeptics:1 }, 1.1);

  const plank = Object.assign(document.createElement('canvas'), { width:1024, height:384 }), pen = plank.getContext('2d');
  pen.fillStyle = '#5a3d22'; pen.fillRect(0, 0, 1024, 384); for (let i = 0; i < 260; i++) { pen.fillStyle = `rgba(${lot() < .5 ? '20,10,4' : '190,140,80'},.10)`; pen.fillRect(1024*lot(), 384*lot(), 260*lot(), 1 + 3*lot()); }
  ['architects', 'listeners', 'skeptics'].forEach((kind, i) => { for (const [colour, wide, off] of [['#1d0f05', 11, 3], ['#f2cf94', 6, 0]]) { pen.strokeStyle = pen.fillStyle = colour; pen.lineWidth = wide; pen.lineCap = pen.lineJoin = 'round'; drawSign(pen, kind, 180 + 332*i + off, 196 + off, i === 1 ? 88 : 106); } });
  const scratched = new T.CanvasTexture(plank); scratched.colorSpace = T.SRGBColorSpace;
  const frame_ = new T.Mesh(new T.PlaneGeometry(3.2, 1.2), new T.MeshStandardMaterial({ map:scratched, roughness:.7, emissiveMap:scratched, emissive:0xffffff, emissiveIntensity:.10 }));
  frame_.position.set(...pane(8.3, -.1, -2.15)); frame_.lookAt(...pane(20, -.1, -1.2)); own.add(frame_);
  const lamp = littleLamp(.36, { crooked:true }), glow = halo(new T.Color(1, .55, .16), 9), torch = new T.SpotLight(0xeaf2ff, 0, 0, .36, .55, 1.6), above = new T.SpotLight(0xd8e8ff, 0, 0, .62, .8, 1.2), tableLamps = Array.from({ length:5 }, (_, i) => { const light = new T.PointLight(0xffa54e, 0, 14, 2), [x, , z] = atTable(-.8 + .4*i); light.position.set(x, tableY + 1.2, z); own.add(light); return light; });
  torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.bias = -.002; torch.shadow.camera.near = .5; torch.shadow.camera.far = 70;
  above.castShadow = true; above.shadow.mapSize.set(1024, 1024); above.shadow.bias = -.002; above.shadow.camera.near = 4; above.shadow.camera.far = 60;
  above.position.set(10, 6, 40); above.target.position.set(9, -22, 53);
  const sky = halo(new T.Color(.85, .93, 1), 26); sky.material.fog = false; own.add(sky);
  own.add(lamp.root, glow, torch, torch.target, above, above.target, star, visitor.root);
  // A light that comes and goes would need new programs for the whole city each time. So it stays, and is only dark.
  own.attach(lamp.light);
  const shade = new T.Mesh(new T.PlaneGeometry(16, 10), new T.MeshBasicMaterial({ color:0x000206, transparent:true, opacity:.88, depthWrite:false }));
  shade.position.set(...pane(7.15, 0, 0)); shade.lookAt(...pane(20, 0, 0)); shade.renderOrder = 3; own.add(shade);
  const page = overlay(own, camera);

  // --- The pictures ---------------------------------------------------------------------------------------------------------------
  const day = { hour:.5, sun:1, light:1.9, bed:0, lantern:.35, clear:1, near:0 }, evening = { hour:.79, sun:.25, light:1.7, bed:.25, lantern:.8, clear:.5, near:0 }, today = { hour:0, sun:0, light:.10, bed:1, lantern:0, clear:0, near:0 };
  const atPane = (one, i, seconds, { far = 7.75, aside = homes[i], y = .35, lean = 0, size, ...does } = {}) => { stands(one, pane(far, aside, y + .05*Math.sin(seconds*.7 + i)), upright(lean + .04*Math.sin(seconds*.5 + 2*i)), out, size); one.swim(40*i + seconds, { energy:.22, spread:.8, ...does }); };
  const windowLook = (seconds, far, aside, y, to, fov = 42) => look(camera, pane(far, aside, y), pane(7.2, to[0], to[1]), { fov, roll:.01*Math.sin(seconds*.3) });
  const show = (...names) => { for (const [name, { root }] of Object.entries(beds)) root.visible = names.includes(name); };
  /** Gardeners over the beds, and everybody else at the table. TURNS says when each of them turns away, or nothing. */
  function people(time, { turns, joy = 0 } = {}) {
    gardeners.forEach((one, i) => { const s = time*.9 + 2.3*i, x = [3.4, 13.6, 17.8][i] + .3*Math.sin(s*.7), z = [57.4, 56.2, 59.4][i], late = turns ? turns.from + .5 + .4*i : Infinity, turned = ease(late, late + 1.3, time);
      stands(one, [x, ground(x, z) + 1.75 + .15*Math.sin(s) + 1.1*turned, z], v3(i % 2 ? -1 : 1, -.35 + .12*Math.sin(s*1.3), -.1).lerp(v3(-.3, .7, -1), turned).toArray(), v3(0, .8, .6).lerp(v3(-.1, .5, 1), turned).toArray(), 1.1); one.swim(time + 9*i, { energy:.4, left:.5 + .4*Math.sin(s*2.1), right:.5 + .4*Math.sin(s*1.7 + 1), point:i % 2, look:.8*turned }); });
    diners.forEach((one, i) => {
      const [s, aside] = seats[i], [x, , z] = atTable(s, aside), towards = Math.sign(aside), late = turns ? turns.from + .26*((i*7) % diners.length) : Infinity, turned = ease(late, late + 1.2, time), chat = Math.sin(time*1.1 + 2.1*i);
      const nose = v3(-.30*chat, 1, -towards*.55).lerp(v3(-.35, .62, -1), turned), back = v3(.12*chat, .5, towards).lerp(v3(-.1, .55, 1), turned);
      stands(one, [x, tableY + .55 + .08*chat + 1.9*turned + joy*.25*Math.sin(time*5 + i), z + .3*towards + .8*turned], nose.toArray(), back.toArray(), .95);
      one.swim(time + 3*i, { energy:.3 + .3*turned + .3*joy, look:.85*turned, left:Math.max(.35 + .3*chat, .9*turned), right:Math.max(.35 - .3*chat, .9*turned), spread:.8 });
    });
  }
  const starAt = (at, size) => { star.visible = true; star.material.opacity = glow.material.opacity = 1; star.position.set(...at); star.scale.setScalar(size); };

  const views = {
    // Down from the star to the window: three children. One has built a lamp, one waves at a fish, one tips its head.
    young(time, s, { cues }) {
      const down = ease(.5, 3.4, s), on = [cues.lamp, cues.hello, cues.asks].map((from, i, all) => ease(from - .3, from + .6, time)*(1 - ease((all[i + 1] ?? 1e9) - .3, (all[i + 1] ?? 1e9) + .6, time))), close = Math.max(...on), aside = on[0]*1.9 + on[1]*-.2 + on[2]*-2.0, sum = on[0] + on[1] + on[2] || 1;
      const eye = pane(mix(13.4, 11.7, close), mix(.2, aside/sum*.8, close), mix(.75, .80, close)), low = pane(7.2, mix(.1, aside/sum, close), mix(.35, .62, close)), high = pane(3.4, 1.2, 15.5);
      look(camera, eye, v3(...high).lerp(v3(...low), down).toArray(), { fov:mix(42, 38, close), roll:.01*Math.sin(s*.3) });
      starAt(pane(-16, 4.6, 33), 11);
      const fiddles = Math.sin(time*2.4), waves = Math.sin(time*5.2);
      atPane(young[0], 0, time, { aside:2.0, y:.35, size:.72, left:.75 + .12*fiddles, right:.72 - .12*fiddles, lean:.05, energy:.18 });
      atPane(young[1], 1, time, { aside:-.1, y:.55, size:.72, left:.25, right:.72 + .28*waves, palm:1, lean:-.10 + .06*waves, energy:.35 });
      atPane(young[2], 2, time, { aside:-2.0, y:.15, size:.72, lean:.62 + .10*Math.sin(time*1.1) + .18*on[2], look:.5, left:.35, right:.20, energy:.2 });
      for (const one of young) one.wear({ none:1 }, 1.9);
      lamp.root.visible = true; lamp.root.scale.setScalar(.72); lamp.root.position.set(...pane(7.9, 2.06 + .04*fiddles, 1.42 + .03*fiddles)); lamp.root.rotation.set(0, .5, .10*fiddles); lamp.shines(.9, 5);
      const around = time*.8, off = ease(cues.asks + .5, cues.asks + 2.5, time), swims = late => pane(7.9 + .25*Math.sin(around - late), -.95 + .22*Math.cos(around - late) - 3*off*(late ? .9 : 1), 1.55 + .12*Math.sin((around - late)*1.7));
      visitor.root.visible = true; visitor.root.position.set(...swims(0)); visitor.root.lookAt(...swims(.5)); visitor.swims(time);
      return dusk;
    },
    // The same three, grown up. One after the other makes up its mind.
    grown(time, s, { cues }) {
      const to = [cues.first, cues.second, cues.third], turns = [cues.architect, cues.listener, cues.skeptic], at = i => ease(turns[i] - .5, turns[i] + 2.4, time), near = i => ease(to[i] - .5, to[i] + 1.2, time);
      const place = homes.reduce((aside, home, i) => mix(aside, home, near(i)), 0), close = near(0)*(1 - ease(cues.friends - .4, cues.friends + 1.1, time)), aside = mix(0, place, close), argue = ease(cues.friends, cues.friends + .8, time);
      windowLook(s, mix(15.2, 11.6, close), aside, mix(.8, .7, close), [aside, mix(.25, .15, close)], 40);
      friends.forEach((one, i) => { const wave = Math.sin(time*2.3 + 2.1*i); atPane(one, i, time, { lean:argue*.45*(i === 0 ? -1 : i === 2 ? 1 : Math.sin(time*1.1)), left:argue*(.5 + .5*wave), right:argue*(.5 - .5*wave), energy:.2 + .5*argue }); one.wear(at(i) ? { [['architects', 'listeners', 'skeptics'][i]]:at(i) } : { none:1 }, 1.8); });
      return dusk;
    },
    signs(time, s) { look(camera, pane(11.0 - .10*s, .1, -1.6), pane(8.3, -.1, -2.1), { fov:34 }); torch.position.set(...pane(12, 2.5, .5)); torch.target.position.set(...pane(8.3, -.2, -2.2)); torch.intensity = 60; return dusk; },
    /** By day: the garden, and then its two flowers. */
    garden(time, s, { cues }) {
      const close = ease(cues.flowers - .3, cues.flowers + 2.0, time), seven = ease(cues.seven, cues.seven + 1.6, time), eleven = ease(cues.eleven, cues.eleven + 1.6, time), mid = [8.8, near.seven[1] + .98, 62.5];
      look(camera, v3(12.2 - .10*s, -17.2, 69.5 - .16*s).lerp(v3(mid[0] + .1, mid[1] + 1.55, mid[2] + 2.5 - .03*s), close).toArray(), v3(8.6, -21.2, 53).lerp(v3(mid[0], mid[1] + .16, mid[2]), close).toArray(), { fov:mix(44, 40, close) });
      show('white', 'coral', 'one', 'other'); beds.white.opens(0); beds.coral.opens(0); beds.one.opens(seven); beds.other.opens(eleven);
      people(time);
      const helper = friends[2]; stands(helper, [mid[0] - 1.9 + .1*Math.sin(time*.6), mid[1] + .35 + .05*Math.sin(time), mid[2] - 2.0], [.75, .1, .7], [-.1, 1, .45], .9); helper.swim(time, { energy:.25, left:.6 + .1*Math.sin(time*1.4), right:.55, look:-.4 }); helper.wear({ skeptics:1 }, 1.6); helper.root.visible = close < .5;
      if (seven > 0) page.draw(pen => { for (const [x, share, many, colour] of [[430, seven, 7, '#ffffff'], [850, eleven, 11, '#ffb08f']]) { pen.globalAlpha = .78*share; pen.fillStyle = '#04101c'; pen.beginPath(); pen.roundRect(x - 178, 50, 356, 104, 16); pen.fill(); pen.globalAlpha = 1; write(pen, `every ${many} years`, x, 84, 38, colour, share); pen.globalAlpha = share; pen.fillStyle = colour; for (let i = 0; i < many; i++) { pen.beginPath(); pen.arc(x + (i - (many - 1)/2)*23, 124, 7, 0, 7); pen.fill(); } pen.globalAlpha = 1; } });
      return day;
    },
    /** From the flower that has found its number up to the star. */
    theory(time, s, { duration }) {
      const up = ease(.6, Math.max(2.6, .75*duration), s), [x, y, z] = near.eleven;
      look(camera, [x + 1.5, y + .9, z + 3.3], v3(x + .35, y + 1.05, z).lerp(v3(x - 1.5, y + 9.5, z - 9), up).toArray(), { fov:mix(38, 46, up) });
      show('white', 'coral', 'one', 'other'); beds.white.opens(0); beds.coral.opens(0); beds.one.opens(0); beds.other.opens(1);
      const helper = friends[2]; stands(helper, [x + 1.15, y + 1.55 + .05*Math.sin(time) + .3*up, z - .6], v3(-.8, -.15, .35).lerp(v3(-.5, .8, -.5), up).toArray(), v3(.1, .8, .7).lerp(v3(.2, .4, .8), up).toArray(), .95); helper.swim(time, { energy:.2, left:.7, right:.3, look:.6*up }); helper.wear({ skeptics:1 }, 1.7);
      starAt([x - 6.5, y + 27, z - 26], 9);
      return day;
    },
    /** The Skeptic brings the lamp to the old window. */
    lamp(time, s, { duration }) {
      windowLook(s, 13.2, -.3, .5, [0, .1], 40);
      const comes = ease(.3, .52*duration, s), goes = ease(.80*duration, duration + 1.5, s), aside = mix(mix(-5.6, -.5, comes), 3.6, goes), far = mix(mix(11.6, 8.15, comes), 11, goes), y = mix(mix(-2.6, .35, comes), 1.7, goes);
      const nose = v3(...left).multiplyScalar(mix(mix(.9, .1, comes), 1, goes)).add(v3(0, mix(mix(.55, 1, comes), .3, goes), 0));
      stands(friends[2], pane(far, aside, y), nose.toArray(), out); friends[2].swim(time, { energy:mix(.7, .2, comes)*(1 - goes) + .8*goes, reach:mix(.85, .5, comes), palm:comes }); friends[2].wear({ skeptics:1 }, 1.8);
      const held = v3(...pane(far + .1, aside - .75, y + .85)), rests = v3(...pane(7.9, -1.5, -.75)), set = ease(.44*duration, .55*duration, s);
      lamp.root.position.copy(held.lerp(rests, set)); lamp.root.visible = true; lamp.shines(1, mix(9, 16, set));
      return { hour:.85, sun:.06, light:.9, bed:.92, lantern:.10, clear:0, near:0 };
    },
    /** One lit window in the whole city. */
    'one window'(time, s) {
      look(camera, [20 - .25*s, -9 + .1*s, 66 - .3*s], [2, -6, 5], { fov:40 });
      glow.visible = true; glow.position.set(2.6, .2, 7.3); glow.scale.setScalar(11);
      return { hour:.90, sun:0, light:1.0, bed:1, lantern:.55, clear:0, near:0 };
    },
    /** The old star over the evening city. It has been counting for almost twenty years, and nobody looks up any more. */
    'old star'(time, s) {
      look(camera, [19 - .15*s, -18.6, 66], [8, -5.5 - .55*s, 40], { fov:52 }); show('white', 'coral'); beds.white.opens(0); beds.coral.opens(0); people(time);
      const dims = [1.2, 2.0, 3.9, 4.7, 5.5].reduce((sum, at) => sum + ease(at - .2, at, s)*(1 - ease(at + .2, at + .5, s)), 0); starAt([4, 21, 2], 25); star.material.opacity = 1 - .88*dims; glow.visible = true; glow.position.copy(star.position); glow.scale.setScalar(52); glow.material.opacity = .55*(1 - .9*dims);
      for (const light of tableLamps) light.intensity = 26;
      return { ...evening, hour:.83, light:mix(1.5, 1.0, dims) };
    },
    /** The last evening: everybody is in the garden, the buds open, then light from above, and what the Skeptic's back says. */
    evening(time, s, { cues }) {
      const stop = Math.min(time, cues.stops), turns = { from:cues.lights + .9 }, shine = ease(cues.lights - .2, cues.lights + 2.6, stop), close = ease(cues.back - .8, cues.back + .8, stop), lifts = mix(ease(cues.back + .6, cues.up + 1.5, stop)*.62, 1, ease(cues.up, cues.stops + 1.2, stop)), here = [10.2, 58.6], y = ground(...here) + 2.5, happy = ease(cues.turns, cues.turns + 1, stop), cold = ease(cues.turns + .5, cues.up + 1.5, stop);
      show('white', 'coral'); beds.coral.opens(0); beds.white.opens(([, , , , own]) => .92*ease(1.2 + 3.5*own, 9 + 8*own, stop - cues.from));
      people(stop, { turns, joy:happy*(1 - close) });
      const me = friends[2], mine = v3(here[0], y, here[1]), turned = ease(cues.lights + 1.4, cues.lights + 2.8, stop), flies = v3(-1.4, 11.5, -9).multiplyScalar(lifts**1.3);
      stands(me, mine.clone().add(flies).toArray(), v3(-.5, -.1, -1).lerp(v3(-.10, .80, -.85), turned).toArray(), v3(0, 1, .35).lerp(v3(0, .62, 1), turned).toArray(), 1.35);
      me.swim(stop, { energy:mix(.25, 1, lifts), look:.75*turned*(1 - lifts), left:.8*turned, right:.8*turned, spread:1 });
      me.wear({ skeptics:1 }, 2.6);
      const wide = { at:[11.6 - .05*(stop - cues.from), -17.0, 67.8], to:[9.2, -20.6, 52] }, close_ = { at:[here[0] + .3, y + .75, here[1] + 3.5], to:[here[0], y + .15, here[1]] }, after = ease(cues.back + 1, cues.up + 1.5, stop);
      const eye = v3(...wide.at).lerp(v3(...close_.at), close).add(v3(.2, -1.2, 2.2).multiplyScalar(after)), to = v3(...wide.to).lerp(v3(...close_.to), close).add(flies.clone().multiplyScalar(.72));
      // Alone in the light: we go after it, until we see its hand in the light.
      const nearer = cues.leaves ? ease(cues.leaves - 2.2, cues.stops + .8, stop)**.5 : 0, it = me.root.position; if (nearer > 0) { me.swim(stop, { energy:mix(1, .45, nearer), look:.35*nearer, left:.8*turned, right:mix(.8, 1, nearer), spread:1 }); eye.lerp(it.clone().add(v3(mix(-3.5, 1.1, nearer), mix(-3.4, -1.5, nearer), mix(8, 3.1, nearer))), nearer); to.lerp(it.clone().add(v3(0, .55, -.2)), Math.min(1, nearer*1.6)); }
      look(camera, eye.toArray(), to.toArray(), { fov:mix(44, 40, close), roll:.012*Math.sin(stop*1.2) });
      for (const light of tableLamps) light.intensity = 26*(1 - .85*cold);
      above.color.setRGB(mix(.90, .52, cold), mix(.92, .78, cold), 1); above.penumbra = mix(.9, .12, cold); above.angle = mix(.62, .50, cold); above.intensity = mix(520, 1500, cold)*shine;
      // We do not see the lights themselves, only how it gets bright and cold from above.
      const from = v3(5.5, 7, 22).lerp(v3(6.5, 1.5, 34), lifts); sky.visible = shine > 0; sky.position.copy(from); sky.material.color.setRGB(mix(.80, .42, cold), mix(.82, .66, cold), 1); sky.material.opacity = .9*shine; sky.scale.setScalar(mix(26, 40, cold));
      return { ...evening, light:mix(mix(1.7, 1.2, shine), .45, cold), sun:.25*(1 - cold), lantern:mix(.8, .3, cold) };
    },
    /** Today. The lamp of the probe over the houses, */
    'dark houses'(time, s, { from }) {
      look(camera, [7 - .5*s, -14.5 + .2*s, 60 - .9*s], [-9 + 1.2*s, -9.5, 26], { fov:50 });
      torch.position.copy(camera.position).add(v3(1.2, .8, 0)); torch.target.position.set(-15 + 3.4*s, -9 - .2*s, 22); torch.angle = .30; torch.intensity = 26000*ease(from + .5, from + 1.6, time);
      show('wild'); beds.wild.opens(1);
      return { ...today, clear:1 };
    },
    /** over the table with the dishes, */
    'dark tables'(time, s) {
      look(camera, [13.4 - .45*s, tableY + 2.0, 55.4], [9.8 - .9*s, tableY + .1, 50], { fov:40 });
      torch.position.copy(camera.position).add(v3(.5, .9, .3)); torch.target.position.set(9.4 - .95*s, tableY, 50); torch.intensity = 150;
      show('wild'); beds.wild.opens(1);
      return today;
    },
    /** and over the garden. It has almost passed when somebody calls. It goes back: everything is open. */
    'dark garden'(time, s, { from, cues }) {
      const back = ease(cues.back, cues.back + 1.5, time), rise = ease(cues.back + 1.4, cues.back + 7, time), x = mix(3 + 2.6*(Math.min(time, cues.back + .8) - from), 9.5, back), g = ground(9, 60);
      look(camera, [x, g + mix(2.0, 5.2, rise), mix(66.4, 71, rise)], [x + mix(3.4, -.6, back), g + mix(1.4, .2, back), mix(56, 57, back)], { fov:mix(44, 50, rise) });
      torch.position.copy(camera.position).add(v3(.9, 1.5, .2)); torch.target.position.set(x + mix(4.5, -.4, back), g + mix(1.2, 0, back), mix(54, 59, back)); torch.intensity = mix(120, 420, Math.max(back*.4, rise)); torch.angle = mix(.30, .52, rise);
      show('wild'); beds.wild.opens(1);
      return today;
    },
    'dark window'(time, s) {
      const close = ease(1, 7, s); windowLook(s, mix(14.6, 12.0, close), mix(.1, -.7, close), mix(.4, -.7, close), [mix(0, -.75, close), mix(-.6, -1.75, close)], 40); shade.visible = true;
      torch.position.set(...pane(15, -1.2, -.2)); torch.target.position.set(...pane(8.0, mix(.6, -.9, ease(0, 2.6, s)), -1.75)); torch.angle = .24; torch.intensity = 260;
      lamp.root.visible = true; lamp.root.position.set(...pane(7.9, -1.5, -.75)); lamp.shines(0);
      return today;
    },
  };
  function update(frame) {
    const isDark = frame.view.startsWith('dark');
    crust.visible = isDark; torch.angle = .36;
    show(); page.root.visible = false;
    for (const part of [...everybody.map(({ root }) => root), lamp.root, glow, shade, star, visitor.root, sky]) part.visible = false;
    lamp.root.scale.setScalar(1); lamp.root.rotation.set(0, 0, 0); lamp.light.intensity = torch.intensity = above.intensity = 0;
    for (const light of tableLamps) light.intensity = 0;
    const light = views[frame.view](frame.time, frame.seconds, { ...frame, cues:{ from:frame.from, ...frame.cues } });
    lamp.light.position.copy(lamp.root.position);
    // The reef lights itself for the hour that is given, and leaves our camera where it is.
    reef.update({ ...frame, name:'draft', beats:[] }, { day:light });
    if (isDark) Object.assign(scene.userData.look, { exposure:1.5, haze:0, lampHaze:.4 });
  }
  return { scene, camera, update, dispose:reef.dispose };
}

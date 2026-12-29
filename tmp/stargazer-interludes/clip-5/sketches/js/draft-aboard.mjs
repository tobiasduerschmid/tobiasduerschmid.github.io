// Aboard, at three in the morning: Sophia with one lamp at the big window, which mirrors only her, the lamp and the plates. The black splinter under its glass, the scanner,
// and what one sees outside when the lamp goes out. The face is the game's own.
import * as T from '/three/three.module.js';
import { takeFrom } from '/js/voidbound/cold-plates-acting.mjs';
import { createFaces } from '/js/voidbound/film-faces.mjs';
import { filmCurve } from '/js/light-curve.mjs';
import { rests } from '/js/light-prepare.mjs';
import { enemySheet } from './draft-enemy.mjs';
import { colours, drawSign, ease, halo, littleLamp, look, lots, mix, brokenPoint, v3, write } from './draft-kit.mjs';

const read = async file => (await fetch(file, { cache:'no-cache' })).json().catch(() => ({})), first = 49, last = 57;
const moods = { 49:['longing', .30], 50:['joy', .35], 51:['joy', .30], 52:['longing', .5], 53:['interest', .5], 54:['concern', .45], 55:['concern', .5], 56:['concern', .8], 57:['concern', 1] };
/** Everything that she says on screen is one take. */
async function acting() {
  const [board, mouths] = await Promise.all([read('/assets/clip5/draft-3-board.json'), read('/assets/clip5/draft-3-mouths.json')]);
  const parts = board.lines.filter(({ n }) => n >= first && n <= last).map(({ n, start, length, text }) => ({ who:'hana', words:text, begins:start, lasts:length, cue:mouths[n], act:{ to:'self', mood:moods[n], looks:[n % 2 ? 'windowView' : 'skyward', [text.split(' ')[4].toLowerCase().replace(/[^a-z']/g, ''), n % 2 ? 'skyward' : 'windowView', 0]], cues:[], end:'hold' } }));
  return takeFrom('clip-5 draft sophia', parts, { seen:[parts[0].begins - 8, parts.at(-1).begins + parts.at(-1).lasts + 30] });
}
const lamplight = share => ({ direction:[.62, .30], key:[2.9, 1.85, .95].map(v => v*share), fill:[.13, .15, .24].map(v => v*(.25 + .75*share)), rim:[.10, .18, .34], modelled:1, eyes:[.09, .08, .07].map(v => v*share), mirrors:{ at:[.30, .16, .10, .10], look:[.35, 1, 0, 0], colour:[.9, .55, .2].map(v => v*share), world:[.01, .02, .04, .3] } });
/** From the side, cold: what comes in through the window when the lamp is out. */
const starlight = { direction:[.9, .05], key:[.62, .46, .34], fill:[.014, .020, .034], rim:[.12, .16, .26], modelled:1 };

export async function createAboard() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 16/9, .05, 60), outside = await enemySheet(), faces = createFaces({ small:false }), take = await acting();
  await faces.prepare(['hana'], rests());
  const face = new T.CanvasTexture(document.createElement('canvas'));
  /** Her portrait as a card. It comes as a picture for the screen and is taken back into light. */
  const card = (size, mirrored) => {
    const material = new T.ShaderMaterial({ uniforms:{ portrait:{ value:face }, tint:{ value:v3(1, 1, 1) }, soft:{ value:0 } }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
      vertexShader:'varying vec2 at; void main(){ at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:`uniform sampler2D portrait; uniform vec3 tint; uniform float soft; varying vec2 at; ${filmCurve}
        void main(){ vec4 c=textureLod(portrait,at,soft); float below=smoothstep(.0,.16,at.y), a=c.a*below; if(a<.004) discard; gl_FragColor=vec4(undeveloped(pow(c.rgb/max(c.a,.01),vec3(2.2)))*tint*a,a); }` });
    const mesh = new T.Mesh(new T.PlaneGeometry(size, size), material);
    if (mirrored) mesh.scale.x = -1;
    return mesh;
  };
  const desk_ = new T.Group(); scene.add(desk_);
  const she = card(.62), image = card(.62, true), dark = new T.MeshStandardMaterial({ color:0x1a222e, roughness:.7, metalness:.3 });
  face.generateMipmaps = true; face.minFilter = T.LinearMipmapLinearFilter;
  she.position.set(-.30, 1.50, .15); image.position.set(.43, 1.47, -1.35); she.renderOrder = 8; image.renderOrder = 4;
  // The window, its frame, and the desk.
  const pane = new T.Mesh(new T.PlaneGeometry(4.6, 2.5875), new T.MeshBasicMaterial({ map:outside.map })); pane.position.set(0, 1.62, -1.50);
  const beam = (w, h, x, y, z = -1.18, d = .16) => { const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), dark); mesh.position.set(x, y, z); desk_.add(mesh); return mesh; };
  beam(6, .5, 0, 3.05); beam(6, .6, 0, .36); beam(.5, 3.4, -2.35, 1.6); beam(.5, 3.4, 2.35, 1.6); beam(.07, 2.8, -.98, 1.6); beam(.07, 2.8, 1.12, 1.6);
  const desk = beam(5, .07, 0, .98, -.45, 1.3);
  const lamp = littleLamp(.075), twin = littleLamp(.075), at = [.06, 1.13, -.20];
  lamp.root.position.set(...at); twin.root.position.set(at[0] + .16, at[1] - .01, -1.72); twin.light.intensity = 0; twin.root.remove(twin.light);
  desk_.add(she, image, pane, lamp.root, twin.root); desk_.attach(lamp.light);
  // Twelve plates of glass in their rack, and their images in the window.
  const plates = [0, 1].map(mirrored => { const group = new T.Group(), sheet = new T.PlaneGeometry(.26, .18), edges = new T.EdgesGeometry(sheet); for (let i = 0; i < 12; i++) { const pose = new T.Group(); pose.add(new T.Mesh(sheet, new T.MeshBasicMaterial({ color:0x9fc4e8, transparent:true, opacity:mirrored ? .02 : .05, side:T.DoubleSide, depthWrite:false })), new T.LineSegments(edges, new T.LineBasicMaterial({ color:new T.Color(.9, .75, .5).multiplyScalar(mirrored ? .28 : 1), transparent:true }))); pose.position.set(.055*i, 0, -.02*i); pose.rotation.y = -1.0; group.add(pose); } group.position.set(.72, 1.12, mirrored ? -1.75 : -.38); desk_.add(group); return group; });
  // The broken black point under glass, beside the lamp.
  const jar = new T.Group(), black = brokenPoint(.155, 2), rounded = Array.from({ length:15 }, (_, i) => new T.Vector2(i < 5 ? .062 : .062*Math.cos((i - 5)/9*Math.PI/2), i < 5 ? .034*i : .136 + .062*Math.sin((i - 5)/9*Math.PI/2)));
  const dome = new T.Mesh(new T.LatheGeometry(rounded, 40), new T.ShaderMaterial({ uniforms:{ lit:{ value:1 } }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending, vertexShader:'varying vec3 n, v; void main(){ vec4 e=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-e.xyz); gl_Position=projectionMatrix*e; }', fragmentShader:'uniform float lit; varying vec3 n, v; void main(){ float r=1.-abs(dot(n,v)), side=smoothstep(.55,.98,-n.x)*smoothstep(.2,.5,abs(n.z)); gl_FragColor=vec4(vec3(1.,.72,.42)*lit*(.012+.55*r*r*r+.28*side),1.); }' }));
  black.rotation.set(.04, .6, -.10); black.position.y = .012; black.material.roughness = .16; const foot = new T.Mesh(new T.CylinderGeometry(.074, .080, .018, 40), dark); jar.add(black, dome, foot); jar.position.set(.31, 1.025, -.24); desk_.add(jar);
  const edge = new T.DirectionalLight(0x9fc2ff, .5), warmth = new T.HemisphereLight(0x3a4c70, 0x05070c, .35); edge.position.set(-.6, 1, -.8); scene.add(edge, edge.target, warmth);
  // The three signs, as they come to her mind, in the dark glass.
  const signs = ['architects', 'listeners', 'skeptics'].map((kind, i) => { const sheet = Object.assign(document.createElement('canvas'), { width:256, height:256 }), pen = sheet.getContext('2d'), rgb = colours[kind].map(v => Math.round(255*v)).join(); pen.strokeStyle = pen.fillStyle = `rgb(${rgb})`; pen.shadowColor = `rgb(${rgb})`; pen.shadowBlur = 16; pen.lineWidth = 8; pen.lineCap = pen.lineJoin = 'round'; drawSign(pen, kind, 128, 128, i === 1 ? 66 : 80); const sign = new T.Sprite(new T.SpriteMaterial({ map:new T.CanvasTexture(sheet), transparent:true, depthWrite:false, blending:T.AdditiveBlending })); sign.scale.setScalar(.30); sign.position.set(.10 + .33*i, 1.80, -1.10); sign.renderOrder = 5; desk_.add(sign); return sign; });

  // --- The scanner -----------------------------------------------------------------------------------------------------------------
  const room = new T.Group(), sheet = Object.assign(document.createElement('canvas'), { width:1280, height:720 }), pen = sheet.getContext('2d'), map = new T.CanvasTexture(sheet), screen = new T.Mesh(new T.PlaneGeometry(1.6, .9), new T.MeshBasicMaterial({ map })), rimmed = new T.Mesh(new T.BoxGeometry(1.74, 1.04, .06), dark), near = halo(new T.Color(1, .55, .2), 1.5), lot = lots(77);
  map.colorSpace = T.SRGBColorSpace; rimmed.position.z = -.04; near.position.set(-1.02, -.42, .25); room.add(rimmed, screen, near); room.position.set(0, 20, 0); scene.add(room);
  const swarm = Array.from({ length:86 }, () => { const a = 6.283*lot(), r = 96*Math.sqrt(lot()); return [846 + 1.15*r*Math.cos(a), 360 + r*Math.sin(a), lot()]; });
  const plan = [[0, 0], [16, -13], [64, -17], [84, -27], [130, -28], [150, -18], [230, -15], [262, -22], [290, -10], [304, 0], [290, 10], [262, 22], [230, 15], [150, 18], [130, 28], [84, 27], [64, 17], [16, 13]];
  function scan({ time, cues, big }) {
    const g = pen.createRadialGradient(640, 360, 60, 640, 360, 760); g.addColorStop(0, '#06263a'); g.addColorStop(1, '#010a14'); pen.fillStyle = g; pen.fillRect(0, 0, 1280, 720);
    const size = big ? 3.1 : .72, x0 = big ? 640 - 152*size : 640 - 152*size, y0 = 360, middle = [640, 360]; pen.lineWidth = 2;
    for (let r = 90; r < 800; r += 90) { pen.strokeStyle = `rgba(90,200,235,${big ? .10 : .30})`; pen.beginPath(); pen.arc(...middle, r, 0, 7); pen.stroke(); } pen.strokeStyle = `rgba(90,200,235,${big ? .08 : .20})`; for (let a = 0; a < 6.28; a += Math.PI/6) { pen.beginPath(); pen.moveTo(middle[0] + 90*Math.cos(a), middle[1] + 90*Math.sin(a)); pen.lineTo(middle[0] + 800*Math.cos(a), middle[1] + 800*Math.sin(a)); pen.stroke(); }
    // The sign of the ship from above, its bow to the right.
    pen.beginPath(); plan.forEach(([a, b], i) => i ? pen.lineTo(x0 + a*size, y0 + b*size) : pen.moveTo(x0 + a*size, y0 + b*size)); pen.closePath(); pen.fillStyle = 'rgba(120,220,250,.16)'; pen.fill(); pen.strokeStyle = 'rgba(170,236,255,.95)'; pen.lineWidth = big ? 4 : 2.6; pen.stroke(); for (const a of [98, 188]) { pen.beginPath(); pen.moveTo(x0 + a*size, y0 - 36*size); pen.lineTo(x0 + a*size, y0 + 36*size); pen.stroke(); }
    const point = (x, y, r, share) => { if (share <= 0) return; const p = pen.createRadialGradient(x, y, 0, x, y, r*4); p.addColorStop(0, `rgba(255,240,220,${share})`); p.addColorStop(.22, `rgba(255,120,84,${share})`); p.addColorStop(1, 'rgba(255,60,40,0)'); pen.fillStyle = p; pen.fillRect(x - 4*r, y - 4*r, 8*r, 8*r); };
    if (big) {
      const sweep = (time - cues.from)*330 % 1100, found = ease(cues.found, cues.found + .25, time), hx = x0 + 34*size, hy = y0 - 6*size; const s = pen.createLinearGradient(1190 - sweep - 0, 0, 1190 - sweep + 130, 0); s.addColorStop(0, 'rgba(130,230,255,.55)'); s.addColorStop(1, 'rgba(130,230,255,0)'); if (!found) { pen.fillStyle = s; pen.fillRect(1190 - sweep, 110, 130, 500); }
      point(hx, hy, 11, found); if (found) { const ring = (time - cues.found)*.8 % 1; pen.strokeStyle = `rgba(255,130,100,${.9*(1 - ring)})`; pen.lineWidth = 4; pen.beginPath(); pen.arc(hx, hy, 24 + 70*ring, 0, 7); pen.stroke(); write(pen, '1 found: in our own hull', hx + 165, hy - 118, 36, '#ffb39c', found); }
      write(pen, 'SCANNER: black material', 640, 46, 30, '#9be4fb', 1);
    } else {
      const one = ease(cues.tone, cues.tone + .12, time), count = swarm.filter(([, , late]) => time > cues.tones + 1.3*late).length; point(846, 360, 9, one); swarm.forEach(([x, y, late]) => point(x, y, 6, ease(cues.tones + 1.3*late, cues.tones + 1.3*late + .10, time)));
      write(pen, 'SCANNER: black material', 640, 46, 30, '#9be4fb', 1); write(pen, one ? `${1 + count} found` : 'nothing', one ? 846 : 640, one ? 212 - 10*ease(cues.tones, cues.tones + 1, time) : 640, one ? 38 : 28, one ? '#ffb39c' : '#7fb8cc', 1);
    }
    map.needsUpdate = true;
  }
  scene.background = new T.Color(0x000104);
  scene.userData.look = { warmth:0, vignette:.8, shade:0, haze:0, lampHaze:0, bloom:.8, grain:.6 };

  let shownFace;
  function update(frame) {
    const { view, time, seconds:s, duration, cues } = frame, u = Math.min(1, s/duration), isScreen = view === 'hull' || view === 'scanner', off = view === 'lamp out' ? ease(cues.click, cues.click + .05, time) : 0, on = 1 - off, sees = view === 'lamp out' ? ease(cues.click + .12, cues.click + 1.0, time) : 0;
    desk_.visible = !isScreen; room.visible = isScreen;
    plates[0].visible = view !== 'splinter';
    if (isScreen) {
      scan({ time, cues:{ from:frame.from, ...cues }, big:view === 'hull' }); lamp.light.intensity = 0;
      look(camera, [.10 - .10*u, 20.02, mix(2.02, 1.72, u)], [mix(0, view === 'hull' ? -.10 : .10, u), 20, 0], { fov:30 }); return;
    }
    // What is outside: the star, and dark bars before it, as from the frame of the window.
    if (sees > 0) outside.show({});
    pane.material.color.setScalar(sees*.85);
    lamp.shines(on, .55*on); twin.shines(.42*on); lamp.light.position.copy(lamp.root.position); dome.material.uniforms.lit.value = .15 + .85*on;
    for (const part of [image, plates[1], twin.root]) part.visible = on > 0;
    plates.forEach((group, k) => group.children.forEach(({ children:[, line] }) => { line.material.opacity = on*(k ? .5 : 1) + .06; }));
    signs.forEach((sign, i) => { const cue = cues[['architects', 'listeners', 'skeptics'][i]], share = cue === undefined ? 0 : ease(cue - .1, cue + .5, time)*(1 - ease((cues.who ?? 1e9) - .4, (cues.who ?? 1e9) + .6, time)); sign.visible = share > 0; sign.material.opacity = .85*share; });
    if (view !== 'splinter') {
      if (shownFace !== time) { const canvas = faces.draw('hana', take.pose(time), 460, on ? lamplight(1) : starlight, 1); if (canvas) { if (face.image.width !== canvas.width) face.dispose(); face.image = canvas; face.needsUpdate = true; } shownFace = time; }
      image.material.uniforms.tint.value.set(.30, .33, .40); image.material.uniforms.soft.value = 2.2;
    }
    const breathe = .008*Math.sin(time*.5);
    if (view === 'window') look(camera, [.14 - .03*u, 1.50 + breathe, 1.95 - .14*u], [.08, 1.47, -.6], { fov:30 });
    // The lamp stands behind the glass, so that one sees the black piece in it.
    if (view === 'splinter') look(camera, [mix(1.02, .80, u), mix(1.17, 1.14, u), mix(-.02, -.12, u)], [mix(.22, .27, u), mix(1.115, 1.105, u), -.232], { fov:30 });
    if (view === 'signs') look(camera, [mix(.62, .50, u), 1.56 + breathe, mix(1.50, 1.38, u)], [.18, 1.58, -.7], { fov:36 });
    if (view === 'profile') look(camera, [mix(-.62, -.52, u), 1.53 + breathe, mix(1.08, 1.0, u)], [-.26, 1.51, -.1], { fov:28 });
    if (view === 'mystery') look(camera, [mix(.62, .55, u), 1.19 + breathe, mix(.62, .54, u)], [mix(-.02, -.04, u), 1.30, -.06], { fov:40 });
    if (view === 'close') look(camera, [mix(-.05, -.12, u), 1.50 + breathe, mix(1.42, 1.18, u)], [-.20, 1.49, -.3], { fov:30 });
    if (view === 'turns') look(camera, [mix(.16, .20, u), 1.50 + breathe, mix(1.55, 1.30, u)], [mix(.12, .20, u), 1.47, -.8], { fov:30 });
    if (view === 'lamp out') { const x = ease(cues.click + .2, cues.out + .6, time); look(camera, [mix(.12, .30, x), 1.50 + breathe, mix(1.8, 1.45, x)], [mix(.08, .34, x), mix(1.47, 1.56, x), -.8], { fov:30 }); }
  }
  return { scene, camera, update, dispose() { faces.dispose(); } };
}

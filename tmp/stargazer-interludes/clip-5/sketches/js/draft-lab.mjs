// The laboratory of the Architects in the rough film, dark, huge and under water: a dome of six-sided cells with the glass worlds and simulated universes of clip 4 (cut out of its pictures
// simulation.jpg and gravity.jpg). VIEW lab: the Architects as outlines before the glow; at cues.real the simulations go dark one after the other. VIEW experiments: beams meet in one point
// between crystal rods, a spark swells and bursts, three times; the fourth one holds, a thin ray goes in, and a small reflection comes back.
import * as T from '/three/three.module.js';
import { builder, ease, littleLamp, look, lots, mix, stands, v3, way } from './draft-kit.mjs';

const picture = async src => { const image = new Image(); image.src = src; await image.decode(); return image; };
/** A round piece of a picture with soft edges, as a texture. */
function round_(image, x, y, r, soft) {
  const sheet = Object.assign(document.createElement('canvas'), { width:256, height:256 }), pen = sheet.getContext('2d'), f = image.naturalWidth/1280, edge = pen.createRadialGradient(128, 128, 128*(1 - soft), 128, 128, 127);
  pen.drawImage(image, (x - r)*f, (y - r)*f, 2*r*f, 2*r*f, 0, 0, 256, 256); edge.addColorStop(0, '#000'); edge.addColorStop(1, 'transparent'); pen.globalCompositeOperation = 'destination-in'; pen.fillStyle = edge; pen.fillRect(0, 0, 256, 256);
  const map = new T.CanvasTexture(sheet); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; return map;
}
const noise = `float hash(float n){ return fract(sin(n*127.1)*43758.5453); } float wavy(float x){ float i=floor(x), f=fract(x); return mix(hash(i),hash(i+1.),f*f*(3.-2.*f)); }`, additive = { transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false };
const facingUs = 'varying vec3 n, v; void main(){ vec4 e=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-e.xyz); gl_Position=projectionMatrix*e; }';
/** The point where the beams meet. */
const heart = v3(0, 2.75, -2.6);

export async function createLab() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 16/9, .05, 80), lot = lots(29), [simulation, gravity] = await Promise.all(['simulation', 'gravity'].map(name => picture(`/assets/stills/${name}.jpg`)));
  scene.background = new T.Color(0x01010a); scene.fog = new T.FogExp2(0x04041a, .05);
  scene.userData.look = { warmth:0, vignette:.9, shade:0, haze:0, lampHaze:0, bloom:1.2, grain:.7 };
  const metal = new T.MeshStandardMaterial({ color:0x6a5a9a, roughness:.38, metalness:.75 }), bronze = new T.MeshStandardMaterial({ color:0xa87c4a, roughness:.32, metalness:.8 }), glowing = (r, g, b) => new T.MeshBasicMaterial({ color:new T.Color(r, g, b), fog:false });
  const rod = (from, to, r, material, parent = scene, end = r) => { const a = v3(...from), b = v3(...to), mesh = new T.Mesh(new T.CylinderGeometry(end, r, a.distanceTo(b), 8), material); mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(v3(0, 1, 0), b.sub(a).normalize()); parent.add(mesh); return mesh; };

  // --- The dome of cells ---
  const R = 9, cell = 1.12, step = cell*Math.sqrt(3)/R, on = (a, y, r = R) => { const lean = Math.max(0, y - 3)*.16, q = r*Math.cos(lean*.9); return [q*Math.sin(a), y - .5*Math.max(0, y - 5), -q*Math.cos(a)]; }, bars = [], cells = [];
  for (let row = 0; row < 6; row++) for (let i = -9; i <= 9; i++) {
    const a = (i + (row % 2)/2)*step, y = .25 + row*cell*1.5, corner = k => { const t = Math.PI*(k/3 + 1/6); return on(a + Math.cos(t)*cell/R, y + cell*Math.sin(t)); };
    for (const k of [0, 1, 2]) bars.push([corner(k), corner(k + 1)]);
    cells.push({ at:v3(...on(a, y, R - .15)), near:Math.abs(a) });
  }
  const strut = new T.InstancedMesh(new T.CylinderGeometry(.045, .045, 1, 6), metal, bars.length), pose = new T.Object3D(); strut.frustumCulled = false;
  bars.forEach(([a, b], i) => { const p = v3(...a), q = v3(...b); pose.position.copy(p).add(q).multiplyScalar(.5); pose.scale.set(1, p.distanceTo(q), 1); pose.quaternion.setFromUnitVectors(v3(0, 1, 0), q.sub(p).normalize()); pose.updateMatrix(); strut.setMatrixAt(i, pose.matrix); }); scene.add(strut);
  // Straight ribs behind the cells carry the dome.
  for (let i = -5; i <= 5; i++) { const a = i*.30; rod(on(a, -1, R + .7), on(a, 6.5, R + .7), .16, metal); rod(on(a, 6.5, R + .7), [0, 11.5, 0], .16, metal); }
  // In most cells a glass globe: a small world of clip 4, or a galaxy that turns.
  const worlds = [[640, 362, 104], [174, 389, 96], [708, 560, 39], [1137, 652, 112], [502, 57, 51], [992, 462, 61]].map(([x, y, r]) => round_(simulation, x, y, r, .04)), spiral = round_(gravity, 640, 375, 330, .55);
  const glass = new T.ShaderMaterial({ ...additive, vertexShader:'attribute float lit; varying vec3 n, v; varying float on; void main(){ vec4 e=modelViewMatrix*instanceMatrix*vec4(position,1.); n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal); v=normalize(-e.xyz); on=lit; gl_Position=projectionMatrix*e; }', fragmentShader:'varying vec3 n, v; varying float on; void main(){ float r=1.-abs(dot(n,v)), top=pow(max(dot(n,normalize(vec3(-.4,.7,.6))),0.),40.); gl_FragColor=vec4(vec3(.30,.42,1.)*r*r*(.05+.75*on)+vec3(1.,.9,.8)*top*(.10+.6*on),1.); }' });
  const globes = cells.filter((_, i) => (i*7) % 10 < 8), shells = new T.InstancedMesh(new T.SphereGeometry(.80, 28, 18), glass, globes.length), lit = new T.InstancedBufferAttribute(new Float32Array(globes.length), 1); shells.geometry.setAttribute('lit', lit); shells.frustumCulled = false; shells.renderOrder = 4; scene.add(shells);
  globes.forEach((globe, i) => {
    shells.setMatrixAt(i, new T.Matrix4().setPosition(globe.at)); globe.world = i % 5 < 2; globe.turns = (.35 + .5*lot())*(lot() < .5 ? -1 : 1); globe.late = lot(); globe.far = globe.at.distanceTo(heart);
    const map = globe.world ? worlds[i % worlds.length] : spiral, mesh = new T.Mesh(new T.PlaneGeometry(globe.world ? 1.58 : 1.42, globe.world ? 1.58 : 1.42), new T.MeshBasicMaterial({ map, transparent:true, depthWrite:false, side:T.DoubleSide, fog:false, ...globe.world ? {} : { blending:T.AdditiveBlending } }));
    globe.tint = globe.world ? [1.5, 1.5, 1.6] : [[1.8, 1.5, 1.2], [1.0, 1.3, 2.1], [1.8, 1.0, 1.9], [2.0, 1.1, .7]][i % 4]; mesh.position.copy(globe.at); globe.tip = -1.05 + .8*lot(); globe.mesh = mesh; mesh.renderOrder = 3; scene.add(mesh);
  });

  // --- For the first picture: the design on a sheet of glass, and the bench ---------------------------------------------------------
  const desk = new T.Group(); scene.add(desk);
  const page = Object.assign(document.createElement('canvas'), { width:1024, height:640 }), pen = page.getContext('2d'), map = new T.CanvasTexture(page), sheet = new T.Group(); map.colorSpace = T.SRGBColorSpace;
  sheet.add(new T.Mesh(new T.PlaneGeometry(2.88, 1.8), new T.MeshBasicMaterial({ map, transparent:true, depthWrite:false, side:T.DoubleSide, fog:false }))); sheet.position.set(-.55, 1.95, -1.5); sheet.rotation.set(-.38, .10, 0); desk.add(sheet);
  for (const [a, b] of [[[-1.46, -.92, 0], [1.46, -.92, 0]], [[-1.46, .92, 0], [1.46, .92, 0]], [[-1.46, -.92, 0], [-1.46, .92, 0]], [[1.46, -.92, 0], [1.46, .92, 0]]]) rod(a, b, .022, bronze, sheet); rod([-1.2, .3, -1.9], [-1.2, 1.4, -1.35], .05, metal, desk); rod([.25, .3, -1.9], [.25, 1.4, -1.35], .05, metal, desk);
  /** Lines, measures, and twelve points of light that find their places on the ring. */
  function design(time, share) {
    pen.clearRect(0, 0, 1024, 640); pen.fillStyle = 'rgba(70,50,150,.30)'; pen.fillRect(0, 0, 1024, 640); pen.strokeStyle = 'rgba(150,130,240,.22)'; pen.lineWidth = 1.5; for (let x = 32; x < 1024; x += 48) { pen.beginPath(); pen.moveTo(x, 0); pen.lineTo(x, 640); pen.stroke(); } for (let y = 32; y < 640; y += 48) { pen.beginPath(); pen.moveTo(0, y); pen.lineTo(1024, y); pen.stroke(); }
    const cx = 400, cy = 320; pen.shadowColor = '#b48cff'; pen.shadowBlur = 12; pen.strokeStyle = '#dccbff'; pen.lineWidth = 5; for (const r of [228, 196]) { pen.beginPath(); pen.arc(cx, cy, r, 0, 7); pen.stroke(); } pen.lineWidth = 2; for (let i = 0; i < 72; i++) { const a = i*Math.PI/36, l = i % 6 ? 10 : 24; pen.beginPath(); pen.moveTo(cx + 232*Math.cos(a), cy + 232*Math.sin(a)); pen.lineTo(cx + (236 + l)*Math.cos(a), cy + (236 + l)*Math.sin(a)); pen.stroke(); }
    pen.beginPath(); for (let k = 0; k <= 6; k++) pen.lineTo(cx + 196*Math.cos(k*Math.PI/3), cy + 196*Math.sin(k*Math.PI/3)); pen.stroke();
    pen.fillStyle = '#cdb8ff'; const own = lots(3); for (let row = 0; row < 9; row++) for (let i = 0; i < 11; i++) if (own() > .25) pen.fillRect(700 + i*26, 60 + row*26, 5 + 9*(own() > .6), 11); pen.strokeStyle = '#ffd78a'; pen.shadowColor = '#ffb84a'; pen.lineWidth = 4; pen.beginPath(); for (let x = 0; x <= 280; x += 5) pen.lineTo(700 + x, 500 - 130*Math.exp(-(((x - 140 - 30*Math.sin(time*.8))/46)**2)) + 8*Math.sin(x*.09 + time*2)); pen.stroke(); pen.strokeStyle = '#8f78d8'; pen.beginPath(); pen.moveTo(700, 340); pen.lineTo(700, 520); pen.lineTo(985, 520); pen.stroke();
    for (let i = 0; i < 12; i++) { const a = i*Math.PI/6, t = ease(i/13, i/13 + .16, share), x = mix(760 + 60*(i % 4), cx + 212*Math.cos(a), t), y = mix(590 - 22*(i % 3), cy + 212*Math.sin(a), t), g = pen.createRadialGradient(x, y, 0, x, y, 30); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,226,170,.95)'); g.addColorStop(1, 'rgba(255,190,90,0)'); pen.shadowBlur = 0; pen.fillStyle = g; pen.fillRect(x - 30, y - 30, 60, 60); }
    map.needsUpdate = true;
  }
  const top = .98, slab = new T.Mesh(new T.BoxGeometry(4.6, .09, 1.15), new T.MeshStandardMaterial({ color:0x4a4470, roughness:.35, metalness:.4 })); slab.position.set(3.05, top - .05, -1.75); desk.add(slab); for (const x of [1.0, 3.0, 5.0]) rod([x, -.2, -1.75], [x, top - .08, -1.75], .10, metal, desk);
  const lamp = littleLamp(.17, { crooked:true }); lamp.root.position.set(1.12, top + .14, -1.42); desk.add(lamp.root); scene.attach(lamp.light);
  const balance = new T.Group(), beam = new T.Group(); rod([0, 0, 0], [0, .62, 0], .018, bronze, balance); beam.position.y = .62; rod([-.36, 0, 0], [.36, 0, 0], .012, bronze, beam); const pans = [-1, 1].map(side => { const pan = new T.Group(); for (const a of [0, 2.1, 4.2]) rod([0, 0, 0], [.10*Math.cos(a), -.30, .10*Math.sin(a)], .004, bronze, pan); const dish = new T.Mesh(new T.SphereGeometry(.12, 20, 8, 0, 6.3, 2.2, .95), bronze); dish.position.y = -.24; const load = new T.Mesh(new T.IcosahedronGeometry(.055, 0), side < 0 ? glowing(1.2, .8, 2.2) : bronze); load.position.y = -.28; pan.add(dish, load); pan.position.x = .36*side; beam.add(pan); return pan; }); balance.add(beam); balance.position.set(2.05, top, -1.65); desk.add(balance);
  const prism = new T.Mesh(new T.CylinderGeometry(.15, .15, .34, 3), new T.MeshStandardMaterial({ color:0xdfe6ff, roughness:.05, metalness:.1, transparent:true, opacity:.55, emissive:0x8090ff, emissiveIntensity:.35 })); prism.position.set(3.30, top + .20, -1.32); prism.rotation.y = .3; desk.add(prism);
  rod([5.3, top + .30, -1.30], [3.38, top + .22, -1.32], .010, glowing(4, 4, 4.4), desk); [[4, .3, .2], [4, 1.6, .2], [3.6, 3.2, .3], [.4, 3.4, .5], [.3, 1.6, 4], [1.8, .4, 4]].forEach((rgb, i) => rod([3.22, top + .19, -1.32], [2.52, top + .02 + .035*i, -1.08 - .05*i], .009, glowing(...rgb), desk));
  for (let i = 0; i < 9; i++) rod([4.05 + .055*i, top, -2.05], [4.05 + .055*i, top + .35 + .42*Math.abs(Math.sin(i*1.7)), -2.05], .012, glowing(.7 + .1*i, .9, 2.0), desk);

  // --- For the second picture: the instrument ----------------------------------------------------------------------------------------
  const rig = new T.Group(); scene.add(rig);
  // Twelve crystal rods point at the heart, held by a six-sided frame and two rings.
  const crystal = new T.ShaderMaterial({ ...additive, uniforms:{ power:{ value:0 }, warm:{ value:0 } }, vertexShader:'varying vec3 n, v; varying float along; void main(){ vec4 e=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-e.xyz); along=uv.y; gl_Position=projectionMatrix*e; }', fragmentShader:'uniform float power, warm; varying vec3 n, v; varying float along; void main(){ float r=1.-abs(dot(n,v)); vec3 c=mix(vec3(.35,.45,1.),vec3(1.,.72,.40),warm*along); gl_FragColor=vec4(c*((.05+.9*r*r)*(.12+power*(.35+3.*along*along))),1.); }' });
  for (let i = 0; i < 12; i++) { const a = i*Math.PI/6 + .26, up = i % 2 ? .56 : -.66, d = v3(Math.cos(a)*Math.cos(up), Math.sin(up), Math.sin(a)*Math.cos(up)), mesh = new T.Mesh(new T.CylinderGeometry(.020, .062, 1.30, 6), crystal); mesh.position.copy(heart).addScaledVector(d, 1.15); mesh.quaternion.setFromUnitVectors(v3(0, -1, 0), d); mesh.renderOrder = 5; rig.add(mesh); const cuff = new T.Mesh(new T.TorusGeometry(.085, .022, 8, 24), bronze); cuff.position.copy(heart).addScaledVector(d, 1.74); cuff.quaternion.setFromUnitVectors(v3(0, 0, 1), d); rig.add(cuff); }
  for (const [up, r] of [[.56, 1.82*Math.cos(.56)], [-.66, 1.82*Math.cos(.66)]]) { const ring = new T.Mesh(new T.TorusGeometry(r, .035, 10, 120), bronze); ring.rotation.x = Math.PI/2; ring.position.copy(heart); ring.position.y += 1.82*Math.sin(up); rig.add(ring); }
  for (let k = 0; k < 6; k++) { const a = k*Math.PI/3, r = 1.82*Math.cos(.66), y = heart.y - 1.82*Math.sin(.66), foot = [heart.x + 2.2*Math.cos(a), -.4, heart.z + 2.2*Math.sin(a)], knee = [heart.x + r*Math.cos(a), y, heart.z + r*Math.sin(a)]; rod(foot, knee, .06, metal, rig, .035); rod(knee, [heart.x + 1.54*Math.cos(a + .52), heart.y + .967, heart.z + 1.54*Math.sin(a + .52)], .028, metal, rig); }
  // Six beams from the dome. HEAD: how far each has come.
  const beams = [0, 1, 2, 3, 4, 5].map(i => {
    const from = v3(...on(-1.35 + .54*i, i % 2 ? 6.6 : 4.4, R - .3)), material = new T.ShaderMaterial({ ...additive, side:T.DoubleSide, uniforms:{ power:{ value:0 }, head:{ value:0 }, time:{ value:0 }, seed:{ value:i*7.3 } }, vertexShader:'varying vec3 n, v; varying float along; void main(){ vec4 e=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-e.xyz); along=uv.y; gl_Position=projectionMatrix*e; }', fragmentShader:`uniform float power, head, time, seed; varying vec3 n, v; varying float along; ${noise}
      void main(){ float d=abs(dot(n,v)), dust=.55+.9*wavy(along*46.+seed-time*.7)*wavy(along*17.-time*.35+seed), front=smoothstep(head,head-.05,along); vec3 c=vec3(.55,.70,1.)*(.16*d*d*d+1.1*pow(d,26.)); gl_FragColor=vec4(c*dust*power*front*(.55+.9*along),1.); }` });
    const mesh = new T.Mesh(new T.CylinderGeometry(.035, .17, from.distanceTo(heart), 28, 1, true), material); mesh.position.copy(from).add(heart).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(v3(0, 1, 0), heart.clone().sub(from).normalize()); mesh.renderOrder = 6; mesh.frustumCulled = false; rig.add(mesh); return material;
  });
  // The spark itself, always turned to us and just behind the heart, so that whoever stands before it is an outline.
  const spark = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ ...additive, uniforms:{ size:{ value:.1 }, power:{ value:0 }, flash:{ value:0 }, calm:{ value:0 }, time:{ value:0 } }, vertexShader:'varying vec2 at; void main(){ at=(uv-.5)*18.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position*18.,1.); }', fragmentShader:`uniform float size, power, flash, calm, time; varying vec2 at; ${noise}
    void main(){ float r=length(at), a=atan(at.y,at.x)*3.18+20.; float rays=pow(wavy(a*2.3+time*.5)*.6+wavy(a*5.1-time*.8)*.4,4.), trembles=1.+(1.-calm)*.25*(wavy(time*11.)-.5);
      float s=size*trembles, core=exp(-r*r/(s*s)), near=exp(-r/(s*2.6)), wide=1./(1.+r*r*5.);
      vec3 gold=vec3(1.,.56,.17), white=vec3(1.,.95,.90), blue=vec3(.36,.50,1.);
      vec3 c=white*core*7.+gold*near*1.5+blue*wide*.24+mix(gold,white,.15)*rays*exp(-r/(s*5.+.2))*2.7*(1.-.7*calm);
      float f=exp(-r*.34); vec3 b=mix(blue,white,f)*(f*1.25+rays*exp(-r*.22)*2.2)*flash;
      float edge=smoothstep(9.,5.5,r); gl_FragColor=vec4((c*power+b)*edge,1.); }` })); spark.renderOrder = 2; spark.frustumCulled = false; scene.add(spark);
  // The young universe that holds: a globe with a galaxy in it.
  const young = new T.Group(), skin = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({ ...additive, vertexShader:facingUs, fragmentShader:'varying vec3 n, v; void main(){ float r=1.-abs(dot(n,v)); gl_FragColor=vec4(vec3(1.,.80,.52)*(.05+1.7*r*r*r),1.); }' })), inside = new T.Mesh(new T.PlaneGeometry(1.9, 1.9), new T.MeshBasicMaterial({ map:spiral, ...additive, side:T.DoubleSide, color:new T.Color(2.6, 2.1, 1.7) })); young.add(skin, inside); young.position.copy(heart); skin.renderOrder = 8; inside.renderOrder = 7; scene.add(young);
  // The wave that runs through the water.
  const wave = new T.Mesh(new T.SphereGeometry(1, 64, 40), new T.ShaderMaterial({ ...additive, side:T.DoubleSide, uniforms:{ power:{ value:0 } }, vertexShader:facingUs, fragmentShader:'uniform float power; varying vec3 n, v; void main(){ float r=1.-abs(dot(n,v)); gl_FragColor=vec4(vec3(.55,.70,1.)*pow(r,7.)*power,1.); }' })); wave.position.copy(heart); wave.renderOrder = 9; scene.add(wave);
  // Silt and bubbles, lit by the spark and thrown aside by the wave.
  const many = 9000, places = new Float32Array(many*3), own = new Float32Array(many*2); for (let i = 0; i < many; i++) { places[3*i] = 17*lot() - 8.5; places[3*i + 1] = 7.6*lot() - .4; places[3*i + 2] = 15*lot() - 9; own[2*i] = lot(); own[2*i + 1] = lot(); }
  const silt = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(places, 3)).setAttribute('own', new T.BufferAttribute(own, 2)), new T.ShaderMaterial({ ...additive, uniforms:{ heart:{ value:heart }, time:{ value:0 }, shine:{ value:0 }, still:{ value:.02 }, wave:{ value:0 }, push:{ value:0 }, screen:{ value:540 } }, vertexShader:`attribute vec2 own; uniform vec3 heart; uniform float time, shine, still, wave, push, screen; varying vec3 light; varying float bubble;
    void main(){ vec3 p=position+.10*vec3(sin(time*.5+own.x*40.),sin(time*.37+own.y*50.),cos(time*.43+own.x*30.)); bubble=step(.93,own.y); p.y+=bubble*mod(time*.35+own.x*3.,3.)-bubble*1.5;
      vec3 d=p-heart; float r=length(d); float band=exp(-pow((r-wave)*1.7,2.)); p+=d/max(r,.2)*band*push*.55; vec4 e=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*e;
      float px=mix(.010+.022*own.x*own.x*own.x,.050,bubble)*screen*projectionMatrix[1][1]*.5/max(-e.z,.15), big=max(px,1.1); gl_PointSize=min(big*2.,30.); float fine=min(1.,px*px/(big*big));
      light=(mix(vec3(.5,.62,1.),vec3(1.,.82,.58),clamp(1.6-r*.5,0.,1.))*shine/(.35+r*r)+vec3(.45,.45,1.)*still+vec3(.7,.82,1.)*band*push*1.6)*fine*(.4+own.x); }`, fragmentShader:'varying vec3 light; varying float bubble; void main(){ float r=length(gl_PointCoord-.5)*2.; float soft=exp(-r*r*4.), ringed=smoothstep(.35,.75,r)*smoothstep(1.,.8,r); gl_FragColor=vec4(light*mix(soft,ringed,bubble),1.); }' })); silt.frustumCulled = false; silt.onBeforeRender = renderer => { silt.material.uniforms.screen.value = renderer.getRenderTarget()?.height ?? 540; }; scene.add(silt);
  // The thin ray that goes in, and the small reflection: a few branching threads, no pattern in them.
  const ray = new T.Mesh(new T.CylinderGeometry(.012, .012, 1, 8).translate(0, .5, 0), glowing(7, 7.4, 8)), from = v3(-1.25, 1.55, .35), aim = heart.clone().sub(from); ray.position.copy(from); ray.quaternion.setFromUnitVectors(v3(0, 1, 0), aim.clone().normalize()); scene.add(ray);
  const threads = new T.Group(); for (let i = 0; i < 30; i++) { const side = i % 2 ? 1 : -1, spread = .25 + .95*lot(), long = 1.6 + 1.7*lot(), fall = .10 + .30*lot() + .22*Math.sin(i*2.3), points = Array.from({ length:7 }, (_, k) => { const t = k/6; return heart.clone().add(v3(side*long*t*(.55 + .5*spread) + .16*t*Math.sin(5*t + i), -long*t*fall + .10*Math.sin(7*t + i*1.7)*t, long*t*(.62 + .3*Math.sin(i*1.3)))); }), shape = new T.TubeGeometry(new T.CatmullRomCurve3(points), 40, .007 + .012*lot()**2, 5), old = lot();
    const thread = new T.Mesh(shape, new T.ShaderMaterial({ ...additive, uniforms:{ head:{ value:0 }, power:{ value:0 } }, vertexShader:'varying float along; void main(){ along=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:`uniform float head, power; varying float along; void main(){ vec3 c=mix(vec3(1.7,1.05,.42),vec3(.30,.55,1.9),smoothstep(.15,.85,along+(${(.3*old - .15).toFixed(2)}))); gl_FragColor=vec4(c*power*smoothstep(head,head-.08,along)*(1.-along*along)*1.3,1.); }` })); thread.renderOrder = 6; threads.add(thread); } scene.add(threads);

  // --- Light and people --------------------------------------------------------------------------------------------------------------
  const sky = new T.HemisphereLight(0x5a60c8, 0x0a0820, .5), back = new T.PointLight(0x7c68ff, 60, 26, 1.7), fire = new T.PointLight(0xffd9a8, 0, 0, 2), gold = new T.PointLight(0xffb35a, 0, 9, 2), blue = new T.PointLight(0x5a8cff, 0, 9, 2); back.position.set(0, 4.4, -6.6); fire.position.copy(heart); gold.position.copy(heart).add(v3(-1.0, -.1, 1.2)); blue.position.copy(heart).add(v3(1.2, -.1, 1.3)); scene.add(sky, back, fire, gold, blue);
  const workers = [3, 31, 37, 43, 49, 55].map(seed => builder({ seed, size:.9 })); for (const one of workers) scene.add(one.root);
  const wears = power => { for (const one of workers) one.wear({ architects:1 }, power); };

  const views = {
    lab({ time, seconds:s, duration, cues, from:begins }) {
      const real = cues.real - begins, [x, y, z, a, b, c, fov] = way([0, -5.0, 2.7, -3.1, -7.4, 3.0, -6.6, 46], [2.8, -3.0, 2.2, .9, -2.4, 2.6, -5.5, 46], [real - .4, -.6, 1.75, 3.6, .15, 2.2, -2.2, 46], [duration + .4, .6, 1.6, 4.3, .4, 2.5, -2.4, 46])(s), dark = ease(real + .1, real + 1.7, s);
      look(camera, [x, y, z], [a, b, c], { fov }); desk.visible = true; rig.visible = spark.visible = young.visible = wave.visible = ray.visible = threads.visible = false; wears(1.1); lamp.shines(1, 2.5); lamp.light.position.set(1.12, top + .14, -1.42);
      globes.forEach((globe, i) => { const off = real + 1.55*(.75*(1 - globe.near/1.8) + .25*globe.late), share = 1 - ease(off, off + .22, s); lit.array[i] = share; globe.share = share; });
      back.intensity = mix(75, 3, dark); sky.intensity = mix(.38, .07, dark); fire.intensity = gold.intensity = blue.intensity = 0; sheet.children[0].material.color.setScalar(mix(1.0, .22, dark)); design(time, ease(1.2, real, s));
      silt.material.uniforms.shine.value = 0; silt.material.uniforms.still.value = mix(.10, .03, dark); silt.material.uniforms.push.value = 0;
      const sways = .10*Math.sin(time*1.3); beam.rotation.z = sways; for (const pan of pans) pan.rotation.z = -sways;
      const moves = Math.sin(time*1.9), [ours, second, third, fourth, fifth, sixth] = workers;
      stands(ours, [-1.95, 1.60 + .05*Math.sin(time), -.45], [.52, .62, -.62], [-.28, .55, .80], 1.0); ours.swim(time, { energy:.18, left:.78 + .22*moves, right:.78 - .22*moves, point:1, spread:.6 });
      stands(second, [.70, 1.35 + .05*Math.sin(time + 2), -.15], [-.45, .75, -.60], [.25, .55, .85], .85); second.swim(time + 5, { energy:.16, left:.30, right:.65 + .25*Math.sin(time*1.4), point:1 });
      stands(third, [3.3, 1.75 + .05*Math.sin(time + 4), -.45], [-.15, .45, -.90], [.05, .80, .55], .9); third.swim(time + 9, { energy:.18, left:.85 + .15*Math.sin(time*2.3), right:.75 + .2*Math.cos(time*1.9), spread:.5 });
      stands(fourth, [-3.9, 3.3 + .08*Math.sin(time*.8), -5.7], [-.45, .35, -.8], [.2, .8, .6], 1.0); fourth.swim(time + 13, { energy:.3, left:.9, right:.6 + .3*Math.sin(time*1.2) });
      stands(fifth, [2.6, 4.3 + .08*Math.sin(time*.7), -6.0], [.35, .40, -.8], [-.1, .8, .6], .95); fifth.swim(time + 17, { energy:.3, left:.6, right:.9 }); sixth.root.visible = false;
    },
    /** Three times it bursts, each time later. The fourth one holds. */
    experiments({ seconds:s, duration, cues, from:begins, bursts }) {
      const holds = cues.breakthrough - begins, span = holds - .2, offs = bursts ?? [.27*span, .57*span, .93*span], tries = [[.15, offs[0]], [offs[0] + .85, offs[1]], [offs[1] + .85, offs[2]]], last = [offs[2] + .55, Infinity]; let power = 0, size = .05, flash = 0, head = 0, runs = 99, push = 0, calm = 0, leans = 0;
      for (const [starts, off] of [...tries, last]) {
        if (s < starts) continue; const t = s - starts, final = off === Infinity, grown = final ? ease(.35, 1.7, t) : ease(.42, off - starts, t)**1.5, gone = final ? 0 : ease(off - .02, off + .10, s);
        head = ease(0, .34, t)*(1 - gone); power = ease(.28, .42, t)*(1 - gone)*mix(.35, 1, grown)*(final ? mix(.75, .16, ease(.8, 1.7, t)) : 1); size = mix(.035, final ? .075 : .26, grown); calm = final ? ease(.6, 1.6, t) : 0; leans = grown*(1 - (final ? 0 : ease(off + .02, off + .30, s)));
        if (s > off - .04) { const b = s - off; flash = ease(-.04, .09, b)*Math.exp(-Math.max(0, b - .09)*3.0); runs = 7.5*Math.max(0, b); push = Math.exp(-Math.max(0, b)*1.25); }
        else if (starts > 1) { const b = s - (starts - (final ? .55 : .85)); flash = Math.exp(-b*3); runs = 7.5*b; push = Math.exp(-b*1.25); }
      }
      const breaks = s - holds, open = ease(-.6, .7, breaks), shines = ease(.55, .66, breaks)*(1 - ease(1.25, 1.5, breaks)), returns = ease(1.15, 1.75, breaks), falls = 1 - ease(3.6, 4.4, breaks);
      // A low camera that glides towards the point.
      const shake = .035*push*Math.exp(-(((runs - 4.5)/2.2)**2)), [x, y, z, a, b, c, fov] = way([0, -1.7, .72, 4.6, .15, 2.35, -2.6, 44], [.57*span, -.9, .86, 3.5, .06, 2.45, -2.6, 43], [holds, -.25, 1.05, 2.55, 0, 2.55, -2.6, 42], [duration + .5, .10, 1.35, 1.95, 0, 2.55, -2.6, 42])(s);
      look(camera, [x + shake*Math.sin(s*43), y + shake*Math.sin(s*51 + 1), z], [a, b, c], { fov, roll:.4*shake*Math.sin(s*37) });
      desk.visible = false; rig.visible = spark.visible = true; lamp.shines(0); wears(.55);
      const burns = power*(.6 + 2.6*size/.26) + 9*flash, light = spark.material.uniforms; spark.position.copy(heart).addScaledVector(heart.clone().sub(camera.position).normalize(), .25); spark.quaternion.copy(camera.quaternion); light.size.value = size; light.power.value = power; light.flash.value = flash; light.calm.value = calm; light.time.value = s;
      beams.forEach((one, i) => { one.uniforms.head.value = T.MathUtils.clamp(head*1.25 - .05*i, 0, 1.05); one.uniforms.power.value = (.8*Math.min(1, head*2) + .8*power)*(1 - .55*calm); one.uniforms.time.value = s; });
      crystal.uniforms.power.value = .9*power + 2.6*flash; crystal.uniforms.warm.value = Math.min(1, size/.2);
      fire.intensity = 11*burns; fire.color.setRGB(1, mix(.80, .95, flash), mix(.58, .92, flash)); back.intensity = 1.6 + 16*flash; sky.intensity = .035 + .05*flash;
      wave.visible = runs > .05 && runs < 11; wave.scale.setScalar(Math.max(.01, runs)); wave.material.uniforms.power.value = 1.5*push;
      const water = silt.material.uniforms; water.shine.value = .42*burns; water.still.value = .012; water.wave.value = runs; water.push.value = runs < 14 ? push : 0;
      // The glass globes ring as the wave passes them.
      globes.forEach((globe, i) => { const since = (runs - globe.far)/7.5; lit.array[i] = since > 0 && runs < 60 ? .9*Math.exp(-since*2.6)*(.65 + .35*Math.sin(since*42)) : .02; globe.share = 0; });
      young.visible = open > 0; young.scale.setScalar(.52*open*(1 + .02*Math.sin(s*3))); inside.lookAt(camera.position); inside.rotateX(-.95); inside.rotateZ(s*.9); inside.material.color.setRGB(3.6, 2.9, 2.4).multiplyScalar(open);
      ray.visible = shines > .02; ray.scale.set(1, aim.length()*ease(.55, .68, breaks), 1); ray.material.color.setRGB(7, 7.4, 8).multiplyScalar(shines);
      threads.visible = returns > 0 && falls > 0; for (const { material } of threads.children) { material.uniforms.head.value = 1.1*returns; material.uniforms.power.value = .85*falls*(1 + 1.2*Math.exp(-Math.max(0, breaks - 1.5)*3)); } gold.intensity = 17*returns*falls; blue.intensity = 15*returns*falls;
      // They stand around it. With the spark they lean in, the wave throws them back, and when the light comes back they look at each other.
      const near = v => leans*.30 - .55*push*Math.exp(-(((runs - v)/1.6)**2)), glance = ease(2.2, 3.0, breaks), [ours, second, third, fourth, fifth, sixth] = workers;
      const around = [[ours, -1.75, 1.62, -.55, 1.0, .5], [second, 1.62, 1.50, -.35, 1.0, -.5], [third, -2.75, 2.70, -3.2, .95, .8], [fourth, 2.70, 2.85, -3.4, .95, -.8], [fifth, -.95, 4.35, -4.7, .9, .3], [sixth, 3.7, 1.35, -1.6, .9, -.6]], hand = Math.max(.35, ...tries.concat([last]).map(([starts]) => ease(starts - .5, starts - .05, s)*(1 - ease(starts + .3, starts + .9, s))), ease(.1, .5, breaks));
      around.forEach(([one, px, py, pz, size_, turn], i) => { const at = v3(px, py + .05*Math.sin(s*1.1 + i), pz), to = heart.clone().sub(at), far = to.length(), way_ = to.clone().normalize(), before = i < 2; at.addScaledVector(way_, near(far));
        const nose = before ? way_.clone().multiplyScalar(.75).add(v3(0, .62 - .3*leans, 0)) : way_.clone().multiplyScalar(.55 + .3*leans).add(v3(0, .75 - .35*leans, 0)), rear = before ? way_.clone().multiplyScalar(-.8).add(v3(0, .55, 0)) : way_.clone().multiplyScalar(-1).add(v3(0, .35, 0)); nose.x += glance*turn*(before ? 1.1 : .6);
        stands(one, at.toArray(), nose.toArray(), rear.toArray(), size_); one.swim(s + 7*i, { energy:.16 + .5*push*(runs < 9 ? 1 : 0), left:i ? .35 + .35*leans : hand, right:.3 + .4*leans, spread:.8, look:.3*leans, point:i ? 0 : 1 }); });
    },
  };
  function update(frame) {
    views[frame.view](frame);
    for (const globe of globes) { const { mesh, share } = globe; mesh.visible = share > .01; if (!mesh.visible) continue; mesh.material.color.setRGB(...globe.tint.map(v => v*share*(share < 1 ? 1.6 : 1))); mesh.lookAt(camera.position); if (globe.world) mesh.rotateZ(.05*Math.sin(frame.time*.8 + globe.far)); else { mesh.rotateX(globe.tip); mesh.rotateZ(globe.turns*frame.time); } }
    lit.needsUpdate = true; silt.material.uniforms.time.value = frame.time;
  }
  return { scene, camera, update };
}

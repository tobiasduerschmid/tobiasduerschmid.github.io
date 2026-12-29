// The lounge of the Stargazer at night, for all scenes with the crew in the rough film: a table with one lamp and mugs, the picture from the plates over it, a big window with the star far away,
// four people, Kite's light, and one empty chair. The faces are the game's own; bodies and room are stand-ins. Everybody is painted looking to the right, so whoever sits on the right side is mirrored.
import * as T from '/three/three.module.js';
import { takeFrom } from '/js/voidbound/cold-plates-acting.mjs';
import { createFaces } from '/js/voidbound/film-faces.mjs';
import { withinReach } from '/js/voidbound/within-reach.mjs';
import { filmCurve } from '/js/light-curve.mjs';
import { rests } from '/js/light-prepare.mjs';
import { colours, drawSign, ease, halo, littleLamp, look, lots, mix, v3 } from './draft-kit.mjs';

const read = async file => (await fetch(file, { cache:'no-cache' })).json().catch(() => ({}));
/** SIDE 1 sits on the left and looks to the right, -1 the other way round. */
const seats = { hana:{ name:'Sophia', at:[-.98, 1.40, .10], side:1, coat:0x1b2740 }, engineer:{ name:'Mara', at:[-.36, 1.43, -.48], side:1, coat:0x24140e }, pilot:{ name:'Malik', at:[.38, 1.46, -.48], side:-1, coat:0x14222e }, captain:{ name:'Captain', at:[1.0, 1.44, .10], side:-1, coat:0x0d1424 } }, people = Object.keys(seats);
const whoIs = Object.fromEntries(people.map(id => [seats[id].name, id]));
const moods = { 1:['longing', .4], 2:['interest', .6], 3:['joy', .45], 4:['interest', .7], 5:['interest', .3], 6:['joy', .5], 22:['longing', .7], 49:['concern', .5], 50:['longing', .5], 52:['interest', .5], 54:['concern', .6], 55:['hope', .6], 56:['longing', .5], 57:['concern', .35], 58:['joy', .7], 59:['joy', .55], 60:['joy', .4],
  61:['interest', .45], 62:['joy', .35], 63:['hope', .5], 64:['interest', .3], 67:['concern', .4], 68:['interest', .9], 70:['interest', .6], 71:['concern', .4], 72:['longing', .8], 74:['longing', .4], 75:['concern', .4], 76:['longing', .6], 77:['interest', .4], 79:['longing', .8] };

export async function createLounge() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .05, 80), faces = createFaces({ small:false }), [board, mouths] = await Promise.all([read('/assets/clip5/draft-4e-board.json'), read('/assets/clip5/draft-4e-mouths.json')]);
  await faces.prepare(people, rests());
  const spoken = board.lines.map(({ n, start, length, speaker, text }) => ({ n, begins:start, lasts:length, who:whoIs[speaker] ?? 'kite', text }));
  // Everybody plays each half of the clip as one take. In between only Malik says something to the camera.
  const takes = Object.fromEntries(people.map(id => [id, [[1, 6], [22, 22], [49, 80]].filter(([a, b]) => spoken.some(line => line.who === id && line.n >= a && line.n <= b)).map(([a, b]) => { const parts = spoken.filter(line => line.who === id && line.n >= a && line.n <= b).map(({ n, begins, lasts, text }) => ({ who:id, words:text, begins, lasts, cue:mouths[n], act:{ to:'self', mood:moods[n] ?? ['interest', .4], looks:['steady'], cues:[], end:'hold' } })); return { from:parts[0].begins, take:takeFrom(`clip-5 lounge ${id} ${a}`, parts, { seen:[parts[0].begins - 30, parts.at(-1).begins + parts.at(-1).lasts + 40] }) }; })]));

  // --- Where they look ---
  const lens = { hana:[-.60, .49, -.20, .06], captain:[-.30, .16, -.09, .02], pilot:[-.30, .16, -.09, .02], engineer:[-.30, .16, -.09, .02] };
  /** Gaze and turn of ID towards somebody, 'over' the table, 'table', 'window' or 'us'. */
  function towards(id, whom) {
    const { at, side } = seats[id], low = id === 'hana' ? .34 : .16;
    if (whom === 'us') return lens[id];
    if (whom === 'over') return [side*(0 - at[0]) > .6 ? .15 : .30, -.05, .05, -.05];
    if (whom === 'table' || whom === 'kite') return [.10, low + .55, .03, .14];
    if (whom === 'window') return [.62, -.05, .22, -.05];
    const far = side*(seats[whom].at[0] - at[0]), gx = far < 0 ? -.95 : mix(.42, .12, Math.min(1, far/2));
    return [gx, low, gx*.30, .02];
  }
  /** Whom somebody looks at, and since when. Whoever listens turns to the speaker a moment later; whoever speaks looks at the one who spoke before. */
  function attention(id, time, special) {
    const events = [[-1e9, 'over']]; let before = 'over';
    for (const { n, begins, lasts, who } of spoken) { const aim = who === id ? before === id ? 'over' : before : who; events.push([begins + (who === id ? -.1 : .22 + .07*people.indexOf(id)), aim]); if (who !== 'kite') before = who; const next = spoken.find(line => line.n === n + 1); if (!next || next.begins - begins - lasts > 2.2) events.push([begins + lasts + .9, 'over']); }
    for (const [from, whom] of special?.[id] ?? []) events.push([from, whom]);
    events.sort((a, b) => a[0] - b[0]);
    let now = towards(id, 'over'); for (const [from, whom] of events) { if (from > time) break; const share = ease(from, from + .55, time); if (time - from > 3) now = towards(id, whom); else now = now.map((v, i) => mix(v, towards(id, whom)[i], share)); }
    return now;
  }

  // --- The room ---------------------------------------------------------------------------------------------------------------------
  const lot = lots(5), dark = more => new T.MeshStandardMaterial({ color:0x20262f, roughness:.7, metalness:.25, ...more }), add = (shape, material, x, y, z) => { const mesh = new T.Mesh(shape, material); mesh.position.set(x, y, z); scene.add(mesh); return mesh; };
  scene.background = new T.Color(0x010308);
  add(new T.CylinderGeometry(.86, .82, .05, 64), dark({ color:0x5b4636, roughness:.45, metalness:.1 }), 0, .94, .05).scale.set(1.18, 1, .72); add(new T.CylinderGeometry(.10, .24, .9, 24), dark(), 0, .48, .05);
  const lamp = littleLamp(.085), home = [.04, 1.075, .12]; lamp.root.position.set(...home); scene.add(lamp.root); scene.attach(lamp.light);
  const mugs = [[-.62, .22, 0x9fb4c8], [-.30, -.12, 0xc98a5a], [.34, -.10, 0x7f9a86], [.60, .24, 0xb9b3a6]].map(([x, z, color]) => { add(new T.CylinderGeometry(.042, .036, .095, 24, 1, true), dark({ color, side:T.DoubleSide, metalness:0 }), x, 1.012, z); return add(new T.CylinderGeometry(.039, .039, .004, 24), dark({ color:0x2a1408, roughness:.2 }), x, 1.040, z); });
  // Kite: a small light on the table. It is brighter while it speaks.
  const kite = halo(new T.Color(.35, .75, 1), .20), disc = add(new T.CylinderGeometry(.035, .042, .012, 32), new T.MeshBasicMaterial({ color:0x2b6f96 }), -.16, .972, .30); kite.position.set(-.16, .985, .30); scene.add(kite);
  // The window, the stars, and their star far away.
  const night = new T.Group(); scene.add(night);
  const sky = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(Array.from({ length:900 }, () => [16*lot() - 8, 9*lot() - 2.6, -9 - 3*lot()]).flat(), 3)), new T.PointsMaterial({ color:0xc8d8ff, size:1.7, sizeAttenuation:false, transparent:true, opacity:.75 })), star = halo(new T.Color(1.5, .9, .35), 1.5), core = halo(new T.Color(3, 2.4, 1.5), .42); star.position.set(2.3, 2.35, -8.8); core.position.copy(star.position); night.add(sky, star, core);
  const wall = dark({ color:0x2b3442, roughness:.9 }), bar = (w, h, x, y, d = .12) => add(new T.BoxGeometry(w, h, d), wall, x, y, -2.4); bar(9, 1.0, 0, .62); bar(9, 1.4, 0, 3.55); bar(2.6, 4, -3.9, 1.9); bar(2.6, 4, 3.9, 1.9); bar(.07, 2, -.95, 1.9); bar(.07, 2, .95, 1.9); const sill = add(new T.BoxGeometry(5.4, .05, .34), dark({ color:0x2c3340 }), 0, 1.13, -2.25);
  // The empty chair, turned towards us.
  const chair = new T.Group(), cloth = dark({ color:0x8494ac, roughness:.8, metalness:.05 }); for (const [w, h, d, x, y, z] of [[.46, .07, .44, 0, .50, 0], [.46, .50, .06, 0, .80, -.22], [.05, .05, .40, -.25, .70, 0], [.05, .05, .40, .25, .70, 0], [.06, .48, .06, 0, .25, 0], [.42, .04, .42, 0, .02, 0]]) { const part = new T.Mesh(new T.BoxGeometry(w, h, d), cloth); part.position.set(x, y, z); chair.add(part); } chair.position.set(.62, .10, 1.02); chair.rotation.y = -.50; chair.scale.setScalar(.92); scene.add(chair);
  const cold = new T.DirectionalLight(0x7f9fdc, 1.1), amb = new T.HemisphereLight(0x50658c, 0x14110e, 1.5), front = new T.PointLight(0xffb870, 1.6, 5, 2); cold.position.set(1.2, 2.4, -3); front.position.set(.1, 1.8, 1.7); scene.add(cold, amb, front);

  // --- The people ---
  const cards = Object.fromEntries(people.map(id => {
    const { at, side, coat } = seats[id], own = document.createElement('canvas'), pen = own.getContext('2d'), map = new T.CanvasTexture(own); map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter;
    const material = new T.ShaderMaterial({ uniforms:{ portrait:{ value:map }, tint:{ value:v3(1, 1, 1) }, soft:{ value:0 } }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
      vertexShader:'varying vec2 at; void main(){ at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:`uniform sampler2D portrait; uniform vec3 tint; uniform float soft; varying vec2 at; ${filmCurve}
        void main(){ vec4 c=textureLod(portrait,at,soft); float a=c.a*smoothstep(.02,.20,at.y); if(a<.004) discard; gl_FragColor=vec4(undeveloped(pow(c.rgb/max(c.a,.01),vec3(2.2)))*tint*a,a); }` });
    const card = new T.Mesh(new T.PlaneGeometry(.66, .66), material), body = new T.Mesh(new T.SphereGeometry(1, 32, 20), dark({ color:coat, roughness:.95, metalness:0 })); card.scale.x = side; card.position.set(...at); card.renderOrder = 10 + at[2]*5; body.scale.set(.27, .30, .14); body.position.set(at[0] - side*.02, at[1] - .50, at[2] - .09); scene.add(card, body);
    return [id, { card, body, own, pen, map, material }];
  }));
  const lamplight = share => ({ direction:[.55, .36], key:[2.9, 1.95, 1.08].map(v => v*share), fill:[.16, .19, .29].map(v => v*(.4 + .6*share)), rim:[.12, .20, .36], modelled:1, eyes:[.09, .08, .07].map(v => v*share), mirrors:{ at:[.30, .16, .10, .10], look:[.35, 1, 0, 0], colour:[.9, .55, .2].map(v => v*share), world:[.02, .04, .07, .3] } });
  /** Everybody in the picture: who speaks stands in the light, the others sit in half of it. */
  function act(time, { shown = people, main, special, tone = 1, plate_ }) {
    for (const id of people) {
      const { card, body, own, pen, map, material } = cards[id], seen = shown.includes(id); card.visible = body.visible = seen; if (!seen) continue;
      const half = Math.max(0, takes[id].findLastIndex(({ from }) => from - 28 < time)), speaks = spoken.some(({ who, begins, lasts }) => who === id && time > begins - .5 && time < begins + lasts + .7), pose = { ...takes[id][half].take.pose(time) }, [gx, gy, turn, nod] = attention(id, time, special);
      pose.gazeX = gx + .03*Math.sin(time*.9 + at(id)); pose.gazeY = gy + .02*Math.sin(time*.7 + at(id)); pose.turn = turn + .3*(pose.turn ?? 0)*.2; pose.nod = nod + .5*((pose.nod ?? 0) - .05);
      const bad = Object.entries(pose).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v)).map(([k]) => k); if (bad.length) console.warn(`${id} at ${time.toFixed(1)}: ${bad}`);
      const { side } = seats[id], share = tone*(main === id || speaks ? 1.15 : .74), pixels = main === id ? 620 : 380, canvas = faces.draw(id, withinReach(pose, id), pixels, plate_ === 'paradise' ? { ...lamplight(share), key:[4.6, 4.7, 5.6].map(v => v*share), fill:[.28, .36, .62].map(v => v*share), direction:[.45, -.35] } : lamplight(share), 1);
      if (canvas) { if (own.width !== canvas.width) { own.width = own.height = canvas.width; map.dispose(); } pen.clearRect(0, 0, own.width, own.height); pen.drawImage(canvas, 0, 0); map.needsUpdate = true; }
      material.uniforms.soft.value = main && main !== id ? 1.3 : 0; card.scale.x = side;
    }
  }
  const at = id => 2*people.indexOf(id);

  // --- The picture over the table ----------------------------------------------------------------------------------------------------
  const sheet = Object.assign(document.createElement('canvas'), { width:1280, height:720 }), ink = sheet.getContext('2d'), plate = new T.CanvasTexture(sheet), hangs = new T.Mesh(new T.PlaneGeometry(1.44, .81), new T.MeshBasicMaterial({ map:plate, transparent:true, depthWrite:false, side:T.DoubleSide })), stills = {}; plate.colorSpace = T.SRGBColorSpace; hangs.position.set(0, 2.10, -.30); hangs.renderOrder = 6; scene.add(hangs);
  await Promise.all(Object.entries({ question:'/assets/stills/question.jpg', flowers:'/assets/clip5/draft-4-flowers.jpg', paradise:'/assets/clip5/draft-4-paradise.jpg' }).map(async ([name, src]) => { const image = new Image(); image.src = src; try { await image.decode(); stills[name] = image; } catch { console.log('no picture yet: ' + src); } }));
  let drawn;
  function show(what, signs) {
    const key = what + signs.map(v => v.toFixed(2)); if (key === drawn) return; drawn = key; ink.globalAlpha = 1; ink.clearRect(0, 0, 1280, 720);
    if (stills[what]) ink.drawImage(stills[what], 0, 0, 1280, 720);
    if (what === 'plate') { ink.fillStyle = 'rgba(120,170,220,.10)'; ink.fillRect(0, 0, 1280, 720); const own = lots(9); ink.fillStyle = 'rgba(255,214,140,.55)'; for (let row = 0; row < 15; row++) for (let i = 0; i < 82; i++) if (own() > .2) ink.fillRect(44 + i*14.6, 40 + row*21, 3 + 5*(own() > .8), 3 + 7*(own() > .6)); }
    if (what !== 'none') { ink.lineWidth = 7; ink.strokeStyle = 'rgba(160,212,255,.75)'; ink.strokeRect(4, 4, 1272, 712); }
    ['architects', 'listeners', 'skeptics'].forEach((kind, i) => { if (!signs[i]) return; const rgb = colours[kind].map(v => Math.round(255*v)).join(); ink.save(); ink.globalAlpha = signs[i]; ink.strokeStyle = ink.fillStyle = ink.shadowColor = `rgb(${rgb})`; ink.shadowBlur = 34; ink.lineWidth = 13; ink.lineCap = ink.lineJoin = 'round'; drawSign(ink, kind, 260 + 380*i, 365, i === 1 ? 116 : 138); ink.restore(); });
    plate.needsUpdate = true;
  }
  /** The small screen: the probes in their docks, sea water runs off them. */
  function docks(time) {
    ink.globalAlpha = 1; drawn = 'docks'; ink.fillStyle = '#071019'; ink.fillRect(0, 0, 1280, 720); ink.fillStyle = '#132130'; ink.fillRect(0, 0, 1280, 120); ink.fillRect(0, 640, 1280, 80);
    [250, 640, 1030].forEach((x, i) => { ink.strokeStyle = '#3d5266'; ink.lineWidth = 22; ink.beginPath(); ink.moveTo(x - 70, 110); ink.lineTo(x - 70, 210); ink.moveTo(x + 70, 110); ink.lineTo(x + 70, 210); ink.stroke(); const g = ink.createLinearGradient(x - 110, 0, x + 110, 0); g.addColorStop(0, '#5d7183'); g.addColorStop(.35, '#c4d3de'); g.addColorStop(1, '#33424f'); ink.fillStyle = g; ink.beginPath(); ink.ellipse(x, 350, 104, 176, 0, 0, 7); ink.fill(); ink.fillStyle = '#10202c'; ink.beginPath(); ink.arc(x, 390, 44, 0, 7); ink.fill(); ink.fillStyle = '#ffe9bd'; ink.beginPath(); ink.arc(x, 390, 15, 0, 7); ink.fill(); ink.fillStyle = '#8ff0a8'; ink.fillRect(x - 12, 226, 24, 9);
      ink.fillStyle = 'rgba(150,215,255,.85)'; for (let k = 0; k < 7; k++) { const t = (time*.9 + k*.37 + i*.21) % 1; ink.beginPath(); ink.ellipse(x - 60 + k*20, 520 + 120*t*t, 3.5, 9, 0, 0, 7); ink.fill(); } });
    plate.needsUpdate = true;
  }

  // --- Where the camera stands -------------------------------------------------------------------------------------------------------
  scene.userData.look = { warmth:0, vignette:.7, shade:0, haze:0, lampHaze:0, bloom:.7, grain:.6 };
  const wide = { at:[0, 1.66, 3.35], to:[0, 1.40, 0], fov:41 }, single = id => { const { at:[x, y, z], side } = seats[id]; return { at:[x + side*.42, y + .06, z + 1.42], to:[x + side*.19, y + .005, z], fov:30 }; };
  function update(frame) {
    const { view, time, seconds:s, duration, cues, picture:plate_ = 'plate', person, later } = frame, u = Math.min(1, s/duration), signs = ['architects', 'listeners', 'skeptics'].map((_, i) => cues.signs === undefined ? 0 : .8*ease(cues.signs + .5*i, cues.signs + .5*i + .9, time)*(1 - ease(cues.over - .8, cues.over, time)));
    const talk = spoken.find(({ who, begins, lasts }) => who === 'kite' && time > begins && time < begins + lasts), sound = talk ? .65 + .35*Math.sin(time*17)*Math.sin(time*7.3) : 0; kite.material.opacity = .30 + .70*sound; kite.scale.setScalar(.14 + .22*sound); disc.material.color.setRGB(.10 + .3*sound, .35 + .5*sound, .55 + .45*sound);
    const placed = cues.window === undefined ? 0 : ease(cues.window + 1.2, cues.window + 5.2, time), dims = cues.dims === undefined ? 0 : [0, 1.5].reduce((sum, from) => sum + ease(cues.dims + from, cues.dims + from + .3, time)*(1 - ease(cues.dims + from + .7, cues.dims + from + 1.1, time)), 0);
    star.material.opacity = core.material.opacity = 1 - dims; star.visible = core.visible = dims < .99; for (const mug of mugs) mug.visible = !later;
    lamp.root.position.set(...home).lerp(v3(.14, 1.29, -2.20), placed); lamp.root.position.y += .34*Math.sin(Math.PI*placed); lamp.shines(1, 1.5); lamp.light.position.copy(lamp.root.position).add(v3(0, .10, .05)); front.intensity = 1.6*(1 - .6*placed);
    chair.visible = view === 'wide' || view === 'draws back' || view === 'window'; hangs.visible = plate_ !== 'none'; hangs.material.opacity = .92; hangs.material.color.setScalar(1.15);
    hangs.position.set(0, 2.10, -.30); hangs.scale.setScalar(1); night.visible = view !== 'docks';
    if (view === 'docks') { docks(time); act(time, { shown:[] }); look(camera, [0, 2.10, mix(.92, .84, u)], [0, 2.10, -.3], { fov:42 }); return; }
    show(plate_, signs);
    const special = { hana:[...cues.us === undefined ? [] : [[cues.us, 'us']], ...cues.window === undefined ? [] : [[cues.window, 'window']]], ...cues.dims === undefined ? {} : Object.fromEntries(['captain', 'pilot', 'engineer'].map(id => [id, [[cues.dims + .5, 'window']]])) };
    if (view === 'draws back') {
      // Exactly the last picture of clip 4 fills the screen, then we go back from it.
      const back = ease(cues.back, cues.back + 3.6, time), close = .81/2/Math.tan(20*Math.PI/180);
      look(camera, v3(0, 2.10, -.30 + close).lerp(v3(...wide.at), back).toArray(), v3(0, 2.10, -.30).lerp(v3(...wide.to), back).toArray(), { fov:mix(40, wide.fov, back) }); hangs.material.opacity = mix(1, .92, back); hangs.material.color.setScalar(1); act(time, { special });
    } else if (view === 'wide') { look(camera, [wide.at[0] + .10*u - .05, wide.at[1], wide.at[2] - .16*u], wide.to, { fov:wide.fov }); act(time, { special }); }
    else if (view === 'table') { look(camera, [mix(-.10, .06, u), 1.44, 2.05 - .10*u], [0, 1.40, -.2], { fov:40 }); act(time, { special }); }
    else if (view === 'window') { hangs.material.opacity = .92*(1 - ease(cues.window + .3, cues.window + 2.6, time)); act(time, { special, tone:1 - .5*placed, main:'hana' }); const { card, body } = cards.hana, x = mix(seats.hana.at[0], -.24, placed), z = mix(seats.hana.at[2], -1.78, placed), y = 1.40 + .20*ease(cues.window, cues.window + 1.1, time); card.position.set(x, y, z); body.position.set(x - .02, y - .50, z - .09); look(camera, v3(-.05, 1.57, 2.95).lerp(v3(.02, 1.62, .75), ease(cues.window + .3, cues.window + 6, time)).toArray(), v3(.05, 1.58, -.4).lerp(v3(.04, 1.52, -2.2), ease(cues.window + .3, cues.window + 6, time)).toArray(), { fov:38 }); }
    else { const { at, to, fov } = single(person), { side } = seats[person], near = cues.us === undefined ? 0 : ease(cues.us - .2, cues.us + 1.4, time); look(camera, [at[0] - side*.05*u - side*.20*near, at[1], at[2] - .10*u - .10*near], [to[0], to[1] + .07*near, to[2]], { fov }); act(time, { main:person, special, plate_ }); if (near > 0) { hangs.position.set(-.55, 1.80, -.75); hangs.scale.setScalar(.75); } }
    if (view !== 'window') { cards.hana.card.position.set(...seats.hana.at); cards.hana.body.position.set(seats.hana.at[0] - .02, seats.hana.at[1] - .50, seats.hana.at[2] - .09); }
  }
  return { scene, camera, update, dispose() { faces.dispose(); } };
}

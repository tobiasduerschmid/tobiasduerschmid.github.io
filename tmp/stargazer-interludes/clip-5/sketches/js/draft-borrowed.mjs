// Scenes that exist already, with what the rough film adds to them: the last page of clip 4, its golden fans on the sea with our Listener, the whirl with golden rays on everybody, and the last picture.
import * as T from '/three/three.module.js';
import { builder, crowd, ease, mix, overlay, stands, v3, write } from './draft-kit.mjs';

export async function createLastPage(tools) {
  const set = await (await import('/js/glass-lantern.mjs')).createGlassLantern(tools);
  return { get scene() { return set.scene; }, get camera() { return set.camera; }, inner:set.inner, update:frame => set.update({ ...frame, name:'question' }), dispose:set.dispose };
}

/** Night over the sea. The Listeners lie at the surface under the stars and look up. The sea is that of clip 4, after its fans have closed; the last of them is taken away. */
export async function createNight(tools) {
  const set = await (await import('/js/listeners-take.mjs')).createListeners(tools), { scene, camera } = set, fans = [scene.children[0], ...scene.children.filter(item => item.isGroup && item.children.length > 8)], listener = builder({ seed:8 }), others = [61, 67, 73, 79, 83, 89, 97].map(seed => builder({ seed })), page = overlay(scene, camera);
  scene.add(listener.root, ...others.map(({ root }) => root));
  for (const one of [listener, ...others]) one.wear({ listeners:1 }, 1.8);
  const ahead = v3(), side = v3();
  function update(frame) {
    const { time, seconds:s, duration, cues, near, share = [0, 1] } = frame;
    set.update({ ...frame, name:'silent', seconds:8.6 + .02*s });
    for (const item of fans) item.visible = false;
    camera.position.y = 1.25; camera.updateMatrixWorld();
    camera.getWorldDirection(ahead).setY(0).normalize(); side.crossVectors(ahead, v3(0, 1, 0));
    // Through them, past our Listener, and up to the stars.
    const u = mix(...share, Math.min(1, s/duration)), from = camera.position.clone(); camera.position.addScaledVector(ahead, mix(-4.5, 1.6, u)).addScaledVector(side, mix(-6.5, -2.4, u)).setY(mix(1.0, 2.0, u)); camera.rotation.x += mix(.03, .17, ease(.2, 1, u)); camera.rotateY(mix(-.36, -.17, u)); camera.updateMatrixWorld();
    const hello = ease(cues.hello - .3, cues.hello + 1.0, time), puzzled = ease(cues.same - .2, cues.same + 1.0, time), swims = (one, far, x, i) => {
      // So far away, at X in the picture from -1 to 1, and half in the water.
      const at = from.clone().addScaledVector(ahead, far).addScaledVector(side, .63*far*x).setY(.42 + .08*Math.sin(time*.8 + i));
      stands(one, at.toArray(), ahead.clone().multiplyScalar(.55).addScaledVector(side, .10*Math.sin(2*i) + (i ? 0 : .5*puzzled*Math.sin(time*.9))).add(v3(0, 1, 0)).toArray(), v3(0, .5, 0).addScaledVector(ahead, -1).toArray(), 1.25);
      one.wear({ listeners:1 }, 1.25 + 1.5*Math.max(0, Math.sin(time*1.05 - far*.16))**4*(1 - ease(cues.same - 1, cues.same, time)));
      one.swim(time + 7*i, { energy:.22, glide:.4, right:(i % 3 ? .25 : 1)*hello + .15 + (i ? 0 : .25*hello*Math.sin(time*5)), left:.15 + (i % 3 === 1 ? .8*hello : 0), look:.6, spread:1 });
    };
    swims(listener, 5.6, -.40, 0);
    [[9.5, .30, 1], [12, .62, 2], [11, -.86, 3], [16, .88, 4], [19, .08, 5], [23, .40, 6], [21, -.10, 7]].forEach(([far, x, i]) => swims(others[i - 1], far, x, i));
    // Close to one of them: its WING that listens, or its HAND before the stars.
    if (near) {
      const one = near === 'wing' ? listener : others[2], at = one.root.position, v = s/duration, eye = at.clone(), to = at.clone();
      if (near === 'wing') { eye.addScaledVector(ahead, mix(-2.5, -2.0, v)).addScaledVector(side, mix(-1.5, -.8, v)).setY(at.y + mix(.62, .42, v)); to.addScaledVector(side, mix(.45, .70, v)).setY(at.y + mix(.72, .98, v)); one.swim(time, { energy:.35, glide:.2, left:.15, right:mix(.2, .55, v), look:.9, spread:1 }); }
      else { eye.addScaledVector(ahead, mix(-2.1, -1.55, v)).addScaledVector(side, mix(.75, .55, v)).setY(at.y + .50); to.addScaledVector(side, mix(.10, .20, v)).setY(at.y + mix(1.05, 1.12, v)); one.swim(time, { energy:.2, glide:.4, left:.15, right:1, look:.8, spread:1 }); }
      camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(to); camera.updateMatrixWorld(); camera.userData.aperture = 0;
    }
    // The primes are the same wherever one looks, so they do not say which way to go.
    const same = ease(cues.same + .4, cues.same + 2.2, time);
    page.root.visible = false;
    if (same > 0) page.draw(pen => {
      const [x0, y0] = [610, 390]; pen.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const a = Math.PI*(1.06 + .88*i/6), reach = mix(120, 330, same), x = x0 + 1.32*reach*Math.cos(a), y = y0 + .80*reach*Math.sin(a); pen.strokeStyle = `rgba(255,208,110,${.75*same})`; pen.lineWidth = 3; pen.setLineDash([2, 11]); pen.beginPath(); pen.moveTo(x0 + 110*Math.cos(a), y0 + 80*Math.sin(a)); pen.lineTo(x, y); pen.stroke(); pen.setLineDash([]);
        pen.fillStyle = `rgba(255,236,180,${same})`; [2, 3, 5].forEach((many, row) => { for (let k = 0; k < many; k++) { pen.beginPath(); pen.arc(x + 1.10*34*Math.cos(a) + (k - (many - 1)/2)*13, y + 34*Math.sin(a) + (row - 1)*14, 4.4, 0, 7); pen.fill(); } }); }
      write(pen, '?', x0 + 10, y0 - 36, 84, '#ffd46e', ease(cues.which - .2, cues.which + .3, time));
    });
  }
  return { scene, camera, update, dispose:set.dispose };
}

/** The whirl as others build it. Its camera and the two dims get the times of this film, and over the lights of the crew lie the golden rays of the Listeners. */
export async function createGoldenWhirl(tools) {
  // The lenses in its window are made for the size of the picture, so the renderer has to have that before.
  const { renderer } = tools, host = renderer.domElement.parentElement;
  renderer.setSize(host.clientWidth*devicePixelRatio, host.clientHeight*devicePixelRatio, false);
  const plan = await import('./whirl-scene.mjs'), set = await (await import('./whirl.mjs')).createWhirl(tools), { scene, camera } = set, stops = plan.camera.map(stop => ({ ...stop }));
  // The little one in the middle belongs to no group, so it keeps only its own scattered lights.
  const little = scene.children[3].children[1], groups = [], look = item => { if (item === little) return; const own = item.children.filter(child => child.isMesh && child.geometry.attributes.bones); if (own.length) groups.push(own); item.children.forEach(look); };
  look(scene);
  const bodies = [...new Set(groups.flat())].filter(mesh => !mesh.isInstancedMesh), cards = crowd({ count:bodies.length, kind:'listeners', power:2.0 }).signs, world = new T.Matrix4();
  scene.add(cards);
  let timed;
  function update(frame) {
    const { from, cues, seconds, duration } = frame, pair = cues.pair - from;
    if (!timed) {
      timed = true;
      stops.slice(0, 3).forEach((stop, i) => { plan.camera[i].at = [0, .4, pair + 2.4][i]; });
      if (cues.years) plan.camera.push({ ...stops[2], at:cues.years - from }, { at:cues.little - from + .6, eye:[-.35, 7.3, -2.5], look:[.45, 1.2, -.35], lens:35, lean:.05, focus:5.2, aperture:.10 }, { at:cues.little - from + 6.4, eye:[1.5, 8.0, -1.7], look:[.22, 1.0, -.20], lens:35, lean:-.16, focus:6.1, aperture:.10 }, { at:cues.drop - from + .4, eye:[.6, 23, -1.2], look:[-.3, 0, .2], lens:28, lean:.22, focus:18, aperture:.10 }, { at:duration + 1.4, eye:[.2, 8.2, -2.0], look:[.10, 1.0, -.25], lens:34, lean:.05, focus:6, aperture:.10 });
      // The star goes dark once with "out there", and at the end it stays dark: only their own lights are left.
      // It gets dark when the flute is alone, after we have been above all of them once more.
      const dark = []; for (let at = cues.drop - from; at < duration + 1; at += .58) dark.push(at);
      plan.star.count.splice(0, plan.star.count.length, cues.first - from + .3, ...cues.years ? dark : [cues.drop - from]);
      if (plan.lamps?.ripple) plan.lamps.ripple.at = cues.drop - from + .9;
    }
    set.update(frame);
    scene.updateMatrixWorld();
    bodies.forEach((mesh, i) => cards.setMatrixAt(i, world.copy(mesh.matrixWorld)));
    cards.instanceMatrix.needsUpdate = true;
  }
  return { scene, camera, update, dispose:set.dispose };
}

/** The last picture. SHUT: nearly dark, and with "Two." it opens and closes once. OPENS: it opens and stops half-way. */
export async function createLastPicture({ renderer }) {
  const set = await (await import('./outline.mjs')).createOutline({ renderer });
  return { ...set, update({ view, seconds, time, cues }) {
    const once = view === 'shut' && cues.two ? ease(cues.two + .15, cues.two + .5, time)*(1 - ease(cues.two + 1.2, cues.two + 1.6, time)) : 0;
    set.update({ time:20, seconds:view === 'shut' ? .3 + .42*once : seconds });
  } };
}

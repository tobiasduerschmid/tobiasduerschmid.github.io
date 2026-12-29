// A picture of clip 4 with a slow move, and builders of the rough film in front of it.
import * as T from '/three/three.module.js';
import { builder, look, stands } from './draft-kit.mjs';

export async function createPainted() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 16/9, .1, 100), loader = new T.TextureLoader(), names = ['descent', 'record'];
  const maps = Object.fromEntries(await Promise.all(names.map(async name => { const map = await loader.loadAsync(`/assets/stills/${name}.jpg`); map.colorSpace = T.SRGBColorSpace; return [name, map]; })));
  const far = 20, high = 2*far*Math.tan(20*Math.PI/180), back = new T.Mesh(new T.PlaneGeometry(high*16/9, high), new T.MeshBasicMaterial({ map:maps.descent, fog:false })); back.position.z = -far; scene.add(back);
  const diggers = [3, 31, 37].map(seed => builder({ seed })), rock = new T.InstancedMesh(new T.IcosahedronGeometry(.10, 0), new T.MeshStandardMaterial({ color:0x9a8a72, roughness:1 }), 60), pose = new T.Object3D(); for (const { root } of diggers) scene.add(root); scene.add(rock); rock.frustumCulled = false;
  const lamp = new T.PointLight(0xffb45e, 60, 40, 2), sky = new T.HemisphereLight(0x5a7ac0, 0x0a0a14, 1.1); lamp.position.set(-1.5, -1.5, -5); scene.add(lamp, sky);
  scene.userData.look = { warmth:0, vignette:.5, shade:0, haze:0, lampHaze:0, bloom:.6, grain:.6 };
  const views = {
    /** The digging in the trench. They carry the rock away. */
    dig(time, s, u) {
      back.material.map = maps.descent; back.scale.setScalar(1.08 + .10*u); back.position.set(.5 - .4*u, .3 - .5*u, -far);
      [[-3.4, 1.5, -9, 1.5], [-1.0, -.3, -11, 1.4], [2.9, .4, -8, 1.5]].forEach(([x, y, z, size], i) => { const strikes = Math.sin(time*3.1 + 2*i); stands(diggers[i], [x + .10*s*(i - 1), y - .10*s + .08*strikes, z], [i === 2 ? -.8 : .35, -.75 - .1*strikes, -.35], [i === 2 ? -.2 : .2, .55, .8], size); diggers[i].swim(time + 5*i, { energy:.35, left:.6 + .4*strikes, right:.6 - .4*strikes }); diggers[i].wear({ architects:1 }, 1.9); });
      for (let i = 0; i < 60; i++) { const t = (time*.35 + i/60*7.3) % 1; pose.position.set(-2.2 + 1.4*Math.sin(i*2.3) + 2*t, -2.2 + 5.2*t + .3*Math.sin(i), -11 + Math.cos(i*1.7)); pose.rotation.set(i, t*4, i*.7); pose.scale.setScalar((.6 + .8*((i*7) % 10)/10)*Math.min(1, 6*t, 6*(1 - t))); pose.updateMatrix(); rock.setMatrixAt(i, pose.matrix); } rock.instanceMatrix.needsUpdate = true; rock.visible = true;
    },
    /** Plates of glass in their frames: the city recorded everything by itself. */
    plates(time, s, u) { back.material.map = maps.record; back.scale.setScalar(1.05 + .06*u); back.position.set(.35 - .7*u, 0, -far); rock.visible = false; for (const { root } of diggers) root.visible = false; },
  };
  return { scene, camera, update({ view, time, seconds, duration }) { look(camera, [0, 0, 0], [0, 0, -1], { fov:40 }); views[view](time, seconds, Math.min(1, seconds/duration)); } };
}

// Render just the rig collision probes on the production timeline. This also
// walks secondary views, including the camera operator reflected in glass.
import { parseArgs } from 'node:util';
import { withStage } from './studio.mjs';
import { catalogue,recording } from './job.mjs';

const field = {type:'string'};
const { values } = parseArgs({options:{cache:field,from:field,duration:field,fps:field}});
const job = recording({ fps:'60',...values,output:'probe-'+process.pid+'.mp4',width:'640',samples:'1' },await catalogue());

async function play({from,fps,frames}) {
  const { film } = globalThis.stage;
  const { lens } = film;
  const { ShaderLib } = await import('/js/vendor/three/0.185.1/three.module.min.js');
  const { model } = await import('/js/voidbound/other-astronomers/assets.mjs');
  const { photographers,sitting } = await import('/js/voidbound/other-astronomers/glass-photos.mjs');
  const { gauge } = await import('/scripts/stargazer-render/hand-probes.mjs');
  const { about } = await model('builder');
  const check = gauge(about.bones);
  const rigs = new WeakMap(), counts = {}, coverage = new Set();
  let seen,stamp;

  function sample(scene) {
    if (!scene?.traverseVisible) return;
    scene.traverseVisible(mesh => {
      if (!mesh.geometry?.hasAttribute('bones') || seen.has(mesh)) return;
      // Only the body carries the complete rig. The harness, wrist band
      // and water shell inherit those same matrices.
      if (!/^(near\d|far\d|operator)$/.test(mesh.geometry.name)) return;
      if (!rigs.has(mesh)) {
        // Reflections share the skin material with the actor but do not
        // carry its separate shadow material.
        const shader = { ...ShaderLib.standard, uniforms:{} };
        mesh.material.onBeforeCompile(shader,lens.renderer);
        rigs.set(mesh,shader.uniforms);
      }
      seen.add(mesh);
      const suited = mesh.parent.children.some(child => child.geometry?.hasAttribute('armAt'));
      const pose = rigs.get(mesh);
      const name = mesh.parent.name || mesh.geometry.name;
      check.test(mesh,pose,suited,stamp+' '+name+' seed '+pose.individual.value.y);
      coverage.add(suited ? 'suited' : mesh.material.defines?.BRACED_WRISTS ? 'braced' :
        mesh.isInstancedMesh ? 'school' : pose.build.value.x>1.1 ? 'child' : 'adult');
    });
  }

  // Keep the real scene clocks and all update functions including secondary
  // passes. The colour image and its postprocessing are unnecessary here.
  const { warm,project,renderer } = lens;
  const draw = renderer.render;
  function pose(set,frame,time) {
    stamp = frame.name+' @ '+time.toFixed(5);
    seen = new Set();
    renderer.render = sample;
    try {
      set.update({...frame,fineness:2});
      sample(set.scene);
      for (const inner of set.inner ?? []) sample(inner);
      counts[frame.name] = (counts[frame.name] ?? 0) + seen.size;
    } finally { renderer.render = draw; }
  }
  lens.warm = async () => {};
  lens.project = (set,frame,gain,outgoing,time) => {
    if (outgoing) pose(outgoing.set,outgoing.frame,time);
    pose(set,frame,time);
  };
  try {
    let previous;
    for (let i=0; i<frames; ++i) {
      const time = from+i/fps;
      if (!film.show(time)) {
        if (!await film.still(time)) throw Error('Missing frame '+time);
        film.discard(time);
      }
      const shot = film.shots.findLast(item => item.from<=time).name;
      if (shot!==previous) {
        console.log('Probing '+shot+' at '+time.toFixed(3));
        previous=shot;
      }
    }
    for (const name of Object.keys(photographers)) {
      stamp = name;
      seen = new Set();
      sample((await sitting(name)).scene);
      counts[name] = seen.size;
    }
    return { frames,...check.report(),counts,coverage:[...coverage] };
  } finally {
    lens.warm=warm;
    lens.project=project;
    check.dispose();
  }
}

await withStage(job,async (page,check) => {
  page.on('console',line => { if (line.text().startsWith('Probing ')) console.log(line.text()); });
  const report = await page.evaluate(play,{from:job.from,frames:job.frames,fps:job.fps});
  check();
  console.log(JSON.stringify(report,null,2));
  if (!report.checked) throw Error('No pose was checked');
  if (!values.from && !values.duration) {
    for (const role of ['adult','child','school','suited','braced']) {
      if (!report.coverage.includes(role)) throw Error('Missing cast member '+role);
    }
  }
});

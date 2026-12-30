import * as T from '/three/three.module.js';
import { canvas, recoverLight } from '/js/light-pass.mjs';
import { reconstruction,sampleCamera,sampleGrid } from './sampling.mjs';
import { cinemaExposure } from './cinema.mjs';
import { atMoment,frameSpan,motionSamples,shutterGrid } from './shutter.mjs';
import { prepareSurfaces } from './surfaces.mjs';
import { lightRays } from './light-rays.mjs';

// Sum in scene-linear HDR, before depth of field, glare, tone mapping, grain
// and the display transfer function. An FP16 target avoids an 8-bit round-trip.
function accumulator(count) {
  const sum = canvas(), plane = new T.PlaneGeometry(2,2), eye = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const image = { value:null }, taps = { value:new T.Vector4() }, blend = { value:new T.Vector2() };
  const material = new T.ShaderMaterial({
    depthTest:false, depthWrite:false, transparent:true, uniforms:{ image,taps,blend,weight:{ value:1/count } },
    blending:T.AdditiveBlending, premultipliedAlpha:true,
    vertexShader:'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:`uniform sampler2D image; uniform float weight; uniform vec4 taps; uniform vec2 blend;
      ${recoverLight}
      void main(){
        vec2 stepSize=1./vec2(textureSize(image,0));
        vec4 uv=(gl_FragCoord.xyxy+taps)*stepSize.xyxy;
        vec4 lower=mix(textureLod(image,uv.xy,0.),textureLod(image,uv.zy,0.),blend.x);
        vec4 upper=mix(textureLod(image,uv.xw,0.),textureLod(image,uv.zw,0.),blend.x);
        vec4 sampleLight=mix(lower,upper,blend.y);
        sampleLight.rgb=recoverLight(image,ivec2(gl_FragCoord.xy),sampleLight.rgb);
        gl_FragColor=sampleLight*weight;
      }`,
  });
  const screen = new T.Mesh(plane,material);
  screen.frustumCulled = false;
  function collect(renderer,target,light,first,x,y,passes) {
    material.uniforms.weight.value = 1/(count*passes);
    sum.setSize(target.width,target.height);
    renderer.setRenderTarget(sum);
    const clear = renderer.autoClear;
    try {
      renderer.autoClear = false;
      image.value = light;
      const horizontal = reconstruction(x), vertical = reconstruction(y);
      taps.value.set(horizontal.lower,vertical.lower,horizontal.upper,vertical.upper);
      blend.value.set(horizontal.blend,vertical.blend);
      // The first draw overwrites last frame. Ignore the scene's clear color.
      material.blending = first ? T.NoBlending : T.AdditiveBlending;
      renderer.render(screen,eye);
    } finally {
      renderer.autoClear = clear;
    }
    return sum.texture;
  }
  return { collect, dispose(){ sum.dispose(); plane.dispose(); material.dispose(); } };
}

/** Isolated capture profile for a Three.js film. Sub-scenes such as the macro
 * plate, the camera operator and mirrored orbs can have independent cameras. */
export function exposure({width,samples,trace,shutter=0,fps=24}) {
  const points = sampleGrid(samples), surfaces = prepareSurfaces();
  const times = shutterGrid(points);
  const grids = new Map();
  function grid(passes) {
    if (!grids.has(passes)) grids.set(passes,motionSamples(times,passes));
    return grids.get(passes);
  }
  const sum = samples>1 && accumulator(samples), rays = trace && lightRays();
  let restore, prepared = new WeakSet(), repeat = false, moving = false;
  // Sets with their own raw WebGL projectors (the stellar shell and the
  // crater) need the same film-plane shift before Three composites them.
  let layers;
  function begin() { layers = []; }
  function beforeSample(draw) {
    if (!layers) return false;
    layers.push(draw);
    return true;
  }
  function install(renderer) {
    const render = renderer.render;
    renderer.render = function (subject,camera) {
      if (subject.isScene && !prepared.has(subject)) {
        surfaces.prepare(subject,this);
        prepared.add(subject);
      }
      return render.call(this,subject,camera);
    };
    restore = () => { renderer.render=render; };
  }
  function expose(renderer,target,set,frame) {
    const { scene,camera } = set;
    const autoUpdate = renderer.shadowMap.autoUpdate;
    const { angle,passes } = shutter === 'cinema'
      ? cinemaExposure(frame.from+frame.seconds) : { angle:shutter,passes:1 };
    // An individual shot may request a shorter or longer exposure. At one
    // sample retain the centre pose, including in the real-time preview.
    const degrees = samples > 1 ? frame.shutterDegrees ?? angle : angle;
    const span = degrees ? frameSpan(degrees,fps,frame) : 0;
    const divided = span ? passes : 1;
    let plates = layers;
    let picture;
    // Materials with their own reflection model can decline the extra ray.
    target.texture.userData.traceReflections=!!rays&&!scene.userData.macro;
    // A set can replace geometry as it animates. Revisit its scenes once per
    // frame, reusing each refined mesh and light across all subpixel draws.
    prepared = new WeakSet();
    function sample(x,y) {
      for (const project of plates) project(x,y);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene,camera);
      // Ray origins must use the same projection as their depth samples.
      // A macro shot traces its inner depth layers in glass-lens instead.
      const light = rays && !scene.userData.macro
        ? rays.cast(renderer,target,target.texture,camera,scene) : target.texture;
      picture = sum ? sum.collect(renderer,target,light,!repeat,x,y,divided) : light;
      // A shift in the film plane alone leaves the shadow casters in place.
      if (!span) renderer.shadowMap.autoUpdate = false;
      repeat = true;
    }
    try {
      // Re-evaluate animation, the camera and raw WebGL layers together.
      if (span) {
        moving = true;
        const draws = grid(divided);
        for (const { index,offset } of draws) {
          begin();
          // The centres sample equal time intervals. A fast point source
          // can integrate its path across its own interval without a gap.
          set.update({ ...atMoment(frame,span*offset), shutterStep:span/draws.length });
          plates=layers;
          layers=undefined;
          sampleCamera(camera,target.width,target.height,[points[index]],sample);
        }
      } else {
        layers=undefined;
        sampleCamera(camera,target.width,target.height,points,sample);
      }
      if (span && times.at(-1)!==0) {
        begin();
        set.update(frame);
      }
      return picture;
    } finally {
      layers = undefined;
      renderer.shadowMap.autoUpdate = autoUpdate;
      moving = false;
      repeat = false;
    }
  }
  function glass(renderer,target,camera,world) {
    return rays ? rays.cast(renderer,target,target.texture,camera,world) : target.texture;
  }
  function dispose() {
    restore?.();
    if (sum) sum.dispose();
    if (rays) rays.dispose();
  }
  return { ultra:true,reconstructed:!!sum,width,fps,install,begin,beforeSample,expose,glass,shadow:surfaces.shadow,dispose,counts:surfaces.counts,
    get repeat(){ return repeat; }, get moving(){ return moving; } };
}

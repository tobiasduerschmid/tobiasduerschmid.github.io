// Rig-space collision probes for the offline motion test. Use the film's
// vertex shader so swimming, age, bracing, instancing and shoulder swing
// are all evaluated AFTER an actor has finished posing for a frame.
import * as T from '../../js/vendor/three/0.185.1/three.module.min.js';
import { swimming } from '../../js/voidbound/other-astronomers/builder-stroke.mjs';

const capacity = 512;

// Overlapping balls cover the snout, both palms and each of the 36 links.
// Distances are in half wing spans. The radii include room between samples.
// The helmet flares below the neck and extends past the soft nose.
function probes(bones, suited) {
  const points = [];
  const crown = suited
    ? [[.67,.260],[.76,.242],[.86,.236],[.95,.226],[1.04,.209],[1.09,.163]]
    : [[.64,.148],[.70,.108],[.77,.098],[.84,.092],[.91,.086],[.97,.073],[1.016,.055]];
  for (const [depth,radius] of crown) {
    points.push({ at:[0,-.01,-depth], radius, joint:0 });
  }
  const head = points.length;
  for (const left of [false,true]) {
    const side = left ? 'left' : 'right';
    for (let i=2; i<bones.length; ++i) {
      const { at,axes,long,name } = bones[i];
      const joint = (left ? 25 : 0) + (i===2 ? 6 : i+4);
      // Each end of the finger row has a wider opposable pad.
      const thumb = (i>=3 && i<=5) || (i>=18 && i<=20);
      const radius = (i===2 ? .078 : thumb ? .030 : .024) + (suited ? .006 : 0);
      const steps = Math.ceil(long/.034);
      for (let j=0; j<=steps; ++j) {
        const sample = at.map((v,k) => v + axes[2][k]*long*j/steps);
        if (left) sample[0] *= -1;
        points.push({ at:sample, radius, joint, part:side+' '+name });
      }
    }
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p => p.at),3));
  geometry.setAttribute('bones',new T.Float32BufferAttribute(points.flatMap(p => [p.joint/255,0,0,0]),4));
  geometry.setAttribute('held',new T.Float32BufferAttribute(points.flatMap(() => [1,0,0,0]),4));
  return { geometry,head,points };
}

function markers({ geometry,points }, braced, school) {
  const material = new T.ShaderMaterial({
    defines:{ ...braced && { BRACED_WRISTS:1 }, ...school && { USE_INSTANCING:1 } },
    uniforms:{ row:{ value:0 } },
    vertexShader:swimming+`
      uniform float row;
      varying vec3 here;
      void main(){
        vec3 ignored;
        pose(position,vec3(0,1,0),here,ignored);
        vec2 pixel=vec2(float(gl_VertexID),row+float(gl_InstanceID))+.5;
        gl_Position=vec4(pixel/vec2(${points.length}.,${capacity}.)*2.-1.,0.,1.);
        gl_PointSize=1.;
      }`,
    fragmentShader:'varying vec3 here; void main(){ gl_FragColor=vec4(here,1.); }',
    depthWrite:false,depthTest:false,blending:T.NoBlending,
  });
  const cloud = new T.Points(geometry,material);
  cloud.frustumCulled = false;
  return cloud;
}

// One row per animal. Read a batch at a time rather than stalling the GPU
// once per actor (the school alone can fill many rows in a single frame).
export function gauge(bones) {
  const renderer = new T.WebGLRenderer();
  renderer.autoClear = false;
  const camera = new T.Camera(), samples = [probes(bones,false),probes(bones,true)];
  const width = Math.max(...samples.map(group => group.points.length));
  const target = new T.WebGLRenderTarget(width,capacity,{ type:T.FloatType, depthBuffer:false });
  const data = new Float32Array(width*capacity*4), queue = [], clouds = new Map();
  let checked = 0, closest = { distance:Infinity };
  function flush() {
    if (!queue.length) return;
    renderer.readRenderTargetPixels(target,0,0,width,queue.length,data);
    for (const [line,{ group,stamp,size }] of queue.entries()) {
      const { head,points } = group, base = line*width*4;
      for (let i=0; i<points.length; ++i) {
        const a = base+4*i;
        if (data[a+3]!==1 || !Number.isFinite(data[a]+data[a+1]+data[a+2])) throw Error('Missing pose at '+stamp);
        if (i<head) continue;
        for (let j=0; j<head; ++j) {
          const b = base+4*j;
          const dx=data[a]-data[b],dy=data[a+1]-data[b+1],dz=data[a+2]-data[b+2];
          const distance = Math.sqrt(dx*dx+dy*dy+dz*dz)-points[i].radius-size*points[j].radius;
          if (distance<closest.distance) closest={ stamp,part:points[i].part,distance };
        }
      }
    }
    checked += queue.length;
    queue.length = 0;
    if (closest.distance<0) throw Error('Hand enters head envelope '+JSON.stringify(closest));
    renderer.clear();
  }
  function test(mesh,uniforms,suited,stamp) {
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    if (!count) return;
    if (count>capacity) throw Error('Increase pose buffer for '+stamp);
    if (queue.length+count>capacity) flush();
    const braced = !!mesh.material.defines?.BRACED_WRISTS;
    const key = [suited,braced,!!mesh.isInstancedMesh].join('/');
    const group = samples[+suited];
    if (!clouds.has(key)) clouds.set(key,markers(group,braced,mesh.isInstancedMesh));
    const cloud = clouds.get(key);
    const { material,geometry } = cloud;
    const size = uniforms.build.value.x;
    for (const name of ['build','bonesOf','laid','swim','nicks','strokes']) {
      material.uniforms[name] = uniforms[name];
    }
    material.uniforms.row.value = queue.length;
    material.uniformsNeedUpdate = true;
    geometry.instanceCount = count;
    renderer.setRenderTarget(target);
    // A narrower rig still writes to the same pitch in the shared target.
    renderer.setViewport(0,0,group.points.length,capacity);
    renderer.render(cloud,camera);
    for (let i=0; i<count; ++i) queue.push({ group,stamp:stamp+' #'+i,size });
  }
  return {
    test,
    report() { flush(); return { checked,closest }; },
    dispose() {
      for (const part of clouds.values()) part.material.dispose();
      for (const part of samples) part.geometry.dispose();
      target.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

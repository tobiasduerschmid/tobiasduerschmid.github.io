// Rig-space collision probes for the offline motion test. Use the film's
// vertex shader so swimming, age, bracing, instancing and shoulder swing
// are all evaluated AFTER an actor has finished posing for a frame.
import * as T from '../../js/vendor/three/0.185.1/three.module.min.js';
import { swimming } from '../../js/voidbound/other-astronomers/builder-stroke.mjs';
import { rolling,roomy } from '../../js/voidbound/other-astronomers/suit.mjs';

const capacity = 512;

// Sample the actual resting mesh, including both faces of each thin fin.
// Keep the vertex closest to each grid centre, then let pose() swim that
// vertex in the same stroke as the fingers. Never sample an arm as torso.
function surface({ name,attributes:{ position,bones,held } }) {
  const cells = new Map(), scale = 28;
  for (let i=0; i<position.count; ++i) {
    let arm = false;
    for (let j=4*i; j<4*i+4; ++j) {
      if (bones.array[j] && held.array[j]) arm = true;
    }
    if (arm) continue;
    const at = [position.getX(i),position.getY(i),position.getZ(i)];
    const cell = at.map(v => Math.round(v*scale));
    const key = cell.join('/');
    const error = at.reduce((d,v,k) => d+(v*scale-cell[k])**2,0);
    if (!cells.has(key) || cells.get(key).error>error) cells.set(key,{ at,joint:0,part:name,error });
  }
  if (!cells.size) throw Error('Missing surface for '+name);
  return [...cells.values()];
}

// The water jacket joins the shoulder to the hull. Only the free sleeve,
// from the elbow outwards, should be separate. Its folds stand further
// from the skin than a glove does (suit.py).
function radiusOf(i,suited) {
  if (i===0) return .051;
  if (i===1) return suited ? .085 : .043;
  const thumb = (i>=3 && i<=5) || (i>=18 && i<=20);
  return (i===2 ? .078 : thumb ? .030 : .024) + (suited ? .006 : 0);
}


// Overlapping balls cover the snout, both palms and each of the 36 links.
// Distances are in half wing spans. The radii include room between samples.
// The suit is a little wider round the open ears and ends a hand's breadth before the nose.
function probes(bones,suited,shapes) {
  const points = [];
  // Half the width of the round head between eyes and throat, and of the clear skin of a suit round head and ears.
  const crown = suited
    ? [[.67,.310],[.76,.310],[.86,.300],[.95,.260],[1.02,.200]]
    : [[.64,.148],[.70,.125],[.77,.125],[.84,.128],[.91,.125],[.97,.105],[1.016,.075]];
  for (const [depth,radius] of crown) {
    points.push({ at:[0,-.01,-depth], radius, joint:0 });
  }
  const head = points.length;
  for (const left of [false,true]) {
    const side = left ? 'left' : 'right';
    for (let i=suited ? 1 : 0; i<bones.length; ++i) {
      const { at,axes,long,name } = bones[i];
      const joint = (left ? 25 : 0) + (i<3 ? 2*i+2 : i+4);
      const radius = radiusOf(i,suited), steps = Math.ceil(long/.034);
      for (let j=0; j<=steps; ++j) {
        // The root of the upper arm blends into the shoulder.
        if (i===0 && long*j/steps<.19) continue;
        const sample = at.map((v,k) => v + axes[2][k]*long*j/steps);
        if (left) sample[0] *= -1;
        points.push({ at:sample, radius, joint, hand:i>=2, part:side+' '+name });
      }
    }
  }
  const end = points.length;
  for (const shape of shapes) points.push(...surface(shape));
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p => p.at),3));
  geometry.setAttribute('bones',new T.Float32BufferAttribute(points.flatMap(p => [p.joint/255,0,0,0]),4));
  geometry.setAttribute('held',new T.Float32BufferAttribute(points.flatMap(() => [1,0,0,0]),4));
  return { geometry,head,end,points,suited };
}

function markers({ geometry,points,suited }, brace, school) {
  const material = new T.ShaderMaterial({
    defines:{ ...brace, ...school && { USE_INSTANCING:1 } },
    uniforms:{ row:{ value:0 } },
    vertexShader:(suited ? roomy : '')+swimming+(suited ? rolling : '')+`
      uniform float row;
      varying vec3 here;
      void main(){
        vec3 ignored;
        pose(position,vec3(0,1,0),here,ignored);
        ${suited ? 'roll(position,here,ignored);' : ''}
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

// Only compare nearby surfaces. A margin around the whole arm rejects
// most of the mesh before testing individual fingers.
function clearance(data) {
  const closest = {distance:Infinity}, between = {distance:Infinity};
  const hand = {distance:Infinity}, arm = {distance:Infinity};

  function distance(a,b) {
    const x=data[a]-data[b], y=data[a+1]-data[b+1], z=data[a+2]-data[b+2];
    return Math.sqrt(x*x+y*y+z*z);
  }
  function record(best,gap,stamp,part,against) {
    if (gap < best.distance) Object.assign(best,{ distance:gap,stamp,part,against });
    if (gap < 0) throw Error('Rig contact '+JSON.stringify(best));
  }

  function sample({group,stamp,size},base) {
    const { head,end,points } = group, middle = (head+end)/2;
    for (let i=0; i<points.length; ++i) {
      const a = base+4*i;
      if (data[a+3]!==1 || !Number.isFinite(data[a]+data[a+1]+data[a+2])) throw Error('Missing pose at '+stamp);
    }
    let separation = Infinity;
    for (const start of [head,middle]) {
      const stop = start+middle-head;
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for (let i=start; i<stop; ++i) {
        const a=base+4*i, x=data[a], y=data[a+1], z=data[a+2];
        const { radius,part } = points[i];
        x0=Math.min(x0,x-radius); y0=Math.min(y0,y-radius); z0=Math.min(z0,z-radius);
        x1=Math.max(x1,x+radius); y1=Math.max(y1,y+radius); z1=Math.max(z1,z+radius);
        if (points[i].hand) for (let j=0; j<head; ++j) {
          record(closest,distance(a,base+4*j)-radius-size*points[j].radius,stamp,part,'head');
        }
      }
      if (start===head) separation = x0;
      else if (separation-x1<between.distance) {
        for (let i=head; i<middle; ++i) for (let j=middle; j<end; ++j) {
          const gap = distance(base+4*i,base+4*j)-points[i].radius-points[j].radius;
          if (gap<between.distance) record(between,gap,stamp,points[i].part,points[j].part);
        }
      }
      const margin = Math.max(arm.distance,hand.distance);
      for (let j=end; j<points.length; ++j) {
        const b=base+4*j, x=data[b], y=data[b+1], z=data[b+2];
        if (x<x0-margin || x>x1+margin || y<y0-margin || y>y1+margin || z<z0-margin || z>z1+margin) continue;
        for (let i=start; i<stop; ++i) {
          const gap = distance(base+4*i,b)-points[i].radius;
          const best = points[i].hand ? hand : arm;
          if (gap<best.distance) record(best,gap,stamp,points[i].part,points[j].part);
        }
      }
    }
  }
  return { sample, report:{ closest,hand,arm,between } };
}

// One row per animal. Read a batch at a time rather than stalling the GPU
// once per actor (the school alone can fill many rows in a single frame).
export function gauge(builder,suit) {
  const { bones } = builder.about;
  const renderer = new T.WebGLRenderer();
  renderer.autoClear = false;
  const camera = new T.Camera(), samples = [
    probes(bones,false,[builder.near2]), probes(bones,true,[suit.hull,suit.gear]),
  ];
  const width = Math.max(...samples.map(group => group.points.length));
  const target = new T.WebGLRenderTarget(width,capacity,{ type:T.FloatType, depthBuffer:false });
  const data = new Float32Array(width*capacity*4), queue = [], clouds = new Map();
  const check = clearance(data);
  let checked = 0;
  function flush() {
    if (!queue.length) return;
    const pitch = Math.max(...queue.map(line => line.group.points.length));
    renderer.readRenderTargetPixels(target,0,0,pitch,queue.length,data);
    for (const [line,actor] of queue.entries()) check.sample(actor,line*pitch*4);
    checked += queue.length;
    queue.length = 0;
    renderer.clear();
  }
  function test(mesh,uniforms,suited,stamp) {
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    if (!count) return;
    if (count>capacity) throw Error('Increase pose buffer for '+stamp);
    if (queue.length+count>capacity) flush();
    // Copy the visible rig's constraint. At the girder the other hand
    // must still swing with the shoulder when checking for contact.
    const { BRACED_WRISTS, BRACED_SIDE } = mesh.material.defines ?? {};
    const key = [suited,BRACED_WRISTS,BRACED_SIDE,!!mesh.isInstancedMesh].join('/');
    const group = samples[+suited];
    if (!clouds.has(key)) {
      const brace = BRACED_WRISTS ? { BRACED_WRISTS, BRACED_SIDE } : {};
      clouds.set(key,markers(group,brace,mesh.isInstancedMesh));
    }
    const cloud = clouds.get(key);
    const { material,geometry } = cloud;
    const size = uniforms.build.value.x;
    for (const name of ['build','bonesOf','laid','swim','nicks','strokes','cradle','child',
      'faceGaze','faceLids','faceMore','faceMood','faceHead','faceMouth','faceEars','armsNow']) {
      material.uniforms[name] = uniforms[name];
    }
    // Everybody in a school has a build and a stroke of its own.
    if (mesh.isInstancedMesh) {
      for (const name of ['swimOf','buildOf','nicksOf']) geometry.setAttribute(name,mesh.geometry.attributes[name]);
      geometry.setAttribute('instanceMatrix',mesh.instanceMatrix);
    }
    if (suited) material.uniforms.rolled = uniforms.rolled;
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
    report() { flush(); return { checked,...check.report }; },
    dispose() {
      for (const part of clouds.values()) part.material.dispose();
      for (const part of samples) part.geometry.dispose();
      target.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

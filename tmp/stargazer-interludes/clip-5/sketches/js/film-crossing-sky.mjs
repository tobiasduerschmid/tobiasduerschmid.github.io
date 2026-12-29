// The same three-dimensional Cathedral is projected through the taking lens and into
// a reflection cube. All three observers use the window and stellar axis of shot 34.
import * as T from '/three/three.module.js';
import { heavens } from '/js/heavens.mjs';
import { parts } from '/js/voidbound/cathedral-shape.mjs';
import { filmCurve } from '/js/light-curve.mjs';
import { formatOf } from '/js/light-fineness.mjs';
import { star } from './whirl-scene.mjs';
import { risingShell } from './near-shell.mjs';

const vec = (...values) => new T.Vector3(...values);
const grade = {
  calm:.94, hems:1.12, starGain:.68, grain:1.35, vignette:0, exposure:1,
  corona:.22, halo:.24, glowing:.095, ribs:1.05, ember:.37, seams:.21,
};

function frame(back, up) {
  const east = up.clone().cross(back).normalize();
  return new T.Matrix4().makeBasis(east, back.clone().cross(east), back);
}

function toShell(way) {
  const rose = vec(...parts.rose[8].middle).normalize();
  const north = vec(0,1,0).addScaledVector(rose, -rose.y).normalize();
  const east = north.clone().cross(rose);
  const gaze = rose.clone().addScaledVector(east, star.from[0]).addScaledVector(north, star.from[1]).normalize();
  return frame(gaze, north).multiply(frame(way.clone().negate(), vec(0,0,1)).transpose());
}

const skyRotation = new T.Matrix4().makeBasis(vec(-1,0,0), vec(0,0,1), vec(0,1,0))
  .multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(-.8,.9,0)));

function cubeMap(renderer) {
  const edge = formatOf(renderer).best < 2 ? 256 : 512;
  return new T.WebGLCubeRenderTarget(edge,{
    type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter
  });
}

/** Project a whole hemisphere of the procedural sky, with the shell at its true angular size. */
function starLight(point,probe,texture) {
  const project = new T.Matrix4().multiplyMatrices(probe.projectionMatrix,probe.matrixWorldInverse);
  const shader = new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{toward:{value:point.clone().normalize()},project:{value:project},star:{value:texture}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform vec3 toward;
      uniform sampler2D star;
      uniform mat4 project;
      varying vec3 direction;
      ${filmCurve}
      void main(){
        vec3 ray=normalize(direction);
        if(dot(ray,toward)<.921)discard;
        vec4 clip=project*vec4(ray,1.);
        vec2 st=.5+.5*clip.xy/clip.w;
        vec3 radiance=undeveloped(pow(texture2D(star,st).rgb,vec3(2.2)));
        gl_FragColor=vec4(clamp(radiance,vec3(0.),vec3(8.4,5.8,2.8)),1.);
      }
    `
  });
  return new T.Mesh(new T.SphereGeometry(100.,48,24),shader);
}

async function outside(renderer,point,observer) {
  const group = new T.Scene();
  const sky = heavens({renderer,turn:new T.Quaternion().setFromRotationMatrix(skyRotation)});
  await sky.ready;
  const probe=new T.PerspectiveCamera(48,16/9,.1,10);
  probe.up.set(0,0,1);
  probe.lookAt(point);
  // A probe is required immediately, before the recorder asks for its first shifted sample.
  const format=formatOf(renderer), capture=format.capture;
  format.capture=undefined;
  try { observer.paint(probe); } finally { format.capture=capture; }
  const sun=starLight(point,probe,observer.shell.picture);
  group.add(sky,sun);
  const cube=cubeMap(renderer);
  new T.CubeCamera(1,8e5,cube).update(renderer,group);
  sky.dispose();
  sun.geometry.dispose();
  sun.material.dispose();
  return cube;
}

/** The hull mirrors the far side of the sail, including its wrinkles. */
function hullProbe(renderer,night,sails) {
  const group=new T.Scene();
  group.background=night;
  for(const panel of sails)group.add(panel.clone());
  const probe=cubeMap(renderer), camera=new T.CubeCamera(2,8e5,probe);
  camera.position.set(0,62,0);
  camera.update(renderer,group);
  const painter=new T.PMREMGenerator(renderer), metal=painter.fromCubemap(probe.texture);
  painter.dispose();
  return {probe,metal};
}

export async function crossingSky(renderer,[x,y,z,halfDegrees]) {
  const point = vec(x,y,z), radius = point.length()*Math.sin(halfDegrees*Math.PI/180);
  const world = toShell(point.clone().normalize());
  const turned = new T.Matrix4().makeScale(1,1,-1)
    .multiply(skyRotation.clone().transpose()).multiply(world.clone().transpose());
  const night = new T.Matrix3().setFromMatrix4(turned).elements;
  const shell = await risingShell({renderer});
  const axes = [vec(),vec(),vec()];

  function paint(camera,seconds=3.5) {
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(...axes);
    axes[2].negate();
    const eye = camera.position.clone().sub(point).multiplyScalar(1/radius).applyMatrix4(world);
    // A cache keyed only on time would let a low-power device use the
    // reflections' view for the taking camera.
    const focal=800*camera.projectionMatrix.elements[0];
    const once=[seconds,focal, ...camera.matrixWorld.elements].join();
    shell.paint(seconds, {
      ...grade, once, eye:eye.toArray(), look:axes.map(axis => axis.transformDirection(world).toArray()),
      focal, sky:night, nights:.81, closest:(eye.length()-1.2)*.7
    });
  }
  const cube=await outside(renderer,point,{shell,paint});
  let hull;
  function illuminate(scene, finishes) {
    const sails=scene.children.filter(body=>body.material &&
      body.material===finishes['Deposited aluminium'] && !body.isInstancedMesh);
    hull=hullProbe(renderer,cube.texture,sails);
    scene.environment=hull.metal.texture;
    scene.environmentIntensity=.91;
    for(const name of ['Sea glass','Ocean panes']) {
      finishes[name].uniforms.surroundings={value:hull.probe.texture};
    }
  }
  return {
    paint, illuminate, shell:shell.sheet, cosmos:cube.texture,
    dispose(){shell.dispose(); cube.dispose(); hull.probe.dispose(); hull.metal.dispose();}
  };
}

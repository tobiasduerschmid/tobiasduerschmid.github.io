// Light that hangs in the water of the room. Two low lamps stand behind the racks; what comes through between the plates goes on as thin sheets of light across the room.
// Every sheet stands upright, begins at a gap and spreads from the lamp. The plates are of different heights, so each gap lets only a narrow ray through.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

const reach = 8.5, begin = .85;

/** Sheets from a lamp AT, between the angles FROM and TO (seen from above, 0 is +x, a quarter turn is +z), through a shelf that opens between two heights. */
function fan(at, from, to, [low, high], many, seed, bright) {
  const random = sequence(seed), place = [], across = [], own = [], index = [], steps = 24;
  for (let i = 0; i < many; i++) {
    const a = from + (to - from)*(i + .2 + .6*random())/many, dx = Math.cos(a), dz = Math.sin(a), strong = bright*(.06 + 1.7*random()**3.2), wide = .008 + .030*random(), first = place.length/3, middle = low + (high - low)*random(), half = .010 + .045*random()**2;
    for (let j = 0; j <= steps; j++) for (const h of [0, 1]) {
      const r = begin + (reach - begin)*j/steps, up = (middle + (h ? half : -half))/begin*r;
      place.push(at[0] + dx*r, at[1] + up, at[2] + dz*r); across.push(-dz, 0, dx); own.push(h, r, strong, wide);
      if (j < steps && !h) { const p = first + 2*j; index.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(place, 3)); shape.setAttribute('normal', new T.Float32BufferAttribute(across, 3)); shape.setAttribute('own', new T.Float32BufferAttribute(own, 4));
  shape.setIndex(index); return shape;
}

export function shafts(scene) {
  const uniforms = { colour:{ value:new T.Color() }, clock:{ value:0 } };
  const ink = new T.ShaderMaterial({
    uniforms, side:T.DoubleSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'attribute vec4 own; varying vec4 o; varying vec3 at,n; void main(){o=own;at=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 colour; uniform float clock; varying vec4 o; varying vec3 at,n;
      float cloud(vec3 p) { return .5+.25*sin(p.x*2.1+1.3*sin(p.z*1.7+clock*.11)+clock*.13)+.25*sin(p.y*3.3+1.1*sin(p.x*2.7-clock*.09)+p.z*1.9); }
      void main(){
        vec3 way=at-cameraPosition; float far=length(way);
        // Along a sheet one looks through much light, across it through little.
        float through=min(1./max(abs(dot(way/far,n)),.05),9.);
        float high=smoothstep(0.,.45,o.x)*(1.-smoothstep(.55,1.,o.x)), ends=smoothstep(${begin.toFixed(2)},1.5,o.y)*(1.-smoothstep(5.,${reach.toFixed(1)},o.y));
        float light=o.z*o.w*through*high*ends/(.5+.5*o.y)*(.55+.6*cloud(at))*smoothstep(.25,1.4,far);
        gl_FragColor=vec4(colour*light*exp(-vec3(.10,.045,.05)*far*.5),1.);
      }`,
  });
  const rays = [];
  // Behind the rack on the left, whose plates stand between y=-3 and -.8, and behind the one on the right.
  for (const [at, from, to, opening, many, seed, bright] of [[[-6.35, -2.05, .25], -.42, .95, [-.10, .42], 64, 5, 1], [[6.35, -2.05, .25], Math.PI - 1.0, Math.PI + .30, [-.02, .50], 44, 9, .3]]) {
    const mesh = new T.Mesh(fan(at, from, to, opening, many, seed, bright), ink); mesh.renderOrder = 16; mesh.frustumCulled = false; scene.add(mesh); rays.push(mesh);
  }
  return {
    show(time, light) { uniforms.clock.value = time; uniforms.colour.value.copy(light); for (const mesh of rays) mesh.visible = light.r > 0; },
    /** Half of the rays on slower computers. */
    fineness(level) { for (const { geometry } of rays) geometry.setDrawRange(0, 3*Math.floor(geometry.index.count/3*(level > 1 ? 1 : .5))); },
  };
}

/** The pattern that the plates of a rack and the bars of a wall lay on whoever swims through their light. */
export function barred() {
  const wide = 256, pixels = new Uint8Array(wide*wide*4), random = sequence(23), bands = [];
  for (let x = .02; x < 1; x += .035 + .075*random()) bands.push([x, .010 + .034*random(), .5 + .5*random()]);
  const soft = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a)/(b - a))); return t*t*(3 - 2*t); };
  for (let i = 0; i < wide*wide; i++) {
    const x = (i % wide)/wide, y = Math.floor(i/wide)/wide; let v = 0;
    for (const [at, half, strong] of bands) v = Math.max(v, strong*(1 - soft(half*.55, half*1.35, Math.abs(x + (y - .5)*.05 - at))));
    // One thin bar of the wall goes across.
    v = (.10 + .90*v)*(.25 + .75*soft(.012, .030, Math.abs(y - .30 - .35*x)));
    pixels.set([255*v, 255*v, 255*v, 255], 4*i);
  }
  const map = new T.DataTexture(pixels, wide, wide); map.magFilter = map.minFilter = T.LinearFilter; map.colorSpace = T.NoColorSpace; map.needsUpdate = true; return map;
}

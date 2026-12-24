import { tau, mix, iron, silver, brass, conductor, copper, steel, carbon, flux } from './wanderer-mesh.mjs';
import { jumpArches, ribs, starboard } from './jump-arches.mjs';
import { firstArm } from './wanderer-frame.mjs';

// The arms that close the arches to rings. Each has two stages: the first
// slides out of the foot of the arch and the second out of the first. A vertex
// holds its place in the closed ring, as the way along the keel from the
// middle of the arch, the angle from the top and the way out from its curve.
// The vertex shader slides it back along the ring and hides what is still inside.
const root = { starboard:1.31, port:1.38 };
const firstShare = .52;
const halfway = side => mix(root[side],Math.PI,firstShare);

const stages = [
  { half:6.6, inner:-5.4, outer:-.5, band:[-4,3.4] },
  { half:5.3, inner:-4.9, outer:-1, band:[-3.4,2.8] },
];

function stage({ sweep, casting }, { half, inner, outer, band }, from, to, side) {
  // The lights read the angle around the ring, negative to port.
  const at = (a,dx,dr) => [dx,a,dr,(side === 'port' ? -a : a)/tau];
  const steps = Math.ceil((to-from)/.065);
  const bands = [[-half,inner],[-half,inner+2,iron],[-half,outer-1.1,conductor],[-half+1,outer,brass],[-half+2.4,outer,silver],
    [half-2.4,outer,copper],[half-1,outer,silver],[half,outer-1,brass],[half,inner,brass],[-half,inner,iron]];
  bands.slice(1).forEach(([x2,r2,id],i) => {
    const [x1,r1] = bands[i];
    sweep(id,steps,a => [at(a,x1,r1),at(a,x2,r2)],from,to);
  });
  // The inner loop with its band of light, as in the arch above.
  const [left,right] = band;
  sweep(carbon,steps,a => [at(a,left,-11),at(a,right,-11)],from,to);
  sweep(flux,steps,a => [at(a,left,-10.6),at(a,left,-14.8)],from,to);
  sweep(steel,steps,a => [at(a,left,-14.8),at(a,right,-14.8)],from,to);
  for (let a=to-.08; a>from+.03; a-=ribs.apart) {
    casting(brass,(u,v,h) => [mix(left-.8,right+.8,u),a+.038*(v-.5),-12.8+h],inner+13,.08);
    sweep(steel,2,t => [at(t,-half-.3,outer+.5),at(t,half+.3,outer+.5)],a-.011,a+.011);
  }
}

/** The clamp at the end of an arm. Those of starboard carry a tongue that the others take in. */
function head({ sweep, casting }, tongue) {
  const end = Math.PI, at = (a,dx,dr) => [dx,a,dr];
  for (const [half,length,inner,outer,id] of [[8,.085,-7,1.4,iron],[8.6,.03,-7.6,2,brass]]) {
    const ring = [[-half,inner],[-half,outer],[half,outer],[half,inner],[-half,inner]];
    ring.slice(1).forEach(([x2,r2],i) => {
      const [x1,r1] = ring[i];
      sweep(id,2,a => [at(a,x1,r1),at(a,x2,r2)],end-length,end-.004);
      sweep(steel,1,a => [at(a,x1,r1),at(a,0,.5*(inner+outer))],end-.004,end-.004);
    });
    casting(steel,(u,v) => at(end-.004,mix(-half,half,u),mix(inner,outer,v)),0,.02);
  }
  for (const dx of [-4.6,3.2]) {
    casting(tongue ? silver : iron,(u,v,h) => at(mix(end-.12,end+(tongue ? .02 : -.002),v),mix(dx,dx+1.6,u),1.6+h),1.5,.1);
  }
}

export function ringArms(mesh) {
  jumpArches.forEach((arch,ring) => ['starboard','port'].forEach((side,hand) => {
    const number = firstArm+4*ring+2*hand;
    mesh.turning(number,() => stage(mesh,stages[0],root[side],halfway(side),side));
    mesh.turning(number+1,() => {
      stage(mesh,stages[1],halfway(side)-.1,Math.PI-.03,side);
      head(mesh,hand === 0);
    });
  }));
}

const list = values => values.map(value => value.toFixed(3)).join(',');
// Needs driveClock, phase and time. Gives the place of every part that moves.
export const armDrive = `
// How far the rings are closed in this picture. They open again after the jump.
vec2 ringState() { return phase == 2. ? ringsClosed(time) : vec2(0.); }
// Seconds since the rock struck, below zero before.
float sinceStrike() { return phase == 2. ? sinceHit(time) : phase == 3. ? 60. : -1.; }

const vec4 archReach[2] = vec4[2](${jumpArches.map(a => `vec4(${list([a.side,a.rise,a.flare,a.port])})`).join(',')});
const vec2 archPlace[2] = vec2[2](${jumpArches.map(a => `vec2(${list([a.station,a.middle])})`).join(',')});
vec3 slideArm(vec3 part, float number) {
  int ring = number < 4. ? 0 : 1;
  bool port = mod(number,4.) > 1.5, second = mod(number,2.) > .5;
  float closed = ringState()[ring];
  float root = port ? ${root.port.toFixed(3)} : ${root.starboard.toFixed(3)};
  float reach = 3.14159265-root, first = ${firstShare.toFixed(3)}*reach;
  // What has not come out yet waits at the edge it comes out of.
  float a = second ? max(part.y-(1.-closed)*reach,root+closed*first) : max(part.y-(1.-closed)*first,root);
  if (closed <= 0.) part = vec3(0.,a,-3.);
  vec4 size = archReach[ring];
  float dr = part.z, web = part.x > 0. && port ? sin(a)*size.z : 0.;
  return vec3(archPlace[ring].x+.82*part.x+web,archPlace[ring].y-(size.y+dr)*cos(a),
    (size.x+dr)*sin(a)*(port ? -size.w : ${starboard.toFixed(3)}));
}`;

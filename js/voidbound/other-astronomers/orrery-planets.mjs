// The bridge chart supplies the planets and their distances. The moon is
// measured in its own close-up, in units of the ringed world's radius.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bodies, framesAt } from '../holo-model.mjs';
import { floats, moonRadius, onOrbit } from '../light-hall-places.mjs';

const [star, ocean, ringed] = bodies;
const distance = ({at:[x,,z]}) => Math.hypot(x,z);
const moonScale = ringed.size/floats.ringed.radius;
const moonDistance = new T.Vector3(...onOrbit(0)).distanceTo(new T.Vector3(...floats.ringed.at))*moonScale;
const ringFrame = new T.Matrix4().fromArray(framesAt(0),4*16).setPosition(0,0,0);
export const starRadius = star.size;
export const worlds = [ringed, ocean].map(body => ({
  body, radius:distance(body), rate:.034*(distance(ocean)/distance(body))**1.5,
}));

// All the metalwork starts in the +Z direction, on the meridian of
// the planet. Leave room under the rings for the rail and its pin.
export function carrier({body,radius}, mounting) {
  const clockwork = mounting === 'clockwork', overhead = mounting === 'ceiling';
  const parts = [];
  const add = (shape, finish='metal') => parts.push({shape,finish});
  function globe(size, finish, x,y,z) {
    const small = size<.02;
    add(new T.SphereGeometry(size,small ? 20 : 64,small ? 12 : 40).translate(x,y,z),finish);
  }
  const hoop = (r,wire,y,finish) => add(new T.TorusGeometry(r,wire,8,192).rotateX(Math.PI/2).translate(0,y,0),finish);
  const rail = overhead ? .148 : -.146, y = clockwork ? .045 : 0;
  const pin = (x,z,start,end,width) => add(new T.CylinderGeometry(width,width,Math.abs(end-start),16).translate(x,(start+end)/2,z));
  hoop(radius,.008,rail);
  hoop(radius+.009,.0018,rail,'light');
  pin(0,radius,rail,y,.005);
  globe(body.size,body.name,0,y,radius);
  if (body === ringed) {
    // The two instruments are viewed from opposite sides. Set the bearing
    // of the pole on each carrier, keeping the inclination from the bridge.
    const axis = new T.Matrix4().makeRotationY(clockwork ? -1.25 : -.43).multiply(ringFrame);
    // Two bands of spun gold with the same gap as the bridge display.
    for (const [lo,hi] of [[1.36,1.86],[1.98,2.26]]) {
      const band = new T.RingGeometry(body.size*lo,body.size*hi,128);
      band.rotateX(Math.PI/2).applyMatrix4(axis).translate(0,y,radius);
      add(band,'ring');
      if (clockwork) add(new T.RingGeometry(body.size*lo,body.size*hi,128)
        .rotateX(-Math.PI/2).applyMatrix4(axis).translate(0,y,radius),'ring');
    }
    const moon = new T.Vector3(moonDistance,0,0).applyMatrix4(axis);
    globe(moonRadius*moonScale,'moon',moon.x,y+moon.y,radius+moon.z);
    const arm = new T.LineCurve3(new T.Vector3(0,rail,radius),new T.Vector3(moon.x,rail,radius+moon.z));
    add(new T.TubeGeometry(arm,1,.002,8));
    pin(moon.x,radius+moon.z,rail,y+moon.y,.002);
  }
  if (clockwork) {
    // Separate drives below the orbits let the faster world overtake
    // the slower one without the spokes crossing.
    const axle = body === ringed ? -.27 : -.37;
    hoop(.14,.012,axle);
    if (body===ocean) pin(0,0,axle,0,.015);
    for (let i=0; i<3; i++) {
      const spoke = new T.QuadraticBezierCurve3(new T.Vector3(0,axle,0),
        new T.Vector3(.06,axle,radius*.74),new T.Vector3(0,rail,radius));
      add(new T.TubeGeometry(spoke,28,.005,8).rotateY(i*2*Math.PI/3));
    }
    for (let i=0; i<12; i++) {
      const a = (i+.5)*Math.PI/6;
      globe(.009,'light',radius*Math.cos(a),rail,radius*Math.sin(a));
    }
  } else {
    // Three slender stays connect each rail to the central spindle.
    for (let i=0; i<3; i++) {
      const arm = new T.LineCurve3(new T.Vector3(0,overhead ? .46 : rail,0),new T.Vector3(0,rail,radius));
      add(new T.TubeGeometry(arm,1,.002,8).rotateY(i*2*Math.PI/3+1.31));
    }
  }
  return parts;
}

// Amber beacons tucked below each gallery. The secondary light comes from
// behind the audience, leaving the brine itself dark during the whisper.
import * as T from '/three/three.module.js';
import {bronze} from '/js/materials.mjs';
import {pose,scatter as repeat,tau,vec} from '../film-forms.mjs';
import {fade,pulse} from '../film-architect-camera.mjs';
import {beam} from '../film-light.mjs';
import {scatter} from './scatter.mjs';
import {galleryRecesses} from './gallery-detail.mjs';

function lamps(scene) {
  const bronzeWork = bronze({scale:.48, silt:.21, wear:1.08, metalness:.75, roughness:.6});
  const shell = new T.MeshStandardMaterial({color:0x986641, metalness:.73, roughness:.4});
  const flame = new T.MeshBasicMaterial();
  const gold = new T.Color(1,.46,.112);
  const points = [], clips = [], centres = [];
  for (let bank=0; bank<3; bank++) {
    for (let i=0; i<24; i++) {
      const a = tau*(i+.5)/24, y = 4.12 + bank*5.8;
      const at = [23.62*Math.sin(a),y,23.62*Math.cos(a)];
      centres.push(vec(...at));
      points.push(pose(at,[0,a,0]));
      for (let j=0; j<4; j++) clips.push(pose(at,[0,a+j*tau/4,0]));
    }
  }
  const body = repeat(scene,new T.LatheGeometry(
    [[.04,.46],[.07,.43],[.071,.31],[.21,.28],[.235,.255],[.23,.20],[.17,.156],[.12,.152]]
      .map(x=>new T.Vector2(...x)),20),bronzeWork,points);
  body.name = 'Gallery | fluted brass lamp housings';
  const spine = new T.CatmullRomCurve3([vec(.17,.21,0),vec(.23,.018,.034),vec(.15,-.22,0),vec(.02,-.32,0)]);
  repeat(scene,new T.TubeGeometry(spine,11,.014,5),shell,clips);
  repeat(scene,new T.SphereGeometry(.135,14,12).scale(1,1.68,1),flame,points);
  const air = scatter(scene,centres.length,'Amber in the water under the balconies');
  return level => {
    flame.color.setRGB(2.26,1.02,.29).multiplyScalar(level);
    centres.forEach((p,i) => air.set(i,p,2.28,gold,(.21+.108*Math.cos(11.05*i))*level));
    air.show(level>0);
  };
}

export function gallery(scene) {
  const show = lamps(scene);
  const wells = galleryRecesses(scene);
  const spot = (from,to,wide,tint) => {
    const key = beam(scene,{from,to,tint,power:0,wide,edge:.84,far:28});
    key.userData.noHaze = true;
    return key;
  };
  const left = spot([-9.1,9.6,-18.7],[-4.1,3.41,-9.88],.78,0xffb863);
  const right = spot([15.46,7.95,-12.17],[9.65,3.61,-6.92],.93,0xff9e49);
  const near = spot([8.32,8.9,17.57],[4.2,4.04,7.78],.71,0xffb95e);
  const blue = spot([-15.8,10.86,.95],[-8.9,4.18,.34],1.09,0x83b6ff);
  const upper = new T.DirectionalLight(0xffbf7b,0);
  upper.position.set(-.48,.63,-1);
  scene.add(upper);
  return (level,returning=0) => {
    show(level);
    wells(level);
    left.intensity = 915*level + 235*returning;
    right.intensity = 478*level + 125*returning;
    near.intensity = 632*level + 113*returning;
    blue.intensity = 273*level + 113*returning;
    upper.intensity = .286*level + .106*returning;
  };
}

export function discovery(set) {
  const {scene,update} = set, light = gallery(scene);
  const look = scene.userData.look;
  const diffusion = scatter(scene,1,'First light through the halocline');
  const source = vec(-9.13,1.65,.18), honey = new T.Color(1,.46,.09);
  set.update = frame => {
    const t = frame.time;
    const waiting = 1 - fade(125.77,127.39,t);
    const ray = pulse(127.84,128.38,128.76,129.54,t);
    const answer = pulse(129.63,129.84,131.12,131.95,t) + fade(137.56,138.61,t);
    const after = pulse(131.17,131.58,131.74,134.22,t);
    light(.099 + .92*waiting + .38*answer + .236*after,answer+.26*ray);
    diffusion.set(0,source,4.62,honey,.24*ray + .73*answer);
    diffusion.show();
    look.bloom = .82 + .26*pulse(129.62,129.85,130.59,132.1,t);
    look.exposure = 1.19 + .084*waiting + .062*after;
    look.vignette = .65;
    update(frame);
  };
  return set;
}

export function visitor(set) {
  const {scene,update} = set, light = gallery(scene);
  const key = beam(scene,{from:[11.91,7.87,13.07],to:[6.48,4.25,9.19],
    tint:0xffd399,power:0,wide:.7,edge:.79,far:14});
  key.userData.noHaze = true;
  const bounce = new T.PointLight(0xa6dfff,0,12);
  bounce.userData.noHaze = true;
  scene.add(bounce);
  set.update = frame => {
    const t = frame.time, approach = fade(203.15,209.54,t);
    const anticipation = pulse(216.84,219.07,223.75,224.47,t);
    const returned = fade(223.85,224.74,t);
    // Let a little amber persist on the galleries during the wait.
    light(1.02-.74*anticipation-.33*returned,.83*returned);
    key.intensity = 132*(1-.6*approach)*(1-anticipation);
    // High enough that the Skeptic passes below it.
    bounce.position.set(6.12-4.89*approach,8.5,7.75-4.51*approach);
    bounce.intensity = 2.1*(12.65-8.3*approach)*(1-.9*anticipation)+5.45*anticipation;
    scene.userData.look.exposure = 1.26-.093*returned;
    scene.userData.look.vignette = .63;
    update(frame);
  };
  return set;
}

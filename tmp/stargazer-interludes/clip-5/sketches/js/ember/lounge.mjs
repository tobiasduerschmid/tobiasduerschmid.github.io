import * as T from '/three/three.module.js';
import {beam} from '../film-light.mjs';
import {between} from '../film-architect-camera.mjs';
import {scatter} from './scatter.mjs';
import {keepMatte} from '../film-hair-matte.mjs';
import {readingLight,readingZoom} from './reading.mjs';

// Warm the furniture from the reflector above the empty chair. The actor
// shaders have a separate, calibrated strip-light rig at the wall edges.
function fillFromRail(scene) {
  const lamp=scene.getObjectByName('Cabin return');
  if(!lamp)return ()=>{};
  const position=new T.Vector3(.748,2.17,1.366);
  lamp.position.copy(lamp.parent.worldToLocal(position));
  lamp.color.setHex(0xffedda);
  lamp.userData.size=.728;
  return power=>{lamp.intensity=power;};
}

// Keep the existing performances and eyelines. The portable lamp gives
// the table a low amber return. The colder reading glass has gone dead
// when the film comes back from the banquet.
export function lounge(set) {
  const {scene,update,camera}=set;
  const socket=scene.getObjectByName('03 • Portable lamp');
  const bulb=socket.getObjectByName('Lamplight');
  const corona=scatter(socket,1,'Diffusion in the reading lamp');
  // In the last shot arm and hand pass between lens and lamp. The glow is one flat disk: tested against them it is cut along a hard
  // edge that runs down the sleeve. The veil round a bright lamp arises in the lens and in the air before the arm as well.
  const veil=socket.getObjectByName('Diffusion in the reading lamp').material;
  const tint=new T.Color(1,.514,.162);
  const blue=scene.getObjectByName('Blue window return');
  const windowPower=blue.intensity;
  const fill=fillFromRail(scene);
  const bounce=beam(scene,{from:[.62,1.89,-.49],to:[.53,.9,.424],
    wide:.792,edge:.938,tint:0xffc480,power:0,far:2.64});
  bounce.userData.noHaze=true;
  keepMatte(scene);
  const room={...scene.userData.look};
  return {...set,update(frame){
    const light=readingLight(frame);
    const {open,glass,hush,last,hand,reveal,wide}=light;
    update(frame,light);
    const look=scene.userData.look;
    fill(light.rail);
    // Warmth belongs to the lamp, and recedes from the table when lifted.
    bounce.intensity=light.bounce;
    blue.intensity=windowPower*light.blueGain;
    bulb.intensity*=light.lampGain;
    corona.set(0,bulb.position,.514,tint,.28+.21*reveal+.14*hand);
    corona.show(open>0);
    veil.depthTest=frame.number!==75;
    const exposure=(wide?1.24:1.16)-.019*glass-.024*hush-.038*hand;
    const warmth=.38-.072*glass-.087*hush+.084*last;
    // What does not move with the light (hues, clarity, vibrance, grain) is decided in film-lounge-story.mjs.
    const target={exposure,warmth,bloom:.756+.106*reveal+.041*hand,vignette:(wide?.553:.728)+.048*hush};
    for(const [field,value] of Object.entries(target)) {
      look[field]=between(frame.number===1?look[field]:room[field],value,open);
    }
    // Let a reaction land, especially the quiet question before the lamp.
    camera.zoom=readingZoom(frame);
    camera.updateProjectionMatrix();
  }};
}

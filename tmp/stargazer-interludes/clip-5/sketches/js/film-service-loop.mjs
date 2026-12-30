// The portable light and the camera trolley are measured on the same clock.
import * as T from '/three/three.module.js';
import {sample} from './film-hand-skin.mjs';
import {look} from './film-optics.mjs';
import {sillLens} from './film-sill-lens.mjs';

// The lamp model puts the loop on a pivot 112 mm above the diffuser.
// At rest the top of the rubber sleeve is 71 mm up and 92.3 mm back.
export const pivotHeight=.244+.112;
const rise=.071;
function sleeve(mark,lamp,grip){
  grip.set(0,rise,-1.3*rise).applyAxisAngle(axis,mark[15]);
  grip.y+=pivotHeight;
  lamp.localToWorld(grip);
}
const axis=new T.Vector3(1,0,0);

export function serviceLoop(meta,bytes,station){
  const carrier=new T.Group(),grip=new T.Vector3();
  carrier.name='Sophia • Stand';
  carrier.matrixAutoUpdate=false;
  station.add(carrier);
  const point=new T.Vector3(),turn=new T.Quaternion(),world=new T.Matrix4();
  const track=new Float32Array(bytes,...meta.track),lens=new Float32Array(bytes,...meta.lens);
  const dolly=new Float32Array(9),mark=new Float32Array(17);
  const base=mark.subarray(8,11);
  let fromCue=-meta.duration;
  return {
    mark,carrier,grip,
    reset(){
      carrier.matrix.identity();
      carrier.matrixWorldNeedsUpdate=true;
    },
    place(seconds,lamp){
      // The lamp stops on its last mark. The lens can keep travelling.
      fromCue=seconds-meta.duration;
      const t=T.MathUtils.clamp(seconds,0,meta.duration);
      let index=Math.min(Math.floor(t*meta.fps),meta.count-2);
      while(index<meta.count-2&&track[(index+1)*17]<t)index++;
      while(index>0&&track[index*17]>t)index--;
      const a=track[index*17],b=track[(index+1)*17];
      const weight=T.MathUtils.clamp((t-a)/(b-a),0,1);
      sample(track,17,index,weight,mark);
      sample(lens,9,index,weight,dolly);
      lamp.position.fromArray(mark,8);
      lamp.quaternion.fromArray(mark,11).normalize();
      sleeve(mark,lamp,grip);
      // Both the player and the editable rig solve the eyes in this frame.
      station.updateWorldMatrix(true,false);
      world.makeRotationFromQuaternion(turn.fromArray(mark,4).normalize());
      world.setPosition(point.fromArray(mark,1));
      carrier.matrix.copy(station.matrixWorld).invert().multiply(world);
      carrier.matrixWorldNeedsUpdate=true;
      return {index,weight};
    },
    camera(camera){
      const lens=sillLens(fromCue,dolly,base);
      look(camera,lens.slice(0,3),lens.slice(3,6),{fov:lens[6],aperture:lens[7],focus:lens[8]});
    }
  };
}

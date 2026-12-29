// Portrait marks are angular offsets from each listener's chair, in metres and degrees.
import * as T from '/three/three.module.js';
import {vec} from './film-forms.mjs';
import {look} from './draft-kit.mjs';
import {casting,seats} from './film-dialogue.mjs';
import {fade} from './film-architect-camera.mjs';

// The long conversation modulates the scale of the four established views.
// Keep the same side of each eyeline as the listener leans in to answer.
const coverageMarks={
  2:[-15,1.165,-.109,32,-.073], 3:[-18,.89,-.023,28,.024],
  4:[-4,.94,-.021,28,-.057], 6:[-13,.857,.015,28,.055],
  18:[-9,.904,.004,27,-.075],
  47:[2,1.045,-.04,30,-.041], 48:[-9,.941,.016,28,.055],
  50:[17,1.034,.026,29,-.054], 52:[-9,.97,.041,26,-.063],
  53:[-4,1.176,-.069,35,.029], 54:[6,1.031,-.046,29,-.076],
  55:[6,1.117,.03,30,-.059], 56:[-7,1.047,-.039,28,.056],
  57:[-15,.884,-.079,28,.041],
  58:[-18,1.54,-.022,20.4,.042], 59:[8,.94,.009,29,-.035], 60:[1,1.059,-.098,30,.057],
  61:[-4,1.016,-.036,29,-.067], 62:[11,.97,.021,27,-.064],
  65:[7,1.027,.048,32,-.031], 67:[-21,.85,.039,28,.049],
  70:[-13,1.226,-.081,34,-.101], 71:[-4,1.134,-.03,31,-.053],
  72:[9,1.17,.017,32,-.058], 74:[-12,1.015,-.015,29,.014]
};
export function coverage(camera,targets){
  const side=vec(),aim=vec(),lens=vec();
  return frame=>{
    const {time:t,number,seconds,duration,view,person}=frame;
    const s=(seconds/duration-.5)*(frame.later?.4:1);
    if(view==='single'){
      const subject=casting[person];
      const [turn,r,y,fov,offset]=coverageMarks[number];
      const yaw=T.MathUtils.degToRad(seats[subject]+turn+s*3);
      const eyes=targets[subject],near=r-.042*s;
      lens.set(Math.sin(yaw)*near,y+.01*s,Math.cos(yaw)*near).add(eyes);
      side.set(Math.cos(yaw),0,-Math.sin(yaw));
      aim.copy(eyes).addScaledVector(side,offset+.01*s);
      aim.y-=number===53?.122:number===2?.101:frame.later?.079:.049;
      if(number===58){
        const audience=fade(579.27,581.15,t);
        lens.copy(targets.us);
        aim.y+=.021*audience;
        aim.addScaledVector(side,.061*audience);
        look(camera,lens.toArray(),aim.toArray(),{fov:20.4-4.2*audience,aperture:.107,focus:lens.distanceTo(eyes)});
      }else look(camera,lens.toArray(),aim.toArray(),{fov,aperture:.23,focus:lens.distanceTo(eyes)});
      return;
    }
    if(view==='table'){
      if(number===73){
        look(camera,[.779+.064*s,1.316,.932-.057*s],[.678,1.145,.156],
          {fov:25.5,aperture:.17,focus:.787});
        return;
      }
      const yaw=number===49?-.448+.151*s:.83-.193*s;
      const height=number===49?.268+.151*s:.258;
      const radius=number===49?.522-.104*s:.407;
      lens.copy(targets.kite).add(vec(radius*Math.sin(yaw),height,radius*Math.cos(yaw)));
      aim.copy(targets.kite);
      aim.y-=.025;
      look(camera,lens.toArray(),aim.toArray(),{fov:24,aperture:.34,focus:lens.distanceTo(targets.kite)});
      return;
    }
    if(number===46){
      look(camera,[.515+.085*s,1.879-.048*s,2.427],[.693,1.265,.156],{fov:41,aperture:.053});
      return;
    }
    if(number===5){
      look(camera,[.261+.071*s,1.606,2.211-.062*s],[.678,1.3,.21],{fov:42.75,aperture:.052});
      return;
    }
    look(camera,[.678+.095*s,1.766,2.453-.136*s],[.687,1.311,.143],{fov:41.5,aperture:.061});
  };
}

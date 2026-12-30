// One Skeptic of the garden who swims by strokes from station to station, looks
// at what its table of looks says, and has its hands free for the scene.
import {stands} from './draft-kit.mjs';
import {world} from './film-garden-camera.mjs';
import {gazeOf,sightOf} from './film-glances.mjs';
import {swimCourse} from './film-swim-course.mjs';

/** Adds what a scene wants to the values that the strokes ask for. */
export function withStrokes(swim,{gaze:[aside,lift]=[0,0],cradle:{left=0,right=0}={},energy=0,bank=0,...pose}={}){
  return {...swim,...pose,energy:swim.energy+energy,bank:swim.bank+bank,
    gaze:[swim.gaze[0]+aside,swim.gaze[1]+lift],
    cradle:{left:swim.cradle.left+left,right:swim.cradle.right+right}};
}

/** STATIONS as for swimCourse(), LOOKS as for gazeOf(). What this returns has two steps, because a hand can only be
 *  laid on something when the body is there: place(t), then act(t,places,pose,feeling).
 *  FEELING: what face() of pair-face.mjs takes. LENS is where it is seen from, on the bed; what the eyes look at comes from LOOKS. */
export function actor(one,{size,stations,looks=[]}){
  const course=swimCourse({swimmer:one,size,stations});
  let now;
  return {one,size,
    place(t){
      now=course(t);
      stands(one,now.place,now.nose,now.back,size);
      one.root.updateMatrix();
      return now;
    },
    act(t,places,pose={},feeling){
      const [aside,lift]=gazeOf(one,looks,t,places), [x=0,y=0]=pose.gaze??[];
      one.swim(now.swim.seconds,withStrokes(now.swim,{...pose,gaze:[aside+x,lift+y]}));
      if(!feeling)return;
      const {lens,...feels}=feeling, bed=at=>world(at.toArray());
      one.face({...looks.length&&{lookAt:bed(sightOf(looks,t,places))},...lens&&{toward:bed(lens)},...feels});
    }
  };
}

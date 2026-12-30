// Conservative bounds in each seat's own axes. Hands may reach beyond the
// torso to touch the table, so they have their own box. Only singles and
// tabletop shots use these bounds. Full blocking remains active for gazes.
import * as T from '/three/three.module.js';

function volume(x,low,high,back,front){
  return new T.Box3(new T.Vector3(-x,low,back),new T.Vector3(x,high,front));
}

export function sightLines(actors,camera){
  const head=volume(.235,1.124,1.784,-.228,.343);
  const boxes=[
    volume(.389,.5,1.404,-.298,.421),
    volume(.40,.874,1.226,.20,.711),
    volume(.295,-.06,.91,-.26,.71)
  ];
  const clip=new T.Matrix4(),local=new T.Matrix4(),frustum=new T.Frustum();
  return ({view})=>{
    if(view!=='single'&&view!=='table'){
      for(const actor of Object.values(actors))actor.showHead(true);
      return;
    }
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    for(const actor of Object.values(actors)){
      actor.station.updateWorldMatrix(true,false);
      local.multiplyMatrices(clip,actor.station.matrixWorld);
      frustum.setFromProjectionMatrix(local);
      const near=frustum.intersectsBox(head);
      actor.showHead(near);
      actor.root.visible=near||boxes.some(shape=>frustum.intersectsBox(shape));
    }
  };
}

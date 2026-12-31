import {test} from 'node:test';
import assert from 'node:assert/strict';
import {heads,articulate,restPose,followLids,restingExpression} from './tools/heads.mjs';
const {lipOpening}=await import('../../../sketches/js/film-enamel.mjs');
const {head,meta}=await heads();

function opening(){
  const contour=meta.rings[2];
  const edges=[contour[0],contour[contour.length>>1]];
  const {follow,fields}=lipOpening(meta.aperture,edges);
  return settings=>{
    const pose=restPose({...restingExpression('sophia','front'),...settings,restLids:1});
    followLids(pose);
    const frames=articulate(meta,pose);
    const act=head.update(pose,frames);
    fields.headBasis.setFromMatrix4(frames[3]);
    follow(head.mesh.geometry.attributes.position,act?.corners);
    const {mouthBanks,mouthEnds}=fields;
    assert.equal(mouthBanks?.length,2,'the two moving cheeks each shield their own side');
    return mouthBanks.map(({x,y,z,w},i)=>({
      rise:y-mouthEnds[i].y,
      reach:(i?1:-1)*(x-mouthEnds[i].x),
      depth:z-mouthEnds[i].z,
      weight:w
    }));
  };
}

test('The moving pocket lies above and in front of its own corner and releases on a seek',()=>{
  const view=opening();
  const first=view({});
  const smile={controls:{mouthCornerPullR:.46,mouthCornerPullL:.38,eyeCheekRaiseR:.25,eyeCheekRaiseL:.31},'voice:jawOpen':.19};
  const active=view(smile);
  for(const side of active){
    assert.ok(side.rise>0&&side.reach>0&&side.depth>0,'a cheek should cover the recess on its own side');
    assert.ok(side.weight>0&&side.weight<=1);
  }
  assert.deepEqual(view({}),first);
  assert.ok(first.every(p=>p.weight===0),'a relaxed mouth no longer carries the moving pocket');
  assert.deepEqual(view(smile),active);
});

test('Cheek shading measurements stay in head space through a turn',()=>{
  const view=opening();
  const say={controls:{mouthCornerPullL:.2,mouthCornerPullR:.17},'voice:jawOpen':.14};
  const face=view(say),turned=view({...say,yaw:-23,nod:16,lean:6});
  for(let i=0;i<2;i++){
    for(const key of ['rise','depth','reach'])assert.ok(Math.abs(turned[i][key]-face[i][key])<.05,key+' in mm');
    assert.ok(Math.abs(turned[i].weight-face[i].weight)<.001);
  }
});

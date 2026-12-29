'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bones } = require('../../assets/voidbound/other-astronomers/models/builder.json');
const { handle } = require('../../assets/voidbound/other-astronomers/models/recording-camera.json');

// Measure the visible digits in the same coordinate system as the glass or
// camera. The model stores the right skeleton, with the left hand mirrored.
async function hands() {
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const { instrumentGesture } = await import('../../js/voidbound/other-astronomers/glass-machine.mjs');
  const { workingHand } = await import('../../js/voidbound/other-astronomers/glass-hand.mjs');
  const rig = arms(bones), root = new T.Group();
  const other = { reach:1,palm:0,spread:1,point:0 };
  function joint(index,link,left=true) {
    const bone = bones.find(b=>b.name==='finger'+index+Math.min(2,link));
    const point = new T.Vector3(...bone.at);
    // The rounded pad is centred 7 mm behind the end of the last phalanx.
    if (link===3) point.addScaledVector(new T.Vector3(...bone.axes[2]),bone.long-.007);
    if (left) point.x *= -1;
    const matrix = rig.matrices[(left ? 25 : 0)+7+index*3+Math.min(link,2)];
    return point.applyMatrix4(matrix).applyMatrix4(root.matrixWorld);
  }
  const place = workingHand({root,swim(t,{touch}) { rig.pose(t,other,{touch}); }},new T.Matrix4());
  function onGlass(t) {
    const { wrist,tips } = instrumentGesture(t);
    place(t,wrist,tips);
    return tips.map((_,i)=>joint(i,3));
  }
  function hold(pitch) {
    const scale = 1.18;
    const wrist = new T.Vector3((handle.x_center+handle.radius+.020)/scale,-.185,-.920);
    root.scale.setScalar(scale);
    root.rotation.set(pitch,0,0);
    root.position.set(0,0,handle.depth+.226)
      .sub(wrist.clone().setX(0).applyQuaternion(root.quaternion).multiplyScalar(scale));
    root.updateMatrixWorld(true);
    rig.pose(0,{},{},{wrist,pitch,offset:wrist.x-handle.x_center/scale,depth:.226/scale,radius:handle.radius/scale});
  }
  return {joint,onGlass,hold};
}

test('A shorter thumb grows below the knuckle row at each edge of the palm',async () => {
  const { joint,onGlass } = await hands();
  const pads = onGlass(2.4);
  assert.equal(pads.length,6);
  const bases = pads.map((_,i)=>joint(i,0));
  const reach = pads.map((_,i)=>[0,1,2].reduce((d,k)=>d+joint(i,k).distanceTo(joint(i,k+1)),0));
  for (let i=1;i<6;i++) assert.ok(bases[i-1].y>bases[i].y,'digits ordered across the palm');
  for (const thumb of [0,5]) {
    for (const finger of [1,2,3,4]) {
      assert.ok(bases[thumb].x < bases[finger].x-.025,'thumb begins nearer the wrist');
      assert.ok(bases[thumb].z < bases[finger].z,'thumb faces the work surface');
      assert.ok(reach[thumb] < .8*reach[finger],'the thumb is shorter than the four fingers');
    }
  }
});

test('On the glass the two thumbs exchange the brace while adjacent fingertips roll together',async () => {
  const { onGlass } = await hands();
  for (const [start,thumb,neighbour,brace] of [[2.32,5,4,0],[4.76,0,1,5]]) {
    const before = onGlass(start-.45);
    assert.ok(before[thumb].distanceTo(before[neighbour])>.030,'open before contact');
    const first = onGlass(start);
    let last;
    for (let frame=0;frame<=16;frame++) {
      last = onGlass(start+frame/60);
      const gap = last[thumb].distanceTo(last[neighbour]);
      // The two rounded pads together span about 14 mm.
      assert.ok(gap>.011 && gap<.015,`thumb ${thumb} at frame ${frame}, centres ${gap} m apart`);
      assert.ok(last[brace].distanceTo(first[brace])<.001,'other pad planted on the rail');
    }
    assert.ok(last[thumb].distanceTo(first[thumb])>.005,'pinch is moving');
    const after = onGlass(start+.76);
    assert.ok(after[thumb].distanceTo(after[neighbour])>.030,'release before the next stroke');
  }
  let last;
  for (let frame=0;frame<8*60;frame++) {
    const pads = onGlass(frame/60);
    if (last) pads.forEach((p,i)=>assert.ok(p.distanceTo(last[i])<.015,`pad ${i} jumps at frame ${frame}`));
    last = pads;
  }
});

test('Both camera grips have two thumbs pressing opposite the four fingers through a wing stroke',async () => {
  const { joint,hold } = await hands();
  for (const pitch of [-.663,-.61,-.557]) {
    hold(pitch);
    for (const left of [true,false]) {
      const x = (left ? -1 : 1)*handle.x_center;
      for (let digit=0;digit<6;digit++) {
        const side = digit===0 || digit===5 ? 1 : -1;
        const knuckle = joint(digit,1,left), tip = joint(digit,3,left);
        assert.ok(side*(knuckle.z-handle.depth) > handle.radius,'digits wrap opposite faces');
        assert.ok((tip.x-x)*(left ? 1 : -1)>handle.radius,'tip curves around the cylinder');
        assert.ok(Math.abs(tip.y)<.10,'tip stays inside the end stops');
      }
    }
  }
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const portraits = import('../../js/voidbound/crew-geometry.mjs');

for (const compact of [true, false]) {
  const detail = compact ? 'compact' : 'full';

  test(detail + ' portrait leaves the throat stationary under the rotating chin', async () => {
    const { faces, portraitModel, vertexSize } = await portraits;
    for (const [name, face] of Object.entries(faces)) {
      const { points, triangles } = portraitModel(face, compact);
      // Select anatomy in local millimetres, independent of head pose or
      // the projected silhouette. Compare only vertices actually drawn.
      let chin = 0, torso = 0;
      for (const index of new Set(triangles)) {
        const i = index*vertexSize;
        if (points[i+3]===10) {
          assert.equal(points[i+13],0,name+' binds the torso to speech');
          torso++;
        }
        if (points[i+3]>=7) continue;
        const [weight,x,y,z] = points.subarray(i+13,i+17);
        assert.ok(!(y>=118 && z>0),name+' draws the throat again on the head');
        if (Math.abs(x)<18 && y>=76 && y<=93 && z>60) {
          assert.ok(weight>.95,name+' leaves the chin behind');
          // Maximum hinge rotation preserves the ordering through the neck.
          const drop = (y-7)*(Math.cos(face.jawAngle)-1)+(z+6)*Math.sin(face.jawAngle);
          assert.ok(drop>0 && y+drop*weight<118,name+' folds chin into throat');
          chin++;
        }
      }
      assert.ok(chin && torso,name+' missing anatomy');
    }
  });

  test(detail + ' microphone sits in front of independently moving tissue', async () => {
    const { faces, portraitModel, vertexSize } = await portraits;
    const { points, triangles } = portraitModel(faces.engineer,compact);
    let hardware = 0, cheek = 0, clearance = Infinity, skin = -Infinity;
    for (const index of new Set(triangles)) {
      const i=index*vertexSize;
      const [x,y,z,part]=points.subarray(i,i+4);
      const [skull,muscle,jaw]=points.subarray(i+11,i+14);
      if (part===7) {
        assert.ok(skull===1 && muscle===0 && jaw===0,'speech pulls on microphone');
        if (x>350) clearance=Math.min(clearance,z);
        hardware++;
      } else if (part<7 && x>355 && x<405 && y>405 && y<424 && z>120) {
        skin=Math.max(skin,z);
        if (muscle>.5 && jaw>.5) cheek++;
      }
    }
    assert.ok(hardware && cheek && Number.isFinite(clearance),'missing microphone or mobile cheek');
    assert.ok(clearance>skin,'capsule intersects cheek');
  });
}

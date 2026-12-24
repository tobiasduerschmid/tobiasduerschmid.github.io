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

  // Each part has a program that paints nothing but its own surfaces. A
  // triangle in the wrong part would show the wrong material or none.
  test(detail + ' portrait keeps every surface in the part that paints it', async () => {
    const { faces, portraitModel, vertexSize } = await portraits;
    const { hemSurface } = await import('../../js/face-engine/skeleton.mjs');
    const paints = { cabin:[11], torso:[10], skin:[0,2,4,hemSurface], eyes:[1], mouth:[2,3,4], gear:[7,9], hair:[8] };
    for (const [name, face] of Object.entries(faces)) {
      const { points, triangles, hairCount, starts } = portraitModel(face, compact);
      const parts = Object.entries({ cabin:0, ...starts, hair:triangles.length-hairCount });
      for (const [k, [part, start]] of parts.entries()) {
        const end = parts[k+1]?.[1] ?? triangles.length;
        // The last corner of a triangle decides about its surface.
        for (let corner = start+2; corner < end; corner += 3) {
          const surface = points[triangles[corner]*vertexSize+3];
          assert.ok(paints[part].includes(surface),`${name} has surface ${surface} in the ${part}`);
        }
        if (part !== 'gear') assert.ok(end > start,`${name} has no ${part}`);
      }
    }
  });

  test(detail + ' microphone sits in front of independently moving tissue', async () => {
    const { faces, portraitModel, vertexSize } = await portraits;
    const { points, triangles } = portraitModel(faces.engineer,compact);
    const hardware = [], skin = [];
    let cheek = 0;
    for (const index of new Set(triangles)) {
      const i=index*vertexSize;
      const [x,y,z,part]=points.subarray(i,i+4);
      const [skull,muscle,jaw]=points.subarray(i+11,i+14);
      if (part===7) {
        assert.ok(skull===1 && muscle===0 && jaw===0,'speech pulls on microphone');
        if (x>340) hardware.push([x,y,z]);
      } else if (part<7 && x>330 && x<420 && y>385 && y<440 && z>90) {
        skin.push([x,y,z]);
        if (muscle>.5 && jaw>.5) cheek++;
      }
    }
    assert.ok(hardware.length && cheek,'missing microphone or mobile cheek');
    for (const [x,y,z] of hardware) {
      const behind = Math.max(...skin.filter(([u,v]) => Math.hypot(u-x,v-y)<5).map(([,,depth]) => depth));
      assert.ok(z>behind,`the capsule lies ${(behind-z).toFixed(1)} units deep in the cheek at ${x}, ${y}`);
    }
  });
}

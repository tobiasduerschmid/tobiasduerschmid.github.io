const { test } = require('node:test');
const assert = require('node:assert/strict');
const portraits = import('../../js/voidbound/crew-geometry.mjs');

for (const compact of [true,false]) {
  test((compact?'compact':'full')+' torso is a mesh over a still backdrop', async () => {
    const { faces, portraitModel, vertexSize } = await portraits;
    for (const [name,face] of Object.entries(faces)) {
      const { points } = portraitModel(face,compact);
      let torso=0, backdrop=0;
      for (let i=0;i<points.length;i+=vertexSize) {
        if (points[i+3]===10) {
          torso++;
          assert.equal(points[i+11],0,name+' hangs the torso on the skull');
          assert.equal(points[i+13],0,name+' lets speech pull on the torso');
        }
        if (points[i+3]===11) backdrop++;
      }
      assert.ok(torso >= (compact?169:625),name+' torso '+torso);
      assert.equal(backdrop,4,name);
    }
  });
}

// Undo the camera of a portrait: millimetres in the person's own skull.
function skullMillimetres([x,y,z], {origin,axes,eye:[middleX,middleY,distance]}) {
  const [a,b,c,d,e,f,g,h,i]=axes, near=1-z/distance;
  const [u,v,w]=[middleX+(x-middleX)*near-origin[0],middleY+(y-middleY)*near-origin[1],z-origin[2]];
  const volume=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
  return [
    (u*(e*i-f*h)+v*(f*g-d*i)+w*(d*h-e*g))/volume,
    (u*(c*h-b*i)+v*(a*i-c*g)+w*(b*g-a*h))/volume,
    (u*(b*f-c*e)+v*(c*d-a*f)+w*(a*e-b*d))/volume,
  ];
}

test('every head turns about its own midline', async () => {
  const { faces, portraitModel } = await portraits;
  const { default:{ cameras } } = await import('../../js/voidbound/head-data.mjs');
  for (const [name,face] of Object.entries(faces)) {
    const { joints } = portraitModel(face,true), camera = cameras[name];
    const atlas = skullMillimetres(joints.atlas,camera), base = skullMillimetres(joints.base,camera);
    for (const [joint,sideways] of [['atlas',atlas[0]],['neck base',base[0]]]) {
      assert.ok(Math.abs(sideways)<.01,`${name} has the ${joint} ${sideways} mm beside the midline`);
    }
    // The jaw hinges at y 7, z -6. The spine lies below and behind it.
    assert.ok(atlas[1]>7 && atlas[2]<-6,name+' atlas '+atlas);
    assert.ok(base[1]-atlas[1]>60 && base[2]<atlas[2],name+' neck base '+base);
  }
});

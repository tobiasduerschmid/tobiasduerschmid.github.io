const { test } = require('node:test');
const assert = require('node:assert/strict');

// The far side of a nose comes from a second painting. It shows the same head after a known pose, so every point has to
// lie in it exactly where the painter was told to put it.
const tip = {
  captain:[353.6,348.8], engineer:[392.2,357.9], pilot:[392.1,336.1], hana:[376.5,316.3],
};
const first = {
  captain:[466.3,261], engineer:[475.9,268.5], pilot:[506.1,251], hana:[480.3,313.3],
};

async function drawn(name) {
  const { faces, portraitModel, vertexSize:size } = await import('../../js/voidbound/crew-geometry.mjs');
  const { points } = portraitModel(faces[name],false);
  return { face:faces[name], size, points, count:points.length/size };
}

test('the tip of every nose lies where its front painting shows it', async () => {
  for (const name of Object.keys(tip)) {
    const { points, size, count } = await drawn(name);
    let nearest, least = Infinity;
    for (let i=0; i<count; i++) {
      if (points[i*size+3]>=7) continue;
      const away = Math.hypot(points[i*size]-first[name][0],points[i*size+1]-first[name][1]);
      if (away<least) { least = away; nearest = i; }
    }
    const [x,y] = points.subarray(nearest*size+31,nearest*size+33);
    assert.ok(Math.hypot(x-tip[name][0],y-tip[name][1])<1.5,`${name}: ${x}, ${y}`);
  }
});

test('the picture of a nose covers the skin that a turn opens up beside it', async () => {
  for (const name of Object.keys(tip)) {
    const { face:{ nosePaint }, points, size, count } = await drawn(name), [left,top,side] = nosePaint.area;
    let opened = 0, known = 0;
    for (let i=0; i<count; i++) {
      const at = points.subarray(i*size,(i+1)*size), [x,y] = at.subarray(31,33);
      // Hidden skin of the nose above the nostrils, see `narrow` in portrait-model.mjs.
      if (at[3]>=7 || at[22]<.9 || Math.abs(x-tip[name][0])>45 || y<tip[name][1]-55 || y>nosePaint.base-14) continue;
      opened++;
      if (x>left+.12*side && x<left+.88*side && y>top+.12*side) known++;
    }
    assert.ok(opened>20,`${name}: ${opened} points of hidden skin`);
    assert.ok(known/opened>.9,`${name}: the picture knows ${known} of ${opened}`);
  }
});

// Skin that the lids fold away was once taken for skin behind the nose. In every turn a patch of plain skin then lay
// over the lashes and the fold of the far eye.
test('no turn lays borrowed skin over the lids', async () => {
  for (const name of Object.keys(tip)) {
    const { face:{ eyes }, points, size, count } = await drawn(name);
    let lids = 0;
    for (let i=0; i<count; i++) {
      const [x,y,,band] = points.subarray(i*size,i*size+4), paint = points[i*size+22];
      const eye = eyes.find(lid => x>lid[2][0] && x<lid.at(-2)[0]);
      if (band>=7 || !eye) continue;
      // From the middle of the opening up to where the lashes end.
      const highest = Math.min(...eye.map(([,upper]) => upper)), corner = eye[0][1];
      if (y<highest-14 || y>(highest+corner)/2) continue;
      lids++;
      assert.ok(paint<.05,`${name}: ${paint.toFixed(2)} of borrowed skin at ${x.toFixed(0)}, ${y.toFixed(0)}`);
    }
    assert.ok(lids>100,`${name}: only ${lids} points around the eyes`);
  }
});

test('a face without a front painting of its nose reads none', async () => {
  const { inNosePainting } = await import('../../js/face-engine/portrait-model.mjs');
  const { faces:{ hana } } = await import('../../js/voidbound/crew-geometry.mjs');
  const [x,y] = inNosePainting({ model:hana.model })(400,300,400);
  assert.ok(x<-1e3 && y<-1e3);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const matte = import('../../js/voidbound/ridge-matte.mjs');
const wind = import('../../js/voidbound/ridge-hair.mjs');
const drawn = import('../../js/voidbound/ridge-strands.mjs');

const night = [12,30,52], copper = [150,96,62];

// A dark head on the left and one hair that grows fainter towards its tip.
function painting({ width=120, height=48, star, speck, hair=copper } = {}) {
  const data = new Uint8ClampedArray(width*height*4), solid = new Uint8Array(width*height);
  const truth = new Float32Array(width*height);
  for (let i = 0; i < width*height; i++) {
    const x = i%width, y = i/width|0;
    let colour = night, cover = 0;
    if (x < 12) { colour = [30,20,14]; solid[i] = 255; cover = 1; }
    else if (y === 24 && x < 92) cover = Math.min(.9,(92-x)/80);
    else if (speck && Math.hypot(x-105,y-8) < 2) cover = .8;
    if (star && Math.hypot(x-60,y-10) < 4) colour = [70,96,160];
    else if (cover && !solid[i]) colour = night.map((v,k) => v+(hair[k]-v)*cover);
    truth[i] = cover;
    data.set([...colour.map(Math.round),255],i*4);
  }
  return { image:{ data,width,height }, solid, truth, at:(x,y) => (y*width+x)*4 };
}

test('a hair fades out along its length, without a gap and without a blunt end', async () => {
  const { liftHair } = await matte;
  const { image,solid,at } = painting();
  liftHair(image,solid);
  const cover = Array.from({ length:70 },(_,k) => image.data[at(14+k,24)+3]/255);
  assert.ok(cover[0] > .7,'the hair is dense at the head: '+cover[0]);
  for (let k = 1; k < cover.length; k++) {
    assert.ok(cover[k] > 0,'the hair breaks off at '+k);
    assert.ok(cover[k] <= cover[k-1]+.03,'the hair grows thicker again at '+k);
  }
  assert.ok(cover.at(-1) < .15,'the tip ends blunt: '+cover.at(-1));
});

test('hair laid back on its own sky gives the painting again', async () => {
  const { liftHair } = await matte;
  const { image,solid,at } = painting();
  const before = image.data.slice();
  liftHair(image,solid);
  for (let x = 14; x < 110; x++) for (const y of [22,24,26]) {
    const p = at(x,y), cover = image.data[p+3]/255;
    for (let k = 0; k < 3; k++) {
      const shown = image.data[p+k]*cover+night[k]*(1-cover);
      assert.ok(Math.abs(shown-before[p+k]) < 8,`${x},${y}: ${shown} instead of ${before[p+k]}`);
    }
  }
});

test('unlit hair darker than the night stays dense at the head and ends softly', async () => {
  const { liftHair } = await matte;
  const { image,solid,at } = painting({ hair:[6,6,7] });
  liftHair(image,solid,45);
  const cover = Array.from({ length:76 },(_,k) => image.data[at(14+k,24)+3]/255);
  assert.ok(cover[0] > .8,'the night shines through at the head: '+cover[0]);
  for (let k = 1; k < cover.length; k++)
    assert.ok(cover[k] <= cover[k-1]+.03,'the hair grows thicker again at '+k);
  assert.ok(cover.at(-1) < .15,'the tip ends blunt: '+cover.at(-1));
  assert.equal(image.data[at(60,10)+3],0,'the sky itself was lifted');
});

test('stars and specks that no strand holds stay behind in the painting', async () => {
  const { liftHair } = await matte;
  const { image,solid,at } = painting({ star:true, speck:true });
  liftHair(image,solid);
  assert.equal(image.data[at(60,10)+3],0,'a star travels with the hair');
  assert.equal(image.data[at(105,8)+3],0,'a piece of hair floats in the air');
});

const times = Array.from({ length:150 },(_,i) => i/10);

for (const near of [false,true]) {
  const view = near ? 'the close-up' : 'the view from behind';

  test(`in ${view} no strand kinks or leaves its root`, async () => {
    const { hairStrands,strandPath } = await drawn;
    for (const strand of hairStrands(near,false)) for (const time of times) {
      const path = strandPath(strand,time);
      assert.deepEqual(path[0],strand.root);
      for (let i = 2; i < path.length; i++) {
        const [a,b] = [i-1,i].map(k => Math.atan2(path[k][1]-path[k-1][1],path[k][0]-path[k-1][0]));
        assert.ok(Math.abs(b-a) < .3,`a bend of ${(b-a).toFixed(2)} rad at ${time} s`);
      }
    }
  });

  test(`in ${view} the wind visibly moves every strand`, async () => {
    const { hairStrands,strandPath } = await drawn;
    for (const strand of hairStrands(near,false)) {
      const tips = times.map(time => strandPath(strand,time).at(-1));
      const travel = Math.max(...tips.flatMap(a => tips.map(b => Math.hypot(a[0]-b[0],a[1]-b[1]))));
      assert.ok(travel > .1*strand.length,`a strand of ${strand.length.toFixed()} px moves ${travel.toFixed(1)} px`);
    }
  });

  test(`in ${view} the wind moves a strand more and later towards its tip`, async () => {
    const { hairStrands,strandPath } = await drawn;
    const strands = hairStrands(near,false);
    const fine = Array.from({ length:700 },(_,i) => 1+i/50);
    let later = 0;
    for (const strand of strands) {
      const paths = fine.map(time => strandPath(strand,time));
      const last = paths[0].length-1;
      // The angle of a piece of the strand shows when the gust reaches it.
      const angle = i => paths.map(p => Math.atan2(p[i][1]-p[i-1][1],p[i][0]-p[i-1][0]));
      const range = v => Math.max(...v)-Math.min(...v);
      const spread = [last>>2,last>>1,last].map(i => range(angle(i)));
      assert.ok(spread[0] < spread[1] && spread[1] < spread[2],'travel '+spread);
      const middle = angle(last>>1), tip = angle(last);
      const change = v => v.slice(1).map((a,k) => a-v[k]);
      const [m,t] = [change(middle),change(tip)];
      const match = shift => m.reduce((sum,v,k) => sum+v*(t[k+shift] ?? 0),0);
      const shifts = Array.from({ length:31 },(_,k) => k-10);
      if (shifts.reduce((best,s) => match(s) > match(best) ? s : best) > 0) later++;
    }
    assert.equal(later,strands.length);
  });
}

test('gusts come at uneven times and no stretch of the shot repeats', async () => {
  const { hairWind } = await wind;
  const lift = Array.from({ length:750 },(_,i) => hairWind(i/50)[0]);
  const peaks = lift.flatMap((v,i) => v > .5 && v > lift[i-1] && v >= lift[i+1] ? [i/50] : []);
  const pauses = peaks.slice(1).map((at,i) => at-peaks[i]);
  assert.ok(peaks.length >= 4,'peaks at '+peaks);
  assert.ok(Math.max(...pauses) > 1.4*Math.min(...pauses),'even gusts at '+peaks);
  // Correlate the shot with itself. A flag on a sine wave comes back to 1.
  const mean = lift.reduce((a,b) => a+b)/lift.length;
  for (let shift = 50; shift < 450; shift++) {
    let same = 0, a = 0, b = 0;
    for (let i = 0; i+shift < lift.length; i++) {
      const [x,y] = [lift[i]-mean,lift[i+shift]-mean];
      same += x*y; a += x*x; b += y*y;
    }
    assert.ok(same/Math.sqrt(a*b) < .8,`the wind repeats after ${shift/50} s`);
  }
});

test('a seek shows the same hair as playing there', async () => {
  const { hairStrands,strandPath } = await drawn;
  const [strand] = hairStrands(true,false);
  const direct = strandPath(strand,11.3);
  times.forEach(time => strandPath(strand,time));
  assert.deepEqual(strandPath(strand,11.3),direct);
});

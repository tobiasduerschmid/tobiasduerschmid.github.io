const test = require('node:test');
const assert = require('node:assert/strict');

const load = name => import(`../../js/voidbound/${name}.mjs`);
const apart = (a,b,o) => Math.hypot(a[o]-b[o],a[o+1]-b[o+1],a[o+2]-b[o+2]);
const farthest = (a,b) => { let most = 0; for (let o = 0; o < a.length; o += 3) most = Math.max(most,apart(a,b,o)); return most; };

async function ponytail() {
  const { createPonytail,plantLocks,joints } = await load('hill-ponytail');
  const locks = plantLocks(32);
  return { locks,joints,size:joints*3,start:() => createPonytail(locks) };
}
const moments = (from,to,step) => Array.from({ length:Math.floor((to-from)/step)+1 },(_,i) => from+i*step);

test('every lock stays in the tie and keeps its length', async () => {
  const { locks,joints,size,start } = await ponytail(), at = start();
  for (const time of moments(-.4,24,.21)) {
    const places = at(time);
    locks.forEach(({ length },n) => {
      assert.ok(Math.hypot(...places.subarray(n*size,n*size+3)) < 4.5,`lock ${n} has left the tie at ${time} s`);
      for (let j = 1; j < joints; j++) {
        const o = n*size+j*3, link = Math.hypot(places[o]-places[o-3],places[o+1]-places[o-2],places[o+2]-places[o-1]);
        assert.ok(Math.abs(link/(length/(joints-1))-1) < .02,`lock ${n} stretches at ${time} s`);
      }
    });
  }
});

test('no lock enters her head, hood, back or arm', async () => {
  const { solids,tieAt } = await load('hill-ponytail');
  const { headPoint,placed,stanceAt,trunkPoint } = await load('hill-stance');
  const { size,start } = await ponytail(), at = start();
  for (const time of moments(0,20,.17)) {
    const places = at(time), stance = stanceAt(time), root = headPoint(placed(tieAt,26),tieAt[1],stance);
    for (const { place,middle,radii,head } of solids) {
      const [x,y,z] = (head ? headPoint : trunkPoint)(place,middle[1],stance);
      for (let o = 0; o < places.length; o += 3) {
        // The first joints leave the tie, which lies on the head.
        if (o%size < 9) continue;
        const deep = Math.hypot((places[o]+root[0]-x)/radii[0],(places[o+1]+root[1]-y)/radii[1],(places[o+2]+root[2]-z)/radii[2]);
        assert.ok(deep > .97,`hair inside a solid at ${time} s`);
      }
    }
  }
});

test('a gust moves the tips later than the hair at the tie', async () => {
  const { locks,joints,size,start } = await ponytail(), at = start(), rate = 60;
  const heavy = locks.reduce((sum,{ weight }) => sum+weight,0);
  // How steeply the whole body hangs near the tie and near its end.
  const slope = (places,from,to) => {
    let x = 0, y = 0;
    locks.forEach(({ weight },n) => { x += weight/heavy*(places[n*size+to*3]-places[n*size+from*3]); y += weight/heavy*(places[n*size+to*3+1]-places[n*size+from*3+1]); });
    return Math.atan2(y,x);
  };
  const near = [], far = [];
  for (const time of moments(0,60,1/rate)) { const places = at(time); near.push(slope(places,1,4)); far.push(slope(places,joints-4,joints-1)); }
  const alike = lag => {
    const a = near.slice(0,near.length-60), b = far.slice(lag,lag+a.length), mean = v => v.reduce((s,x) => s+x,0)/v.length;
    const p = mean(a), q = mean(b); let top = 0, u = 0, v = 0;
    a.forEach((x,i) => { top += (x-p)*(b[i]-q); u += (x-p)**2; v += (b[i]-q)**2; });
    return top/Math.sqrt(u*v);
  };
  const best = moments(0,59,1).reduce((a,b) => alike(b) > alike(a) ? b : a);
  assert.ok(best > 0,`the tips follow after ${(1000*best/rate).toFixed(0)} ms`);
});

test('no two seconds of ten minutes are alike', async () => {
  const { size,joints,locks,start } = await ponytail(), at = start();
  // A second is what one sees in it: the tips of all locks at four moments.
  const seconds = moments(0,599,1).map(second => Float64Array.from([0,.25,.5,.75].flatMap(part => {
    const places = at(second+part);
    return locks.flatMap((_,n) => [...places.subarray(n*size+(joints-1)*3,(n+1)*size)]);
  })));
  let nearest = Infinity;
  for (let i = 0; i < seconds.length; i++) for (let j = i+1; j < seconds.length; j++) nearest = Math.min(nearest,farthest(seconds[i],seconds[j]));
  assert.ok(nearest > 5,`two seconds differ by no more than ${nearest.toFixed(2)}`);
});

test('seeking shows the same hair as playing', async () => {
  const { start } = await ponytail(), played = start(), sought = start();
  const seen = new Map(moments(0,24,1/30).map(time => [time,played(time).slice()]));
  for (const time of [...seen.keys()].filter((_,i) => i%97 === 5).reverse())
    assert.ok(farthest(sought(time),seen.get(time)) < 1e-6,`differs at ${time} s`);
});

test('the air of the start page goes over into that of the film without a step', async () => {
  const { createAir,firstMoment } = await load('night-air');
  const { sceneTime } = await load('edit');
  const air = createAir(), film = story => air(story,sceneTime('lost',story-firstMoment));
  // Whatever moves with the air: here a wave.
  const wave = ({ now,before,share }) => Math.sin(5*now)*(1-share)+Math.sin(5*before)*share;
  const seen = [];
  for (let i = 0; i < 90; i++) seen.push(wave(air(firstMoment,30+i/60)));
  for (let i = 1; i < 90; i++) seen.push(wave(film(firstMoment+i/60)));
  const steps = seen.slice(1).map((v,i) => Math.abs(v-seen[i]));
  assert.ok(Math.max(...steps.slice(88)) < 1.6*Math.max(...steps.slice(0,88)),'a step after the press');
  // From then on the film knows nothing of the start page.
  assert.deepEqual(film(2),createAir()(2,sceneTime('lost',2-firstMoment)));
});

test('the line of her gaze meets the star while she watches it', async () => {
  const { headAims,starStands } = await load('hill-gaze');
  const { headPoint,placed,stanceAt } = await load('hill-stance');
  for (const time of moments(0,8.6,.2)) {
    const stance = stanceAt(time), place = point => headPoint(placed(point,0),point[1],stance);
    const beside = 180/Math.PI*(headAims(place,time)-starStands(place,time));
    assert.ok(Math.abs(beside) < 1.5,`her face points ${beside.toFixed(1)} degrees past the star at ${time} s`);
  }
});

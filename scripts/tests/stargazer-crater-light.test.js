// The light in the crater of clip 2: the mirrors that the model on the bridge shows are the ones that light the library, and each of them can.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = name => import(pathToFileURL(path.join(__dirname, '../../js/voidbound', name)).href);
const degrees = 180/Math.PI, dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], minus = (a, b) => a.map((v, i) => v-b[i]), length = v => Math.hypot(...v);
/** From the first count that the model shows to the next one, at which the telescope looks. */
const everyCount = Array.from({ length:8 }, (_, count) => count);

test('at every count each leaning mirror throws light of the star to the moon, by the law of reflection', async () => {
  const [{ intoShell, leaning, leanTo, litFrom, mirror }, { floats, moonAfter }, { starSize }] = await Promise.all(['cathedral-aims.mjs', 'light-hall-places.mjs', 'cathedral-shape.mjs'].map(load));
  for (const count of everyCount) {
    const moon = intoShell(minus(moonAfter(count), floats.shell.at)).map(v => v/floats.shell.radius);
    for (const which of leaning) {
      const one = mirror(which), turn = leanTo(one, moon), source = litFrom(one, turn, moon), about = `mirror ${which} at count ${count}`;
      assert.ok(source, `${about} shows the star`);
      assert.ok(Math.abs(length(source)-starSize) < 1e-6, `${about}: the light begins on the star`);
      const comes = minus(one.middle, source), leaves = minus(moon, one.middle), across = one.along, normal = [0, 1, 2].map(i => Math.cos(turn)*one.out[i]-Math.sin(turn)*one.side[i]);
      assert.ok(Math.abs(dot(comes, normal)/length(comes)+dot(leaves, normal)/length(leaves)) < 1e-6, `${about}: it leaves at the angle at which it came`);
      assert.ok(Math.abs(dot(comes, across)/length(comes)-dot(leaves, across)/length(leaves)) < 1e-6, `${about}: and does not turn aside`);
    }
  }
});

test('each of them stands over the horizon of the crater, on both sides of the star, and the star itself never does', async () => {
  const [{ skyOver }, { floats, moonAfter, moonsPole }] = await Promise.all(['cathedral-aims.mjs', 'light-hall-places.mjs'].map(load));
  for (const count of everyCount) {
    const star = minus(floats.shell.at, moonAfter(count)), sky = skyOver(count).map(way => way.map(v => v*degrees));
    assert.ok(Math.abs(dot(star, moonsPole)) < 1e-9, `the star is on the horizon at count ${count}`);
    assert.ok(sky.every(([rise]) => rise > 4), `all are over the horizon at count ${count}`);
    assert.ok(Math.min(...sky.map(([, beside]) => beside)) < -10 && Math.max(...sky.map(([, beside]) => beside)) > 10, `light comes from both sides at count ${count}`);
  }
});

test('together they light most of the crater’s floor over its own rim', async () => {
  const [{ mirrorWays }, { ground, foot, rim }] = await Promise.all(['library-telescope-places.mjs', 'crater-shape.mjs'].map(load));
  const reaches = ([x, z], [a, b, c]) => {
    const flat = Math.hypot(a, c), from = ground(x, z)+.02;
    for (let far = 1; far < 2*rim+10; far += 1) if (ground(x+a/flat*far, z+c/flat*far) > from+b/flat*far) return false;
    return true;
  };
  const floor = [];
  for (let x = -foot; x <= foot; x += 3) for (let z = -foot; z <= foot; z += 3) if (Math.hypot(x, z) < foot) floor.push([x, z]);
  const lit = floor.filter(place => mirrorWays.some(way => reaches(place, way))).length/floor.length;
  assert.ok(lit > .6, `they light ${Math.round(100*lit)} % of it`);
});

test('the shell is the same in every browser: no frame leaves the choice of its rails to rounding', async () => {
  const { frames } = await load('cathedral-shape.mjs'), source = await require('node:fs/promises').readFile(path.join(__dirname, '../../js/voidbound/cathedral-shape.mjs'), 'utf8');
  // The same shape, worked out with sines and cosines that are off by the last digit now and then, as another browser has them.
  const off = source.replaceAll('Math.sin(', 'rough(Math.sin)(').replaceAll('Math.cos(', 'rough(Math.cos)(')+'\nfunction rough(f) { return x => f(x)*(1+(Math.abs(Math.trunc(x*1e6))%3-1)*2.3e-16); }';
  const other = await import(`data:text/javascript,${encodeURIComponent(off)}`);
  const near = frames.filter(({ corners }, i) => length(minus(corners[0], other.frames[i].corners[0])) < 1e-6);
  assert.equal(near.length, frames.length);
});

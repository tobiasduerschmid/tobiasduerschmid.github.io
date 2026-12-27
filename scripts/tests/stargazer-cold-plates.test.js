'use strict';

// The people and the rooms of the clip "Cold plates", without a graphics card.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const load = name => import(pathToFileURL(path.join(__dirname, '../../js/voidbound', name)).href);

test('the lens reaches each speaker at the window before their line and follows the final smile', async () => {
  const [{ shots }, { line, ends }] = await Promise.all(['cold-plates-shots.mjs','cold-plates-people.mjs'].map(load));
  const blurAt = time => {
    const blur = new Map();
    let person;
    const stage = {
      engine:() => true, paint:() => true, foreground:() => ({}), place() {}, fineness:1,
      faces:{ draw(name) { person = name; } },
      focus(layer, radius) { blur.set(person, radius); },
    };
    shots.findLast(shot => shot.from <= time).draw(stage, time);
    return blur;
  };
  for (const n of [13,14,15,30,31,32,33,43,44]) {
    const { who, begins } = line(n);
    for (const time of [begins,ends(n)-.01]) {
      assert.ok(blurAt(time).get(who) < .55, who+' out of focus at '+time.toFixed(2));
    }
  }
  const reply = blurAt(220.8);
  assert.ok(reply.get('hana') < .55 && reply.get('captain') > 2);
});

test('Malik and Mara get their last word before the score takes us to the window', async () => {
  const [{ shots }, { line, ends }] = await Promise.all(['cold-plates-shots.mjs','cold-plates-people.mjs'].map(load));
  const at = time => shots.findLast(shot => shot.from <= time);
  for (const [speaker, beat] of [[12,92.40], [29,200.01]]) {
    const before = at(ends(speaker)), after = at(line(speaker+1).begins);
    assert.notEqual(before, after);
    assert.equal(at(beat-1/30), before);
    assert.equal(at(beat+1/30), after);
  }
});

test('the camera passes between Sophia and the Captain on the three accents in their exchange', async () => {
  const { shots } = await load('cold-plates-shots.mjs');
  const glideAt = time => {
    let position;
    const stage = {
      engine:() => true, place() {}, focus() {}, fineness:1, foreground:() => ({}), faces:{ draw() {} },
      paint(name, t, view) {
        if (name === 'rooms') position = view.way;
        return true;
      },
    };
    shots.findLast(shot => shot.from <= time).draw(stage, time);
    return position;
  };
  for (const beat of [205.30,209.41,215.00]) {
    assert.ok(glideAt(beat-1/30) < .5 && glideAt(beat+1/30) > .5, 'camera crossing at '+beat);
  }
});

test('the model opens on the strike and draws back in time for the first beam to the moon', async () => {
  const { momentAt } = await load('light-hall-time.mjs');
  assert.ok(momentAt(114.65).cutting > .99);
  assert.ok(momentAt(114.62).inside < .5 && momentAt(114.68).inside > .5);
  assert.ok(momentAt(128.80).draw < .5 && momentAt(128.86).draw > .5);
  assert.equal(momentAt(129.40).draw, 1);
});

test('the push towards the planet crests on the swell and coasts through “Slow is fine”', async () => {
  const { towardsThePlanet } = await load('cold-plates-cameras.mjs');
  const width = time => towardsThePlanet(time)[2];
  const rate = time => Math.log(width(time-1/60)/width(time+1/60));
  const crest = rate(227.05);
  for (let t=222; t<236; t+=1/30) {
    assert.ok(rate(t) > 0 && rate(t) <= crest+1e-9, 'camera speed at '+t);
  }
  assert.ok(rate(234) < crest/2);
});

test('whoever speaks in a corner comes out of the dark and goes back into it, except at a cut', async () => {
  const [{ drawCorners, shots }, { line }] = await Promise.all(['cold-plates-shots.mjs', 'cold-plates-people.mjs'].map(load));
  const cuts = shots.map(({ from }) => from), atCut = time => cuts.some(cut => Math.abs(time-cut) < 1.5/30), step = 1/30;
  // How visible everybody is, by the names that the film draws. The pen takes every other call and does nothing.
  const strengths = time => {
    const seen = new Map();
    let who, strong = 1;
    const pen = new Proxy({}, { get:(_, name) => name === 'drawImage' ? () => { if (who) seen.set(who, Math.max(seen.get(who) ?? 0, strong)); who = undefined; } : () => pen, set:(_, name, value) => { if (name === 'globalAlpha') strong = value; return true; } });
    const light = { direction:[0, 0], key:[1, 1, 1], fill:[1, 1, 1] };
    drawCorners({ foreground:() => pen, fineness:1, module:() => ({ hallLight:() => light }), faces:{ draw(name) { who = name; return { width:1, height:1 }; } } }, time);
    return seen;
  };
  const jumps = [];
  let before = new Map();
  for (let time=0; time<270; time+=step) {
    const now = strengths(time);
    for (const who of new Set([...before.keys(), ...now.keys()])) if (!atCut(time) && Math.abs((now.get(who) ?? 0)-(before.get(who) ?? 0)) > .5) jumps.push(`${who} at ${time.toFixed(2)} s`);
    before = now;
  }
  assert.deepEqual(jumps, []);
});

test('the crater exchange gives each speaker a clear turn without superimposing faces', async () => {
  const [{ drawCorners }, { line, ends }] = await Promise.all(['cold-plates-shots.mjs','cold-plates-people.mjs'].map(load));
  for (let time=line(25).begins; time<ends(29); time+=1/60) {
    const faces = [];
    drawCorners({ foreground:() => ({}), fineness:1, faces:{ draw(who) { faces.push(who); } } },time);
    assert.ok(faces.length <= 1,'overlapping faces at '+time);
    const n = [25,26,27,28,29].find(n => time >= line(n).begins && time < ends(n));
    if (n) assert.deepEqual(faces,[line(n).who],'wrong speaker at '+time);
  }
});

test('a part of a painting stands exactly where it belongs, so that a slow camera does not jerk from pixel to pixel', async () => {
  const { throughCut, plate } = await load('bridge-room.mjs');
  for (const wide of [960, 1920, 3456]) for (const cut of [[392, 108, 1290], [392.06, 107.99, 1289.8], [446, 104, 1170], [0, 0, plate[0]]]) {
    const high = wide*9/16, fine = wide/cut[2];
    let area = [0, 0, wide, high];
    const gl = { VIEWPORT:1, getParameter:() => [0, 0, wide, high], viewport(...now) { area = now.map(Math.trunc); } };
    throughCut(gl, cut, wide, ([x, y, wider, higher]) => {
      // Where the vertex shader of the brushes puts the left lower and the right upper corner of the painting.
      const [left, low, width, height] = area, at = (corner, stretch, moved, from, size) => from+((2*corner-1)*(1+stretch)+moved+1)/2*size;
      for (const corner of [0, 1]) {
        const across = at(corner, wider, x, left, width), up = at(corner, higher, y, low, height);
        if (cut[2] === plate[0]) { assert.deepEqual([across, up], [corner*wide, corner*high]); continue; }
        assert.ok(Math.abs(across-(corner*plate[0]-cut[0])*fine) < 1e-6, `${wide} wide, ${cut}: ${across}`);
        assert.ok(Math.abs(up-(high-(plate[1]*(1-corner)-cut[1])*fine)) < 1e-6, `${wide} wide, ${cut}: ${up}`);
      }
    });
    assert.deepEqual(area, [0, 0, wide, high]);
  }
});

test('the film ends in the dark and stays there', async () => {
  const [{ shots }, { length }] = await Promise.all(['cold-plates-shots.mjs', 'cold-plates-clock.mjs'].map(load)), last = shots.at(-1);
  // How much of the scenery one sees through the black that is laid over it. What nobody covers keeps showing, also a picture that was painted earlier.
  const seen = time => {
    let light = 1, share = 1, black = false;
    const pen = new Proxy({}, {
      get:(_, name) => name === 'fillRect' ? () => { if (black) light *= 1-share; } : () => pen,
      set(_, name, value) { if (name === 'globalAlpha') share = value; if (name === 'fillStyle') black = value === '#000'; return true; },
    });
    const moon = { stateOfDisc:() => ({ zoom:1 }), discAt:() => [0, 0, 1] };
    last.draw({ foreground:() => pen, ready:() => true, paint:() => true, module:() => moon, once:() => ({}), drawing:() => ({ width:1, height:1 }), scenery:{ width:1600 } }, time);
    return light;
  };
  const pictures = Array.from({ length:Math.round(3*30) }, (_, i) => seen(length-(i+1)/30)).reverse();
  assert.ok(pictures[0] > .5, 'one sees the moon three seconds before the end');
  assert.equal(pictures.at(-1), 0);
  for (const [i, light] of pictures.entries()) if (i) assert.ok(light <= pictures[i-1]+1e-9, `lighter again ${((pictures.length-i)/30).toFixed(2)} s before the end`);
});

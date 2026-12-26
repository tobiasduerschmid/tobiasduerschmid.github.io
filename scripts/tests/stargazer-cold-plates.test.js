'use strict';

// The people and the rooms of the clip "Cold plates", without a graphics card.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const load = name => import(pathToFileURL(path.join(__dirname, '../../js/voidbound', name)).href);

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

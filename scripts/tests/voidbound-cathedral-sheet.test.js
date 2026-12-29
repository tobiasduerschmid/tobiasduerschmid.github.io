const { test } = require('node:test');
const assert = require('node:assert/strict');

// A graphics card that remembers which pictures it holds and how often it drew.
function card() {
  const alive = new Map(), drawn = [];
  let bound;
  const gl = new Proxy({}, { get(own, name) {
    // A ledger (gl-ledger.mjs) puts functions of its own here for a while.
    if (name in own) return own[name];
    if (name === 'createTexture') return () => { const made = { made:'texture' }; alive.set(made, 0); return made; };
    if (name === 'deleteTexture') return made => { alive.delete(made); };
    if (name === 'bindTexture') return (_, image) => { bound = image; };
    if (name === 'texStorage2D') return (kind, levels, format, wide) => alive.set(bound, wide);
    if (/^create/.test(name)) return () => ({ made:name });
    if (/^draw(Arrays|Elements)/.test(name)) return () => { drawn.push(name); };
    if (name === 'getParameter') return what => what === 'viewport' ? [0, 0, 1, 1] : 1;
    return name === 'VIEWPORT' ? 'viewport' : /^[A-Z]/.test(name) ? 1 : () => 1;
  } });
  return { gl, drawn, get pictures() { return [...alive.values()].filter(Boolean).length; } };
}

async function sheet() {
  const [{ createCathedralSheet }, { shellPicture }] = await Promise.all([import('../../js/voidbound/cathedral-sheet.mjs'), import('../../js/voidbound/shell-picture.mjs')]);
  // The red gas of the sky has come. Until then a picture is drawn again and again.
  const video = card(), textures = new Map([['space', { made:'gas' }]]);
  const painter = createCathedralSheet(video.gl, () => ({ program:{}, uniforms:{} }));
  return { painter, textures, video, shown:() => textures.get(shellPicture) };
}

// While one shot dissolves into the next, both are drawn in every picture. Each sees the star at a size of its own.
test('two shots that see the star at different sizes take turns without drawing its picture again', async () => {
  const { painter, textures, video, shown } = await sheet();
  painter.expose(textures, 0, 1024, true);
  const large = shown();
  painter.expose(textures, 0, 512, true);
  const small = shown();
  assert.notEqual(large, small);
  const drawn = video.drawn.length, pictures = video.pictures;
  for (let i=0; i<5; i++) {
    painter.expose(textures, 0, 1024, true);
    assert.equal(shown(), large);
    painter.expose(textures, 0, 512, true);
    assert.equal(shown(), small);
  }
  assert.equal(video.drawn.length, drawn, 'nothing moved, so nothing is drawn');
  assert.equal(video.pictures, pictures);
});

test('a picture that was made ahead leaves the first one of its shot no more to do than any other', async () => {
  const { painter, textures, video, shown } = await sheet();
  painter.expose(textures, 0, 512, true);
  const running = shown();
  assert.ok([...painter.ahead(textures, 1024)].length > 0, 'the film goes on between the parts');
  assert.equal(shown(), running, 'the shot on screen keeps its own');
  let before = video.drawn.length;
  painter.expose(textures, .3, 1024, true);
  const first = video.drawn.length-before;
  before = video.drawn.length;
  painter.expose(textures, .6, 1024, true);
  assert.equal(first, video.drawn.length-before);
});

test('the card holds the star at two sizes and no more, and none when nobody sees it', async () => {
  const { painter, textures, video } = await sheet();
  while (!painter.advance(true));
  const tools = video.pictures;
  painter.expose(textures, 0, 512, true);
  // Each size is the ball with an even star, and what one sees: the same with its living face.
  const one = video.pictures, each = 2;
  painter.expose(textures, 0, 1024, true);
  const two = video.pictures;
  assert.equal(two, one+each);
  painter.expose(textures, 0, 700, true);
  assert.equal(video.pictures, two);
  painter.release();
  assert.equal(video.pictures, tools, 'only what they are made with stays');
});

test('while the plates stand still only the face of the star is laid on anew, and in a film that stands still nothing', async () => {
  const { painter, textures, video } = await sheet();
  painter.expose(textures, 0, 512, true, 1);
  const whole = video.drawn.length;
  painter.expose(textures, 0, 512, true, 1.04);
  assert.equal(video.drawn.length, whole+1);
  painter.expose(textures, 0, 512, true, 1.04);
  assert.equal(video.drawn.length, whole+1);
});

test('while the plates turn a fast screen gets a new picture only now and then, and one that has no next gets it at once', async () => {
  const { painter, textures, video } = await sheet();
  painter.expose(textures, 0, 512, true);
  const before = video.drawn.length;
  painter.expose(textures, .3, 512);
  assert.equal(video.drawn.length, before, 'the last one is not a hundredth of a second old');
  painter.expose(textures, .3, 512, true);
  assert.ok(video.drawn.length > before);
});

// The opening and the first clip show dark panels. That they are mirrors is found out in Cold Plates, whose first shots still show the panels.
test('the plates change from dark panels to mirrors once, and what was made ahead has the right ones', async () => {
  const { painter, textures, video } = await sheet();
  painter.expose(textures, 0, 512, true, 1, true);
  const panels = video.drawn.length;
  painter.expose(textures, 0, 512, true, 1, false);
  const mirrors = video.drawn.length;
  assert.ok(mirrors > panels, 'the same star at the same moment is drawn anew');
  painter.expose(textures, 0, 512, true, 1, false);
  assert.equal(video.drawn.length, mirrors);
  for (const _ of painter.ahead(textures, 1024, true));
  const before = video.drawn.length;
  painter.expose(textures, 0, 1024, true, 0, true);
  assert.equal(video.drawn.length, before);
});

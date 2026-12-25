const { test } = require('node:test');
const assert = require('node:assert/strict');

// A graphics card that remembers which pictures it holds and how often it drew.
function card() {
  const alive = new Map(), drawn = [];
  let bound;
  const gl = new Proxy({}, { get(_, name) {
    if (name === 'createTexture') return () => { const made = { made:'texture' }; alive.set(made, 0); return made; };
    if (name === 'deleteTexture') return made => { alive.delete(made); };
    if (name === 'bindTexture') return (_, image) => { bound = image; };
    if (name === 'texStorage2D') return (kind, levels, format, wide) => alive.set(bound, wide);
    if (/^create/.test(name)) return () => ({ made:name });
    if (/^draw(Arrays|Elements)/.test(name)) return () => { drawn.push(name); };
    return /^[A-Z]/.test(name) ? 1 : () => 1;
  } });
  return { gl, drawn, get pictures() { return [...alive.values()].filter(Boolean).length; } };
}

async function shell() {
  const { createShellAfar, shellPicture } = await import('../../js/voidbound/shell-afar.mjs');
  const video = card(), textures = new Map();
  const painter = createShellAfar(video.gl, () => ({ program:{}, uniforms:{} }));
  return { painter, textures, video, shown:() => textures.get(shellPicture) };
}

// While one shot dissolves into the next, both are drawn in every picture. Each sees the star at a size of its own.
test('two shots that see the star at different sizes take turns without building its picture again', async () => {
  const { painter, textures, video, shown } = await shell();
  painter.expose(textures, 0, 2048);
  const large = shown();
  painter.expose(textures, 0, 1024);
  const small = shown();
  assert.notEqual(large, small);
  const drawn = video.drawn.length, pictures = video.pictures;
  for (let i=0; i<5; i++) {
    painter.expose(textures, 0, 2048);
    assert.equal(shown(), large);
    painter.expose(textures, 0, 1024);
    assert.equal(shown(), small);
  }
  assert.equal(video.drawn.length, drawn, 'nothing moved, so nothing is drawn');
  assert.equal(video.pictures, pictures);
});

test('a picture that was made ahead leaves the first one of its shot no more to do than any other', async () => {
  const { painter, textures, video } = await shell();
  painter.expose(textures, 0, 1024);
  const running = textures.get('shellPicture');
  const steps = [...painter.ahead(textures, 1536)].length;
  assert.ok(steps > 2, 'the film goes on between the parts');
  assert.equal(textures.get('shellPicture'), running, 'the shot on screen keeps its own');
  let before = video.drawn.length;
  painter.expose(textures, .3, 1536);
  const first = video.drawn.length-before;
  before = video.drawn.length;
  painter.expose(textures, .6, 1536, true);
  assert.equal(first, video.drawn.length-before);
});

test('the card holds the star at two sizes and no more, and nothing when nobody sees it', async () => {
  const { painter, textures, video } = await shell();
  painter.expose(textures, 0, 2048);
  painter.expose(textures, 0, 1024);
  const two = video.pictures;
  painter.expose(textures, 0, 1536);
  assert.ok(video.pictures <= two);
  painter.release(textures);
  assert.equal(video.pictures, 0);
  assert.equal(textures.has('shellPicture'), false);
});

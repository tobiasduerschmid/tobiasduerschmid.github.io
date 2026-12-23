const { test } = require('node:test');
const assert = require('node:assert/strict');

// Enough of SongKit.svg to read ids and colour stops back.
function element(tag, attributes = {}, parent) {
  const node = { tag, attributes: { ...attributes }, children: [] };
  parent?.children.push(node);
  return node;
}

test('paints given the same name in one cast member each keep their own id', async () => {
  globalThis.window = { SongKit: { svg: element } };
  const { castPaint } = await import('../../js/song-video/cast-paint.mjs');
  const paint = castPaint(element('g'));
  const red = paint.gradient('linearGradient', 'band', {}, [[0, 'red']]);
  const blue = paint.gradient('linearGradient', 'band', {}, [[0, 'blue']]);
  const pattern = paint.id('band');
  const ids = [red, blue].map(url => url.slice('url(#'.length, -1));
  assert.equal(new Set([...ids, pattern]).size, 3, 'a reused name must not share an id');
  const colour = id => paint.defs.children.find(node => node.attributes.id === id).children[0].attributes['stop-color'];
  assert.deepEqual(ids.map(colour), ['red', 'blue'], 'each url names its own stops');
});

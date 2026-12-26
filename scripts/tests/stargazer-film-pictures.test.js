'use strict';

// How the pictures of a film get to the graphics card (js/voidbound/film-stage.mjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = () => import(process.env.FILM_STAGE ?? '../../js/voidbound/film-stage.mjs');

/** A picture of this size that knows whether it was closed. */
const picture = (width, height) => ({ width, height, closed: false, close() { this.closed = true; } });

test('a picture that is made smaller keeps its colours apart from its alpha', async context => {
  const { fitting } = await load(), large = picture(4000, 1000), asked = [];
  const before = globalThis.createImageBitmap;
  context.after(() => { globalThis.createImageBitmap = before; });
  globalThis.createImageBitmap = async (source, options) => { asked.push(options); return picture(options.resizeWidth, options.resizeHeight); };
  const smaller = await fitting(large, 2048);
  assert.equal(asked[0].premultiplyAlpha, 'none');
  assert.ok(smaller.width <= 2048 && smaller.height <= 2048);
  assert.ok(large.closed, 'the large one gives its memory back');
});

test('a picture that is small enough stays the same', async () => {
  const { fitting } = await load(), small = picture(1024, 512);
  assert.equal(await fitting(small, 2048), small);
  assert.equal(small.closed, false);
});

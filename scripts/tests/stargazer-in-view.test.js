// How far Kite's column scrolls to show his newest words and the key they ask for (js/voidbound/board-in-view.mjs,
// design section 44). The column in the page is tests/stargazer-board-in-view.spec.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => import('../../js/voidbound/board-in-view.mjs');
const view = { top: 100, bottom: 600 };
const at = (top, height) => ({ top, bottom: top + height });
/** Where an item ends up after the scroll. */
const moved = (item, by) => ({ top: item.top - by, bottom: item.bottom - by });

test('words and key that show already move nothing', async () => {
  const { scrollNeeded } = await load();
  assert.equal(scrollNeeded({ view, news: at(120, 60), asked: at(200, 40) }), 0);
  assert.equal(scrollNeeded({ view, news: at(100, 60) }), 0);
});

test('words over the top come down whole, although the last press was at the foot of the column', async () => {
  const { scrollNeeded } = await load();
  const news = at(-300, 80);
  const by = scrollNeeded({ view, news, asked: at(-210, 40) });
  assert.ok(by < 0);
  assert.ok(moved(news, by).top >= view.top);
});

test('a key under the foot comes up, with the words it goes with still in view', async () => {
  const { scrollNeeded } = await load();
  const [news, asked] = [at(400, 100), at(640, 40)];
  const by = scrollNeeded({ view, news, asked });
  assert.ok(moved(asked, by).bottom <= view.bottom);
  assert.ok(moved(news, by).top >= view.top);
});

test('a row that stays at the foot covers nothing that was asked for', async () => {
  const { scrollNeeded } = await load();
  const asked = at(540, 40);
  assert.equal(scrollNeeded({ view, news: at(120, 60), asked }), 0);
  assert.ok(moved(asked, scrollNeeded({ view, news: at(300, 60), asked, foot: 50 })).bottom <= view.bottom - 50);
});

test('where both do not fit, the words begin at the top', async () => {
  const { scrollNeeded } = await load();
  const news = at(300, 470);
  const by = scrollNeeded({ view, news, asked: at(780, 40) });
  const { top } = moved(news, by);
  assert.ok(top >= view.top && top <= view.top + 20, String(top));
});

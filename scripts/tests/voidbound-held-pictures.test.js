const { test } = require('node:test');
const assert = require('node:assert/strict');

const load = name => import(`../../js/voidbound/${name}.mjs`);

test('without motion everybody is seen while Sophia introduces them', async () => {
  const [{ opening }, { createHeldPictures }] = await Promise.all([load('opening-film'), load('held-pictures')]);
  const drawn = [];
  const live = { show: moment => { drawn.push(moment); return true; }, rest() {}, open() {}, dispose() {} };
  const pictures = createHeldPictures({ clientWidth: 1280, clientHeight: 720 }, live, opening);
  for (const introduction of [/father, Minho/, /Malik, our pilot/, /Mara, our chief engineer/, /our software architect/]) {
    const { at, until } = opening.lines.find(({ words }) => introduction.test(words));
    // Somebody who jumps into the middle of the line sees the same as somebody who has listened from its beginning.
    for (const time of [at, (at+until)/2]) {
      pictures.show(time);
      assert.ok(drawn.at(-1) > at && drawn.at(-1) < until, `${introduction}: the picture shows ${drawn.at(-1)} s, the line lasts from ${at} to ${until}`);
    }
  }
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const ridge = import('../../js/voidbound/ridge-lids.mjs');

const mean = values => values.reduce((a,b) => a+b)/values.length;

// The lashes of each shut eye, from the inner to the outer corner.
for (const [index,eye] of ['far','near'].entries()) {
  test(`the lashes of the shut ${eye} eye are no comb`, async () => {
    const { lashesOf } = await ridge;
    const lashes = lashesOf(index).toSorted((a,b) => a.across-b.across);
    const length = ({ tip:[x,y] }) => Math.hypot(x,y);

    const gaps = lashes.slice(1).map(({ across },i) => across-lashes[i].across).toSorted((a,b) => a-b);
    assert.ok(gaps.at(-1) > 2.3*gaps[gaps.length>>1],'the roots stand evenly');

    const crossing = lashes.filter((lash,i) => lashes[i+1] && Math.sign(lashes[i+1].tip[0]-lash.tip[0]) !== Math.sign(lashes.at(-1).tip[0]));
    assert.ok(crossing.length > lashes.length/5,'all lashes fan out alike');

    const inner = lashes.filter(({ across }) => across < .3).map(length), outer = lashes.filter(({ across }) => across > .5).map(length);
    assert.ok(mean(outer) > 1.6*mean(inner),`outer lashes are ${mean(outer)} px long, inner ones ${mean(inner)}`);
    assert.ok(Math.max(...outer) > 1.4*Math.min(...outer),'all outer lashes are as long');
    for (const { tip } of lashes) assert.ok(tip[1] > 0,'a lash of a shut eye points up');
  });
}

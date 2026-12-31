import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rippleAt} from '../js/film-garden-places.mjs';
import {strokeAt,imprint,pressedBed} from '../js/film-garden-pressure.mjs';

test('each pass compresses the garden bed under the palm and clears it on the return',()=>{
  for(const [from,to] of rippleAt.strokes){
    const half=strokeAt(rippleAt.strokes,(from+to)/2);
    assert.ok(Math.abs(half.on)<1e-10);
    assert.equal(half.lift,0);
    const palm={centre:[.24,-.15],level:1,pressure:half.press};
    assert.ok(imprint(1,...palm.centre,palm)<.99);
    assert.equal(imprint(1,1,1,palm),1);
    assert.ok(imprint(1,.64,-.15,palm)>1);
    // Already compressed sand cannot rise through the palm.
    assert.equal(imprint(.8,...palm.centre,palm),.8);
    const returning=strokeAt(rippleAt.strokes,to+.45);
    assert.ok(returning.lift>.09);
    assert.equal(imprint(1,...palm.centre,{...palm,pressure:returning.press}),1);
    assert.deepEqual(strokeAt(rippleAt.strokes,(from+to)/2),half);
  }
});

test('a ridge pushed up by one hand cannot lift sand through the other hand',()=>{
  const left={centre:[0,0],level:1,pressure:1};
  const right={...left,centre:[.42,0]};
  const rim=imprint(1,.39,0,left);
  assert.ok(rim>1);
  assert.equal(pressedBed(1,.39,0,left,right),imprint(1,.39,0,right));
  assert.equal(pressedBed(1,.39,0,right,left),imprint(1,.39,0,right));
  assert.equal(pressedBed(1,-.39,0,left,right),rim);
});

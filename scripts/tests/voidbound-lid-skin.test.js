const { test } = require('node:test');
const assert = require('node:assert/strict');

const skin = import('../../js/voidbound/ridge-lid-skin.mjs');
const traced = import('../../js/voidbound/young-sophia-eyes.mjs');

// A picture in place of the painting. `paint` gives the colour of a place.
const origin = [790,190];
function portrait(paint) {
  const width = 330, height = 270, data = new Uint8ClampedArray(width*height*4);
  for (let i = 0; i < width*height; i++) data.set([...paint(origin[0]+i%width,origin[1]+Math.floor(i/width)),255],4*i);
  return { data,width,height };
}
const pixelOf = ({ data,width },x,y) => 4*((y-origin[1])*width+x-origin[0]);

test('an open eye is the painted one, whatever the painting shows', async () => {
  const { splitEyes } = await skin;
  let seed = 7;
  const noise = () => { seed = (seed*48271)%2147483647; return seed%256; };
  const picture = portrait(() => [noise(),noise(),noise()]);
  for (const eye of splitEyes(picture,origin)) for (let i = 0; i < eye.width*eye.height; i++) {
    const at = pixelOf(picture,eye.x+i%eye.width,eye.y+Math.floor(i/eye.width)), cover = eye.front[4*i+3]/255;
    for (let k = 0; k < 3; k++) {
      const both = cover*eye.front[4*i+k]+(1-cover)*eye.skin[4*i+k];
      assert.ok(Math.abs(both-picture.data[at+k]) < 1.5,`eye at ${eye.x}: pixel ${i} shows ${both}, not ${picture.data[at+k]}`);
    }
  }
});

test('nothing of the open eye shines through the skin that covers it', async () => {
  const { splitEyes } = await skin;
  // Two girls with the same skin. Only the middle of the eyes differs.
  const irises = [[841,250],[995,258]];
  const girl = iris => portrait((x,y) =>
    irises.some(([u,v]) => Math.hypot(x-u,y-v) < 9) ? iris : [120+x%3,100,105]);
  const [dark,light] = [[5,5,5],[250,250,250]].map(iris => splitEyes(girl(iris),origin));
  dark.forEach(({ skin:covered },i) => assert.deepEqual(covered,light[i].skin));
});

test('a shut lid is round: the sky lights its crest, less so towards the corners', async () => {
  const { splitEyes } = await skin, { eyes,heightAt } = await traced;
  // Even skin around both eyes, in the tone that the lids have where they meet.
  splitEyes(portrait(() => [120,105,112]),origin).forEach(({ x:x0,y:y0,width,skin:covered },i) => {
    const { inner,outer,fold,lower } = eyes[i];
    // How much lighter the lid is on its crest than between its border and the
    // lash line, at a place from the inner (0) to the outer corner (1).
    const crest = across => {
      const x = Math.round(inner[0]+across*(outer[0]-inner[0])), low = heightAt(lower,x)-1.5, high = heightAt(fold,x);
      const light = up => {
        const at = 4*((Math.round(low+up*(high-low))-y0)*width+x-x0);
        return covered[at]+covered[at+1]+covered[at+2];
      };
      return 2*light(.6)/(light(.95)+light(.25))-1;
    };
    assert.ok(crest(.5) > .06,`the lid at ${x0} is flat: ${crest(.5)}`);
    for (const corner of [.1,.9]) assert.ok(crest(corner) < .4*crest(.5),`the light at ${x0} does not fade towards ${corner}: ${crest(corner)}`);
  });
});

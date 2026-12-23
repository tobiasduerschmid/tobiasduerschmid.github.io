const { test } = require('node:test');
const assert = require('node:assert/strict');

const teeth = import('../../js/voidbound/ridge-teeth.mjs');
const face = import('../../js/voidbound/young-sophia.mjs');

const origin = [790,190];
// A picture in place of the painting. `paint` gives the brightness of a place.
function portrait(paint) {
  const width = 330, height = 270, data = new Uint8ClampedArray(width*height*4);
  for (let i = 0; i < width*height; i++) {
    const light = paint(origin[0]+i%width+.5,origin[1]+Math.floor(i/width)+.5);
    data.set([light,light,light,255],4*i);
  }
  return { data,width,height };
}
async function lipsAt() {
  const { mouth } = await face;
  return x => mouth.reduce((a,b) => Math.abs(b[0]-x) < Math.abs(a[0]-x) ? b : a).slice(1);
}
const lightAt = ({ x:x0,y:y0,width,pixels }) => (x,y) => pixels[4*((Math.floor(y)-y0)*width+Math.floor(x)-x0)];

test('teeth in full light are the painted ones', async () => {
  const { bareTeeth } = await teeth, lips = await lipsAt();
  const paint = (x,y) => 40+(Math.floor(x)*37+Math.floor(y)*61)%180, bare = lightAt(bareTeeth(portrait(paint),origin));
  for (let x = 840.5; x < 905; x++) {
    const [lip,sill] = lips(x);
    for (let y = Math.ceil(lip)+12.5; y < sill; y++) assert.equal(bare(x,y),paint(x,y),`at ${x}, ${y}`);
  }
});

test('the shadow of the lip is lifted, and the lines between teeth fade towards the gum', async () => {
  const { bareTeeth } = await teeth, lips = await lipsAt();
  // Even teeth with a dark line every 20 px, in a shadow 8 px deep.
  const line = x => Math.abs((x-856)%20) < 1.5 ? .4 : 1;
  const paint = (x,y) => { const below = y-lips(x)[0]; return 180*line(x)*Math.min(1,Math.max(.2,below/8)); };
  const bare = lightAt(bareTeeth(portrait(paint),origin));
  const row = above => {
    const values = [];
    for (let x = 846.5; x < 888; x++) values.push(bare(x,lips(x)[0]-above));
    return { darkest:Math.min(...values), lightest:Math.max(...values) };
  };
  const [near,far] = [row(-4),row(6)];
  assert.ok(near.lightest > 160,'the tooth stays in the shadow: '+near.lightest);
  assert.ok(far.lightest > 130,'the crown ends at the lip: '+far.lightest);
  assert.ok(far.darkest/far.lightest > near.darkest/near.lightest+.1,'the line grows darker towards the gum');
});

test('a tooth beside the corner of the mouth stays a whole tooth where a smile bares it', async () => {
  const { bareTeeth } = await teeth, lips = await lipsAt();
  // Her fourth tooth as it was painted: half as bright on the side of the corner.
  const paint = x => x < 908 ? 70 : 72-3.2*Math.max(0,Math.min(10,x-911));
  const bare = lightAt(bareTeeth(portrait(paint),origin));
  const crown = x => bare(x,lips(x)[0]-5);
  assert.ok(crown(919.5) > .72*crown(912.5),`it fades from ${crown(912.5)} to ${crown(919.5)}`);
});

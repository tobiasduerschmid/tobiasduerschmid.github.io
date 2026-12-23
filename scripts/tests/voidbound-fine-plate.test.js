const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '../..');
const load = () => import('../../js/voidbound/fine-plate.mjs');

// Width and height as an extended WebP file declares them, each less one.
function sizeOf(file) {
  const bytes = readFileSync(resolve(root, 'assets/voidbound', file));
  assert.equal(bytes.toString('latin1', 12, 16), 'VP8X', file + ' carries a colour profile');
  return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
}

test('the large edition of the bridge is exactly twice the small one', async () => {
  const { finePlate } = await load();
  const [width, height] = sizeOf('bridge.webp');
  assert.deepEqual(sizeOf(finePlate + '.webp'), [2 * width, 2 * height]);
});

test('only a wide film on a capable device fetches the large edition', async () => {
  const { needsFinePlate } = await load();
  const desk = { texture: 4096, constrained: false };
  assert.equal(needsFinePlate(desk, 3456), true);
  assert.equal(needsFinePlate(desk, 1440), false);
  assert.equal(needsFinePlate({ texture: 2048, constrained: true }, 1920), false);
  // A graphics card that would shrink the picture gains nothing from it.
  assert.equal(needsFinePlate({ texture: 2048, constrained: false }, 3456), false);
});

test('an exchange within a shot fades from the small edition to the large one', async () => {
  const { plateFade } = await load();
  const fade = plateFade();
  assert.equal(fade.share(0), 1, 'a picture that was there before the shot is shown at once');

  fade.begin(1000);
  let shown = fade.share(1000);
  assert.equal(shown, 0);
  for (let now = 1050; shown < 1; now += 50) {
    const next = fade.share(now);
    assert.ok(next > shown && next - shown < .12, 'no visible step');
    assert.ok(now < 5000, 'the exchange ends');
    shown = next;
  }
  assert.equal(fade.share(9000), 1, 'and stays complete');
});

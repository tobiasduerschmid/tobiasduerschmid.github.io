// No ear, no sash and no collar cuts through the wings, the arms or the body it belongs to: node --test tools/overlaps.test.mjs
// One being of each kind goes through its strokes, feelings, bearings of the head and gestures (lab/overlaps.mjs); the places of its corners come from the film's own shader.
// This takes a graphics card, so it needs a picture server (tools/pictures.mjs): PICTURES=4774 names its port. Without one the test is skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const server = 'http://127.0.0.1:' + (process.env.PICTURES ?? 4774);
const there = await fetch(server + '/').then(() => true, () => false);
const kinds = ['who=grown&kind=none', 'who=child&kind=none', 'who=grown&kind=architects', 'who=child&kind=architects', 'who=grown&kind=listeners', 'who=child&kind=listeners', 'who=grown&kind=skeptics', 'who=child&kind=skeptics', 'who=grown&kind=architects&window', 'who=grown&kind=skeptics&window'];
const most = .003;      // half a wing span is 1

for (const kind of kinds) test('Nothing of one being cuts through itself: ' + kind, { skip:!there && 'no picture server at ' + server, timeout:180000 }, async () => {
  const query = new URLSearchParams({ page:'/lab/overlaps.html?' + kind + (process.env.FULL ? '&full' : ''), at:0, w:320, out:join(tmpdir(), 'overlaps.jpg') });
  const { said = [], failed } = await (await fetch(server + '/still?' + query)).json(), line = said.find(text => text.startsWith('OVERLAPS '));
  assert.ok(line, failed ?? said.join('\n'));
  const { tried, found } = JSON.parse(line.slice(9));
  assert.ok(tried > 300, 'only ' + tried + ' poses were tried');
  const deep = Object.entries(found).filter(([, { depth }]) => depth > most);
  assert.deepEqual(deep, []);
});

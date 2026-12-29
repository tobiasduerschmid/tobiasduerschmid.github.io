const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');

const root = join(__dirname,'../../../assets/voidbound/other-astronomers/models');
const read = name => readFileSync(join(root,name));

// Exercise the same packed files as the worker, without a web server.
async function loadHull(detail) {
  if (detail==='compact') {
    const { decodeCompactModel } = await import('../../../js/voidbound/wanderer-compact.mjs');
    return decodeCompactModel(read('ship-bridge-small.bin'));
  }
  const { decodeFlightModel } = await import('../../../js/voidbound/wanderer-flight-model.mjs');
  const berth = gunzipSync(read('ship-berth.bin'));
  return decodeFlightModel(gunzipSync(read('ship-bridge.bin')),
    new Float32Array(berth.buffer,berth.byteOffset,berth.byteLength/4));
}

module.exports = { loadHull };

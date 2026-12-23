const { test } = require('node:test');
const assert = require('node:assert/strict');

// A server whose answers are given in order: a status, 'cut' for half a file or
// 'silent' for one that stops sending. The last one is repeated.
function server(t, ...answers) {
  const asked = [];
  t.mock.method(globalThis,'fetch',async (url, { signal } = {}) => {
    asked.push(url);
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer !== 'cut' && answer !== 'silent') return new Response('whole',{ status:answer });
    return new Response(new ReadableStream({
      start(body) {
        body.enqueue(new TextEncoder().encode('ha'));
        if (answer === 'cut') body.error(new TypeError('connection lost'));
        signal?.addEventListener('abort',() => body.error(signal.reason));
      },
    }));
  });
  return asked;
}

// Time passes at once wherever the code waits for it.
async function settle(t, promise) {
  let done = false;
  promise.then(() => { done = true; },() => { done = true; });
  while (!done) {
    await new Promise(resolve => setImmediate(resolve));
    t.mock.timers.tick(1000);
  }
  return promise;
}

for (const failure of [404,503,'cut','silent']) {
  test(`a picture that fails once (${failure}) is asked for again`, async t => {
    t.mock.timers.enable({ apis:['setTimeout'] });
    const asked = server(t,failure,200);
    const { download } = await import('../../js/voidbound/picture-files.mjs');
    assert.equal(await (await settle(t,download('yard'))).text(),'whole');
    assert.equal(asked.length,2);
  });
}

test('a picture that is missing for good is given up', async t => {
  t.mock.timers.enable({ apis:['setTimeout'] });
  server(t,404);
  const { download } = await import('../../js/voidbound/picture-files.mjs');
  await assert.rejects(settle(t,download('yard')));
});

test('a picture that arrives slowly but steadily is never given up', async t => {
  t.mock.timers.enable({ apis:['setTimeout'] });
  let sent = 0;
  t.mock.method(globalThis,'fetch',async (url, { signal } = {}) => new Response(new ReadableStream({
    start(body) {
      signal?.addEventListener('abort',() => body.error(signal.reason));
      const more = () => {
        if (signal?.aborted) return;
        body.enqueue(new Uint8Array(1));
        if (++sent === 60) body.close();
        else setTimeout(more,2000);
      };
      more();
    },
  })));
  const { download } = await import('../../js/voidbound/picture-files.mjs');
  assert.equal((await settle(t,download('yard'))).size,60);
});

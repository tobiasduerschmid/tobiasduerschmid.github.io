const { test, expect } = require('@playwright/test');

const speech = '/assets/voidbound/speech/air-limit.mp3';
const film = '/assets/voidbound/film/opening-voices.m4a';
const range = 'bytes=128-143';

for (const [path, validator] of [[film, 'etag'], [speech, 'last-modified']]) {
  test(`a cached Stargazer seek with a matching ${validator} returns the requested audio bytes`, async ({ request }) => {
    const original = await request.get(path);
    const bytes = await original.body();
    const cached = original.headers()[validator];
    expect(cached).toBeTruthy();
    const seek = await request.get(path, { headers: { Range: range, 'If-Range': cached } });

    expect(seek.status()).toBe(206);
    expect(seek.headers()['content-range']).toBe(`bytes 128-143/${bytes.length}`);
    expect(await seek.body()).toEqual(bytes.subarray(128, 144));
  });
}

test('a stale Stargazer seek replaces the entire cached recording', async ({ request }) => {
  const original = await request.get(speech);
  const seek = await request.get(speech, { headers: { Range: range, 'If-Range': '"old-recording"' } });

  expect(seek.status()).toBe(200);
  expect(seek.headers()['content-range']).toBeUndefined();
  expect(await seek.body()).toEqual(await original.body());
});

for (const path of [speech, '/assets/voidbound/film/crew-sophia-console-floor.webp']) {
  test(`ordinary byte ranges still work for ${path}`, async ({ request }) => {
    const original = await request.get(path);
    const partial = await request.get(path, { headers: { Range: range } });

    expect(partial.status()).toBe(206);
    expect(await partial.body()).toEqual((await original.body()).subarray(128, 144));
  });
}

test('ordinary cache revalidation still takes precedence over an audio seek', async ({ request }) => {
  const { etag } = (await request.head(speech)).headers();
  const response = await request.get(speech, {
    headers: { Range: range, 'If-Range': etag, 'If-None-Match': etag },
  });
  expect(response.status()).toBe(304);
});

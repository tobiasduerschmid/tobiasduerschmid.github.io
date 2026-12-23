const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require.resolve('../../js/narration-preferences.js'), 'utf8');
const key = 'sebook-narration-preferences';
const encode = value => encodeURIComponent(JSON.stringify(value));
const expected = (captions, speed, finalCheckOnly = false) => ({
  captions, speed, finalCheckOnly, captionSize: 1, landscape: true,
  predictions: true, motion: null, volume: 1, muted: false,
});

// The browser's cookie boundary: real preference code, with an external
// cookie jar that can deny storage or change while this page is inactive.
function preferencePage(saved = null, blocked = '', protocol = 'https:') {
  let cookie = saved;
  const writes = [];
  const window = Object.assign(new EventTarget(), { cookieStore: new EventTarget() });
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  Object.defineProperty(document, 'cookie', {
    get() {
      if (blocked === 'throws') throw new Error('Storage blocked');
      return `unrelated=kept${cookie === null ? '' : `; ${key}=${cookie}`}`;
    },
    set(value) {
      writes.push(value);
      if (blocked === 'throws') throw new Error('Storage blocked');
      if (!blocked) cookie = value.split(';')[0].slice(key.length + 1);
    },
  });
  const context = vm.createContext({ window, document, location: { protocol } });
  vm.runInContext(source, context);
  const observed = [];
  const preferences = window.NarrationPreferences;
  preferences.subscribe(value => observed.push(JSON.parse(JSON.stringify(value))));
  return {
    preferences, writes, observed, window, document,
    get current() { return observed.at(-1); },
    get stored() { return cookie; },
    replaceCookie(value) { cookie = value; },
    loadAgain() { vm.runInContext(source, context); },
  };
}

test('missing or malformed cookies default to captions on and 1x without writing', () => {
  for (const cookie of [null, '', '%', 'not-json', encode(null), encode([]), encode({ captions: 'false', speed: 99 })]) {
    const page = preferencePage(cookie);
    assert.deepEqual(page.current, expected(true, 1));
    assert.equal(page.stored, cookie);
    assert.equal(page.writes.length, 0);
  }
  assert.deepEqual(preferencePage(encode({ captions: false, speed: -1 })).current, expected(false, 1));
  assert.deepEqual(preferencePage(encode({ captions: null, speed: 2 })).current, expected(true, 2));
});

test('each supported speed survives reload and changing one field preserves the other', () => {
  const page = preferencePage();
  assert.equal(page.preferences.set({ finalCheckOnly: true }), true);
  assert.equal(page.preferences.set({ captions: false }), true);
  for (const speed of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
    assert.equal(page.preferences.set({ speed }), true);
    assert.deepEqual(preferencePage(page.stored).current, expected(false, speed, true));
  }
  page.preferences.set({ captions: true });
  assert.deepEqual(preferencePage(page.stored).current, expected(true, 2, true));
  assert.match(page.writes.at(-1), /; Max-Age=31536000; Path=\/; SameSite=Lax; Secure$/);
  const http = preferencePage(null, '', 'http:');
  http.preferences.set({ speed: 2 });
  assert.doesNotMatch(http.writes[0], /; Secure/);
});

test('saving captions leaves each player’s speed default intact until a speed is chosen', () => {
  const page = preferencePage();
  page.preferences.set({captions:false});
  const next = preferencePage(page.stored);
  let dialogue;
  next.preferences.subscribe(value => { dialogue = value.speed; }, {defaultSpeed:1.25});
  assert.equal(next.current.speed, 1);
  assert.equal(dialogue, 1.25);
  next.preferences.set({speed:1});
  assert.equal(dialogue, 1);
});

test('a 1x speed from a cookie saved before speeds could stay unset is that old default, not a choice', () => {
  // Every save used to write the speed, chosen or not.
  const old = { captions: false, speed: 1, finalCheckOnly: false, volume: 1, muted: true };
  const dialogueSpeed = cookie => {
    let speed;
    preferencePage(cookie).preferences.subscribe(value => { speed = value.speed; }, { defaultSpeed: 1.25 });
    return speed;
  };
  assert.equal(dialogueSpeed(encode(old)), 1.25);
  assert.equal(dialogueSpeed(encode({ ...old, speed: 1.5 })), 1.5, 'any other old speed was chosen');
  const page = preferencePage(encode(old));
  assert.deepEqual(page.current, { ...expected(false, 1), muted: true }, 'the rest of the old cookie still applies');
  page.preferences.set({ speed: 1 });
  assert.equal(dialogueSpeed(page.stored), 1, 'a 1x chosen now is kept');
  page.preferences.set({ captions: true });
  assert.equal(dialogueSpeed(page.stored), 1, 'and survives saving another preference');
});

test('a settings page can show that no speed is chosen, and clearing a choice restores each default', () => {
  const page = preferencePage();
  const chosen = [];
  page.preferences.subscribe(value => chosen.push(value.speed), { defaultSpeed: null });
  assert.deepEqual(chosen, [null]);
  page.preferences.set({ speed: 1 });
  page.preferences.set({ speed: undefined });
  assert.deepEqual(chosen, [null, 1, null]);
  assert.equal(JSON.parse(decodeURIComponent(page.stored)).speed, undefined, 'the saved cookie holds no speed');
  assert.equal(page.current.speed, 1, 'a player without a default of its own plays at 1x');
});

test('subscribers share changes, including when the script is included by multiple players', () => {
  const page = preferencePage();
  const second = [];
  const unsubscribe = page.preferences.subscribe(value => second.push(value.speed));
  page.loadAgain();
  assert.equal(page.window.NarrationPreferences, page.preferences);
  page.preferences.set({ speed: 1.5 });
  assert.equal(page.current.speed, 1.5);
  assert.deepEqual(second, [1, 1.5]);
  unsubscribe();
  page.preferences.set({ speed: 2 });
  assert.deepEqual(second, [1, 1.5]);
});

for (const blocked of ['throws', 'ignores writes']) {
  test(`${blocked}: blocked cookies keep this page's choices usable and report a failed save`, () => {
    const page = preferencePage(null, blocked);
    assert.equal(page.preferences.set({ captions: false }), false);
    assert.equal(page.preferences.set({ speed: 1.5 }), false);
    page.window.dispatchEvent(new Event('focus'));
    assert.deepEqual(page.current, expected(false, 1.5));
    assert.equal(page.stored, null);
  });
}

test('returning to a tab or history page picks up changes and deletion', () => {
  const page = preferencePage();
  for (const [target, event] of [[page.window, 'focus'], [page.window, 'pageshow'], [page.document, 'visibilitychange'], [page.window.cookieStore, 'change']]) {
    page.replaceCookie(encode({ captions: false, speed: 2 }));
    target.dispatchEvent(new Event(event));
    assert.deepEqual(page.current, expected(false, 2));
    page.replaceCookie(null);
    target.dispatchEvent(new Event(event));
    assert.deepEqual(page.current, expected(true, 1));
  }
  assert.equal(page.writes.length, 0);
});

test('a new choice merges with the latest cookie, preserving another tab’s changed field', () => {
  const page = preferencePage();
  page.replaceCookie(encode({ captions: false, speed: 1 }));
  page.preferences.set({ speed: 0.5 });
  assert.deepEqual(preferencePage(page.stored).current, expected(false, 0.5));
});

test('only an explicit boolean enables skipping segment checks; turning it off persists', () => {
  for (const value of [undefined, null, 'true', 1, false]) {
    assert.deepEqual(preferencePage(encode({ finalCheckOnly: value })).current, expected(true, 1));
  }
  const page = preferencePage(encode({ captions: false, speed: 1.5, finalCheckOnly: true }));
  assert.deepEqual(page.current, expected(false, 1.5, true));
  assert.equal(page.preferences.set({ finalCheckOnly: false }), true);
  assert.deepEqual(preferencePage(page.stored).current, expected(false, 1.5));
});

test('every playback and display choice persists independently across pages', () => {
  const page = preferencePage();
  const choices = { ...expected(false, 1.5, true), captionSize: 2, landscape: false,
    predictions: false, motion: false, volume: 0.35, muted: true };
  for (const [key, value] of Object.entries(choices)) page.preferences.set({ [key]: value });
  assert.deepEqual(preferencePage(page.stored).current, choices);
  page.preferences.set({ captionSize: 1.25 });
  assert.deepEqual(preferencePage(page.stored).current, { ...choices, captionSize: 1.25 });
  page.preferences.set({ motion: null, muted: false });
  assert.deepEqual(preferencePage(page.stored).current, { ...choices, captionSize: 1.25, motion: null, muted: false });
});

test('invalid settings use safe defaults; volume and caption sizes accept their supported boundaries', () => {
  const invalid = { captionSize: 99, landscape: 'false', predictions: 0, motion: 'on', volume: -0.01, muted: 'true' };
  assert.deepEqual(preferencePage(encode(invalid)).current, expected(true, 1));
  for (const volume of [0, 0.01, 0.35, 1]) {
    assert.equal(preferencePage(encode({ volume })).current.volume, volume);
  }
  for (const volume of [1.01, null, '0.5']) {
    assert.equal(preferencePage(encode({ volume })).current.volume, 1);
  }
  for (const captionSize of [1, 1.25, 1.5, 2]) {
    assert.equal(preferencePage(encode({ captionSize })).current.captionSize, captionSize);
  }
});

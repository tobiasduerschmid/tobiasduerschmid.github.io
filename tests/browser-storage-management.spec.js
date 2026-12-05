// @ts-check
const { test, expect } = require('@playwright/test');

const SNAPSHOT_DATABASE = 'sebook-tutorial-vm-snapshots';
const VM_CACHE = 'vm-assets-v2';

async function seedBrowserStorage(page) {
  await page.evaluate(async ({ databaseName, cacheName }) => {
    document.cookie = 'storage-delete-test=present; path=/; SameSite=Lax';
    localStorage.setItem('storage-delete-test', 'present');
    sessionStorage.setItem('storage-delete-test', 'present');

    const cache = await caches.open(cacheName);
    await cache.put('/storage-delete-test', new Response('cached'));

    await new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction('snapshots', 'readwrite');
        transaction.objectStore('snapshots').put({ state: 'saved' }, 'storage-delete-test');
        transaction.oncomplete = () => {
          database.close();
          resolve(undefined);
        };
        transaction.onerror = () => reject(transaction.error);
      };
    });
  }, { databaseName: SNAPSHOT_DATABASE, cacheName: VM_CACHE });
}

test('Delete everything removes synchronous and asynchronous site storage', async ({ page }) => {
  await page.goto('/cookies/');
  await seedBrowserStorage(page);
  await page.evaluate(async () => {
    const { createCredentialVault } = await import('/js/architecture-studio/assistant-credentials.mjs');
    await createCredentialVault().remember('openai', 'test-only', 'a long unique test passphrase');
  });

  await page.locator('#cookies-delete-all').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete data' }).click();
  await expect(page.locator('#cookies-toast')).toHaveText('All site storage deleted');

  const remaining = await page.evaluate(async ({ databaseName, cacheName }) => ({
    cookie: document.cookie,
    local: localStorage.getItem('storage-delete-test'),
    session: sessionStorage.getItem('storage-delete-test'),
    cache: (await caches.keys()).includes(cacheName),
    database: (await indexedDB.databases()).some(database => database.name === databaseName),
    credentialStore: (await indexedDB.databases()).some(database => database.name === 'architecture-studio-credentials'),
  }), { databaseName: SNAPSHOT_DATABASE, cacheName: VM_CACHE });

  expect(remaining.cookie).not.toContain('storage-delete-test=');
  expect(remaining.local).toBeNull();
  expect(remaining.session).toBeNull();
  expect(remaining.cache).toBe(false);
  expect(remaining.database).toBe(false);
  expect(remaining.credentialStore).toBe(false);
});

test('saved Studio keys require the passphrase after a reload and can be deleted separately', async ({ page }) => {
  await page.goto('/cookies/');
  await page.evaluate(async () => {
    const { createCredentialVault } = await import('/js/architecture-studio/assistant-credentials.mjs');
    const vault = createCredentialVault();
    await vault.remember('openai', 'openai-test-only', 'a long unique test passphrase');
    await vault.remember('anthropic', 'anthropic-test-only', 'another long test passphrase');
  });
  await page.reload();
  const result = await page.evaluate(async () => {
    const { createCredentialVault } = await import('/js/architecture-studio/assistant-credentials.mjs');
    const vault = createCredentialVault();
    const rejected = await vault.unlock('openai', 'another long test passphrase').then(() => false, () => true);
    const recovered = await vault.unlock('openai', 'a long unique test passphrase');
    await vault.forget('openai');
    return { rejected, recovered, removed: !await vault.hasSaved('openai'), other: await vault.hasSaved('anthropic') };
  });
  expect(result).toEqual({ rejected: true, recovered: 'openai-test-only', removed: true, other: true });
  await page.getByRole('button', { name: 'Delete saved Architecture Studio keys' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete data' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved Architecture Studio keys deleted' })).toBeVisible();
  expect(await page.evaluate(async () => (await indexedDB.databases()).some(db => db.name === 'architecture-studio-credentials'))).toBe(false);
});

test('remembering a provider key writes neither plaintext credentials nor reusable cryptographic keys', async ({ page }) => {
  await page.goto('/cookies/');
  const stored = await page.evaluate(async () => {
    const { createCredentialVault, CREDENTIAL_DATABASE } = await import('/js/architecture-studio/assistant-credentials.mjs');
    await createCredentialVault().remember('openai', 'plaintext-credential-test', 'a unique test-only passphrase');
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open(CREDENTIAL_DATABASE);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const records = await Promise.all(Array.from(db.objectStoreNames, name => new Promise((resolve, reject) => {
      const read = db.transaction(name).objectStore(name).getAll();
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    })));
    db.close();
    return JSON.stringify([document.cookie, localStorage, sessionStorage, records], (_key, value) => {
      if (value instanceof CryptoKey) return 'stored CryptoKey';
      if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return new TextDecoder().decode(value);
      return value;
    });
  });
  expect(stored).not.toContain('plaintext-credential-test');
  expect(stored).not.toContain('a unique test-only passphrase');
  expect(stored).not.toContain('stored CryptoKey');
});

test('forgetting a key while it is being encrypted leaves it forgotten', async ({ page }) => {
  await page.goto('/cookies/');
  const remains = await page.evaluate(async () => {
    const { createCredentialVault } = await import('/js/architecture-studio/assistant-credentials.mjs');
    const vault = createCredentialVault();
    const saving = vault.remember('openai', 'temporary-key', 'a unique test-only passphrase');
    const forgetting = vault.forget('openai');
    await Promise.all([saving, forgetting]);
    return vault.hasSaved('openai');
  });
  expect(remains).toBe(false);
});

test('tutorial state deletion includes debugger exception breakpoints', async ({ page }) => {
  await page.goto('/cookies/');
  await page.evaluate(() => {
    localStorage.setItem('tutorial-debug-excbps-python', '["ValueError"]');
  });

  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.locator('#tutorial-dynamic-body')).toContainText('tutorial-debug-excbps-python');
  await page.getByRole('button', { name: 'Delete all tutorial state' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete data' }).click();

  await expect.poll(() => page.evaluate(() => localStorage.getItem('tutorial-debug-excbps-python'))).toBeNull();
});

test('site privacy disclosures identify the StackBlitz WebContainer boundary', async ({ page }) => {
  await page.goto('/');
  const notice = page.locator('.cookie-notice');
  await expect(notice).toContainText('StackBlitz processes workspace files and commands');
  await expect(notice.getByRole('link', { name: /learn how data is handled/i }))
    .toHaveAttribute('href', /\/cookies\/$/);

  await page.goto('/cookies/');
  await expect(page.getByRole('heading', { name: 'Your Browser Storage' })).toBeVisible();
  await expect(page.getByText(/third-party processing boundary/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'StackBlitz privacy policy' }))
    .toHaveAttribute('href', 'https://stackblitz.com/privacy-policy');
});

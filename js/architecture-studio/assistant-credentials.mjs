// Each provider has one encrypted record. The passphrase, derived key and plaintext
// provider key never enter a storage transaction or the Architecture Studio project.
export const CREDENTIAL_DATABASE = 'architecture-studio-credentials';
const storeName = 'providers';
const formatVersion = 1;
const utf8 = new TextEncoder();
let pendingMutation = Promise.resolve();

/** Order encryption, replacement and deletion, including deletion from another tab's storage inventory. */
export function withCredentialStoreLock(operation) {
  if (globalThis.navigator?.locks) return navigator.locks.request(CREDENTIAL_DATABASE, operation);
  const result = pendingMutation.then(operation);
  pendingMutation = result.catch(() => {});
  return result;
}

function requireProvider(provider) {
  if (!['openai', 'anthropic', 'openrouter'].includes(provider)) throw new Error('Choose a supported provider.');
}

async function deriveKey(passphrase, salt) {
  const bytes = utf8.encode(passphrase);
  try {
    const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    );
  } finally { bytes.fill(0); }
}

function cipher(provider, iv) {
  return { name: 'AES-GCM', iv, additionalData: utf8.encode(CREDENTIAL_DATABASE + '/v1/' + provider) };
}

function openDatabase() {
  if (!globalThis.indexedDB || !globalThis.crypto?.subtle) {
    throw new Error('Encrypted key storage requires IndexedDB and a secure browser connection.');
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CREDENTIAL_DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Encrypted key storage is unavailable in this browser.'));
  });
}

async function inStore(mode, operation) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(new Error('Could not access the saved API key.'));
    });
  } finally { database.close(); }
}

/** Opening a panel never unlocks a saved key. Every decryption needs the user's passphrase. */
export function createCredentialVault() {
  return {
    async remember(provider, apiKey, passphrase) {
      requireProvider(provider);
      if (!globalThis.crypto?.subtle) throw new Error('Open the Studio over HTTPS or localhost to encrypt a key.');
      if (typeof apiKey !== 'string' || !/^[\x21-\x7e]+$/.test(apiKey)) throw new Error('Enter a provider API key without whitespace.');
      if (typeof passphrase !== 'string' || [...passphrase.trim()].length < 16) {
        throw new Error('Use a unique passphrase of at least 16 characters.');
      }
      await withCredentialStoreLock(async () => {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveKey(passphrase, salt);
        const bytes = utf8.encode(apiKey);
        let ciphertext;
        try { ciphertext = await crypto.subtle.encrypt(cipher(provider, iv), key, bytes); }
        finally { bytes.fill(0); }
        await inStore('readwrite', store => store.put({ version: formatVersion, salt, iv, ciphertext }, provider));
      });
    },
    async hasSaved(provider) {
      requireProvider(provider);
      return Boolean(await inStore('readonly', store => store.count(provider)));
    },
    async unlock(provider, passphrase) {
      requireProvider(provider);
      const record = await inStore('readonly', store => store.get(provider));
      if (!record) throw new Error('There is no saved key for this provider.');
      if (record.version !== formatVersion) throw new Error('This saved key format is unsupported.');
      try {
        const key = await deriveKey(passphrase, record.salt);
        const plaintext = new Uint8Array(await crypto.subtle.decrypt(cipher(provider, record.iv), key, record.ciphertext));
        try { return new TextDecoder().decode(plaintext); }
        finally { plaintext.fill(0); }
      } catch { throw new Error('Could not unlock this key. Check the passphrase or save a replacement key.'); }
    },
    async forget(provider) {
      requireProvider(provider);
      await withCredentialStoreLock(() => inStore('readwrite', store => store.delete(provider)));
    },
  };
}

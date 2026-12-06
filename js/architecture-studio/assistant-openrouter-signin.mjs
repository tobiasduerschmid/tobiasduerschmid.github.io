// Only the single-use authorization code crosses tabs. The verifier and the
// resulting API key never leave the Studio tab except in requests to OpenRouter.
const callback = new URL('../../assets/architecture-studio/openrouter/', import.meta.url);
const channelFor = state => new BroadcastChannel('studio-openrouter-' + state);
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const nonce = () => encode(crypto.getRandomValues(new Uint8Array(32)));

function authorize(popup, url, state, signal) {
  const channel = channelFor(state);
  let timeout;
  let abort;
  return new Promise((resolve, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    timeout = setTimeout(() => reject(new Error('Sign-in timed out. Sign in again to continue.')), 10 * 60 * 1000);
    channel.onmessage = ({ data }) => {
      if (data?.state !== state || typeof data.code !== 'string' || !data.code) return;
      channel.postMessage({ received: true });
      resolve(data.code);
    };
    popup.location.replace(url.href);
  }).finally(() => {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
    channel.close();
  });
}

export async function signInWithOpenRouter(view, signal) {
  if (!globalThis.BroadcastChannel || !crypto.subtle) throw new Error('This browser cannot complete secure sign-in. Try a current browser over HTTPS.');
  // Open inside the click, before hashing, then remove the external page’s access to Studio.
  const popup = view.open('about:blank', '_blank');
  if (!popup) throw new Error('Allow pop-ups for this site and try signing in again.');
  try {
    popup.opener = null;
    const verifier = nonce();
    const state = nonce();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    signal.throwIfAborted();
    const url = new URL('https://openrouter.ai/auth');
    url.search = new URLSearchParams({
      callback_url: callback.href, state, code_challenge: encode(new Uint8Array(digest)),
      code_challenge_method: 'S256', key_label: 'Architecture Studio Free', expiration: '1-hour',
    });
    const code = await authorize(popup, url, state, signal);
    signal.throwIfAborted();
    try {
      const response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
        credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
      });
      if (response.ok) {
        const { key } = await response.json();
        if (typeof key === 'string' && /^[\x21-\x7e]+$/.test(key)) return key;
      }
    } catch { signal.throwIfAborted(); }
    throw new Error('OpenRouter could not finish sign-in. Please try again.');
  } finally {
    // A browser may isolate the provider tab. Cancellation relies on shutting
    // down the channel and exchange, never on control of another window.
    try { popup.close(); } catch { /* The caller can close the isolated tab. */ }
  }
}

/** Runs only in the isolated return page. An old or unrelated tab cannot authorize a new session. */
export function returnToStudio(params, status) {
  const state = params.get('state');
  const code = params.get('code');
  if (!code || !/^[a-zA-Z0-9_-]{43}$/.test(state) || !globalThis.BroadcastChannel) return;
  const channel = channelFor(state);
  status.textContent = 'Returning to Architecture Studio…';
  const timeout = setTimeout(() => {
    channel.close();
    status.textContent = 'The original sign-in is no longer available. Close this tab and sign in again from Studio.';
  }, 5000);
  channel.onmessage = ({ data }) => {
    if (!data?.received) return;
    clearTimeout(timeout);
    channel.close();
    status.textContent = 'Return to the original Studio tab to check your connection.';
    window.close();
  };
  channel.postMessage({ state, code });
}

const preference = 'sebook-interview-student-voice';

function readCookie() {
  try {
    const entry = document.cookie.split('; ').find(item => item.startsWith(preference + '='));
    return entry ? decodeURIComponent(entry.slice(preference.length + 1)) : null;
  } catch { return null; }
}

function writeCookie(value) {
  try {
    document.cookie = preference + '=' + encodeURIComponent(value) + '; Path=/; Max-Age=31536000; SameSite=Lax'
      + (location.protocol === 'https:' ? '; Secure' : '');
    return readCookie() === value;
  } catch { return false; }
}

export function bindStudentVoice(select, changed = () => {}) {
  const registered = value => Array.from(select.options).some(option => option.value === value);
  let cookie = readCookie();
  let initial = cookie;
  try {
    const legacy = localStorage.getItem(preference);
    if (registered(legacy)) {
      if (!registered(cookie)) {
        initial = legacy;
        writeCookie(legacy);
        cookie = readCookie();
      }
      if (registered(cookie)) localStorage.removeItem(preference);
    }
  } catch { /* Voice selection also works with browser storage disabled. */ }
  function restore(value) {
    const voice = registered(value) ? value : select.options[0].value;
    if (select.value !== voice) {
      select.value = voice;
      changed(voice);
    }
  }
  restore(initial);
  select.addEventListener('change', () => {
    if (writeCookie(select.value)) {
      try { localStorage.removeItem(preference); } catch { /* Cookie is already saved. */ }
    }
    cookie = readCookie();
    changed(select.value);
  });
  function refresh() {
    const next = readCookie();
    if (next === cookie) return;
    cookie = next;
    restore(next);
  }
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  window.cookieStore?.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

// The settings page has a select of its own; a module that is only imported (also outside a browser) binds none.
for (const select of globalThis.document?.querySelectorAll('[data-default-interview-voice]') ?? []) bindStudentVoice(select);

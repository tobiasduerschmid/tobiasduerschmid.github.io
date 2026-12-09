import { DEFAULT_MODELS } from './assistant-provider.mjs';

const connectionCookie = 'architecture-studio-assistant-connection';
const autoReadCookie = 'architecture-studio-assistant-auto-read';
const voiceCookie = 'architecture-studio-assistant-voice';

function readCookie(name) {
  try {
    const prefix = name + '=';
    const entry = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
    return entry === undefined ? undefined : decodeURIComponent(entry.slice(prefix.length));
  } catch { return undefined; }
}

function writeCookie(name, value) {
  try {
    document.cookie = name + '=' + encodeURIComponent(value) + '; Max-Age=31536000; Path=/; SameSite=Lax'
      + (location.protocol === 'https:' ? '; Secure' : '');
  } catch { /* Current controls remain usable when cookies are blocked. */ }
}

function readJsonCookie(name) {
  try { return JSON.parse(readCookie(name)); }
  catch { return undefined; }
}

function validConnection(value) {
  return value && typeof value.provider === 'string' && Object.hasOwn(DEFAULT_MODELS, value.provider) && typeof value.model === 'string'
    && value.model.length > 0 && value.model.length <= 200 && !/[\u0000-\u001f\u007f]/.test(value.model);
}

export function readAssistantPreferences() {
  const connection = readJsonCookie(connectionCookie);
  const voice = readJsonCookie(voiceCookie);
  const { provider, model } = validConnection(connection) ? connection : { provider: 'openai', model: DEFAULT_MODELS.openai };
  return { provider, model, effort: connection?.effort, autoRead: readCookie(autoReadCookie) === '1', voiceURI: typeof voice === 'string' ? voice : undefined };
}

/** The provider and its model are atomic. Independent voice controls can change in other tabs. */
export function saveAssistantPreferences(changes) {
  if (validConnection(changes)) writeCookie(connectionCookie, JSON.stringify({
    provider: changes.provider, model: changes.model, effort: changes.effort || undefined,
  }));
  if (typeof changes.autoRead === 'boolean') writeCookie(autoReadCookie, changes.autoRead ? '1' : '0');
  if (typeof changes.voiceURI === 'string' && changes.voiceURI.length <= 500) writeCookie(voiceCookie, JSON.stringify(changes.voiceURI));
}

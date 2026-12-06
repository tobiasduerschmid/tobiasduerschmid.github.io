import { effortLabels, effortProfile } from './assistant-effort.mjs';
import { createCredentialVault } from './assistant-credentials.mjs';
import { DEFAULT_MODELS, listProviderModels } from './assistant-provider.mjs';
import { readAssistantPreferences, saveAssistantPreferences } from './assistant-preferences.mjs';

/** Configure the credential in the options dialog. The chat owns its unlocked lifetime. */
export function mountAssistantConnection(dialog, { onProviderChange, onLock, ready }) {
  const form = dialog.querySelector('[data-chat-credentials]');
  const { provider, model, custom, effort, mode, secret, passphrase } = form.elements;
  const find = name => dialog.querySelector('[data-chat-' + name + ']');
  const status = find('key-status');
  const forget = find('forget');
  const connect = find('connect');
  const lockButton = find('lock');
  const vault = createCredentialVault();
  let key = '';
  let generation = 0;
  let formEdits = 0;
  let listRequest;

  const limits = new Map();
  const selectedModel = () => model.value || custom.value.trim();
  const selection = () => ({ provider: provider.value, model: selectedModel(), effort: effort.value });
  function showEffort(chosen = '') {
    const { levels, label } = effortProfile(provider.value, selectedModel());
    const automatic = label ? 'Provider default (' + label + ')' : 'Provider default';
    effort.replaceChildren(new Option(automatic, ''), ...levels.map(value => new Option(effortLabels[value], value)));
    effort.value = levels.includes(chosen) ? chosen : '';
    effort.disabled = !levels.length;
    find('effort-help').textContent = !levels.length
      ? 'No adjustable reasoning level is available for this model in Studio.'
      : 'Higher effort can take longer and cost more. Try Low for quick questions or Medium for design tradeoffs.';
  }
  const rememberSelection = () => saveAssistantPreferences(selection());
  form.addEventListener('input', () => { formEdits++; }, true);
  form.addEventListener('change', () => { formEdits++; }, true);

  function renderFields() {
    const needsKey = !key && mode.value !== 'unlock';
    const needsPass = !key && mode.value !== 'session';
    find('key-field').hidden = !needsKey;
    secret.required = needsKey;
    find('pass-field').hidden = !needsPass;
    passphrase.required = needsPass;
    passphrase.minLength = mode.value === 'save' ? 16 : 0;
    find('custom-field').hidden = model.value !== '';
    find('mode-field').hidden = Boolean(key);
    connect.hidden = Boolean(key);
    lockButton.hidden = !key;
    connect.textContent = mode.value === 'unlock' ? 'Unlock key' : mode.value === 'save' ? 'Encrypt and use key' : 'Use key';
  }

  function setModels(models = [], chosen = model.value, preferredEffort = effort.value) {
    const defaultId = DEFAULT_MODELS[provider.value];
    const suggestions = provider.value === 'openrouter' ? ['z-ai/glm-5.3', 'anthropic/claude-sonnet-4.6', 'openai/gpt-5-mini', 'openai/gpt-4.1-mini']
      : provider.value === 'anthropic' ? ['claude-sonnet-5', 'claude-sonnet-5-5']
      : ['gpt-5.4', 'gpt-5.5', 'gpt-5.6-sol', 'gpt-6.2-sol', 'gpt-6.2-astra'];
    const choices = models.length ? [...models] : [defaultId, ...suggestions].map(id => ({ id, label: id }));
    if (chosen && !choices.some(item => item.id === chosen)) choices.unshift({ id: chosen, label: chosen });
    model.replaceChildren(...choices.map(({ id, label }) => new Option(label, id)), new Option('Enter a custom model ID', ''));
    model.value = chosen;
    showEffort(preferredEffort);
    renderFields();
  }

  async function checkSaved({ focusPassphrase = false } = {}) {
    const current = generation;
    const edits = formEdits;
    forget.hidden = true;
    try {
      const saved = await vault.hasSaved(provider.value);
      if (generation !== current || !dialog.open) return;
      forget.hidden = !saved;
      if (saved && !key && !secret.value && !passphrase.value && edits === formEdits) mode.value = 'unlock';
      renderFields();
      if (focusPassphrase && saved && !key && mode.value === 'unlock' && edits === formEdits) passphrase.focus();
    } catch { /* A tab-only key also works when storage is unavailable. */ }
  }

  async function promptForSavedKey(openPrompt) {
    if (key || dialog.open) return;
    const current = generation;
    try {
      const saved = await vault.hasSaved(provider.value);
      if (saved && !key && !dialog.open && current === generation) openPrompt();
    } catch { /* With no accessible vault, the user can still use a session key. */ }
  }

  // Dismissing configuration clears unfinished secret entry. The unlocked key belongs to
  // the current Studio session and stays available while its chat window is minimized.
  function dismiss() {
    generation++;
    listRequest?.abort();
    secret.value = '';
    passphrase.value = '';
    connect.disabled = false;
  }

  function lock() {
    dismiss();
    key = '';
    status.textContent = '';
    mode.value = 'session';
    renderFields();
    onLock();
  }

  provider.addEventListener('change', () => {
    lock();
    custom.value = '';
    onProviderChange();
    setModels([], DEFAULT_MODELS[provider.value], '');
    rememberSelection();
    void checkSaved();
  });
  model.addEventListener('change', () => { renderFields(); showEffort(); rememberSelection(); });
  custom.addEventListener('input', () => { showEffort(); rememberSelection(); });
  effort.addEventListener('change', rememberSelection);
  mode.addEventListener('change', () => {
    passphrase.value = '';
    if (mode.value === 'unlock') secret.value = '';
    renderFields();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (key || connect.disabled) return;
    const current = ++generation;
    const chosen = provider.value;
    const operation = mode.value;
    let candidate = secret.value.trim();
    const phrase = passphrase.value;
    secret.value = '';
    passphrase.value = '';
    connect.disabled = true;
    status.textContent = '';
    try {
      if (!window.isSecureContext) throw new Error('Open the Studio over HTTPS or localhost to use a key.');
      if (operation === 'unlock') candidate = await vault.unlock(chosen, phrase);
      if (!/^[\x21-\x7e]+$/.test(candidate)) throw new Error('Enter a provider API key without whitespace.');
      if (operation === 'save') await vault.remember(chosen, candidate, phrase);
      if (generation !== current || !dialog.open) return;
      key = candidate;
      if (operation === 'save') forget.hidden = false;
      renderFields();
      status.textContent = 'Key unlocked in this tab. Use Lock key or reload to lock it.';
      ready();
    } catch (error) {
      if (generation === current) status.textContent = error.message;
    } finally {
      if (generation === current) connect.disabled = false;
    }
  });
  lockButton.addEventListener('click', () => {
    lock();
    status.textContent = 'Key locked.';
    void checkSaved();
    mode.focus();
  });
  forget.addEventListener('click', async () => {
    lock();
    const current = generation;
    try {
      await vault.forget(provider.value);
      if (current !== generation) return;
      forget.hidden = true;
      status.textContent = 'Saved key removed from this browser.';
      mode.focus();
    } catch (error) {
      if (current === generation) status.textContent = error.message;
    }
  });
  find('models').addEventListener('click', async () => {
    const apiKey = key || secret.value.trim();
    if (!apiKey) {
      status.textContent = 'Enter or unlock the provider key to list its models.';
      (mode.value === 'unlock' ? passphrase : secret).focus();
      return;
    }
    listRequest?.abort();
    const request = new AbortController();
    listRequest = request;
    const edits = formEdits;
    status.textContent = 'Loading available models…';
    try {
      const models = await listProviderModels({ provider: provider.value, apiKey, signal: request.signal });
      if (request.signal.aborted) return;
      for (const { id, inputLimit } of models) limits.set(provider.value + '/' + id, inputLimit);
      setModels(models);
      status.textContent = models.length ? 'Choose a model that supports text and tool calls.' : 'The provider returned no models. You can enter a custom model ID.';
      if (edits === formEdits) model.focus();
    } catch (error) {
      if (!request.signal.aborted) status.textContent = error.message;
    }
  });
  const remembered = readAssistantPreferences();
  provider.value = remembered.provider;
  setModels([], remembered.model, remembered.effort);
  return {
    lock, checkSaved, dismiss, selection, promptForSavedKey,
    get() {
      if (!key) throw new Error('Enter or unlock a provider key before sending a message.');
      const selected = selection();
      if (!selected.model) throw new Error('Choose a model or enter its API model ID.');
      return { ...selected, apiKey: key, inputLimit: limits.get(selected.provider + '/' + selected.model) };
    },
  };
}

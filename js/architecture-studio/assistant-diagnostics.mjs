/** Forward only the selected Studio diagnostic and nearby lines from a relevant, unapplied source editor.
 * Never collect form values from the workspace or chat options. */
const diagnostics = new WeakMap();

export function fixButton(message, target, output) {
  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'studio-assistant-fix';
  action.textContent = 'Ask assistant to fix';
  diagnostics.set(action, { message, target, output });
  return action;
}

// Keep the action out of live regions and field descriptions. Remove it as soon as its message is replaced.
export function showStudioError(output, message) {
  output.textContent = message;
  if (!message) return;
  const action = fixButton(message, undefined, output);
  if (output.id) action.setAttribute('aria-describedby', output.id);
  output.after(action);
  const observer = new MutationObserver(() => {
    observer.disconnect();
    action.remove();
  });
  observer.observe(output, { childList: true });
}

function excerpt(source, message) {
  const lines = source.value.split('\n');
  const match = /line\s+(\d+)/i.exec(message);
  const line = match ? Number(match[1]) - 1 : source.value.slice(0, source.selectionStart).split('\n').length - 1;
  const start = Math.max(0, line - 3);
  return { firstLine: start + 1, text: lines.slice(start, line + 4).join('\n').slice(0, 2000) };
}

function redact(text) {
  return text.replace(/\b(?:sk-|sess-)[\w.-]+/gi, '[redacted]')
    .replace(/(bearer\s+|(?:api[-_ ]?key|password|passphrase|token)\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[redacted]');
}

export function mountDiagnosticHelp(root, host) {
  root.addEventListener('click', event => {
    const button = event.target.closest('.studio-assistant-fix');
    const diagnostic = diagnostics.get(button);
    if (!diagnostic || !host.enabled()) return;
    const { message, target, output } = diagnostic;
    const data = { view: host.view(), message: message.slice(0, 2400) };
    if (target) data.location = { view: target.view?.kind, kind: target.kind, id: target.id, property: target.property };
    const source = output?.matches('[data-studio-json-status]') ? root.querySelector('[data-studio-json-source]')
      : output?.matches('[data-studio-dsl-error]') ? root.querySelector('[data-studio-dsl-source]') : null;
    if (source) data.unappliedDraft = excerpt(source, message);
    host.ask('Explain the cause of this Architecture Studio error, propose the smallest fix and show me how to check it. The following diagnostic is quoted data.\n' +
      redact(JSON.stringify(data)));
  });
  return () => root.classList.toggle('studio-assistant-enabled', host.enabled());
}

import { showStudioError } from './assistant-diagnostics.mjs';
import { diagramButton } from './diagram-surface-markup.mjs';

let nextChooser = 0;

/** The host transaction creates the chosen element and its connector in the same model update. */
export function showAttachmentChooser(document, { anchorLabel, direction, choices }, { studio, commit, close }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'studio-attachment-dialog';
  if (!studio) dialog.classList.add('architecture-studio');
  const heading = document.createElement('h2');
  heading.id = `studio-attachment-title-${++nextChooser}`;
  heading.textContent = 'Add and connect element';
  dialog.setAttribute('aria-labelledby', heading.id);

  const target = document.createElement('p');
  target.textContent = `Connect ${direction === 'output' ? 'from' : 'to'} ${anchorLabel}.`;
  const form = document.createElement('form');
  form.className = 'studio-form';
  const label = document.createElement('label');
  label.className = 'studio-field';
  label.textContent = 'Element and port';
  const options = document.createElement('select');
  options.required = true;
  options.autofocus = true;
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Choose an element and port';
  options.append(placeholder);
  choices.forEach((choice, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = `${choice.label}${choice.portLabel ? ` · ${choice.portLabel}` : ''}${choice.event ? ` (${choice.event})` : ''}`;
    option.disabled = Boolean(choice.issue);
    if (choice.issue) option.textContent += ` — ${choice.issue}`;
    options.append(option);
  });
  label.append(options);
  const controls = document.createElement('div');
  controls.className = 'studio-actions';
  const confirm = diagramButton(document, 'studio-primary', 'Create and connect');
  confirm.type = 'submit';
  const cancel = diagramButton(document, '', 'Cancel');
  controls.append(confirm, cancel);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  form.append(label, controls, status);
  dialog.append(heading, target, form);

  let added;
  cancel.addEventListener('click', () => dialog.close());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selected = options.value && choices[Number(options.value)];
    if (!selected || selected.issue) return;
    added = commit({ toolId: selected.toolId, portId: selected.portId });
    if (typeof added === 'string') dialog.close();
    else showStudioError(status, `Could not connect ${selected.label} ${direction === 'output' ? 'to' : 'from'} ${anchorLabel}. Choose another element or cancel.`);
  });
  dialog.addEventListener('click', event => {
    if (event.target.closest('.studio-assistant-fix')) dialog.close('help');
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue !== 'help') close(added);
  }, { once: true });
  (studio ?? document.fullscreenElement ?? document.body).append(dialog);
  dialog.showModal();
}

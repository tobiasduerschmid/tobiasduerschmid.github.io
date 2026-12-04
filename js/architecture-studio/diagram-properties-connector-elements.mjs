// Properties of one connector element: each parameter with its label and one line on what it does to the participants.
// A catalog preset shows the same parameters as text, since only a customized type can change them.
import { fieldGrid, node, numberField, wrapField } from './editor-forms.mjs';

const choice = entries => Object.entries(entries).map(([value, label]) => ({ value, label }));

const parameters = {
  join: [{ key: 'timeoutMs', label: 'Timeout (ms)', time: true,
    help: 'A request whose branches have not all arrived by then is dropped, and the receiver never gets it.' }],
  buffer: [
    { key: 'capacity', label: 'Capacity', count: true, unit: 'items',
      help: 'The most items the buffer holds, counting items still in transfer.' },
    { key: 'whenFull', label: 'When full', options: choice({ block: 'Block the sender', 'drop-newest': 'Drop the new item', 'drop-oldest': 'Drop the oldest item' }),
      help: 'Blocking holds the sender until there is room. Dropping loses an item, and its sender is not told.' },
  ],
  distribute: [{ key: 'to', label: 'Distribute to',
    options: choice({ all: 'Every receiver', matching: 'Matching subscribers', 'one-ready': 'One ready receiver in turn' }),
    help: 'Every receiver gets its own copy, only subscribers whose filter matches get one, or one ready receiver takes each item.' }],
  transfer: [{ key: 'delayMs', label: 'Delay (ms)', time: true,
    help: 'Each item reaches its receiver this much later, plus any network time between hosts.' }],
  deliver: [
    { key: 'whenBusy', label: 'When the receiver is busy', options: choice({ reject: 'Drop the item', wait: 'Wait until it can take the item', poll: 'Ask again at an interval' }),
      help: 'A dropped item is lost. A waiting item stays in its buffer until the receiver can take it. Polling asks the receiver again after each retry interval.' },
    { key: 'retryMs', label: 'Retry every (ms)', time: true, applies: element => element.whenBusy === 'poll',
      help: 'How long the connector waits before it asks a busy receiver again.' },
  ],
  reply: [
    { key: 'timeoutMs', label: 'Timeout (ms)', time: true,
      help: 'A call not answered by then fails: a waiting caller’s handler fails, and a continuing caller gets no reply.' },
    { key: 'replyDelayMs', label: 'Reply delay (ms)', time: true, help: 'The reply reaches the caller this much later than the callee sends it.' },
    { key: 'callerWaits', label: 'Caller', options: choice({ true: 'Waits for the reply (synchronous)', false: 'Continues (asynchronous)' }),
      help: 'A waiting caller holds its place until the reply arrives. A continuing caller goes on at once and gets the reply later at its continuation input.' },
  ],
};

let helpIds = 0;

function described(field, text) {
  const help = node('p', text, 'studio-help');
  help.id = `architecture-studio-element-help-${++helpIds}`;
  field.control.setAttribute('aria-describedby', help.id);
  field.wrapper.append(help);
  return field;
}

/** A select whose saved option stays marked, so a change the rules refuse shows the saved value again. */
function choiceField(label, options, value) {
  const control = node('select');
  control.required = true;
  for (const option of options) control.append(new Option(option.label, option.value, option.value === value, option.value === value));
  control.dataset.studioRevert = '';
  return wrapField(label, control);
}

function editableField(parameter, value) {
  if (parameter.options) return choiceField(parameter.label, parameter.options, String(value));
  return numberField(parameter.label, value, {
    integer: Boolean(parameter.count), min: parameter.count ? 1 : 0, ...(parameter.count && { max: 10000 }),
  });
}

function readValue(parameter, field) {
  const value = field.read();
  return parameter.key === 'callerWaits' ? value === 'true' : value;
}

function shownText(parameter, value) {
  if (parameter.options) return parameter.options.find(option => option.value === String(value)).label;
  return parameter.unit ? `${value} ${parameter.unit}` : String(value);
}

/** Each parameter as text with its help line, for a preset that cannot change. */
function presetParameters(form, shown, element) {
  const list = node('dl', null, 'studio-element-parameters');
  for (const parameter of shown) {
    list.append(node('dt', parameter.label), node('dd', shownText(parameter, element[parameter.key])));
    list.append(node('dd', parameter.help, 'studio-help'));
  }
  form.append(list);
}

/**
 * Properties of a selected connector element. Returns the reader of its editable parameters, or undefined for an
 * element of a preset (`item.locked` is the line that says how to change it), whose parameters are shown as text.
 */
export function connectorElementProperties(form, item) {
  const element = item.record;
  // A monitoring connector's Reply takes its timeout from the watchdog; `timeoutSource` says which, in place of the value.
  const ownTimeout = parameter => !(item.timeoutSource && parameter.key === 'timeoutMs');
  const shown = parameters[element.element].filter(parameter => (parameter.applies?.(element) ?? true) && ownTimeout(parameter));
  if (item.locked) {
    form.append(node('p', item.locked, 'studio-help'));
    if (item.timeoutSource) form.append(node('p', item.timeoutSource));
    presetParameters(form, shown, element);
    return undefined;
  }
  const fields = Object.fromEntries(shown.map(parameter => [parameter.key, described(editableField(parameter, element[parameter.key]), parameter.help)]));
  form.append(fieldGrid(fields));
  return () => Object.fromEntries(shown.map(parameter => [parameter.key, readValue(parameter, fields[parameter.key])]));
}

// An event type selected in Components (spec: Editing → Components view): its ID, which renames it everywhere; *Is a*,
// its parents as chips with Remove and Add parent, which offers only the types that would not make it its own
// ancestor; its own payload size, or the size it inherits; and *Used by*. The ID and the size commit with the
// Properties form, as other elements' fields do; each parent chip and Add parent commit one edit by themselves
// (diagram-properties-commit.mjs), so each is one Undo step.
import { eventTypeOrder } from './analysis.mjs';
import { button, fieldGrid, node, numberField, selectField } from './editor-forms.mjs';
import { identifierField } from './diagram-properties-controls.mjs';
import { committer, group, keyed, labelFor, selectOf, stayOn } from './diagram-properties-commit.mjs';
import {
  eventTypeParentChoices, eventTypePayload, eventTypeUsers, payloadText, setEventTypeParents, withArticle,
} from './event-type-edits.mjs';
import { fieldDefinitions } from './field-definitions.mjs';
import { sizeClasses, sizeClassFor } from './network-profiles.mjs';

const inherit = 'inherit';

/** The design after `change`, which edits a copy in place, as the event type edit functions do. */
const editedCopy = change => current => {
  const next = structuredClone(current);
  change(next);
  return next;
};

/** Describe `control` with a paragraph of help, which follows it in the form. */
function described(control, text) {
  const help = node('p', text, 'studio-help');
  help.id = `${control.id}-description`;
  control.setAttribute('aria-describedby', help.id);
  return help;
}

/** Is a: the parents as chips, each with Remove, then Add parent; each commits one edit through `host`. */
function parentsPart(model, type, host) {
  const parents = eventTypeOrder(model).parents(type);
  const part = group('Is a', 'studio-subgroup', null);
  const commit = committer(part, host);
  const chips = node('ul', null, 'studio-rule-chips');
  chips.setAttribute('aria-label', `Parents of ${type}`);
  for (const parent of parents) {
    const chip = node('li', null, 'studio-rule-chip');
    const remove = keyed(button('×', () => commit.act(
      editedCopy(next => setEventTypeParents(next, type, parents.filter(item => item !== parent))), `${type} is no longer ${withArticle(parent)}.`,
      { fallbacks: ['event-type:add-parent'] },
    )), `event-type:parent:${parent}`);
    remove.setAttribute('aria-label', `Remove parent ${parent}`);
    remove.classList.add('studio-rule-chip-remove');
    chip.append(node('span', parent, 'studio-rule-chip-name'), remove);
    chips.append(chip);
  }
  part.append(parents.length ? chips : node('p', `${type} has no parent: it is a root of the hierarchy.`, 'studio-help'));
  const choices = eventTypeParentChoices(model, type).map(value => ({ value, label: value }));
  const add = keyed(selectOf(choices, undefined, choices.length ? 'Choose a type' : 'No type can be added'), 'event-type:add-parent');
  add.disabled = !choices.length;
  add.setAttribute('aria-description', fieldDefinitions.eventType.parent);
  commit.choice(add, (value, how) => commit.act(
    editedCopy(next => setEventTypeParents(next, type, [...parents, value])), `${type} is now ${withArticle(value)}.`,
    stayOn('event-type:add-parent', how),
  ));
  const choice = node('p', null, 'studio-form-line');
  choice.append(labelFor('Add parent', add), ' ', add);
  part.append(choice);
  return part;
}

/**
 * Payload size: Inherited (when the type has parents, or no size of its own), a size class, or Custom with its bytes.
 * The description says what an inherited size is and where it comes from.
 */
function payloadPart(model, type) {
  const payload = eventTypePayload(model, type);
  const own = payload.own !== undefined;
  // What the type sends without a size of its own.
  const base = own ? eventTypePayload({
    ...model, eventSizes: Object.fromEntries(Object.entries(model.eventSizes).filter(([key]) => key !== type)),
  }, type) : payload;
  const sent = payload.own ?? base.inherited ?? base.fallback ?? 0;
  const options = [
    { value: inherit, label: base.fallback !== undefined ? 'Network default' : 'Inherited' },
    ...sizeClasses.map(size => ({ value: size.id, label: `${size.label} (${size.bytes.toLocaleString('en')} B)` })),
    { value: 'custom', label: 'Custom' },
  ];
  const sizeClass = selectField('Payload size', options, own ? sizeClassFor(payload.own) : inherit);
  const exact = numberField('Bytes', sent, { integer: true, max: 1e9 });
  const follow = () => { exact.control.disabled = sizeClass.control.value === inherit; };
  sizeClass.control.addEventListener('change', () => {
    const chosen = sizeClasses.find(size => size.id === sizeClass.control.value);
    if (chosen) exact.control.value = String(chosen.bytes);
    if (sizeClass.control.value === inherit) exact.control.value = String(base.inherited ?? base.fallback ?? '');
    follow();
  });
  exact.control.addEventListener('input', () => { sizeClass.control.value = sizeClassFor(exact.read()); });
  follow();
  const text = payloadText(payload);
  const help = described(sizeClass.control, own
    ? `${type} has its own size. Without it, it would ${base.fallback !== undefined ? `send ${payloadText(base)}` : payloadText(base).replace(/^inherits/, 'inherit')}.`
    : `${text[0].toUpperCase()}${text.slice(1)}.`);
  return { fields: { sizeClass, exact }, help, read: () => (sizeClass.control.value === inherit ? null : exact.read()) };
}

/** Used by: the ports, roles, subtypes, rules, sends and workloads that name the type. */
function usersPart(model, type) {
  const users = eventTypeUsers(model, type);
  const part = group('Used by', 'studio-subgroup', null);
  if (!users.length) {
    part.append(node('p', `Nothing uses ${type} yet.`, 'studio-help'));
    return part;
  }
  const list = node('ul', null, 'studio-duty-items');
  list.append(...users.map(user => node('li', user)));
  part.append(list);
  return part;
}

/**
 * Render an event type's Properties into `form` and return how to read its fields: `{ id, payloadBytes }`, where
 * `payloadBytes` null lets the type inherit. `host` is the rule list's host: edit(change, notice) and hold(flush).
 */
export function eventTypeProperties(form, model, item, host) {
  const type = item.record.id;
  const id = identifierField('Event type ID', type);
  id.control.setAttribute('aria-description', fieldDefinitions.eventType.id);
  const payload = payloadPart(model, type);
  form.append(fieldGrid({ id, ...payload.fields }), payload.help);
  form.append(parentsPart(model, type, host), usersPart(model, type));
  return () => ({ id: id.read(), payloadBytes: payload.read() });
}

/** A generalization: what it says, and Remove generalization below it. */
export function generalizationProperties(form, item) {
  const { type, parent } = item.record;
  form.append(node('p', `${type} is ${withArticle(parent)}: every ${type} message is also ${withArticle(parent)}, so a rule or an input for ${parent} takes it.`, 'studio-help'));
  return undefined;
}

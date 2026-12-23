// The sentence form of a component type's behavior (type-first flow, spec section 3): one rule per handler, read as
// "When decode : Frame arrives, it works for 820 ms, then sends decoded". Every control commits one edit of
// type-rule-edits.mjs by itself, through the editor's one edit function, so each action of the student is one undo
// step; what the form cannot edit (guards, state changes, timers, routing) is shown as a clause that opens the type's
// diagram there. The list is drawn again after every commit, so focus is found again by a stable key on each control.
// Every edit receives the design and the type's id as they are when it runs: a rename applied just before it counts.
import { actions, button, node } from './editor-forms.mjs';
import {
  committer, composing, freshId, group, keyAttribute, keyed, labelFor, line, selectOf, stayOn, textInput,
} from './diagram-properties-commit.mjs';
import { fieldDefinitions } from './field-definitions.mjs';
import { isMonitoringPort, managedByWatchdog, ruleNumber, sentOutputs, typeRules } from './type-rules.mjs';
import {
  addRule, addRuleForType, addRuleOutcome, addRuleOutput, moveRuleToNewInput, newRulePosition, nextRuleEvent, removeRule, removeRuleOutcome,
  removeRuleOutput, removeTypePort, renameTypePort, setRuleEvent, setRuleInput, setRuleShare, setRuleTime, setSendType,
} from './type-rule-edits.mjs';

/** The value of the last option of When and Add output; a port id starts with a letter, so it cannot be one. */
const newPort = '+new';
/** A value to two decimals, as the form shows it. */
const shown = value => Math.round(value * 100) / 100;
const portLabel = port => `${port.id} : ${port.event}`;
/** The value of the option for no event type: any (other) message for a rule, the default for a send. */
const anyType = '';

/** A text span of the sentence, with an id when a control is named by it. */
function words(text, className = 'studio-form-words') {
  const span = node('span', text, className);
  span.id = freshId();
  return span;
}

function numberInput(value, { max } = {}) {
  const control = node('input', null, 'studio-rule-number');
  control.type = 'number';
  control.min = '0';
  if (max !== undefined) control.max = String(max);
  control.step = 'any';
  control.inputMode = 'decimal';
  control.value = String(value);
  control.defaultValue = control.value;
  return control;
}

/** The Port ID and Event type of a new port, with a confirm button and Cancel; hidden until `open`. */
function newPortFields({ name, key, confirm, event, suggest, onConfirm, onClose }) {
  const fields = group(name, 'studio-rule-new');
  fields.hidden = true;
  const id = keyed(textInput(), `${key}:id`);
  const type = keyed(textInput(), `${key}:event`);
  const add = keyed(button(confirm, () => onConfirm({ id: id.value.trim(), event: type.value.trim() })), `${key}:confirm`);
  const close = () => {
    fields.hidden = true;
    onClose();
  };
  const cancel = keyed(button('Cancel', close), `${key}:cancel`);
  fields.append(line(labelFor('Port ID', id), id), line(labelFor('Event type', type), type), actions(add, cancel));
  fields.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Enter' && event.target.matches('input') && !composing(event)) {
      event.preventDefault();
      add.click();
    }
  });
  return {
    fields,
    open() {
      id.value = suggest();
      type.value = event();
      fields.hidden = false;
      id.focus();
      id.select();
    },
  };
}

/** The first `<prefix>N` that is not a port id of the type. */
function freePortId(type, prefix) {
  const taken = new Set([...type.inputs, ...type.outputs].map(port => port.id));
  let index = 1;
  while (taken.has(`${prefix}${index}`)) index += 1;
  return `${prefix}${index}`;
}

/**
 * A read-only clause with Edit in diagram, which opens the type's diagram with `target` selected.
 * `target` is a node id of the behavior view: `handler:0`, `outcome:0:1`, `route:out`.
 */
function clause(text, key, target, context) {
  const words = node('span', text, 'studio-rule-clause-text');
  words.id = freshId();
  const edit = keyed(button('Edit in diagram', () => context.host.openInDiagram({ kind: 'node', id: target })), key);
  edit.setAttribute('aria-describedby', words.id);
  edit.classList.add('studio-rule-edit');
  const paragraph = node('p', null, 'studio-rule-clause');
  paragraph.append(words, edit);
  return paragraph;
}

/**
 * A send's event type, when its output's type has subtypes: 'as received' or 'as Reply' (what it sends by default),
 * then the types it may state.
 */
function sendTypeChoice(rule, outcome, send, context, prefix) {
  const { commit } = context;
  const key = `${prefix}:send:${send.output}:as`;
  const stated = [...new Set([...(send.sentAs === `as ${send.event}` ? [] : [send.event]), ...send.asChoices, ...(send.as ? [send.as] : [])])];
  const select = keyed(selectOf([{ value: anyType, label: send.sentAs }, ...stated.map(event => ({ value: event, label: `as ${event}` }))],
    send.as ?? anyType), key);
  select.setAttribute('aria-label', `Event type sent on ${send.output}`);
  select.setAttribute('aria-description', fieldDefinitions.rule.sentAs);
  commit.choice(select, (value, how) => commit.act(
    (current, typeId) => setSendType(current, typeId, rule.handler, outcome.index, send.output, value || undefined),
    `${send.output} now sends ${value ? `as ${value}` : send.sentAs}.`, stayOn(key, how),
  ));
  return select;
}

/** The outputs an outcome sends, as chips that stop it (with the type each sends as), then Add output with New output…. */
function sendsPart(rule, outcome, context, prefix) {
  const { type, model, commit } = context;
  const { handler } = rule;
  const lead = words('then sends');
  const chips = node('ul', null, 'studio-rule-chips');
  chips.setAttribute('aria-labelledby', lead.id);
  outcome.sends.forEach((send, position) => {
    const { output } = send;
    const chip = node('li', null, 'studio-rule-chip');
    const remove = keyed(button('×', () => commit.act(
      (current, typeId) => removeRuleOutput(current, typeId, handler, outcome.index, position), `Stopped sending ${output}.`,
      { fallbacks: [`${prefix}:add-output`] },
    )), `${prefix}:send:${output}`);
    remove.setAttribute('aria-label', `Remove ${output}`);
    remove.classList.add('studio-rule-chip-remove');
    const typed = send.asChoices.length || send.as ? [sendTypeChoice(rule, outcome, send, context, prefix)] : [];
    chip.append(node('span', output, 'studio-rule-chip-name'), ...typed, remove);
    chips.append(chip);
  });
  const offered = type.outputs.filter(port => !outcome.sends.some(send => send.output === port.id) && !isMonitoringPort(model, type, port.id))
    .map(port => ({ value: port.id, label: portLabel(port) }));
  const add = keyed(selectOf([...offered, { value: newPort, label: 'New output…' }], undefined, 'Choose an output'), `${prefix}:add-output`);
  const creating = newPortFields({
    name: 'New output', key: `${prefix}:new-output`, confirm: 'Add output',
    event: () => rule.inputEvent ?? 'Event', suggest: () => freePortId(type, 'output'),
    onConfirm: port => commit.act((current, typeId) => addRuleOutput(current, typeId, handler, outcome.index, port),
      `Now sends ${port.id}.`, { focus: `${prefix}:add-output` }),
    onClose: () => {
      add.value = '';
      add.focus();
    },
  });
  commit.choice(add, (value, how) => {
    if (value === newPort) {
      creating.open();
      return true;
    }
    return commit.act((current, typeId) => addRuleOutput(current, typeId, handler, outcome.index, value),
      `Now sends ${value}.`, stayOn(`${prefix}:add-output`, how));
  }, value => value === newPort);
  const nothing = outcome.sends.length ? [] : [node('span', 'nothing', 'studio-form-words')];
  const choice = node('span', null, 'studio-rule-choice');
  choice.append(labelFor('Add output', add), add);
  return [line(lead, chips, ...nothing, choice), creating.fields];
}

/** What an outcome does that the form shows but does not edit: a state change and its timers. */
function outcomeClauses(rule, outcome, context, prefix) {
  const target = `outcome:${rule.handler}:${outcome.index}`;
  return [
    ...(outcome.nextState ? [clause(`then becomes ${outcome.nextState}`, `${prefix}:edit:state`, target, context)] : []),
    ...outcome.timers.map((timer, index) => clause(`then schedules ${timer.input} after ${ruleNumber(timer.delayMs)} ms`,
      `${prefix}:edit:timer:${index}`, target, context)),
  ];
}

function timeField(rule, outcome, context, prefix) {
  const { commit } = context;
  const time = keyed(numberInput(outcome.durationMs), `${prefix}:time`);
  return commit.field(time, (current, typeId, value) => setRuleTime(current, typeId, rule.handler, outcome.index, value === '' ? NaN : Number(value)),
    `Processing time for ${rule.input} saved.`);
}

/** The single form: it works for N ms, then sends … */
function singleOutcome(rule, context) {
  const prefix = `rule:${rule.handler}:outcome:0`;
  const [outcome] = rule.outcomes;
  const time = timeField(rule, outcome, context, prefix);
  return [
    line(labelFor('it works for', time), time, node('span', 'ms', 'studio-form-words')),
    ...sendsPart(rule, outcome, context, prefix),
    ...outcomeClauses(rule, outcome, context, prefix),
  ];
}

/** One outcome of several: In N % of cases it works for M ms, then sends … */
function outcomeRow(rule, outcome, percent, context) {
  const { commit } = context;
  const prefix = `rule:${rule.handler}:outcome:${outcome.index}`;
  const row = group(`Outcome ${outcome.index + 1}`, 'studio-rule-outcome', 'studio-rule-legend');
  const share = keyed(numberInput(ruleNumber(percent), { max: 100 }), `${prefix}:share`);
  const lead = words('In');
  const cases = words('% of cases');
  share.setAttribute('aria-labelledby', `${lead.id} ${cases.id}`);
  commit.field(share, (current, typeId, value) => {
    const entered = value === '' ? NaN : Number(value);
    if (!(entered >= 0 && entered <= 100)) throw new Error('Enter a share from 0 to 100 %.');
    return setRuleShare(current, typeId, rule.handler, outcome.index, entered / 100);
  }, `Share of outcome ${outcome.index + 1} of ${rule.input} saved.`);
  const time = timeField(rule, outcome, context, prefix);
  const remove = keyed(button('Remove outcome', () => commit.act(
    (current, typeId) => removeRuleOutcome(current, typeId, rule.handler, outcome.index), 'Outcome removed.',
    { fallbacks: [`rule:${rule.handler}:add-outcome`] },
  )), `${prefix}:remove`);
  row.append(
    line(lead, share, cases, labelFor('it works for', time), time, node('span', 'ms,', 'studio-form-words')),
    ...sendsPart(rule, outcome, context, prefix), ...outcomeClauses(rule, outcome, context, prefix), actions(remove),
  );
  return row;
}

/** The When select: the type's inputs, then New input…, which gives the rule a new port. */
function whenPart(rule, context) {
  const { type, model, commit } = context;
  const key = `rule:${rule.handler}:when`;
  const inputs = type.inputs.filter(port => port.id === rule.input || !isMonitoringPort(model, type, port.id))
    .map(port => ({ value: port.id, label: portLabel(port) }));
  const when = keyed(selectOf([...inputs, { value: newPort, label: 'New input…' }], rule.input), key);
  const creating = newPortFields({
    name: 'New input', key: `${key}:new`, confirm: 'Add input',
    event: () => rule.inputEvent ?? 'Event', suggest: () => freePortId(type, 'input'),
    onConfirm: port => commit.act((current, typeId) => moveRuleToNewInput(current, typeId, rule.handler, port),
      `The rule now waits for ${port.id}.`, { focus: key }),
    onClose: () => {
      when.value = rule.input;
      when.focus();
    },
  });
  commit.choice(when, (value, how) => {
    if (value === newPort) {
      creating.open();
      return true;
    }
    return commit.act((current, typeId) => setRuleInput(current, typeId, rule.handler, value), `The rule now waits for ${value}.`,
      stayOn(key, how));
  }, value => value === newPort);
  // The select and the word after it wrap as one unit.
  const choice = node('span', null, 'studio-rule-choice');
  choice.append(when, node('span', 'arrives', 'studio-form-words'));
  return [line(labelFor('When', when), choice, ...eventPart(rule, context)), creating.fields];
}

/**
 * "and is of type [any]", when a message at the input can be of more than one type: the type the rule is for. Its
 * first option is any message, or any other once a rule with the same guards takes a more specific type.
 */
function eventPart(rule, context) {
  const { type, commit } = context;
  if (!rule.eventChoices.length && !rule.event) return [];
  const own = type.handlers[rule.handler];
  const others = type.handlers.some(item => item !== own && item.input === own.input && item.state === own.state
    && item.requestClass === own.requestClass && item.event !== undefined);
  const key = `rule:${rule.handler}:event`;
  const types = [...new Set([...rule.eventChoices, ...(rule.event ? [rule.event] : [])])];
  const select = keyed(selectOf([{ value: anyType, label: others ? 'any other' : 'any' }, ...types.map(event => ({ value: event, label: event }))],
    rule.event ?? anyType), key);
  select.setAttribute('aria-description', fieldDefinitions.rule.event);
  commit.choice(select, (value, how) => commit.act(
    (current, typeId) => setRuleEvent(current, typeId, rule.handler, value || undefined),
    `The rule for ${rule.input} is now for ${value || 'any type'}.`, stayOn(key, how),
  ));
  const choice = node('span', null, 'studio-rule-choice');
  choice.append(labelFor('and is of type', select), select);
  return [choice];
}

function guardClauses(rule, context) {
  const { state, requestClass } = context.type.handlers[rule.handler];
  const target = `handler:${rule.handler}`;
  return [
    ...(state ? [clause(`only in state ${state}`, `rule:${rule.handler}:edit:guard-state`, target, context)] : []),
    ...(requestClass ? [clause(`only for request class ${requestClass}`, `rule:${rule.handler}:edit:guard-class`, target, context)] : []),
  ];
}

function routeClauses(rule, context) {
  return rule.routed.map(({ output, policy }) => clause(
    `${output} is routed by ${typeof policy === 'string' ? policy : 'its own policy'}`,
    `rule:${rule.handler}:edit:route:${output}`, `route:${output}`, context,
  ));
}

function ruleName(rule) {
  return `Rule for ${rule.input}${rule.guard ? `, ${rule.guard}` : ''}`;
}

// Why a rule or a port is shown as text with no control: a watchdog manages it, or an exercise gives it.
const monitoring = { tag: 'monitoring', reason: managedByWatchdog };
const givenByExercise = { tag: 'given', reason: 'Given by the exercise. This cannot be changed here.' };

/** A rule that is not edited here (a watchdog manages it, or an exercise gives it): its sentence as text, tagged, with no control. */
function readOnlyRule(rule, { tag, reason }) {
  const fieldset = group(ruleName(rule), 'studio-rule studio-rule-monitoring');
  const does = outcome => `it works for ${ruleNumber(outcome.durationMs)} ms, then sends ${sentOutputs(outcome)}`;
  const percents = shownPercents(rule.outcomes);
  const clauses = rule.outcomes.length === 1 ? [does(rule.outcomes[0])]
    : rule.outcomes.map((outcome, index) => `in ${ruleNumber(percents[index])} % of cases ${does(outcome)}`);
  const sentence = `When ${rule.input} : ${rule.inputEvent} arrives, ${clauses.join('; ')}.`;
  fieldset.append(taggedLine(sentence, tag), node('p', reason, 'studio-help'));
  return fieldset;
}

/**
 * The outcomes' shares as percentages to two decimals that add to 100: the last shows what the others leave, so the
 * form never shows 100.01 for shares that add to one.
 */
function shownPercents(outcomes) {
  const percents = outcomes.map(outcome => shown(outcome.share * 100));
  const others = percents.slice(0, -1).reduce((sum, value) => sum + value, 0);
  percents[percents.length - 1] = Math.max(0, shown(100 - others));
  return percents;
}

function taggedLine(text, tag) {
  const paragraph = node('p', null, 'studio-form-line');
  paragraph.append(node('span', text, 'studio-form-words'), node('span', tag, 'studio-rule-tag'));
  return paragraph;
}

function editableRule(rule, context) {
  const { commit } = context;
  const fieldset = group(ruleName(rule), 'studio-rule');
  const several = rule.outcomes.length > 1;
  const percents = shownPercents(rule.outcomes);
  const addOutcome = keyed(button('Add another possible outcome', () => commit.act(
    (current, typeId) => addRuleOutcome(current, typeId, rule.handler), `Outcome added to the rule for ${rule.input}.`,
  )), `rule:${rule.handler}:add-outcome`);
  const remove = keyed(button('Remove rule', () => commit.act(
    (current, typeId) => removeRule(current, typeId, rule.handler), `Rule for ${rule.input} removed.`,
    { fallbacks: [`rule:${rule.handler}:remove`, `rule:${rule.handler - 1}:remove`, 'add-rule'] },
  )), `rule:${rule.handler}:remove`);
  remove.classList.add('studio-rule-remove');
  fieldset.append(
    ...whenPart(rule, context), ...guardClauses(rule, context),
    ...(several ? rule.outcomes.map((outcome, index) => outcomeRow(rule, outcome, percents[index], context)) : singleOutcome(rule, context)),
    ...routeClauses(rule, context), actions(addOutcome, ...typeRuleAction(rule, context), remove),
  );
  return fieldset;
}

/** Add rule for <type>: a rule for the next more specific type the rule handles, after the input's last rule, its type choice focused. */
function typeRuleAction(rule, context) {
  const { model, type, commit } = context;
  const event = rule.eventChoices.length ? nextRuleEvent(model, type.id, rule.handler) : null;
  if (!event) return [];
  return [keyed(button(`Add rule for ${event}`, () => commit.act(
    (current, typeId) => addRuleForType(current, typeId, rule.handler), `Rule for ${rule.input}, is ${event} added.`,
    { focus: `rule:${newRulePosition(type, rule.handler)}:event` },
  )), `rule:${rule.handler}:add-type-rule`)];
}

/** Add what it receives: a new input port and its rule, from the port's ID and event type. */
function addRulePart(context) {
  const { type, commit } = context;
  const opener = keyed(button('Add what it receives', () => creating.open()), 'add-rule');
  const creating = newPortFields({
    name: 'New input', key: 'add-rule:new', confirm: 'Add input',
    event: () => type.inputs[0]?.event ?? 'Event', suggest: () => freePortId(type, 'input'),
    onConfirm: port => commit.act((current, typeId) => addRule(current, typeId, port), `Rule for ${port.id} added.`,
      { focus: `rule:${type.handlers.length}:outcome:0:time` }),
    onClose: () => opener.focus(),
  });
  const part = node('div', null, 'studio-rule-add');
  part.append(actions(opener), creating.fields);
  return part;
}

/** One port in Ports: its ID and event type to rename, and Remove port; a monitoring port and a given type's are read-only. */
function portRow(port, direction, context) {
  const { type, model, commit } = context;
  const row = group(`${direction === 'input' ? 'Input' : 'Output'} port ${port.id}`, 'studio-rule-port', 'studio-rule-legend');
  const fixed = isMonitoringPort(model, type, port.id) ? monitoring : context.given ? givenByExercise : null;
  if (fixed) {
    row.append(taggedLine(portLabel(port), fixed.tag));
    return row;
  }
  const key = `port:${port.id}`;
  const rename = (current, typeId, values) => renameTypePort(current, typeId, port.id, values);
  const id = keyed(textInput(port.id), `${key}:id`);
  const event = keyed(textInput(port.event), `${key}:event`);
  // A port's new ID gives its row new keys: focus follows its control to them.
  const followRename = value => ({ rekey: control => control.replace(`${key}:`, `port:${value.trim()}:`) });
  commit.field(id, (current, typeId, value) => rename(current, typeId, { id: value.trim(), event: port.event }),
    `Port ${port.id} renamed.`, followRename);
  commit.field(event, (current, typeId, value) => rename(current, typeId, { id: port.id, event: value.trim() }),
    `Event type of ${port.id} saved.`);
  const remove = keyed(button('Remove port', () => commit.act((current, typeId) => removeTypePort(current, typeId, port.id),
    `Port ${port.id} removed.`, { fallbacks: ['ports'] })), `${key}:remove`);
  row.append(line(labelFor('Port ID', id), id), line(labelFor('Event type', event), event), actions(remove));
  return row;
}

function portsPart(context) {
  const { type } = context;
  const details = keyed(node('details', null, 'studio-behavior studio-rule-ports'), 'ports');
  details.append(node('summary', `Ports (${type.inputs.length + type.outputs.length})`));
  details.append(...type.inputs.map(port => portRow(port, 'input', context)), ...type.outputs.map(port => portRow(port, 'output', context)));
  return details;
}

function typeActions(type, host) {
  const items = [
    keyed(button('Open as diagram', () => host.openInDiagram()), 'open'),
    ...(type.watch ? [] : [keyed(button('Place in Architecture', () => host.place()), 'place')]),
    keyed(button('Duplicate type', () => host.duplicate()), 'duplicate'),
  ];
  return actions(...items);
}

/**
 * Render the sentence form of a type's behavior into `container` and return its fieldset, *Behavior of <type>*.
 * host, each acting on the type of the selected element as it is once pending Properties edits are applied:
 *   edit(change: (model, typeId) => model, notice) → whether it was committed (a thrown change is reported by the host),
 *   openInDiagram(selection?), place(), duplicate(), and hold(flush), which registers the list's pending field with the
 *   flush of Properties.
 * options: { actions: boolean } — the three type actions, offered for a type selected in the Components view;
 * { given: boolean } — on an exercise page, a type the exercise gives: its rules and ports are text, with no control.
 */
export function ruleList(container, model, type, host, { actions: withActions = false, given = false } = {}) {
  const list = group(`Behavior of ${type.id}`, 'studio-subgroup studio-rules', null);
  const context = { model, type, host, given, commit: committer(list, host) };
  const rules = typeRules(model, type);
  if (!type.inputs.length && !type.watch) list.append(node('p', 'This type receives nothing yet.', 'studio-help'));
  // A watchdog type has no rule of its own: what it does is its Watch, which Availability edits.
  if (type.watch) list.append(node('p', 'Its Watch is its behavior. Edit it in Availability.', 'studio-help'));
  list.append(...rules.map(rule => (rule.monitoring ? readOnlyRule(rule, monitoring)
    : given ? readOnlyRule(rule, givenByExercise) : editableRule(rule, context))));
  for (const routine of type.heartbeats ?? []) {
    const routineGroup = group(`Heartbeat on ${routine.output}`, 'studio-rule studio-rule-monitoring');
    routineGroup.append(taggedLine(`Heartbeat on ${routine.output}`, monitoring.tag), node('p', managedByWatchdog, 'studio-help'));
    list.append(routineGroup);
  }
  if (!type.watch && !given) list.append(addRulePart(context));
  list.append(portsPart(context));
  if (withActions) list.append(typeActions(type, host));
  // A tactic that names the processing time (tactic-catalog.mjs) focuses the first rule's time.
  list.querySelector(`[${keyAttribute}$=":time"]`)?.setAttribute('data-studio-field', 'processing');
  container.append(list);
  return list;
}

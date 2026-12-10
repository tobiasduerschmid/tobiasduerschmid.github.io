// What every language's runner needs from the Code view: a design's code model and naming table, its units printed,
// and the event types its code names without declaring them (the Code view declares only the types of the design's
// event type hierarchy; a runner declares each other one as an empty class).
const codeModel = import('../../../js/architecture-studio/code-model.mjs');
const engine = import('../../../js/architecture-studio/analysis.mjs');
const printers = import('../../../js/architecture-studio/code-printers/index.mjs');

/** The design's code model, its naming table in `language`, and every unit printed. */
async function printedDesign(language, model) {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const { codeNames, printUnit } = await printers;
  const code = buildCodeModel(model, inspectArchitecture(model));
  const names = codeNames(language, code);
  return { code, names, printed: code.units.map(unit => ({ unit, ...printUnit(language, unit, { naming: names }) })) };
}

/** Every event type the design's code names and does not declare, as the naming table names it. */
function eventsOf(code, names) {
  const declared = new Set(code.units.filter(unit => unit.kind === 'event-type').map(unit => names.eventName(unit.target.id)));
  const events = code.units.flatMap(unit => [
    ...unit.members.filter(member => ['output', 'handler', 'watch', 'periodic'].includes(member.kind)
      || (member.kind === 'comment' && member.data.unhandled)).map(member => member.data.event),
    ...(unit.kind === 'assembly-class' ? [...unit.data.inputs, ...unit.data.outputs].map(port => port.event) : []),
  ]);
  return [...new Set(events.map(event => names.eventName(event)))].filter(name => !declared.has(name));
}

/** Each case's settings in a language's names, such as `{ delay_ms: 3 }` in Python. */
const settingsIn = (settings, rename) => Object.fromEntries(Object.entries(settings).map(([key, value]) => [rename(key), value]));

module.exports = { eventsOf, printedDesign, settingsIn };

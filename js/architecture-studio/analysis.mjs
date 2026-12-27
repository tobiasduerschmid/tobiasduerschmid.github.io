// Generated from analysis.ts by npm run build:architecture-studio.

// js/architecture-studio/studio-dsl-syntax.mjs
var maximumSourceLength = 2 * 1024 * 1024;
var maximumFileLength = 8 * 1024 * 1024;
var maximumDesignBytes = 512 * 1024;
var byteLength = (text3) => new TextEncoder().encode(text3).length;
var maximumBlockDepth = 32;
var referencePattern = /^[A-Za-z_@][A-Za-z0-9_.@-]*(?:\/[A-Za-z0-9_.@-]+)*$/;
var ArchitectureDslError = class extends Error {
  constructor(message, location = { line: 1, column: 1 }, path2) {
    const { line, column } = location;
    super(`Line ${line}, column ${column}: ${message}`);
    this.name = "ArchitectureDslError";
    this.line = line;
    this.column = column;
    if (path2) this.path = path2;
  }
};
function scanDsl(source, { tolerateEdits = false, skipTrivia = false } = {}) {
  const tokens = [];
  let offset = 0;
  let line = 1;
  let column = 1;
  const position = () => ({ line, column });
  const whitespace = /\s+/y;
  const comment = /\/\/[^\r\n]*/y;
  const string = /"(?:[^"\\\r\n]|\\[^\r\n])*(?:"|\\)?/y;
  const name = /[A-Za-z_@][A-Za-z0-9_.@-]*(?:\/[A-Za-z0-9_.@-]+)*/y;
  const number2 = /[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/y;
  function advance(text3) {
    offset += text3.length;
    const lines = text3.split(/\r\n?|\n/);
    line += lines.length - 1;
    column = lines.length === 1 ? column + text3.length : lines.at(-1).length + 1;
  }
  function match(pattern) {
    pattern.lastIndex = offset;
    return pattern.exec(source)?.[0];
  }
  while (offset < source.length) {
    let push2 = function(kind2, text3, value = text3) {
      advance(text3);
      if (!skipTrivia || kind2 !== "space" && kind2 !== "comment") tokens.push({ kind: kind2, value, at, start, end: offset });
    };
    var push = push2;
    const at = position();
    const start = offset;
    const space = match(whitespace);
    const lineComment = !space && match(comment);
    if (space) push2("space", space);
    else if (lineComment) push2("comment", lineComment);
    else if (source.startsWith("/*", offset)) {
      const end = source.indexOf("*/", offset + 2);
      if (end < 0 && !tolerateEdits) throw new ArchitectureDslError("Close this comment with */.", at);
      push2("comment", source.slice(offset, end < 0 ? source.length : end + 2));
    } else if ("{}[]:;=,%".includes(source[offset])) push2("symbol", source[offset]);
    else if (source[offset] === '"') {
      const raw = match(string);
      try {
        push2("string", raw, JSON.parse(raw));
      } catch {
        const closed = raw.length > 1 && /(?:^|[^\\])(?:\\\\)*"$/.test(raw);
        if (!tolerateEdits) throw new ArchitectureDslError(closed ? "Use valid escapes in quoted text." : "Close this quoted text on the same line.", at);
        push2("string", raw, raw.slice(1, closed ? -1 : void 0));
        tokens.at(-1).incomplete = true;
        tokens.at(-1).unterminated = !closed;
      }
    } else {
      let word = match(name);
      if (tolerateEdits && word && source[offset + word.length] === "/" && !"/*".includes(source[offset + word.length + 1] ?? " ")) word += "/";
      const numeric = !word && match(number2);
      if (word) push2("word", word);
      else if (numeric) push2("number", numeric, Number(numeric));
      else if (tolerateEdits) push2("invalid", source[offset]);
      else throw new ArchitectureDslError(`Unexpected character ${JSON.stringify(source[offset])}.`, at);
    }
  }
  tokens.push({ kind: "end", value: "", at: position(), start: offset, end: offset });
  return tokens;
}
function parseDslSyntax(source, limit = maximumSourceLength) {
  if (typeof source !== "string" || source.length > limit) {
    throw new ArchitectureDslError(`Enter an architecture source file below ${limit / 1024 / 1024} MB.`);
  }
  const tokens = scanDsl(source, { skipTrivia: true });
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const is = (symbol) => peek().kind === "symbol" && peek().value === symbol;
  function argument() {
    if (!is("[")) return take();
    const start = take();
    const value = [];
    while (!is("]")) {
      const item = peek();
      if (!["word", "string", "number"].includes(item.kind)) {
        throw new ArchitectureDslError("Use values separated by commas inside brackets.", item.at);
      }
      value.push(take());
      if (is("]")) break;
      if (!is(",")) throw new ArchitectureDslError("Use a comma between list values.", peek().at);
      take();
    }
    take();
    return { kind: "list", value, at: start.at };
  }
  function statement(depth) {
    const keyword2 = take();
    if (keyword2.kind !== "word") throw new ArchitectureDslError("Start with a declaration keyword.", keyword2.at);
    const args = [];
    while (peek().kind !== "end" && !["{", "}", ";"].some(is)) args.push(argument());
    const end = peek().at;
    let body;
    if (is("{")) {
      if (depth >= maximumBlockDepth) throw new ArchitectureDslError("Use fewer nested blocks.", end);
      take();
      body = statements(depth + 1);
      if (!is("}")) throw new ArchitectureDslError(`Close ${keyword2.value} with }.`, peek().at);
      take();
      if (is(";")) take();
    } else {
      if (!is(";")) throw new ArchitectureDslError(`End ${keyword2.value} with ;.`, end);
      take();
    }
    return { name: keyword2.value, at: keyword2.at, end, args, ...body && { body } };
  }
  function statements(depth) {
    const result = [];
    while (peek().kind !== "end" && !is("}")) result.push(statement(depth));
    return result;
  }
  const statementsAtRoot = statements(0);
  if (peek().kind !== "end") throw new ArchitectureDslError("This closing brace has no opening block.", peek().at);
  return statementsAtRoot;
}
var referenceText = (value) => referencePattern.test(value) ? value : JSON.stringify(value);
var dslStatement = (name, args = [], body) => ({ name, args, body });
function formatDsl(statement) {
  const lines = [];
  function write2({ name, args, body }, depth) {
    const line = `${"  ".repeat(depth)}${[name, ...args].join(" ")}`;
    if (body === void 0) lines.push(`${line};`);
    else if (!body.length) lines.push(`${line} {}`);
    else {
      lines.push(`${line} {`);
      for (const child of body) write2(child, depth + 1);
      lines.push(`${"  ".repeat(depth)}}`);
    }
  }
  write2(statement, 0);
  return `${lines.join("\n")}
`;
}
var DslLocations = class {
  #positions = /* @__PURE__ */ new Map();
  #aliases = /* @__PURE__ */ new Map();
  set(path2, location) {
    this.#positions.set(path2, location);
  }
  copyPrefix(from, to) {
    if (from !== to) this.#aliases.set(to, from);
  }
  get(path2) {
    return this.#locate(path2) ?? this.#positions.get("");
  }
  #locate(path2) {
    let candidate = path2;
    while (candidate) {
      const alias = this.#aliases.get(candidate);
      if (alias !== void 0) {
        const position = this.#locate(`${alias}${path2.slice(candidate.length)}`);
        if (position) return position;
      }
      if (this.#positions.has(candidate)) return this.#positions.get(candidate);
      const parent = candidate.replace(/(?:\.[^.\[]+|\[\d+\]|^[^.\[]+)$/, "");
      if (parent === candidate) break;
      candidate = parent;
    }
    return void 0;
  }
};

// js/architecture-studio/studio-dsl-schema.mjs
function keyword(value, expected) {
  return typeof value === "string" && value.toLowerCase() === expected.toLowerCase();
}
function fail(message, location, path2) {
  throw new ArchitectureDslError(message, location, path2);
}
var syntaxArgument = (kind2, details = {}) => [[{ kind: kind2, ...details }]];
var literalSyntax = (value) => ({ kind: /^[A-Za-z]/.test(value) ? "keyword" : "symbol", choices: [value] });
function argumentType(syntax, description, accepts, encode, decode = (token) => token.value) {
  return {
    syntax,
    read(cursor, path2) {
      const token = cursor.peek();
      if (!token || !accepts(token)) fail(`Expected ${description}.`, token?.at ?? cursor.end, path2);
      cursor.take();
      return decode(token);
    },
    write: (value) => [encode(value)]
  };
}
var textToken = (token) => token.kind === "word" || token.kind === "string";
var reference = argumentType(syntaxArgument("reference"), "an identifier or reference", textToken, referenceText);
var symbolReference = (domain) => ({ ...reference, syntax: syntaxArgument("reference", { domain }) });
var text = argumentType(syntaxArgument("text"), "text", textToken, JSON.stringify);
var number = argumentType(syntaxArgument("number"), "a finite number", (token) => token.kind === "number" && Number.isFinite(token.value), String);
function alternatives(...values) {
  const bySpelling = new Map(values.map((value) => [String(value).toLowerCase(), value]));
  return argumentType(
    syntaxArgument("choice", { choices: values.map(String) }),
    values.map(String).join(" or "),
    (token) => textToken(token) && bySpelling.has(token.value.toLowerCase()),
    String,
    (token) => bySpelling.get(token.value.toLowerCase())
  );
}
function measured(type, unit) {
  return {
    syntax: [...type.syntax, ...type.syntax.map((sequence) => [...sequence, { ...literalSyntax(unit), kind: "unit" }])],
    read(cursor, path2) {
      const value = type.read(cursor, path2);
      if (cursor.peek()?.kind === "word" && keyword(cursor.peek().value, unit)) cursor.take();
      return value;
    },
    write: (value) => [...type.write(value), unit]
  };
}
var milliseconds = measured(number, "ms");
var watts = measured(number, "W");
var percentage = {
  syntax: number.syntax.flatMap((sequence) => [sequence, [...sequence, literalSyntax("%")], [...sequence, literalSyntax("fraction")]]),
  read(cursor, path2) {
    const value = number.read(cursor, path2);
    if (keyword(cursor.peek()?.value, "fraction")) {
      cursor.take();
      return value;
    }
    if (cursor.peek()?.kind === "symbol" && cursor.peek().value === "%") cursor.take();
    return value / 100;
  },
  write(value) {
    const percent = Number((value * 100).toPrecision(15));
    return percent / 100 === value ? [String(percent), "%"] : [String(value), "fraction"];
  }
};
function nullable(type, nullWord) {
  return {
    syntax: [...type.syntax, [literalSyntax(nullWord)]],
    read(cursor, path2) {
      if (cursor.peek()?.kind === "word" && keyword(cursor.peek().value, nullWord)) {
        cursor.take();
        return null;
      }
      return type.read(cursor, path2);
    },
    write: (value) => value === null ? [nullWord] : type.write(value)
  };
}
function introduced(word, type) {
  return {
    syntax: [[], ...type.syntax.map((sequence) => [literalSyntax(word), ...sequence])],
    describe: (describeToken) => `(${word} ${describeSyntax(type, describeToken)})?`,
    read(cursor, path2, context) {
      if (cursor.peek()?.kind !== "word" || !keyword(cursor.peek().value, word)) return void 0;
      cursor.take();
      context?.locations.set(path2, cursor.peek()?.at ?? cursor.end);
      return type.read(cursor, path2, context);
    },
    write: (value) => value === void 0 ? [] : [word, ...type.write(value)]
  };
}
var isComma = (token) => token?.kind === "symbol" && token.value === ",";
function commaSeparated(type, limit) {
  const [item] = type.syntax;
  const sequence = (count) => Array.from({ length: count }, (_, index) => index ? [literalSyntax(","), ...item] : item).flat();
  return {
    syntax: Array.from({ length: limit }, (_, count) => sequence(count + 1)),
    describe: (describeToken) => `${describeSyntax(type, describeToken)}, ...`,
    read(cursor, path2, context) {
      const values = [];
      do {
        if (values.length) cursor.take();
        const field2 = `${path2}[${values.length}]`;
        context?.locations.set(field2, cursor.peek()?.at ?? cursor.end);
        values.push(type.read(cursor, field2, context));
      } while (isComma(cursor.peek()));
      return values;
    },
    write: (values) => values.map((value, index) => `${type.write(value).join(" ")}${index < values.length - 1 ? "," : ""}`)
  };
}
function describeSyntax(type, describeToken) {
  return type.describe?.(describeToken) ?? type.syntax.map((sequence) => sequence.map(describeToken).join(" ")).join(" or ");
}
function cursorFor(tokens, end) {
  let offset = 0;
  return { peek: () => tokens[offset], take: () => tokens[offset++], end };
}
function listOf(type) {
  return {
    syntax: syntaxArgument("list", { item: type.syntax[0][0] }),
    read(cursor, path2) {
      const token = cursor.peek();
      if (token?.kind !== "list") fail("Expected a list in brackets.", token?.at ?? cursor.end, path2);
      cursor.take();
      return token.value.map((value, index) => type.read(cursorFor([value], value.at), `${path2}[${index}]`));
    },
    write: (values) => [`[${values.map((value) => type.write(value).join(" ")).join(", ")}]`]
  };
}
function fieldPath(path2, key) {
  return path2 ? `${path2}.${key}` : key;
}
function argsOf(note, signature, context, path2) {
  const cursor = cursorFor(note.args, note.end);
  const values = {};
  for (const part of signature) {
    if (typeof part === "string") {
      const token = cursor.peek();
      if (!token || token.kind === "string" || !keyword(token.value, part)) fail(`Expected ${part}.`, token?.at ?? cursor.end, path2);
      cursor.take();
    } else {
      const [key, type] = part;
      const field2 = fieldPath(path2, key);
      context.locations.set(field2, cursor.peek()?.at ?? note.end);
      const value = type.read(cursor, field2, context);
      if (value !== void 0) values[key] = value;
    }
  }
  if (cursor.peek()) fail(`Unexpected value in ${note.name}.`, cursor.peek().at, path2);
  return values;
}
function printArgs(signature, values) {
  return signature.flatMap((part) => typeof part === "string" ? [part] : part[1].write(values[part[0]]));
}
function id(key = "id", domain) {
  return [key, domain ? symbolReference(domain) : reference];
}
function record(signature = [], slots2, { optionalBody = false } = {}) {
  return {
    forms: [{ signature, slots: slots2 }],
    read(note, context, path2) {
      context.locations.set(path2, note.at);
      const header = argsOf(note, signature, context, path2);
      if (!slots2) {
        if (note.body !== void 0) fail(`${note.name} is a single declaration.`, note.end, path2);
        return header;
      }
      if (note.body === void 0 && !optionalBody) fail(`${note.name} needs a block in braces.`, note.end, path2);
      return { ...header, ...readBody(note, slots2, context, path2) };
    },
    write(name, value) {
      const body = slots2 ? writeBody(value, slots2) : void 0;
      return dslStatement(name, printArgs(signature, value), body);
    }
  };
}
function slot(name, key, codec, { required: required5 = false, repeat: repeat3 = false, empty } = {}) {
  return { name, key, codec, required: required5, repeat: repeat3, empty };
}
function property(name, key, type = reference, options) {
  const leaf = record([["value", type]]);
  const codec = {
    forms: leaf.forms,
    read(note, context, path2) {
      const { value } = leaf.read(note, context, path2);
      context.locations.set(path2, note.args[0]?.at ?? note.at);
      return value;
    },
    write: (name2, value) => leaf.write(name2, { value })
  };
  return slot(name, key, codec, options);
}
function mapped(codec, decode, encode) {
  return {
    forms: codec.forms,
    read: (note, context, path2) => decode(codec.read(note, context, path2), note, context, path2),
    write: (name, value) => codec.write(name, encode(value))
  };
}
function readBody(note, slots2, context, path2) {
  const descriptors = /* @__PURE__ */ new Map();
  for (const definition of slots2) {
    descriptors.set(definition.name.toLowerCase(), definition);
    if (definition.empty) descriptors.set(definition.empty.toLowerCase(), definition);
  }
  const result = {};
  const explicitEmpty = /* @__PURE__ */ new Set();
  for (const statement of note.body ?? []) {
    const definition = descriptors.get(statement.name.toLowerCase());
    if (!definition) fail(`${statement.name} cannot appear inside ${note.name}.`, statement.at, path2);
    const { name, key, codec, repeat: repeat3, empty } = definition;
    const field2 = fieldPath(path2, key);
    const present = Object.hasOwn(result, key);
    if (!repeat3 && present || explicitEmpty.has(key)) fail(`Enter ${name} only once here.`, statement.at, field2);
    if (!present) context.locations.set(field2, statement.at);
    if (empty && keyword(statement.name, empty)) {
      const values = record([["values", listOf(reference)]]).read(statement, context, field2).values;
      if (present || values.length) fail(`Use ${empty} [] only for an empty list.`, statement.at, field2);
      explicitEmpty.add(key);
      result[key] = [];
    } else if (repeat3) {
      const list2 = result[key] ??= [];
      list2.push(codec.read(statement, context, `${field2}[${list2.length}]`));
    } else result[key] = codec.read(statement, context, field2);
  }
  for (const { name, key, required: required5, repeat: repeat3 } of slots2) {
    if (!required5 || Object.hasOwn(result, key)) continue;
    if (repeat3) result[key] = [];
    else fail(`Add ${name} inside ${note.name}.`, note.end, fieldPath(path2, key));
  }
  return result;
}
function writeBody(value, slots2) {
  const result = [];
  for (const { name, key, codec, repeat: repeat3, empty } of slots2) {
    const field2 = value[key];
    if (field2 === void 0) continue;
    if (repeat3) {
      if (!field2.length && empty) result.push(dslStatement(empty, ["[]"]));
      for (const entry of field2) result.push(codec.write(name, entry));
    } else result.push(codec.write(name, field2));
  }
  return result;
}

// js/architecture-studio/responsibility-limits.mjs
var responsibilityKinds = Object.freeze(["knows", "does", "decides"]);
var responsibilityLimits = Object.freeze({ purpose: 200, text: 160, count: 12 });

// js/architecture-studio/studio-dsl-behavior.mjs
var many = { required: true, repeat: true };
var repeat = (empty) => ({ repeat: true, empty });
var required = { required: true };
var port = record([id(), ["direction", alternatives("Input", "Output")], id("event", "event")]);
var timer = record([id("input", "localInput"), "After", ["delayMs", milliseconds]]);
var eventType = symbolReference("eventType");
var emission = record([id("output", "localOutput"), ["as", introduced("As", eventType)]]);
var outcomeFields = record([], [
  property("Probability", "probability", number, required),
  property("Duration", "durationMs", milliseconds, required),
  slot("Emit", "emit", emission, many),
  property("NextState", "nextState", symbolReference("state")),
  slot("Timer", "timers", timer, repeat("Timers"))
]);
var outcome = mapped(outcomeFields, (value, _note, { locations }, path2) => {
  const sent = /* @__PURE__ */ new Map();
  const emit = value.emit.map(({ output, as }, index) => {
    const at = `${path2}.emit[${index}]`;
    locations.copyPrefix(`${at}.output`, at);
    if (sent.has(output) && sent.get(output) !== as) {
      fail(`Send ${output} as one event type in this outcome: give each Emit ${output} the same As.`, locations.get(at), at);
    }
    sent.set(output, as);
    if (as !== void 0) locations.copyPrefix(`${at}.as`, `${path2}.emitAs.${output}`);
    return output;
  });
  const emitAs = Object.fromEntries([...sent].filter(([, as]) => as !== void 0));
  return Object.keys(emitAs).length ? { ...value, emit, emitAs } : { ...value, emit };
}, ({ emit, emitAs, ...value }) => ({ ...value, emit: emit.map((output) => ({ output, as: emitAs?.[output] })) }));
var handler = record([id("input", "localInput")], [
  property("InState", "state", symbolReference("state")),
  // A rule guard reads *is*: the rule handles a message of this type or a subtype.
  property("Is", "event", eventType),
  property("RequestClass", "requestClass", symbolReference("requestClass")),
  slot("Outcome", "outcomes", outcome, many)
]);
var routePredicates = alternatives("eligible", "admissible", "known-queue", "positive-weight");
var routeScores = alternatives("queueLength", "load", "weight");
var minimize = mapped(
  record(["Minimize", ["field", routeScores]]),
  ({ field: field2 }) => ({ op: "minimize", by: { field: field2 } }),
  (value) => value.by
);
var outstanding = mapped(
  record(["Minimize", ["field", alternatives("outstanding")], "Ledger", id("ledger", "ledger")]),
  (by) => ({ op: "minimize", by }),
  (value) => value.by
);
var random = mapped(record(["Random"]), () => ({ op: "random" }), () => ({}));
var weighted = mapped(record(["Random", ["weight", alternatives("weight")]]), (item) => ({ op: "random", ...item }), (value) => value);
function operation(name, signature = []) {
  return mapped(record([name, ...signature]), (result) => ({ op: name.toLowerCase(), ...result }), (value) => value);
}
var instruction = (codec, other, useOther) => ({
  forms: [...codec.forms, ...other?.forms ?? []],
  choose: (value) => useOther?.(value) ? other : codec
});
function instructions(variants) {
  return {
    forms: Object.values(variants).flatMap((variant) => variant.forms),
    read(note, context, path2) {
      const name = note.args[0];
      const variant = variants[name?.value?.toLowerCase?.()];
      if (!variant || name.kind !== "word" || !Object.hasOwn(variants, name.value.toLowerCase())) {
        fail(`Choose ${Object.keys(variants).join(", ")} after ${note.name}.`, name?.at ?? note.end, path2);
      }
      return variant.choose(note).read(note, context, path2);
    },
    write(name, value) {
      return variants[value.op].choose(value).write(name, value);
    }
  };
}
var stepVariants = {
  filter: instruction(operation("Filter", [["field", routePredicates]])),
  rotate: instruction(operation("Rotate", [id("cursor", "cursor")])),
  minimize: instruction(minimize, outstanding, (value) => keyword(value.args?.[1]?.value ?? value.by?.field, "outstanding")),
  first: instruction(operation("First")),
  random: instruction(random, weighted, (value) => value.args?.[1] || value.weight)
};
var chooseVariants = {
  advance: instruction(operation("Advance", [id("cursor", "cursor")])),
  reserve: instruction(operation("Reserve", [id("ledger", "ledger")]))
};
var settleVariants = { release: instruction(operation("Release", [id("ledger", "ledger")])) };
var policy = mapped(record([], [
  property("Version", "version", number),
  property("Label", "label", text),
  slot("Step", "steps", instructions(stepVariants), many),
  slot("OnChoose", "onChoose", instructions(chooseVariants), repeat("SelectionActions")),
  slot("OnSettle", "onSettle", instructions(settleVariants), repeat("TerminalActions"))
]), (value) => ({ version: 1, ...value }), (value) => value);
var telemetry = record([["kind", alternatives("blind", "live", "sampled")]], [
  property("Period", "periodMs", milliseconds),
  property("Delay", "delayMs", milliseconds),
  property("MaximumAge", "maxAgeMs", milliseconds),
  property("TerminalDelay", "terminalDelayMs", milliseconds)
], { optionalBody: true });
var weight = record([id("destination", "routeDestination"), ["weight", number]]);
var routeFields = record([id("output", "localOutput")], [
  property("Use", "preset", symbolReference("policy")),
  slot("Policy", "policy", policy),
  slot("Telemetry", "telemetry", telemetry),
  slot("Weight", "weights", weight, repeat("Weights"))
]);
var route = mapped(routeFields, ({ preset, policy: policy2, weights, ...value }, note, { locations }, path2) => {
  if (preset === void 0 === (policy2 === void 0)) fail("Choose one library policy with Use or define a Policy block.", note.at, `${path2}.policy`);
  if (preset !== void 0) locations.copyPrefix(`${path2}.preset`, `${path2}.policy`);
  if (!weights) return { ...value, policy: preset ?? policy2 };
  const byDestination = /* @__PURE__ */ new Map();
  for (const [index, item] of weights.entries()) {
    const weightPath = `${path2}.weights[${index}]`;
    if (byDestination.has(item.destination)) fail(`Give ${item.destination} only one destination weight.`, locations.get(weightPath), weightPath);
    byDestination.set(item.destination, item.weight);
    locations.copyPrefix(`${weightPath}.weight`, `${path2}.weights.${item.destination}`);
  }
  return { ...value, policy: preset ?? policy2, weights: Object.fromEntries(byDestination) };
}, ({ policy: policy2, weights, ...value }) => ({
  ...value,
  ...typeof policy2 === "string" ? { preset: policy2 } : { policy: policy2 },
  ...weights !== void 0 && { weights: Object.entries(weights).map(([destination, weight2]) => ({ destination, weight: weight2 })) }
}));
var methodSpellings = { pingEcho: "ping-echo", heartbeat: "heartbeat" };
var watchMethod = mapped(
  record([["method", alternatives(...Object.keys(methodSpellings))]]),
  ({ method }) => methodSpellings[method],
  (method) => ({ method: Object.keys(methodSpellings).find((key) => methodSpellings[key] === method) ?? method })
);
var watch = record([], [
  slot("Method", "method", watchMethod, required),
  property("Interval", "intervalMs", milliseconds, required),
  property("Timeout", "timeoutMs", milliseconds, required),
  property("OnFailure", "onFailure", alternatives("restart", "report"), required),
  property("Output", "output", symbolReference("localOutput")),
  property("Input", "input", symbolReference("localInput"), required)
]);
var heartbeatRoutine = record([id("output", "localOutput")]);
var responsibility = record([["kind", alternatives(...responsibilityKinds)], ["text", text]]);
var componentFields = record([id()], [
  property("Purpose", "purpose", text),
  slot("Responsibility", "responsibilities", responsibility, { repeat: true }),
  slot("Port", "ports", port, many),
  property("State", "states", void 0, repeat("States")),
  property("Initial", "initialState", symbolReference("state")),
  slot("On", "handlers", handler, many),
  slot("Route", "routes", route, repeat("Routes")),
  slot("Watch", "watch", watch),
  slot("Heartbeat", "heartbeats", heartbeatRoutine, repeat("Heartbeats"))
]);
var behavior = mapped(componentFields, ({ ports, ...value }, _note, { locations }, path2) => {
  const directions = { Input: "inputs", Output: "outputs" };
  const typedPorts = { inputs: [], outputs: [] };
  for (const [index, { direction: direction2, ...port2 }] of ports.entries()) {
    const list2 = directions[direction2];
    const target = `${fieldPath(path2, list2)}[${typedPorts[list2].length}]`;
    locations.copyPrefix(`${fieldPath(path2, "ports")}[${index}]`, target);
    typedPorts[list2].push(port2);
  }
  return { ...value, ...typedPorts };
}, ({ inputs, outputs, ...value }) => ({
  ...value,
  ports: [...inputs.map((port2) => ({ ...port2, direction: "Input" })), ...outputs.map((port2) => ({ ...port2, direction: "Output" }))]
}));

// js/architecture-studio/studio-dsl-connectors.mjs
var many2 = { required: true, repeat: true };
var required2 = { required: true };
var settings = record([], [
  property("Delay", "delayMs", milliseconds),
  property("ReplyDelay", "replyDelayMs", milliseconds),
  property("Timeout", "timeoutMs", milliseconds),
  property("Capacity", "capacity", number),
  property("Overflow", "overflow", alternatives("drop", "block")),
  property("Blocking", "blocking", alternatives(true, false)),
  property("Retry", "retryMs", milliseconds)
]);
function withTail(signature, optionalTail) {
  const base = record(signature);
  const extended = record([...signature, ...optionalTail]);
  return {
    forms: [...base.forms, ...extended.forms],
    read: (note, context, path2) => (note.args.length > signature.length ? extended : base).read(note, context, path2),
    write: (name, value) => (value[optionalTail.at(-1)[0]] === void 0 ? base : extended).write(name, value)
  };
}
var role = withTail([
  id(),
  ["direction", alternatives("input", "output")],
  id("event", "event")
], ["Phase", ["phase", alternatives("request", "reply")]]);
var elementBlocks = {
  join: record(["join"], [property("Timeout", "timeoutMs", milliseconds, required2)]),
  buffer: record(["buffer", ["scope", alternatives("shared", "receiver")]], [
    property("Capacity", "capacity", number, required2),
    property("WhenFull", "whenFull", alternatives("block", "drop-newest", "drop-oldest"), required2)
  ]),
  distribute: record(["distribute"], [property("To", "to", alternatives("all", "matching", "one-ready"), required2)]),
  transfer: record(["transfer"], [property("Delay", "delayMs", milliseconds, required2)]),
  deliver: record(["deliver"], [
    property("WhenBusy", "whenBusy", alternatives("reject", "wait", "poll"), required2),
    property("Retry", "retryMs", milliseconds)
  ]),
  reply: record(["reply"], [
    property("Timeout", "timeoutMs", milliseconds, required2),
    property("ReplyDelay", "replyDelayMs", milliseconds, required2),
    property("CallerWaits", "callerWaits", alternatives(true, false), required2)
  ])
};
var connectorElement = {
  forms: Object.values(elementBlocks).flatMap((block) => block.forms),
  read(note, context, path2) {
    const [name] = note.args;
    const element = Object.keys(elementBlocks).find((candidate) => name?.kind === "word" && keyword(name.value, candidate));
    if (!element) fail(`Name an element: ${Object.keys(elementBlocks).join(", ")}.`, name?.at ?? note.end, path2);
    return { element, ...elementBlocks[element].read(note, context, path2) };
  },
  write: (name, { element, ...value }) => elementBlocks[element].write(name, value)
};
var connectorDefinition = record([id()], [
  property("Protocol", "kind", { ...symbolReference("connectorProtocol"), read: (cursor, path2) => reference.read(cursor, path2).toLowerCase() }, required2),
  slot("Role", "roles", role, many2),
  slot("Settings", "settings", settings),
  slot("Element", "elements", connectorElement, { repeat: true, empty: "Elements" })
]);
var connectorAttachment = withTail([
  id("endpoint", "attachmentEndpoint"),
  "To",
  id("role", "connectorRole")
], ["Match", id("match", "requestClass")]);
var namedFields = record([id(), ":", id("type", "connectorType")], [
  slot("Settings", "settings", settings),
  slot("Attachment", "attachments", connectorAttachment, many2)
], { optionalBody: true });
var namedConnector = mapped(namedFields, ({ id: id3, attachments, ...value }, _note, { locations }, path2) => ({
  id: id3,
  ...value,
  attachments: attachments.map((attachment2, index) => {
    if (!attachment2.role.startsWith(`${id3}.`)) {
      const field2 = `${path2}.attachments[${index}].role`;
      fail(`Refer to a role owned by ${id3}.`, locations.get(field2), field2);
    }
    return { ...attachment2, role: attachment2.role.slice(id3.length + 1) };
  })
}), ({ id: id3, attachments, ...value }) => ({
  id: id3,
  ...value,
  attachments: attachments.map((attachment2) => ({ ...attachment2, role: `${id3}.${attachment2.role}` }))
}));
function connectorDeclarations(legacy) {
  const connector2 = {
    forms: [...legacy.forms, ...namedConnector.forms],
    read: (note, context, path2) => (note.args.length > 1 ? namedConnector : legacy).read(note, context, path2),
    write: (name, value) => (value.type === void 0 ? legacy : namedConnector).write(name, value)
  };
  return [
    slot("Connector", "connectorDeclarations", connector2, many2),
    property("ConnectorInstances", "clearConnectors", listOf(reference))
  ];
}
function splitConnectorDeclarations(codec) {
  return mapped(codec, ({ connectorDeclarations: connectorDeclarations2, clearConnectors, ...rest }, _note, { locations }, path2) => {
    const connections = [];
    const connectorInstances = [];
    for (const [index, item] of connectorDeclarations2.entries()) {
      const list2 = item.type === void 0 ? connections : connectorInstances;
      const field2 = list2 === connections ? "connections" : "connectorInstances";
      locations.copyPrefix(fieldPath(path2, `connectorDeclarations[${index}]`), fieldPath(path2, `${field2}[${list2.length}]`));
      list2.push(item);
    }
    const clearPath = fieldPath(path2, "clearConnectors");
    if (clearConnectors && (clearConnectors.length || connectorInstances.length)) {
      fail("Use ConnectorInstances [] only for an empty list of named connectors.", locations.get(clearPath), clearPath);
    }
    return { ...rest, connections, ...(connectorInstances.length || clearConnectors) && { connectorInstances } };
  }, ({ connections, connectorInstances, ...rest }) => ({
    ...rest,
    connectorDeclarations: [...connections, ...connectorInstances ?? []],
    ...connectorInstances?.length === 0 && { clearConnectors: [] }
  }));
}

// js/architecture-studio/review-schema.mjs
var field = (key, label, type = "text", required5 = false) => ({ key, label, type, required: required5 });
var storyParts = [
  field("asA", "As a", "text", true),
  field("iWant", "I want", "text", true),
  field("soThat", "So that", "text", true)
];
var criterionParts = [field("given", "Given"), field("when", "When"), field("then", "Then")];
var reviewSections = {
  modules: { noun: "Module", fields: [
    field("layer", "Logical layer (1 is the base)", "integer"),
    field("uses", "Uses modules", "list"),
    field("parent", "Part of module", "id"),
    field("specializes", "Specializes module", "id"),
    field("realizes", "Component types implemented here", "list"),
    field("file", "Implementation location"),
    field("team", "Responsible team")
  ] },
  requirements: { noun: "Requirement", fields: [
    field("title", "Title", "text", true),
    field("story", "User story", "story"),
    field("markdown", "Description", "markdown"),
    field("criteria", "Acceptance criteria", "criteria")
  ] },
  scenarios: { noun: "Scenario", fields: [
    field("source", "Source of stimulus", "text", true),
    field("stimulus", "Stimulus", "text", true),
    field("environment", "Environment", "text", true),
    field("artifact", "Affected artifact", "text", true),
    field("response", "Expected response", "text", true),
    field("measure", "Response measure", "text", true),
    field("workload", "Workload for evidence", "workload"),
    field("milestone", "Output milestone", "milestone"),
    field("parent", "Parent utility goal", "id"),
    field("priority", "Stakeholder priority"),
    field("difficulty", "Estimated difficulty")
  ], extensions: [
    field("title", "Title"),
    field("quality", "Quality attribute"),
    field("requirement", "Functional requirement", "id"),
    field("metric", "Metric", "metric"),
    field("threshold", "Target", "number"),
    field("deadlineMs", "Deadline (ms)", "number"),
    field("rationale", "Reason for the target")
  ] },
  decisions: { noun: "Decision", fields: [
    field("driver", "Driving quality attribute scenario", "scenario"),
    field("alternatives", "Alternatives considered", "text", true),
    field("choice", "Decision", "text", true),
    field("evidence", "Evidence and assumptions"),
    field("consequences", "Tradeoffs and risks"),
    field("owner", "Decision owner"),
    field("revisit", "When to revisit")
  ] }
};

// js/architecture-studio/studio-dsl-review.mjs
var codecs = { integer: number, number, list: listOf(reference), text, markdown: text };
var capitalized = (key) => key[0].toUpperCase() + key.slice(1);
function reviewField({ key, type, required: required5 }) {
  if (type === "story") return slot("Story", key, record([], storyParts.map(reviewField)));
  if (type === "criteria") {
    const fields = [...criterionParts.map(reviewField), property("Markdown", "markdown", text)];
    return slot("Criterion", key, record([id()], fields), { repeat: true, empty: "Criteria" });
  }
  return property(capitalized(key), key, codecs[type] ?? reference, { required: required5 });
}
var reviewGrammar = record([], Object.entries(reviewSections).map(([key, { noun, fields, extensions = [] }]) => slot(noun, key, record([id()], [...fields, ...extensions].map(reviewField)), { repeat: true, empty: capitalized(key) })));

// js/architecture-studio/studio-dsl-structure.mjs
var many3 = { required: true, repeat: true };
var repeated = (empty) => ({ repeat: true, empty });
var required3 = { required: true };
var typedId = (key, domain) => [id(), ":", id(key, domain)];
var crash = record(["At", ["atMs", milliseconds], "For", ["forMs", milliseconds]]);
var component = record(typedId("type", "componentType"), [
  property("Host", "host", symbolReference("host")),
  property("WaitingCapacity", "queue", number),
  property("Stream", "streamId", text),
  property("MeanFailure", "mttfMs", nullable(milliseconds, "never")),
  property("Startup", "startupMs", milliseconds),
  slot("Crash", "crashes", crash, repeated("Crashes"))
], { optionalBody: true });
var binding = record([id("role", "assemblyHostRole"), "To", id("host", "host")]);
var occurrence = mapped(
  record(typedId("definition", "representation"), [slot("Bind", "bindings", binding, many3)], { optionalBody: true }),
  ({ bindings, ...value }, _note, { locations }, path2) => {
    const hosts = /* @__PURE__ */ new Map();
    for (const [index, { role: role3, host: host2 }] of bindings.entries()) {
      const authored2 = `${path2}.bindings[${index}]`;
      if (hosts.has(role3)) fail(`Bind ${role3} only once for this occurrence.`, locations.get(authored2), `${path2}.hosts.${role3}`);
      hosts.set(role3, host2);
      locations.copyPrefix(`${authored2}.host`, `${path2}.hosts.${role3}`);
    }
    return { ...value, hosts: Object.fromEntries(hosts) };
  },
  ({ hosts, ...value }) => ({ ...value, bindings: Object.entries(hosts).map(([role3, host2]) => ({ role: role3, host: host2 })) })
);
var attachment = record([id("endpoint", "attachmentEndpoint"), "To", id("role", "connectorRole")]);
function scopedAttachments(codec) {
  return {
    forms: codec.forms.map((form) => ({ ...form, slots: [...form.slots, slot("Attachment", "scopeAttachments", connectorAttachment, many3)] })),
    read(note, context, path2) {
      const direct = note.body?.filter((statement) => keyword(statement.name, "Attachment")) ?? [];
      if (!direct.length) return codec.read(note, context, path2);
      const connectors = new Map(note.body.filter((statement) => keyword(statement.name, "Connector")).map((statement) => [statement.args[0]?.value, statement]));
      const pending = /* @__PURE__ */ new Map();
      for (const [index, statement] of direct.entries()) {
        const authored2 = `${fieldPath(path2, "scopeAttachments")}[${index}]`;
        const { role: role3 } = connectorAttachment.read(statement, context, authored2);
        const connector2 = connectors.get(role3.slice(0, role3.lastIndexOf(".")));
        if (!connector2) fail(`No connector in this scope declares ${role3}.`, context.locations.get(`${authored2}.role`), authored2);
        const queued = pending.get(connector2) ?? [];
        queued.push(statement);
        pending.set(connector2, queued);
      }
      const body = note.body.filter((statement) => !keyword(statement.name, "Attachment")).map((statement) => {
        if (!pending.has(statement)) return statement;
        return { ...statement, body: [...statement.body ?? [], ...pending.get(statement)] };
      });
      return codec.read({ ...note, body }, context, path2);
    },
    write: codec.write
  };
}
var connectorFields = record([id()], [
  property("Role", "roles", alternatives("source", "destination"), many3),
  property("Mode", "mode", alternatives("queue", "call", "dispatch"), required3),
  property("Delay", "delayMs", milliseconds, required3),
  property("Weight", "weight", number),
  slot("Attachment", "attachments", attachment, many3)
]);
var connector = mapped(connectorFields, ({ id: id3, roles, attachments, ...value }, note, { locations }, path2) => {
  if (roles.length !== 2 || !roles.includes("source") || !roles.includes("destination")) {
    fail("Declare Role source and Role destination exactly once on this connector.", note.at, `${path2}.roles`);
  }
  const endpoints = {};
  for (const [index, { endpoint, role: role3 }] of attachments.entries()) {
    const authored2 = `${path2}.attachments[${index}]`;
    const field2 = role3 === `${id3}.source` ? "from" : role3 === `${id3}.destination` ? "to" : null;
    if (!field2) fail(`Attach to ${id3}.source or ${id3}.destination.`, locations.get(`${authored2}.role`), authored2);
    if (Object.hasOwn(endpoints, field2)) fail(`The role ${role3} already has an attachment.`, locations.get(authored2), authored2);
    endpoints[field2] = endpoint;
    locations.copyPrefix(`${authored2}.endpoint`, `${path2}.${field2}`);
  }
  if (endpoints.from === void 0 || endpoints.to === void 0) {
    fail(`Attach an output to ${id3}.source and an input to ${id3}.destination.`, note.at, `${path2}.attachments`);
  }
  return { id: id3, ...endpoints, ...value };
}, ({ from, to, ...value }) => ({
  ...value,
  roles: ["source", "destination"],
  attachments: [{ endpoint: from, role: `${value.id}.source` }, { endpoint: to, role: `${value.id}.destination` }]
}));
var inputBoundary = record([id(), "Input", id("event", "event"), "To", id("to", "boundaryInput")]);
var outputBoundary = record([id(), "Output", id("event", "event"), "From", id("from", "boundaryOutput")]);
var boundary = {
  forms: [...inputBoundary.forms, ...outputBoundary.forms],
  read(note, context, path2) {
    const direction2 = note.args[1];
    if (keyword(direction2?.value, "Input")) return inputBoundary.read(note, context, path2);
    if (keyword(direction2?.value, "Output")) return outputBoundary.read(note, context, path2);
    fail("Choose Input or Output for this boundary.", direction2?.at ?? note.end, path2);
  },
  write(name, value) {
    return (Object.hasOwn(value, "to") ? inputBoundary : outputBoundary).write(name, value);
  }
};
var members = [
  slot("Component", "instances", component, many3),
  slot("Assembly", "assemblies", occurrence, repeated("Assemblies")),
  ...connectorDeclarations(connector)
];
var assemblyFields = record([id()], [
  property("Kind", "kind", alternatives("component", "connector"), required3),
  property("Label", "label", text),
  property("HostRole", "hostRoles", void 0, many3),
  slot("Boundary", "boundaries", boundary, many3),
  ...members
]);
var representation = scopedAttachments(splitConnectorDeclarations(mapped(assemblyFields, ({ boundaries, ...value }, _note, { locations }, path2) => {
  const ports = { inputs: [], outputs: [] };
  for (const [index, port2] of boundaries.entries()) {
    const list2 = Object.hasOwn(port2, "to") ? "inputs" : "outputs";
    const canonical = `${fieldPath(path2, list2)}[${ports[list2].length}]`;
    locations.copyPrefix(`${fieldPath(path2, "boundaries")}[${index}]`, canonical);
    ports[list2].push(port2);
  }
  return { ...value, ...ports };
}, ({ inputs, outputs, ...value }) => ({ ...value, boundaries: [...inputs, ...outputs] }))));
var styleRole = record([id("role", "styleRole"), ["members", listOf(symbolReference("styleMember"))]]);
var scopedRoleMembers = record([], [
  property("Members", "instances", listOf(symbolReference("styleMember")), required3),
  property("Boundary", "boundary", alternatives("open", "closed"))
]);
var styleFields = record(typedId("profile", "styleProfile"), [
  property("Version", "version", number),
  property("InAssembly", "inAssembly", symbolReference("occurrencePath")),
  property("Members", "simpleScope", listOf(symbolReference("styleMember"))),
  slot("Scope", "scope", scopedRoleMembers),
  slot("Role", "roles", styleRole, many3)
]);
var style = mapped(styleFields, ({ simpleScope, scope, roles, ...value }, note, { locations }, path2) => {
  if (simpleScope !== void 0 && scope !== void 0) fail("Choose Members or a Scope block for this style.", note.at, `${path2}.scope`);
  const roleMap = /* @__PURE__ */ new Map();
  for (const [index, role3] of roles.entries()) {
    if (roleMap.has(role3.role)) fail(`Set the style role ${role3.role} only once.`, locations.get(`${path2}.roles[${index}]`), `${path2}.roles`);
    roleMap.set(role3.role, role3.members);
  }
  const scopeValue = scope ?? simpleScope;
  return { ...value, ...scopeValue !== void 0 && { scope: scopeValue }, roles: Object.fromEntries(roleMap) };
}, ({ scope, roles, ...value }) => ({
  ...value,
  ...Array.isArray(scope) ? { simpleScope: scope } : { scope },
  roles: Object.entries(roles).map(([role3, members2]) => ({ role: role3, members: members2 }))
}));
var replicaSignature = [id(), "On", id("host", "physicalHost")];
var spareReplica = record(replicaSignature, [property("Standby", "standby", alternatives(true))], { optionalBody: true });
var plainReplica = record(replicaSignature);
var replica = {
  ...spareReplica,
  write: (name, value) => (value.standby === void 0 ? plainReplica : spareReplica).write(name, value)
};
var tacticFields = {
  "increase-waiting-capacity": [property("Instance", "instanceId", symbolReference("instancePath"), required3), property("Capacity", "capacity", number, required3)],
  "replicate-and-distribute": [
    property("Instance", "instanceId", symbolReference("instancePath"), required3),
    property("Ingress", "ingressConnectionId", symbolReference("ingressPath"), required3),
    slot("Replica", "replicas", replica, many3),
    property("DistinctHosts", "requireDistinctHosts", alternatives(true, false))
  ],
  "decouple-blocking": [
    property("Connection", "connectionId", symbolReference("callPath"), required3),
    property("Delay", "delayMs", milliseconds, required3),
    property("Capacity", "capacity", number, required3),
    property("Workload", "workloadId", symbolReference("workload"), required3),
    property("Branch", "branchCompletion", symbolReference("outputEndpoint"), required3),
    property("BranchDeadline", "branchDeadlineMs", milliseconds, required3)
  ]
};
function tacticCodec(name) {
  return record([id(), ":", ["tactic", alternatives(name)]], tacticFields[name]);
}
var tactic = {
  forms: Object.keys(tacticFields).flatMap((name) => tacticCodec(name).forms),
  read(note, context, path2) {
    const name = note.args[2]?.value;
    if (typeof name !== "string" || !Object.hasOwn(tacticFields, name.toLowerCase())) {
      fail("Choose increase-waiting-capacity, replicate-and-distribute, or decouple-blocking.", note.args[2]?.at ?? note.end, `${path2}.request.id`);
    }
    const { id: id3, tactic: tactic2, ...fields } = tacticCodec(name.toLowerCase()).read(note, context, path2);
    context.locations.copyPrefix(`${path2}.tactic`, `${path2}.request.id`);
    for (const key of Object.keys(fields)) context.locations.copyPrefix(`${path2}.${key}`, `${path2}.request.${key}`);
    return { id: id3, request: { id: tactic2, ...fields } };
  },
  write(name, { id: id3, request }) {
    const { id: tactic2, ...fields } = request;
    return tacticCodec(tactic2).write(name, { id: id3, tactic: tactic2, ...fields });
  }
};
var systemStructure = [
  ...members,
  slot("Style", "styleClaims", style, repeated("Styles")),
  slot("Review", "review", reviewGrammar),
  slot("Tactic", "tacticApplications", tactic, repeated("Tactics"))
];

// js/architecture-studio/studio-dsl-views.mjs
var required4 = { required: true };
var many4 = { required: true, repeat: true };
var repeat2 = (empty) => ({ repeat: true, empty });
var outage = record(["At", ["atMs", milliseconds], "For", ["forMs", milliseconds]]);
var host = record([id()], [
  property("Lanes", "slots", number, required4),
  property("Scheduling", "scheduling", alternatives("arrival", "priority", "deadline")),
  property("MeanFailure", "mttfMs", nullable(milliseconds, "never"), required4),
  property("MeanRepair", "mttrMs", nullable(milliseconds, "never"), required4),
  property("IdlePower", "idleW", watts, required4),
  property("ActivePower", "activeW", watts, required4),
  property("DownPower", "downW", watts, required4),
  property("Site", "site", symbolReference("site")),
  slot("Outage", "outages", outage, repeat2("Outages"))
]);
var placement = record([id("instance", "instance"), "To", id("host", "host")]);
var roleBinding = record([id("memberRole", "memberHostRole"), "To", id("host", "host")]);
var allocations = [slot("Allocate", "allocations", placement, many4), slot("Bind", "bindings", roleBinding, many4)];
var link = record([id()], [
  property("From", "from", symbolReference("physicalHost"), required4),
  property("To", "to", symbolReference("networkDestination"), required4),
  property("Latency", "latencyMs", milliseconds, required4),
  property("Bandwidth", "bandwidthMbps", measured(number, "Mbps"), required4),
  property("Bidirectional", "bidirectional", alternatives(true, false)),
  slot("Outage", "outages", outage, repeat2("Outages"))
]);
var bandwidth = measured(number, "Mbps");
var site = record([id()], [
  property("Latency", "latencyMs", milliseconds, required4),
  property("Bandwidth", "bandwidthMbps", bandwidth, required4)
]);
var siteLink = record([id()], [
  property("From", "from", symbolReference("site"), required4),
  property("To", "to", symbolReference("siteDestination"), required4),
  property("Latency", "latencyMs", milliseconds, required4),
  property("Bandwidth", "bandwidthMbps", bandwidth, required4),
  slot("Outage", "outages", outage, repeat2("Outages"))
]);
var eventSize = record([id("event", "event"), ["bytes", measured(number, "B")]]);
var deploymentFields = record([], [
  slot("Host", "hosts", host, many4),
  slot("Site", "sites", site, repeat2("Sites")),
  slot("SiteLink", "siteLinks", siteLink, repeat2("SiteLinks")),
  slot("Link", "networkLinks", link, repeat2("Links")),
  slot("EventSize", "eventSizeRecords", eventSize, repeat2("EventSizes")),
  ...allocations
]);
var deployment = mapped(deploymentFields, ({ eventSizeRecords, ...design }, _note, { locations }, path2) => {
  if (eventSizeRecords === void 0) return design;
  const sizes = /* @__PURE__ */ new Map();
  for (const [index, { event, bytes }] of eventSizeRecords.entries()) {
    const source = fieldPath(path2, `eventSizeRecords[${index}]`);
    const target = fieldPath(path2, `eventSizes.${event}`);
    if (sizes.has(event)) fail(`Give ${event} one payload size.`, locations.get(source), target);
    sizes.set(event, bytes);
    locations.copyPrefix(`${source}.bytes`, target);
  }
  return { ...design, eventSizes: Object.fromEntries(sizes) };
}, ({ eventSizes, ...design }) => ({
  ...design,
  ...eventSizes !== void 0 && { eventSizeRecords: Object.entries(eventSizes).map(([event, bytes]) => ({ event, bytes })) }
}));
var scopedDeployment = record([id()], [property("HostRole", "hostRoles", void 0, many4), ...allocations]);
var assertion = record([id("output", "outputEndpoint")], [
  property("Count", "count", number, required4),
  property("Within", "withinMs", milliseconds)
]);
var eventType2 = symbolReference("eventType");
var ofEventType = introduced("Is", eventType2);
var observation = record([id(), "At", id("output", "outputEndpoint"), ["event", ofEventType]], [
  property("Deadline", "deadlineMs", milliseconds),
  property("RequestClasses", "requestClasses", listOf(symbolReference("requestClass")))
], { optionalBody: true });
var completionOutput = record([id("output", "outputEndpoint"), ["event", ofEventType]]);
var arrivingEventType = record([id("event", "eventType"), ["share", percentage]]);
var workloadFields = record([id()], [
  property("Target", "target", symbolReference("inputEndpoint"), required4),
  slot("Completion", "completion", completionOutput, required4),
  property("Schedule", "schedule", alternatives("once", "periodic", "poisson"), required4),
  property("RequestClass", "requestClass", symbolReference("requestClass")),
  slot("Mix", "mix", arrivingEventType, { repeat: true }),
  property("Priority", "priority", number),
  property("Start", "startMs", milliseconds, required4),
  property("Interval", "intervalMs", nullable(milliseconds, "none")),
  property("Until", "untilMs", nullable(milliseconds, "none")),
  property("Deadline", "deadlineMs", milliseconds, required4),
  property("OnTime", "onTimeTarget", percentage),
  slot("Assert", "assertions", assertion, repeat2("Assertions")),
  slot("Observe", "observations", observation, repeat2("Observations"))
]);
var workload = mapped(workloadFields, (value, _note, { locations }, path2) => {
  const { output, event } = value.completion;
  const at = fieldPath(path2, "completion");
  locations.copyPrefix(`${at}.output`, at);
  if (event === void 0) return { ...value, completion: output };
  locations.copyPrefix(`${at}.event`, fieldPath(path2, "completionEvent"));
  return { ...value, completion: output, completionEvent: event };
}, ({ completion, completionEvent, ...value }) => ({ ...value, completion: { output: completion, event: completionEvent } }));
var experiment = record([], [
  property("Horizon", "horizonMs", milliseconds, required4),
  property("Replications", "replications", number, required4),
  property("Seed", "seed", number, required4),
  property("ObserveFrom", "observationStartMs", milliseconds),
  property("ObserveUntil", "observationEndMs", milliseconds)
]);
var workloads = record([], [
  slot("Workload", "workloads", workload, many4),
  slot("Experiment", "experiment", experiment, required4)
]);
var mostParents = 8;
var eventDeclaration = mapped(
  record([id(), ["parents", introduced("Is", commaSeparated(eventType2, mostParents))]]),
  ({ id: id3, parents = [] }) => ({ id: id3, parents }),
  ({ id: id3, parents }) => ({ id: id3, ...parents.length && { parents } })
);
var library = record([], [
  slot("Event", "eventTypes", eventDeclaration, { repeat: true }),
  slot("ComponentType", "types", behavior, many4),
  slot("ConnectorType", "connectorTypes", connectorDefinition, repeat2("ConnectorTypes")),
  slot("Representation", "assemblyLibrary", representation, repeat2("Representations"))
]);
var systemSections = [
  slot("Library", "librarySection", library),
  slot("Deployment", "deploymentSection", deployment),
  slot("Workloads", "workloadsSection", workloads)
];
var systemSectionNames = systemSections.map((section) => section.name);
var point = record([["name", text], "At", ["x", number], ["y", number]]);
var positions = mapped(
  record([["name", text]], [slot("Position", "positions", point, many4)]),
  ({ name, positions: positions2 }, _note, { locations }, path2) => {
    const points = /* @__PURE__ */ new Map();
    for (const [index, { name: member, x, y }] of positions2.entries()) {
      if (points.has(member)) fail("Position a member only once per view.", locations.get(`${path2}.positions[${index}]`), path2);
      points.set(member, { x, y });
    }
    return { name, points: Object.fromEntries(points) };
  },
  ({ name, points }) => ({ name, positions: Object.entries(points).map(([name2, point2]) => ({ name: name2, ...point2 })) })
);
var layout = mapped(record([], [slot("View", "views", positions, many4)]), ({ views }, _note, { locations }, path2) => {
  const result = /* @__PURE__ */ new Map();
  for (const [index, { name, points }] of views.entries()) {
    if (result.has(name)) fail("Declare a layout view only once.", locations.get(`${path2}.views[${index}]`), path2);
    result.set(name, points);
  }
  return Object.fromEntries(result);
}, (value) => ({ views: Object.entries(value).map(([name, points]) => ({ name, points })) }));
var system = scopedAttachments(splitConnectorDeclarations(record([["title", text]], [...systemStructure, ...systemSections, slot("Layout", "diagramLayout", layout)])));
function viewGrammar({ kind: kind2, assembly }) {
  if (kind2 === "topology") return assembly ? ["Representation", representation] : ["System", system];
  if (kind2 === "deployment") return ["Deployment", assembly ? scopedDeployment : deployment];
  if (kind2 === "behavior") return ["Behavior", behavior];
  if (kind2 === "connector") return ["ConnectorType", connectorDefinition];
  if (kind2 === "workload") return ["Workloads", workloads];
  if (kind2 === "library") return ["Library", library];
  return void 0;
}

// js/architecture-studio/studio-dsl-codec.mjs
var rootView = { kind: "topology" };
var possibleExtraSection = new RegExp(`\\b(?:${systemSectionNames.join("|")})\\b`, "i");
function ownerOf(model, view) {
  if (view.assembly === void 0) return { owner: model, path: "" };
  const position = (model.assemblyLibrary ?? []).findIndex((item) => item.id === view.assembly);
  if (position < 0) throw new ArchitectureDslError(`The assembly definition ${view.assembly} is unavailable.`);
  return { owner: model.assemblyLibrary[position], path: `assemblyLibrary[${position}]` };
}
function typeIndex(model, view) {
  const position = model.types.findIndex((type) => type.id === view.typeId);
  if (position < 0) throw new ArchitectureDslError(`The component type ${view.typeId} is unavailable.`);
  return position;
}
function connectorTypeIndex(model, view) {
  const position = (model.connectorTypes ?? []).findIndex((type) => type.id === view.typeId);
  if (position < 0) throw new ArchitectureDslError(`The connector type ${view.typeId} is unavailable.`);
  return position;
}
function definitionOf(model, view) {
  if (view.kind === "behavior") return { collection: "types", position: typeIndex(model, view), declaration: "Behavior", noun: "component" };
  if (view.kind === "connector") {
    return { collection: "connectorTypes", position: connectorTypeIndex(model, view), declaration: "ConnectorType", noun: "connector type" };
  }
  return null;
}
function deploymentData(model, view) {
  const { owner: owner2 } = ownerOf(model, view);
  const resources = owner2 === model ? {
    hosts: model.hosts,
    sites: model.sites,
    siteLinks: model.siteLinks,
    networkLinks: model.networkLinks,
    eventSizes: model.eventSizes
  } : { id: owner2.id, hostRoles: owner2.hostRoles };
  return {
    ...resources,
    allocations: owner2.instances.map(({ id: id3, host: host2 }) => ({ instance: id3, host: host2 })),
    bindings: (owner2.assemblies ?? []).flatMap(({ id: id3, hosts }) => Object.entries(hosts).map(([role3, host2]) => ({ memberRole: `${id3}.${role3}`, host: host2 })))
  };
}
function sourceData(model, view) {
  const definition = definitionOf(model, view);
  if (definition) return model[definition.collection][definition.position];
  if (view.kind === "deployment") return deploymentData(model, view);
  if (view.kind === "topology" && view.assembly) return ownerOf(model, view).owner;
  if (view.kind === "topology" && view.notation === "document") {
    return {
      ...model,
      instances: model.instances.map((instance) => ({ ...instance, host: void 0 })),
      assemblies: model.assemblies?.map((assembly) => ({ ...assembly, hosts: {} })),
      librarySection: model,
      deploymentSection: deploymentData(model, {}),
      workloadsSection: model
    };
  }
  if (view.kind === "topology") return { ...model, diagramLayout: void 0 };
  return model;
}
function grammarFor(view) {
  const grammar = viewGrammar(view);
  if (!grammar) throw new ArchitectureDslError("Choose Architecture, Deployment, Behavior, Workloads, or Library.");
  return grammar;
}
function printArchitectureDsl(model, view = rootView) {
  const [declaration, grammar] = grammarFor(view);
  return formatDsl(grammar.write(declaration, sourceData(model, view)));
}
function architectureDslUsesFullDocument(view, source) {
  if (view?.kind !== "topology" || view.assembly !== void 0 || typeof source !== "string" || !possibleExtraSection.test(source)) return false;
  try {
    const [system2, extra] = parseDslSyntax(source);
    return !extra && keyword(system2?.name, "System") && Boolean(system2.body?.some((declaration) => systemSectionNames.some((section) => keyword(declaration.name, section))));
  } catch (error) {
    if (!(error instanceof ArchitectureDslError)) throw error;
    return false;
  }
}
function setOptional(owner2, key, value) {
  if (value === void 0) delete owner2[key];
  else owner2[key] = value;
}
function initializeInstances(owner2, previous, firstHost) {
  const oldInstances = new Map(previous.map((item) => [item.id, item]));
  for (const item of owner2.instances) {
    const old = oldInstances.get(item.id);
    item.host ??= old?.host ?? firstHost;
    item.queue ??= old?.queue ?? 8;
  }
}
function applyRepresentation(model, view, parsed, locations) {
  const { owner: owner2, path: path2 } = ownerOf(model, view);
  if (parsed.id !== view.assembly) {
    fail(`This view edits Representation ${view.assembly}. Rename definitions in the Library or the diagram.`, locations.get(`${path2}.id`), `${path2}.id`);
  }
  const oldInstances = owner2.instances;
  for (const key of ["id", "kind", "label", "hostRoles", "inputs", "outputs", "instances", "connections", "assemblies", "connectorInstances"]) {
    setOptional(owner2, key, parsed[key]);
  }
  initializeInstances(owner2, oldInstances, owner2.hostRoles[0]);
}
function applyLibrary(model, { eventTypes, types, assemblyLibrary, connectorTypes }) {
  const oldDefinitions = new Map((model.assemblyLibrary ?? []).map((item) => [item.id, item]));
  setOptional(model, "eventTypes", eventTypes);
  model.types = types;
  setOptional(model, "connectorTypes", connectorTypes);
  setOptional(model, "assemblyLibrary", assemblyLibrary);
  for (const definition of model.assemblyLibrary ?? []) {
    const old = oldDefinitions.get(definition.id);
    initializeInstances(definition, old?.instances ?? [], definition.hostRoles[0]);
  }
}
function applyWorkloads(model, parsed) {
  model.workloads = parsed.workloads.map((workload2) => ({ intervalMs: null, untilMs: null, ...workload2 }));
  model.experiment = parsed.experiment;
}
function applyAllocations(owner2, rows2, locations, parsePath, ownerPath) {
  const indexOf = new Map(owner2.instances.map((item, index) => [item.id, index]));
  const seen = /* @__PURE__ */ new Set();
  for (const [position, { instance, host: host2 }] of rows2.entries()) {
    const authored2 = `${parsePath}allocations[${position}]`;
    const index = indexOf.get(instance);
    if (index === void 0) fail(`No component ${instance} is declared in this scope.`, locations.get(`${authored2}.instance`), authored2);
    if (seen.has(instance)) fail(`Allocate ${instance} only once.`, locations.get(authored2), authored2);
    seen.add(instance);
    owner2.instances[index].host = host2;
    locations.copyPrefix(`${authored2}.host`, `${ownerPath}instances[${index}].host`);
  }
}
function applyBindings(model, owner2, rows2, locations, parsePath, ownerPath) {
  const indexOf = new Map((owner2.assemblies ?? []).map((item, index) => [item.id, index]));
  const seen = /* @__PURE__ */ new Set();
  for (const [position, { memberRole, host: host2 }] of rows2.entries()) {
    const authored2 = `${parsePath}bindings[${position}]`;
    const [member, role3, extra] = memberRole.split(".");
    const index = indexOf.get(member);
    const occurrence2 = owner2.assemblies?.[index];
    const definition = model.assemblyLibrary?.find((item) => item.id === occurrence2?.definition);
    if (!role3 || extra !== void 0 || !definition?.hostRoles.includes(role3)) {
      fail(`No assembly host role ${memberRole} is declared in this scope.`, locations.get(`${authored2}.memberRole`), authored2);
    }
    if (seen.has(memberRole)) fail(`Bind ${memberRole} only once.`, locations.get(authored2), authored2);
    seen.add(memberRole);
    occurrence2.hosts[role3] = host2;
    locations.copyPrefix(`${authored2}.host`, `${ownerPath}assemblies[${index}].hosts.${role3}`);
  }
}
function applyDeployment(model, view, parsed, locations, embeddedPath) {
  const { owner: owner2, path: path2 } = ownerOf(model, view);
  if (view.assembly && parsed.id !== view.assembly) {
    fail(`This view edits Deployment ${view.assembly}.`, locations.get(`${path2}.id`), `${path2}.id`);
  }
  const authoredPath = embeddedPath ?? path2;
  const parsePath = authoredPath ? `${authoredPath}.` : "";
  const ownerPath = path2 ? `${path2}.` : "";
  if (view.assembly) owner2.hostRoles = parsed.hostRoles;
  else {
    owner2.hosts = parsed.hosts;
    for (const key of ["sites", "siteLinks", "networkLinks", "eventSizes"]) setOptional(owner2, key, parsed[key]);
  }
  applyAllocations(owner2, parsed.allocations, locations, parsePath, ownerPath);
  applyBindings(model, owner2, parsed.bindings, locations, parsePath, ownerPath);
}
function rejectConflictingPlacements(structure, deployment2, locations) {
  const inlineHosts = /* @__PURE__ */ new Map();
  for (const [index, { id: id3, host: host2 }] of structure.instances.entries()) {
    if (host2 !== void 0) inlineHosts.set(id3, { host: host2, path: `instances[${index}].host` });
  }
  for (const [index, occurrence2] of (structure.assemblies ?? []).entries()) {
    for (const [role3, host2] of Object.entries(occurrence2.hosts)) {
      inlineHosts.set(`${occurrence2.id}.${role3}`, { host: host2, path: `assemblies[${index}].hosts.${role3}` });
    }
  }
  const placed = [
    ...deployment2.allocations.map(({ instance, host: host2 }, index) => ({ key: instance, host: host2, path: `deploymentSection.allocations[${index}].host` })),
    ...deployment2.bindings.map(({ memberRole, host: host2 }, index) => ({ key: memberRole, host: host2, path: `deploymentSection.bindings[${index}].host` }))
  ];
  for (const { key, host: host2, path: path2 } of placed) {
    const earlier2 = inlineHosts.get(key);
    if (earlier2 && earlier2.host !== host2) {
      const { line } = locations.get(earlier2.path);
      fail(`${key} is assigned to ${earlier2.host} on line ${line} and to ${host2} here. Use one declaration or make the hosts agree.`, locations.get(path2), path2);
    }
  }
}
function applySystem(model, parsed, locations, completeDocument) {
  const { librarySection, deploymentSection, workloadsSection } = parsed;
  if (completeDocument || parsed.diagramLayout !== void 0) setOptional(model, "diagramLayout", parsed.diagramLayout);
  if (deploymentSection) rejectConflictingPlacements(parsed, deploymentSection, locations);
  if (librarySection) {
    locations.copyPrefix("librarySection.eventTypes", "eventTypes");
    locations.copyPrefix("librarySection.types", "types");
    locations.copyPrefix("librarySection.connectorTypes", "connectorTypes");
    locations.copyPrefix("librarySection.assemblyLibrary", "assemblyLibrary");
    applyLibrary(model, librarySection);
  }
  const oldInstances = model.instances;
  for (const key of ["title", "instances", "connections", "assemblies", "styleClaims", "tacticApplications", "connectorInstances", "review"]) {
    setOptional(model, key, parsed[key]);
  }
  initializeInstances(model, oldInstances, (deploymentSection?.hosts ?? model.hosts)[0]?.id);
  if (deploymentSection) {
    locations.copyPrefix("deploymentSection.hosts", "hosts");
    for (const key of ["sites", "siteLinks", "networkLinks"]) locations.copyPrefix(`deploymentSection.${key}`, key);
    locations.copyPrefix("deploymentSection.eventSizes", "eventSizes");
    applyDeployment(model, rootView, deploymentSection, locations, "deploymentSection");
  }
  if (workloadsSection) {
    locations.copyPrefix("workloadsSection.workloads", "workloads");
    locations.copyPrefix("workloadsSection.experiment", "experiment");
    applyWorkloads(model, workloadsSection);
  }
}
function applyView(model, view, parsed, locations) {
  if (view.kind === "deployment") applyDeployment(model, view, parsed, locations);
  else if (view.kind === "workload") applyWorkloads(model, parsed);
  else if (view.kind === "library") applyLibrary(model, parsed);
  else if (definitionOf(model, view)) {
    const { collection, position, declaration, noun } = definitionOf(model, view);
    if (parsed.id !== view.typeId) {
      const path2 = `${collection}[${position}].id`;
      fail(`This view edits ${declaration} ${view.typeId}. Rename the ${noun} in the Library or the diagram.`, locations.get(path2), path2);
    }
    model[collection][position] = parsed;
  } else if (view.assembly) applyRepresentation(model, view, parsed, locations);
  else applySystem(model, parsed, locations, view.notation === "document");
}
function sameDesign(left, right) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object" || Array.isArray(left) !== Array.isArray(right)) return false;
  if (Array.isArray(left)) return left.length === right.length && left.every((value, index) => sameDesign(value, right[index]));
  const keys = /* @__PURE__ */ new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => sameDesign(left[key], right[key]));
}
function applyViewSource(model, view = rootView, source, validate) {
  return readView(model, view, parseDslSyntax(source), validate);
}
function readDesignStatement(root, validate) {
  for (const name of systemSectionNames) {
    if (!root?.body?.some((child) => keyword(child.name, name))) {
      throw new ArchitectureDslError(`A complete System needs a ${name} block.`, root?.at);
    }
  }
  const model = readView({ version: 1, instances: [] }, documentView, [root], validate);
  if (byteLength(JSON.stringify(model)) > maximumDesignBytes) throw new ArchitectureDslError("Choose a design smaller than 512 KB.", root.at);
  return model;
}
var documentView = { kind: "topology", notation: "document" };
function parseDocument(source, validate) {
  const [root, extra] = parseDslSyntax(source, maximumFileLength);
  if (extra) throw new ArchitectureDslError("Keep one System block in a design file.", extra.at);
  return readDesignStatement(root, validate);
}
function readView(model, view, statements, validate) {
  const [declaration, grammar] = grammarFor(view);
  const root = statements[0];
  if (!root || !keyword(root.name, declaration)) throw new ArchitectureDslError(`Start this view with ${declaration}.`, root?.at);
  if (statements.length > 1) throw new ArchitectureDslError(`Keep one ${declaration} block in this view.`, statements[1].at);
  const definition = definitionOf(model, view);
  const path2 = definition ? `${definition.collection}[${definition.position}]` : ownerOf(model, view).path;
  const locations = new DslLocations();
  locations.set("", root.at);
  const parsed = grammar.read(root, { locations }, path2);
  const next = structuredClone(model);
  applyView(next, view, parsed, locations);
  const [issue] = validate(next);
  if (issue) fail(issue.message, locations.get(issue.path), issue.path);
  return sameDesign(model, next) ? model : next;
}

// js/architecture-studio/model.mjs
var VERSION = 1;
var MAX_TIME_MS = 1e12;
var MAX_HORIZON_MS = 8e9;
var MAX_FILE_LENGTH = 512 * 1024;
var ID = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ADDRESS = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var MODES = ["queue", "call", "dispatch"];
var SCHEDULES = ["once", "periodic", "poisson"];
var SCHEDULING_POLICIES = ["arrival", "priority", "deadline"];
var monitoringEvents = Object.freeze({ ping: "Ping", echo: "Echo", heartbeat: "Heartbeat" });
var WATCH_METHODS = ["ping-echo", "heartbeat"];
var ON_FAILURE = ["restart", "report"];
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isId(value) {
  return typeof value === "string" && ID.test(value);
}
function rows(list2, path2, report, limit = 32) {
  if (!Array.isArray(list2) || list2.length > limit) {
    report(path2, `Enter a list with at most ${limit} items.`);
    return [];
  }
  const entries = [];
  for (const [index, row4] of list2.entries()) {
    const itemPath = `${path2}[${index}]`;
    if (isRecord(row4)) entries.push([row4, itemPath]);
    else report(itemPath, "Enter an object.");
  }
  return entries;
}
function indexById(entries, report) {
  const indexed = /* @__PURE__ */ new Map();
  for (const [row4, path2] of entries) {
    if (!isId(row4.id)) report(`${path2}.id`, "Use an identifier up to 40 characters that starts with a letter and contains only letters, digits, underscores, or hyphens.");
    else if (indexed.has(row4.id)) report(`${path2}.id`, `The identifier ${row4.id} is already in use here.`);
    else indexed.set(row4.id, row4);
  }
  return indexed;
}
function checkInteger(value, min, max, path2, report) {
  if (!Number.isInteger(value) || value < min || value > max) {
    report(path2, `Enter a whole number from ${min} to ${max}.`);
  }
}
function checkQuantity(value, path2, report, { positive = false, max = MAX_TIME_MS } = {}) {
  if (!Number.isFinite(value) || value < 0 || positive && value === 0 || value > max) {
    report(path2, `Enter a finite number ${positive ? "greater than zero" : "at least zero"} and at most ${max}.`);
  }
}
function checkPorts(list2, path2, report) {
  const ports = rows(list2, path2, report);
  for (const [port2, portPath] of ports) {
    if (!isId(port2.event)) report(`${portPath}.event`, "Enter a valid event type identifier.");
  }
  return indexById(ports, report);
}
function checkHandler(handler2, path2, definition, report) {
  const alternatives2 = rows(handler2.outcomes, `${path2}.outcomes`, report, 24);
  let mass = 0;
  for (const [outcome2, item] of alternatives2) {
    checkQuantity(outcome2.probability, `${item}.probability`, report, { max: 1 });
    checkQuantity(outcome2.durationMs, `${item}.durationMs`, report);
    mass += typeof outcome2.probability === "number" ? outcome2.probability : 0;
    if (outcome2.nextState !== void 0 && !definition.states.has(outcome2.nextState)) {
      report(`${item}.nextState`, "Choose a declared component state.");
    }
    if (outcome2.timers !== void 0) {
      for (const [timer2, timerPath] of rows(outcome2.timers, `${item}.timers`, report)) {
        if (!definition.inputs.has(timer2.input)) report(`${timerPath}.input`, "Choose a local input port.");
        checkQuantity(timer2.delayMs, `${timerPath}.delayMs`, report);
      }
    }
    if (!Array.isArray(outcome2.emit) || outcome2.emit.length > 32) {
      report(`${item}.emit`, "Enter a list of up to 32 output port identifiers.");
      continue;
    }
    for (const output of outcome2.emit) {
      if (!definition.outputs.has(output)) report(`${item}.emit`, "Each emission must name an output port on this component type.");
    }
  }
  if (Math.abs(mass - 1) > 1e-9) report(`${path2}.outcomes`, "Alternative probabilities must sum to 1.");
}
function checkStates(type, path2, report) {
  const states = /* @__PURE__ */ new Set();
  if (type.states !== void 0 && (!Array.isArray(type.states) || type.states.length > 32)) {
    report(`${path2}.states`, "Enter up to 32 state identifiers.");
  } else {
    for (const state of type.states ?? []) {
      if (!isId(state) || states.has(state)) report(`${path2}.states`, "Use unique state identifiers.");
      else states.add(state);
    }
  }
  if ((states.size || type.initialState !== void 0) && !states.has(type.initialState)) {
    report(`${path2}.initialState`, "Choose a declared initial state.");
  }
  return states;
}
var isTime = (value, minimum) => Number.isFinite(value) && value >= minimum && value <= MAX_TIME_MS;
function checkPortChoice(ports, id3, event, path2, message, report) {
  if (ports.get(id3)?.event !== event) report(path2, message);
}
function checkWatch(watch2, path2, { inputs, outputs }, report) {
  if (!isRecord(watch2)) {
    report(path2, "Enter the watchdog's Watch settings.");
    return;
  }
  const { method, intervalMs, timeoutMs } = watch2;
  if (!WATCH_METHODS.includes(method)) report(`${path2}.method`, "Choose ping/echo or heartbeat.");
  if (!ON_FAILURE.includes(watch2.onFailure)) report(`${path2}.onFailure`, "Choose to restart the component or to report only.");
  const timed = ["intervalMs", "timeoutMs"].filter((key) => {
    if (isTime(watch2[key], Number.MIN_VALUE)) return true;
    report(`${path2}.${key}`, "Enter a time above 0 ms.");
    return false;
  });
  if (timed.length === 2 && method === "ping-echo" && timeoutMs >= intervalMs) {
    report(`${path2}.timeoutMs`, "For ping/echo, enter a timeout shorter than the interval.");
  }
  if (timed.length === 2 && method === "heartbeat" && timeoutMs <= intervalMs) {
    report(`${path2}.timeoutMs`, "For heartbeat, enter a timeout longer than the interval.");
  }
  if (method === "ping-echo") {
    checkPortChoice(outputs, watch2.output, monitoringEvents.ping, `${path2}.output`, "Choose an output with event Ping.", report);
    checkPortChoice(inputs, watch2.input, monitoringEvents.echo, `${path2}.input`, "Choose an input with event Echo.", report);
  } else if (method === "heartbeat") {
    if (watch2.output !== void 0) report(`${path2}.output`, "A heartbeat watchdog only receives. Remove its output.");
    checkPortChoice(inputs, watch2.input, monitoringEvents.heartbeat, `${path2}.input`, "Choose an input with event Heartbeat.", report);
  }
}
function checkHeartbeats(list2, path2, outputs, report) {
  const used = /* @__PURE__ */ new Set();
  for (const [routine, item] of rows(list2, path2, report)) {
    checkPortChoice(outputs, routine.output, monitoringEvents.heartbeat, `${item}.output`, "Choose an output with event Heartbeat.", report);
    if (used.has(routine.output)) report(`${item}.output`, "Give each output one Heartbeat routine.");
    used.add(routine.output);
  }
}
var isWritten = (value) => typeof value === "string" && value.trim() !== "";
function checkPurpose(purpose, path2, report) {
  if (purpose === void 0) return;
  if (!isWritten(purpose)) report(path2, "Write the purpose, or leave it out.");
  else if (purpose.length > responsibilityLimits.purpose) {
    report(path2, `Write the purpose in at most ${responsibilityLimits.purpose} characters.`);
  }
}
function checkResponsibilities(list2, path2, report) {
  if (list2 === void 0) return;
  if (Array.isArray(list2) && list2.length > responsibilityLimits.count) {
    report(path2, `List at most ${responsibilityLimits.count} responsibilities.`);
    return;
  }
  for (const [responsibility2, item] of rows(list2, path2, report)) {
    if (!responsibilityKinds.includes(responsibility2.kind)) report(`${item}.kind`, "Choose knows, does or decides.");
    if (!isWritten(responsibility2.text)) report(`${item}.text`, "Write what the component must know, do or decide.");
    else if (responsibility2.text.length > responsibilityLimits.text) {
      report(`${item}.text`, `Write the responsibility in at most ${responsibilityLimits.text} characters.`);
    }
  }
}
function checkTypes(types, report) {
  indexById(types, report);
  const definitions = /* @__PURE__ */ new Map();
  for (const [type, path2] of types) {
    const inputs = checkPorts(type.inputs, `${path2}.inputs`, report);
    const outputs = checkPorts(type.outputs, `${path2}.outputs`, report);
    for (const id3 of inputs.keys()) {
      if (outputs.has(id3)) report(`${path2}.outputs`, `Use distinct identifiers for inputs and outputs. Both have ${id3}.`);
    }
    const states = checkStates(type, path2, report);
    const handlers = /* @__PURE__ */ new Set();
    const guards = /* @__PURE__ */ new Set();
    for (const [handler2, item] of rows(type.handlers, `${path2}.handlers`, report)) {
      if (!inputs.has(handler2.input)) report(`${item}.input`, "Choose an input port on this component type.");
      if (handler2.state !== void 0 && !states.has(handler2.state)) report(`${item}.state`, "Choose a declared guard state.");
      if (handler2.requestClass !== void 0 && !isId(handler2.requestClass)) {
        report(`${item}.requestClass`, "Enter a valid request class identifier.");
      }
      const guard = JSON.stringify([handler2.input, handler2.state, handler2.event, handler2.requestClass]);
      if (guards.has(guard)) report(`${item}.input`, "Use one handler for each input and guard. Put its alternatives in that handler.");
      guards.add(guard);
      checkHandler(handler2, item, { inputs, outputs, states }, report);
      handlers.add(handler2.input);
    }
    if (type.watch !== void 0) checkWatch(type.watch, `${path2}.watch`, { inputs, outputs }, report);
    if (type.heartbeats !== void 0) checkHeartbeats(type.heartbeats, `${path2}.heartbeats`, outputs, report);
    checkPurpose(type.purpose, `${path2}.purpose`, report);
    checkResponsibilities(type.responsibilities, `${path2}.responsibilities`, report);
    definitions.set(type.id, { inputs, outputs, handlers, watchdog: type.watch !== void 0 });
  }
  return definitions;
}
function checkHosts(hosts, report) {
  for (const [host2, path2] of hosts) {
    checkInteger(host2.slots, 1, 64, `${path2}.slots`, report);
    if (host2.scheduling !== void 0 && !SCHEDULING_POLICIES.includes(host2.scheduling)) {
      report(`${path2}.scheduling`, "Choose first come, first served, fixed priority or earliest deadline first.");
    }
    if (host2.mttfMs !== null || host2.mttrMs !== null) {
      checkQuantity(host2.mttfMs, `${path2}.mttfMs`, report, { positive: true });
      checkQuantity(host2.mttrMs, `${path2}.mttrMs`, report, { positive: true });
    }
    for (const field2 of ["idleW", "activeW", "downW"]) {
      checkQuantity(host2[field2], `${path2}.${field2}`, report, { max: 1e9 });
    }
    if (host2.outages !== void 0) checkSetTimes(host2.outages, `${path2}.outages`, report, "Outages of one host must not overlap.");
  }
  return indexById(hosts, report);
}
function checkSetTimes(outages, path2, report, overlap) {
  const valid = [];
  for (const [outage2, itemPath] of rows(outages, path2, report, 16)) {
    checkQuantity(outage2.atMs, `${itemPath}.atMs`, report);
    checkQuantity(outage2.forMs, `${itemPath}.forMs`, report, { positive: true });
    if (Number.isFinite(outage2.atMs) && outage2.atMs >= 0 && Number.isFinite(outage2.forMs) && outage2.forMs > 0) {
      valid.push({ outage: outage2, itemPath });
    }
  }
  valid.sort((first2, second) => first2.outage.atMs - second.outage.atMs);
  for (let index = 1; index < valid.length; index += 1) {
    const { atMs, forMs } = valid[index - 1].outage;
    if (valid[index].outage.atMs < atMs + forMs) report(valid[index].itemPath, overlap);
  }
}
function indexPorts(instances, types, hosts, report) {
  indexById(instances, report);
  const inputs = /* @__PURE__ */ new Map();
  const outputs = /* @__PURE__ */ new Map();
  const streams = /* @__PURE__ */ new Set();
  for (const [instance, path2] of instances) {
    const definition = types.get(instance.type);
    if (!definition) report(`${path2}.type`, "Choose an existing component type.");
    if (!hosts.has(instance.host)) report(`${path2}.host`, "Choose an existing host.");
    checkInteger(instance.queue, 0, 1e4, `${path2}.queue`, report);
    if (instance.mttfMs !== void 0 && instance.mttfMs !== null && !isTime(instance.mttfMs, Number.MIN_VALUE)) {
      report(`${path2}.mttfMs`, "Enter a mean time to failure above 0 ms, or leave it empty for a component that never crashes.");
    }
    if (instance.startupMs !== void 0 && !isTime(instance.startupMs, 0)) report(`${path2}.startupMs`, "Enter a startup time of 0 ms or more.");
    if (instance.standby !== void 0 && instance.standby !== true) report(`${path2}.standby`, "Mark a warm spare with true, or leave the mark out.");
    if (instance.crashes !== void 0) checkSetTimes(instance.crashes, `${path2}.crashes`, report, "Crashes of one component must not overlap.");
    const stream = instance.streamId ?? instance.id;
    if (instance.streamId !== void 0 && (typeof stream !== "string" || !stream || stream.length > 512)) {
      report(`${path2}.streamId`, "Use a stable routing or behavior stream identity up to 512 characters.");
    } else if (streams.has(stream)) {
      report(`${path2}.streamId`, "Each instance must have a distinct behavior stream identity.");
    }
    streams.add(stream);
    if (!definition || !isId(instance.id)) continue;
    for (const [id3, port2] of definition.inputs) {
      inputs.set(`${instance.id}.${id3}`, { event: port2.event, typeId: instance.type, hasHandler: definition.handlers.has(id3) });
    }
    for (const [id3, port2] of definition.outputs) outputs.set(`${instance.id}.${id3}`, port2);
  }
  return { inputs, outputs };
}
function missingHandlerIssue(path2, endpoint, typeId, portId, event) {
  return {
    path: path2,
    missingHandler: { endpoint, typeId, portId, event },
    message: `${endpoint} accepts ${event} events. Its component type ${typeId} has no handler for ${portId}, so the simulator cannot process an event arriving there. In ${typeId} behavior, select ${portId} and choose Add Handler.`
  };
}
function checkEndpoint(ports, address, path2, direction2, report, requireHandler = false) {
  const port2 = typeof address === "string" && ADDRESS.test(address) && ports.get(address);
  if (!port2) report(path2, `Choose an existing instance ${direction2} port.`);
  else if (requireHandler && !port2.hasHandler) {
    const issue = missingHandlerIssue(path2, address, port2.typeId, address.split(".")[1], port2.event);
    report(path2, issue.message, { missingHandler: issue.missingHandler });
  }
  return port2;
}
function hasCallCycle(graph) {
  const current = /* @__PURE__ */ new Set();
  const visited = /* @__PURE__ */ new Set();
  function visit(instance) {
    if (current.has(instance)) return true;
    if (visited.has(instance)) return false;
    current.add(instance);
    if ((graph.get(instance) || []).some(visit)) return true;
    current.delete(instance);
    visited.add(instance);
    return false;
  }
  return [...graph.keys()].some(visit);
}
function sameEventType(from, to) {
  return from === to ? void 0 : "Both ports must have the same event type.";
}
function checkConnections(connections, ports, report, forRun, connectionEvents) {
  indexById(connections, report);
  const routes = /* @__PURE__ */ new Map();
  const calls2 = /* @__PURE__ */ new Map();
  for (const [link2, path2] of connections) {
    const output = checkEndpoint(ports.outputs, link2.from, `${path2}.from`, "output", report);
    const input = checkEndpoint(ports.inputs, link2.to, `${path2}.to`, "input", report, forRun);
    const refusal = output && input && connectionEvents(output.event, input.event);
    if (refusal) report(path2, refusal);
    if (!MODES.includes(link2.mode)) report(`${path2}.mode`, "Choose queued, blocking call, or dispatch.");
    checkQuantity(link2.delayMs, `${path2}.delayMs`, report);
    if (link2.weight !== void 0) {
      if (link2.mode !== "dispatch") report(`${path2}.weight`, "Weights apply to dispatch connections.");
      checkQuantity(link2.weight, `${path2}.weight`, report, { positive: true });
    }
    if (!output || !input) continue;
    if (!routes.has(link2.from)) routes.set(link2.from, { mode: link2.mode, delayMs: link2.delayMs, targets: /* @__PURE__ */ new Set() });
    const route3 = routes.get(link2.from);
    if (route3.targets.has(link2.to)) report(`${path2}.to`, "This output already connects to that input.");
    if (route3.mode !== link2.mode) report(`${path2}.mode`, "Use one routing mode for each output.");
    if (route3.mode === "call" && route3.targets.size) report(`${path2}.mode`, "A blocking call output has exactly one destination.");
    if (route3.mode === "dispatch" && route3.delayMs !== link2.delayMs) report(`${path2}.delayMs`, "Targets of a dispatch output must share the same delay.");
    route3.targets.add(link2.to);
    if (link2.mode === "call") {
      const sender = link2.from.split(".")[0];
      if (!calls2.has(sender)) calls2.set(sender, []);
      calls2.get(sender).push(link2.to.split(".")[0]);
    }
  }
  if (hasCallCycle(calls2)) report("connections", "Blocking calls contain a cycle. Use a queued connector for feedback.");
}
function checkWorkloadObservations(value, outputs, path2, report) {
  const entries = rows(value, path2, report, 16);
  indexById(entries, report);
  for (const [observation2, item] of entries) {
    checkEndpoint(outputs, observation2.output, `${item}.output`, "output", report);
    if (observation2.deadlineMs !== void 0) checkQuantity(observation2.deadlineMs, `${item}.deadlineMs`, report, { positive: true });
    const { requestClasses } = observation2;
    if (requestClasses !== void 0 && (!Array.isArray(requestClasses) || requestClasses.length > 32 || requestClasses.some((value2) => !isId(value2)) || new Set(requestClasses).size !== requestClasses.length)) {
      report(`${item}.requestClasses`, "Use up to 32 distinct request class identifiers.");
    }
  }
}
function checkWorkloads(workloads2, ports, report, forRun, hasWatchdog) {
  indexById(workloads2, report);
  if (forRun && workloads2.length === 0 && !hasWatchdog) report("workloads", "Add at least one workload to run the simulation.");
  for (const [workload2, path2] of workloads2) {
    checkEndpoint(ports.inputs, workload2.target, `${path2}.target`, "input", report, forRun);
    checkEndpoint(ports.outputs, workload2.completion, `${path2}.completion`, "output", report);
    if (workload2.priority !== void 0) checkInteger(workload2.priority, 0, 9, `${path2}.priority`, report);
    if (workload2.requestClass !== void 0 && !isId(workload2.requestClass)) {
      report(`${path2}.requestClass`, "Enter a valid request class identifier.");
    }
    if (workload2.assertions !== void 0) {
      for (const [assertion2, item] of rows(workload2.assertions, `${path2}.assertions`, report)) {
        checkEndpoint(ports.outputs, assertion2.output, `${item}.output`, "output", report);
        checkInteger(assertion2.count, 0, 1e4, `${item}.count`, report);
        if (assertion2.withinMs !== void 0) checkQuantity(assertion2.withinMs, `${item}.withinMs`, report);
      }
    }
    if (workload2.observations !== void 0) checkWorkloadObservations(workload2.observations, ports.outputs, `${path2}.observations`, report);
    if (!SCHEDULES.includes(workload2.schedule)) report(`${path2}.schedule`, "Choose once, periodic, or Poisson arrivals.");
    if (workload2.schedule === "once") {
      if (workload2.intervalMs !== null) report(`${path2}.intervalMs`, "A one-time input has no interval.");
    } else {
      checkQuantity(workload2.intervalMs, `${path2}.intervalMs`, report, { positive: true });
    }
    checkQuantity(workload2.startMs, `${path2}.startMs`, report);
    if (workload2.untilMs !== null) {
      checkQuantity(workload2.untilMs, `${path2}.untilMs`, report);
      if (workload2.untilMs < workload2.startMs) report(`${path2}.untilMs`, "End the input window at or after its start.");
    }
    checkQuantity(workload2.deadlineMs, `${path2}.deadlineMs`, report, { positive: true });
    const share = workload2.onTimeTarget;
    if (share !== void 0 && !(Number.isFinite(share) && share > 0 && share <= 1)) {
      report(`${path2}.onTimeTarget`, "Enter a share above 0% and at most 100%.");
    }
  }
}
function checkExperiment(experiment2, report) {
  if (!isRecord(experiment2)) {
    report("experiment", "Enter the experiment settings.");
    return;
  }
  checkQuantity(experiment2.horizonMs, "experiment.horizonMs", report, { positive: true, max: MAX_HORIZON_MS });
  checkInteger(experiment2.replications, 1, 200, "experiment.replications", report);
  checkInteger(experiment2.seed, 0, 4294967295, "experiment.seed", report);
  const { observationStartMs = 0, observationEndMs = experiment2.horizonMs } = experiment2;
  if (experiment2.observationStartMs !== void 0 || experiment2.observationEndMs !== void 0) {
    checkQuantity(observationStartMs, "experiment.observationStartMs", report);
    checkQuantity(observationEndMs, "experiment.observationEndMs", report, { positive: true });
    if (observationEndMs <= observationStartMs || observationEndMs > experiment2.horizonMs) {
      report("experiment.observationWindow", "The observation window needs positive length within the experiment horizon.");
    }
  }
}
function validateModel(model, { forRun = false, connectionEvents = sameEventType } = {}) {
  const issues = [];
  const report = (path2, message, detail = {}) => issues.push({ path: path2, message, ...detail });
  if (!isRecord(model) || model.version !== VERSION) {
    report("version", `Use an Architecture Studio model with version ${VERSION}.`);
    return issues;
  }
  if (typeof model.title !== "string" || !model.title.trim() || model.title.length > 120) {
    report("title", "Enter a design title with 1 to 120 characters.");
  }
  checkExperiment(model.experiment, report);
  const types = checkTypes(rows(model.types, "types", report), report);
  const hosts = checkHosts(rows(model.hosts, "hosts", report), report);
  const instances = rows(model.instances, "instances", report, 64);
  const ports = indexPorts(instances, types, hosts, report);
  const hasWatchdog = instances.some(([instance]) => types.get(instance.type)?.watchdog === true);
  checkConnections(rows(model.connections, "connections", report, 192), ports, report, forRun, connectionEvents);
  checkWorkloads(rows(model.workloads, "workloads", report), ports, report, forRun, hasWatchdog);
  return issues;
}

// js/architecture-studio/event-types.ts
var monitoringEventTypes = new Set(Object.values(monitoringEvents));
var row = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var list = (value) => Array.isArray(value) ? value : [];
var text2 = (value) => typeof value === "string" && value !== "";
function namedEventTypes(model) {
  const names = /* @__PURE__ */ new Set();
  const add = (value) => {
    if (text2(value)) names.add(value);
  };
  for (const declaration of list(model.eventTypes)) if (row(declaration)) add(declaration.id);
  for (const template2 of [...list(model.types), ...list(model.assemblyLibrary)]) {
    if (!row(template2)) continue;
    for (const port2 of [...list(template2.inputs), ...list(template2.outputs)]) if (row(port2)) add(port2.event);
  }
  for (const type of list(model.connectorTypes)) {
    if (row(type)) {
      for (const role3 of list(type.roles)) if (row(role3)) add(role3.event);
    }
  }
  if (row(model.eventSizes)) Object.keys(model.eventSizes).forEach(add);
  return names;
}
var EventTypeOrder = class _EventTypeOrder {
  /** True when the design declares at least one event type. */
  declared;
  /** Known types: declarations first, in declaration order, then the other names the design uses. */
  types;
  #known;
  #parents = /* @__PURE__ */ new Map();
  #ancestors = /* @__PURE__ */ new Map();
  static of(model) {
    return new _EventTypeOrder(model);
  }
  constructor(model) {
    const declarations = list(model.eventTypes).filter(row);
    this.declared = declarations.length > 0;
    for (const { id: id3, parents } of declarations) {
      if (text2(id3) && !this.#parents.has(id3)) this.#parents.set(id3, [...new Set(list(parents).filter(text2))]);
    }
    const types = new Set(namedEventTypes(model));
    for (const parents of this.#parents.values()) parents.forEach((parent) => types.add(parent));
    this.types = [...types];
    this.#known = types;
  }
  has(type) {
    return this.#known.has(type);
  }
  /** Direct generalizations, in declared order. */
  parents(type) {
    return [...this.#parents.get(type) ?? []];
  }
  /** Reflexive and transitive. */
  isA(type, general) {
    return this.#ancestorsOf(type).has(general);
  }
  /** The type every compatibility test reads: a message of `from` may travel where `to` is expected. */
  conforms(from, to) {
    return this.isA(from, to);
  }
  /** Some known type is both an `a` and a `b`. */
  canOccurTogether(a, b) {
    return a === b || this.types.some((type) => this.isA(type, a) && this.isA(type, b));
  }
  /** The unique minimal common ancestor of the types, or null when there is none or more than one. */
  join(types) {
    let common;
    for (const type of types) {
      const ancestors = this.#ancestorsOf(type);
      common = common ? new Set([...common].filter((candidate) => ancestors.has(candidate))) : new Set(ancestors);
    }
    const minimal = [...common ?? []].filter((candidate) => ![...common].some((other) => other !== candidate && this.isA(other, candidate)));
    return minimal.length === 1 ? minimal[0] : null;
  }
  /** Proper descendants, in declaration order. */
  subtypes(type) {
    return this.types.filter((candidate) => candidate !== type && this.isA(candidate, type));
  }
  #ancestorsOf(type) {
    let ancestors = this.#ancestors.get(type);
    if (!ancestors) {
      const found = /* @__PURE__ */ new Set();
      const pending = [type];
      while (pending.length) {
        const next = pending.pop();
        if (found.has(next)) continue;
        found.add(next);
        pending.push(...this.#parents.get(next) ?? []);
      }
      ancestors = found;
      this.#ancestors.set(type, ancestors);
    }
    return ancestors;
  }
};
function carriedEventType(order, event, expected) {
  return order.conforms(event, expected) ? event : expected;
}
function sentEventType(order, handled, outputEvent, sentAs) {
  return sentAs ?? carriedEventType(order, handled, outputEvent);
}
function joinedEventType(order, branches, roleEvent) {
  return order.join(branches) ?? roleEvent;
}
function resolvedEventSizes(model, order) {
  const own = row(model.eventSizes) ? model.eventSizes : {};
  const resolved = /* @__PURE__ */ new Map();
  const conflicts = [];
  const visiting = /* @__PURE__ */ new Set();
  const resolve = (type) => {
    if (Object.hasOwn(own, type)) return own[type];
    if (resolved.has(type)) return resolved.get(type);
    if (visiting.has(type)) return void 0;
    visiting.add(type);
    const inherited = order.parents(type).flatMap((from) => {
      const bytes2 = resolve(from);
      return bytes2 === void 0 ? [] : [{ from, bytes: bytes2 }];
    });
    visiting.delete(type);
    const distinct = new Set(inherited.map((entry) => entry.bytes));
    if (distinct.size > 1) conflicts.push({ type, inherited });
    const bytes = distinct.size === 1 ? inherited[0].bytes : void 0;
    resolved.set(type, bytes);
    return bytes;
  };
  const sizes = { ...own };
  for (const type of order.types) {
    const bytes = resolve(type);
    if (bytes !== void 0) sizes[type] = bytes;
  }
  return { sizes, conflicts };
}

// js/architecture-studio/assembly-validation.ts
var ID2 = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ADDRESS2 = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
function isRow(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isId2(value) {
  return typeof value === "string" && ID2.test(value);
}
function records(value, path2, report, optional2 = false) {
  if (value === void 0 && optional2) return [];
  if (!Array.isArray(value)) {
    report(path2, "Enter a list.");
    return [];
  }
  const result = [];
  for (const [index, row4] of value.entries()) {
    const item = `${path2}[${index}]`;
    if (isRow(row4)) result.push({ row: row4, path: item });
    else report(item, "Enter an object.");
  }
  return result;
}
function named(rows2, report) {
  const result = /* @__PURE__ */ new Map();
  for (const entry of rows2) {
    const { row: row4, path: path2 } = entry;
    if (!isId2(row4.id) || result.has(row4.id)) report(`${path2}.id`, "Enter a unique identifier in this scope.");
    else result.set(row4.id, entry);
  }
  return result;
}
function portEvents(ports, report) {
  const result = /* @__PURE__ */ new Map();
  for (const [id3, { row: row4, path: path2 }] of ports) {
    if (isId2(row4.event)) result.set(id3, row4.event);
    else report(`${path2}.event`, "Enter a valid event type.");
  }
  return result;
}
function primitiveSignatures(model) {
  const signature = /* @__PURE__ */ new Map();
  const eventMap = (ports) => new Map((Array.isArray(ports) ? ports : []).filter(isRow).flatMap((port2) => isId2(port2.id) && isId2(port2.event) ? [[port2.id, port2.event]] : []));
  for (const type of (Array.isArray(model.types) ? model.types : []).filter(isRow)) {
    if (isId2(type.id)) signature.set(type.id, { input: eventMap(type.inputs), output: eventMap(type.outputs) });
  }
  return signature;
}
function readRoleNames(value, path2, report) {
  const roles = /* @__PURE__ */ new Set();
  if (!Array.isArray(value)) report(path2, "List the assembly host roles.");
  else value.forEach((role3, index) => {
    if (!isId2(role3) || roles.has(role3)) report(`${path2}[${index}]`, "Enter a unique host role identifier.");
    else roles.add(role3);
  });
  return roles;
}
function readScope({ row: row4, path: path2 }, report) {
  const inputs = named(records(row4.inputs, `${path2}.inputs`, report), report);
  const outputs = named(records(row4.outputs, `${path2}.outputs`, report), report);
  for (const [id3, item] of outputs) {
    if (inputs.has(id3)) report(`${item.path}.id`, "Use distinct input and output names.");
  }
  return {
    hostRoles: readRoleNames(row4.hostRoles, `${path2}.hostRoles`, report),
    ports: { input: portEvents(inputs, report), output: portEvents(outputs, report) },
    inputs,
    outputs,
    instances: named(records(row4.instances, `${path2}.instances`, report), report),
    occurrences: named(records(row4.assemblies, `${path2}.assemblies`, report, true), report),
    connections: named(records(row4.connections, `${path2}.connections`, report), report)
  };
}
function checkHostBindings(occurrence2, enclosing, desired, report) {
  const { hosts } = occurrence2.row;
  const path2 = `${occurrence2.path}.hosts`;
  if (!isRow(hosts)) {
    report(path2, "Map each declared role to a host in the enclosing scope.");
    return;
  }
  for (const role3 of desired) {
    const host2 = hosts[role3];
    if (!Object.hasOwn(hosts, role3) || typeof host2 !== "string" || !enclosing.has(host2)) {
      report(`${path2}.${role3}`, "Choose a host in the enclosing scope for this role.");
    }
  }
  for (const role3 of Object.keys(hosts)) {
    if (!desired.has(role3)) report(`${path2}.${role3}`, "This assembly does not declare that host role.");
  }
}
function memberPorts(scope, scopes, types, report) {
  const result = /* @__PURE__ */ new Map();
  for (const [id3, { row: row4, path: path2 }] of scope.instances) {
    if (!isId2(row4.type) || !types.has(row4.type)) report(`${path2}.type`, "Choose an existing component type.");
    else result.set(id3, types.get(row4.type));
    if (typeof row4.host !== "string" || !scope.hostRoles.has(row4.host)) report(`${path2}.host`, "Choose a host role in this scope.");
    if (typeof row4.queue !== "number" || !Number.isInteger(row4.queue) || row4.queue < 0 || row4.queue > 1e4) {
      report(`${path2}.queue`, "Enter a queue capacity from 0 to 10000.");
    }
  }
  for (const [id3, occurrence2] of scope.occurrences) {
    if (scope.instances.has(id3)) report(`${occurrence2.path}.id`, "An instance or occurrence already uses this identifier.");
    const definition = occurrence2.row.definition;
    const nested = isId2(definition) && scopes.get(definition);
    if (!nested) report(`${occurrence2.path}.definition`, "Choose an existing assembly definition.");
    else {
      result.set(id3, nested.ports);
      checkHostBindings(occurrence2, scope.hostRoles, nested.hostRoles, report);
    }
  }
  return result;
}
function endpointEvent(address, direction2, members2, path2, report) {
  if (typeof address === "string" && ADDRESS2.test(address)) {
    const [member, port2] = address.split(".");
    const event = members2.get(member)?.[direction2].get(port2);
    if (event !== void 0) return event;
  }
  report(path2, `Choose a ${direction2} port in this scope.`);
  return void 0;
}
function checkBoundary(ports, direction2, members2, order, report) {
  const field2 = direction2 === "input" ? "to" : "from";
  for (const { row: row4, path: path2 } of ports.values()) {
    const event = endpointEvent(row4[field2], direction2, members2, `${path2}.${field2}`, report);
    if (!event || !isId2(row4.event)) continue;
    const [from, to] = direction2 === "input" ? [row4.event, event] : [event, row4.event];
    if (order.conforms(from, to)) continue;
    report(`${path2}.event`, !order.declared ? "The boundary and bound port must carry the same event type." : direction2 === "input" ? "The boundary's event type must be the bound input's type or one of its subtypes." : "The bound output's event type must be the boundary's type or one of its subtypes.");
  }
}
function checkConnections2(connections, members2, order, report) {
  for (const { row: row4, path: path2 } of connections.values()) {
    const from = endpointEvent(row4.from, "output", members2, `${path2}.from`, report);
    const to = endpointEvent(row4.to, "input", members2, `${path2}.to`, report);
    if (from && to && !order.conforms(from, to)) {
      report(path2, order.declared ? "The output's event type must be the input's type or one of its subtypes." : "Both ports must carry the same event type.");
    }
    if (row4.mode !== "queue" && row4.mode !== "call" && row4.mode !== "dispatch") report(`${path2}.mode`, "Choose queued, blocking call, or dispatch.");
    if (typeof row4.delayMs !== "number" || !Number.isFinite(row4.delayMs) || row4.delayMs < 0 || row4.delayMs > 1e12) {
      report(`${path2}.delayMs`, "Enter a finite delay in milliseconds from 0 to one trillion.");
    }
    if (row4.weight !== void 0 && (row4.mode !== "dispatch" || typeof row4.weight !== "number" || !Number.isFinite(row4.weight) || row4.weight <= 0 || row4.weight > 1e12)) {
      report(`${path2}.weight`, "Give a dispatch connection a positive finite weight of at most one trillion.");
    }
  }
}
function checkRecursion(scopes, report) {
  const complete = /* @__PURE__ */ new Set();
  const chain = /* @__PURE__ */ new Set();
  function visit(id3) {
    if (complete.has(id3)) return;
    chain.add(id3);
    for (const { row: row4, path: path2 } of scopes.get(id3).occurrences.values()) {
      const next = row4.definition;
      if (typeof next !== "string" || !scopes.has(next)) continue;
      if (chain.has(next)) report(`${path2}.definition`, "An assembly library cannot recursively contain itself.");
      else visit(next);
    }
    chain.delete(id3);
    complete.add(id3);
  }
  for (const id3 of scopes.keys()) visit(id3);
}
function checkAssemblySource(model) {
  const issues = [];
  const definitions = /* @__PURE__ */ new Map();
  const report = (path2, message) => {
    issues.push({ path: path2, message });
  };
  const declared = named(records(model.assemblyLibrary, "assemblyLibrary", report, true), report);
  const scopes = /* @__PURE__ */ new Map();
  if (declared.size > 96) report("assemblyLibrary", "Keep the library within 96 definitions.");
  if (issues.some((issue) => issue.path === "assemblyLibrary")) return { issues, definitions };
  for (const [id3, item] of declared) {
    const { row: row4, path: path2 } = item;
    if (row4.kind !== "component" && row4.kind !== "connector") report(`${path2}.kind`, "Choose a component or connector definition.");
    if (row4.label !== void 0 && typeof row4.label !== "string") report(`${path2}.label`, "Enter a text label.");
    scopes.set(id3, readScope(item, report));
    definitions.set(id3, { definition: row4, path: path2 });
  }
  checkRecursion(scopes, report);
  const types = primitiveSignatures(model);
  const order = EventTypeOrder.of(model);
  for (const scope of scopes.values()) {
    const members2 = memberPorts(scope, scopes, types, report);
    checkBoundary(scope.inputs, "input", members2, order, report);
    checkBoundary(scope.outputs, "output", members2, order, report);
    checkConnections2(scope.connections, members2, order, report);
  }
  const rootOccurrences = named(records(model.assemblies, "assemblies", report, true), report);
  const rootInstances = new Set((Array.isArray(model.instances) ? model.instances : []).filter(isRow).map((instance) => instance.id));
  const hosts = new Set((Array.isArray(model.hosts) ? model.hosts : []).filter(isRow).map((host2) => host2.id).filter(isId2));
  for (const [id3, occurrence2] of rootOccurrences) {
    if (rootInstances.has(id3)) report(`${occurrence2.path}.id`, "A top-level instance already uses this identifier.");
    const definition = occurrence2.row.definition;
    const scope = isId2(definition) && scopes.get(definition);
    if (!scope) report(`${occurrence2.path}.definition`, "Choose an existing assembly definition.");
    else checkHostBindings(occurrence2, hosts, scope.hostRoles, report);
  }
  return { issues, definitions };
}

// js/architecture-studio/assembly.ts
var AssemblyModelError = class extends Error {
  issues;
  constructor(issues) {
    const [first2] = issues;
    super(`${first2.path}: ${first2.message}`);
    this.name = "AssemblyModelError";
    this.issues = issues;
  }
};
var INSTANCE_LIMIT = 64;
var CONNECTION_LIMIT = 192;
var OCCURRENCE_LIMIT = INSTANCE_LIMIT + CONNECTION_LIMIT;
var IDENTIFIER_LENGTH = 40;
function fail2(path2, message) {
  throw new AssemblyModelError([{ path: path2, message }]);
}
function pathHash(path2) {
  let hash = 2166136261;
  for (const character of path2) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, "0");
}
function allocateMemberId(scope, local, allocated) {
  const parts = [...scope, local];
  const expanded = parts.join("--");
  const preferred = expanded.length <= IDENTIFIER_LENGTH ? expanded : `${expanded.slice(0, IDENTIFIER_LENGTH - 9)}-${pathHash(parts.join("/"))}`;
  let id3 = preferred;
  for (let suffix = 2; allocated.has(id3); suffix += 1) {
    const ending = `--${suffix}`;
    id3 = `${preferred.slice(0, IDENTIFIER_LENGTH - ending.length)}${ending}`;
  }
  allocated.add(id3);
  return id3;
}
function memberOrigin(origin, localId) {
  return { ...origin, localId, reference: [...origin.scope, localId].join("/") };
}
function boundAddress(address, direction2, members2, path2) {
  if (typeof address !== "string") fail2(path2, "Choose a member and a port in this scope.");
  const [member, port2, extra] = address.split(".");
  if (!member || !port2 || extra !== void 0) fail2(path2, "Choose a member and a port in this scope.");
  const instance = members2.instances.get(member);
  if (instance !== void 0) return `${instance}.${port2}`;
  const boundary2 = members2.occurrences.get(member)?.[direction2].find((candidate) => candidate.id === port2);
  if (!boundary2) fail2(path2, `Choose an ${direction2 === "inputs" ? "input" : "output"} exposed by an assembly or instance in this scope.`);
  return boundary2.address;
}
function expandInstance(instance, roles, origin, state) {
  const { scope, path: path2 } = origin;
  if (state.instances.length >= INSTANCE_LIMIT) fail2(path2, `The expanded design exceeds ${INSTANCE_LIMIT} component instances.`);
  const id3 = allocateMemberId(scope, instance.id, state.allocatedInstances);
  const host2 = roles.get(instance.host);
  const streamId = [...scope, instance.streamId ?? instance.id].join("/");
  const result = { ...instance, id: id3, host: host2, streamId };
  state.instances.push(result);
  state.records.instances[id3] = memberOrigin(origin, instance.id);
  return id3;
}
function expandConnection(connection, members2, origin, state) {
  const { scope, path: path2 } = origin;
  if (state.connections.length >= CONNECTION_LIMIT) fail2(path2, `The expanded design exceeds ${CONNECTION_LIMIT} connections.`);
  const id3 = scope.length ? allocateMemberId(scope, connection.id, state.allocatedConnections) : connection.id;
  const from = boundAddress(connection.from, "outputs", members2, `${path2}.from`);
  const to = boundAddress(connection.to, "inputs", members2, `${path2}.to`);
  const weight2 = connection.weight ?? dispatchWeight(connection, from, state);
  state.connections.push({ ...connection, id: id3, from, to, ...weight2 !== void 0 && { weight: weight2 } });
  state.records.connections[id3] = { ...memberOrigin(origin, connection.id), from: connection.from, to: connection.to };
}
function dispatchWeight(connection, from, state) {
  if (connection.mode !== "dispatch") return void 0;
  const [owner2, output] = from.split(".");
  const instance = state.instances.find((item) => item.id === owner2);
  const routes = instance && state.types.get(instance.type)?.routes;
  if (!Array.isArray(routes)) return void 0;
  const weight2 = routes.find((route3) => route3?.output === output)?.weights?.[connection.to];
  return typeof weight2 === "number" && weight2 > 0 && weight2 <= 1e12 ? weight2 : void 0;
}
function expandBoundary(definition, members2) {
  const { path: path2 } = definition;
  const { inputs, outputs } = definition.definition;
  return {
    inputs: inputs.map(({ id: id3, event, to }, i) => ({
      id: id3,
      event,
      address: boundAddress(to, "inputs", members2, `${path2}.inputs[${i}].to`),
      path: `${path2}.inputs[${i}]`
    })),
    outputs: outputs.map(({ id: id3, event, from }, i) => ({
      id: id3,
      event,
      address: boundAddress(from, "outputs", members2, `${path2}.outputs[${i}].from`),
      path: `${path2}.outputs[${i}]`
    }))
  };
}
function expandOccurrence(occurrence2, enclosing, origin, state) {
  const { scope, path: path2 } = origin;
  state.entered += 1;
  if (state.entered > OCCURRENCE_LIMIT) fail2(path2, `The expanded design exceeds ${OCCURRENCE_LIMIT} assembly occurrences.`);
  const template2 = state.definitions.get(occurrence2.definition);
  const { definition } = template2;
  const roles = new Map(definition.hostRoles.map((role3) => [role3, enclosing.get(occurrence2.hosts[role3])]));
  const members2 = { instances: /* @__PURE__ */ new Map(), occurrences: /* @__PURE__ */ new Map() };
  for (const [index, instance] of definition.instances.entries()) {
    const id4 = expandInstance(instance, roles, { scope, path: `${template2.path}.instances[${index}]` }, state);
    members2.instances.set(instance.id, id4);
  }
  for (const [index, child] of (definition.assemblies ?? []).entries()) {
    const childOrigin = { scope: [...scope, child.id], path: `${template2.path}.assemblies[${index}]` };
    members2.occurrences.set(child.id, expandOccurrence(child, roles, childOrigin, state));
  }
  for (const [index, connection] of definition.connections.entries()) {
    expandConnection(connection, members2, { scope, path: `${template2.path}.connections[${index}]` }, state);
  }
  const id3 = scope.join("/");
  const result = {
    ...origin,
    id: id3,
    definition: definition.id,
    kind: definition.kind,
    ...definition.label !== void 0 && { label: definition.label },
    hosts: Object.fromEntries(roles),
    ...expandBoundary(template2, members2)
  };
  state.occurrences.push(result);
  state.records.occurrences[id3] = origin;
  return result;
}
function expandWorkload(workload2, members2, path2) {
  return {
    ...workload2,
    target: boundAddress(workload2.target, "inputs", members2, `${path2}.target`),
    completion: boundAddress(workload2.completion, "outputs", members2, `${path2}.completion`),
    ...Array.isArray(workload2.assertions) && {
      assertions: workload2.assertions.map((assertion2, index) => assertion2 && typeof assertion2 === "object" ? {
        ...assertion2,
        output: boundAddress(assertion2.output, "outputs", members2, `${path2}.assertions[${index}].output`)
      } : assertion2)
    },
    ...Array.isArray(workload2.observations) && {
      observations: workload2.observations.map((observation2, index) => observation2 && typeof observation2 === "object" ? {
        ...observation2,
        output: boundAddress(observation2.output, "outputs", members2, `${path2}.observations[${index}].output`)
      } : observation2)
    }
  };
}
var emptySourceMap = () => ({
  instances: /* @__PURE__ */ Object.create(null),
  connections: /* @__PURE__ */ Object.create(null),
  occurrences: /* @__PURE__ */ Object.create(null)
});
function elaborateAssemblies(model) {
  const { assemblyLibrary, assemblies, ...remaining } = model;
  const sourceMap = emptySourceMap();
  for (const [index, instance] of (Array.isArray(model.instances) ? model.instances : []).entries()) {
    if (instance && typeof instance.id === "string") {
      sourceMap.instances[instance.id] = memberOrigin({ scope: [], path: `instances[${index}]` }, instance.id);
    }
  }
  for (const [index, connection] of (Array.isArray(model.connections) ? model.connections : []).entries()) {
    if (connection && typeof connection.id === "string") {
      sourceMap.connections[connection.id] = {
        ...memberOrigin({ scope: [], path: `connections[${index}]` }, connection.id),
        from: connection.from,
        to: connection.to
      };
    }
  }
  if (assemblyLibrary === void 0 && assemblies === void 0) return { model, occurrences: [], sourceMap };
  const { issues, definitions } = checkAssemblySource(model);
  if (issues.length) throw new AssemblyModelError(issues);
  if (!assemblies?.length) return { model: remaining, occurrences: [], sourceMap };
  const { instances, hosts, connections, workloads: workloads2 } = remaining;
  if (!Array.isArray(instances) || !Array.isArray(hosts) || !Array.isArray(connections) || !Array.isArray(workloads2)) {
    fail2("assemblies", "Provide the top-level instance, host, connection, and workload lists.");
  }
  const members2 = { instances: /* @__PURE__ */ new Map(), occurrences: /* @__PURE__ */ new Map() };
  for (const [index, instance] of instances.entries()) {
    if (!instance || typeof instance.id !== "string") fail2(`instances[${index}]`, "Enter a component instance with an identifier.");
    members2.instances.set(instance.id, instance.id);
  }
  const roles = new Map(hosts.filter((host2) => host2 && typeof host2.id === "string").map((host2) => [host2.id, host2.id]));
  const state = {
    definitions,
    types: new Map(Array.isArray(remaining.types) ? remaining.types.filter((type) => type && typeof type.id === "string").map((type) => [type.id, type]) : []),
    records: sourceMap,
    instances: [...instances],
    connections: [],
    occurrences: [],
    allocatedInstances: new Set(members2.instances.keys()),
    allocatedConnections: new Set(connections.filter((link2) => link2 && typeof link2.id === "string").map((link2) => link2.id)),
    entered: 0
  };
  for (const [index, occurrence2] of assemblies.entries()) {
    const origin = { scope: [occurrence2.id], path: `assemblies[${index}]` };
    members2.occurrences.set(occurrence2.id, expandOccurrence(occurrence2, roles, origin, state));
  }
  for (const [index, connection] of connections.entries()) {
    if (!connection || typeof connection.id !== "string") fail2(`connections[${index}]`, "Enter a connection with an identifier.");
    expandConnection(connection, members2, { scope: [], path: `connections[${index}]` }, state);
  }
  const inputs = workloads2.map((workload2, index) => {
    if (!workload2 || typeof workload2 !== "object") fail2(`workloads[${index}]`, "Enter a workload object.");
    return expandWorkload(workload2, members2, `workloads[${index}]`);
  });
  return {
    model: { ...remaining, instances: state.instances, connections: state.connections, workloads: inputs },
    occurrences: state.occurrences,
    sourceMap
  };
}

// js/architecture-studio/rule-choice.ts
var matches = (rule, { state, requestClass, event }, order) => (rule.state === void 0 || rule.state === state) && (rule.requestClass === void 0 || rule.requestClass === requestClass) && (rule.event === void 0 || order.isA(event, rule.event));
var generalizes = (rule, other, order) => other.event !== void 0 && other.event !== rule.event && (rule.event === void 0 || order.isA(other.event, rule.event));
function mostSpecificRules(rules, situation, order) {
  let candidates = rules.filter((rule) => matches(rule, situation, order));
  if (candidates.some((rule) => rule.state !== void 0)) candidates = candidates.filter((rule) => rule.state !== void 0);
  return candidates.filter((rule) => !candidates.some((other) => generalizes(rule, other, order)));
}
function chooseRule(rules, situation, order) {
  const specific = mostSpecificRules(rules, situation, order);
  return specific.find((rule) => rule.requestClass !== void 0) ?? specific[0];
}
function ruleChooser(rules, order) {
  if (rules.some((rule) => rule.event !== void 0)) {
    return (state, requestClass, event) => chooseRule(rules, { state, requestClass, event }, order);
  }
  const precedence = (rule) => 2 * Number(rule.state !== void 0) + Number(rule.requestClass !== void 0);
  const ranked = [...rules].sort((first2, second) => precedence(second) - precedence(first2));
  return (state, requestClass) => {
    for (const rule of ranked) {
      if ((rule.state === void 0 || rule.state === state) && (rule.requestClass === void 0 || rule.requestClass === requestClass)) {
        return rule;
      }
    }
    return void 0;
  };
}

// js/architecture-studio/statistics.ts
var STUDENT_95 = [
  12.7062,
  4.3027,
  3.1824,
  2.7764,
  2.5706,
  2.4469,
  2.3646,
  2.306,
  2.2622,
  2.2281,
  2.201,
  2.1788,
  2.1604,
  2.1448,
  2.1314,
  2.1199,
  2.1098,
  2.1009,
  2.093,
  2.086,
  2.0796,
  2.0739,
  2.0687,
  2.0639,
  2.0595,
  2.0555,
  2.0518,
  2.0484,
  2.0452,
  2.0423
];
function criticalValue(degrees) {
  if (degrees <= STUDENT_95.length) return STUDENT_95[degrees - 1];
  const normal = 1.959964;
  return normal + (normal ** 3 + normal) / (4 * degrees) + (5 * normal ** 5 + 16 * normal ** 3 + 3 * normal) / (96 * degrees ** 2);
}
var probabilityBounds = { minimum: 0, maximum: 1 };
function withBounds(mean, halfWidth, bounds) {
  return {
    low: Math.max(bounds?.minimum ?? -Infinity, mean - halfWidth),
    high: Math.min(bounds?.maximum ?? Infinity, mean + halfWidth)
  };
}
function agreedBounds(mean, runs, sampling, bounds) {
  if (!sampling.stochastic) return { low: mean, high: mean };
  const unseen = 0.05 ** (1 / runs);
  if (bounds === probabilityBounds && mean === 1) return { low: unseen, high: 1 };
  if (bounds === probabilityBounds && mean === 0) return { low: 0, high: 1 - unseen };
  return { low: null, high: null };
}
var Samples = class {
  #count = 0;
  #mean = 0;
  #squareSum = 0;
  #min = Infinity;
  #max = -Infinity;
  #durations;
  constructor(options = {}) {
    this.#durations = options.quantiles ? [] : null;
  }
  add(value) {
    const delta = value - this.#mean;
    this.#count += 1;
    this.#mean += delta / this.#count;
    this.#squareSum += delta * (value - this.#mean);
    this.#min = Math.min(this.#min, value);
    this.#max = Math.max(this.#max, value);
    this.#durations?.push(value);
  }
  durations() {
    const n = this.#count;
    this.#durations?.sort((first2, second) => first2 - second);
    return {
      n,
      minMs: n ? this.#min : null,
      maxMs: n ? this.#max : null,
      meanMs: n ? this.#mean : null,
      rangeMs: n ? this.#max - this.#min : null,
      jitterMs: n ? Math.sqrt(Math.max(0, this.#squareSum / n)) : null,
      p95Ms: this.#durations?.[Math.ceil(0.95 * n) - 1] ?? null
    };
  }
  /** Summarize the retained observations in equal-width bins, including the maximum in the last bin. */
  histogram(limit) {
    if (!this.#durations?.length) return [];
    const span = this.#max - this.#min;
    if (!span) return [{ minMs: this.#min, maxMs: this.#max, count: this.#count }];
    const size = Math.min(limit, this.#count);
    const boundary2 = (i) => this.#min + span * (i / size);
    const bins = Array.from({ length: size }, (_, i) => ({ minMs: boundary2(i), maxMs: boundary2(i + 1), count: 0 }));
    for (const duration2 of this.#durations) {
      const index = Math.min(size - 1, Math.floor((duration2 - this.#min) / span * size));
      bins[index].count += 1;
    }
    return bins;
  }
  /** One sample per replication: the Student interval of the mean, or `agreedBounds` when every sample is equal. */
  interval(sampling, bounds) {
    const n = this.#count;
    if (!n) return { n, mean: null, low: null, high: null };
    const mean = this.#mean;
    if (!sampling.stochastic || n < 2 || this.#squareSum <= 0) return { n, mean, ...agreedBounds(mean, n, sampling, bounds) };
    const standardError = Math.sqrt(this.#squareSum / (n - 1) / n);
    const halfWidth = criticalValue(n - 1) * standardError;
    return { n, mean, ...withBounds(this.#mean, halfWidth, bounds) };
  }
};
var ReplicationRatio = class {
  #observations = [];
  add(numerator, denominator) {
    this.#observations.push({ numerator, denominator });
  }
  /** The ratio of sums with a linearized replication interval, or `agreedBounds` when every replication has the same ratio. */
  interval(sampling, bounds) {
    const n = this.#observations.length;
    const denominator = this.#observations.reduce((total, observation2) => total + observation2.denominator, 0);
    if (!denominator) return { n: 0, mean: null, low: null, high: null };
    const numerator = this.#observations.reduce((total, observation2) => total + observation2.numerator, 0);
    const mean = numerator / denominator;
    const residuals = this.#observations.map((observation2) => observation2.numerator - mean * observation2.denominator);
    const availableRuns = this.#observations.filter((observation2) => observation2.denominator > 0).length;
    const residualSquares = residuals.reduce((total, residual) => total + residual ** 2, 0);
    const agreed = residualSquares <= (Number.EPSILON * denominator) ** 2;
    if (!sampling.stochastic || availableRuns < 2 || agreed) return { n, mean, ...agreedBounds(mean, availableRuns, sampling, bounds) };
    const standardError = Math.sqrt(residualSquares * n / (n - 1)) / denominator;
    return { n, mean, ...withBounds(mean, criticalValue(n - 1) * standardError, bounds) };
  }
};
function handlerStatistics(type, handler2) {
  const outcomes = handler2.outcomes.filter((outcome2) => outcome2.probability > 0);
  const weight2 = outcomes.reduce((sum, outcome2) => sum + outcome2.probability, 0);
  const meanMs = outcomes.reduce((sum, outcome2) => sum + outcome2.probability * outcome2.durationMs, 0) / weight2;
  const varianceMs2 = outcomes.reduce((sum, outcome2) => {
    return sum + outcome2.probability * (outcome2.durationMs - meanMs) ** 2;
  }, 0) / weight2;
  const times = outcomes.map((outcome2) => outcome2.durationMs);
  const minMs = Math.min(...times);
  const maxMs = Math.max(...times);
  return {
    type,
    input: handler2.input,
    minMs,
    maxMs,
    meanMs,
    varianceMs2,
    ...handler2.state === void 0 ? {} : { state: handler2.state },
    ...handler2.requestClass === void 0 ? {} : { requestClass: handler2.requestClass },
    ...handler2.event === void 0 ? {} : { event: handler2.event },
    rangeMs: maxMs - minMs,
    jitterMs: Math.sqrt(varianceMs2)
  };
}
function analyzeExact(model) {
  return {
    handlers: model.types.flatMap((type) => type.handlers.map((handler2) => handlerStatistics(type.id, handler2))),
    hosts: model.hosts.map(({ id: id3, mttfMs, mttrMs }) => ({
      id: id3,
      mttfMs,
      mttrMs,
      availability: mttfMs === null ? 1 : mttfMs / (mttfMs + mttrMs),
      survival: mttfMs === null ? 1 : Math.exp(-model.experiment.horizonMs / mttfMs)
    }))
  };
}

// js/architecture-studio/simulation-time.ts
var ticksPerMillisecond = 1e6;
function ticks(ms) {
  return Math.round(ms * ticksPerMillisecond);
}
function milliseconds2(time) {
  return time / ticksPerMillisecond;
}

// js/architecture-studio/network-profiles.mjs
var networkProfiles = Object.freeze([
  { id: "lan", label: "LAN", bandwidthMbps: 1e3, latencyMs: 0.2 },
  { id: "wifi", label: "Wi-Fi", bandwidthMbps: 100, latencyMs: 2 },
  { id: "internet", label: "Internet", bandwidthMbps: 50, latencyMs: 40 },
  { id: "mobile", label: "Mobile", bandwidthMbps: 10, latencyMs: 80 },
  { id: "satellite", label: "Satellite", bandwidthMbps: 2, latencyMs: 600 }
].map((entry) => Object.freeze(entry)));
var sizeClasses = Object.freeze([
  { id: "signal", label: "Signal", bytes: 128 },
  { id: "record", label: "Record", bytes: 1024 },
  { id: "document", label: "Document", bytes: 102400 },
  { id: "media", label: "Media", bytes: 10485760 }
].map((entry) => Object.freeze(entry)));
var defaultProfile = networkProfiles[0];
var defaultSizeClass = sizeClasses[1];
var implicitSiteId = "Local";
function serializationMs(bytes, bandwidthMbps) {
  return bytes * 8 / (1e3 * bandwidthMbps);
}

// js/architecture-studio/network.ts
function linkOutageIssues(outages, path2, report) {
  if (outages === void 0) return;
  if (!Array.isArray(outages) || outages.length > 16) {
    report(path2, "Enter up to 16 outages at a set time.");
    return;
  }
  const valid = [];
  for (const [index, outage2] of outages.entries()) {
    const at = outage2?.atMs;
    const length = outage2?.forMs;
    if (!amount(at, 0, 1e12)) report(`${path2}[${index}].atMs`, "Enter a start of 0 ms or more.");
    if (!amount(length, Number.MIN_VALUE, 1e12)) report(`${path2}[${index}].forMs`, "Enter a duration above 0 ms.");
    if (amount(at, 0, 1e12) && amount(length, Number.MIN_VALUE, 1e12)) valid.push({ atMs: at, forMs: length, index });
  }
  valid.sort((first2, second) => first2.atMs - second.atMs);
  for (let position = 1; position < valid.length; position += 1) {
    const before = valid[position - 1];
    if (valid[position].atMs < before.atMs + before.forMs) report(`${path2}[${valid[position].index}]`, "Outages of one link must not overlap.");
  }
}
var hopHosts = (hop) => [hop.device, hop.receiver].filter((host2) => host2 !== void 0);
var pairKey = (from, to) => `${from}>${to}`;
var defaultBytes = defaultSizeClass.bytes;
var idPattern = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var amount = (value, minimum, maximum) => typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
var duration = serializationMs;
var isRecord2 = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
var usesSites = (model) => model.networkLinks === void 0;
function siteTable(model) {
  const table = /* @__PURE__ */ new Map([[implicitSiteId, { id: implicitSiteId, latencyMs: defaultProfile.latencyMs, bandwidthMbps: defaultProfile.bandwidthMbps }]]);
  for (const site2 of Array.isArray(model.sites) ? model.sites : []) if (isRecord2(site2)) table.set(site2.id, site2);
  return table;
}
var siteOf = (host2) => host2.site ?? implicitSiteId;
function siteIssues({ hosts, sites, siteLinks }, report) {
  const declared = /* @__PURE__ */ new Set();
  if (sites !== void 0) {
    if (!Array.isArray(sites) || sites.length > 64) report("sites", "Enter up to 64 sites.");
    else for (const [index, site2] of sites.entries()) {
      const path2 = `sites[${index}]`;
      if (!isRecord2(site2)) {
        report(path2, "Enter a site.");
        continue;
      }
      if (typeof site2.id !== "string" || !idPattern.test(site2.id) || declared.has(site2.id)) report(`${path2}.id`, "Enter a unique site identifier.");
      declared.add(site2.id);
      if (!amount(site2.latencyMs, 0, 1e12)) report(`${path2}.latencyMs`, "Use a delay from zero to one trillion milliseconds.");
      if (!amount(site2.bandwidthMbps, 1e-3, 1e9)) report(`${path2}.bandwidthMbps`, "Use a bandwidth from 0.001 to one billion megabits per second.");
    }
  }
  const known = (id3) => id3 === implicitSiteId || typeof id3 === "string" && declared.has(id3);
  for (const [index, host2] of hosts.entries()) {
    if (host2.site !== void 0 && !known(host2.site)) report(`hosts[${index}].site`, "Choose a declared site.");
  }
  if (siteLinks === void 0) return;
  if (!Array.isArray(siteLinks) || siteLinks.length > 192) {
    report("siteLinks", "Enter up to 192 site links.");
    return;
  }
  const ids = /* @__PURE__ */ new Set();
  const joined = /* @__PURE__ */ new Set();
  for (const [index, link2] of siteLinks.entries()) {
    const path2 = `siteLinks[${index}]`;
    if (!isRecord2(link2)) {
      report(path2, "Enter a site link.");
      continue;
    }
    if (typeof link2.id !== "string" || !idPattern.test(link2.id) || ids.has(link2.id)) report(`${path2}.id`, "Enter a unique site link identifier.");
    ids.add(link2.id);
    if (!amount(link2.latencyMs, 0, 1e12)) report(`${path2}.latencyMs`, "Use a delay from zero to one trillion milliseconds.");
    if (!amount(link2.bandwidthMbps, 1e-3, 1e9)) report(`${path2}.bandwidthMbps`, "Use a bandwidth from 0.001 to one billion megabits per second.");
    linkOutageIssues(link2.outages, `${path2}.outages`, report);
    if (!known(link2.from)) report(`${path2}.from`, "Choose a site.");
    if (!known(link2.to) || link2.to === link2.from) report(`${path2}.to`, "Choose a different site.");
    else if (known(link2.from)) {
      const pair = [link2.from, link2.to].sort().join(">");
      if (joined.has(pair)) report(path2, `A site link already joins ${link2.from} and ${link2.to}.`);
      joined.add(pair);
    }
  }
}
function networkIssues(model) {
  const { hosts, networkLinks, eventSizes } = model;
  const faults = [];
  const report = (path2, message) => faults.push({ path: path2, message });
  siteIssues(model, report);
  if (eventSizes !== void 0) {
    if (!eventSizes || typeof eventSizes !== "object" || Array.isArray(eventSizes)) {
      report("eventSizes", "Enter event names and their payload sizes in bytes.");
    } else {
      for (const [event, bytes] of Object.entries(eventSizes)) {
        if (!idPattern.test(event) || !Number.isInteger(bytes) || !amount(bytes, 0, 1e9)) {
          report(`eventSizes.${event}`, "Use an event type and a whole size from zero to one billion bytes.");
        }
      }
    }
  }
  if (networkLinks === void 0) return faults;
  if (!Array.isArray(networkLinks) || networkLinks.length > 192) {
    report("networkLinks", "Enter up to 192 physical links.");
    return faults;
  }
  const hostIds = new Set(hosts.map((host2) => host2.id));
  const ids = /* @__PURE__ */ new Set();
  const connected = /* @__PURE__ */ new Set();
  function addDirection(from, to, path2) {
    const key = pairKey(from, to);
    if (connected.has(key)) report(path2, `A link already supplies the direction ${from} to ${to}.`);
    connected.add(key);
  }
  for (const [index, link2] of networkLinks.entries()) {
    const path2 = `networkLinks[${index}]`;
    if (!link2 || typeof link2 !== "object" || Array.isArray(link2)) {
      report(path2, "Enter a physical link.");
      continue;
    }
    if (typeof link2.id !== "string" || !idPattern.test(link2.id) || ids.has(link2.id)) {
      report(`${path2}.id`, "Enter a unique link identifier.");
    }
    ids.add(link2.id);
    if (!amount(link2.latencyMs, 0, 1e12)) report(`${path2}.latencyMs`, "Use a propagation delay from zero to one trillion milliseconds.");
    if (!amount(link2.bandwidthMbps, 1e-3, 1e9)) report(`${path2}.bandwidthMbps`, "Use a bandwidth from 0.001 to one billion megabits per second.");
    if (link2.bidirectional !== void 0 && typeof link2.bidirectional !== "boolean") {
      report(`${path2}.bidirectional`, "Choose one-way or bidirectional delivery.");
    }
    linkOutageIssues(link2.outages, `${path2}.outages`, report);
    if (!hostIds.has(link2.from)) report(`${path2}.from`, "Choose a source device.");
    if (!hostIds.has(link2.to) || link2.to === link2.from) report(`${path2}.to`, "Choose a different destination device.");
    if (hostIds.has(link2.from) && hostIds.has(link2.to) && link2.from !== link2.to) {
      addDirection(link2.from, link2.to, path2);
      if (link2.bidirectional) addDirection(link2.to, link2.from, path2);
    }
  }
  return faults;
}
var PhysicalNetwork = class _PhysicalNetwork {
  /** Site ids and host ids may coincide, so only connections between sites enter the routing graph in site mode. */
  constructor(links = [], sizes = {}, sites) {
    this.sizes = sizes;
    const graph = sites?.connections ?? links.flatMap(({ bidirectional, outages: _outages, ...link2 }) => bidirectional ? [
      { ...link2, device: link2.from, receiver: link2.to, link: link2.id },
      { ...link2, from: link2.to, to: link2.from, device: link2.to, receiver: link2.from, link: link2.id }
    ] : [{ ...link2, device: link2.from, receiver: link2.to, link: link2.id }]);
    this.directions = sites ? [...sites.egress.values(), ...graph] : graph;
    if (sites) this.#sites = { of: sites.of, egress: sites.egress };
    for (const direction2 of graph) {
      const edges = this.#outgoing.get(direction2.from) ?? [];
      edges.push(direction2);
      this.#outgoing.set(direction2.from, edges);
    }
    for (const edges of this.#outgoing.values()) edges.sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  }
  directions;
  #outgoing = /* @__PURE__ */ new Map();
  #paths = /* @__PURE__ */ new Map();
  #sites;
  /** A network whose payload sizes are resolved through the event type order: a subtype without a size takes its parents'. */
  static forModel(model) {
    const { sizes } = resolvedEventSizes(model, EventTypeOrder.of(model));
    return usesSites(model) ? _PhysicalNetwork.#siteNetwork(model, sizes) : new _PhysicalNetwork(model.networkLinks, sizes);
  }
  static #siteNetwork(model, sizes) {
    const table = siteTable(model);
    const of = new Map(model.hosts.map((host2) => [host2.id, siteOf(host2)]));
    const egress = new Map(model.hosts.map((host2) => {
      const site2 = table.get(siteOf(host2));
      return [host2.id, {
        id: `egress:${host2.id}`,
        from: host2.id,
        to: site2.id,
        latencyMs: site2.latencyMs,
        bandwidthMbps: site2.bandwidthMbps,
        device: host2.id
      }];
    }));
    const connections = (model.siteLinks ?? []).flatMap(({ id: id3, from, to, latencyMs, bandwidthMbps }) => [
      { id: `${id3}:${from}>${to}`, from, to, latencyMs, bandwidthMbps, link: id3 },
      { id: `${id3}:${to}>${from}`, from: to, to: from, latencyMs, bandwidthMbps, link: id3 }
    ]);
    return new _PhysicalNetwork([], sizes, { connections, of, egress });
  }
  /** Every explicit direction is reported; a site lane is reported once a frame used it. */
  get reportsUnusedDirections() {
    return !this.#sites;
  }
  bytes(event) {
    if (event === null) return 0;
    return Object.hasOwn(this.sizes, event) ? this.sizes[event] : defaultBytes;
  }
  route(from, to, event) {
    if (from === to) return [];
    const bytes = this.bytes(event);
    const key = `${from}>${to}:${bytes}`;
    if (!this.#paths.has(key)) this.#paths.set(key, this.#resolve(from, to, bytes));
    return this.#paths.get(key);
  }
  /** The two sites no chain of site links joins, for a pair of hosts that cannot exchange a frame; otherwise undefined. */
  unjoinedSites(fromHost, toHost) {
    if (!this.#sites || this.route(fromHost, toHost, null)) return void 0;
    return { from: this.#sites.of.get(fromHost), to: this.#sites.of.get(toHost) };
  }
  #resolve(from, to, bytes) {
    if (!this.#sites) return this.#shortest(from, to, bytes);
    const chain = this.#shortest(this.#sites.of.get(from), this.#sites.of.get(to), bytes);
    return chain && [this.#sites.egress.get(from), ...chain];
  }
  #shortest(from, to, bytes) {
    const pending = /* @__PURE__ */ new Map([[from, 0]]);
    const settled = /* @__PURE__ */ new Set();
    const previous = /* @__PURE__ */ new Map();
    while (pending.size) {
      const [node, cost] = [...pending].reduce((best, next) => next[1] < best[1] ? next : best);
      if (node === to) {
        const path2 = [];
        for (let hop = previous.get(to); hop; hop = previous.get(hop.from)) path2.push(hop);
        return path2.reverse();
      }
      pending.delete(node);
      settled.add(node);
      for (const direction2 of this.#outgoing.get(node) ?? []) {
        if (settled.has(direction2.to)) continue;
        const next = cost + direction2.latencyMs + duration(bytes, direction2.bandwidthMbps);
        if (next >= (pending.get(direction2.to) ?? Infinity)) continue;
        pending.set(direction2.to, next);
        previous.set(direction2.to, direction2);
      }
    }
    return null;
  }
};
var NetworkTransport = class {
  constructor(network, window, schedule, isHostUp) {
    this.network = network;
    this.window = window;
    this.schedule = schedule;
    this.isHostUp = isHostUp;
    for (const direction2 of network.directions) {
      this.#lanes.set(direction2, {
        nextFree: 0,
        waiting: [],
        head: 0,
        wakeScheduled: false,
        sample: { enqueuedFrames: 0, deliveredFrames: 0, deliveredBytes: 0, totalLatency: 0, busy: 0 }
      });
    }
  }
  #lanes = /* @__PURE__ */ new Map();
  /** Links inside an outage at a set time. */
  #downLinks = /* @__PURE__ */ new Set();
  /**
   * Frames wait in the link FIFO while their sending device is down or the link is inside an outage at a set time; an
   * in-flight frame finishes its hop.
   */
  #startWaiting(direction2, now) {
    const lane = this.#lanes.get(direction2);
    if (lane.wakeScheduled || direction2.device !== void 0 && !this.isHostUp(direction2.device)) return;
    if (direction2.link !== void 0 && this.#downLinks.has(direction2.link)) return;
    while (lane.head < lane.waiting.length) {
      if (lane.nextFree > now) {
        const freeAt = lane.nextFree;
        lane.wakeScheduled = true;
        this.schedule(freeAt, () => {
          lane.wakeScheduled = false;
          this.#startWaiting(direction2, freeAt);
        });
        return;
      }
      lane.nextFree = lane.waiting[lane.head++](now);
      if (lane.head >= 256 && lane.head * 2 >= lane.waiting.length) {
        lane.waiting = lane.waiting.slice(lane.head);
        lane.head = 0;
      }
    }
    lane.waiting.length = 0;
    lane.head = 0;
  }
  /** A link's outage at a set time begins or ends; at its end the frames waiting on it start crossing. */
  setLinkUp(link2, up, now) {
    if (!up) {
      this.#downLinks.add(link2);
      return;
    }
    this.#downLinks.delete(link2);
    for (const direction2 of this.network.directions) {
      if (direction2.link === link2) this.#startWaiting(direction2, now);
    }
  }
  deviceRepaired(host2, now) {
    for (const direction2 of this.network.directions) {
      if (direction2.device === host2) this.#startWaiting(direction2, now);
    }
  }
  send({ fromHost, toHost, event, time }, deliver, observe) {
    const path2 = this.network.route(fromHost, toHost, event);
    if (!path2) return false;
    const bytes = this.network.bytes(event);
    const { start: windowStart, end: windowEnd } = this.window;
    const advance = (index, arrival) => {
      const direction2 = path2[index];
      if (!direction2) return deliver();
      const lane = this.#lanes.get(direction2);
      lane.sample.enqueuedFrames += 1;
      lane.waiting.push((begins) => {
        const finishes = begins + ticks(duration(bytes, direction2.bandwidthMbps));
        const reaches = finishes + ticks(direction2.latencyMs);
        lane.sample.busy += Math.max(0, Math.min(finishes, windowEnd) - Math.max(begins, windowStart));
        const { id: id3, from, to } = direction2;
        observe?.({ id: id3, from, to, enqueued: arrival, starts: begins, finishes, arrives: reaches, bytes });
        this.schedule(reaches, () => {
          if (reaches >= windowStart && reaches < windowEnd) {
            lane.sample.deliveredFrames += 1;
            lane.sample.deliveredBytes += bytes;
            lane.sample.totalLatency += reaches - arrival;
          }
          advance(index + 1, reaches);
        });
        return finishes;
      });
      this.#startWaiting(direction2, arrival);
    };
    advance(0, time);
    return true;
  }
  samples() {
    return new Map([...this.#lanes].map(([direction2, lane]) => [direction2, lane.sample]));
  }
};
function summarizeNetwork(network, window, runs, sampling) {
  const width = window.end - window.start;
  return {
    observationStartMs: window.start,
    observationEndMs: window.end,
    links: network.directions.filter((direction2) => network.reportsUnusedDirections || runs.some((run) => run.get(direction2).enqueuedFrames > 0)).map((direction2) => {
      const rate = new Samples();
      const busy = new Samples();
      const latency = new ReplicationRatio();
      let deliveredFrames = 0;
      let deliveredBytes = 0;
      for (const run of runs) {
        const sample2 = run.get(direction2);
        rate.add(sample2.deliveredBytes * 8 / (width * 1e3));
        busy.add(milliseconds2(sample2.busy) / width);
        latency.add(milliseconds2(sample2.totalLatency), sample2.deliveredFrames);
        deliveredFrames += sample2.deliveredFrames;
        deliveredBytes += sample2.deliveredBytes;
      }
      const { id: id3, from, to, latencyMs, bandwidthMbps } = direction2;
      return {
        id: id3,
        from,
        to,
        propagationMs: latencyMs,
        bandwidthMbps,
        deliveredFrames,
        deliveredBytes,
        throughputMbps: rate.interval(sampling, { minimum: 0 }),
        utilization: busy.interval(sampling, probabilityBounds),
        latencyMs: latency.interval(sampling, { minimum: 0 })
      };
    })
  };
}
function messageTransit(model, fromHost, toHost, event) {
  const network = PhysicalNetwork.forModel(model);
  const path2 = network.route(fromHost, toHost, event);
  if (!path2) return null;
  const bytes = network.bytes(event);
  const time = path2.reduce((sum, hop) => sum + ticks(duration(bytes, hop.bandwidthMbps)) + ticks(hop.latencyMs), 0);
  return { bytes, ms: milliseconds2(time), hops: path2.map(({ id: id3, from, to }) => ({ id: id3, from, to })) };
}

// js/architecture-studio/watch.ts
var monitoringKinds = ["ping-echo", "heartbeat"];
function isMonitoringKind(kind2) {
  return monitoringKinds.includes(kind2);
}
var watchRules = Object.freeze({
  oneWatchdog: "A monitoring connector has one watchdog.",
  watchPorts: "Attach the watchdog's Watch ports to the watchdog roles.",
  pingAndEcho: "Attach both the ping and the echo port of each watched component.",
  notItself: "A watchdog cannot watch itself.",
  heartbeatRoutine: "Attach a heartbeat output that has a Heartbeat routine.",
  fixedElements: "A monitoring connector's elements are fixed.",
  watchdogTimeout: "A monitoring connector takes its timeout from its watchdog."
});
var memberOf = (endpoint) => endpoint.split(".")[0];
var portOf = (endpoint) => endpoint.split(".")[1];
var authored = (binding2) => binding2.authoredEndpoint ?? binding2.endpoint;
var byExpandedEndpoint = (attachments) => attachments.map((binding2) => ({ ...binding2, authoredEndpoint: binding2.endpoint }));
function onWatchdogSide(kind2, binding2) {
  if (kind2 === "heartbeat") return binding2.direction === "output";
  return binding2.phase === "request" === (binding2.direction === "input");
}
function isWatchedAttachment(kind2, binding2) {
  return isMonitoringKind(kind2) && !onWatchdogSide(kind2, binding2);
}
function monitoringSides(connector2) {
  const watchdog = connector2.attachments.filter((binding2) => onWatchdogSide(connector2.kind, binding2));
  const watched = /* @__PURE__ */ new Map();
  for (const binding2 of connector2.attachments) {
    if (onWatchdogSide(connector2.kind, binding2)) continue;
    const member = memberOf(authored(binding2));
    watched.set(member, [...watched.get(member) ?? [], binding2]);
  }
  return { watchdog, watched };
}
function expandedMonitoringSides(connector2) {
  return monitoringSides({ kind: connector2.kind, attachments: byExpandedEndpoint(connector2.attachments) });
}
function soleWatchdog(watchdog) {
  const members2 = new Set(watchdog.map((binding2) => memberOf(authored(binding2))));
  return members2.size === 1 ? [...members2][0] : void 0;
}
function watchPortFor(kind2, binding2, watch2) {
  return kind2 === "ping-echo" && binding2.phase === "request" ? watch2.output : watch2.input;
}
function watchPortsMatch(kind2, watchdog, watch2) {
  if (!watch2 || watch2.method !== kind2 || watchdog.length !== (kind2 === "ping-echo" ? 2 : 1)) return false;
  return watchdog.every((binding2) => portOf(authored(binding2)) === watchPortFor(kind2, binding2, watch2));
}
function watchedPortsMatch(kind2, bindings, type) {
  if (kind2 === "heartbeat") {
    return bindings.every((binding2) => type?.heartbeats?.some((routine) => routine.output === portOf(authored(binding2))) === true);
  }
  return bindings.length === 2 && bindings.some((binding2) => binding2.phase === "request") && bindings.some((binding2) => binding2.phase === "reply");
}
function monitoringIssues(connector2, typeOf, forRun) {
  const { kind: kind2 } = connector2;
  const { watchdog, watched } = monitoringSides(connector2);
  const issues = /* @__PURE__ */ new Set();
  const owner2 = soleWatchdog(watchdog);
  if (watchdog.length ? owner2 === void 0 : forRun) issues.add(watchRules.oneWatchdog);
  if (owner2 !== void 0 && !watchPortsMatch(kind2, watchdog, typeOf(owner2)?.watch)) issues.add(watchRules.watchPorts);
  for (const [member, bindings] of watched) {
    if (member === owner2) issues.add(watchRules.notItself);
    if (!watchedPortsMatch(kind2, bindings, typeOf(member))) {
      issues.add(kind2 === "heartbeat" ? watchRules.heartbeatRoutine : watchRules.pingAndEcho);
    }
  }
  return [...issues];
}
function monitoringLegs(connector2) {
  const { watchdog, watched } = monitoringSides(connector2);
  const legs = [];
  for (const bindings of watched.values()) {
    for (const binding2 of bindings) {
      const partner = watchdog.find((candidate) => candidate.phase === binding2.phase);
      if (!partner) continue;
      legs.push(binding2.direction === "output" ? { from: partner, to: binding2 } : { from: binding2, to: partner });
    }
  }
  return legs;
}
function withWatchdogTimeout(connector2, typeOf) {
  if (connector2.kind !== "ping-echo") return connector2;
  const owner2 = soleWatchdog(monitoringSides({ kind: connector2.kind, attachments: byExpandedEndpoint(connector2.attachments) }).watchdog);
  const timeoutMs = owner2 === void 0 ? void 0 : typeOf(owner2)?.watch?.timeoutMs;
  if (timeoutMs === void 0) return connector2;
  const elements = connector2.elements.map((element) => element.element === "reply" ? { ...element, timeoutMs } : element);
  return { ...connector2, elements };
}
function detectionBounds(watch2, travelMs, answerMs = 0) {
  const [interval, timeout, travel, answer] = [watch2.intervalMs, watch2.timeoutMs, travelMs, answerMs].map(ticks);
  const bounds = watch2.method === "ping-echo" ? [Math.max(0, timeout - travel - answer), interval + timeout] : [timeout + travel - interval, timeout + travel];
  return { minMs: milliseconds2(bounds[0]), maxMs: milliseconds2(bounds[1]) };
}
function monitoringExpectations(model, connectors) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  const instances = new Map(model.instances.map((instance) => [instance.id, instance]));
  const typeOf = (member) => types.get(instances.get(member)?.type ?? "");
  return connectors.flatMap((connector2) => {
    if (!isMonitoringKind(connector2.kind)) return [];
    const method = connector2.kind;
    const { watchdog: sides, watched } = monitoringSides({ kind: method, attachments: byExpandedEndpoint(connector2.attachments) });
    const watchdog = soleWatchdog(sides);
    const watch2 = watchdog === void 0 ? void 0 : typeOf(watchdog)?.watch;
    if (watchdog === void 0 || !watch2) return [];
    const delay = connector2.elements.find((element) => element.element === "transfer")?.delayMs ?? 0;
    return [...watched].flatMap(([component2, bindings]) => {
      const request = bindings.find((binding2) => binding2.phase !== "reply");
      const [from, to] = method === "ping-echo" ? [watchdog, component2] : [component2, watchdog];
      const transit = messageTransit(model, instances.get(from).host, instances.get(to).host, request.event);
      if (!transit) return [];
      const travelMs = milliseconds2(ticks(delay) + ticks(transit.ms));
      const answerMs = method === "ping-echo" ? longestAnswer(typeOf(component2), portOf(request.endpoint)) : 0;
      return [{ watchdog, component: component2, method, travelMs, answerMs, ...detectionBounds(watch2, travelMs, answerMs) }];
    });
  });
}
function longestAnswer(type, input) {
  const durations = (type?.handlers ?? []).filter((handler2) => handler2.input === input).flatMap((handler2) => handler2.outcomes.map((outcome2) => outcome2.durationMs));
  return Math.max(0, ...durations);
}

// js/architecture-studio/connector-elements.ts
var slots = [
  ["join", "Join"],
  ["shared", "shared Buffer"],
  ["distribute", "Distribute"],
  ["receiver", "receiver Buffer"],
  ["transfer", "Transfer"],
  ["deliver", "Deliver"],
  ["reply", "Reply"]
];
var orderSentence = `The order is ${slots.map(([, name]) => name).join(", ")}.`;
var slotOf = (element) => element.element === "buffer" ? element.scope : element.element;
var elementRules = Object.freeze({
  bufferForWaiting: "Wait and poll need a buffer to hold the item.",
  readyForSharedWaiting: "With only a shared buffer, waiting needs Distribute to one ready receiver.",
  directOnly: "Join and Reply carry each item straight to its receiver, so they combine with no buffer.",
  joinOrReply: "Join and Reply cannot be combined.",
  replyNeedsCallRoles: "Reply needs the request and reply roles of a call\u2013return connector type.",
  callRolesNeedReply: "A connector type with request and reply roles needs Reply.",
  required: "Add {name}: every connector has one Distribute, one Transfer and one Deliver."
});
var freeze = (elements) => Object.freeze(elements.map((element) => Object.freeze(element)));
var fanout = (to) => [{ element: "distribute", to }, { element: "transfer", delayMs: 0 }, { element: "deliver", whenBusy: "reject" }];
var queue = [
  { element: "buffer", scope: "shared", capacity: 8, whenFull: "drop-newest" },
  { element: "distribute", to: "one-ready" },
  { element: "transfer", delayMs: 0 },
  { element: "deliver", whenBusy: "poll", retryMs: 1 }
];
var presets = Object.freeze({
  broadcast: freeze(fanout("all")),
  "publish-subscribe": freeze(fanout("matching")),
  pipe: freeze([
    { element: "buffer", scope: "shared", capacity: 8, whenFull: "block" },
    { element: "distribute", to: "one-ready" },
    { element: "transfer", delayMs: 0 },
    { element: "deliver", whenBusy: "wait" }
  ]),
  "message-queue": freeze(queue),
  "competing-queue": freeze(queue),
  "correlated-join": freeze([{ element: "join", timeoutMs: 1e3 }, ...fanout("all")]),
  "call-return": freeze([...fanout("all"), { element: "reply", timeoutMs: 1e3, replyDelayMs: 0, callerWaits: true }]),
  // The Reply's timeout is the watchdog's (watch.ts, `withWatchdogTimeout`); 200 ms is the default ping/echo timeout.
  "ping-echo": freeze([...fanout("all"), { element: "reply", timeoutMs: 200, replyDelayMs: 0, callerWaits: false }]),
  heartbeat: freeze(fanout("all"))
});
function presetElements(kind2) {
  return presets[kind2].map((element) => ({ ...element }));
}
function elementPipeline(elements) {
  const pipeline = {};
  for (const element of elements) pipeline[slotOf(element)] = element;
  return pipeline;
}
function settingTargets(elements) {
  const { join: join2, shared, deliver, reply } = elementPipeline(elements);
  const keys = /* @__PURE__ */ new Set(["delayMs"]);
  if (shared) keys.add("capacity").add("overflow");
  if (deliver?.whenBusy === "poll") keys.add("retryMs");
  if (join2 || reply) keys.add("timeoutMs");
  if (reply) keys.add("replyDelayMs").add("blocking");
  return keys;
}
function applySettings(elements, settings2 = {}) {
  return elements.map((element) => {
    switch (element.element) {
      case "transfer":
        return settings2.delayMs === void 0 ? { ...element } : { ...element, delayMs: settings2.delayMs };
      case "buffer":
        if (element.scope !== "shared") return { ...element };
        return {
          ...element,
          ...settings2.capacity !== void 0 && { capacity: settings2.capacity },
          ...settings2.overflow !== void 0 && { whenFull: settings2.overflow === "drop" ? "drop-newest" : "block" }
        };
      case "deliver":
        return element.whenBusy === "poll" && settings2.retryMs !== void 0 ? { ...element, retryMs: settings2.retryMs } : { ...element };
      case "join":
        return settings2.timeoutMs === void 0 ? { ...element } : { ...element, timeoutMs: settings2.timeoutMs };
      case "reply":
        return {
          ...element,
          ...settings2.timeoutMs !== void 0 && { timeoutMs: settings2.timeoutMs },
          ...settings2.replyDelayMs !== void 0 && { replyDelayMs: settings2.replyDelayMs },
          ...settings2.blocking !== void 0 && { callerWaits: settings2.blocking }
        };
      default:
        return { ...element };
    }
  });
}
function connectorElements(type, overrides) {
  const base = type.elements ? type.elements.map((element) => ({ ...element })) : presetElements(type.kind);
  return applySettings(applySettings(base, type.settings), overrides);
}
function admitsSeveralReceivers(base) {
  return namedConnectorProtocols[base].maximum.output > 1;
}
function classifyElements(elements, base) {
  if (base !== void 0 && isMonitoringKind(base)) return base;
  const { join: join2, shared, distribute, deliver, reply } = elementPipeline(elements);
  if (reply) return "call-return";
  if (join2) return "correlated-join";
  if (distribute?.to === "matching") return "publish-subscribe";
  if (shared) {
    if (shared.whenFull === "block" && deliver?.whenBusy === "wait") return "pipe";
    return base !== void 0 && admitsSeveralReceivers(base) ? "competing-queue" : "message-queue";
  }
  return "broadcast";
}
var row2 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var finiteTime = (value, minimum = 0) => typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= 1e12;
var timeMessage = "Enter a finite time in milliseconds within the supported range.";
var choice = (values) => (value) => values.includes(value);
var parameterChecks = {
  join: { timeoutMs: (value) => finiteTime(value, Number.MIN_VALUE) ? void 0 : timeMessage },
  buffer: {
    scope: (value) => choice(["shared", "receiver"])(value) ? void 0 : "Choose shared or receiver.",
    capacity: (value) => Number.isInteger(value) && value >= 1 && value <= 1e4 ? void 0 : "Enter a capacity from 1 to 10000 items.",
    whenFull: (value) => choice(["block", "drop-newest", "drop-oldest"])(value) ? void 0 : "Choose block, drop-newest or drop-oldest."
  },
  distribute: { to: (value) => choice(["all", "matching", "one-ready"])(value) ? void 0 : "Choose all, matching or one-ready." },
  transfer: { delayMs: (value) => finiteTime(value) ? void 0 : timeMessage },
  deliver: {
    whenBusy: (value) => choice(["reject", "wait", "poll"])(value) ? void 0 : "Choose reject, wait or poll.",
    retryMs: (value) => value === void 0 || finiteTime(value, Number.MIN_VALUE) ? void 0 : timeMessage
  },
  reply: {
    timeoutMs: (value) => finiteTime(value, Number.MIN_VALUE) ? void 0 : timeMessage,
    replyDelayMs: (value) => finiteTime(value) ? void 0 : timeMessage,
    callerWaits: (value) => typeof value === "boolean" ? void 0 : "Enter true or false."
  }
};
function checkElement(value, index) {
  if (!row2(value) || typeof value.element !== "string" || !Object.hasOwn(parameterChecks, value.element)) {
    return [{ index, field: "element", message: "Choose join, buffer, distribute, transfer, deliver or reply." }];
  }
  const checks = parameterChecks[value.element];
  const issues = [];
  for (const key of Object.keys(value)) {
    if (key !== "element" && !Object.hasOwn(checks, key)) issues.push({ index, field: key, message: "This parameter is unavailable for this element." });
  }
  for (const [key, check] of Object.entries(checks)) {
    const message = check(value[key]);
    if (message) issues.push({ index, field: key, message });
  }
  if (value.element === "deliver" && value.whenBusy === "poll" && value.retryMs === void 0) {
    issues.push({ index, field: "retryMs", message: "Enter a retry interval for poll." });
  }
  return issues.length ? issues : value;
}
function orderIssues(elements) {
  const issues = [];
  const rank = (slot2) => slots.findIndex(([name]) => name === slot2);
  const seen = /* @__PURE__ */ new Set();
  let furthest = -1;
  for (const [index, element] of elements.entries()) {
    const slot2 = slotOf(element);
    const [, name] = slots[rank(slot2)];
    if (seen.has(slot2)) {
      issues.push({ index, message: `Use one ${name}.` });
      continue;
    }
    seen.add(slot2);
    if (rank(slot2) < furthest) {
      issues.push({ index, message: `${name} is out of order: place it before ${slots[furthest][1]}. ${orderSentence}` });
      continue;
    }
    furthest = rank(slot2);
  }
  for (const slot2 of ["distribute", "transfer", "deliver"]) {
    if (!seen.has(slot2)) issues.push({ message: elementRules.required.replace("{name}", slots[rank(slot2)][1]) });
  }
  return issues;
}
function compositionIssues(pipeline, callRoles) {
  const { join: join2, shared, distribute, receiver: receiver2, deliver, reply } = pipeline;
  const issues = [];
  const holds = deliver.whenBusy !== "reject";
  if (holds && !shared && !receiver2) issues.push({ message: elementRules.bufferForWaiting });
  else if (holds && shared && !receiver2 && distribute.to !== "one-ready") issues.push({ message: elementRules.readyForSharedWaiting });
  if ((join2 || reply) && (shared || receiver2)) issues.push({ message: elementRules.directOnly });
  if (join2 && reply) issues.push({ message: elementRules.joinOrReply });
  if (reply && !callRoles) issues.push({ message: elementRules.replyNeedsCallRoles });
  if (!reply && callRoles) issues.push({ message: elementRules.callRolesNeedReply });
  return issues;
}
function elementIssues(value, callRoles) {
  if (!Array.isArray(value) || value.length > slots.length) return [{ message: `Enter a list of up to ${slots.length} elements.` }];
  const checked = value.map(checkElement);
  const malformed = checked.flatMap((result) => Array.isArray(result) ? result : []);
  if (malformed.length) return malformed;
  const elements = checked;
  const order = orderIssues(elements);
  return order.length ? order : compositionIssues(elementPipeline(elements), callRoles);
}

// js/architecture-studio/named-connectors.ts
function role2(id3, direction2, event = "Event", phase2) {
  return { id: id3, direction: direction2, event, ...phase2 && { phase: phase2 } };
}
function protocol(definition) {
  const roles = definition.roles.map((entry) => Object.freeze(entry));
  return Object.freeze({
    ...definition,
    roles: Object.freeze(roles),
    defaults: Object.freeze(definition.defaults),
    maximum: Object.freeze(definition.maximum)
  });
}
var fanout2 = { input: 64, output: 64 };
var namedConnectorProtocols = Object.freeze({
  broadcast: protocol({
    label: "Broadcast",
    roles: [role2("sender", "input"), role2("receiver", "output")],
    defaults: { delayMs: 0 },
    maximum: fanout2
  }),
  "publish-subscribe": protocol({
    label: "Publish\u2013subscribe",
    roles: [role2("publisher", "input"), role2("subscriber", "output")],
    defaults: { delayMs: 0 },
    maximum: fanout2
  }),
  pipe: protocol({
    label: "Pipe",
    roles: [role2("writer", "input"), role2("reader", "output")],
    defaults: { delayMs: 0, capacity: 8 },
    maximum: { input: 1, output: 1 }
  }),
  "message-queue": protocol({
    label: "Message queue",
    roles: [role2("producer", "input"), role2("consumer", "output")],
    defaults: { delayMs: 0, capacity: 8, overflow: "drop", retryMs: 1 },
    maximum: { input: 64, output: 1 }
  }),
  "competing-queue": protocol({
    label: "Competing consumers",
    roles: [role2("producer", "input"), role2("consumer", "output")],
    defaults: { delayMs: 0, capacity: 8, overflow: "drop", retryMs: 1 },
    maximum: fanout2
  }),
  "correlated-join": protocol({
    label: "Join",
    roles: [role2("branch", "input"), role2("complete", "output")],
    defaults: { delayMs: 0, timeoutMs: 1e3 },
    maximum: { input: 64, output: 1 }
  }),
  "call-return": protocol({
    label: "Call\u2013return",
    roles: [
      role2("caller", "input", "Request", "request"),
      role2("callee", "output", "Request", "request"),
      role2("response", "input", "Reply", "reply"),
      role2("return", "output", "Reply", "reply")
    ],
    defaults: { delayMs: 0, replyDelayMs: 0, timeoutMs: 1e3, blocking: true },
    maximum: fanout2
  }),
  // The two monitoring kinds belong to a watchdog: one watchdog, any number of watched components (watch.ts).
  "ping-echo": protocol({
    label: "Ping/echo",
    roles: [
      role2("watchdog", "input", "Ping", "request"),
      role2("monitored", "output", "Ping", "request"),
      role2("answer", "input", "Echo", "reply"),
      role2("report", "output", "Echo", "reply")
    ],
    defaults: { delayMs: 0, replyDelayMs: 0 },
    maximum: fanout2
  }),
  heartbeat: protocol({
    label: "Heartbeat",
    roles: [role2("monitored", "input", "Heartbeat"), role2("watchdog", "output", "Heartbeat")],
    defaults: { delayMs: 0 },
    maximum: fanout2
  })
});
var identifier = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var id2 = (value) => typeof value === "string" && identifier.test(value);
var row3 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var kind = (value) => typeof value === "string" && Object.hasOwn(namedConnectorProtocols, value);
var direction = (value) => value === "input" || value === "output";
var phase = (value) => value === "request" || value === "reply";
var owner = (endpoint) => endpoint.split(".")[0];
function records2(value, path2, report, limit = 64) {
  if (!Array.isArray(value) || value.length > limit) {
    report(path2, `Enter a list of up to ${limit} records.`);
    return [];
  }
  return value.flatMap((record3, index) => {
    const field2 = `${path2}[${index}]`;
    if (row3(record3)) return [[record3, field2]];
    report(field2, "Enter an object.");
    return [];
  });
}
function settingProblem(key, setting, elements, kind2) {
  if (key === "overflow" && classifyElements(elements) === "pipe") return "A pipe blocks its writer when full. Use a message queue to drop.";
  if (isMonitoringKind(kind2) && key === "timeoutMs") return watchRules.watchdogTimeout;
  if (isMonitoringKind(kind2) && key === "blocking") return "This setting is unavailable for the selected protocol.";
  if (!settingTargets(elements).has(key)) return "This setting is unavailable for the selected protocol.";
  const number2 = typeof setting === "number" && Number.isFinite(setting);
  switch (key) {
    case "capacity":
      if (number2 && Number.isInteger(setting) && setting === 0) return "A buffered connector holds at least one item.";
      return number2 && Number.isInteger(setting) && setting >= 1 && setting <= 1e4 ? void 0 : "Enter a capacity from 1 to 10000 items.";
    case "overflow":
      return setting === "drop" || setting === "block" ? void 0 : "Choose drop or block.";
    case "blocking":
      return typeof setting === "boolean" ? void 0 : "Enter true or false.";
    default: {
      const minimum = key === "retryMs" || key === "timeoutMs" ? Number.MIN_VALUE : 0;
      return number2 && setting >= minimum && setting <= 1e12 ? void 0 : "Enter a finite time in milliseconds within the supported range.";
    }
  }
}
function checkSettings(value, elements, kind2, path2, report) {
  if (!row3(value)) {
    report(path2, "Enter a connector settings object.");
    return false;
  }
  let valid = true;
  for (const [key, setting] of Object.entries(value)) {
    const problem = settingProblem(key, setting, elements, kind2);
    if (!problem) continue;
    report(`${path2}.${key}`, problem);
    valid = false;
  }
  return valid;
}
function checkRoles(value, protocol2, path2, order, report) {
  const roles = [];
  const names = /* @__PURE__ */ new Set();
  for (const [role3, field2] of records2(value, path2, report, protocol2.roles.length)) {
    const { id: name, direction: orientation, event, phase: stage } = role3;
    if (!id2(name) || names.has(name)) report(`${field2}.id`, "Use a unique role identifier.");
    else names.add(name);
    if (!direction(orientation)) report(`${field2}.direction`, "Choose input or output from the connector\u2019s perspective.");
    if (!id2(event)) report(`${field2}.event`, "Name an event type.");
    if (!protocol2.roles.some((candidate) => candidate.phase === stage)) report(`${field2}.phase`, "Choose a phase used by this protocol.");
    if (id2(name) && direction(orientation) && id2(event)) roles.push({ id: name, direction: orientation, event, ...phase(stage) && { phase: stage } });
  }
  for (const expected of protocol2.roles) {
    const count = roles.filter((role3) => role3.direction === expected.direction && role3.phase === expected.phase).length;
    if (count !== 1) report(path2, `Declare one ${expected.phase ? `${expected.phase} ` : ""}${expected.direction} role.`);
  }
  for (const input of roles.filter((role3) => role3.direction === "input")) {
    const output = roles.find((role3) => role3.direction === "output" && role3.phase === input.phase);
    if (output && !order.conforms(input.event, output.event)) {
      report(path2, order.declared ? "The input role's event type must be the output role's type or one of its subtypes." : "The input and output for the same phase must carry the same event type.");
    }
  }
  return roles;
}
function checkElements(value, protocol2, path2, report) {
  const issues = elementIssues(value, protocol2.roles.some((role3) => role3.phase !== void 0));
  for (const { index, field: field2, message } of issues) {
    report(index === void 0 ? path2 : `${path2}[${index}]${field2 === void 0 ? "" : `.${field2}`}`, message);
  }
  return issues.length === 0;
}
function readTypes(value, order, report) {
  const result = /* @__PURE__ */ new Map();
  for (const [record3, path2] of records2(value === void 0 ? [] : value, "connectorTypes", report)) {
    const { id: name, kind: program, roles, settings: settings2, elements } = record3;
    if (!id2(name) || result.has(name)) {
      report(`${path2}.id`, "Use a unique connector type identifier.");
      continue;
    }
    if (!kind(program)) {
      report(`${path2}.kind`, "Choose a supported connector protocol.");
      continue;
    }
    const descriptor = namedConnectorProtocols[program];
    const fields = checkRoles(roles, descriptor, `${path2}.roles`, order, report);
    if (elements !== void 0 && isMonitoringKind(program)) report(`${path2}.elements`, watchRules.fixedElements);
    const authored2 = elements !== void 0 && !isMonitoringKind(program) && checkElements(elements, descriptor, `${path2}.elements`, report) ? elements : void 0;
    const pipeline = authored2 ?? presetElements(program);
    const defaults = settings2 !== void 0 && checkSettings(settings2, pipeline, program, `${path2}.settings`, report) ? settings2 : void 0;
    result.set(name, { id: name, kind: program, roles: fields, settings: defaults, ...authored2 && { elements: authored2 } });
  }
  return result;
}
function signatures(model) {
  const groups = [...model.types, ...model.assemblyLibrary ?? []].map((template2) => {
    const ports = /* @__PURE__ */ new Map();
    for (const direction2 of ["input", "output"]) {
      for (const { id: id3, event } of template2[`${direction2}s`]) ports.set(id3, { direction: direction2, event });
    }
    return [template2, ports];
  });
  const primitive = new Map(groups.slice(0, model.types.length).map(([item, ports]) => [item.id, ports]));
  const compound = new Map(groups.slice(model.types.length).map(([item, ports]) => [item.id, ports]));
  return (scope) => new Map([
    ...scope.instances.map((item) => [item.id, primitive.get(item.type)]),
    ...(scope.assemblies ?? []).map((item) => [item.id, compound.get(item.definition)])
  ]);
}
function attachmentPort(members2, endpoint) {
  if (typeof endpoint !== "string") return void 0;
  const [member, port2, extra] = endpoint.split(".");
  return extra === void 0 ? members2.get(member)?.get(port2) : void 0;
}
function attachmentRefusal(roleName, role3, endpoint, port2, order) {
  const required5 = role3.direction === "input" ? "output" : "input";
  const fits = port2.direction === required5 && (required5 === "output" ? order.conforms(port2.event, role3.event) : order.conforms(role3.event, port2.event));
  if (fits) return void 0;
  const wanted = !order.declared ? `carrying ${role3.event}` : required5 === "output" ? `carrying ${role3.event} or one of its subtypes` : `accepting ${role3.event} or one of its supertypes`;
  return `${roleName} requires a component ${required5} ${wanted}. ${endpoint} is an ${port2.direction} carrying ${port2.event}. Choose a matching port for this attachment.`;
}
function ownBuffer(value, role3, hasReceiverBuffer, field2, report) {
  if (value === void 0) return void 0;
  if (role3.direction !== "output" || !hasReceiverBuffer) {
    report(field2, "Give a buffer of its own only to a receiving attachment of a connector type with a receiver buffer.");
    return void 0;
  }
  const { capacity, whenFull } = row3(value) ? value : {};
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1e5) {
    report(`${field2}.capacity`, "Write the capacity as a whole number from 1 to 100000.");
    return void 0;
  }
  if (!["block", "drop-newest", "drop-oldest"].includes(whenFull)) {
    report(`${field2}.whenFull`, "Choose block, drop-newest or drop-oldest.");
    return void 0;
  }
  return { capacity, whenFull };
}
function readAttachments(value, type, members2, connector2, order, report) {
  const roles = new Map(type.roles.map((role3) => [role3.id, role3]));
  const pipeline = elementPipeline(connectorElements(type));
  const subscribes = pipeline.distribute.to === "matching";
  const attachments = [];
  const endpoints = /* @__PURE__ */ new Set();
  for (const [binding2, field2] of records2(value, connector2.path, report, 128)) {
    const { role: name, endpoint, match } = binding2;
    const role3 = typeof name === "string" ? roles.get(name) : void 0;
    if (!role3) {
      report(`${field2}.role`, "Choose a role on the selected connector type.");
      continue;
    }
    const port2 = attachmentPort(members2, endpoint);
    const required5 = role3.direction === "input" ? "output" : "input";
    const roleName = `${connector2.name}.${role3.id}`;
    if (typeof endpoint !== "string" || !port2) {
      report(`${field2}.endpoint`, `Connect ${roleName} to an existing component ${required5} that carries ${role3.event}.`);
      continue;
    }
    const refusal = attachmentRefusal(roleName, role3, endpoint, port2, order);
    if (refusal) {
      report(`${field2}.endpoint`, refusal);
      continue;
    }
    if (endpoints.has(endpoint)) report(`${field2}.endpoint`, "Attach this member port only once to this connector.");
    endpoints.add(endpoint);
    if (match !== void 0 && (!subscribes || role3.direction !== "output" || !id2(match))) {
      report(`${field2}.match`, "Match one topic identifier on a subscriber attachment, or omit the match.");
    }
    const buffer = ownBuffer(binding2.buffer, role3, Boolean(pipeline.receiver), `${field2}.buffer`, report);
    attachments.push({
      role: role3.id,
      endpoint,
      authoredEndpoint: endpoint,
      direction: role3.direction,
      event: role3.event,
      ...role3.phase && { phase: role3.phase },
      ...typeof match === "string" && { match },
      ...buffer && { buffer },
      path: field2
    });
  }
  return attachments;
}
function checkedCounts(connector2, roles, report, forRun) {
  const { id: name, kind: kind2, attachments, path: path2 } = connector2;
  const field2 = `${path2}.attachments`;
  const { join: join2, distribute, reply } = elementPipeline(connector2.elements);
  if (!reply) {
    const limits = namedConnectorProtocols[kind2].maximum;
    const maximum = { input: limits.input, output: join2 ? 1 : limits.output };
    for (const direction2 of ["input", "output"]) {
      const count = attachments.filter((binding2) => binding2.direction === direction2).length;
      if (count > maximum[direction2]) report(field2, `This protocol accepts up to ${maximum[direction2]} ${direction2} attachment(s).`);
      const minimum = join2 && direction2 === "input" ? 2 : 1;
      if (forRun && count < minimum) {
        const role3 = roles.find((item) => item.direction === direction2);
        const memberDirection = direction2 === "input" ? "output" : "input";
        const ports = minimum === 1 ? `a component ${memberDirection} port` : `two distinct component ${memberDirection} ports`;
        const participants = distribute.to === "matching" ? direction2 === "input" ? " publisher" : " subscriber" : "";
        report(
          field2,
          `Connect ${name}.${role3.id} to ${ports} carrying ${role3.event}.${participants ? ` The bus needs a${participants} before it can run.` : ""}`,
          { connectorRole: role3.id }
        );
      }
    }
    return;
  }
  const service2 = attachments.filter((binding2) => binding2.phase === "request" && binding2.direction === "output");
  const response = attachments.filter((binding2) => binding2.phase === "reply" && binding2.direction === "input");
  if (service2.length > 1 || response.length > 1) report(field2, "A call\u2013return connector has one callee request and one callee reply attachment.");
  const senders = attachments.filter((binding2) => binding2.phase === "request" && binding2.direction === "input");
  const receivers = attachments.filter((binding2) => binding2.phase === "reply" && binding2.direction === "output");
  for (const alternatives2 of [senders, receivers]) {
    if (alternatives2.length > namedConnectorProtocols[kind2].maximum.input - 1) report(field2, "Use at most 63 calling members.");
    const memberNames = alternatives2.map((binding2) => owner(binding2.authoredEndpoint));
    if (new Set(memberNames).size < memberNames.length) report(field2, "Use one request and one return port for each calling member.");
  }
  if (!forRun) return;
  checkCallPairing(name, field2, roles, { service: service2[0], response: response[0], senders, receivers }, report);
}
function checkCallPairing(name, field2, roles, { service: service2, response, senders, receivers }, report) {
  const roleFor = (phase2, direction2) => roles.find((arm) => arm.phase === phase2 && arm.direction === direction2);
  const missing = (role3, guidance) => report(
    field2,
    `Connect ${name}.${role3.id} ${guidance}`,
    { connectorRole: role3.id }
  );
  if (!service2) {
    const role3 = roleFor("request", "output");
    missing(role3, `to the callee\u2019s input port carrying ${role3.event}.`);
  }
  if (!response) {
    const role3 = roleFor("reply", "input");
    missing(role3, service2 ? `to a ${role3.event} output on ${owner(service2.authoredEndpoint)}, the member receiving the request.` : `to the callee\u2019s output port carrying ${role3.event}.`);
  } else if (service2 && owner(response.authoredEndpoint) !== owner(service2.authoredEndpoint)) {
    report(
      `${response.path}.endpoint`,
      `${name}.${response.role} is attached to ${response.authoredEndpoint}, but requests go to ${service2.authoredEndpoint}. Move this attachment to a ${response.event} output on ${owner(service2.authoredEndpoint)} so the callee can reply.`
    );
  }
  const senderMembers = new Set(senders.map((arm) => owner(arm.authoredEndpoint)));
  const receiverMembers = new Set(receivers.map((arm) => owner(arm.authoredEndpoint)));
  const missingReturns = senders.filter((arm) => !receiverMembers.has(owner(arm.authoredEndpoint)));
  const strayReturns = receivers.filter((arm) => !senderMembers.has(owner(arm.authoredEndpoint)));
  if (missingReturns.length === 1 && strayReturns.length === 1) {
    const [sender] = missingReturns;
    const [returning] = strayReturns;
    report(
      `${returning.path}.endpoint`,
      `${name}.${returning.role} returns to ${returning.authoredEndpoint}, but ${sender.authoredEndpoint} makes the unpaired call. Move this attachment to a ${returning.event} input on ${owner(sender.authoredEndpoint)} so the reply reaches its caller.`
    );
    return;
  }
  for (const arm of strayReturns) {
    const role3 = roleFor("request", "input");
    report(
      `${arm.path}.endpoint`,
      `${name}.${arm.role} returns to ${arm.authoredEndpoint}, whose member has no request attachment. Move this reply to a member that calls through ${name}.${role3.id}, or attach a request output from ${owner(arm.authoredEndpoint)}.`
    );
  }
  if (!senders.length && !receivers.length) {
    const role3 = roleFor("request", "input");
    missing(role3, `to a caller\u2019s output port carrying ${role3.event}.`);
  }
  for (const arm of missingReturns) {
    const role3 = roleFor("reply", "output");
    missing(role3, `to a ${role3.event} input on ${owner(arm.authoredEndpoint)} so the reply returns to the member calling from ${arm.authoredEndpoint}.`);
  }
}
function readScope2(scope, members2, types, path2, report, componentTypes, forRun, order) {
  const memberTypes = new Map(scope.instances.map((instance) => [instance.id, componentTypes.get(instance.type)]));
  const names = /* @__PURE__ */ new Set([...members2.keys(), ...scope.connections.map((connection) => connection.id)]);
  const outputs = new Set(scope.connections.map((connection) => connection.from));
  const list2 = [];
  const authored2 = scope.connectorInstances === void 0 ? [] : scope.connectorInstances;
  for (const [record3, item] of records2(authored2, `${path2}connectorInstances`, report)) {
    const { id: name, type: typeId, attachments, settings: settings2 } = record3;
    if (!id2(name) || names.has(name)) {
      report(`${item}.id`, "Choose a connector instance identifier unused in this scope.");
      continue;
    }
    names.add(name);
    const type = typeof typeId === "string" ? types.get(typeId) : void 0;
    if (!type) {
      report(`${item}.type`, "Choose a connector type declared in Components.");
      continue;
    }
    const overrides = settings2 !== void 0 && checkSettings(settings2, connectorElements(type), type.kind, `${item}.settings`, report) ? settings2 : void 0;
    const connector2 = {
      id: name,
      type: type.id,
      kind: type.kind,
      path: item,
      elements: connectorElements(type, overrides),
      attachments: readAttachments(attachments, type, members2, { name, path: `${item}.attachments` }, order, report)
    };
    if (isMonitoringKind(type.kind)) {
      for (const message of monitoringIssues(connector2, (member) => memberTypes.get(member), forRun)) report(`${item}.attachments`, message);
    } else checkedCounts(connector2, type.roles, report, false);
    for (const binding2 of connector2.attachments) if (binding2.direction === "input") claimOutput(outputs, binding2, report);
    list2.push(connector2);
  }
  return list2;
}
function claimOutput(outputs, binding2, report) {
  if (outputs.has(binding2.endpoint)) report(`${binding2.path}.endpoint`, `${binding2.authoredEndpoint} already sends through another connector. Choose a free output or detach its existing connection.`);
  outputs.add(binding2.endpoint);
}
function generatedCopies(expansion) {
  const direct = /* @__PURE__ */ new Map();
  for (const [expanded, origin] of Object.entries(expansion.sourceMap.instances)) {
    if (origin.generated) direct.set(origin.generated.sourceId, [...direct.get(origin.generated.sourceId) ?? [], expanded]);
  }
  const copiesOf = (instance) => (direct.get(instance) ?? []).flatMap((copy) => [copy, ...copiesOf(copy)]);
  return copiesOf;
}
function replicaAttachments(kind2, attachments, copiesOf) {
  return attachments.filter((binding2) => isWatchedAttachment(kind2, binding2)).flatMap((binding2) => {
    const [member, port2] = binding2.endpoint.split(".");
    return copiesOf(member).map((copy) => ({ ...binding2, endpoint: `${copy}.${port2}` }));
  });
}
function expandConnectors(connectors, scope, expansion) {
  const key = scope.join("/");
  const primitive = new Map(Object.entries(expansion.sourceMap.instances).filter(([, origin]) => !origin.generated && origin.scope.join("/") === key).map(([expanded, origin]) => [origin.localId, expanded]));
  const nested = new Map(expansion.occurrences.filter((member) => member.scope.length === scope.length + 1 && member.scope.slice(0, -1).join("/") === key).map((member) => [member.scope.at(-1), member]));
  const copiesOf = generatedCopies(expansion);
  return connectors.map((connector2) => {
    const attachments = connector2.attachments.map((binding2) => {
      const [member, port2] = binding2.authoredEndpoint.split(".");
      const endpoint = primitive.has(member) ? `${primitive.get(member)}.${port2}` : nested.get(member)?.[binding2.direction === "input" ? "outputs" : "inputs"].find((candidate) => candidate.id === port2)?.address;
      return { ...binding2, endpoint: endpoint ?? binding2.authoredEndpoint };
    });
    return {
      ...connector2,
      reference: [...scope, connector2.id].join("/"),
      scope,
      attachments: [...attachments, ...replicaAttachments(connector2.kind, attachments, copiesOf)]
    };
  });
}
function compileNamedConnectors(model, expansion, forRun = false) {
  const issues = [];
  const report = (path2, message, details) => issues.push({ path: path2, message, ...details });
  const active = [];
  const templates = /* @__PURE__ */ new Map();
  if (model.connectorTypes === void 0 && model.connectorInstances === void 0 && !model.assemblyLibrary?.some((item) => item.connectorInstances !== void 0)) {
    return { active, issues };
  }
  const order = EventTypeOrder.of(model);
  const types = readTypes(model.connectorTypes, order, report);
  const members2 = signatures(model);
  const componentTypes = new Map(model.types.map((type) => [type.id, type]));
  const root = readScope2(model, members2(model), types, "", report, componentTypes, forRun, order);
  for (const [index, definition] of (model.assemblyLibrary ?? []).entries()) {
    templates.set(definition.id, readScope2(definition, members2(definition), types, `assemblyLibrary[${index}].`, report, componentTypes, forRun, order));
  }
  if (issues.length) return { active, issues };
  active.push(...expandConnectors(root, [], expansion));
  for (const occurrence2 of expansion.occurrences) {
    active.push(...expandConnectors(templates.get(occurrence2.definition) ?? [], occurrence2.scope, expansion));
  }
  if (active.length > 192) report("connectorInstances", "The expanded architecture can contain up to 192 named connectors.");
  if (active.reduce((count, connector2) => count + connectorLegs(connector2).length, 0) > 8192) {
    report("connectorInstances", "The expanded architecture can contain up to 8192 named connector delivery legs.");
  }
  const reservedOutputs = new Set(expansion.model.connections.map((connection) => connection.from));
  const typesById = new Map(expansion.model.types.map((type) => [type.id, type]));
  const actors = new Map(expansion.model.instances.map((instance) => [instance.id, typesById.get(instance.type)]));
  for (const [index, connector2] of active.entries()) active[index] = withWatchdogTimeout(connector2, (member) => actors.get(member));
  for (const connector2 of active) {
    const monitoring = isMonitoringKind(connector2.kind);
    if (forRun && !monitoring) checkedCounts(connector2, types.get(connector2.type).roles, report, true);
    for (const binding2 of connector2.attachments) {
      const [member, port2] = binding2.endpoint.split(".");
      const type = actors.get(member);
      if (binding2.direction === "input") {
        claimOutput(reservedOutputs, binding2, report);
        if (type?.routes?.some((route3) => route3.output === port2)) report(`${binding2.path}.endpoint`, "Remove the separate routing attachment from this output.");
      } else if (forRun && type && !type.handlers.some((handler2) => handler2.input === port2) && !(monitoring && type.watch?.input === port2)) {
        const occurrence2 = expansion.sourceMap.instances[member].reference;
        issues.push(missingHandlerIssue(`${binding2.path}.endpoint`, `${occurrence2}.${port2}`, type.id, port2, binding2.event));
      }
    }
  }
  reportBlockingCycles(active, expansion.model.connections, report);
  return { active, issues };
}
function callerWaits(connector2) {
  return elementPipeline(connector2.elements).reply?.callerWaits === true;
}
function connectorLabel(connector2) {
  if (connector2.kind !== "call-return") return namedConnectorProtocols[connector2.kind].label;
  return callerWaits(connector2) ? "Synchronous call\u2013return" : "Asynchronous call\u2013return";
}
function correlatesReplies(connector2) {
  return elementPipeline(connector2.elements).reply !== void 0;
}
function connectorCall(connector2) {
  const { attachments } = connector2;
  const callee = attachments.find((binding2) => binding2.phase === "request" && binding2.direction === "output");
  const response = attachments.find((binding2) => binding2.phase === "reply" && binding2.direction === "input");
  if (!callee || !response || owner(callee.authoredEndpoint) !== owner(response.authoredEndpoint)) return void 0;
  const returns = new Map(attachments.filter((binding2) => binding2.phase === "reply" && binding2.direction === "output").map((binding2) => [owner(binding2.authoredEndpoint), binding2]));
  const callers = attachments.filter((binding2) => binding2.phase === "request" && binding2.direction === "input").flatMap((request) => {
    const returning = returns.get(owner(request.authoredEndpoint));
    return returning ? [{ request, returning }] : [];
  });
  return { callee, response, callers };
}
function connectorLegs(connector2) {
  if (isMonitoringKind(connector2.kind)) return monitoringLegs(connector2);
  if (correlatesReplies(connector2)) {
    const call2 = connectorCall(connector2);
    return call2?.callers.flatMap(({ request, returning }) => [{ from: request, to: call2.callee }, { from: call2.response, to: returning }]) ?? [];
  }
  const receivers = connector2.attachments.filter((binding2) => binding2.direction === "output");
  return connector2.attachments.filter((binding2) => binding2.direction === "input").flatMap((from) => receivers.map((to) => ({ from, to })));
}
function reportBlockingCycles(connectors, legacy, report) {
  const outgoing = /* @__PURE__ */ new Map();
  const add = (from, to) => {
    const edges = outgoing.get(owner(from)) ?? /* @__PURE__ */ new Set();
    edges.add(owner(to));
    outgoing.set(owner(from), edges);
  };
  for (const link2 of legacy) if (link2.mode === "call") add(link2.from, link2.to);
  for (const connector2 of connectors) {
    if (!callerWaits(connector2)) continue;
    const call2 = connectorCall(connector2);
    for (const { request } of call2?.callers ?? []) add(request.endpoint, call2.callee.endpoint);
  }
  for (const connector2 of connectors) {
    if (!callerWaits(connector2)) continue;
    const call2 = connectorCall(connector2);
    for (const { request } of call2?.callers ?? []) {
      const visited = /* @__PURE__ */ new Set();
      const queue2 = [owner(call2.callee.endpoint)];
      while (queue2.length) {
        const member = queue2.pop();
        if (member === owner(request.endpoint)) {
          report(`${connector2.path}.attachments`, "Blocking calls contain a cycle. Make a call nonblocking or change its endpoints.");
          break;
        }
        if (!visited.has(member)) queue2.push(...outgoing.get(member) ?? []);
        visited.add(member);
      }
    }
  }
}

// js/architecture-studio/event-flow.ts
var MAX_JOIN_COMBINATIONS = 256;
function inputRules(type, port2) {
  const rules = type.handlers.filter((handler2) => handler2.input === port2);
  const entered = type.handlers.flatMap((handler2) => handler2.outcomes).flatMap((outcome2) => outcome2.probability > 0 && outcome2.nextState !== void 0 ? [outcome2.nextState] : []);
  const states = [.../* @__PURE__ */ new Set([type.initialState, ...entered])];
  const classes = [.../* @__PURE__ */ new Set([...rules.flatMap((rule) => rule.requestClass ?? []), void 0])];
  return { rules, situations: states.flatMap((state) => classes.map((requestClass) => ({ state, requestClass }))) };
}
function* combinations(sets, prefix = []) {
  if (prefix.length === sets.length) {
    yield prefix;
    return;
  }
  for (const type of sets[prefix.length]) yield* combinations(sets, [...prefix, type]);
}
function joinedTypes(order, branches, roleEvent) {
  const count = branches.reduce((product, set) => product * set.size, 1);
  if (count <= MAX_JOIN_COMBINATIONS) return [...combinations(branches)].map((types) => joinedEventType(order, types, roleEvent));
  const common = order.types.filter((ancestor) => branches.every((set) => [...set].some((type) => order.isA(type, ancestor))));
  return [roleEvent, ...common];
}
function portsOf(model) {
  const portEvents3 = /* @__PURE__ */ new Map();
  const inputs = /* @__PURE__ */ new Map();
  const rulesByType = new Map(model.types.map((type) => [type.id, { type, rules: type.inputs.map((port2) => [port2.id, inputRules(type, port2.id)]) }]));
  for (const instance of model.instances) {
    const { type, rules } = rulesByType.get(instance.type);
    for (const port2 of [...type.inputs, ...type.outputs]) portEvents3.set(`${instance.id}.${port2.id}`, port2.event);
    for (const [port2, rule] of rules) inputs.set(`${instance.id}.${port2}`, rule);
  }
  return { portEvents: portEvents3, inputs };
}
function wiringOf(model, connectors, portEvents3) {
  const moves = /* @__PURE__ */ new Map();
  const move = (from, to) => moves.set(from, [...moves.get(from) ?? [], to]);
  const gates = /* @__PURE__ */ new Map();
  const seeds = [];
  for (const connection of model.connections) move(connection.from, connection.to);
  for (const connector2 of connectors) {
    if (elementPipeline(connector2.elements).join) {
      const gate = {
        branches: connector2.attachments.filter((binding2) => binding2.direction === "input").map((binding2) => binding2.endpoint),
        receivers: connector2.attachments.filter((binding2) => binding2.direction === "output").map(({ endpoint, event }) => ({ endpoint, event }))
      };
      for (const branch of gate.branches) gates.set(branch, [...gates.get(branch) ?? [], gate]);
      continue;
    }
    const monitoring = isMonitoringKind(connector2.kind);
    for (const { from, to } of connectorLegs(connector2)) {
      move(from.endpoint, to.endpoint);
      if (monitoring) seeds.push([from.endpoint, portEvents3.get(from.endpoint)], [to.endpoint, portEvents3.get(to.endpoint)]);
    }
  }
  for (const { target, mix } of model.workloads) {
    for (const event of mix?.map((entry) => entry.event) ?? [portEvents3.get(target)]) seeds.push([target, event]);
  }
  return { moves, gates, seeds };
}
function reachableEventTypes(model, connectors, order) {
  const { portEvents: portEvents3, inputs } = portsOf(model);
  const { moves, gates, seeds } = wiringOf(model, connectors, portEvents3);
  const reached = /* @__PURE__ */ new Map();
  const pending = [];
  const reach = (address, event) => {
    const set = reached.get(address) ?? /* @__PURE__ */ new Set();
    if (set.has(event)) return;
    set.add(event);
    reached.set(address, set);
    pending.push([address, event]);
  };
  const handle = (address, event, { rules, situations }) => {
    const instance = address.split(".")[0];
    for (const situation of situations) {
      for (const outcome2 of chooseRule(rules, { ...situation, event }, order)?.outcomes ?? []) {
        if (outcome2.probability <= 0) continue;
        for (const output of outcome2.emit) {
          const at = `${instance}.${output}`;
          reach(at, sentEventType(order, event, portEvents3.get(at), outcome2.emitAs?.[output]));
        }
        for (const { input } of outcome2.timers ?? []) {
          const at = `${instance}.${input}`;
          reach(at, carriedEventType(order, event, portEvents3.get(at)));
        }
      }
    }
  };
  const leave = (address, event) => {
    for (const to of moves.get(address) ?? []) reach(to, event);
    for (const { branches, receivers } of gates.get(address) ?? []) {
      const sent = branches.map((branch) => reached.get(branch));
      if (sent.some((set) => set === void 0)) continue;
      for (const receiver2 of receivers) {
        for (const type of joinedTypes(order, sent, receiver2.event)) reach(receiver2.endpoint, type);
      }
    }
  };
  seeds.forEach(([address, event]) => reach(address, event));
  while (pending.length) {
    const [address, event] = pending.pop();
    const rules = inputs.get(address);
    if (rules) handle(address, event, rules);
    else leave(address, event);
  }
  return new Map([...reached].filter(([address]) => inputs.has(address)));
}

// js/architecture-studio/event-validation.ts
var MAX_DECLARATIONS = 128;
var MAX_PARENTS = 8;
var MAX_MIX = 16;
var ID3 = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ID_MESSAGE = "Use an identifier up to 40 characters that starts with a letter and contains only letters, digits, underscores, or hyphens.";
var isId3 = (value) => typeof value === "string" && ID3.test(value);
var isRow2 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var article = (type) => /^[AEIOU]/i.test(type) ? "an" : "a";
var sentenceArticle = (type) => article(type) === "an" ? "An" : "A";
function connectionRefusal(order) {
  return (from, to) => {
    if (order.conforms(from, to)) return void 0;
    return order.declared ? "The output's event type must be the input's type or one of its subtypes." : "Both ports must have the same event type.";
  };
}
function validateFlatModel(model, { forRun = false, order } = {}) {
  const flat = model;
  const resolved = order ?? EventTypeOrder.of(isRow2(model) ? flat : {});
  const structural = validateModel(model, { forRun, connectionEvents: connectionRefusal(resolved) });
  const issues = [...structural, ...isRow2(model) ? eventTypeIssues(flat) : []];
  return structural.length ? issues : [...issues, ...orderedEventIssues(flat, resolved)];
}
function orderedEventIssues(model, order) {
  const issues = [];
  const report = (path2, message) => issues.push({ path: path2, message });
  const ports = portEvents2(model);
  model.types.forEach((type, index) => checkHandlers(type, `types[${index}]`, ports.get(type.id), order, report));
  model.workloads.forEach((workload2, index) => checkWorkload(workload2, `workloads[${index}]`, ports, model, order, report));
  return issues;
}
function eventTypeIssues(model) {
  const issues = [];
  const report = (path2, message) => issues.push({ path: path2, message });
  const { eventTypes } = model;
  if (eventTypes === void 0) return issues;
  if (!Array.isArray(eventTypes) || eventTypes.length > MAX_DECLARATIONS) {
    report("eventTypes", `Declare at most ${MAX_DECLARATIONS} event types.`);
    return issues;
  }
  const named2 = namedEventTypes(model);
  const declared = /* @__PURE__ */ new Set();
  for (const [index, declaration] of eventTypes.entries()) {
    const path2 = `eventTypes[${index}]`;
    if (!isRow2(declaration)) {
      report(path2, "Enter an event type declaration.");
      continue;
    }
    const { id: id3, parents } = declaration;
    if (!isId3(id3)) report(`${path2}.id`, ID_MESSAGE);
    else if (monitoringEventTypes.has(id3)) report(`${path2}.id`, monitoringMessage(id3));
    else if (declared.has(id3)) report(`${path2}.id`, `The event type ${id3} is already declared.`);
    else declared.add(id3);
    if (!Array.isArray(parents) || parents.length > MAX_PARENTS) {
      report(`${path2}.parents`, `Give an event type at most ${MAX_PARENTS} parents.`);
      continue;
    }
    const seen = /* @__PURE__ */ new Set();
    for (const [position, parent] of parents.entries()) {
      const item = `${path2}.parents[${position}]`;
      if (!isId3(parent)) report(item, ID_MESSAGE);
      else if (monitoringEventTypes.has(parent)) report(item, monitoringMessage(parent));
      else if (!named2.has(parent)) report(item, `Choose a known event type as a parent: a declared one, or one a port carries. ${parent} is neither.`);
      else if (seen.has(parent)) report(item, `Name ${parent} once among the parents.`);
      seen.add(parent);
    }
  }
  reportCycles(eventTypes, report);
  return issues;
}
function monitoringMessage(type) {
  return `${type} carries monitoring messages and cannot take part in the event type hierarchy.`;
}
function reportCycles(eventTypes, report) {
  const parents = /* @__PURE__ */ new Map();
  for (const declaration of eventTypes) {
    if (isRow2(declaration) && isId3(declaration.id) && !parents.has(declaration.id) && Array.isArray(declaration.parents)) {
      parents.set(declaration.id, declaration.parents.filter(isId3));
    }
  }
  for (const [index, declaration] of eventTypes.entries()) {
    if (!isRow2(declaration) || !isId3(declaration.id) || !Array.isArray(declaration.parents)) continue;
    const chain = chainBack(declaration.id, parents);
    if (chain) {
      report(
        `eventTypes[${index}].parents`,
        `${chain.join(" is a ")}, so ${declaration.id} would be its own ancestor. Remove one of these parents.`
      );
    }
  }
}
function chainBack(type, parents) {
  const previous = /* @__PURE__ */ new Map();
  const pending = [...new Set(parents.get(type) ?? [])];
  pending.forEach((parent) => previous.set(parent, type));
  while (pending.length) {
    const next = pending.shift();
    if (next === type) {
      const chain = [type];
      for (let step = previous.get(type); step !== type; step = previous.get(step)) chain.unshift(step);
      return [type, ...chain];
    }
    for (const parent of parents.get(next) ?? []) {
      if (previous.has(parent)) continue;
      previous.set(parent, next);
      pending.push(parent);
    }
  }
  return void 0;
}
function portEvents2(model) {
  return new Map(model.types.map((type) => [type.id, {
    inputs: new Map(type.inputs.map((port2) => [port2.id, port2.event])),
    outputs: new Map(type.outputs.map((port2) => [port2.id, port2.event]))
  }]));
}
function checkHandlers(type, path2, ports, order, report) {
  for (const [index, handler2] of type.handlers.entries()) {
    const item = `${path2}.handlers[${index}]`;
    const accepted = ports.inputs.get(handler2.input);
    if (handler2.event !== void 0) {
      if (!isId3(handler2.event) || !order.has(handler2.event)) {
        report(`${item}.event`, "Choose an event type that the design declares or a port carries.");
      } else if (!order.canOccurTogether(handler2.event, accepted)) {
        report(`${item}.event`, `No ${handler2.event} can arrive at ${handler2.input}: it accepts ${accepted}, and no event type is both. Choose ${accepted} or a type related to it.`);
      }
    }
    handler2.outcomes.forEach((outcome2, position) => {
      if (outcome2.emitAs !== void 0) checkSendTypes(outcome2.emitAs, outcome2.emit, `${item}.outcomes[${position}].emitAs`, ports, order, report);
    });
  }
}
function checkSendTypes(emitAs, emit, path2, ports, order, report) {
  if (!isRow2(emitAs)) {
    report(path2, "Enter the event type this outcome sends on each output.");
    return;
  }
  for (const [output, sent] of Object.entries(emitAs)) {
    const carried = ports.outputs.get(output);
    if (!emit.includes(output) || carried === void 0) report(`${path2}.${output}`, `List ${output} among this outcome's emissions, or remove its event type.`);
    else if (typeof sent !== "string" || !order.conforms(sent, carried)) {
      report(`${path2}.${output}`, `Send ${article(carried)} ${carried} or one of its subtypes on ${output}.`);
    }
  }
}
function addressEvent(address, direction2, ports, model) {
  const [instance, port2] = address.split(".");
  const type = model.instances.find((candidate) => candidate.id === instance)?.type;
  return type === void 0 ? void 0 : ports.get(type)?.[direction2].get(port2);
}
function checkWorkload(workload2, path2, ports, model, order, report) {
  if (workload2.mix !== void 0) checkMix(workload2.mix, `${path2}.mix`, addressEvent(workload2.target, "inputs", ports, model), order, report);
  const filter = (event, output, field2) => {
    if (event === void 0) return;
    const carried = addressEvent(output, "outputs", ports, model);
    if (!isId3(event) || !order.has(event)) report(field2, "Choose an event type that the design declares or a port carries.");
    else if (!order.canOccurTogether(event, carried)) {
      report(field2, `No ${event} can leave ${output}: it carries ${carried}, and no event type is both.`);
    }
  };
  filter(workload2.completionEvent, workload2.completion, `${path2}.completionEvent`);
  workload2.observations?.forEach((observation2, index) => filter(observation2.event, observation2.output, `${path2}.observations[${index}].event`));
}
function checkMix(mix, path2, target, order, report) {
  if (!Array.isArray(mix) || mix.length > MAX_MIX) {
    report(path2, `List up to ${MAX_MIX} event types of arrivals.`);
    return;
  }
  const seen = /* @__PURE__ */ new Set();
  let total = 0;
  let sharesValid = true;
  for (const [index, entry] of mix.entries()) {
    const item = `${path2}[${index}]`;
    if (!isRow2(entry)) {
      report(item, "Enter an event type and its share.");
      sharesValid = false;
      continue;
    }
    const { event, share } = entry;
    if (typeof event !== "string" || !order.conforms(event, target)) report(`${item}.event`, `Choose ${target} or one of its subtypes.`);
    else if (seen.has(event)) report(`${item}.event`, `Name ${event} once in the mix.`);
    else seen.add(event);
    if (typeof share === "number" && Number.isFinite(share) && share > 0 && share <= 1) total += share;
    else {
      report(`${item}.share`, "Enter a share above 0 and at most 1.");
      sharesValid = false;
    }
  }
  if (!mix.length) report(path2, "List at least one event type of arrivals, or omit the mix.");
  else if (sharesValid && Math.abs(total - 1) > 1e-9) report(path2, "The shares of the arriving event types must sum to 1.");
}
function eventSizeIssues(model, order) {
  const bytes = (value) => `${value.toLocaleString("en")} B`;
  return resolvedEventSizes(model, order).conflicts.map(({ type, inherited }) => {
    const sources = inherited.map(({ from, bytes: size }) => `${bytes(size)} from ${from}`);
    const listed = `${sources.slice(0, -1).join(", ")} and ${sources.at(-1)}`;
    return { path: `eventSizes.${type}`, message: `${type} inherits ${listed}. Give ${type} its own payload size.` };
  });
}
function missingRuleIssue(path2, endpoint, typeId, portId, event) {
  return {
    path: path2,
    missingRule: { endpoint, typeId, portId, event },
    message: `${sentenceArticle(event)} ${event} can reach ${endpoint}, but no rule of ${typeId} for ${portId} handles ${article(event)} ${event}. Add a rule for ${event} or for one of its supertypes.`
  };
}
function ambiguousRuleIssue(path2, endpoint, typeId, portId, event, handlers, guards) {
  return {
    path: path2,
    ambiguousRule: { endpoint, typeId, portId, event, handlers, guards },
    message: `${sentenceArticle(event)} ${event} at ${endpoint} matches the rules for ${guards[0]} and for ${guards[1]} equally. Add a rule for ${event}, so it is clear which applies.`
  };
}
function eventFlowIssues(model, connectors, order) {
  const delivered = /* @__PURE__ */ new Set([
    ...model.connections.map((connection) => connection.to),
    ...model.workloads.map((workload2) => workload2.target),
    ...connectors.flatMap((connector2) => connector2.attachments.filter((binding2) => binding2.direction === "output").map((binding2) => binding2.endpoint))
  ]);
  const typeIndices = new Map(model.types.map((type, index) => [type.id, index]));
  const typeOf = new Map(model.instances.map((instance) => [instance.id, instance.type]));
  const issues = [];
  for (const [endpoint, events] of reachableEventTypes(model, connectors, order)) {
    const [instance, portId] = endpoint.split(".");
    const index = typeIndices.get(typeOf.get(instance));
    const type = model.types[index];
    const { rules, situations } = inputRules(type, portId);
    if (!rules.length) continue;
    const path2 = `types[${index}].handlers`;
    for (const event of events) {
      if (delivered.has(endpoint) && !rules.some((rule) => rule.event === void 0 || order.isA(event, rule.event))) {
        issues.push(missingRuleIssue(path2, endpoint, type.id, portId, event));
        continue;
      }
      const tie = situations.map((situation) => tiedRules(mostSpecificRules(rules, { ...situation, event }, order))).find(Boolean);
      if (tie) {
        issues.push(ambiguousRuleIssue(
          path2,
          endpoint,
          type.id,
          portId,
          event,
          [type.handlers.indexOf(tie[0]), type.handlers.indexOf(tie[1])],
          [tie[0].event, tie[1].event]
        ));
      }
    }
  }
  return issues;
}
function tiedRules(specific) {
  const second = specific.find((rule) => rule.event !== specific[0].event);
  return second ? [specific[0], second] : void 0;
}

// js/architecture-studio/router-policy.ts
function immutable(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}
var routingLibrary = immutable({
  "round-robin": {
    version: 1,
    steps: [{ op: "rotate", cursor: "last" }, { op: "filter", field: "eligible" }, { op: "first" }],
    onChoose: [{ op: "advance", cursor: "last" }]
  },
  "uniform-random": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "random" }]
  },
  "weighted-random": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "filter", field: "positive-weight" }, { op: "random", weight: "weight" }]
  },
  "least-outstanding": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "minimize", by: { field: "outstanding", ledger: "offers" } }, { op: "first" }],
    onChoose: [{ op: "reserve", ledger: "offers" }],
    onSettle: [{ op: "release", ledger: "offers" }]
  },
  "least-reported-queue": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "minimize", by: { field: "queueLength" } }, { op: "first" }]
  },
  "capacity-aware": {
    version: 1,
    steps: [{ op: "filter", field: "admissible" }, { op: "minimize", by: { field: "load" } }, { op: "first" }]
  }
});
var legacyDispatchDefinition = routingLibrary["capacity-aware"];
var legacyDispatchTelemetry = immutable({ kind: "live" });
function resolveRoutingPolicy(policy2 = legacyDispatchDefinition) {
  const definition = typeof policy2 === "string" && Object.hasOwn(routingLibrary, policy2) ? routingLibrary[policy2] : policy2;
  if (typeof definition === "string") throw new Error(`Unknown routing policy ${definition}.`);
  return JSON.parse(JSON.stringify(definition));
}
function resolveRoutingTelemetry(telemetry2 = { kind: "blind" }) {
  return { ...telemetry2 };
}
function reserve(ledger, attemptId, workerId) {
  if (ledger.attempts.has(attemptId)) return;
  ledger.attempts.set(attemptId, workerId);
  ledger.counts.set(workerId, (ledger.counts.get(workerId) ?? 0) + 1);
}
function release(ledger, attemptId) {
  const workerId = ledger.attempts.get(attemptId);
  if (workerId === void 0) return;
  ledger.attempts.delete(attemptId);
  const previous = ledger.counts.get(workerId);
  if (previous > 1) ledger.counts.set(workerId, previous - 1);
  else ledger.counts.delete(workerId);
}
var predicates = {
  eligible: (target) => target.eligible,
  admissible: (target) => target.admissible === true,
  "known-queue": (target) => target.queueLength !== null,
  "positive-weight": (target) => target.weight > 0
};
var EVIDENCE_LIMIT = 8;
function endpointSample(candidates) {
  return { count: candidates.length, endpoints: candidates.slice(0, EVIDENCE_LIMIT).map((target) => target.id) };
}
function rotate(candidates, pool, last) {
  const pivot = pool.findIndex((target) => target.id === last);
  if (pivot < 0) return candidates;
  const available = new Set(candidates);
  return [...pool.slice(pivot + 1), ...pool.slice(0, pivot + 1)].filter((target) => available.has(target));
}
function minimize2(candidates, score) {
  let lowest = Infinity;
  const winners = [];
  for (const target of candidates) {
    const value = score(target);
    if (value < lowest) {
      lowest = value;
      winners.length = 0;
    }
    if (value === lowest) winners.push(target);
  }
  return winners;
}
function draw(candidates, weighted2, value) {
  if (!weighted2) return candidates[Math.floor(value * candidates.length)];
  const total = candidates.reduce((mass, target) => mass + target.weight, 0);
  const sample2 = value * total;
  let boundary2 = 0;
  for (const target of candidates) {
    boundary2 += target.weight;
    if (sample2 < boundary2) return target;
  }
  return candidates[candidates.length - 1];
}
function createRoutingRuntime(definition) {
  const cursors = /* @__PURE__ */ new Map();
  const ledgers = /* @__PURE__ */ new Map();
  function score(metric, target) {
    if (metric.field === "outstanding") return ledgers.get(metric.ledger)?.counts.get(target.id) ?? 0;
    return target[metric.field] ?? Infinity;
  }
  function select(pool, random2, evidence) {
    let candidates = pool;
    for (const step of definition.steps) {
      if (!candidates.length) return void 0;
      switch (step.op) {
        case "filter":
          candidates = candidates.filter(predicates[step.field]);
          evidence?.push({ ...step, result: endpointSample(candidates) });
          break;
        case "rotate": {
          const previous = cursors.get(step.cursor);
          candidates = rotate(candidates, pool, previous);
          evidence?.push({ ...step, previous: previous ?? null, result: endpointSample(candidates) });
          break;
        }
        case "minimize": {
          const scores2 = [];
          const evaluatedCount = candidates.length;
          candidates = minimize2(candidates, (target) => {
            const value = score(step.by, target);
            if (evidence && scores2.length < EVIDENCE_LIMIT) scores2.push({ id: target.id, value: Number.isFinite(value) ? value : null });
            return value;
          });
          evidence?.push({ ...step, evaluatedCount, scores: scores2, result: endpointSample(candidates) });
          break;
        }
        case "first":
          evidence?.push({ ...step, order: endpointSample(candidates) });
          return candidates[0];
        case "random": {
          const weighted2 = step.weight === "weight";
          const drawable = weighted2 ? candidates.filter(predicates["positive-weight"]) : candidates;
          const value = drawable.length ? random2() : null;
          evidence?.push({ op: step.op, order: endpointSample(drawable), draw: value, weighted: weighted2 });
          return value === null ? void 0 : draw(drawable, weighted2, value);
        }
      }
    }
    return void 0;
  }
  return {
    choose(targets, attemptId, random2, explain) {
      const steps = explain ? [] : void 0;
      const chosen = select(targets, random2, steps);
      if (steps && explain) {
        explain({
          selected: chosen?.id ?? null,
          candidateCount: targets.length,
          candidates: targets.slice(0, EVIDENCE_LIMIT),
          selectedCandidate: chosen ?? null,
          steps
        });
      }
      if (!chosen) return void 0;
      for (const action of definition.onChoose ?? []) {
        if (action.op === "advance") cursors.set(action.cursor, chosen.id);
        else {
          const ledger = ledgers.get(action.ledger) ?? { attempts: /* @__PURE__ */ new Map(), counts: /* @__PURE__ */ new Map() };
          reserve(ledger, attemptId, chosen.id);
          ledgers.set(action.ledger, ledger);
        }
      }
      return chosen;
    },
    settle(attemptId) {
      for (const action of definition.onSettle ?? []) {
        const ledger = ledgers.get(action.ledger);
        if (ledger) release(ledger, attemptId);
      }
    },
    reset() {
      cursors.clear();
      ledgers.clear();
    }
  };
}

// js/architecture-studio/router-validation.ts
var IDENTIFIER = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ADDRESS3 = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var predicates2 = /* @__PURE__ */ new Set(["eligible", "admissible", "known-queue", "positive-weight"]);
var scores = /* @__PURE__ */ new Set(["queueLength", "load", "weight", "outstanding"]);
var MAX_TIME_MS2 = 1e12;
function record2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isIdentifier(value) {
  return typeof value === "string" && IDENTIFIER.test(value);
}
function validateSelector(step, path2, report) {
  switch (step.op) {
    case "filter":
      if (typeof step.field !== "string" || !predicates2.has(step.field)) report(`${path2}.field`, "Choose a valid routing predicate.");
      break;
    case "rotate":
      if (!isIdentifier(step.cursor)) report(`${path2}.cursor`, "Name a routing cursor with a valid identifier.");
      break;
    case "minimize": {
      const { by } = step;
      if (!record2(by) || typeof by.field !== "string" || !scores.has(by.field)) {
        report(`${path2}.by`, "Choose a supported routing score.");
      } else if (by.field === "outstanding" && !isIdentifier(by.ledger)) {
        report(`${path2}.by.ledger`, "Name an outstanding-offer ledger with a valid identifier.");
      }
      break;
    }
    case "first":
      break;
    case "random":
      if (step.weight !== void 0 && step.weight !== "weight") report(`${path2}.weight`, "Weight a draw by target weight, or omit weighting.");
      break;
    default:
      report(path2, "Choose filter, rotate, minimize, first, or random.");
  }
}
function validateSteps(steps, path2, report) {
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > 32) {
    report(path2, "Enter one to 32 routing steps, ending in a picker.");
    return;
  }
  for (const [index, step] of steps.entries()) {
    const item = `${path2}[${index}]`;
    if (!record2(step)) {
      report(item, "Enter a routing step object.");
      continue;
    }
    validateSelector(step, item, report);
    const chooses = step.op === "first" || step.op === "random";
    if (chooses !== (index === steps.length - 1)) report(item, "Only the final routing step picks a target.");
  }
}
function actionNames(actions, path2, operations, report) {
  const ledgers = /* @__PURE__ */ new Set();
  if (actions === void 0) return ledgers;
  if (!Array.isArray(actions) || actions.length > 16) {
    report(path2, "Enter up to 16 routing actions.");
    return ledgers;
  }
  for (const [index, action] of actions.entries()) {
    const item = `${path2}[${index}]`;
    if (!record2(action) || typeof action.op !== "string" || !Object.hasOwn(operations, action.op)) {
      report(item, `Choose ${Object.keys(operations).join(" or ")}.`);
      continue;
    }
    const field2 = operations[action.op];
    const name = action[field2];
    if (!isIdentifier(name)) report(`${item}.${field2}`, `Name a ${field2} with a valid identifier.`);
    else if (field2 === "ledger") ledgers.add(name);
  }
  return ledgers;
}
function validatePolicy(policy2, path2, report) {
  if (typeof policy2 === "string" && Object.hasOwn(routingLibrary, policy2)) return;
  if (!record2(policy2) || policy2.version !== 1) {
    report(path2, "Choose a library policy or enter a version 1 routing definition.");
    return;
  }
  validateSteps(policy2.steps, `${path2}.steps`, report);
  const reserved = actionNames(policy2.onChoose, `${path2}.onChoose`, { advance: "cursor", reserve: "ledger" }, report);
  const released2 = actionNames(policy2.onSettle, `${path2}.onSettle`, { release: "ledger" }, report);
  if ([...reserved].some((ledger) => !released2.has(ledger))) {
    report(`${path2}.onSettle`, "Release each reserved ledger on terminal status.");
  }
}
function validateTelemetry(telemetry2, path2, report) {
  if (telemetry2 === void 0) return;
  if (!record2(telemetry2) || typeof telemetry2.kind !== "string" || !["blind", "live", "sampled"].includes(telemetry2.kind)) {
    report(path2, "Choose blind, live, or sampled routing telemetry.");
    return;
  }
  for (const field2 of ["periodMs", "delayMs", "maxAgeMs", "terminalDelayMs"]) {
    const value = telemetry2[field2];
    const requiresPeriod = field2 === "periodMs" && telemetry2.kind === "sampled";
    if (value === void 0 && !requiresPeriod) continue;
    const positive = field2 === "periodMs";
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || positive && value === 0 || value > MAX_TIME_MS2) {
      report(`${path2}.${field2}`, `Enter a finite time ${positive ? "greater than zero" : "at least zero"} and at most ${MAX_TIME_MS2} ms.`);
    }
  }
}
function validateWeights(weights, path2, report) {
  if (weights === void 0) return;
  if (!record2(weights)) {
    report(path2, "Enter weights keyed by destination port.");
    return;
  }
  for (const [destination, value] of Object.entries(weights)) {
    if (!ADDRESS3.test(destination) || typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 1e12) {
      report(`${path2}.${destination}`, "Give an instance.port destination a positive finite weight of at most one trillion.");
    }
  }
}
function otherConnectionModes(model) {
  const instances = (Array.isArray(model.instances) ? model.instances : []).filter(record2);
  const byId = new Map(instances.map((instance) => [instance.id, instance.type]));
  const result = /* @__PURE__ */ new Map();
  const connections = (Array.isArray(model.connections) ? model.connections : []).filter(record2);
  for (const link2 of connections) {
    if (link2.mode === "dispatch" || typeof link2.from !== "string") continue;
    const [instance, output] = link2.from.split(".");
    if (!byId.has(instance) || !output) continue;
    const type = byId.get(instance);
    const ports = result.get(type) ?? /* @__PURE__ */ new Set();
    ports.add(output);
    result.set(type, ports);
  }
  return result;
}
function validateRouting(model) {
  const issues = [];
  if (!record2(model) || !Array.isArray(model.types)) return issues;
  const report = (path2, message) => {
    issues.push({ path: path2, message });
  };
  const otherModes = otherConnectionModes(model);
  for (const [typeIndex2, type] of model.types.entries()) {
    if (!record2(type) || type.routes === void 0) continue;
    const path2 = `types[${typeIndex2}].routes`;
    if (!Array.isArray(type.routes) || type.routes.length > 32) {
      report(path2, "Enter up to 32 routing attachments.");
      continue;
    }
    const outputs = new Set((Array.isArray(type.outputs) ? type.outputs : []).filter(record2).map((port2) => port2.id));
    const attached = /* @__PURE__ */ new Set();
    for (const [routeIndex, route3] of type.routes.entries()) {
      const item = `${path2}[${routeIndex}]`;
      if (!record2(route3)) {
        report(item, "Enter a routing attachment object.");
        continue;
      }
      const { output } = route3;
      if (!isIdentifier(output) || !outputs.has(output)) report(`${item}.output`, "Choose an output on this component type.");
      else if (attached.has(output)) report(`${item}.output`, "Each output can have one routing attachment.");
      else if (otherModes.get(type.id)?.has(output)) report(`${item}.output`, "A routed output must use dispatch connections.");
      if (typeof output === "string") attached.add(output);
      validatePolicy(route3.policy, `${item}.policy`, report);
      validateTelemetry(route3.telemetry, `${item}.telemetry`, report);
      validateWeights(route3.weights, `${item}.weights`, report);
    }
  }
  return issues;
}

// js/architecture-studio/design-rules-tactics.ts
var template = { named: "instanceId" };
var receiver = { receiverOf: "connectionId" };
var tacticDefinitions = {
  "replicate-and-distribute": {
    id: "replicate-and-distribute",
    label: "Replicate and distribute",
    applicability: [
      { kind: "instance-exists", instance: template },
      { kind: "point-bindings-only", instance: template },
      { kind: "compatible-replica-ingress", instance: template, ingress: "ingressConnectionId" },
      { kind: "valid-replica-placement", ingress: "ingressConnectionId", placements: "replicas", distinctByDefault: true },
      { kind: "no-self-binding", instance: template },
      { kind: "watched-template", instance: template, placements: "replicas" }
    ],
    operations: [
      { kind: "copy-instances", source: template, placements: "replicas" },
      { kind: "copy-outgoing-bindings", source: template, placements: "replicas" },
      { kind: "copy-monitoring-attachments", source: template, placements: "replicas" },
      { kind: "set-dispatch-mode", ingress: "ingressConnectionId" },
      { kind: "copy-dispatch-bindings", ingress: "ingressConnectionId", placements: "replicas" }
    ],
    consequences: [
      { metric: "dispatch-attempts", comparison: "report", evidence: "first-trace", scope: "replica-ingress" },
      { metric: "deadline-fraction", comparison: "at-least-before", evidence: "replications", scope: "workloads" },
      { metric: "p95-latency-ms", comparison: "report", evidence: "replications", scope: "workloads" },
      { metric: "mean-energy-j", comparison: "report", evidence: "replications" }
    ]
  },
  "increase-waiting-capacity": {
    id: "increase-waiting-capacity",
    label: "Increase waiting capacity",
    applicability: [
      { kind: "instance-exists", instance: template },
      { kind: "valid-capacity", instance: template, amount: "capacity", increaseOnly: true }
    ],
    operations: [{ kind: "set-waiting-capacity", instance: template, value: "capacity" }],
    consequences: [
      { metric: "rejections", comparison: "at-most-before", evidence: "replications", scope: "named-instance" },
      { metric: "mean-queue-wait-ms", comparison: "report", evidence: "first-trace", scope: "named-instance" },
      { metric: "p95-latency-ms", comparison: "report", evidence: "replications", scope: "workloads" },
      { metric: "deadline-fraction", comparison: "report", evidence: "replications", scope: "workloads" }
    ]
  },
  "decouple-blocking": {
    id: "decouple-blocking",
    label: "Decouple a blocking branch",
    applicability: [
      { kind: "blocking-branch", link: "connectionId" },
      { kind: "valid-capacity", instance: receiver, amount: "capacity" },
      { kind: "observation-exists", workload: "workloadId", output: "branchCompletion", deadline: "branchDeadlineMs" }
    ],
    operations: [
      { kind: "replace-connection-mode", link: "connectionId", mode: "queue", delay: "delayMs" },
      { kind: "set-waiting-capacity", instance: receiver, value: "capacity" }
    ],
    consequences: [
      { metric: "deadline-fraction", comparison: "at-least-before", evidence: "replications", scope: "selected-workload" },
      { metric: "branch-completions", comparison: "every-eligible", evidence: "first-trace", scope: "observed-branch" }
    ]
  }
};
var TacticApplicationError = class extends Error {
  issues;
  constructor(issues) {
    super(`${issues[0].path}: ${issues[0].message}`);
    this.name = "TacticApplicationError";
    this.issues = issues;
  }
};
function instanceOwner(address) {
  return address.split(".")[0];
}
function renameOwner(address, newOwner) {
  return `${newOwner}.${address.split(".")[1]}`;
}
function findConnection(model, args, parameter) {
  return model.connections.find((link2) => link2.id === args[parameter]);
}
function findInstance(model, args, reference2) {
  const id3 = "named" in reference2 ? args[reference2.named] : findConnection(model, args, reference2.receiverOf)?.to.split(".")[0];
  return model.instances.find((instance) => instance.id === id3);
}
function replicaPool(model, ingress) {
  const routes = model.connections.filter((link2) => link2.from === ingress.from);
  const instances = new Map(model.instances.map((instance) => [instance.id, instance]));
  return { routes, participants: routes.map((link2) => instances.get(instanceOwner(link2.to))) };
}
function validatePlacements(model, ingress, placements, distinct) {
  const { participants } = replicaPool(model, ingress);
  const hosts = new Set(model.hosts.map((host2) => host2.id));
  const allocated = new Set(participants.map((instance) => instance.host));
  if (!Array.isArray(placements) || placements.length === 0) {
    return { path: "replicas", message: "Name at least one new replica and its existing host." };
  }
  if (distinct && allocated.size !== participants.length) {
    return { path: "replicas", message: "The existing pool already shares a physical host." };
  }
  const names = new Set(model.instances.map((instance) => instance.id));
  for (const placement2 of placements) {
    if (!placement2 || typeof placement2.id !== "string" || names.has(placement2.id) || !hosts.has(placement2.host)) {
      return { path: "replicas", message: "Each replica needs an unused identifier and an existing host." };
    }
    if (distinct && allocated.has(placement2.host)) {
      return { path: "replicas", message: `Host ${placement2.host} already carries a replica. Choose a distinct host or allow co-location explicitly.` };
    }
    names.add(placement2.id);
    allocated.add(placement2.host);
  }
}
function outputExists(model, address) {
  if (typeof address !== "string") return false;
  const [id3, port2, extra] = address.split(".");
  const type = model.instances.find((instance) => instance.id === id3)?.type;
  return extra === void 0 && !!model.types.find((item) => item.id === type)?.outputs.some((output) => output.id === port2);
}
function checkPredicate(model, args, predicate, namedBindings2) {
  switch (predicate.kind) {
    case "point-bindings-only": {
      const instance = findInstance(model, args, predicate.instance);
      const connector2 = instance && namedBindings2.get(instance.id);
      if (connector2) return {
        path: "instanceId",
        message: `The named connector ${connector2} attaches to this instance. This tactic copies point bindings. Place and attach replicas explicitly for this protocol.`
      };
      break;
    }
    case "instance-exists":
      if (!findInstance(model, args, predicate.instance)) return { path: "instanceId", message: "Choose an existing instance." };
      break;
    case "compatible-replica-ingress": {
      const instance = findInstance(model, args, predicate.instance);
      const ingress = findConnection(model, args, predicate.ingress);
      if (!ingress || !instance) return { path: predicate.ingress, message: "Choose an existing incoming connection to the template instance." };
      const { participants, routes } = replicaPool(model, ingress);
      if (instanceOwner(ingress.to) !== instance.id || participants.some((item) => item.type !== instance.type) || routes.some((link2) => link2.to.split(".")[1] !== ingress.to.split(".")[1]) || participants.some((item) => item.id === instanceOwner(ingress.from)) || ingress.mode !== "dispatch" && routes.length !== 1) {
        return { path: predicate.ingress, message: "Choose a direct single-delivery ingress from outside the pool to the template input." };
      }
      break;
    }
    case "valid-replica-placement": {
      const ingress = findConnection(model, args, predicate.ingress);
      if (ingress) return validatePlacements(model, ingress, args[predicate.placements], args.requireDistinctHosts ?? predicate.distinctByDefault);
      break;
    }
    case "no-self-binding": {
      const id3 = findInstance(model, args, predicate.instance)?.id;
      if (id3 && model.connections.some((link2) => instanceOwner(link2.from) === id3 && instanceOwner(link2.to) === id3)) {
        return { path: "instanceId", message: "The template has a self-connection. Bind that feedback explicitly before replicating." };
      }
      break;
    }
    case "watched-template": {
      const source = findInstance(model, args, predicate.instance);
      const wantsSpare = args[predicate.placements]?.some((replica2) => replica2.standby === true);
      if (source && wantsSpare && watchedAttachments(model, source.id).length === 0) {
        return {
          path: "instanceId",
          message: "A warm spare takes over when a watchdog suspects the replica it stands in for. Watch the component with a watchdog first."
        };
      }
      break;
    }
    case "valid-capacity": {
      const instance = findInstance(model, args, predicate.instance);
      if (!instance) return { path: "capacity", message: "Choose an existing receiver for the waiting queue." };
      const amount2 = args[predicate.amount];
      const minimum = predicate.increaseOnly ? instance.queue + 1 : 0;
      if (typeof amount2 !== "number" || !Number.isInteger(amount2) || amount2 < minimum || amount2 > 1e4) {
        return { path: predicate.amount, message: `Enter a whole number from ${minimum} to 10000 for waiting capacity.` };
      }
      break;
    }
    case "blocking-branch": {
      const link2 = findConnection(model, args, predicate.link);
      if (link2?.mode !== "call" || instanceOwner(link2.from) === instanceOwner(link2.to)) {
        return { path: predicate.link, message: "Choose a blocking call to a separate consumer." };
      }
      break;
    }
    case "observation-exists": {
      const workload2 = model.workloads.find((item) => item.id === args[predicate.workload]);
      if (!workload2) return { path: predicate.workload, message: "Choose the workload that records the original obligation." };
      const output = args[predicate.output];
      if (output === workload2.completion || !outputExists(model, output)) {
        return { path: predicate.output, message: "Choose a valid branch output different from the original completion output." };
      }
      const deadline = args[predicate.deadline];
      if (typeof deadline !== "number" || !Number.isFinite(deadline) || deadline <= 0) {
        return { path: predicate.deadline, message: "Enter a positive, finite branch deadline in milliseconds." };
      }
      break;
    }
  }
}
function snapshot(value) {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) snapshot(child);
  return Object.freeze(value);
}
function copyModel(model) {
  return JSON.parse(JSON.stringify(model));
}
function uniqueConnectionId(model, original, replica2) {
  const used = new Set(model.connections.map((link2) => link2.id));
  const stem = `${original}-${replica2}`;
  let id3 = stem.slice(0, 40);
  for (let i = 2; used.has(id3); i += 1) {
    const suffix = `-${i}`;
    id3 = `${stem.slice(0, 40 - suffix.length)}${suffix}`;
  }
  return id3;
}
function addConnection(model, edits, copied, replica2, endpoint) {
  const id3 = uniqueConnectionId(model, copied.id, replica2.id);
  const link2 = { ...copied, id: id3, [endpoint]: renameOwner(copied[endpoint], replica2.id) };
  model.connections.push(link2);
  edits.push({ kind: "add", collection: "connections", id: id3, after: link2, copiedFrom: { sourceId: copied.id, replicaId: replica2.id } });
  return link2;
}
function carryDispatchWeights(model, edits, original, copies) {
  const from = model.instances.find((instance) => instance.id === instanceOwner(original.from));
  const type = model.types.find((item) => item.id === from?.type);
  const routing = type?.routes?.find((route3) => route3.output === original.from.split(".")[1]);
  const weights = routing?.weights;
  if (!type || !routing || !weights || !Object.hasOwn(weights, original.to)) return;
  routing.weights = { ...weights, ...Object.fromEntries(copies.map((link2) => [link2.to, weights[original.to]])) };
  edits.push({ kind: "replace", collection: "types", id: type.id, field: "routing weights", before: weights, after: routing.weights });
}
function watchedAttachments(model, instanceId) {
  const connectorTypes = new Map((model.connectorTypes ?? []).map((type) => [type.id, type]));
  return (model.connectorInstances ?? []).flatMap((connector2) => {
    const type = connectorTypes.get(connector2.type);
    const roles = new Map(type?.roles.map((role3) => [role3.id, role3]));
    const watched = connector2.attachments.filter((binding2) => {
      const role3 = roles.get(binding2.role);
      return instanceOwner(binding2.endpoint) === instanceId && role3 !== void 0 && isWatchedAttachment(type.kind, role3);
    });
    return watched.length ? [{ connector: connector2, watched }] : [];
  });
}
function copyMonitoringAttachments(model, edits, source, replicas) {
  for (const { connector: connector2, watched } of watchedAttachments(model, source.id)) {
    const before = connector2.attachments;
    connector2.attachments = [
      ...before,
      ...replicas.flatMap((replica2) => watched.map((binding2) => ({ ...binding2, endpoint: renameOwner(binding2.endpoint, replica2.id) })))
    ];
    edits.push({ kind: "replace", collection: "connectorInstances", id: connector2.id, field: "attachments", before, after: connector2.attachments });
  }
}
function applyOperation(model, args, operation2, edits) {
  switch (operation2.kind) {
    case "copy-instances": {
      const source = findInstance(model, args, operation2.source);
      const streams = new Set(model.instances.map((instance) => instance.streamId ?? instance.id));
      for (const replica2 of args[operation2.placements]) {
        const preferredStream = replica2.streamId ?? replica2.id;
        let streamId = preferredStream;
        for (let suffix = 2; streams.has(streamId); suffix += 1) streamId = `replica/${preferredStream}/${suffix}`;
        streams.add(streamId);
        const instance = { ...source, id: replica2.id, host: replica2.host, streamId, ...replica2.standby === true && { standby: true } };
        model.instances.push(instance);
        edits.push({ kind: "add", collection: "instances", id: instance.id, after: instance, copiedFrom: { sourceId: source.id, replicaId: replica2.id } });
      }
      break;
    }
    case "copy-outgoing-bindings": {
      const source = findInstance(model, args, operation2.source);
      const outgoing = model.connections.filter((link2) => instanceOwner(link2.from) === source.id);
      for (const replica2 of args[operation2.placements]) {
        for (const link2 of outgoing) addConnection(model, edits, link2, replica2, "from");
      }
      break;
    }
    case "copy-monitoring-attachments":
      copyMonitoringAttachments(model, edits, findInstance(model, args, operation2.source), args[operation2.placements]);
      break;
    case "set-dispatch-mode": {
      const ingress = findConnection(model, args, operation2.ingress);
      if (ingress.mode !== "dispatch") {
        edits.push({ kind: "replace", collection: "connections", id: ingress.id, field: "mode", before: ingress.mode, after: "dispatch" });
        ingress.mode = "dispatch";
      }
      break;
    }
    case "copy-dispatch-bindings": {
      const ingress = findConnection(model, args, operation2.ingress);
      const copies = args[operation2.placements].map((replica2) => addConnection(model, edits, ingress, replica2, "to"));
      carryDispatchWeights(model, edits, ingress, copies);
      break;
    }
    case "set-waiting-capacity": {
      const instance = findInstance(model, args, operation2.instance);
      const value = args[operation2.value];
      if (instance.queue === value) break;
      edits.push({ kind: "replace", collection: "instances", id: instance.id, field: "queue", before: instance.queue, after: value });
      instance.queue = value;
      break;
    }
    case "replace-connection-mode": {
      const link2 = findConnection(model, args, operation2.link);
      const delay = args[operation2.delay];
      edits.push({ kind: "replace", collection: "connections", id: link2.id, field: "mode", before: link2.mode, after: operation2.mode });
      if (link2.delayMs !== delay) edits.push({ kind: "replace", collection: "connections", id: link2.id, field: "delayMs", before: link2.delayMs, after: delay });
      link2.mode = operation2.mode;
      link2.delayMs = delay;
      break;
    }
  }
}
function materializeConsequences(model, args, definition) {
  return definition.consequences.flatMap(({ scope, ...consequence }) => {
    switch (scope) {
      case "workloads":
        return model.workloads.map((workload2) => ({ ...consequence, workloadId: workload2.id }));
      case "named-instance":
        return [{ ...consequence, instanceId: args.instanceId }];
      case "selected-workload":
        return [{ ...consequence, workloadId: args.workloadId }];
      case "replica-ingress": {
        const ingress = findConnection(model, args, "ingressConnectionId");
        return [{ ...consequence, destinations: args.replicas.map((replica2) => renameOwner(ingress.to, replica2.id)) }];
      }
      case "observed-branch":
        return [{
          ...consequence,
          observation: { kind: "workload", workloadId: args.workloadId, output: args.branchCompletion, withinMs: args.branchDeadlineMs }
        }];
      default:
        return [consequence];
    }
  });
}
function planTactic(model, request, namedBindings2 = /* @__PURE__ */ new Map()) {
  if (!request || typeof request.id !== "string" || !Object.hasOwn(tacticDefinitions, request.id)) {
    throw new TacticApplicationError([{ path: "id", message: "Choose a known tactic." }]);
  }
  const initialIssues = [...validateFlatModel(model), ...validateRouting(model)];
  if (initialIssues.length) throw new TacticApplicationError(initialIssues);
  const definition = tacticDefinitions[request.id];
  const issues = definition.applicability.flatMap((predicate) => checkPredicate(model, request, predicate, namedBindings2) ?? []);
  if (issues.length) throw new TacticApplicationError(issues);
  const after = copyModel(model);
  const edits = [];
  for (const operation2 of definition.operations) applyOperation(after, request, operation2, edits);
  const postconditions = [...validateFlatModel(after), ...validateRouting(after)];
  if (postconditions.length) throw new TacticApplicationError(postconditions);
  return snapshot({ id: request.id, before: copyModel(model), after, edits, consequences: materializeConsequences(model, request, definition) });
}
function branchEvidence(result, observation2) {
  if (result.traceTruncated) return { value: null };
  const arrivals = /* @__PURE__ */ new Map();
  const emissions = /* @__PURE__ */ new Map();
  for (const entry of result.trace) {
    if (entry.request === null) continue;
    if (entry.event === "Arrival" && (entry.definition === observation2.workloadId || entry.detail === `Workload ${observation2.workloadId}`)) {
      const start = result.experiment.observationStartMs ?? 0;
      const end = result.experiment.observationEndMs ?? result.experiment.horizonMs;
      if (entry.timeMs >= start && entry.timeMs < end && entry.timeMs + observation2.withinMs <= result.experiment.horizonMs) {
        arrivals.set(entry.request, entry.timeMs);
      }
    } else if (entry.event === "Output" && entry.subject === observation2.output) {
      const start = arrivals.get(entry.request);
      if (start !== void 0 && entry.timeMs - start <= observation2.withinMs) {
        emissions.set(entry.request, (emissions.get(entry.request) ?? 0) + 1);
      }
    }
  }
  const eligible = arrivals.size;
  const value = [...emissions.values()].filter((count) => count === 1).length;
  return { value: eligible ? value : null, eligible };
}
function recordedWaiting(result, instanceId) {
  if (result.traceTruncated) return null;
  const admitted = /* @__PURE__ */ new Map();
  const waitTimes = [];
  for (const entry of result.trace) {
    if (instanceOwner(entry.subject) !== instanceId) continue;
    const key = entry.invocation ?? `${entry.request}:${entry.subject}`;
    if (entry.event === "Admitted") {
      const times = admitted.get(key) ?? [];
      times.push(entry.timeMs);
      admitted.set(key, times);
    } else if (entry.event === "Service starts" || entry.event === "Aborted") {
      const start = admitted.get(key)?.shift();
      if (start !== void 0 && entry.event === "Service starts") waitTimes.push(entry.timeMs - start);
    }
  }
  return waitTimes.length ? waitTimes.reduce((total, value) => total + value, 0) / waitTimes.length : null;
}
function matchingDispatch(entry, observation2) {
  return entry.event === "Dispatched" && (observation2.destinations?.includes(entry.subject) ?? false);
}
function measuredConsequence(result, definition) {
  const workload2 = result.simulated.workloads.find((item) => item.id === definition.workloadId);
  switch (definition.metric) {
    case "dispatch-attempts":
      return { value: result.traceTruncated ? null : result.trace.filter((entry) => matchingDispatch(entry, definition)).length };
    case "mean-queue-wait-ms":
      return { value: recordedWaiting(result, definition.instanceId) };
    case "rejections":
      return { value: result.simulated.instances.find((item) => item.id === definition.instanceId)?.rejected ?? null };
    case "mean-energy-j":
      return { value: result.simulated.energyJ.mean };
    case "p95-latency-ms":
      return { value: workload2?.latency.p95Ms ?? null };
    case "deadline-fraction":
      return { value: (workload2?.successfulDeadlineProbability ?? workload2?.deadlineProbability)?.mean ?? null };
    case "branch-completions":
      return definition.observation ? branchEvidence(result, definition.observation) : { value: null };
  }
}
function assessment(comparison, before, after, eligible) {
  if (before === null || after === null) return "unavailable";
  switch (comparison) {
    case "report":
      return "observed";
    case "at-least-before":
      return after >= before ? "met" : "unmet";
    case "at-most-before":
      return after <= before ? "met" : "unmet";
    case "every-eligible":
      return after === eligible ? "met" : "unmet";
  }
}
function evaluateTacticConsequences(plan, before, after) {
  const matched = before.experiment.horizonMs === after.experiment.horizonMs && before.experiment.seed === after.experiment.seed && before.experiment.replications === after.experiment.replications && before.experiment.observationStartMs === after.experiment.observationStartMs && before.experiment.observationEndMs === after.experiment.observationEndMs;
  return plan.consequences.map((definition) => {
    const start = measuredConsequence(before, definition);
    const finish = measuredConsequence(after, definition);
    return {
      definition,
      before: start.value,
      after: finish.value,
      eligibleBefore: start.eligible,
      eligibleAfter: finish.eligible,
      status: matched ? assessment(definition.comparison, start.value, finish.value, finish.eligible) : "unavailable"
    };
  });
}

// js/architecture-studio/tactic-applications.ts
var identifier2 = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
function fail3(path2, message) {
  throw new TacticApplicationError([{ path: path2, message }]);
}
function bindMember(expansion, kind2, reference2, path2, mode) {
  const label = kind2 === "instances" ? "instance" : "connection";
  if (typeof reference2 !== "string") fail3(path2, `Enter an ${label} identifier or occurrence reference.`);
  const origins = expansion.sourceMap[kind2];
  const stable = Object.entries(origins).find(([, source]) => source.reference === reference2);
  if (stable) return { id: stable[0], origin: stable[1] };
  if (mode === "author" && Object.hasOwn(origins, reference2)) {
    return { id: reference2, origin: origins[reference2] };
  }
  return fail3(path2, `The ${label} reference ${reference2} is unavailable. Choose an existing occurrence member.`);
}
function bindOutput(expansion, reference2, mode) {
  const [owner2, port2, extra] = typeof reference2 === "string" ? reference2.split(".") : [];
  if (!owner2 || !port2 || extra !== void 0) fail3("branchCompletion", "Choose an output as member.port or occurrence.port.");
  const occurrence2 = expansion.occurrences.find((candidate) => candidate.id === owner2);
  if (occurrence2) {
    const output = occurrence2.outputs.find((candidate) => candidate.id === port2);
    if (!output) fail3("branchCompletion", `The output reference ${reference2} is unavailable on this occurrence.`);
    return { reference: reference2, address: output.address };
  }
  const member = bindMember(expansion, "instances", owner2, "branchCompletion", mode);
  return { reference: `${member.origin.reference}.${port2}`, address: `${member.id}.${port2}` };
}
function resolveReplicas(expansion, source, request, applicationId) {
  if (!Array.isArray(request.replicas) || !request.replicas.length) fail3("replicas", "Name at least one new replica and its existing host.");
  const { scope } = source.origin;
  const scopeKey = scope.join("/");
  const localNames = /* @__PURE__ */ new Set([
    ...Object.values(expansion.sourceMap.instances).filter((origin) => origin.scope.join("/") === scopeKey).map((origin) => origin.localId),
    ...expansion.occurrences.filter((occurrence2) => occurrence2.scope.slice(0, -1).join("/") === scopeKey).map((occurrence2) => occurrence2.scope.at(-1))
  ]);
  const allocated = new Set(expansion.model.instances.map((instance) => instance.id));
  return request.replicas.map((replica2, index) => {
    if (!replica2 || typeof replica2.id !== "string" || !identifier2.test(replica2.id) || localNames.has(replica2.id)) {
      fail3(`replicas[${index}].id`, "Choose an unused replica name in the template\u2019s occurrence.");
    }
    localNames.add(replica2.id);
    return { ...replica2, id: allocateMemberId(scope, replica2.id, allocated), streamId: `@${applicationId}/${replica2.id}` };
  });
}
function bindRequest(expansion, request, applicationId, mode) {
  if (!request || typeof request.id !== "string" || !Object.hasOwn(tacticDefinitions, request.id)) {
    fail3("id", "Choose a known tactic.");
  }
  const member = (kind2, path2, reference2) => bindMember(expansion, kind2, reference2, path2, mode);
  switch (request.id) {
    case "increase-waiting-capacity": {
      const source = member("instances", "instanceId", request.instanceId);
      return { recorded: { ...request, instanceId: source.origin.reference }, resolved: { ...request, instanceId: source.id } };
    }
    case "replicate-and-distribute": {
      const source = member("instances", "instanceId", request.instanceId);
      const ingress = member("connections", "ingressConnectionId", request.ingressConnectionId);
      const replicas = resolveReplicas(expansion, source, request, applicationId);
      return {
        recorded: { ...request, instanceId: source.origin.reference, ingressConnectionId: ingress.origin.reference },
        resolved: { ...request, instanceId: source.id, ingressConnectionId: ingress.id, replicas }
      };
    }
    case "decouple-blocking": {
      const connection = member("connections", "connectionId", request.connectionId);
      const output = bindOutput(expansion, request.branchCompletion, mode);
      return {
        recorded: { ...request, connectionId: connection.origin.reference, branchCompletion: output.reference },
        resolved: { ...request, connectionId: connection.id, branchCompletion: output.address }
      };
    }
  }
}
function recordGeneratedMembers(expansion, application, resolved, plan, path2) {
  const { request } = application;
  if (request.id !== "replicate-and-distribute" || resolved.id !== "replicate-and-distribute") return expansion.sourceMap;
  const sourceMap = {
    ...expansion.sourceMap,
    instances: Object.assign(/* @__PURE__ */ Object.create(null), expansion.sourceMap.instances),
    connections: Object.assign(/* @__PURE__ */ Object.create(null), expansion.sourceMap.connections)
  };
  const names = new Map(resolved.replicas.map(({ id: id3 }, index) => [id3, request.replicas[index].id]));
  const stem = `@${application.id}`;
  const sameScope = (source, target) => source.scope.join("/") === target.scope.join("/");
  const changedEndpoint = (endpoint, publicEndpoint, copy, replica2, replicaId) => {
    const [owner2, port2] = endpoint.split(".");
    return owner2 === replicaId && sameScope(copy, replica2) ? `${replica2.localId}.${port2}` : publicEndpoint;
  };
  for (const edit of plan.edits) {
    if (!edit.copiedFrom) continue;
    const { sourceId, replicaId } = edit.copiedFrom;
    const localId = names.get(replicaId);
    const generated = { applicationId: application.id, sourceId };
    if (edit.collection === "instances") {
      const source = sourceMap.instances[sourceId];
      sourceMap.instances[edit.id] = { scope: source.scope, path: path2, localId, reference: `${stem}/${localId}`, generated };
    } else if (edit.collection === "connections") {
      const source = sourceMap.connections[sourceId];
      const replica2 = sourceMap.instances[replicaId];
      const reference2 = `${stem}/${localId}/${source.reference}`;
      const link2 = edit.after;
      sourceMap.connections[edit.id] = {
        scope: source.scope,
        path: path2,
        localId: reference2,
        reference: reference2,
        generated,
        from: changedEndpoint(link2.from, source.from, source, replica2, replicaId),
        to: changedEndpoint(link2.to, source.to, source, replica2, replicaId)
      };
    }
  }
  return sourceMap;
}
function planWithBindings(authored2, expansion, request) {
  const bindings = /* @__PURE__ */ new Map();
  if (request?.id === "replicate-and-distribute" && authored2.connectorTypes?.length) {
    for (const connector2 of compileNamedConnectors(authored2, expansion, false).active) {
      for (const attachment2 of connector2.attachments) {
        if (!isWatchedAttachment(connector2.kind, attachment2)) bindings.set(attachment2.endpoint.split(".")[0], connector2.reference);
      }
    }
  }
  return planTactic(expansion.model, request, bindings);
}
function applyRequest(authored2, expansion, application, path2, mode) {
  const { recorded, resolved } = bindRequest(expansion, application.request, application.id, mode);
  const canonical = { id: application.id, request: recorded };
  const plan = planWithBindings(authored2, expansion, resolved);
  const sourceMap = recordGeneratedMembers(expansion, canonical, resolved, plan, path2);
  return { canonical, plan, sourceMap };
}
function elaborateDesign(model) {
  const { tacticApplications, ...base } = model;
  const expansion = elaborateAssemblies(tacticApplications === void 0 ? model : base);
  let effective = { ...expansion, applications: [] };
  if (tacticApplications === void 0) return effective;
  if (!Array.isArray(tacticApplications)) fail3("tacticApplications", "Enter a list of tactic applications.");
  if (tacticApplications.length) {
    const issues = validateFlatModel(effective.model);
    if (issues.length) throw new TacticApplicationError(issues);
  }
  const ids = /* @__PURE__ */ new Set();
  for (const [index, application] of tacticApplications.entries()) {
    const path2 = `tacticApplications[${index}]`;
    if (!application || typeof application.id !== "string" || !identifier2.test(application.id) || ids.has(application.id)) {
      fail3(`${path2}.id`, "Use a unique identifier for this tactic application.");
    }
    ids.add(application.id);
    try {
      const { canonical, plan, sourceMap } = applyRequest(model, effective, application, path2, "replay");
      effective = { ...effective, model: plan.after, sourceMap, applications: [...effective.applications, { ...canonical, edits: plan.edits }] };
    } catch (error) {
      if (!(error instanceof TacticApplicationError)) throw error;
      throw new TacticApplicationError(error.issues.map((issue) => ({ path: `${path2}.request.${issue.path}`, message: issue.message })));
    }
  }
  return effective;
}
function planAuthoredTactic(model, expansion, request) {
  if (model.assemblyLibrary === void 0 && model.assemblies === void 0 && model.tacticApplications === void 0) {
    const plan2 = planWithBindings(model, expansion, request);
    return snapshot({ ...plan2, execution: { before: plan2.before, after: plan2.after } });
  }
  const used = new Set(expansion.applications.map((application) => application.id));
  let number2 = 1;
  while (used.has(`tactic-${number2}`)) number2 += 1;
  const id3 = `tactic-${number2}`;
  const { canonical, plan } = applyRequest(model, expansion, { id: id3, request }, `tacticApplications[${expansion.applications.length}]`, "author");
  const before = copyModel(model);
  const after = copyModel({ ...model, tacticApplications: [...model.tacticApplications ?? [], canonical] });
  return snapshot({ ...plan, before, after, execution: { before: plan.before, after: plan.after }, applicationId: id3 });
}

// js/architecture-studio/style-profiles.ts
var one = { minimum: 1 };
var optional = { minimum: 0 };
var several = { minimum: 2 };
var oneStore = { minimum: 1, maximum: 1 };
var channel = { minimum: 1, connectorMember: true };
var calls = ["call", "call-return"];
var messages = ["queue", "message-queue", "competing-queue"];
var notifications = ["publish-subscribe", "broadcast"];
var flow = [...messages, ...notifications, "dispatch", "pipe", "correlated-join"];
var transfers = [...calls, ...flow];
var route2 = (from, to, modes = transfers) => ({ from, to, modes });
var allow = (...routes) => ({ id: "permitted-bindings", kind: "allow-routes", routes });
var needs = (binding2, owner2, distinctNeighbors = 1) => ({
  id: `${binding2.from}-${binding2.to}-${owner2}`,
  kind: "require-binding",
  route: binding2,
  owner: owner2,
  distinctNeighbors
});
var both = (binding2) => [needs(binding2, "source"), needs(binding2, "destination")];
var path = (from, to, owner2) => ({
  id: `path-${from}-${to}-${owner2}`,
  kind: "require-path",
  from,
  to,
  owner: owner2
});
var memory = (role3) => ({
  id: "read-and-update",
  kind: "handler-pair",
  role: role3,
  first: { assignsState: true },
  second: { guarded: true, emits: true },
  inputs: "different",
  explanation: "Provide an operation that stores a state value and a separate read operation whose output depends on state."
});
var factUpdates = (role3) => ({
  id: "state-triggered-facts",
  kind: "handler-pair",
  role: role3,
  first: { assignsState: true },
  second: { guarded: true, emits: true },
  inputs: "different",
  explanation: "Store a fact and let a separate input emit an event under a guard on the stored state."
});
var profile = (label, description, roles, rules) => ({ version: 1, label, description, roles, rules, references: [] });
var batchInput = route2("producer", "gate", flow);
var batchOutput = route2("gate", "consumer", flow);
var starts = route2("fork", "branch", ["broadcast", "queue"]);
var collected = route2("branch", "join", ["correlated-join"]);
var released = route2("join", "sink", ["correlated-join"]);
var controlLoop = [route2("sensor", "controller"), route2("controller", "actuator"), route2("actuator", "plant"), route2("plant", "sensor")];
var enqueue = route2("producer", "queue", messages);
var dequeue = route2("queue", "consumer", messages);
var announces = route2("announcer", "handler", notifications);
var changes = route2("store", "rule", notifications);
var call = route2("caller", "callee", calls);
var serves = route2("client", "server", calls);
var subroutine = { ...route2("main", "subroutine", calls), blocking: true };
var nestedCall = { ...route2("subroutine", "subroutine", calls), blocking: true };
var methods = route2("client", "object", calls);
var components = route2("component", "component");
var peers = route2("peer", "peer");
var lookup = route2("client", "registry", calls);
var invocation = route2("client", "provider", calls);
var layers = ["presentation", "application", "data"];
var layerUse = [route2("presentation", "application"), route2("application", "data")];
var layerRoles = { presentation: one, application: one, data: one };
var layeredRules = [
  allow(...layers.map((level) => route2(level, level)), ...layerUse),
  path("presentation", "application", "source"),
  path("application", "data", "source"),
  path("presentation", "data", "destination")
];
var write = route2("writer", "store");
var read = route2("reader", "store");
var storageRoles = { writer: optional, reader: optional, store: oneStore };
var accessRules = [
  allow(write, read, route2("store", "writer"), route2("store", "reader")),
  needs(write, "source"),
  needs(read, "source"),
  memory("store")
];
var post = route2("knowledgeSource", "board");
var notify = route2("board", "knowledgeSource", notifications);
var update = route2("controller", "model");
var refresh = route2("model", "view", notifications);
var service = route2("gateway", "service");
var brokerSubmission = route2("client", "broker");
var brokerInvocation = route2("broker", "service");
var sample = route2("sensor", "edge");
var uplink = route2("edge", "cloud");
var additionalStyleProfiles = {
  "batch-sequential": profile(
    "Batch sequential",
    "This finite-batch model collects successive records on one input. A later state releases a completed batch to the next stage.",
    { producer: optional, gate: one, consumer: one },
    [
      allow(batchInput, batchOutput),
      needs(batchInput, "source"),
      ...both(batchOutput),
      {
        id: "collect-before-release",
        kind: "handler-pair",
        role: "gate",
        inputs: "same",
        differentGuardStates: true,
        first: { guarded: true, assignsState: true, emits: false },
        second: { guarded: true, emits: true },
        explanation: "The same input must be able to collect without emitting in one state and emit the batch in a different state."
      }
    ]
  ),
  workflow: profile(
    "Workflow",
    "Every task in this workflow is on a directed dataflow path from an input to a result. Branches, joins and intermediate tasks can be composed.",
    { source: one, step: { ...one, connectorMember: true }, sink: one },
    [
      allow(route2("source", "step", flow), route2("step", "step", flow), route2("step", "sink", flow)),
      path("source", "step", "destination"),
      path("step", "sink", "source"),
      path("source", "sink", "destination")
    ]
  ),
  "fork-join": profile(
    "Fork and join",
    "One fork output fans out to at least two distinct branches. The executable join waits for every bound branch of the same original request before it releases a result.",
    { fork: one, branch: several, join: channel, sink: one },
    [
      allow(starts, collected, released),
      { id: "same-emission", kind: "require-binding", route: starts, owner: "source", distinctNeighbors: 2, sameOutput: true },
      needs(starts, "destination"),
      needs(collected, "source"),
      needs(collected, "destination", 2),
      ...both(released)
    ]
  ),
  "process-control": profile(
    "Process control",
    "Measurements flow to a controller, commands reach an actuator, and the plant feeds the next sensor reading. The model checks this feedback structure.",
    { sensor: one, controller: one, actuator: one, plant: one },
    [allow(...controlLoop, route2("sensor", "plant")), ...controlLoop.flatMap(both)]
  ),
  "asynchronous-messaging": profile(
    "Asynchronous messaging",
    "Producers offer messages through a queue that supplies consumers. Inspect its capacity, overflow behavior and receiver policy.",
    { producer: one, queue: channel, consumer: one },
    [
      allow(enqueue, dequeue),
      ...both(enqueue),
      ...both(dequeue)
    ]
  ),
  "implicit-invocation": profile(
    "Implicit invocation",
    "An event channel determines which bound handlers receive announcements. This profile checks the notification slice of an application.",
    { announcer: one, handler: one },
    [allow(announces, route2("handler", "announcer", calls)), ...both(announces)]
  ),
  "data-triggered": profile(
    "Data-triggered",
    "State changes in a store announce events to rules. Rules can write derived facts back to the store.",
    { store: oneStore, rule: one },
    [
      allow(changes, route2("rule", "store")),
      ...both(changes),
      factUpdates("store")
    ]
  ),
  "call-return": profile(
    "Call\u2013return",
    "Calls reach a callee through a blocking terminal handoff or a correlated request/reply protocol. A named protocol declares its continuation and timing.",
    { caller: one, callee: one },
    [allow(call), ...both(call)]
  ),
  "client-server": profile(
    "Client\u2013server",
    "Clients initiate service requests. Servers expose the service endpoints; a matched reply can use the return roles of the same connector.",
    { client: one, server: one },
    [allow(serves), ...both(serves)]
  ),
  "main-subroutine": profile(
    "Main program and subroutines",
    "A main program enters a synchronous call hierarchy. A subroutine may call a lower subroutine. This profile checks the acyclic variant.",
    { main: one, subroutine: one },
    [
      allow(subroutine, nestedCall),
      needs(subroutine, "source"),
      path("main", "subroutine", "destination"),
      { id: "call-hierarchy", kind: "acyclic" }
    ]
  ),
  "object-oriented": profile(
    "Object / abstract data type",
    "A client uses typed methods of an object. This mutable-object profile checks for an encapsulated state-changing operation and a separate state-sensitive query.",
    { client: one, object: one },
    [
      allow(methods, route2("object", "object", calls)),
      needs(methods, "source"),
      path("client", "object", "destination"),
      memory("object")
    ]
  ),
  "component-based": profile(
    "Component-based assembly",
    "Typed runtime members, including reusable composite occurrences, participate in explicit connector bindings. Each selected member has a collaborator.",
    { component: several },
    [allow(components), needs(components, "either")]
  ),
  "peer-to-peer": profile(
    "Peer-to-peer",
    "A peer both initiates communication with and accepts communication from a different peer. The profile permits different incoming and outgoing neighbors.",
    { peer: several },
    [allow(peers), ...both(peers)]
  ),
  "service-oriented": profile(
    "Service-oriented",
    "Clients invoke a provider service. A registry, when assigned, exposes a separate lookup interaction and can receive provider registrations.",
    { client: one, registry: optional, provider: one },
    [
      allow(lookup, invocation, route2("provider", "registry", calls)),
      needs(lookup, "destination"),
      ...both(invocation)
    ]
  ),
  layered: profile(
    "Strict layers \xB7 runtime projection",
    "Modeled service use crosses only adjacent lower groups. To check static module dependencies independently, choose Architecture review in the Menu and pick Static module.",
    layerRoles,
    layeredRules
  ),
  "n-tier": profile(
    "N-tier \xB7 logical three-tier model",
    "Presentation, application and data processing are runtime responsibilities. Each group can contain multiple members. Requests cross adjacent tiers, which may share a device.",
    layerRoles,
    layeredRules
  ),
  "physical-tiers": profile(
    "Three physically separate tiers",
    "This deployed three-tier variant groups presentation, application and data processing. Requests follow adjacent tiers and their execution hosts are disjoint.",
    layerRoles,
    [
      ...layeredRules,
      { id: "deployed-tiers", kind: "host-placement", roles: layers, relation: "separate-roles" }
    ]
  ),
  repository: profile(
    "Shared repository",
    "A central resource stores a value and returns results through a separate state-sensitive read operation. Workloads may be the external reader or writer.",
    storageRoles,
    accessRules
  ),
  blackboard: profile(
    "Blackboard",
    "Independent knowledge sources contribute to a common board and receive notifications from it. Queries and updates use the shared board boundary.",
    { board: oneStore, knowledgeSource: several },
    [
      allow(post, notify),
      ...both(post),
      ...both(notify),
      factUpdates("board")
    ]
  ),
  "shared-variables": profile(
    "Shared variables",
    "This single-device abstraction represents a shared variable with separate stateful read and write operations. Host co-location is the model\u2019s shared address-space assumption.",
    storageRoles,
    [
      ...accessRules,
      { id: "shared-address-space", kind: "host-placement", roles: ["writer", "reader", "store"], relation: "together" }
    ]
  ),
  "model-view-controller": profile(
    "Model\u2013View\u2013Controller",
    "The controller updates the model and each view receives a model-change notification. A view may query the model. The event channel controls notification delivery.",
    { model: one, view: one, controller: one },
    [
      allow(update, refresh, route2("view", "model", calls), route2("view", "controller")),
      ...both(update),
      ...both(refresh)
    ]
  ),
  microservice: profile(
    "Microservices",
    "A gateway reaches at least two different service types. Services can call peers and share a downstream data dependency. The profile checks modeled boundaries and visits.",
    { gateway: one, service: several, store: optional },
    [
      allow(service, route2("service", "service"), route2("service", "store")),
      needs(service, "source"),
      path("gateway", "service", "destination"),
      { id: "service-types", kind: "distinct-types", role: "service", minimum: 2 }
    ]
  ),
  broker: profile(
    "Broker",
    "An intermediary receives client requests and forwards them to a service. A direct client-to-service path inside the claimed scope bypasses the broker.",
    { client: one, broker: one, service: one },
    [
      allow(brokerSubmission, brokerInvocation),
      ...both(brokerSubmission),
      ...both(brokerInvocation)
    ]
  ),
  "industrial-edge": profile(
    "Industrial edge",
    "Sensor data reaches an edge node before the cloud. The edge and cloud execute on separate devices. An optional local actuator receives commands from the edge.",
    { sensor: one, edge: one, cloud: one, actuator: optional },
    [
      allow(sample, uplink, route2("edge", "actuator"), route2("actuator", "sensor")),
      ...both(sample),
      ...both(uplink),
      { id: "edge-cloud-placement", kind: "host-placement", roles: ["edge", "cloud"], relation: "separate-roles" }
    ]
  )
};

// js/architecture-studio/style-constraints.ts
function edgeFields(edge) {
  return { connectorId: edge.connector.id, fromRole: edge.fromRole, toRole: edge.toRole };
}
function matches2(edge, route3) {
  return edge.fromRole === route3.from && edge.toRole === route3.to && route3.modes.includes(edge.connector.mode) && (route3.blocking === void 0 || route3.blocking === edge.connector.blocking);
}
function edgesOnCycles(edges) {
  const adjacency = /* @__PURE__ */ new Map();
  for (const { source, destination } of edges) {
    const next = adjacency.get(source) ?? [];
    next.push(destination);
    adjacency.set(source, next);
  }
  return edges.filter(({ source, destination }) => {
    const pending = [destination];
    const seen = new Set(pending);
    for (const instance of pending) {
      if (instance === source) return true;
      for (const candidate of adjacency.get(instance) ?? []) {
        if (seen.has(candidate)) continue;
        seen.add(candidate);
        pending.push(candidate);
      }
    }
    return false;
  });
}
function matchesBehavior(type, rule) {
  const cases = type.handlers.flatMap((handler2) => handler2.outcomes.filter((outcome2) => outcome2.probability > 0).map((outcome2) => ({
    input: handler2.input,
    state: handler2.state,
    guarded: handler2.state !== void 0,
    assignsState: outcome2.nextState !== void 0,
    emits: outcome2.emit.length > 0
  })));
  const matching = (pattern) => cases.filter((item) => (pattern.guarded === void 0 || item.guarded === pattern.guarded) && (pattern.assignsState === void 0 || item.assignsState === pattern.assignsState) && (pattern.emits === void 0 || item.emits === pattern.emits));
  const second = matching(rule.second);
  return matching(rule.first).some((first2) => second.some((item) => (rule.inputs === "same" ? first2.input === item.input : first2.input !== item.input) && (!rule.differentGuardStates || first2.state !== item.state)));
}
function reachableMembers(start, edges, reverse) {
  const pending = [...start];
  const reached = new Set(start);
  for (const id3 of pending) {
    for (const edge of edges) {
      const source = reverse ? edge.destination : edge.source;
      const next = reverse ? edge.source : edge.destination;
      if (source !== id3 || reached.has(next)) continue;
      reached.add(next);
      pending.push(next);
    }
  }
  return reached;
}
function evaluateConstraints(profile2, { edges, members: members2, inRole }, report) {
  for (const rule of profile2.rules) {
    switch (rule.kind) {
      case "allow-routes":
        for (const edge of edges) {
          if (rule.routes.some((route3) => matches2(edge, route3))) continue;
          const message = `Connector ${edge.connector.id} uses ${edge.connector.mode} from ${edge.fromRole ?? "an unassigned role"} to ${edge.toRole ?? "an unassigned role"}. This binding violates ${rule.id}.`;
          report(rule.id, message, edgeFields(edge));
        }
        break;
      case "require-binding": {
        const ownerRole = rule.owner === "destination" ? rule.route.to : rule.route.from;
        const permitted = edges.filter((edge) => matches2(edge, rule.route));
        const minimum = rule.distinctNeighbors ?? 1;
        for (const instanceId of inRole(ownerRole)) {
          const groups = /* @__PURE__ */ new Map();
          for (const edge of permitted) {
            if (edge.source === edge.destination) continue;
            const key = rule.sameOutput ? edge.sourceEndpoint : "";
            const neighbors = groups.get(key) ?? /* @__PURE__ */ new Set();
            if (rule.owner !== "destination" && edge.source === instanceId) neighbors.add(edge.destination);
            if (rule.owner !== "source" && edge.destination === instanceId) neighbors.add(edge.source);
            groups.set(key, neighbors);
          }
          if ([...groups.values()].some((neighbors) => neighbors.size >= minimum)) continue;
          const message = `Member ${instanceId} needs a permitted ${rule.route.from} to ${rule.route.to} binding${minimum > 1 ? ` with ${minimum} distinct neighbors` : ""}${rule.sameOutput ? " from one output" : ""} within the scope.`;
          report(rule.id, message, { instanceId, fromRole: rule.route.from, toRole: rule.route.to });
        }
        break;
      }
      case "require-path": {
        const back = rule.owner === "source";
        const reachable = reachableMembers(inRole(back ? rule.to : rule.from), edges, back);
        for (const instanceId of inRole(back ? rule.from : rule.to)) {
          if (!reachable.has(instanceId)) report(
            rule.id,
            `Member ${instanceId} needs a path from ${rule.from} to ${rule.to}.`,
            { instanceId, fromRole: rule.from, toRole: rule.to }
          );
        }
        break;
      }
      case "host-placement": {
        const occupied = /* @__PURE__ */ new Map();
        for (const role3 of rule.roles) {
          for (const instanceId of inRole(role3)) {
            for (const host2 of members2.get(instanceId)?.hosts ?? []) {
              if (rule.relation === "together" && occupied.size && !occupied.has(host2)) {
                report(rule.id, `${instanceId} uses ${host2}. Place the shared-memory participants on one device.`, { instanceId });
              } else if (rule.relation === "separate-roles" && occupied.has(host2) && occupied.get(host2) !== role3) {
                report(rule.id, `${instanceId} shares ${host2} with role ${occupied.get(host2)}. Place role ${role3} on a separate device.`, { instanceId });
              }
              occupied.set(host2, role3);
            }
          }
        }
        break;
      }
      case "distinct-types": {
        const classifiers = new Set(inRole(rule.role).flatMap((id3) => members2.get(id3)?.classifier ?? []));
        if (classifiers.size < rule.minimum) report(rule.id, `Role ${rule.role} needs at least ${rule.minimum} different component types.`);
        break;
      }
      case "handler-pair":
        for (const instanceId of inRole(rule.role)) {
          const types = members2.get(instanceId)?.types ?? [];
          if (![...types].some((type) => matchesBehavior(type, rule))) report(rule.id, `Check the behavior of ${instanceId}. ${rule.explanation}`, { instanceId });
        }
        break;
      case "acyclic":
        for (const edge of edgesOnCycles(edges)) {
          report(rule.id, `Connector ${edge.connector.id} participates in a cycle inside the selected scope.`, edgeFields(edge));
        }
    }
  }
}

// js/architecture-studio/design-rules-styles.ts
var pipe = (from, to) => ({ from, to, modes: ["queue", "pipe"] });
var submission = { from: "producer", to: "broker", modes: ["queue", "call", "message-queue", "call-return"] };
var delivery = { from: "broker", to: "worker", modes: ["queue", "dispatch", "call", "message-queue", "competing-queue", "call-return"] };
var publication = { from: "publisher", to: "channel", modes: ["queue", "publish-subscribe"] };
var subscription = { from: "channel", to: "subscriber", modes: ["queue", "publish-subscribe"] };
var styleProfiles = {
  "pipes-and-filters": {
    version: 1,
    label: "Pipes and filters",
    description: "Filter stages communicate over directed stream or queued bindings in an acyclic pipeline.",
    references: [],
    roles: { source: { minimum: 0 }, filter: { minimum: 1 }, sink: { minimum: 0 } },
    rules: [
      { id: "typed-pipe", kind: "allow-routes", routes: [pipe("source", "filter"), pipe("filter", "filter"), pipe("filter", "sink")] },
      { id: "no-feedback", kind: "acyclic" }
    ]
  },
  "brokered-worker": {
    version: 1,
    label: "Brokered worker",
    description: "Producers submit to an intermediary that delivers work to the worker pool.",
    references: [],
    roles: { producer: { minimum: 1 }, broker: { minimum: 1 }, worker: { minimum: 1 } },
    rules: [
      { id: "brokered-route", kind: "allow-routes", routes: [submission, delivery] },
      { id: "producer-submission", kind: "require-binding", route: submission, owner: "source" },
      { id: "broker-ingress", kind: "require-binding", route: submission, owner: "destination" },
      { id: "broker-delivery", kind: "require-binding", route: delivery, owner: "source" },
      { id: "worker-ingress", kind: "require-binding", route: delivery, owner: "destination" }
    ]
  },
  "publish-subscribe": {
    version: 1,
    label: "Publish\u2013subscribe",
    description: "Publishers submit to a channel. Subscriptions determine the receiving handlers.",
    references: [],
    roles: { publisher: { minimum: 1 }, channel: { minimum: 1, connectorMember: true }, subscriber: { minimum: 1 } },
    rules: [
      { id: "channel-bindings", kind: "allow-routes", routes: [publication, subscription] },
      { id: "publisher-output", kind: "require-binding", route: publication, owner: "source" },
      { id: "channel-publication", kind: "require-binding", route: publication, owner: "destination" },
      { id: "channel-fan-out", kind: "require-binding", route: subscription, owner: "source" },
      { id: "independent-subscription", kind: "require-binding", route: subscription, owner: "destination" }
    ]
  },
  ...additionalStyleProfiles
};
function memberDetails(expansion, graph, scope) {
  const depth = scope ? scope.split("/").length : 0;
  const types = new Map(expansion.model.types.map((type) => [type.id, type]));
  const classifiers = new Map(graph.instances.map((instance) => [instance.id, `component:${instance.type}`]));
  for (const assembly of graph.assemblies ?? []) classifiers.set(assembly.id, `assembly:${assembly.definition}`);
  const members2 = /* @__PURE__ */ new Map();
  for (const instance of expansion.model.instances) {
    const origin = expansion.sourceMap.instances[instance.id];
    if (origin.scope.length < depth || origin.scope.slice(0, depth).join("/") !== scope) continue;
    const id3 = origin.scope[depth] ?? origin.localId;
    const original = origin.generated ? expansion.sourceMap.instances[origin.generated.sourceId]?.localId : void 0;
    const classifier = classifiers.get(id3) ?? (original && classifiers.get(original)) ?? `component:${instance.type}`;
    const member = members2.get(id3) ?? { classifier, hosts: /* @__PURE__ */ new Set(), types: /* @__PURE__ */ new Set() };
    member.hosts.add(instance.host);
    member.types.add(types.get(instance.type));
    members2.set(id3, member);
  }
  return members2;
}
function authoredScope(model, occurrencePath) {
  if (occurrencePath === void 0) return model;
  const definitions = new Map(model.assemblyLibrary?.map((definition) => [definition.id, definition]));
  let scope = model;
  for (const name of occurrencePath.split("/")) {
    const occurrence2 = scope?.assemblies?.find((candidate) => candidate.id === name);
    if (!occurrence2) return void 0;
    scope = definitions.get(occurrence2.definition);
  }
  return scope;
}
function namedBindings(connector2, exposeRoles) {
  const owner2 = (endpoint) => endpoint.split(".")[0];
  const binding2 = (sourceEndpoint, destination) => ({
    connector: { id: connector2.id, mode: classifyElements(connector2.elements, connector2.kind), blocking: callerWaits(connector2) },
    sourceEndpoint,
    source: owner2(sourceEndpoint),
    destination
  });
  if (exposeRoles) {
    return connector2.attachments.map(({ authoredEndpoint: authoredEndpoint2, direction: direction2, role: role3 }) => direction2 === "input" ? binding2(authoredEndpoint2, connector2.id) : binding2(`${connector2.id}.${role3}`, owner2(authoredEndpoint2)));
  }
  return connectorLegs(connector2).filter(({ from }) => from.phase !== "reply").map(({ from, to }) => binding2(from.authoredEndpoint, owner2(to.authoredEndpoint)));
}
function evaluateStyleClaim(model, claim, expanded) {
  const diagnostics = [];
  const report = (ruleId, message, fields = {}) => {
    diagnostics.push({ claimId: claim.id, profile: claim.profile, ruleId, message, ...fields });
  };
  if (!Object.hasOwn(styleProfiles, claim.profile)) {
    report("profile", "Choose a known style profile.");
    return diagnostics;
  }
  const profile2 = styleProfiles[claim.profile];
  if (claim.version !== void 0 && claim.version !== profile2.version) {
    report("profile-version", `Use version ${profile2.version} of ${claim.profile}.`);
    return diagnostics;
  }
  let effective;
  try {
    effective = expanded ?? elaborateDesign(model);
  } catch (error) {
    if (!(error instanceof AssemblyModelError || error instanceof TacticApplicationError)) throw error;
    for (const issue of error.issues) report("model-validation", issue.message, { path: issue.path });
    return diagnostics;
  }
  const modelIssues = expanded ? [] : validateFlatModel(effective.model);
  if (modelIssues.length) {
    for (const issue of modelIssues) report("model-validation", issue.message, { path: issue.path });
    return diagnostics;
  }
  const graph = authoredScope(model, claim.inAssembly);
  if (!graph) {
    report("assembly-scope", `Choose an existing assembly occurrence. ${claim.inAssembly} is unavailable.`, { path: "inAssembly" });
    return diagnostics;
  }
  const scopeKey = claim.inAssembly ?? "";
  const compiled = effective.namedConnectors === void 0 ? compileNamedConnectors(model, effective) : void 0;
  if (compiled?.issues.length) {
    for (const issue of compiled.issues) report("model-validation", issue.message, { path: issue.path });
    return diagnostics;
  }
  const named2 = (effective.namedConnectors ?? compiled.active).filter((connector2) => connector2.scope.join("/") === scopeKey);
  const localCopies = Object.values(effective.sourceMap.instances).filter((source) => source.generated && source.scope.join("/") === scopeKey);
  const known = new Set([...graph.instances, ...graph.assemblies ?? []].map((instance) => instance.id));
  const connectorMembers = new Set(Object.entries(claim.roles).flatMap(([role3, ids]) => profile2.roles[role3]?.connectorMember ? ids : []));
  for (const connector2 of named2) if (connectorMembers.has(connector2.id)) known.add(connector2.id);
  for (const replica2 of localCopies) known.add(replica2.localId);
  const scope = claim.scope && "instances" in claim.scope ? claim.scope.instances : claim.scope;
  const boundary2 = claim.scope && "instances" in claim.scope ? claim.scope.boundary : "open";
  const roleOf = /* @__PURE__ */ new Map();
  for (const [role3, instances] of Object.entries(claim.roles)) {
    if (!Object.hasOwn(profile2.roles, role3)) {
      report("known-role", `Role ${role3} is unavailable in the selected profile.`);
      continue;
    }
    for (const instanceId of instances) {
      if (!known.has(instanceId)) report("known-instance", `Role ${role3} names unknown instance ${instanceId}.`, { instanceId });
      else if (roleOf.has(instanceId)) report("one-role", `Instance ${instanceId} has more than one role assignment.`, { instanceId });
      else roleOf.set(instanceId, role3);
    }
  }
  const included = new Set(scope ?? roleOf.keys());
  for (const replica2 of localCopies) {
    const source = effective.sourceMap.instances[replica2.generated.sourceId].localId;
    const inheritedRole = roleOf.get(source);
    if (!roleOf.has(replica2.localId) && inheritedRole) roleOf.set(replica2.localId, inheritedRole);
    if (included.has(source)) included.add(replica2.localId);
  }
  for (const instanceId of included) {
    if (!known.has(instanceId)) report("scope-membership", `The scope names unknown instance ${instanceId}.`, { instanceId });
    else if (!roleOf.has(instanceId)) report("scope-role", `Assign a role to scoped instance ${instanceId}.`, { instanceId });
  }
  for (const [instanceId, role3] of roleOf) {
    if (!included.has(instanceId)) report("scope-membership", `Role ${role3} assigns ${instanceId} outside this scope.`, { instanceId });
  }
  for (const [role3, { minimum, maximum }] of Object.entries(profile2.roles)) {
    const numberInScope = [...included].filter((instanceId) => roleOf.get(instanceId) === role3).length;
    if (numberInScope < minimum) report("role-cardinality", `Assign at least ${minimum} scoped instance to role ${role3}.`);
    if (maximum !== void 0 && numberInScope > maximum) report("role-cardinality", `Assign at most ${maximum} scoped member to role ${role3}.`);
  }
  const bindings = named2.flatMap((connector2) => namedBindings(connector2, connectorMembers.has(connector2.id)));
  for (const link2 of effective.model.connections) {
    const binding2 = effective.sourceMap.connections[link2.id];
    if (binding2.scope.join("/") !== scopeKey) continue;
    bindings.push({
      connector: { id: binding2.localId, mode: link2.mode, blocking: link2.mode === "call" },
      sourceEndpoint: binding2.from,
      source: binding2.from.split(".")[0],
      destination: binding2.to.split(".")[0]
    });
  }
  const edges = [];
  for (const binding2 of bindings) {
    const { source, destination } = binding2;
    const edge = { ...binding2, fromRole: roleOf.get(source), toRole: roleOf.get(destination) };
    if (included.has(source) && included.has(destination)) edges.push(edge);
    else if (boundary2 === "closed" && included.has(source) !== included.has(destination)) {
      report("scope-boundary", `Connector ${edge.connector.id} crosses the closed boundary.`, edgeFields(edge));
    }
  }
  const members2 = memberDetails(effective, graph, scopeKey);
  const inRole = (role3) => [...included].filter((id3) => roleOf.get(id3) === role3);
  evaluateConstraints(profile2, { edges, members: members2, inRole }, report);
  return diagnostics;
}

// js/architecture-studio/event-queue.ts
var EventPriority = /* @__PURE__ */ ((EventPriority2) => {
  EventPriority2[EventPriority2["HostState"] = 0] = "HostState";
  EventPriority2[EventPriority2["ServiceFinish"] = 1] = "ServiceFinish";
  EventPriority2[EventPriority2["Terminal"] = 2] = "Terminal";
  EventPriority2[EventPriority2["Delivery"] = 3] = "Delivery";
  EventPriority2[EventPriority2["LaneChoice"] = 4] = "LaneChoice";
  EventPriority2[EventPriority2["Timeout"] = 5] = "Timeout";
  return EventPriority2;
})(EventPriority || {});
function earlier(first2, second) {
  const order = first2.time - second.time || first2.priority - second.priority || first2.order - second.order;
  return order < 0;
}
var EventQueue = class {
  #heap = [];
  #nextOrder = 0;
  add(time, priority, run) {
    const event = { time, priority, run, order: this.#nextOrder++ };
    const heap = this.#heap;
    let position = heap.length;
    heap.push(event);
    while (position > 0) {
      const parent = Math.floor((position - 1) / 2);
      if (!earlier(event, heap[parent])) break;
      heap[position] = heap[parent];
      position = parent;
    }
    heap[position] = event;
  }
  next() {
    const heap = this.#heap;
    const earliest = heap[0];
    const last = heap.pop();
    if (!last || heap.length === 0) return earliest;
    let position = 0;
    let child = 1;
    while (child < heap.length) {
      const right = child + 1;
      if (right < heap.length && earlier(heap[right], heap[child])) child = right;
      if (!earlier(heap[child], last)) break;
      heap[position] = heap[child];
      position = child;
      child = 2 * position + 1;
    }
    heap[position] = last;
    return earliest;
  }
};

// js/architecture-studio/router.ts
function createLoadBalancerType(options) {
  const { id: id3, event, policy: policy2, telemetry: telemetry2 = { kind: "live" }, durationMs = 0 } = options;
  return {
    id: id3,
    inputs: [{ id: "receive", event }],
    outputs: [{ id: "offer", event }],
    handlers: [{ input: "receive", outcomes: [{ probability: 1, durationMs, emit: ["offer"] }] }],
    routes: [{ output: "offer", policy: typeof policy2 === "string" ? policy2 : resolveRoutingPolicy(policy2), telemetry: { ...telemetry2 } }]
  };
}
function elaborateType({ routes, ...type }) {
  return routes ? {
    ...type,
    routes: routes.map((route3) => ({
      ...route3,
      policy: resolveRoutingPolicy(route3.policy),
      telemetry: resolveRoutingTelemetry(route3.telemetry),
      ...route3.weights && { weights: { ...route3.weights } }
    }))
  } : type;
}
function elaborateArchitecture(model) {
  const types = model.types.map(elaborateType);
  const typeIndices = new Map(types.map((type, index) => [type.id, index]));
  const dispatches = /* @__PURE__ */ new Map();
  for (const [index, connection] of model.connections.entries()) {
    if (connection.mode !== "dispatch") continue;
    const group = dispatches.get(connection.from) ?? { first: index, links: [] };
    group.links.push(connection);
    dispatches.set(connection.from, group);
  }
  const controllers = [];
  const origins = [];
  for (const instance of model.instances) {
    const typeIndex2 = typeIndices.get(instance.type);
    const type = types[typeIndex2];
    for (const port2 of type.outputs) {
      const output = `${instance.id}.${port2.id}`;
      const dispatch = dispatches.get(output);
      if (dispatch === void 0) continue;
      const routeIndex = type.routes?.findIndex((attachment2) => attachment2.output === port2.id) ?? -1;
      const route3 = type.routes?.[routeIndex];
      const original = model.types[typeIndex2].routes?.[routeIndex];
      const id3 = `route:${output}`;
      const weights = Object.fromEntries(dispatch.links.flatMap((link2) => {
        const weight2 = link2.weight ?? route3?.weights?.[link2.to];
        return weight2 === void 0 ? [] : [[link2.to, weight2]];
      }));
      controllers.push({
        id: id3,
        type: type.id,
        instance: instance.id,
        host: instance.host,
        output,
        definition: route3?.policy ?? resolveRoutingPolicy(),
        telemetry: route3?.telemetry ?? { ...legacyDispatchTelemetry },
        weights,
        implicit: route3 === void 0
      });
      origins.push([id3, {
        type: type.id,
        instance: instance.id,
        port: port2.id,
        path: route3 ? `types[${typeIndex2}].routes[${routeIndex}]` : `connections[${dispatch.first}]`,
        ...typeof original?.policy === "string" && { policyName: original.policy }
      }]);
    }
  }
  return { model: { ...model, types }, controllers, sourceMap: Object.fromEntries(origins) };
}

// js/architecture-studio/random-stream.ts
var c1 = 597399067;
var c2 = 2869860233;
var c3 = 951274213;
var c4 = 2716044179;
var rotl = (value, bits) => value << bits | value >>> 32 - bits;
function finalMix(value) {
  let h = value;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  return h ^ h >>> 16;
}
function streamKey(seed, replication, identity) {
  const bytes = new Uint8Array(16 + 2 * identity.length);
  const view = new DataView(bytes.buffer);
  view.setBigInt64(0, BigInt(Math.trunc(seed)), true);
  view.setBigInt64(8, BigInt(Math.trunc(replication)), true);
  for (let index = 0; index < identity.length; index += 1) view.setUint16(16 + 2 * index, identity.charCodeAt(index), true);
  return bytes;
}
function murmur128(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const blocks = Math.floor(bytes.length / 16);
  let h1 = 0;
  let h2 = 0;
  let h3 = 0;
  let h4 = 0;
  for (let block = 0; block < blocks; block += 1) {
    const offset = block * 16;
    let k1 = view.getUint32(offset, true);
    let k2 = view.getUint32(offset + 4, true);
    let k3 = view.getUint32(offset + 8, true);
    let k4 = view.getUint32(offset + 12, true);
    k1 = Math.imul(rotl(Math.imul(k1, c1), 15), c2);
    h1 ^= k1;
    h1 = rotl(h1, 19);
    h1 = h1 + h2 | 0;
    h1 = Math.imul(h1, 5) + 1444728091 | 0;
    k2 = Math.imul(rotl(Math.imul(k2, c2), 16), c3);
    h2 ^= k2;
    h2 = rotl(h2, 17);
    h2 = h2 + h3 | 0;
    h2 = Math.imul(h2, 5) + 197830471 | 0;
    k3 = Math.imul(rotl(Math.imul(k3, c3), 17), c4);
    h3 ^= k3;
    h3 = rotl(h3, 15);
    h3 = h3 + h4 | 0;
    h3 = Math.imul(h3, 5) + 2530024501 | 0;
    k4 = Math.imul(rotl(Math.imul(k4, c4), 18), c1);
    h4 ^= k4;
    h4 = rotl(h4, 13);
    h4 = h4 + h1 | 0;
    h4 = Math.imul(h4, 5) + 850148119 | 0;
  }
  const tail = blocks * 16;
  const remaining = bytes.length & 15;
  const word = (start) => {
    let value = 0;
    for (let index = Math.min(remaining, start + 4) - 1; index >= start; index -= 1) value = value << 8 | bytes[tail + index];
    return value;
  };
  if (remaining > 12) h4 ^= Math.imul(rotl(Math.imul(word(12), c4), 18), c1);
  if (remaining > 8) h3 ^= Math.imul(rotl(Math.imul(word(8), c3), 17), c4);
  if (remaining > 4) h2 ^= Math.imul(rotl(Math.imul(word(4), c2), 16), c3);
  if (remaining > 0) h1 ^= Math.imul(rotl(Math.imul(word(0), c1), 15), c2);
  const length = bytes.length;
  h1 ^= length;
  h2 ^= length;
  h3 ^= length;
  h4 ^= length;
  h1 = h1 + h2 + h3 + h4 | 0;
  h2 = h2 + h1 | 0;
  h3 = h3 + h1 | 0;
  h4 = h4 + h1 | 0;
  h1 = finalMix(h1);
  h2 = finalMix(h2);
  h3 = finalMix(h3);
  h4 = finalMix(h4);
  h1 = h1 + h2 + h3 + h4 | 0;
  h2 = h2 + h1 | 0;
  h3 = h3 + h1 | 0;
  h4 = h4 + h1 | 0;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}
function randomStream(seed, replication, identity) {
  let [s0, s1, s2, s3] = murmur128(streamKey(seed, replication, identity));
  if ((s0 | s1 | s2 | s3) === 0) s0 = 1;
  return () => {
    const word = Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0;
    const shifted = s1 << 9;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= shifted;
    s3 = rotl(s3, 11);
    return (word + 0.5) / 4294967296;
  };
}

// js/architecture-studio/network-bindings.ts
function physicalPorts(model) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  return new Map(model.instances.flatMap(({ id: id3, type, host: host2 }) => {
    const { inputs, outputs } = types.get(type);
    return [...inputs, ...outputs].map((port2) => [`${id3}.${port2.id}`, { host: host2, event: port2.event }]);
  }));
}
function physicalRoute(network, ports, from, to, control = false) {
  const source = ports.get(from);
  const target = ports.get(to);
  return network.route(source.host, target.host, control ? null : source.event);
}
function connectionControl(link2, controller) {
  if (link2.mode === "call") return "the blocking call\u2019s terminal acknowledgment";
  if (controller?.telemetry.kind === "sampled") return "sampled routing telemetry";
  if (controller?.definition.onSettle?.length) return "terminal routing feedback";
  return void 0;
}
function namedTransportLegs(connector2) {
  const legs = connectorLegs(connector2);
  if (!correlatesReplies(connector2)) return legs;
  const call2 = connectorCall(connector2);
  return call2 ? [...legs, ...call2.callers.map(({ request }) => ({
    from: call2.callee,
    to: request,
    control: "the call rejection notification"
  }))] : legs;
}
function networkPathIssues(network, model, named2, origins) {
  const ports = physicalPorts(model);
  const controllers = new Map(elaborateArchitecture(model).controllers.map((route3) => [route3.output, route3]));
  const issues = [];
  const unjoined = /* @__PURE__ */ new Set();
  const check = (from, to, path2, control) => {
    if (physicalRoute(network, ports, from, to, Boolean(control)) !== null) return;
    const source = ports.get(from);
    const target = ports.get(to);
    const sites = network.unjoinedSites(source.host, target.host);
    if (sites) {
      const pair = [sites.from, sites.to].sort().join(">");
      if (!unjoined.has(pair)) issues.push({ path: "siteLinks", networkSites: sites, message: `No connection joins site ${sites.from} to site ${sites.to}.` });
      unjoined.add(pair);
      return;
    }
    issues.push({
      path: path2,
      networkRoute: { fromHost: source.host, toHost: target.host },
      message: `No physical network path carries ${control ?? source.event} from ${source.host} to ${target.host}. In Deployment, connect the Network output on ${source.host} to the Network input on ${target.host}, or change the placement.`
    });
  };
  for (const [index, link2] of model.connections.entries()) {
    const path2 = origins?.[link2.id]?.path ?? `connections[${index}]`;
    check(link2.from, link2.to, path2);
    const control = connectionControl(link2, controllers.get(link2.from));
    if (control) check(link2.to, link2.from, path2, control);
  }
  for (const connector2 of named2) {
    for (const { from, to, control } of namedTransportLegs(connector2)) check(from.endpoint, to.endpoint, `${to.path}.endpoint`, control);
  }
  return issues;
}

// js/architecture-studio/reachability.ts
function join(graph, from, to, topic, via) {
  const destinations = graph.get(from) ?? [];
  destinations.push({ next: to, topic, via });
  graph.set(from, destinations);
}
function compileReachability(model, connectors, network) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  const hosts = /* @__PURE__ */ new Map();
  const owners = /* @__PURE__ */ new Map();
  const edges = /* @__PURE__ */ new Map();
  const joins = /* @__PURE__ */ new Map();
  const ports = physicalPorts(model);
  const route3 = (from, to) => physicalRoute(network, ports, from, to);
  const calls2 = connectors.flatMap((connector2) => {
    if (!correlatesReplies(connector2)) return [];
    const call2 = connectorCall(connector2);
    return call2 ? [call2] : [];
  });
  const connect = (from, to, topic) => join(edges, from, to, topic);
  const transfer = (from, to, topic) => {
    const path2 = route3(from, to);
    if (path2) join(edges, from, to, topic, path2.flatMap((hop) => hop.device ?? []));
  };
  for (const instance of model.instances) {
    const type = types.get(instance.type);
    const address = (port2) => `${instance.id}.${port2}`;
    for (const { id: id3 } of [...type.inputs, ...type.outputs]) {
      hosts.set(address(id3), instance.host);
      owners.set(address(id3), instance.id);
    }
    for (const handler2 of type.handlers) {
      for (const outcome2 of handler2.outcomes) {
        if (outcome2.probability <= 0) continue;
        for (const output of outcome2.emit) connect(address(handler2.input), address(output));
        for (const timer2 of outcome2.timers ?? []) connect(address(handler2.input), address(timer2.input));
      }
    }
  }
  for (const link2 of model.connections) transfer(link2.from, link2.to);
  for (const connector2 of connectors) {
    if (correlatesReplies(connector2)) continue;
    const legs = connectorLegs(connector2);
    if (elementPipeline(connector2.elements).join) {
      const paths = legs.map(({ from, to }) => route3(from.endpoint, to.endpoint));
      if (legs.length < 2 || paths.some((path2) => path2 === null)) continue;
      const gate = {
        branches: legs.map((leg) => leg.from.endpoint),
        next: legs[0].to.endpoint,
        via: paths.flatMap((path2) => path2.flatMap(hopHosts))
      };
      for (const branch of gate.branches) joins.set(branch, [...joins.get(branch) ?? [], gate]);
    } else {
      for (const { from, to } of legs) transfer(from.endpoint, to.endpoint, to.match);
    }
  }
  for (const call2 of calls2) {
    for (const { request } of call2.callers) transfer(request.endpoint, call2.callee.endpoint);
  }
  return (target, completion, isHostUp, topic, isServing = () => true) => {
    const replies = /* @__PURE__ */ new Map();
    const available = (port2) => {
      const host2 = hosts.get(port2);
      return host2 !== void 0 && isHostUp(host2) && isServing(owners.get(port2));
    };
    function hasPath(start, finish) {
      const visited = /* @__PURE__ */ new Set([start]);
      const remaining = [start];
      while (remaining.length > 0) {
        const port2 = remaining.pop();
        if (!available(port2)) continue;
        if (port2 === finish) return true;
        for (const gate of joins.get(port2) ?? []) {
          if (visited.has(gate.next) || !gate.via.every(isHostUp)) continue;
          if (!gate.branches.every((branch) => visited.has(branch) && available(branch))) continue;
          visited.add(gate.next);
          remaining.push(gate.next);
        }
        for (const { next, topic: subscription2, via } of [...edges.get(port2) ?? [], ...replies.get(port2) ?? []]) {
          if (visited.has(next) || subscription2 !== void 0 && subscription2 !== topic) continue;
          if (via && !via.every(isHostUp)) continue;
          visited.add(next);
          remaining.push(next);
        }
      }
      return false;
    }
    const pending = new Set(calls2);
    let changed = pending.size > 0;
    while (changed) {
      changed = false;
      for (const call2 of pending) {
        if (!hasPath(call2.callee.endpoint, call2.response.endpoint)) continue;
        pending.delete(call2);
        changed = true;
        for (const { request, returning } of call2.callers) {
          const canCarry = (from, to) => route3(from, to)?.every((hop) => hopHosts(hop).every(isHostUp));
          if (canCarry(request.endpoint, call2.callee.endpoint) && canCarry(call2.response.endpoint, returning.endpoint)) {
            join(replies, request.endpoint, returning.endpoint);
          }
        }
      }
    }
    return hasPath(target, completion);
  };
}

// js/architecture-studio/connector-buffer.ts
var ConnectorBuffer = class {
  constructor(policy2, operations) {
    this.policy = policy2;
    this.operations = operations;
    this.polling = policy2.retryMs !== void 0;
  }
  held = [];
  blocked = [];
  handingOver = false;
  waitingForReceiver = false;
  pollScheduled = false;
  announcedWait;
  polling;
  offer(item) {
    this.consider({ ...item, offeredAt: item.offeredAt ?? this.operations.now() });
  }
  /** How many items it holds, those in transfer included. */
  get depth() {
    return this.held.length;
  }
  /** Whether an offer now would be accepted without blocking or dropping. */
  hasRoom() {
    return this.held.length < this.policy.capacity;
  }
  /** A waiting buffer wakes on an actual change of receiver capacity. A polling one waits for its next poll instead. */
  receiverChanged() {
    if (this.polling || !this.waitingForReceiver) return;
    this.waitingForReceiver = false;
    this.operations.schedule(0, () => this.handOverHead());
  }
  consider(item) {
    if (this.hasRoom() || this.policy.whenFull === "drop-oldest" && this.displaceOldest()) this.accept(item);
    else if (this.policy.whenFull === "block") {
      this.blocked.push(item);
      this.operations.trace("Connector blocked", item.envelope, "Waiting for space in the connector");
    } else {
      this.operations.reject(item.envelope);
      item.accepted();
    }
  }
  /** Drop the oldest held item that is not being handed over. Returns false when every held item is under way. */
  displaceOldest() {
    const index = this.held.findIndex((entry2, position) => !(position === 0 && this.handingOver));
    if (index < 0) return false;
    const [entry] = this.held.splice(index, 1);
    entry.displaced = true;
    this.operations.displace(entry.envelope);
    return true;
  }
  accept(item) {
    const entry = { source: item.source, envelope: item.envelope, offeredAt: item.offeredAt, arrived: false, displaced: false };
    this.held.push(entry);
    this.operations.accepted(entry.envelope);
    const place = this.policy.place === void 0 ? "" : ` for ${this.policy.place}`;
    this.operations.trace("Connector buffered", item.envelope, `Holds ${this.held.length} of ${this.policy.capacity} items${place}`);
    item.accepted();
    this.operations.transfer(entry.source, entry.envelope, () => {
      if (entry.displaced) return;
      entry.arrived = true;
      this.handOverHead();
    });
  }
  handOverHead() {
    const head = this.held[0];
    if (!head?.arrived || this.handingOver) return;
    this.handingOver = true;
    const underWay = this.operations.handOver(head.source, head.envelope, (admitted) => {
      this.handingOver = false;
      if (admitted) this.release(head);
      this.handOverHead();
    }, head.offeredAt);
    if (underWay) return;
    this.handingOver = false;
    this.awaitReceiver(head);
  }
  awaitReceiver(head) {
    if (this.waitingForReceiver || this.pollScheduled) return;
    if (this.announcedWait !== head) this.operations.trace("Connector waiting", head.envelope, "No receiver can admit the head item");
    this.announcedWait = head;
    if (!this.polling) {
      this.waitingForReceiver = true;
      return;
    }
    this.pollScheduled = true;
    this.operations.schedule(ticks(this.policy.retryMs), () => {
      this.pollScheduled = false;
      this.handOverHead();
    });
  }
  release(head) {
    this.held.shift();
    this.operations.delivered(head.envelope, this.operations.now() - head.offeredAt);
    while (this.hasRoom() && this.blocked.length) {
      const sender = this.blocked.shift();
      if (sender.stillWaiting()) this.accept(sender);
    }
  }
};

// js/architecture-studio/connector-join.ts
var CorrelatedJoin = class {
  constructor(branches) {
    this.branches = branches;
  }
  received = /* @__PURE__ */ new WeakMap();
  receive(key, epoch, branch, invocation2, event) {
    let record3 = this.received.get(key);
    const opened = !record3 || record3.epoch !== epoch;
    if (opened) {
      record3 = { epoch, branches: /* @__PURE__ */ new Map(), closed: false };
      this.received.set(key, record3);
    }
    if (record3.branches.has(branch)) return { kind: "duplicate" };
    if (record3.closed) return { kind: "late" };
    record3.branches.set(branch, { invocation: invocation2, event });
    if (record3.branches.size < this.branches.length) return { kind: "waiting", opened };
    record3.closed = true;
    const received = Array.from(record3.branches);
    return {
      kind: "complete",
      witnesses: received.map(([port2, { invocation: id3 }]) => `${port2} (${id3})`),
      events: received.map(([, entry]) => entry.event)
    };
  }
  /** Close an incomplete set. Returns its missing branches, or undefined when the set already closed or was lost. */
  expire(key, epoch) {
    const record3 = this.received.get(key);
    if (!record3 || record3.epoch !== epoch || record3.closed) return void 0;
    record3.closed = true;
    return this.branches.filter((branch) => !record3.branches.has(branch));
  }
};

// js/architecture-studio/connector-runtime.ts
var ConnectorMeasurements = class {
  delivered = 0;
  dropped = 0;
  transit;
  constructor(elements) {
    if (elements.some((element) => element.element === "buffer")) this.transit = new Samples({ quantiles: true });
  }
  summary(id3) {
    return { id: id3, delivered: this.delivered, dropped: this.dropped, ...this.transit && { transit: this.transit.durations() } };
  }
};
function subscriptionSelection(topic, matches3, receivers) {
  const label = topic === void 0 ? "Unclassified request" : `Request class ${topic}`;
  const summary = `${label} matched ${matches3} of ${receivers.length} subscriber attachments.`;
  if (matches3 === receivers.length) return summary;
  const skipped = receivers.filter((receiver2) => receiver2.match !== void 0 && receiver2.match !== topic);
  const sample2 = skipped.slice(0, 3).map((receiver2) => `${receiver2.authoredEndpoint} (matches ${receiver2.match})`);
  const additional = skipped.length - sample2.length;
  return `${summary} Filtered ${sample2.join(", ")}${additional ? ` and ${additional} more` : ""}.`;
}
var MountedConnector = class {
  constructor(connector2, env, counts) {
    this.connector = connector2;
    this.env = env;
    this.counts = counts;
    this.pipeline = elementPipeline(connector2.elements);
    this.reference = connector2.reference;
    this.senders = connector2.attachments.filter((binding2) => binding2.direction === "input");
    this.receivers = connector2.attachments.filter((binding2) => binding2.direction === "output");
  }
  pipeline;
  reference;
  senders;
  receivers;
  rotation = -1;
  mount() {
    const { join: join2, shared, receiver: receiver2, reply } = this.pipeline;
    if (reply) return this.mountCall();
    if (join2) return this.forEachSender(this.joining());
    if (!shared && !receiver2) return this.forEachSender(this.distributing(this.directLanes(this.pipeline.transfer.delayMs)));
    if (shared && !receiver2 && this.boundAtAcceptance()) return this.forEachSender(this.boundBuffer(shared));
    return this.forEachSender(this.sharedOrDistributing(shared));
  }
  forEachSender(depart) {
    return new Map(this.senders.map((sender) => [
      sender.endpoint,
      { holder: this.reference, depart: (departure) => depart(sender, departure) }
    ]));
  }
  /** With one possible receiver, Distribute has nothing to choose: an item is bound to it when the buffer accepts it. */
  boundAtAcceptance() {
    return !admitsSeveralReceivers(this.connector.kind);
  }
  // ---- Distribute ----
  audience(item) {
    if (this.pipeline.distribute.to !== "matching") return this.receivers;
    const topic = this.env.topicOf(item);
    return this.receivers.filter((receiver2) => receiver2.match === void 0 || receiver2.match === topic);
  }
  selection(item, audience) {
    return this.pipeline.distribute.to === "matching" ? subscriptionSelection(this.env.topicOf(item), audience.length, this.receivers) : `${audience.length} receiving attachment(s)`;
  }
  /** The next lane in turn from the last selection that is ready, or none. */
  nextReady(lanes) {
    for (let offset = 1; offset <= lanes.length; offset += 1) {
      const index = (this.rotation + offset) % lanes.length;
      if (!lanes[index].ready()) continue;
      this.rotation = index;
      return lanes[index];
    }
    return void 0;
  }
  /** Offer copies to every selected lane, or the item to one ready lane; `accepted` once every offer is accepted. */
  distributing(lanes) {
    const byReceiver = new Map(lanes.map((lane) => [lane.receiver, lane]));
    return (sender, { item, resume, stillWaiting }) => {
      if (this.pipeline.distribute.to === "one-ready") {
        const chosen = this.nextReady(lanes) ?? (this.pipeline.receiver ? this.nextInTurn(lanes) : void 0);
        const copy = this.env.derive(item, this.reference);
        if (!chosen) this.reject("Connector rejected", "No receiver can admit the item", copy);
        else {
          this.env.record("Connector selects consumer", this.reference, `Selected ${chosen.receiver.endpoint}`, copy);
          chosen.offer({ source: sender.endpoint, envelope: copy, accepted: resume, stillWaiting });
          return;
        }
        resume();
        return;
      }
      const audience = this.audience(item);
      this.env.record("Connector selects", this.reference, this.selection(item, audience), this.env.derive(item, this.reference));
      const accepted = this.countDown(audience.length, resume);
      for (const receiver2 of audience) {
        byReceiver.get(receiver2).offer({ source: sender.endpoint, envelope: this.env.derive(item, this.reference), accepted, stillWaiting });
      }
    };
  }
  nextInTurn(lanes) {
    this.rotation = (this.rotation + 1) % lanes.length;
    return lanes[this.rotation];
  }
  countDown(count, done) {
    let remaining = count;
    if (remaining === 0) done();
    return () => {
      remaining -= 1;
      if (remaining === 0) done();
    };
  }
  // ---- Buffers ----
  policy(buffer, waitsAtReceiver, place) {
    const { deliver } = this.pipeline;
    return {
      capacity: buffer.capacity,
      whenFull: buffer.whenFull,
      ...waitsAtReceiver && deliver.whenBusy === "poll" && { retryMs: deliver.retryMs },
      ...place !== void 0 && { place }
    };
  }
  /** A buffer bound to one receiver: Transfer starts on acceptance, and Deliver hands the arrived head over. */
  receiverBuffer(receiver2, policy2, released2) {
    const { env } = this;
    const { delayMs } = this.pipeline.transfer;
    const buffer = new ConnectorBuffer(policy2, {
      ...this.bufferAccounting(true, released2),
      transfer: (source, item, arrived) => env.transfer(source, receiver2.endpoint, item, delayMs, arrived),
      handOver: (_source, item, settled) => {
        if (this.pipeline.deliver.whenBusy !== "reject" && !env.canAdmit(receiver2.endpoint)) return false;
        this.deliver(receiver2.endpoint, item);
        settled(true);
        return true;
      }
    });
    if (this.pipeline.deliver.whenBusy === "wait") env.watchReceiver(receiver2.endpoint, () => buffer.receiverChanged());
    env.holdsItems?.(this.reference, policy2.capacity, () => buffer.depth, () => this.counts.dropped);
    return buffer;
  }
  bufferAccounting(measured2, released2) {
    const { env } = this;
    return {
      now: () => env.now(),
      accepted: (item) => env.beginWork(item),
      schedule: (delay, action) => env.schedule(delay, action),
      delivered: (item, transit) => {
        if (measured2 && env.inWindow(item)) this.counts.transit.add(milliseconds2(transit));
        env.endWork(item);
        released2?.();
      },
      trace: (event, item, detail) => env.record(event, this.reference, detail, item),
      reject: (item) => this.reject("Connector rejected", "The connector is full", item),
      displace: (item) => {
        this.reject("Connector rejected", "The connector dropped its oldest item to admit a newer one", item);
        env.endWork(item);
        released2?.();
      }
    };
  }
  /** A shared buffer whose single possible receiver is bound on acceptance: the pipe and the message queue. */
  boundBuffer(shared) {
    const [receiver2] = this.receivers;
    const buffer = this.receiverBuffer(receiver2, this.policy(shared, true));
    return (sender, { item, resume, stillWaiting }) => {
      if (!this.audience(item).length) {
        this.env.record("Connector selects", this.reference, this.selection(item, []), this.env.derive(item, this.reference));
        resume();
        return;
      }
      buffer.offer({ source: sender.endpoint, envelope: this.env.derive(item, this.reference), accepted: resume, stillWaiting });
    };
  }
  /** Lanes without a receiver buffer: Transfer over `delayMs`, then Deliver, which may only reject. */
  directLanes(delayMs) {
    return this.receivers.map((receiver2) => ({
      receiver: receiver2,
      ready: () => this.env.canAdmit(receiver2.endpoint),
      offer: ({ source, envelope, accepted }) => {
        this.env.transfer(source, receiver2.endpoint, envelope, delayMs, () => this.deliver(receiver2.endpoint, envelope));
        accepted();
      }
    }));
  }
  /** Lanes with their own receiver buffer, each with its own bound and its own Deliver. */
  bufferedLanes(released2) {
    const receiverBuffer = this.pipeline.receiver;
    return this.receivers.map((receiver2) => {
      const own = receiver2.buffer ? { ...receiverBuffer, ...receiver2.buffer } : receiverBuffer;
      const buffer = this.receiverBuffer(receiver2, this.policy(own, true, receiver2.endpoint), released2);
      return { receiver: receiver2, ready: () => buffer.hasRoom(), offer: (offer) => buffer.offer(offer) };
    });
  }
  /**
   * A shared buffer in front of Distribute, or receiver buffers behind it. Items leave a shared buffer in first-in,
   * first-out order and are bound to a receiver only when they leave it.
   */
  sharedOrDistributing(shared) {
    let front;
    const lanes = this.pipeline.receiver ? this.bufferedLanes(() => front?.receiverChanged()) : void 0;
    if (!shared) return this.distributing(lanes);
    const direct = !lanes;
    const { env } = this;
    const delayMs = direct ? this.pipeline.transfer.delayMs : 0;
    front = new ConnectorBuffer(this.policy(shared, direct), {
      ...this.bufferAccounting(direct),
      transfer: (_source, item, arrived) => env.schedule(ticks(delayMs), env.asWork(item, arrived)),
      handOver: this.pipeline.distribute.to === "one-ready" ? direct ? this.readyReceiver() : this.readyLane(lanes) : this.everyLane(lanes)
    });
    const buffer = front;
    env.holdsItems?.(this.reference, shared.capacity, () => buffer.depth, () => this.counts.dropped);
    if (direct && this.pipeline.deliver.whenBusy === "wait") {
      for (const receiver2 of this.receivers) env.watchReceiver(receiver2.endpoint, () => buffer.receiverChanged());
    }
    return (sender, { item, resume, stillWaiting }) => buffer.offer({
      source: sender.endpoint,
      envelope: env.derive(item, this.reference),
      accepted: resume,
      stillWaiting
    });
  }
  /**
   * Competing consumers: offer the head to the next receiver, in order from the last selection, that can admit it now.
   * The item is bound to that receiver only when it admits it on arrival; a refusal returns the item to the head.
   */
  readyReceiver() {
    const { env } = this;
    const consumers = this.directLanes(0);
    const rejects = this.pipeline.deliver.whenBusy === "reject";
    return (source, item, settled) => {
      const consumer = this.nextReady(consumers);
      if (!consumer) {
        if (!rejects) return false;
        this.reject("Connector rejected", "No receiver can admit the item", item);
        settled(true);
        return true;
      }
      const { endpoint } = consumer.receiver;
      env.record("Connector selects consumer", this.reference, `Selected ${endpoint}`, item);
      env.transmit(source, endpoint, item, () => {
        if (!rejects && !env.canAdmit(endpoint)) {
          env.record("Consumer refused", this.reference, `${endpoint} cannot admit the item, which returns to the head`, item);
          settled(false);
          return;
        }
        env.noteHandOff("async", source, endpoint, item);
        this.deliver(endpoint, item);
        settled(true);
      });
      return true;
    };
  }
  /** One ready receiver buffer takes the head; with none ready the head waits until one releases an item. */
  readyLane(lanes) {
    return (source, item, settled, offeredAt) => {
      const lane = this.nextReady(lanes);
      if (!lane) return false;
      this.env.record("Connector forwards", this.reference, `To the receiver buffer of ${lane.receiver.endpoint}`, item);
      lane.offer({ source, envelope: item, accepted: () => settled(true), stillWaiting: () => true, offeredAt });
      return true;
    };
  }
  /** Every selected receiver gets a copy of the head: over the network, or into its receiver buffer. */
  everyLane(lanes) {
    const { env } = this;
    const byReceiver = new Map(lanes?.map((lane) => [lane.receiver, lane]));
    return (source, item, settled, offeredAt) => {
      const audience = this.audience(item);
      env.record("Connector forwards", this.reference, this.selection(item, audience), item);
      const accepted = this.countDown(audience.length, () => settled(true));
      for (const receiver2 of audience) {
        const copy = env.derive(item, this.reference);
        const lane = byReceiver.get(receiver2);
        if (lane) {
          lane.offer({ source, envelope: copy, accepted, stillWaiting: () => true, offeredAt });
          continue;
        }
        env.transmit(source, receiver2.endpoint, copy, env.asWork(copy, () => {
          env.noteHandOff("async", source, receiver2.endpoint, copy);
          this.deliver(receiver2.endpoint, copy);
        }));
        accepted();
      }
      return true;
    };
  }
  // ---- Deliver ----
  /** Offer an item to a receiving attachment; a refused admission is a drop by this connector. */
  deliver(address, item) {
    this.env.record("Connector delivery", address, "Receiving attachment offered the event", item);
    this.count(item, this.env.admit(address, item));
  }
  /** Count a delivery or drop when the request arrived inside the observation window, as the workload counters do. */
  count(item, admitted) {
    if (!this.env.inWindow(item)) return;
    if (admitted) this.counts.delivered += 1;
    else this.counts.dropped += 1;
  }
  reject(event, reason, item) {
    this.count(item, false);
    this.env.countRejection(item);
    this.env.record(event, this.reference, reason, item, "rejected");
  }
  // ---- Join ----
  /**
   * An aggregator: each branch crosses Transfer to the join at its one receiver; one release per original request once
   * every branch arrived, or a drop when the timeout closes the set first.
   */
  joining() {
    const { env } = this;
    const { join: join2, transfer, distribute } = this.pipeline;
    const [receiver2] = this.receivers;
    const gate = new CorrelatedJoin(this.senders.map((sender) => sender.endpoint));
    const notes = { waiting: "Join waiting", duplicate: "Duplicate branch", late: "Late branch" };
    const held = /* @__PURE__ */ new Map();
    const releaseHeld = (request, epoch) => {
      const entry = held.get(request);
      if (entry?.epoch !== epoch) return;
      held.delete(request);
      for (let branch = 0; branch < entry.branches; branch += 1) env.endWork(entry.item);
    };
    return (sender, { item, resume }) => {
      const branch = env.derive(item, this.reference);
      env.transfer(sender.endpoint, receiver2.endpoint, branch, transfer.delayMs, () => {
        const execution = env.executionOf(receiver2.endpoint);
        if (!execution.up) {
          this.reject("Join unavailable", "The join receiver is down", branch);
          return;
        }
        const { epoch } = execution;
        const request = env.requestOf(branch);
        const earlier2 = held.get(request);
        if (earlier2 && earlier2.epoch !== epoch) releaseHeld(request, earlier2.epoch);
        const receipt = gate.receive(request, epoch, sender.endpoint, branch.id, branch.event);
        if (receipt.kind === "complete") {
          const continuation = env.retype(branch, env.joinedEvent(receipt.events, receiver2.event));
          env.record("Join released", this.reference, `Received all branches: ${receipt.witnesses.join(", ")}`, continuation);
          if (distribute.to === "matching" && !this.audience(continuation).length) {
            env.record("Connector selects", this.reference, this.selection(continuation, []), continuation);
          } else this.deliver(receiver2.endpoint, continuation);
          releaseHeld(request, epoch);
          return;
        }
        env.record(notes[receipt.kind], this.reference, sender.endpoint, branch);
        if (receipt.kind !== "waiting") return;
        env.beginWork(branch);
        held.set(request, { epoch, branches: (held.get(request)?.branches ?? 0) + 1, item: branch });
        if (!receipt.opened) return;
        env.schedule(ticks(join2.timeoutMs), () => {
          const missing = gate.expire(request, epoch);
          if (missing) this.reject("Join timed out", `Missing branches: ${missing.join(", ")}`, branch);
          releaseHeld(request, epoch);
        }, "timeout");
      });
      resume();
    };
  }
  // ---- Reply ----
  mountCall() {
    const call2 = connectorCall(this.connector);
    const senders = /* @__PURE__ */ new Map();
    const holder = this.env.memberAt(call2.callee.endpoint);
    for (const { request, returning } of call2.callers) {
      senders.set(request.endpoint, { holder, depart: (departure) => this.sendCall(call2.callee, request.endpoint, returning, call2.response.endpoint, departure) });
    }
    senders.set(call2.response.endpoint, { holder: this.reference, depart: ({ item, resume }) => {
      this.matchCallReply(call2.response.endpoint, item);
      resume();
    } });
    return senders;
  }
  sendCall(callee, source, returning, response, { item, resume, caller }) {
    const { env } = this;
    const reply = this.pipeline.reply;
    const request = env.derive(item, this.reference);
    const ticket = {
      connector: this.reference,
      caller: caller(),
      returning,
      response,
      continueCaller: reply.callerWaits ? resume : () => {
      },
      replyStarted: false,
      settled: false
    };
    request.call = ticket;
    env.record("Connector request", callee.endpoint, `Called from ${source}`, request);
    env.schedule(ticks(reply.timeoutMs), () => this.failCall(ticket, "Connector timeout", "No matching reply reached the caller before the deadline", request), "timeout");
    env.transfer(source, callee.endpoint, request, this.pipeline.transfer.delayMs, () => {
      if (ticket.settled) return;
      this.count(request, env.admit(callee.endpoint, request, (status) => {
        if (status !== "completed" && !ticket.replyStarted) {
          env.transmit(callee.endpoint, source, request, () => this.failCall(ticket, "Connector call failed", `The callee invocation was ${status}`, request, status), true);
        }
      }));
    }, { messageKind: "call", blocking: reply.callerWaits });
    if (!reply.callerWaits) resume();
  }
  /** The call ends in failure: a waiting caller stops; a continuing caller simply never gets a continuation. */
  failCall(ticket, event, reason, item, calleeStatus) {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!ticket.caller.alive()) return;
    if (calleeStatus) this.env.record(event, this.reference, reason, item, calleeStatus);
    else this.reject(event, reason, item);
    if (this.pipeline.reply.callerWaits) ticket.caller.fail(`${event} on ${this.reference}: ${reason}`);
  }
  matchCallReply(source, item) {
    const ticket = item.call;
    if (!ticket || ticket.connector !== this.reference || ticket.response !== source || ticket.settled || ticket.replyStarted) {
      this.env.record("Connector reply ignored", this.reference, "This event has no outstanding matching invocation", this.env.derive(item, this.reference));
      return;
    }
    ticket.replyStarted = true;
    const target = ticket.returning.endpoint;
    const reply = this.env.derive(item, this.reference);
    reply.call = ticket.caller.item.call;
    this.env.transfer(
      source,
      target,
      reply,
      this.pipeline.reply.replyDelayMs,
      () => this.returnCall(ticket, source, target, reply),
      { messageKind: false }
    );
  }
  /** The matched reply is a continuation of its caller: no waiting-capacity check, ahead of the caller's queued arrivals. */
  returnCall(ticket, source, address, item) {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!ticket.caller.alive()) {
      this.env.record("Connector reply lost", address, "The originating caller is no longer available", item, "aborted");
      return;
    }
    this.env.record("Connector return", address, "Reply matched the originating call", item);
    this.env.noteHandOff("return", source, address, item);
    this.count(item, true);
    this.env.admit(address, item, void 0, true);
    ticket.continueCaller();
  }
};
function mountConnector(connector2, env, counts) {
  return new MountedConnector(connector2, env, counts).mount();
}

// js/architecture-studio/component-lifecycle.ts
var TIMELINE_INTERVAL_BUDGET = 400;
var TIMELINE_MARK_BUDGET = 400;
var AvailabilityMeasurements = class {
  uptime = new Samples();
  repair = new Samples();
  parts = { "failed": new Samples(), "host-down": new Samples(), "starting": new Samples() };
  failures = 0;
  openOutages = 0;
  unnecessaryRestarts = 0;
  lostServing = 0;
  summary(sampling) {
    return {
      uptime: this.uptime.interval(sampling, probabilityBounds),
      failures: this.failures,
      repair: this.repair.durations(),
      detect: this.parts.failed.durations(),
      hostWait: this.parts["host-down"].durations(),
      startup: this.parts.starting.durations(),
      openOutages: this.openOutages,
      unnecessaryRestarts: this.unnecessaryRestarts,
      lostServingMs: milliseconds2(this.lostServing)
    };
  }
};
var PoolServing = class {
  constructor(serving, window, anyServing) {
    this.window = window;
    this.anyServing = anyServing;
    this.servingMembers = serving;
  }
  servingMembers;
  since = 0;
  servingInWindow = 0;
  memberChanged(time, serving) {
    if (serving) {
      if (this.servingMembers === 0) this.since = time;
      this.servingMembers += 1;
      return;
    }
    this.servingMembers -= 1;
    if (this.servingMembers === 0) this.servingInWindow += this.window.overlap(this.since, time);
  }
  /** Close the run at the horizon; call after no member changes any more. */
  finish(horizon) {
    if (this.servingMembers > 0) this.servingInWindow += this.window.overlap(this.since, horizon);
    const { start, end } = this.window;
    this.anyServing.add(this.servingInWindow / (end - start));
  }
};
var ComponentLifecycle = class {
  /** `pool`: the pool of copies this component belongs to, when a tactic replicated it. `standby`: a warm spare, off duty from the start. */
  constructor(measured2, window, { timeline, pool, standby = false }) {
    this.measured = measured2;
    this.window = window;
    this.intervals = timeline ? [] : null;
    this.pool = pool;
    if (standby) {
      this.duty = "off";
      this.phase = "standby";
      this.shown = "standby";
    }
  }
  phase = "serving";
  /**
   * A member of a pool with a warm spare is on duty or off duty. Off duty it stands by whenever it would start or
   * serve: a spare pays its startup time when it takes over, not when it comes back.
   */
  duty = "on";
  /** When the component last stopped serving; null while it serves or before it ever served. */
  servingEndedAt = null;
  /** Changes with every phase change, so an event scheduled for an earlier phase can tell that it is stale. */
  epoch = 0;
  hostUp = true;
  shown = "serving";
  shownSince = 0;
  servingInWindow = 0;
  outage = null;
  lostServing = null;
  intervals;
  lastState = null;
  omitted = 0;
  pool;
  get standingBy() {
    return this.phase === "standby";
  }
  /** A member standing by goes on duty: it starts and serves after its startup time, at once with startup time 0. */
  takeOver(time, startup) {
    this.duty = "on";
    this.leaveShown(time);
    this.enter(startup === 0 ? "serving" : "starting", time);
  }
  /** A member goes off duty: one that serves or starts stands by at once; one that is down stands by when it returns. */
  standBy(time) {
    this.duty = "off";
    if (this.phase !== "serving" && this.phase !== "starting") return;
    this.leaveShown(time);
    this.enter("standby", time);
  }
  get serving() {
    return this.phase === "serving";
  }
  /** When the component crashed, while it is failed on an up host; otherwise null. */
  get crashedAt() {
    return this.phase === "failed" && this.hostUp && this.outage ? this.outage.since : null;
  }
  /** A serving component crashes. */
  crash(time) {
    this.leaveShown(time);
    this.beginOutage(time);
    this.enter("failed", time);
  }
  hostFailed(time) {
    this.leaveShown(time);
    if (this.lostServing) this.endLostServing(time);
    if (!this.outage && this.phase !== "standby") this.beginOutage(time);
    this.hostUp = false;
    this.enter("failed", time);
  }
  /** Every component of a repaired host starts; with startup time 0 it serves at once. */
  hostRepaired(time, startup) {
    this.leaveShown(time);
    this.hostUp = true;
    this.enter(startup === 0 ? "serving" : "starting", time);
  }
  /** A restart starts a failed component, and aborts and starts a serving one. With startup time 0 it serves at once. */
  restart(time, startup) {
    if (!this.hostUp || this.phase === "starting" || this.phase === "standby") return "ignored";
    const outcome2 = this.serving ? "unnecessary" : "restarted";
    this.leaveShown(time);
    if (outcome2 === "unnecessary") {
      const counted = this.window.contains(time);
      if (counted) this.measured.unnecessaryRestarts += 1;
      this.lostServing = { since: time, counted };
    }
    this.enter(startup === 0 ? "serving" : "starting", time);
    return outcome2;
  }
  /** A starting component has finished its startup. */
  started(time) {
    this.leaveShown(time);
    this.enter("serving", time);
  }
  /** Close the run at the horizon: the uptime sample, open outages, and the last timeline interval. */
  finish(horizon) {
    this.leaveShown(horizon);
    const { start, end } = this.window;
    this.measured.uptime.add(this.servingInWindow / (end - start));
    if (this.outage?.counted) this.measured.openOutages += 1;
    if (this.lostServing) this.endLostServing(horizon);
  }
  /** The first run's intervals, contiguous from 0 to the horizon once `finish` ran; null in later runs. */
  timeline() {
    return this.intervals && { intervals: this.intervals, omitted: this.omitted };
  }
  /** Account for the time spent in the state shown since the last change. */
  leaveShown(time) {
    const { shown, shownSince } = this;
    if (shown === "serving") this.servingInWindow += this.window.overlap(shownSince, time);
    else if (this.outage && shown !== "standby") this.outage.parts[shown] += time - shownSince;
    this.appendInterval(shown, shownSince, time);
    this.shownSince = time;
  }
  enter(requested, time) {
    const phase2 = this.duty === "off" && (requested === "serving" || requested === "starting") ? "standby" : requested;
    const wasServing = this.shown === "serving";
    this.phase = phase2;
    this.epoch += 1;
    this.shown = this.hostUp ? phase2 : "host-down";
    if (wasServing !== (this.shown === "serving")) this.pool?.memberChanged(time, !wasServing);
    if (wasServing && this.shown !== "serving") this.servingEndedAt = time;
    if (this.shown === "serving") this.servingEndedAt = null;
    if (phase2 !== "serving" && phase2 !== "standby") return;
    if (this.outage) this.endOutage(time);
    if (this.lostServing) this.endLostServing(time);
  }
  beginOutage(time) {
    const counted = this.window.contains(time);
    if (counted) this.measured.failures += 1;
    this.outage = { since: time, counted, parts: { "failed": 0, "host-down": 0, "starting": 0 } };
  }
  endOutage(time) {
    const { since, counted, parts } = this.outage;
    this.outage = null;
    if (!counted) return;
    this.measured.repair.add(milliseconds2(time - since));
    for (const state of Object.keys(parts)) this.measured.parts[state].add(milliseconds2(parts[state]));
  }
  endLostServing(time) {
    const { since, counted } = this.lostServing;
    this.lostServing = null;
    if (counted) this.measured.lostServing += time - since;
  }
  /** Keep the first intervals of the run within the budget, merging an interval into an equal predecessor. */
  appendInterval(state, from, to) {
    if (!this.intervals || from === to) return;
    if (state === this.lastState) {
      if (this.omitted === 0) this.intervals.at(-1).toMs = milliseconds2(to);
      return;
    }
    this.lastState = state;
    if (this.intervals.length < TIMELINE_INTERVAL_BUDGET) this.intervals.push({ state, fromMs: milliseconds2(from), toMs: milliseconds2(to) });
    else this.omitted += 1;
  }
};
function availabilityTimeline(horizonMs, rows2, decisions = { marks: [], omitted: 0 }) {
  return {
    horizonMs,
    rows: rows2.map(({ id: id3, role: role3, intervals }) => ({ id: id3, role: role3, intervals })),
    marks: decisions.marks,
    omitted: rows2.reduce((sum, row4) => sum + row4.omitted, decisions.omitted)
  };
}

// js/architecture-studio/watchdog-runtime.ts
function watchPlans(connectors, typeOf) {
  return connectors.flatMap((connector2) => {
    if (!isMonitoringKind(connector2.kind)) return [];
    const { watchdog: sides, watched } = expandedMonitoringSides(connector2);
    const watchdog = sides[0]?.endpoint.split(".")[0];
    const watch2 = watchdog === void 0 ? void 0 : typeOf(watchdog)?.watch;
    if (!watch2) return [];
    const port2 = (phase2) => sides.find((binding2) => (binding2.phase ?? "request") === phase2).endpoint;
    let [delayMs, replyDelayMs] = [0, 0];
    for (const element of connector2.elements) {
      if (element.element === "transfer") delayMs = element.delayMs;
      if (element.element === "reply") replyDelayMs = element.replyDelayMs;
    }
    return [{
      watchdog,
      watch: watch2,
      delayMs,
      replyDelayMs,
      watched: [...watched].map(([component2, bindings]) => {
        if (connector2.kind === "heartbeat") return { component: component2, heartbeat: { from: bindings[0].endpoint, to: port2("request") } };
        const endpoint = (phase2) => bindings.find((binding2) => binding2.phase === phase2).endpoint;
        return { component: component2, ping: { from: port2("request"), to: endpoint("request"), echo: endpoint("reply"), back: port2("reply") } };
      })
    }];
  });
}
var WatchMeasurements = class {
  constructor(watchdog, component2, method, expected) {
    this.watchdog = watchdog;
    this.component = component2;
    this.method = method;
    this.expected = expected;
  }
  checksSent = 0;
  checksAnswered = 0;
  checksMissed = 0;
  detected = 0;
  detection = new Samples();
  wrongSuspicions = 0;
  wrongSuspicion = 0;
  unnecessaryRestarts = 0;
  undetectedAtEnd = 0;
  summary() {
    return {
      watchdog: this.watchdog,
      component: this.component,
      method: this.method,
      checksSent: this.checksSent,
      checksAnswered: this.checksAnswered,
      checksMissed: this.checksMissed,
      detected: this.detected,
      detection: this.detection.durations(),
      wrongSuspicions: this.wrongSuspicions,
      wrongSuspicionMs: milliseconds2(this.wrongSuspicion),
      unnecessaryRestarts: this.unnecessaryRestarts,
      undetectedAtEnd: this.undetectedAtEnd,
      expected: { ...this.expected }
    };
  }
};
var WatchdogMeasurements = class {
  constructor(id3) {
    this.id = id3;
  }
  messages = new Samples();
  bytes = new Samples();
  /** Per link direction: the link id and the sum over runs of the share of the window its serialization took. */
  links = /* @__PURE__ */ new Map();
  watches = /* @__PURE__ */ new Map();
  runs = 0;
  watchOf(plan, component2, expected) {
    const watch2 = this.watches.get(component2) ?? new WatchMeasurements(plan.watchdog, component2, plan.watch.method, expected);
    this.watches.set(component2, watch2);
    return watch2;
  }
  summary(sampling) {
    let busiestLink = null;
    for (const { id: id3, shares } of this.links.values()) {
      const share = shares / this.runs;
      if (!busiestLink || share > busiestLink.share) busiestLink = { id: id3, share };
    }
    return {
      id: this.id,
      messagesPerSecond: this.messages.interval(sampling, { minimum: 0 }),
      bytesPerSecond: this.bytes.interval(sampling, { minimum: 0 }),
      busiestLink,
      watches: Array.from(this.watches.values(), (watch2) => watch2.summary())
    };
  }
};
function watchdogMeasurements(plans, expectations) {
  const measurements = /* @__PURE__ */ new Map();
  for (const plan of plans) {
    const watchdog = measurements.get(plan.watchdog) ?? new WatchdogMeasurements(plan.watchdog);
    measurements.set(plan.watchdog, watchdog);
    for (const { component: component2 } of plan.watched) {
      const expectation = expectations.find((entry) => entry.watchdog === plan.watchdog && entry.component === component2);
      watchdog.watchOf(plan, component2, { minMs: expectation?.minMs ?? 0, maxMs: expectation?.maxMs ?? 0 });
    }
  }
  return measurements;
}
var MarkLog = class {
  marks = [];
  omitted = 0;
  add(mark) {
    if (this.marks.length < TIMELINE_MARK_BUDGET) this.marks.push(mark);
    else this.omitted += 1;
  }
};
var SentPing = class {
  constructor(sentAt, watch2, period, counted) {
    this.sentAt = sentAt;
    this.watch = watch2;
    this.period = period;
    this.counted = counted;
  }
  /** The component emitted the echo. */
  answered = false;
  /** The echo reached the watchdog. */
  echoed = false;
  judged = false;
};
var WatchRun = class {
  constructor(watchdog, legs, measured2) {
    this.watchdog = watchdog;
    this.legs = legs;
    this.measured = measured2;
  }
  suspicion = null;
  /** Ping/echo: no ping before this instant, the end of the grace period after a restart. */
  graceUntil = 0;
  /** Heartbeat: when the timer runs out, and the token of the one alarm that may expire it. */
  deadline = 0;
  alarm = 0;
  alarmAt = null;
  /** The crash this watch already detected, so that a crash counts once however often it is suspected. */
  detectedCrash = null;
};
var WatchdogRun = class {
  constructor(plan, measured2) {
    this.plan = plan;
    this.measured = measured2;
    this.watches = plan.watched.map((legs) => new WatchRun(this, legs, measured2.watches.get(legs.component)));
  }
  period = null;
  messages = 0;
  bytes = 0;
  busy = /* @__PURE__ */ new Map();
  watches;
};
var WatchdogRuntime = class {
  constructor(plans, measurements, env, marks) {
    this.env = env;
    this.marks = marks;
    this.watchdogs = plans.map((plan) => new WatchdogRun(plan, measurements.get(plan.watchdog)));
    for (const watchdog of this.watchdogs) {
      this.byWatchdog.set(watchdog.plan.watchdog, [...this.byWatchdog.get(watchdog.plan.watchdog) ?? [], watchdog]);
      for (const watch2 of watchdog.watches) {
        const { component: component2, ping } = watch2.legs;
        if (ping) this.echoes.set(ping.echo, watch2);
        else this.routines.set(component2, [...this.routines.get(component2) ?? [], { watch: watch2, period: null }]);
      }
    }
  }
  watchdogs;
  /** By instance id; one watchdog with several monitoring connectors has a run for each. */
  byWatchdog = /* @__PURE__ */ new Map();
  routines = /* @__PURE__ */ new Map();
  echoes = /* @__PURE__ */ new Map();
  /** The watched outputs that emit echoes, with their watchdog and component; the simulator hands each echo to `echoed`. */
  echoOutputs() {
    return new Map(Array.from(this.echoes, ([output, watch2]) => [output, { watchdog: watch2.watchdog.plan.watchdog, component: watch2.legs.component }]));
  }
  /** A component began serving: a watchdog starts trusting everything, and a Heartbeat routine sends at once. */
  began(instance) {
    for (const watchdog of this.byWatchdog.get(instance) ?? []) this.watchdogBegan(watchdog);
    for (const routine of this.routines.get(instance) ?? []) {
      const period = {};
      routine.period = period;
      this.env.schedule(0, "round", () => this.beat(routine, period));
    }
  }
  /**
   * A warm spare took over: every watchdog that watches it waits its startup time and one timeout before a missed
   * check counts, as after a restart.
   */
  tookOver(instance) {
    const now = this.env.now();
    const startup = this.env.startupOf(instance);
    for (const watchdog of this.watchdogs) {
      if (!watchdog.period) continue;
      for (const watch2 of watchdog.watches.filter((entry) => entry.legs.component === instance)) {
        if (watch2.legs.ping) watch2.graceUntil = now + startup;
        else this.setTimer(watchdog, watch2, now + startup + ticks(watchdog.plan.watch.timeoutMs));
      }
    }
  }
  /** A component stopped serving: a watchdog forgets what it knew, and a Heartbeat routine falls silent. */
  stopped(instance) {
    for (const watchdog of this.byWatchdog.get(instance) ?? []) {
      watchdog.period = null;
      for (const watch2 of watchdog.watches) this.endSuspicion(watch2, this.env.now());
    }
    for (const routine of this.routines.get(instance) ?? []) routine.period = null;
  }
  /**
   * A watched component emitted an echo for `ping`; it returns over the connector's reply delay. Returns whether this
   * was the first echo of a ping to this output, which is a ping answered.
   */
  echoed(output, ping) {
    const watch2 = this.echoes.get(output);
    if (!watch2 || !(ping instanceof SentPing) || ping.watch !== watch2 || ping.answered) return false;
    ping.answered = true;
    const { watchdog } = watch2;
    const { echo, back } = watch2.legs.ping;
    this.send(watchdog, echo, back, watchdog.plan.replyDelayMs, () => {
      if (watchdog.period === ping.period && !ping.judged) ping.echoed = true;
    });
    return true;
  }
  /** Close the run at the horizon: open suspicions, crashes no watch detected, and the watchdogs' rates. */
  finish(horizon, windowLength) {
    const seconds = milliseconds2(windowLength) / 1e3;
    for (const watchdog of this.watchdogs) {
      const { measured: measured2 } = watchdog;
      for (const watch2 of watchdog.watches) {
        this.endSuspicion(watch2, horizon);
        const condition = this.env.condition(watch2.legs.component);
        if (condition.state === "crashed" && condition.since !== watch2.detectedCrash && this.env.inWindow(condition.since)) {
          watch2.measured.undetectedAtEnd += 1;
        }
      }
      measured2.runs += 1;
      measured2.messages.add(watchdog.messages / seconds);
      measured2.bytes.add(watchdog.bytes / seconds);
      for (const [direction2, { id: id3, busy }] of watchdog.busy) {
        const link2 = measured2.links.get(direction2) ?? { id: id3, shares: 0 };
        link2.shares += busy / windowLength;
        measured2.links.set(direction2, link2);
      }
    }
  }
  watchdogBegan(watchdog) {
    const period = {};
    watchdog.period = period;
    const { method, timeoutMs } = watchdog.plan.watch;
    for (const watch2 of watchdog.watches) {
      watch2.graceUntil = 0;
      watch2.alarmAt = null;
      if (method === "heartbeat") this.setTimer(watchdog, watch2, this.env.now() + ticks(timeoutMs));
    }
    if (method === "ping-echo") this.env.schedule(0, "round", () => this.round(watchdog, period));
  }
  /** A monitoring message on the watchdog's connector, counted toward its cost when sent inside the window. */
  send(watchdog, source, target, delayMs, arrive) {
    const counted = this.env.inWindow(this.env.now());
    const bytes = this.env.carry(source, target, delayMs, arrive, (id3, direction2, busy) => {
      const link2 = watchdog.busy.get(direction2) ?? { id: id3, busy: 0 };
      link2.busy += busy;
      watchdog.busy.set(direction2, link2);
    });
    if (!counted) return;
    watchdog.messages += 1;
    watchdog.bytes += bytes;
  }
  // ---- Ping/echo ----
  /** A round pings every watched component outside its grace period; the next round follows one interval later. */
  round(watchdog, period) {
    if (watchdog.period !== period) return;
    const now = this.env.now();
    const { intervalMs, timeoutMs } = watchdog.plan.watch;
    for (const watch2 of watchdog.watches) {
      if (now < watch2.graceUntil || this.env.condition(watch2.legs.component).state === "standing-by") continue;
      const counted = this.env.inWindow(now);
      const ping = new SentPing(now, watch2, period, counted);
      if (counted) watch2.measured.checksSent += 1;
      const { from, to } = watch2.legs.ping;
      this.send(watchdog, from, to, watchdog.plan.delayMs, () => this.env.offerPing(to, ping));
      this.env.schedule(ticks(timeoutMs), "judgment", () => this.judge(watchdog, ping));
    }
    this.env.schedule(ticks(intervalMs), "round", () => this.round(watchdog, period));
  }
  /** Each ping is judged once, at its timeout: an echo that arrived by now passes the check, else the check is missed. */
  judge(watchdog, ping) {
    if (watchdog.period !== ping.period) return;
    ping.judged = true;
    const { watch: watch2 } = ping;
    if (ping.echoed) {
      if (ping.counted) watch2.measured.checksAnswered += 1;
      this.endSuspicion(watch2, this.env.now());
      return;
    }
    if (ping.counted) watch2.measured.checksMissed += 1;
    const restarted = this.suspect(watchdog, watch2);
    if (restarted) watch2.graceUntil = this.env.now() + this.env.startupOf(watch2.legs.component);
  }
  // ---- Heartbeat ----
  /** The routine sends one heartbeat now and the next one interval later, while its component serves. */
  beat(routine, period) {
    if (routine.period !== period) return;
    const { watch: watch2 } = routine;
    const { watchdog } = watch2;
    const sentAt = this.env.now();
    const counted = this.env.inWindow(sentAt);
    if (counted) watch2.measured.checksSent += 1;
    const { from, to } = watch2.legs.heartbeat;
    this.send(watchdog, from, to, watchdog.plan.delayMs, () => this.heartbeatArrived(watchdog, watch2, counted));
    this.env.schedule(ticks(watchdog.plan.watch.intervalMs), "round", () => this.beat(routine, period));
  }
  /** A heartbeat taken in by a serving watchdog sets the component's timer to the timeout and trusts it. */
  heartbeatArrived(watchdog, watch2, counted) {
    if (!watchdog.period) return;
    if (counted) watch2.measured.checksAnswered += 1;
    this.endSuspicion(watch2, this.env.now());
    this.setTimer(watchdog, watch2, this.env.now() + ticks(watchdog.plan.watch.timeoutMs));
  }
  /** Move the timer. One alarm is pending at a time; it re-arms itself when the deadline moved past it. */
  setTimer(watchdog, watch2, deadline) {
    watch2.deadline = deadline;
    if (watch2.alarmAt !== null && watch2.alarmAt <= deadline) return;
    this.arm(watchdog, watch2, deadline);
  }
  arm(watchdog, watch2, at) {
    const token = ++watch2.alarm;
    const period = watchdog.period;
    watch2.alarmAt = at;
    this.env.schedule(at - this.env.now(), "judgment", () => {
      if (watch2.alarm !== token || watchdog.period !== period) return;
      watch2.alarmAt = null;
      if (watch2.deadline > this.env.now()) this.arm(watchdog, watch2, watch2.deadline);
      else this.expire(watchdog, watch2);
    });
  }
  /** The timer ran out: a missed check. A restart allows the startup time before the timeout counts again. */
  expire(watchdog, watch2) {
    if (this.env.condition(watch2.legs.component).state === "standing-by") {
      this.setTimer(watchdog, watch2, this.env.now() + ticks(watchdog.plan.watch.timeoutMs));
      return;
    }
    if (this.env.inWindow(this.env.now())) watch2.measured.checksMissed += 1;
    const restarted = this.suspect(watchdog, watch2);
    const startup = restarted ? this.env.startupOf(watch2.legs.component) : 0;
    this.setTimer(watchdog, watch2, this.env.now() + startup + ticks(watchdog.plan.watch.timeoutMs));
  }
  // ---- Suspicion ----
  /**
   * A missed check: a new suspicion, a detection when it meets a crash not yet detected, and a restart unless the
   * watchdog reports only. Returns whether the watchdog restarted (or tried to restart) the component.
   */
  suspect(watchdog, watch2) {
    const now = this.env.now();
    const { component: component2 } = watch2.legs;
    const condition = this.env.condition(component2);
    const counted = this.env.inWindow(now);
    this.endSuspicion(watch2, now);
    watch2.suspicion = { since: now, wrong: condition.state === "serving", counted };
    if (condition.state === "serving" && counted) watch2.measured.wrongSuspicions += 1;
    if (condition.state === "crashed" && condition.since !== watch2.detectedCrash) {
      watch2.detectedCrash = condition.since;
      if (this.env.inWindow(condition.since)) {
        watch2.measured.detected += 1;
        watch2.measured.detection.add(milliseconds2(now - condition.since));
      }
    }
    this.env.suspected(component2, watchdog.plan.watchdog);
    const restart = watchdog.plan.watch.onFailure === "restart";
    const outcome2 = restart ? this.env.restart(component2) : "ignored";
    if (outcome2 === "unnecessary" && counted) watch2.measured.unnecessaryRestarts += 1;
    const kinds = { restarted: "restart", unnecessary: "unnecessary-restart", ignored: "suspect" };
    this.marks?.add({ timeMs: milliseconds2(now), watchdog: watchdog.plan.watchdog, component: component2, kind: kinds[outcome2] });
    return restart;
  }
  /** The suspicion ends at `time`: a wrong one adds its duration. */
  endSuspicion(watch2, time) {
    const { suspicion } = watch2;
    if (!suspicion) return;
    watch2.suspicion = null;
    if (suspicion.wrong && suspicion.counted) watch2.measured.wrongSuspicion += time - suspicion.since;
  }
};

// js/architecture-studio/scenario-checks.mjs
var scenarioMetrics = {
  manual: { label: "Manual verification" },
  "on-time": { label: "Requests on time", unit: "%", minimum: true, milestone: true },
  "mean-latency": { label: "Mean response time", unit: "ms", milestone: true },
  "p95-latency": { label: "95th percentile response time", unit: "ms", milestone: true },
  throughput: { label: "Throughput", unit: "requests/s", minimum: true },
  readiness: { label: "Service readiness", unit: "%", minimum: true },
  recovery: { label: "Mean time to repair", unit: "ms" },
  energy: { label: "All hosts\u2019 energy in the observation window", unit: "J" }
};
function scenarioTarget(scenario) {
  const { metric, threshold, deadlineMs } = scenario;
  const spec = scenarioMetrics[metric];
  if (!spec?.unit || threshold == null) return scenario.measure;
  const deadline = metric === "on-time" && deadlineMs != null ? " within " + deadlineMs + " ms" : "";
  return spec.label + " " + (spec.minimum ? "\u2265 " : "\u2264 ") + threshold + " " + spec.unit + deadline;
}
function scenarioBinding(model, scenario) {
  const workload2 = model.workloads.find((item) => item.id === scenario.workload);
  const milestone = workload2?.observations?.find((item) => item.id === scenario.milestone);
  const output = scenario.milestone ? milestone?.output : workload2?.completion;
  return { workload: workload2, input: workload2?.target, output, milestone };
}
function extraDeadline(workload2, scenario) {
  if (scenario.metric !== "on-time" || scenario.workload !== workload2.id || !scenario.deadlineMs) return;
  const milestone = workload2.observations?.find((item) => item.id === scenario.milestone);
  if (scenario.milestone && !milestone) return;
  if (scenario.deadlineMs === (milestone?.deadlineMs ?? workload2.deadlineMs)) return;
  return {
    ...milestone ?? (workload2.completionEvent !== void 0 && { event: workload2.completionEvent }),
    id: "@" + (scenario.milestone ?? "") + ":" + scenario.deadlineMs,
    output: milestone?.output ?? workload2.completion,
    deadlineMs: scenario.deadlineMs
  };
}
function scenarioDeadlines(workload2, scenarios = []) {
  const unique = /* @__PURE__ */ new Map();
  for (const scenario of scenarios) {
    const extra = extraDeadline(workload2, scenario);
    if (extra) unique.set(extra.id, extra);
  }
  return [...unique.values()];
}
function observed(model, scenario, workload2, run, simulated) {
  const extra = extraDeadline(workload2, scenario);
  const point2 = extra ? run.scenarioDeadlines?.find((item) => item.id === extra.id) : scenario.milestone ? run.observations?.find((item) => item.id === scenario.milestone) : run;
  const durations = point2?.latency;
  const completions = (durations?.n ?? 0) + " observed responses";
  switch (scenario.metric) {
    case "on-time":
      if (!point2?.eligible) return { detail: "No eligible requests had a full deadline window." };
      return { estimate: point2.deadlineProbability, detail: point2.onTime + " of " + point2.eligible + " eligible requests on time" };
    case "mean-latency":
      return { value: durations?.meanMs, detail: completions };
    case "p95-latency":
      return { value: durations?.p95Ms, detail: completions };
    case "throughput":
      return { estimate: run.throughputPerSecond, detail: "Completions in the observation window" };
    case "readiness":
      if (![...model.hosts, ...model.instances].some((item) => item.mttfMs != null) && !run.firstFailures && !run.repairs) {
        return { detail: "Configure host or component failures to test readiness under faults." };
      }
      return { estimate: run.availability, detail: "Fraction of run time the service path was ready" };
    case "recovery":
      return { value: run.mttrMs, detail: run.repairs ? run.repairs + " completed repairs" : "No completed repairs in this run." };
    case "energy":
      return { estimate: simulated.observedWindowEnergyJ, detail: "Total across all hosts and workloads in the observation window" };
  }
}
function checkScenario(model, scenario, result) {
  const spec = scenarioMetrics[scenario.metric];
  if (!spec?.unit) return { status: "Manual verification", detail: scenario.measure };
  const { workload: workload2, input, output } = scenarioBinding(model, scenario);
  if (!input || !output || scenario.milestone && !spec.milestone) {
    return {
      status: "Needs mapping",
      field: input ? "milestone" : "workload",
      detail: !input ? "Choose a stimulus workload with an artifact input." : "Choose a compatible response output."
    };
  }
  if (scenario.threshold == null || scenario.metric === "on-time" && !scenario.deadlineMs) {
    return {
      status: "Needs target",
      field: scenario.threshold == null ? "threshold" : "deadlineMs",
      detail: "Enter a target and, for on-time requests, a deadline."
    };
  }
  if (!result) return { status: "Ready to run", detail: "Run the simulation to measure this scenario." };
  const run = result.simulated.workloads.find((item) => item.id === workload2.id);
  const evidence = run && observed(model, scenario, workload2, run, result.simulated);
  const value = evidence?.value ?? evidence?.estimate?.mean;
  if (!Number.isFinite(value) || !run.arrivals) {
    return { status: "Insufficient evidence", detail: !run?.arrivals ? "No arrivals in the observation window." : evidence.detail };
  }
  const scale = spec.unit === "%" ? 100 : 1;
  const actual = value * scale;
  const met = spec.minimum ? actual >= scenario.threshold : actual <= scenario.threshold;
  const { low, high } = evidence.estimate ?? {};
  const interval = Number.isFinite(low) && Number.isFinite(high) && low !== high ? [low * scale, high * scale] : void 0;
  return { status: met ? "Met" : "Missed", actual, unit: spec.unit, interval, detail: evidence.detail };
}
function scenarioChecks(model, result) {
  return (model.review?.scenarios ?? []).map((scenario) => ({
    id: scenario.id,
    target: scenarioTarget(scenario),
    ...checkScenario(model, scenario, result)
  }));
}

// js/architecture-studio/completion-gaps.ts
var CompletionGaps = class {
  longest = null;
  /** One run's completion times inside the window, in any order. */
  addRun(times) {
    const sorted = [...times].sort((first2, second) => first2 - second);
    for (let index = 1; index < sorted.length; index += 1) {
      const gap = sorted[index] - sorted[index - 1];
      if (!this.longest || gap > this.longest.gap) this.longest = { gap, from: sorted[index - 1] };
    }
  }
  summary() {
    return this.longest && { ms: milliseconds2(this.longest.gap), fromMs: milliseconds2(this.longest.from) };
  }
};

// js/architecture-studio/observation-measurements.ts
var histogramBins = 8;
var tally = () => ({ eligible: 0, onTime: 0, late: 0, duplicates: 0, earlyObservations: 0 });
var ObservationMeasurements = class {
  constructor(definition, workloadDeadline) {
    this.definition = definition;
    this.deadline = definition.deadlineMs ?? workloadDeadline;
  }
  deadline;
  latency = new Samples({ quantiles: true });
  proportion = new ReplicationRatio();
  count = tally();
  offered = 0;
  applicable = 0;
  gaps = new CompletionGaps();
  addRun(offered, count, times = []) {
    this.offered += offered;
    this.gaps.addRun(times);
    if (!count) return;
    this.applicable += offered;
    for (const key of Object.keys(this.count)) this.count[key] += count[key];
    this.proportion.add(count.onTime, count.eligible);
  }
  summary(sampling) {
    const { id: id3, output, requestClasses, event } = this.definition;
    const { eligible, onTime, late, earlyObservations } = this.count;
    return {
      id: id3,
      output,
      deadlineMs: this.deadline,
      ...requestClasses !== void 0 && { requestClasses: [...requestClasses] },
      ...event !== void 0 && { event },
      offered: this.offered,
      applicable: this.applicable,
      ...this.count,
      observed: onTime + late + earlyObservations,
      missing: eligible - onTime - late,
      censored: this.applicable - eligible - earlyObservations,
      deadlineProbability: this.proportion.interval(sampling, probabilityBounds),
      latency: this.latency.durations(),
      latencyDistribution: this.latency.histogram(histogramBins),
      longestGap: this.gaps.summary()
    };
  }
};
var ObservationRun = class {
  /** Times are simulation ticks. `order` decides whether an emission is of a milestone's event type. */
  constructor(measures, requestClass, horizon, order, inWindow = () => true) {
    this.measures = measures;
    this.horizon = horizon;
    this.order = order;
    this.inWindow = inWindow;
    for (const measure2 of measures) {
      const { requestClasses, output } = measure2.definition;
      if (requestClasses !== void 0 && (requestClass === void 0 || !requestClasses.includes(requestClass))) continue;
      const count = tally();
      this.active.set(measure2, count);
      const watched = this.outputs.get(output) ?? [];
      watched.push({ measure: measure2, count });
      this.outputs.set(output, watched);
    }
  }
  active = /* @__PURE__ */ new Map();
  outputs = /* @__PURE__ */ new Map();
  /** Each milestone's first observations inside the observation window. */
  times = /* @__PURE__ */ new Map();
  offered = 0;
  offer(time) {
    this.offered += 1;
    for (const [measure2, count] of this.active) {
      if (time + ticks(measure2.deadline) <= this.horizon) count.eligible += 1;
    }
  }
  /** An emission of type `event` at `output`, observed by each milestone there whose event type it is. */
  observe(output, request, time, event) {
    const watched = this.outputs.get(output);
    if (!watched) return void 0;
    const seen = request.observedMilestones ??= /* @__PURE__ */ new Set();
    const matching = watched.filter(({ measure: measure2 }) => measure2.definition.event === void 0 || this.order.isA(event, measure2.definition.event));
    return matching.map(({ measure: measure2, count }) => {
      const { id: id3 } = measure2.definition;
      const duplicate = seen.has(id3);
      if (duplicate) count.duplicates += 1;
      else {
        seen.add(id3);
        if (this.inWindow(time)) this.times.set(measure2, [...this.times.get(measure2) ?? [], time]);
        const deadline = request.arrival + ticks(measure2.deadline);
        if (deadline > this.horizon) count.earlyObservations += 1;
        else if (time <= deadline) count.onTime += 1;
        else count.late += 1;
        measure2.latency.add(milliseconds2(time - request.arrival));
      }
      return { id: id3, duplicate };
    });
  }
  finish() {
    for (const measure2 of this.measures) measure2.addRun(this.offered, this.active.get(measure2), this.times.get(measure2));
  }
};

// js/architecture-studio/execution-sequences.ts
var maxReplications = 8;
var maxSamples = 128;
var maxMessages = 64;
var ExecutionRecorder = class {
  sequences;
  arrivalsPerWorkload;
  constructor(model, origins) {
    this.arrivalsPerWorkload = Math.min(8, Math.max(
      1,
      Math.floor(maxSamples / (model.workloads.length * Math.min(model.experiment.replications, maxReplications)))
    ));
    this.sequences = {
      samples: [],
      truncated: false,
      participants: Object.fromEntries(model.instances.map(({ id: id3, type, host: host2 }) => [id3, { type, host: host2, reference: origins?.[id3]?.reference ?? id3 }]))
    };
  }
  start(workloadId, request, replication, ordinal, startedAtMs) {
    if (replication > maxReplications || ordinal > this.arrivalsPerWorkload || this.sequences.samples.length >= maxSamples) {
      this.sequences.truncated = true;
      return;
    }
    const sample2 = { workloadId, request, replication, startedAtMs, messages: [], truncated: false };
    this.sequences.samples.push(sample2);
    return sample2;
  }
  result() {
    return this.sequences;
  }
};
function appendExecutionMessage(sample2, message) {
  if (sample2.messages.length < maxMessages) sample2.messages.push(message);
  else sample2.truncated = true;
}

// js/architecture-studio/lane-scheduling.ts
var first = (flag) => flag ? 0 : 1;
function compareWaiting(policy2, a, b) {
  return first(a.continuation) - first(b.continuation) || first(a.system) - first(b.system) || (policy2 === "priority" ? b.priority - a.priority : a.deadline - b.deadline) || a.order - b.order;
}
function offeredIndex(policy2, queue2) {
  if (policy2 === "arrival") return 0;
  let best = 0;
  for (let index = 1; index < queue2.length; index += 1) {
    if (compareWaiting(policy2, queue2[index], queue2[best]) < 0) best = index;
  }
  return best;
}

// js/architecture-studio/standby-pool.ts
var SpareMeasurements = class {
  takeovers = 0;
  missed = 0;
  /** From the replaced member's last moment of serving to the spare's first, per completed takeover. */
  gap = new Samples({ quantiles: true });
  summary() {
    return { takeovers: this.takeovers, gap: this.gap.durations(), missed: this.missed };
  }
};
var StandbyPool = class {
  constructor(members2, measured2, inWindow) {
    this.members = members2;
    this.measured = measured2;
    this.inWindow = inWindow;
  }
  /** The takeovers under way, by the member that took over: since when the pool had no serving replacement. */
  pending = /* @__PURE__ */ new Map();
  /** Per member, the outage for which a missed takeover was already counted. */
  missedFor = /* @__PURE__ */ new Map();
  has(id3) {
    return this.members.some((member) => member.definition.id === id3);
  }
  /**
   * A watchdog suspects member `id`. If it is on duty, the first member standing by on an up host takes over and its
   * id is returned; with none, the pool counts one missed takeover for this outage and returns null.
   */
  suspected(id3, now) {
    const member = this.members.find((candidate) => candidate.definition.id === id3);
    if (!member || member.lifecycle.duty === "off") return null;
    const spare = this.members.find((candidate) => candidate !== member && candidate.lifecycle.standingBy && candidate.host.up);
    const { lifecycle } = member;
    if (!spare) {
      const outage2 = lifecycle.servingEndedAt === null ? `serving:${lifecycle.epoch}` : `down:${lifecycle.servingEndedAt}`;
      if (this.missedFor.get(id3) !== outage2) {
        this.missedFor.set(id3, outage2);
        if (this.inWindow(now)) this.measured.missed += 1;
      }
      return null;
    }
    const counted = this.inWindow(now);
    if (counted) this.measured.takeovers += 1;
    this.pending.set(spare.definition.id, { since: lifecycle.servingEndedAt ?? now, counted });
    return spare.definition.id;
  }
  /** Member `id` began serving; if it took over, the takeover is complete and its gap is measured. */
  served(id3, now) {
    const takeover = this.pending.get(id3);
    if (!takeover) return;
    this.pending.delete(id3);
    if (takeover.counted) this.measured.gap.add(milliseconds2(now - takeover.since));
  }
};

// js/architecture-studio/queue-depth.ts
var DEPTH_BUCKETS = 50;
var DepthRecorder = class {
  constructor(start, end) {
    this.start = start;
    this.end = end;
    this.bucket = (end - start) / DEPTH_BUCKETS;
  }
  places = /* @__PURE__ */ new Map();
  bucket;
  /**
   * A waiting place: `depth()` reads how many items wait in it, `losses()` how many it has lost so far. A place
   * registered again under the same id (a connector with a buffer per receiver) adds its capacity, depth and losses.
   */
  place(id3, kind2, capacity, depth, losses) {
    const known = this.places.get(id3);
    if (known) {
      const [before, lostBefore] = [known.depth, known.losses];
      known.capacity += capacity;
      known.depth = () => before() + depth();
      known.losses = () => lostBefore() + losses();
      return;
    }
    this.places.set(id3, {
      id: id3,
      kind: kind2,
      capacity,
      depth,
      losses,
      seenLosses: 0,
      firstLoss: null,
      maxDepth: 0,
      maxAt: this.start,
      series: new Array(DEPTH_BUCKETS).fill(-1),
      ends: new Array(DEPTH_BUCKETS).fill(-1)
    });
  }
  /** Read every place at `now`, after an event. */
  sample(now) {
    if (now < this.start || now > this.end) return;
    const index = Math.min(DEPTH_BUCKETS - 1, Math.floor((now - this.start) / this.bucket));
    for (const place of this.places.values()) {
      const depth = place.depth();
      if (depth > place.maxDepth) {
        place.maxDepth = depth;
        place.maxAt = now;
      }
      if (depth > place.series[index]) place.series[index] = depth;
      place.ends[index] = depth;
      const losses = place.losses();
      if (losses > place.seenLosses) {
        place.seenLosses = losses;
        if (place.firstLoss === null) place.firstLoss = now;
      }
    }
  }
  result() {
    return {
      fromMs: milliseconds2(this.start),
      bucketMs: milliseconds2(this.bucket),
      places: Array.from(this.places.values(), (place) => {
        let carry = 0;
        const series = place.series.map((value, index) => {
          const shown = Math.max(carry, value);
          if (place.ends[index] >= 0) carry = place.ends[index];
          return shown;
        });
        return {
          id: place.id,
          kind: place.kind,
          capacity: place.capacity,
          maxDepth: place.maxDepth,
          maxAtMs: milliseconds2(place.maxAt),
          firstLossMs: place.firstLoss === null ? null : milliseconds2(place.firstLoss),
          series
        };
      })
    };
  }
};

// js/architecture-studio/flow-recorder.ts
var FLOW_DEFAULT_MAX_ITEMS = 3e3;
var FlowRecorder = class {
  constructor(request) {
    this.request = request;
    this.window = request.windowMs;
    this.most = request.maxItems ?? FLOW_DEFAULT_MAX_ITEMS;
  }
  items = [];
  services = [];
  window;
  most;
  truncated = false;
  room() {
    if (this.items.length + this.services.length < this.most) return true;
    this.truncated = true;
    return false;
  }
  /** A hand-off sent on `connection` at `sent`. */
  item(connection, sent) {
    const sentMs = milliseconds2(sent);
    if (sentMs < this.window && this.room()) this.items.push({ connection, sentMs });
  }
  /** An item admitted at `instance` at `admitted`, served from `started` to `ended`. */
  service(instance, admitted, started, ended) {
    const admittedMs = milliseconds2(admitted);
    if (admittedMs < this.window && this.room()) {
      this.services.push({ instance, admittedMs, startMs: milliseconds2(started), endMs: milliseconds2(ended) });
    }
  }
  result() {
    return { windowMs: this.window, items: this.items, services: this.services, truncated: this.truncated };
  }
};

// js/architecture-studio/simulator.ts
var MAX_EVENTS = 5e5;
var MAX_TRACE_ENTRIES = 300;
function randomOrigin(instance) {
  return instance.streamId ?? instance.id;
}
function canCrash(instance) {
  return typeof instance.mttfMs === "number";
}
var connectorProtocols = Object.freeze({
  queue: Object.freeze({ recipients: "all", release: "emission" }),
  call: Object.freeze({ recipients: "one", release: "terminal" }),
  dispatch: Object.freeze({ recipients: "policy", release: "emission" })
});
function exponential(meanMs, random2) {
  return ticks(-Math.log1p(-random2()) * meanMs);
}
function compileGuard(handler2) {
  const alternatives2 = handler2.outcomes.filter((outcome2) => outcome2.probability > 0);
  return {
    state: handler2.state,
    requestClass: handler2.requestClass,
    event: handler2.event,
    alternatives: alternatives2,
    totalWeight: alternatives2.reduce((sum, outcome2) => sum + outcome2.probability, 0)
  };
}
function compile(model) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  const order = EventTypeOrder.of(model);
  const inputs = /* @__PURE__ */ new Map();
  const connections = /* @__PURE__ */ new Map();
  for (const instance of model.instances) {
    const rules = /* @__PURE__ */ new Map();
    for (const handler2 of types.get(instance.type).handlers) rules.set(handler2.input, [...rules.get(handler2.input) ?? [], compileGuard(handler2)]);
    for (const [port2, guards] of rules) {
      inputs.set(`${instance.id}.${port2}`, {
        instanceId: instance.id,
        choose: ruleChooser(guards, order),
        typed: guards.some((guard) => guard.event !== void 0)
      });
    }
  }
  for (const connection of model.connections) {
    const outgoing = connections.get(connection.from) ?? [];
    outgoing.push(connection);
    connections.set(connection.from, outgoing);
  }
  return { types, inputs, connections, order };
}
var ObservationWindow = class {
  constructor(start, end) {
    this.start = start;
    this.end = end;
  }
  contains(time) {
    return this.start <= time && time < this.end;
  }
  overlap(from, to) {
    return Math.max(0, Math.min(this.end, to) - Math.max(this.start, from));
  }
  /** Events per second of window. */
  rate(events) {
    return events * 1e3 / milliseconds2(this.end - this.start);
  }
};
var HostRuntime = class {
  constructor(definition, random2, window) {
    this.definition = definition;
    this.random = random2;
    this.window = window;
  }
  /** Whether the host is up: its random failure process is up and no outage at a set time holds it down. */
  up = true;
  /** The state of the random failure process, which keeps running and drawing during an outage at a set time. */
  randomUp = true;
  /** Inside an outage at a set time. */
  plannedDown = false;
  /** A lane choice is scheduled for the end of this tick's deliveries (scheduling by priority or deadline). */
  choicePending = false;
  busy = 0;
  energyJ = 0;
  observedWindowEnergyJ = 0;
  upTime = 0;
  availableLaneTime = 0;
  busyLaneTime = 0;
  /** Time in the observation window while the host was up: the interval utilization and occupancy are sampled over. */
  observedUpTime = 0;
  lastTime = 0;
  instances = [];
  advanceTo(time) {
    const interval = time - this.lastTime;
    const { idleW, activeW, downW } = this.definition;
    const watts2 = this.up ? idleW + activeW * this.busy : downW;
    const observedTime = this.window.overlap(this.lastTime, time);
    this.energyJ += watts2 * (milliseconds2(interval) / 1e3);
    this.observedWindowEnergyJ += watts2 * (milliseconds2(observedTime) / 1e3);
    if (this.up) {
      this.upTime += interval;
      this.observedUpTime += observedTime;
      this.availableLaneTime += this.definition.slots * observedTime;
      this.busyLaneTime += this.busy * observedTime;
    }
    this.lastTime = time;
  }
};
var InstanceRuntime = class {
  constructor(definition, component2, host2, random2, lifecycle, crashRandom) {
    this.definition = definition;
    this.component = component2;
    this.host = host2;
    this.random = random2;
    this.lifecycle = lifecycle;
    this.crashRandom = crashRandom;
    this.state = component2.initialState;
    this.startup = ticks(definition.startupMs ?? 0);
    host2.instances.push(this);
  }
  active = null;
  queue = [];
  /** Arrivals refused because every waiting place was taken. */
  refusedFull = 0;
  state;
  /** Time in the observation window while this instance held a job. */
  occupiedWindowTime = 0;
  /** The part of `occupiedWindowTime` spent on system work: answering pings. */
  monitoringWindowTime = 0;
  /** Time from a start until the component serves. */
  startup;
  /** Whether it admits and processes inputs: its host is up and it is neither failed nor starting. */
  get serving() {
    return this.host.up && this.lifecycle.serving;
  }
  occupy(job, time) {
    this.active = job;
    job.startedAt = time;
  }
  vacate(time) {
    if (this.active) {
      const held = this.host.window.overlap(this.active.startedAt, time);
      this.occupiedWindowTime += held;
      if (isSystemWork(this.active.invocation.packet)) this.monitoringWindowTime += held;
    }
    this.active = null;
  }
  /** A continuation resumes this instance's suspended work, so it goes ahead of queued arrivals in reply order. */
  enqueue(job) {
    if (!job.continuation) {
      this.queue.push(job);
      return;
    }
    const position = this.queue.findIndex((queued) => !queued.continuation);
    this.queue.splice(position < 0 ? this.queue.length : position, 0, job);
  }
  /**
   * Whether an arrival finds room: a waiting place, or, with no job running and a lane free, the one job about to start.
   * A host that chooses its next job at the end of the tick holds that job in the queue until then, so it counts here.
   */
  canAccept() {
    if (!this.serving) return false;
    const canStart = !this.active && this.host.busy < this.host.definition.slots;
    return this.queue.length < this.definition.queue + (canStart ? 1 : 0);
  }
};
function admissionRefusal(instance) {
  if (!instance.host.up) return ["hostDown", "The host is unavailable"];
  if (!instance.lifecycle.serving) return ["componentDown", "The component has failed or is starting"];
  return ["queueFull", "The waiting queue is full"];
}
function observeTarget(binding2, time) {
  const { target } = binding2;
  return {
    measuredAt: time,
    eligible: target.serving,
    queueLength: target.queue.length,
    admissible: target.canAccept(),
    load: target.queue.length + Number(target.active !== null)
  };
}
var ControllerRuntime = class {
  constructor(definition, owner2, bindings, random2) {
    this.definition = definition;
    this.owner = owner2;
    this.bindings = bindings;
    this.random = random2;
    this.policy = createRoutingRuntime(definition.definition);
  }
  policy;
  reports = /* @__PURE__ */ new Map();
  reset() {
    this.policy.reset();
    this.reports.clear();
  }
  sample(time) {
    return new Map(this.bindings.map((binding2) => [binding2.link.to, observeTarget(binding2, time)]));
  }
  applyReport(endpoint, report) {
    if ((this.reports.get(endpoint)?.measuredAt ?? -Infinity) <= report.measuredAt) this.reports.set(endpoint, report);
  }
  targets(time, explain) {
    const { telemetry: telemetry2, weights } = this.definition;
    return this.bindings.map((binding2) => {
      const id3 = binding2.link.to;
      const weight2 = weights[id3] ?? 1;
      if (binding2.target.lifecycle.standingBy) {
        return { id: id3, eligible: false, queueLength: null, weight: weight2, ...explain && { observation: { kind: "standing-by" } } };
      }
      if (telemetry2.kind === "blind") {
        return { id: id3, eligible: true, queueLength: null, weight: weight2, ...explain && { observation: { kind: "blind" } } };
      }
      const report = telemetry2.kind === "live" ? observeTarget(binding2, time) : this.reports.get(id3);
      const expired = report && telemetry2.maxAgeMs !== void 0 && time > report.measuredAt + ticks(telemetry2.maxAgeMs);
      const observation2 = (() => {
        if (!explain) return void 0;
        if (!report) return { kind: "unavailable" };
        return {
          kind: expired ? "expired" : telemetry2.kind,
          measuredAtMs: milliseconds2(report.measuredAt),
          ageMs: milliseconds2(time - report.measuredAt)
        };
      })();
      const known = !expired && report;
      const target = { id: id3, eligible: Boolean(known && known.eligible), queueLength: known ? known.queueLength : null, weight: weight2 };
      return { ...target, ...known && { admissible: known.admissible, load: known.load }, ...observation2 && { observation: observation2 } };
    });
  }
};
function emptyCounts() {
  return {
    arrivals: 0,
    observed: 0,
    eligible: 0,
    onTime: 0,
    duplicates: 0,
    rejected: 0,
    lost: 0,
    pending: 0,
    successful: 0,
    successfulEligible: 0,
    successfulOnTime: 0
  };
}
var Readiness = class {
  constructor(initiallyReady) {
    this.initiallyReady = initiallyReady;
    this.ready = initiallyReady;
  }
  ready;
  upTime = 0;
  firstLoss = null;
  outageStart = null;
  lastTime = 0;
  change(ready, time, repairs) {
    if (ready === this.ready) return;
    if (this.ready) {
      this.upTime += time - this.lastTime;
      this.firstLoss ??= time;
      this.outageStart = time;
    } else if (this.outageStart !== null) {
      repairs.add(milliseconds2(time - this.outageStart));
      this.outageStart = null;
    }
    this.ready = ready;
    this.lastTime = time;
  }
  availableFraction(horizon) {
    const upTime = this.upTime + (this.ready ? horizon - this.lastTime : 0);
    return upTime / horizon;
  }
};
function crashesBefore(instance, horizonMs) {
  return (instance.crashes ?? []).filter((crash2) => crash2.atMs < horizonMs);
}
function outagesBefore(host2, horizonMs) {
  return (host2.outages ?? []).filter((outage2) => outage2.atMs < horizonMs);
}
function isSystemWork(packet) {
  return packet.workload === void 0;
}
var AssertionMeasurements = class {
  constructor(definition) {
    this.definition = definition;
  }
  observed = 0;
  passed = 0;
  failed = 0;
  censored = 0;
  evaluate(packet, count, horizon) {
    const { withinMs } = this.definition;
    const supported = withinMs === void 0 || packet.arrival + ticks(withinMs) <= horizon;
    const passes = supported ? count === this.definition.count : null;
    if (packet.cohort) {
      this.observed += count;
      if (!supported) this.censored += 1;
      else if (passes) this.passed += 1;
      else this.failed += 1;
    }
    return passes;
  }
  summary() {
    return {
      output: this.definition.output,
      count: this.definition.count,
      withinMs: this.definition.withinMs ?? null,
      observed: this.observed,
      evaluated: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      censored: this.censored
    };
  }
};
function markSuccessful(packet, window) {
  if (packet.matchedAt === null) return;
  const workload2 = packet.workload;
  if (window.contains(packet.matchedAt)) {
    workload2.completionsInWindow += 1;
    workload2.completionTimes.push(packet.matchedAt);
  }
  if (!packet.cohort) return;
  workload2.counts.successful += 1;
  if (packet.eligible && packet.matchedAt <= packet.deadline) workload2.counts.successfulOnTime += 1;
}
var EventTypeMeasurements = class {
  counts = { arrivals: 0, observed: 0, lost: 0, pending: 0, eligible: 0, onTime: 0 };
  latency = new Samples({ quantiles: true });
  deadlineProbability = new ReplicationRatio();
  /** The run's requests of this type that arrived inside the observation window. */
  addRun(packets) {
    const run = { arrivals: 0, observed: 0, lost: 0, pending: 0, eligible: 0, onTime: 0 };
    for (const packet of packets) {
      run.arrivals += 1;
      if (packet.eligible) run.eligible += 1;
      if (packet.matchedAt === null) {
        if (packet.work > 0) run.pending += 1;
        else run.lost += 1;
        continue;
      }
      run.observed += 1;
      if (packet.eligible && packet.matchedAt <= packet.deadline) run.onTime += 1;
      this.latency.add(milliseconds2(packet.matchedAt - packet.arrival));
    }
    for (const key of Object.keys(run)) this.counts[key] += run[key];
    this.deadlineProbability.add(run.onTime, run.eligible);
  }
  summary(event, sampling) {
    return {
      event,
      ...this.counts,
      deadlineProbability: this.deadlineProbability.interval(sampling, probabilityBounds),
      latency: this.latency.durations()
    };
  }
};
var WorkloadMeasurements = class {
  counts = emptyCounts();
  latency = new Samples({ quantiles: true });
  /** Mean latency of each run that completed a request arriving inside the window, one sample per such run. */
  meanLatency = new Samples();
  deadlineProbability = new ReplicationRatio();
  successfulDeadlineProbability = new ReplicationRatio();
  completionRateFraction = new ReplicationRatio();
  throughput = new Samples();
  gaps = new CompletionGaps();
  offered = new Samples();
  availability = new Samples();
  missionReliability = new Samples();
  firstFailure = new Samples();
  repair = new Samples();
  firstFailures = 0;
  censoredFirstFailures = 0;
  censoredRepairs = 0;
  assertions;
  observations;
  /** Measures by arriving type, in mix order, for a mix of two or more types. */
  byEvent;
  /** With a completion type: requests that ended without completing, by the first excluded type they emitted there. */
  excludedCompletions;
  authoredCount;
  constructor(workload2, review) {
    if (workload2.mix && workload2.mix.length > 1) {
      this.byEvent = new Map(workload2.mix.map(({ event }) => [event, new EventTypeMeasurements()]));
    }
    if (workload2.completionEvent !== void 0) this.excludedCompletions = /* @__PURE__ */ new Map();
    this.assertions = (workload2.assertions ?? []).map((assertion2) => new AssertionMeasurements(assertion2));
    const milestones = workload2.observations ?? [];
    this.authoredCount = milestones.length;
    this.observations = [...milestones, ...scenarioDeadlines(workload2, review?.scenarios)].map((observation2) => new ObservationMeasurements(observation2, workload2.deadlineMs));
  }
  addRun(workload2, horizon, window) {
    const { counts, readiness } = workload2;
    counts.pending = workload2.cohortPackets.filter((packet) => packet.matchedAt === null && packet.work > 0).length;
    this.addRequestsByEvent(workload2.cohortPackets);
    workload2.observations?.finish();
    for (const packet of workload2.pendingAssertions) {
      const outcomes = this.assertions.map((metric, index) => metric.evaluate(packet, packet.assertionMatches[index], horizon));
      if (packet.cohort && packet.sequence) {
        const failures = outcomes.flatMap((outcome2, index) => outcome2 === false ? [{ index, observed: packet.assertionMatches[index] }] : []);
        if (failures.length) packet.sequence.failedAssertions = failures;
      }
      if (packet.eligible && outcomes.every((outcome2) => outcome2 !== null)) counts.successfulEligible += 1;
      if (outcomes.every((outcome2) => outcome2 === true)) markSuccessful(packet, window);
    }
    for (const key of Object.keys(this.counts)) {
      this.counts[key] += counts[key];
    }
    this.deadlineProbability.add(counts.onTime, counts.eligible);
    this.successfulDeadlineProbability.add(counts.successfulOnTime, counts.successfulEligible);
    this.completionRateFraction.add(workload2.completionsInWindow, counts.arrivals);
    this.offered.add(window.rate(counts.arrivals));
    this.throughput.add(window.rate(workload2.completionsInWindow));
    this.gaps.addRun(workload2.completionTimes);
    const { meanMs } = workload2.latency.durations();
    if (meanMs !== null) this.meanLatency.add(meanMs);
    this.availability.add(readiness.availableFraction(horizon));
    if (readiness.outageStart !== null) this.censoredRepairs += 1;
    if (!readiness.initiallyReady) return;
    this.firstFailure.add(milliseconds2(readiness.firstLoss ?? horizon));
    this.missionReliability.add(Number(readiness.firstLoss === null));
    if (readiness.firstLoss === null) this.censoredFirstFailures += 1;
    else this.firstFailures += 1;
  }
  addRequestsByEvent(packets) {
    for (const [event, measures] of this.byEvent ?? []) measures.addRun(packets.filter((packet) => packet.event === event));
    if (!this.excludedCompletions) return;
    for (const { matchedAt, work, excludedEvent } of packets) {
      if (matchedAt !== null || work > 0 || excludedEvent === void 0) continue;
      this.excludedCompletions.set(excludedEvent, (this.excludedCompletions.get(excludedEvent) ?? 0) + 1);
    }
  }
  excludedSummary() {
    return Array.from(this.excludedCompletions ?? [], ([event, requests]) => ({ event, requests })).sort((first2, second) => second.requests - first2.requests || (first2.event < second.event ? -1 : 1));
  }
  summary(id3, sampling) {
    const { arrivals, observed: observed2, eligible } = this.counts;
    const excludedCompletions = this.excludedSummary();
    const { n: repairs, mean: mttrMs } = this.repair.interval(sampling);
    const meanLatency = this.meanLatency.interval(sampling, { minimum: 0 });
    return {
      id: id3,
      ...this.counts,
      unobserved: arrivals - observed2,
      rightCensored: arrivals - eligible,
      latency: this.latency.durations(),
      deadlineProbability: this.deadlineProbability.interval(sampling, probabilityBounds),
      successfulDeadlineProbability: this.successfulDeadlineProbability.interval(sampling, probabilityBounds),
      completionRateFraction: this.completionRateFraction.interval(sampling, { minimum: 0 }),
      offeredPerSecond: this.offered.interval(sampling),
      throughputPerSecond: this.throughput.interval(sampling),
      longestGap: this.gaps.summary(),
      availability: this.availability.interval(sampling, probabilityBounds),
      mttfMs: this.firstFailure.interval(sampling),
      missionReliability: this.missionReliability.interval(sampling, probabilityBounds),
      firstFailures: this.firstFailures,
      censoredFirstFailures: this.censoredFirstFailures,
      mttrMs,
      repairs,
      censoredRepairs: this.censoredRepairs,
      assertions: this.assertions.map((assertion2) => assertion2.summary()),
      ...meanLatency.n > 0 && { meanLatency },
      ...this.authoredCount > 0 && { observations: this.observations.slice(0, this.authoredCount).map((item) => item.summary(sampling)) },
      ...this.observations.length > this.authoredCount && {
        scenarioDeadlines: this.observations.slice(this.authoredCount).map((item) => item.summary(sampling))
      },
      ...this.byEvent && { byEvent: Array.from(this.byEvent, ([event, measures]) => measures.summary(event, sampling)) },
      ...excludedCompletions.length > 0 && { excludedCompletions }
    };
  }
};
var InstanceMeasurements = class {
  /**
   * `reportsAvailability`: the instance or its host can fail, or a watchdog watches it, so its summary includes `availability`.
   * `answersPings`: a ping/echo watchdog watches it, so its runs sample `monitoringShare`.
   */
  constructor(reportsAvailability, answersPings) {
    this.reportsAvailability = reportsAvailability;
    this.answersPings = answersPings;
  }
  execution = new Samples({ quantiles: true });
  waiting = new Samples({ quantiles: true });
  occupied = new Samples({ quantiles: true });
  blocked = new Samples({ quantiles: true });
  blockedBy = /* @__PURE__ */ new Map();
  occupancy = new Samples();
  waitingAtEnd = new Samples();
  admitted = 0;
  aborted = 0;
  rejectedBy = { queueFull: 0, hostDown: 0, noHandler: 0, componentDown: 0 };
  availability = new AvailabilityMeasurements();
  /** Pings whose handler completed, counted when the ping was sent inside the window. */
  pingsAnswered = 0;
  /** Share of the observed up time spent answering pings, one sample per run. */
  monitoringShare = new Samples();
  /** A finished job: occupied is service start to finish, and the part that was not processing was blocked. */
  addFinished(job, occupied) {
    this.occupied.add(milliseconds2(occupied));
    this.blocked.add(milliseconds2(occupied - job.execution));
    for (const [cause, held] of job.blockedBy ?? []) {
      const samples = this.blockedBy.get(cause) ?? new Samples();
      samples.add(milliseconds2(held));
      this.blockedBy.set(cause, samples);
    }
  }
  summary(id3, sampling) {
    const { queueFull, hostDown, noHandler, componentDown } = this.rejectedBy;
    const blockedBy = Array.from(this.blockedBy, ([cause, samples]) => {
      const { n, meanMs } = samples.durations();
      return { id: cause, n, meanMs };
    }).sort((first2, second) => second.n * second.meanMs - first2.n * first2.meanMs || (first2.id < second.id ? -1 : 1));
    return {
      id: id3,
      admitted: this.admitted,
      execution: this.execution.durations(),
      waiting: this.waiting.durations(),
      occupied: this.occupied.durations(),
      blocked: this.blocked.durations(),
      blockedBy,
      occupancy: this.occupancy.interval(sampling, probabilityBounds),
      waitingAtEnd: this.waitingAtEnd.interval(sampling),
      rejected: queueFull + hostDown + noHandler + componentDown,
      rejectedBy: { ...this.rejectedBy },
      aborted: this.aborted,
      ...this.reportsAvailability && { availability: this.availability.summary(sampling) },
      ...this.pingsAnswered > 0 && {
        monitoring: { pingsAnswered: this.pingsAnswered, share: this.monitoringShare.interval(sampling, probabilityBounds) }
      }
    };
  }
};
function replicaGroups(instances, origins) {
  const originalOf = (id3) => {
    const source = origins?.[id3]?.generated?.sourceId;
    return source === void 0 ? id3 : originalOf(source);
  };
  const groups = /* @__PURE__ */ new Map();
  for (const { id: id3 } of instances) {
    const original = originalOf(id3);
    groups.set(original, [...groups.get(original) ?? [], id3]);
  }
  return [...groups.values()].filter((members2) => members2.length > 1);
}
var PoolMeasurements = class {
  constructor(members2, standby) {
    this.members = members2;
    this.standby = standby;
    this.spares = members2.some((member) => standby.has(member)) ? new SpareMeasurements() : null;
  }
  anyServing = new Samples();
  /** Present when a member is a warm spare. */
  spares;
  summary(sampling) {
    return {
      members: [...this.members],
      anyServing: this.anyServing.interval(sampling, probabilityBounds),
      ...this.spares && { spares: this.spares.summary() }
    };
  }
};
var Measurements = class {
  energy = new Samples();
  observedWindowEnergy = new Samples();
  hosts;
  instances;
  connectors;
  workloads;
  watchdogs;
  pools;
  rejectedDispatches = 0;
  stochastic = false;
  constructor(model, namedConnectors, plans, origins) {
    this.hosts = new Map(model.hosts.map((host2) => [host2.id, {
      energy: new Samples(),
      windowEnergy: new Samples(),
      availability: new Samples(),
      utilization: new Samples(),
      reordered: 0,
      scheduling: host2.scheduling
    }]));
    const failingHosts = new Set(model.hosts.flatMap((host2) => host2.mttfMs === null && outagesBefore(host2, model.experiment.horizonMs).length === 0 ? [] : [host2.id]));
    const watched = plans.flatMap((plan) => plan.watched);
    const pinged = new Set(watched.flatMap((legs) => legs.ping ? [legs.component] : []));
    const restarted = new Set(watched.map((legs) => legs.component));
    this.instances = new Map(model.instances.map((instance) => [
      instance.id,
      new InstanceMeasurements(canCrash(instance) || crashesBefore(instance, model.experiment.horizonMs).length > 0 || failingHosts.has(instance.host) || restarted.has(instance.id), pinged.has(instance.id))
    ]));
    this.watchdogs = watchdogMeasurements(plans, plans.length ? monitoringExpectations(model, namedConnectors) : []);
    const standbyMembers = new Set(model.instances.flatMap((instance) => instance.standby ? [instance.id] : []));
    this.pools = replicaGroups(model.instances, origins).filter((members2) => members2.some((id3) => this.instances.get(id3).reportsAvailability)).map((members2) => new PoolMeasurements(members2, standbyMembers));
    this.connectors = new Map(namedConnectors.map((connector2) => [
      connector2.reference,
      new ConnectorMeasurements(connector2.elements)
    ]));
    this.workloads = new Map(model.workloads.map((workload2) => [workload2.id, new WorkloadMeasurements(workload2, model.review)]));
  }
  addRun(hosts, workloads2, horizon, window) {
    let energy = 0;
    let windowEnergy = 0;
    for (const host2 of hosts) {
      host2.advanceTo(horizon);
      const counters = this.hosts.get(host2.definition.id);
      counters.energy.add(host2.energyJ);
      counters.windowEnergy.add(host2.observedWindowEnergyJ);
      counters.availability.add(host2.upTime / horizon);
      if (host2.availableLaneTime > 0) counters.utilization.add(host2.busyLaneTime / host2.availableLaneTime);
      for (const instance of host2.instances) {
        instance.vacate(horizon);
        instance.lifecycle.finish(horizon);
        const measured2 = this.instances.get(instance.definition.id);
        measured2.waitingAtEnd.add(instance.queue.length);
        if (host2.observedUpTime > 0) measured2.occupancy.add(instance.occupiedWindowTime / host2.observedUpTime);
        if (host2.observedUpTime > 0 && measured2.answersPings) measured2.monitoringShare.add(instance.monitoringWindowTime / host2.observedUpTime);
      }
      energy += host2.energyJ;
      windowEnergy += host2.observedWindowEnergyJ;
    }
    this.energy.add(energy);
    this.observedWindowEnergy.add(windowEnergy);
    for (const workload2 of workloads2) this.workloads.get(workload2.definition.id).addRun(workload2, horizon, window);
  }
  summary() {
    const sampling = { stochastic: this.stochastic };
    return {
      sampling: this.stochastic ? "stochastic" : "deterministic",
      energyJ: this.energy.interval(sampling),
      observedWindowEnergyJ: this.observedWindowEnergy.interval(sampling),
      rejectedDispatches: this.rejectedDispatches,
      hosts: Array.from(this.hosts, ([id3, metrics]) => ({
        id: id3,
        energyJ: metrics.energy.interval(sampling),
        observedWindowEnergyJ: metrics.windowEnergy.interval(sampling),
        availability: metrics.availability.interval(sampling, probabilityBounds),
        utilization: metrics.utilization.interval(sampling, probabilityBounds),
        ...metrics.scheduling !== void 0 && metrics.scheduling !== "arrival" && {
          scheduling: metrics.scheduling,
          reordered: metrics.reordered
        }
      })),
      instances: Array.from(this.instances, ([id3, metrics]) => metrics.summary(id3, sampling)),
      connectors: Array.from(this.connectors, ([id3, metrics]) => metrics.summary(id3)),
      workloads: Array.from(this.workloads, ([id3, metrics]) => metrics.summary(id3, sampling)),
      ...this.watchdogs.size > 0 && { watchdogs: Array.from(this.watchdogs.values(), (watchdog) => watchdog.summary(sampling)) },
      ...this.pools.length > 0 && { pools: this.pools.map((pool) => pool.summary(sampling)) }
    };
  }
};
var SimulationRun = class {
  constructor(model, topology, options) {
    this.topology = topology;
    this.options = options;
    const { seed, horizonMs, observationStartMs, observationEndMs } = model.experiment;
    const randomFor = (identity) => {
      const draw2 = randomStream(seed, options.replication, identity);
      return () => {
        options.measurements.stochastic = true;
        return draw2();
      };
    };
    this.horizon = ticks(horizonMs);
    this.window = new ObservationWindow(ticks(observationStartMs ?? 0), ticks(observationEndMs ?? horizonMs));
    this.links = model.networkLinks ?? model.siteLinks ?? [];
    this.transport = new NetworkTransport(
      options.network.specification,
      this.window,
      (time, callback) => this.schedule(time, 3 /* Delivery */, callback),
      (host2) => this.hosts.get(host2).up
    );
    for (const host2 of model.hosts) this.hosts.set(host2.id, new HostRuntime(host2, randomFor(`host:${host2.id}`), this.window));
    const poolOf = /* @__PURE__ */ new Map();
    for (const pool of options.measurements.pools) {
      const serving = new PoolServing(pool.members.filter((member) => !pool.standby.has(member)).length, this.window, pool.anyServing);
      this.pools.push(serving);
      for (const member of pool.members) poolOf.set(member, serving);
    }
    for (const instance of model.instances) {
      const component2 = this.topology.types.get(instance.type);
      const origin = randomOrigin(instance);
      const lifecycle = new ComponentLifecycle(
        options.measurements.instances.get(instance.id).availability,
        this.window,
        { timeline: options.replication === 0, pool: poolOf.get(instance.id), standby: instance.standby === true }
      );
      this.instances.set(instance.id, new InstanceRuntime(
        instance,
        component2,
        this.hosts.get(instance.host),
        randomFor(`instance:${origin}`),
        lifecycle,
        randomFor(`crash:${origin}`)
      ));
    }
    for (const pool of options.measurements.pools) {
      if (!pool.spares) continue;
      const standbyPool = new StandbyPool(pool.members.map((member) => this.instances.get(member)), pool.spares, (time) => this.window.contains(time));
      for (const member of pool.members) this.standbyPools.set(member, standbyPool);
    }
    for (const controller of options.controllers) {
      const links = this.topology.connections.get(controller.output);
      const bindings = links.map((link2) => ({ link: link2, target: this.targetInstance(link2.to) }));
      const owner2 = this.instances.get(controller.instance);
      const localPort = controller.output.slice(controller.instance.length + 1);
      const origin = randomOrigin(owner2.definition);
      this.controllers.set(controller.output, new ControllerRuntime(controller, owner2, bindings, randomFor(`route:${origin}.${localPort}`)));
    }
    const connectors = this.connectorEnvironment();
    for (const connector2 of options.namedConnectors) {
      if (isMonitoringKind(connector2.kind)) continue;
      const counts = options.measurements.connectors.get(connector2.reference);
      for (const [endpoint, sender] of mountConnector(connector2, connectors, counts)) this.departures.set(endpoint, sender);
    }
    if (options.depth) {
      for (const instance of this.instances.values()) {
        options.depth.place(
          instance.definition.id,
          "component",
          instance.definition.queue,
          () => instance.queue.length,
          () => instance.refusedFull
        );
      }
    }
    if (options.watchPlans.length > 0) {
      this.marks = options.replication === 0 ? new MarkLog() : null;
      this.watchdogs = new WatchdogRuntime(options.watchPlans, options.measurements.watchdogs, this.watchdogEnvironment(), this.marks);
      for (const [endpoint, owners] of this.watchdogs.echoOutputs()) this.departures.set(endpoint, this.echoDeparture(endpoint, owners));
    }
    this.workloads = model.workloads.map((definition) => {
      const { observations } = options.measurements.workloads.get(definition.id);
      return {
        definition,
        random: randomFor(`workload:${definition.id}`),
        counts: emptyCounts(),
        ...definition.mix && definition.mix.length > 1 && { mixRandom: randomFor(`workload-mix:${definition.id}`) },
        readiness: new Readiness(this.isReachable(definition)),
        injections: 0,
        completionsInWindow: 0,
        completionTimes: [],
        latency: new Samples(),
        pendingAssertions: [],
        cohortPackets: [],
        ...observations.length > 0 && {
          observations: new ObservationRun(observations, definition.requestClass, this.horizon, this.topology.order, (time) => this.window.contains(time))
        }
      };
    });
  }
  calendar = new EventQueue();
  hosts = /* @__PURE__ */ new Map();
  instances = /* @__PURE__ */ new Map();
  /** The pools of replicated components, whose members' life cycles report to them. */
  pools = [];
  /** The pool with a warm spare of each of its members. */
  standbyPools = /* @__PURE__ */ new Map();
  controllers = /* @__PURE__ */ new Map();
  departures = /* @__PURE__ */ new Map();
  /** Connectors waiting for room at a receiver, by the receiver's host. */
  receiverWatchers = /* @__PURE__ */ new Map();
  workloads;
  horizon;
  window;
  transport;
  /** The network's links, which may have outages at a set time: the device links, or else the site links. */
  links;
  /** The watchdogs and Heartbeat routines, when the design has a watchdog. */
  watchdogs = null;
  /** The first run's watchdog decisions for the timeline. */
  marks = null;
  /** The current simulation time in ticks. */
  now = 0;
  admitted = 0;
  invocationSequence = 0;
  /** Numbers the system work separately, so that workload invocations keep their identities. */
  systemSequence = 0;
  scheduledEvents = 0;
  trace = [];
  traceTruncated = false;
  run() {
    for (const host2 of this.hosts.values()) {
      this.scheduleHostTransition(host2);
      this.scheduleOutages(host2);
    }
    for (const link2 of this.links) {
      for (const { atMs, forMs } of link2.outages ?? []) {
        this.schedule(ticks(atMs), 0 /* HostState */, () => this.transport.setLinkUp(link2.id, false, this.now));
        this.schedule(ticks(atMs) + ticks(forMs), 0 /* HostState */, () => this.transport.setLinkUp(link2.id, true, this.now));
      }
    }
    for (const instance of this.instances.values()) {
      if (instance.serving) this.beginServing(instance);
      this.scheduleCrashes(instance);
    }
    for (const controller of this.controllers.values()) {
      if (controller.definition.telemetry.kind === "sampled") this.scheduleTelemetry(controller, 0);
    }
    for (const workload2 of this.workloads) this.scheduleArrival(workload2);
    for (let event = this.calendar.next(); event; event = this.calendar.next()) {
      this.now = event.time;
      event.run();
      this.options.depth?.sample(this.now);
    }
    this.watchdogs?.finish(this.horizon, this.window.end - this.window.start);
    for (const pool of this.pools) pool.finish(this.horizon);
    this.options.measurements.addRun(this.hosts.values(), this.workloads, this.horizon, this.window);
  }
  networkSamples() {
    return this.transport.samples();
  }
  /** The first run's availability timeline, once `run` finished: a row per component that can fail and per watchdog. */
  availabilityTimeline() {
    const rows2 = Array.from(this.instances.values()).flatMap((instance) => {
      const role3 = instance.component.watch ? "watchdog" : "component";
      const reports = this.options.measurements.instances.get(instance.definition.id).reportsAvailability;
      const timeline = instance.lifecycle.timeline();
      return timeline && (reports || role3 === "watchdog") ? [{ id: instance.definition.id, role: role3, ...timeline }] : [];
    });
    if (rows2.length === 0) return void 0;
    const horizonMs = milliseconds2(this.horizon);
    const outages = Array.from(this.hosts.values()).flatMap(({ definition }) => outagesBefore(definition, horizonMs).map(({ atMs, forMs }) => ({ host: definition.id, fromMs: atMs, toMs: Math.min(atMs + forMs, horizonMs) })));
    const crashes = Array.from(this.instances.values()).flatMap(({ definition }) => crashesBefore(definition, horizonMs).map(({ atMs, forMs }) => ({ component: definition.id, fromMs: atMs, toMs: Math.min(atMs + forMs, horizonMs) })));
    return {
      ...availabilityTimeline(horizonMs, rows2, this.marks ?? void 0),
      ...outages.length > 0 && { outages },
      ...crashes.length > 0 && { crashes }
    };
  }
  /** The links' outages at a set time that begin before the horizon. */
  linkOutages() {
    const horizonMs = milliseconds2(this.horizon);
    return this.links.flatMap((link2) => (link2.outages ?? []).filter((outage2) => outage2.atMs < horizonMs).map(({ atMs, forMs }) => ({ link: link2.id, fromMs: atMs, toMs: Math.min(atMs + forMs, horizonMs) })));
  }
  /**
   * A platform restart of a component occurrence, effective at once. It starts a failed component and aborts and starts
   * a serving one (an unnecessary restart); it does nothing to one that is starting or whose host is down.
   */
  restartInstance(id3) {
    const instance = this.instances.get(id3);
    const { host: host2, lifecycle } = instance;
    const outcome2 = lifecycle.restart(this.now, instance.startup);
    if (outcome2 === "ignored") return outcome2;
    this.record("Component restarted", id3, outcome2 === "unnecessary" ? "Restarted while it was serving" : "Restarted after it failed");
    if (outcome2 === "unnecessary") {
      host2.advanceTo(this.now);
      if (instance.active?.phase === "processing") host2.busy -= 1;
      this.stopInstance(instance, "The component was restarted before the job settled");
      this.startAvailable(host2);
    }
    this.startInstance(instance);
    this.updateReadiness();
    return outcome2;
  }
  /**
   * A watchdog suspects `id`: in a pool with a warm spare, the spare that the pool chooses takes over. The suspected
   * member goes off duty and, if it still served, stops at once; the spare starts and serves after its startup time.
   */
  takeOverFrom(id3, watchdog) {
    const spareId = this.standbyPools.get(id3)?.suspected(id3, this.now);
    if (!spareId) return;
    const replaced = this.instances.get(id3);
    const spare = this.instances.get(spareId);
    const wasServing = replaced.serving;
    replaced.lifecycle.standBy(this.now);
    if (wasServing) {
      const { host: host2 } = replaced;
      host2.advanceTo(this.now);
      if (replaced.active?.phase === "processing") host2.busy -= 1;
      this.stopInstance(replaced, "A warm spare took over before the job settled");
      this.startAvailable(host2);
    }
    this.record("Spare takes over", spareId, `Takes over from ${id3}`);
    spare.lifecycle.takeOver(this.now, spare.startup);
    this.marks?.add({ timeMs: milliseconds2(this.now), watchdog, component: spareId, kind: "takeover" });
    this.watchdogs?.tookOver(spareId);
    this.startInstance(spare);
    this.updateReadiness();
  }
  schedule(time, priority, callback) {
    if (time > this.horizon) return;
    if (this.scheduledEvents >= this.options.eventLimit) {
      throw new Error("The simulation exceeded its event budget. Shorten the horizon, reduce the replications or input rate, or add a delay to feedback.");
    }
    this.scheduledEvents += 1;
    this.calendar.add(time, priority, callback);
  }
  record(event, subject, detail, invocation2, status, routing) {
    if (this.options.replication > 0 || invocation2 && isSystemWork(invocation2.packet)) return;
    if (this.trace.length >= MAX_TRACE_ENTRIES) {
      this.traceTruncated = true;
      return;
    }
    const entry = {
      timeMs: milliseconds2(this.now),
      event,
      subject,
      detail,
      request: invocation2?.packet.request ?? null,
      invocation: invocation2?.id ?? null,
      parentInvocation: invocation2?.parent ?? null,
      ...invocation2?.definition === void 0 ? {} : { definition: invocation2.definition },
      ...status === void 0 ? {} : { status },
      ...routing === void 0 ? {} : { routing }
    };
    this.trace.push(entry);
    return entry;
  }
  isReachable({ target, completion, requestClass }) {
    return this.options.reachable(
      target,
      completion,
      (host2) => this.hosts.get(host2).up,
      requestClass,
      (instance) => this.instances.get(instance).serving
    );
  }
  /** Re-evaluate every workload's structural readiness after a host or component changed whether it serves. */
  updateReadiness() {
    for (const workload2 of this.workloads) {
      const { repair } = this.options.measurements.workloads.get(workload2.definition.id);
      workload2.readiness.change(this.isReachable(workload2.definition), this.now, repair);
    }
  }
  createInvocation(packet, event, parent, definition) {
    return {
      id: `invocation-${++this.invocationSequence}`,
      parent: parent?.id ?? null,
      createdAt: this.now,
      definition,
      packet,
      event,
      call: parent?.call
    };
  }
  /** The event type a port declares. */
  portEvent(address) {
    return this.options.network.ports.get(address).event;
  }
  /** The type a message of type `event` keeps where `address` expects its own type: itself when it is one, else the port's. */
  carried(event, address) {
    return carriedEventType(this.topology.order, event, this.portEvent(address));
  }
  /**
   * Record a hand-off of a sampled request; `sentAt` is the originating emission in ticks. `sentAs` is the message's
   * type, recorded when it differs from the port's; null for a record that is no message, such as a call's settlement.
   */
  recordMessage(invocation2, { sentAt, ...message }, sentAs = invocation2.event) {
    const { sequence } = invocation2.packet;
    if (!sequence) return;
    appendExecutionMessage(sequence, {
      ...message,
      ...sentAs !== null && sentAs !== message.event && { sentAs },
      ...sentAt !== void 0 && { sentAtMs: milliseconds2(sentAt) },
      timeMs: milliseconds2(this.now),
      invocation: invocation2.id,
      parentInvocation: invocation2.parent
    });
  }
  scheduleHostTransition(host2) {
    const delay = host2.randomUp ? host2.definition.mttfMs : host2.definition.mttrMs;
    if (delay === null) return;
    this.schedule(this.now + exponential(delay, host2.random), 0 /* HostState */, () => {
      host2.randomUp = !host2.randomUp;
      this.setHostUp(host2, "random");
      this.scheduleHostTransition(host2);
    });
  }
  /**
   * A component's crashes at a set time: it crashes at each start if it is serving or starting, and at each end it is
   * restarted if it is still down from that crash (a watchdog may have restarted it sooner).
   */
  scheduleCrashes(instance) {
    for (const { atMs, forMs } of instance.definition.crashes ?? []) {
      let epoch = -1;
      this.schedule(ticks(atMs), 0 /* HostState */, () => {
        const { phase: phase2 } = instance.lifecycle;
        if (!instance.host.up || phase2 !== "serving" && phase2 !== "starting") return;
        this.crash(instance, "A crash at a set time: the component is unavailable until it is restarted");
        epoch = instance.lifecycle.epoch;
      });
      this.schedule(ticks(atMs) + ticks(forMs), 0 /* HostState */, () => {
        if (epoch === instance.lifecycle.epoch && instance.lifecycle.phase === "failed") this.restartInstance(instance.definition.id);
      });
    }
  }
  /** The host's outages at a set time: it goes down at each start and comes back, if its random process is up, at each end. */
  scheduleOutages(host2) {
    for (const { atMs, forMs } of host2.definition.outages ?? []) {
      this.schedule(ticks(atMs), 0 /* HostState */, () => {
        host2.plannedDown = true;
        this.setHostUp(host2, "outage-begins");
      });
      this.schedule(ticks(atMs) + ticks(forMs), 0 /* HostState */, () => {
        host2.plannedDown = false;
        this.setHostUp(host2, "outage-ends");
      });
    }
  }
  scheduleTelemetry(controller, time) {
    const { telemetry: telemetry2 } = controller.definition;
    this.schedule(time, 2 /* Terminal */, () => {
      const { owner: owner2 } = controller;
      if (owner2.serving) {
        const epoch = owner2.lifecycle.epoch;
        const reports = controller.sample(this.now);
        this.schedule(this.now + ticks(telemetry2.delayMs ?? 0), 2 /* Terminal */, () => {
          for (const [endpoint, report] of reports) {
            this.transmit(endpoint, controller.definition.output, null, () => {
              if (owner2.serving && owner2.lifecycle.epoch === epoch) controller.applyReport(endpoint, report);
            });
          }
        });
      }
      this.scheduleTelemetry(controller, time + ticks(telemetry2.periodMs));
    });
  }
  /**
   * The host fails or is repaired when its random process or an outage at a set time changes whether it is up. Its
   * components stop with it, and start again when it is repaired. A change that leaves it as it was does nothing.
   */
  setHostUp(host2, cause) {
    const up = host2.randomUp && !host2.plannedDown;
    if (up === host2.up) return;
    host2.advanceTo(this.now);
    host2.up = up;
    const detail = cause === "random" ? host2.up ? "Host is available" : "Host is unavailable" : `An outage at a set time ${cause === "outage-begins" ? "begins" : "ends"}`;
    this.record(host2.up ? "Host repaired" : "Host failed", host2.definition.id, detail);
    if (!host2.up) {
      host2.busy = 0;
      for (const instance of host2.instances) {
        instance.lifecycle.hostFailed(this.now);
        this.stopInstance(instance, "The host failed before the job settled");
      }
    } else {
      for (const instance of host2.instances) {
        instance.lifecycle.hostRepaired(this.now, instance.startup);
        this.startInstance(instance);
      }
      this.transport.deviceRepaired(host2.definition.id, this.now);
      this.notifyConnectorBuffers(host2);
    }
    this.updateReadiness();
  }
  /** The component began serving: at time 0, at the end of its startup, or at once on a start that needs no startup. */
  beginServing(instance) {
    this.watchdogs?.began(instance.definition.id);
    this.standbyPools.get(instance.definition.id)?.served(instance.definition.id, this.now);
    if (!canCrash(instance.definition)) return;
    const epoch = instance.lifecycle.epoch;
    this.schedule(this.now + exponential(instance.definition.mttfMs, instance.crashRandom), 0 /* HostState */, () => {
      if (instance.lifecycle.epoch === epoch) this.crash(instance);
    });
  }
  /** After a restart or a host repair: serve now when the component needs no startup, else after its startup time. */
  startInstance(instance) {
    const { lifecycle } = instance;
    if (lifecycle.standingBy) return;
    if (lifecycle.serving) {
      this.beginServing(instance);
      return;
    }
    const epoch = lifecycle.epoch;
    this.schedule(this.now + instance.startup, 0 /* HostState */, () => {
      if (lifecycle.epoch !== epoch) return;
      lifecycle.started(this.now);
      this.record("Component serves", instance.definition.id, "The component finished its startup");
      this.beginServing(instance);
      this.notifyConnectorBuffers(instance.host);
      this.updateReadiness();
    });
  }
  crash(instance, detail = "The component is unavailable until it is restarted") {
    const { host: host2, lifecycle } = instance;
    this.record("Component crashed", instance.definition.id, detail);
    host2.advanceTo(this.now);
    if (instance.active?.phase === "processing") host2.busy -= 1;
    lifecycle.crash(this.now);
    this.stopInstance(instance, "The component crashed before the job settled");
    this.updateReadiness();
    this.startAvailable(host2);
  }
  /**
   * Abort a component's running and waiting jobs and reset its local state and its routing policies. The caller has
   * already released the processor lane of a job that was processing.
   */
  stopInstance(instance, reason) {
    this.watchdogs?.stopped(instance.definition.id);
    const jobs = instance.active ? [instance.active, ...instance.queue] : instance.queue;
    instance.vacate(this.now);
    instance.queue = [];
    instance.state = instance.component.initialState;
    for (const job of jobs) {
      job.phase = "finished";
      const measured2 = this.windowed(instance, job.invocation);
      if (measured2) measured2.aborted += 1;
      this.record("Aborted", job.address, reason, job.invocation, "aborted");
      this.settleJob(job, "aborted");
      this.endWork(job.invocation.packet);
    }
    for (const controller of this.controllers.values()) {
      if (controller.owner === instance) controller.reset();
    }
  }
  /** An instance's counters, when the request this invocation serves arrived inside the observation window. */
  windowed(instance, invocation2) {
    return invocation2.packet.cohort ? this.options.measurements.instances.get(instance.definition.id) : void 0;
  }
  /** Register live work of a request: an admitted job, a hand-off or timer under way, or an item a connector holds. */
  beginWork(packet) {
    packet.work += 1;
  }
  /** End one item of live work. A request whose last work ends before it completed is lost. */
  endWork(packet) {
    packet.work -= 1;
    if (packet.work === 0 && packet.matchedAt === null && packet.cohort) packet.workload.counts.lost += 1;
  }
  /** Run `step` as one item of live work, so the work it hands on is registered before this item ends. */
  asWork(packet, step) {
    this.beginWork(packet);
    return () => {
      step();
      this.endWork(packet);
    };
  }
  scheduleArrival(source) {
    const { schedule, startMs, intervalMs, untilMs } = source.definition;
    const count = source.injections;
    if (schedule === "once" && count > 0) return;
    const start = ticks(startMs);
    let time = start;
    if (schedule === "periodic") time += count * ticks(intervalMs);
    if (schedule === "poisson") time = (count ? this.now : start) + exponential(intervalMs, source.random);
    if (untilMs !== null && ticks(untilMs) <= time) return;
    this.schedule(time, 3 /* Delivery */, () => this.arrive(source));
  }
  /** The type of an arriving message: from the workload's mix, with one draw when it has several types, else the target's type. */
  arrivingEvent({ definition, mixRandom }) {
    const { mix, target } = definition;
    if (!mix?.length) return this.portEvent(target);
    if (!mixRandom) return mix[0].event;
    let threshold = mixRandom();
    for (const { event, share } of mix) {
      threshold -= share;
      if (threshold < 0) return event;
    }
    return mix[mix.length - 1].event;
  }
  arrive(source) {
    const deadline = this.now + ticks(source.definition.deadlineMs);
    source.injections += 1;
    const cohort = this.window.contains(this.now);
    const event = this.arrivingEvent(source);
    const packet = {
      request: `${source.definition.id}:${source.injections}`,
      event,
      workload: source,
      arrival: this.now,
      deadline,
      eligible: cohort && deadline <= this.horizon,
      cohort,
      matchedAt: null,
      work: 0
    };
    if (source.definition.assertions?.length) {
      packet.assertionMatches = source.definition.assertions.map(() => 0);
      source.pendingAssertions.push(packet);
    }
    if (cohort) {
      source.counts.arrivals += 1;
      source.cohortPackets.push(packet);
      source.observations?.offer(this.now);
    }
    if (packet.eligible) {
      source.counts.eligible += 1;
      if (!packet.assertionMatches) source.counts.successfulEligible += 1;
    }
    packet.sequence = this.options.executions.start(
      source.definition.id,
      packet.request,
      this.options.replication + 1,
      source.injections,
      milliseconds2(this.now)
    );
    const invocation2 = this.createInvocation(packet, event, void 0, source.definition.id);
    const targetEvent = this.portEvent(source.definition.target);
    this.record(
      "Arrival",
      source.definition.target,
      `Workload ${source.definition.id}${event === targetEvent ? "" : `, as ${event}`}`,
      invocation2
    );
    if (packet.sequence) this.recordMessage(invocation2, { kind: "arrival", from: null, to: source.definition.target, event: targetEvent });
    this.asWork(packet, () => this.admit(source.definition.target, invocation2))();
    this.scheduleArrival(source);
  }
  targetInstance(address) {
    return this.instances.get(this.topology.inputs.get(address).instanceId);
  }
  /** Offer an input to its instance. Returns whether the instance admitted it. */
  admit(address, invocation2, settle, continuation = false) {
    const input = this.topology.inputs.get(address);
    const instance = this.instances.get(input.instanceId);
    if (!instance.serving || !continuation && !instance.canAccept()) {
      const [cause, reason] = admissionRefusal(instance);
      this.reject(address, invocation2, reason, { instance, cause });
      settle?.("rejected");
      return false;
    }
    const { packet } = invocation2;
    const job = {
      input,
      instance,
      invocation: invocation2,
      address,
      settle,
      order: this.admitted++,
      admittedAt: this.now,
      continuation,
      phase: "waiting",
      system: isSystemWork(packet),
      priority: packet.workload?.definition.priority ?? 0,
      deadline: packet.deadline
    };
    instance.enqueue(job);
    this.beginWork(invocation2.packet);
    const measured2 = this.windowed(instance, invocation2);
    if (measured2) measured2.admitted += 1;
    this.record("Admitted", address, continuation ? "Reply resumes its caller" : "Input accepted", invocation2);
    this.startAvailable(instance.host);
    return true;
  }
  reject(address, invocation2, reason, at) {
    if (!at) this.options.measurements.rejectedDispatches += 1;
    else {
      const measured2 = this.windowed(at.instance, invocation2);
      if (measured2) measured2.rejectedBy[at.cause] += 1;
      if (at.cause === "queueFull") at.instance.refusedFull += 1;
    }
    if (invocation2.packet.cohort) invocation2.packet.workload.counts.rejected += 1;
    this.record("Rejected", address, reason, invocation2, "rejected");
  }
  /**
   * Fill the host's free lanes. Each idle instance offers the job its host's policy picks from its queue, and the lane
   * takes the offer that goes first: under first come, first served the oldest admitted job.
   */
  startAvailable(host2) {
    const policy2 = host2.definition.scheduling ?? "arrival";
    if (policy2 !== "arrival") {
      if (!host2.choicePending) {
        host2.choicePending = true;
        this.schedule(this.now, 4 /* LaneChoice */, () => {
          host2.choicePending = false;
          this.fillLanes(host2, policy2);
        });
      }
      return;
    }
    this.fillLanes(host2, policy2);
  }
  fillLanes(host2, policy2) {
    while (host2.up && host2.busy < host2.definition.slots) {
      let chosen;
      let chosenIndex = 0;
      let earliestOffered = Infinity;
      for (const instance of host2.instances) {
        if (instance.active || instance.queue.length === 0) continue;
        const index = offeredIndex(policy2, instance.queue);
        const next = instance.queue[index];
        earliestOffered = Math.min(earliestOffered, next.order);
        const goesFirst = !chosen || (policy2 === "arrival" ? next.order < chosen.order : compareWaiting(policy2, next, chosen) < 0);
        if (goesFirst) {
          chosen = next;
          chosenIndex = index;
        }
      }
      if (!chosen) break;
      if (policy2 !== "arrival") this.countReordering(host2, chosen, earliestOffered);
      this.startService(chosen, chosenIndex);
    }
    this.notifyConnectorBuffers(host2);
  }
  /**
   * Count a start of an observed request's job ahead of a job admitted earlier: one another instance offered, or one
   * waiting in the same queue. A reply resuming its caller is not counted, because it goes first under every policy.
   */
  countReordering(host2, job, earliestOffered) {
    if (job.continuation || !job.invocation.packet.cohort) return;
    if (earliestOffered < job.order || job.instance.queue.some((waiting) => waiting.order < job.order)) {
      this.options.measurements.hosts.get(host2.definition.id).reordered += 1;
    }
  }
  startService(job, index) {
    const { instance, input, invocation: invocation2 } = job;
    instance.queue.splice(index, 1);
    const requestClass = invocation2.packet.workload?.definition.requestClass;
    const guard = input.choose(instance.state, requestClass, invocation2.event);
    if (!guard) {
      job.phase = "finished";
      const reason = input.typed ? `No handler guard matches the current state, request class and event type ${invocation2.event}` : "No handler guard matches the current state and request class";
      this.reject(job.address, invocation2, reason, { instance, cause: "noHandler" });
      this.settleJob(job, "rejected");
      this.endWork(invocation2.packet);
      return;
    }
    instance.occupy(job, this.now);
    this.windowed(instance, invocation2)?.waiting.add(milliseconds2(this.now - job.admittedAt));
    job.phase = "processing";
    instance.host.advanceTo(this.now);
    instance.host.busy += 1;
    const selected = this.chooseOutcome(guard, instance.random);
    this.record("Service starts", job.address, `Duration ${selected.durationMs} ms`, invocation2);
    this.schedule(this.now + ticks(selected.durationMs), 1 /* ServiceFinish */, () => this.finishService(job, selected));
  }
  chooseOutcome(guard, random2) {
    if (guard.alternatives.length === 1) return guard.alternatives[0];
    let threshold = random2() * guard.totalWeight;
    for (const outcome2 of guard.alternatives) {
      threshold -= outcome2.probability;
      if (threshold < 0) return outcome2;
    }
    return guard.alternatives[guard.alternatives.length - 1];
  }
  finishService(job, outcome2) {
    if (job.phase !== "processing") return;
    const { instance, invocation: invocation2 } = job;
    instance.host.advanceTo(this.now);
    instance.host.busy -= 1;
    job.phase = "emitting";
    job.execution = ticks(outcome2.durationMs);
    this.windowed(instance, invocation2)?.execution.add(milliseconds2(job.execution));
    this.options.flow?.service(instance.definition.id, job.admittedAt, job.startedAt, this.now);
    this.record("Service finishes", job.address, "Processor lane released", invocation2);
    if (outcome2.nextState !== void 0) {
      instance.state = outcome2.nextState;
      this.record("State changes", instance.definition.id, `Entered state ${outcome2.nextState}`, invocation2);
    }
    this.scheduleTimers(job, outcome2.timers ?? []);
    this.emitFrom(job, outcome2, 0);
    this.startAvailable(instance.host);
  }
  scheduleTimers(job, timers) {
    const { instance, invocation: invocation2 } = job;
    const epoch = instance.lifecycle.epoch;
    for (const timer2 of timers) {
      const address = `${instance.definition.id}.${timer2.input}`;
      const timed = this.createInvocation(invocation2.packet, this.carried(invocation2.event, address), invocation2, address);
      this.record("Timer scheduled", address, `Delay ${timer2.delayMs} ms`, timed);
      this.schedule(this.now + ticks(timer2.delayMs), 3 /* Delivery */, this.asWork(timed.packet, () => {
        if (instance.lifecycle.epoch !== epoch) {
          this.record("Aborted", address, "Timer belonged to an earlier execution of the component", timed, "aborted");
          return;
        }
        this.admit(address, timed);
      }));
    }
  }
  emitFrom(job, outcome2, next) {
    if (job.phase !== "emitting") return;
    this.releaseHold(job);
    const { invocation: invocation2 } = job;
    for (let position = next; position < outcome2.emit.length; position += 1) {
      const port2 = outcome2.emit[position];
      const address = `${job.instance.definition.id}.${port2}`;
      const message = this.emission(invocation2, address, outcome2.emitAs?.[port2]);
      const portEvent = this.portEvent(address);
      const output = this.record("Output", address, message.event === portEvent ? "Event emitted" : `Event emitted as ${message.event}`, invocation2);
      this.observe(address, invocation2.packet, message.event, output);
      const departure = this.departures.get(address);
      if (departure) {
        job.hold = { cause: departure.holder, since: this.now };
        departure.depart({
          item: message,
          resume: () => this.emitFrom(job, outcome2, position + 1),
          stillWaiting: () => job.phase === "emitting",
          caller: () => this.callerHandle(job)
        });
        return;
      }
      const links = this.topology.connections.get(address);
      if (!links) {
        if (invocation2.packet.sequence) this.recordMessage(message, { kind: "output", from: address, to: null, event: portEvent });
        continue;
      }
      job.hold = { cause: this.targetInstance(links[0].to).definition.id, since: this.now };
      this.send(links, message, () => this.emitFrom(job, outcome2, position + 1), (reason) => this.failCaller(job, reason));
      return;
    }
    this.record("Completed", job.address, "Invocation completed", invocation2, "completed");
    this.finishJob(job, "completed");
  }
  /**
   * What an emission on `address` sends: the handled message itself when its type travels on unchanged, otherwise the
   * same message carrying the sent type (`sentAs`, else the port's type). The job's own invocation keeps the handled type.
   */
  emission(invocation2, address, sentAs) {
    const event = sentEventType(this.topology.order, invocation2.event, this.portEvent(address), sentAs);
    return event === invocation2.event ? invocation2 : { ...invocation2, event };
  }
  /** A blocking call failed or timed out: the caller's handler stops here and emits nothing further (an exception). */
  failCaller(job, reason) {
    if (job.phase !== "emitting") return;
    this.record("Call failed", job.address, reason, job.invocation, "failed");
    this.finishJob(job, "failed");
  }
  finishJob(job, status) {
    const { instance } = job;
    job.phase = "finished";
    this.releaseHold(job);
    this.windowed(instance, job.invocation)?.addFinished(job, this.now - job.startedAt);
    instance.vacate(this.now);
    this.settleJob(job, status);
    this.startAvailable(instance.host);
    this.endWork(job.invocation.packet);
  }
  /** The emitting job resumes or ends: add the time since it was held to its cause. */
  releaseHold(job) {
    const { hold } = job;
    if (!hold) return;
    job.hold = void 0;
    const held = this.now - hold.since;
    if (held === 0) return;
    job.blockedBy ??= /* @__PURE__ */ new Map();
    job.blockedBy.set(hold.cause, (job.blockedBy.get(hold.cause) ?? 0) + held);
  }
  /** An emission of type `event` at `address`: milestones, assertions, and the completion of its request. */
  observe(address, packet, event, output) {
    if (!packet.workload) return;
    const { definition, counts, observations, latency } = packet.workload;
    if (packet.cohort && observations) {
      const observed2 = observations.observe(address, packet, this.now, event);
      if (output && observed2) {
        const milestones = observed2.filter((item) => !item.id.startsWith("@"));
        if (milestones.length) output.observations = milestones;
      }
    }
    if (packet.assertionMatches) {
      for (const [index, assertion2] of definition.assertions.entries()) {
        if (assertion2.output === address && (assertion2.withinMs === void 0 || this.now <= packet.arrival + ticks(assertion2.withinMs))) {
          packet.assertionMatches[index] += 1;
        }
      }
    }
    if (address !== definition.completion) return;
    if (definition.completionEvent !== void 0 && !this.topology.order.isA(event, definition.completionEvent)) {
      packet.excludedEvent ??= event;
      return;
    }
    if (packet.matchedAt !== null) {
      if (packet.cohort) counts.duplicates += 1;
      return;
    }
    packet.matchedAt = this.now;
    if (!packet.assertionMatches) markSuccessful(packet, this.window);
    if (!packet.cohort) return;
    counts.observed += 1;
    if (packet.eligible && this.now <= packet.deadline) counts.onTime += 1;
    const latencyMs = milliseconds2(this.now - packet.arrival);
    this.options.measurements.workloads.get(definition.id).latency.add(latencyMs);
    latency.add(latencyMs);
  }
  settleJob(job, status) {
    const { settle } = job;
    if (settle) this.schedule(this.now, 2 /* Terminal */, () => settle(status));
  }
  transfer(source, target, invocation2, delayMs, arrive, { immediate = false, messageKind = "async", blocking, sentAt = invocation2.createdAt } = {}) {
    const arrival = this.asWork(invocation2.packet, arrive);
    const receive = messageKind && invocation2.packet.sequence ? () => {
      this.recordMessage(invocation2, {
        kind: messageKind,
        from: source,
        to: target,
        event: this.portEvent(source),
        sentAt,
        connection: invocation2.definition,
        ...blocking !== void 0 && { blocking }
      });
      arrival();
    } : arrival;
    const transmit = () => this.transmit(source, target, invocation2.event, receive, invocation2);
    const delay = ticks(delayMs);
    if (immediate || delay === 0) transmit();
    else this.schedule(this.now + delay, 3 /* Delivery */, transmit);
  }
  /** Carry a payload of type `event` (null: a control frame) between the hosts of two ports, sized by that type. */
  transmit(source, target, event, arrive, invocation2) {
    const { ports } = this.options.network;
    const fromHost = ports.get(source).host;
    const toHost = ports.get(target).host;
    if (fromHost === toHost) return arrive();
    const sent = this.transport.send({ fromHost, toHost, event, time: this.now }, arrive, (hop) => {
      const entry = this.record("Network hop", hop.id, `${event ?? "Control frame"}, ${hop.bytes} bytes from ${hop.from} to ${hop.to}. Serializes at ${milliseconds2(hop.starts)} ms and arrives at ${milliseconds2(hop.arrives)} ms.`, invocation2);
      if (entry) entry.definition = `network-link:${hop.id}`;
    });
    if (!sent) throw new Error(`No physical network path carries ${event ?? "the control frame"} from ${fromHost} to ${toHost}.`);
  }
  /** The emitting job of a call, with the host execution it called in. */
  callerHandle(job) {
    const { instance } = job;
    const epoch = instance.lifecycle.epoch;
    return { item: job.invocation, alive: () => instance.serving && instance.lifecycle.epoch === epoch, fail: (reason) => this.failCaller(job, reason) };
  }
  /** The services a mounted connector uses; it reaches the simulation only through these. */
  connectorEnvironment() {
    const priority = { delivery: 3 /* Delivery */, timeout: 5 /* Timeout */ };
    return {
      now: () => this.now,
      schedule: (delay, action, kind2 = "delivery") => this.schedule(this.now + delay, priority[kind2], action),
      holdsItems: (reference2, capacity, depth, losses) => this.options.depth?.place(reference2, "connector", capacity, depth, losses),
      derive: (parent, connector2) => this.createInvocation(parent.packet, parent.event, parent, `connector-instance:${connector2}`),
      retype: (item, event) => item.event === event ? item : { ...item, event },
      joinedEvent: (events, roleEvent) => joinedEventType(this.topology.order, events, roleEvent),
      transfer: (source, target, item, delayMs, arrive, options) => this.transfer(source, target, item, delayMs, arrive, options),
      transmit: (source, target, item, arrive, control = false) => this.transmit(source, target, control ? null : item.event, arrive, item),
      noteHandOff: (kind2, source, target, item) => {
        if (item.packet.sequence) this.recordMessage(item, {
          kind: kind2,
          from: source,
          to: target,
          event: this.portEvent(source),
          sentAt: item.createdAt,
          connection: item.definition
        });
      },
      canAdmit: (address) => this.targetInstance(address).canAccept(),
      admit: (address, item, settle, continuation) => this.admit(address, item, settle, continuation),
      executionOf: (address) => {
        const receiver2 = this.targetInstance(address);
        return { up: receiver2.serving, epoch: receiver2.lifecycle.epoch };
      },
      memberAt: (address) => this.targetInstance(address).definition.id,
      beginWork: (item) => this.beginWork(item.packet),
      endWork: (item) => this.endWork(item.packet),
      asWork: (item, step) => this.asWork(item.packet, step),
      record: (name, subject, detail, item, status) => this.record(name, subject, detail, item, status),
      countRejection: (item) => {
        if (item.packet.cohort) item.packet.workload.counts.rejected += 1;
      },
      inWindow: (item) => item.packet.cohort,
      topicOf: (item) => item.packet.workload?.definition.requestClass,
      requestOf: (item) => item.packet,
      watchReceiver: (address, wake) => {
        const host2 = this.targetInstance(address).host.definition.id;
        const watchers = this.receiverWatchers.get(host2) ?? [];
        watchers.push(wake);
        this.receiverWatchers.set(host2, watchers);
      }
    };
  }
  /** The services the watchdog runtime uses; it reaches the simulation only through these. */
  watchdogEnvironment() {
    const { ports, specification } = this.options.network;
    return {
      now: () => this.now,
      schedule: (delay, kind2, action) => this.schedule(this.now + delay, kind2 === "round" ? 3 /* Delivery */ : 5 /* Timeout */, action),
      inWindow: (time) => this.window.contains(time),
      condition: (id3) => {
        const instance = this.instances.get(id3);
        if (instance.serving) return { state: "serving" };
        if (instance.lifecycle.standingBy) return { state: "standing-by" };
        const since = instance.lifecycle.crashedAt;
        return since === null ? { state: "unavailable" } : { state: "crashed", since };
      },
      startupOf: (id3) => this.instances.get(id3).startup,
      restart: (id3) => this.restartInstance(id3),
      suspected: (id3, watchdog) => this.takeOverFrom(id3, watchdog),
      carry: (source, target, delayMs, arrive, onLink) => {
        const { event } = ports.get(source);
        const carry = () => this.carryMonitoring(source, target, event, arrive, onLink);
        const delay = ticks(delayMs);
        if (delay === 0) carry();
        else this.schedule(this.now + delay, 3 /* Delivery */, carry);
        return specification.bytes(event);
      },
      offerPing: (address, ping) => {
        if (!this.topology.inputs.has(address)) return;
        const event = this.portEvent(address);
        const packet = {
          request: `ping:${++this.systemSequence}`,
          event,
          arrival: this.now,
          deadline: this.now,
          eligible: false,
          cohort: false,
          matchedAt: null,
          work: 0,
          ping
        };
        this.admit(address, { id: `system-${this.systemSequence}`, parent: null, createdAt: this.now, definition: address, packet, event });
      }
    };
  }
  /** A monitoring message over the network, outside the trace; `onLink` hears each hop's serialization inside the window. */
  carryMonitoring(source, target, event, arrive, onLink) {
    const { ports } = this.options.network;
    const fromHost = ports.get(source).host;
    const toHost = ports.get(target).host;
    if (fromHost === toHost) return arrive();
    const sent = this.transport.send(
      { fromHost, toHost, event, time: this.now },
      arrive,
      (hop) => onLink(hop.id, `${hop.id}:${hop.from}>${hop.to}`, this.window.overlap(hop.starts, hop.finishes))
    );
    if (!sent) throw new Error(`No physical network path carries ${event} from ${fromHost} to ${toHost}.`);
  }
  /** A watched component's echo output: the echo of a ping goes to the watchdog runtime, and the emitting job goes on. */
  echoDeparture(endpoint, { watchdog, component: component2 }) {
    const owner2 = this.options.measurements.instances.get(component2);
    return {
      holder: watchdog,
      depart: ({ item, resume }) => {
        const { ping } = item.packet;
        if (this.watchdogs.echoed(endpoint, ping) && this.window.contains(ping.sentAt)) owner2.pingsAnswered += 1;
        resume();
      }
    };
  }
  notifyConnectorBuffers(host2) {
    for (const wake of this.receiverWatchers.get(host2.definition.id) ?? []) wake();
  }
  send(links, parent, resume, fail4) {
    const first2 = links[0];
    const protocol2 = connectorProtocols[first2.mode];
    if (protocol2.recipients === "policy") {
      const controller = this.controllers.get(first2.from);
      const sentAt = this.now;
      const decisionTime = sentAt + ticks(controller.definition.implicit ? first2.delayMs : 0);
      const dispatch = this.asWork(parent.packet, () => this.dispatch(controller, parent, sentAt));
      if (decisionTime === sentAt) dispatch();
      else this.schedule(decisionTime, 3 /* Delivery */, dispatch);
      resume();
      return;
    }
    if (protocol2.release === "terminal") {
      this.call(first2, this.createInvocation(parent.packet, parent.event, parent, first2.id), resume, fail4);
      return;
    }
    for (const link2 of links) this.offer(link2, this.createInvocation(parent.packet, parent.event, parent, link2.id));
    resume();
  }
  /** A queued hand-off: the delay is transfer latency, and the sender has already moved on. */
  offer(link2, invocation2) {
    this.record("Offer", link2.to, "Queued handoff sent", invocation2);
    this.options.flow?.item(link2.id, this.now);
    this.transfer(link2.from, link2.to, invocation2, link2.delayMs, () => this.admit(link2.to, invocation2));
  }
  /** A blocking call: its settlement returns over the same delay as the request, and a failed callee fails the caller. */
  call(link2, invocation2, resume, fail4) {
    const settle = (status) => {
      const sentAt = this.now;
      const settleBack = () => this.transmit(link2.to, link2.from, null, () => {
        if (invocation2.packet.sequence) this.recordMessage(invocation2, {
          kind: "return",
          from: link2.to,
          to: link2.from,
          event: `Settlement (${status})`,
          sentAt,
          connection: link2.id
        }, null);
        if (status === "completed") resume();
        else fail4(`The call over ${link2.id} was ${status}`);
      }, invocation2);
      if (link2.delayMs > 0) this.schedule(this.now + ticks(link2.delayMs), 3 /* Delivery */, settleBack);
      else settleBack();
    };
    this.record("Offer", link2.to, "Blocking call sent", invocation2);
    this.options.flow?.item(link2.id, this.now);
    this.transfer(
      link2.from,
      link2.to,
      invocation2,
      link2.delayMs,
      () => this.admit(link2.to, invocation2, settle),
      { messageKind: "call", blocking: true }
    );
  }
  dispatch(controller, parent, sentAt) {
    const { id: id3, output, implicit, definition } = controller.definition;
    const invocation2 = this.createInvocation(parent.packet, parent.event, parent, id3);
    const explain = this.options.replication === 0 && this.trace.length < MAX_TRACE_ENTRIES;
    let evidence;
    const selected = controller.policy.choose(
      controller.targets(this.now, explain),
      invocation2.id,
      controller.random,
      explain ? (decision) => {
        evidence = decision;
      } : void 0
    );
    this.record("Routing decision", output, selected ? `Selected ${selected.id}` : "No destination selected", invocation2, void 0, evidence);
    if (!selected) {
      this.reject(output, invocation2, "The routing policy had no eligible destination");
      return;
    }
    const { link: link2 } = controller.bindings.find((binding2) => binding2.link.to === selected.id);
    const sent = { ...invocation2, definition: link2.id };
    this.record("Dispatched", link2.to, `Connection ${link2.id}`, sent);
    this.options.flow?.item(link2.id, sentAt);
    const settle = definition.onSettle?.length ? this.routeSettlement(controller, link2.to, invocation2) : void 0;
    const deliver = () => this.admit(link2.to, sent, settle);
    this.transfer(link2.from, link2.to, sent, implicit ? 0 : link2.delayMs, deliver, { immediate: implicit, sentAt });
  }
  routeSettlement(controller, from, invocation2) {
    const { owner: owner2 } = controller;
    const epoch = owner2.lifecycle.epoch;
    const delay = ticks(controller.definition.telemetry.terminalDelayMs ?? 0);
    return (status) => this.schedule(this.now + delay, 2 /* Terminal */, () => this.transmit(from, controller.definition.output, null, () => {
      if (!owner2.serving || owner2.lifecycle.epoch !== epoch) return;
      controller.policy.settle(invocation2.id);
      this.record("Routing feedback", controller.definition.output, `Offer settled as ${status}`, invocation2);
    }, invocation2));
  }
};
function unreachableOutputs(model, summaries, reachable) {
  const definitions = new Map(model.workloads.map((workload2) => [workload2.id, workload2]));
  const unreachable = [];
  for (const summary of summaries) {
    const { id: workloadId, target, completion, requestClass } = definitions.get(summary.id);
    const hasPath = (output) => reachable(target, output, () => true, requestClass);
    if (summary.arrivals && !summary.observed && !hasPath(completion)) unreachable.push({ workloadId });
    for (const { id: id3, output, applicable, observed: observed2 } of summary.observations ?? []) {
      if (applicable && !observed2 && !hasPath(output)) unreachable.push({ workloadId, milestoneId: id3 });
    }
  }
  return unreachable;
}
function simulate(model, elaborated, namedConnectors, network, origins, { queueDepth = false, flow: flow2 } = {}) {
  const { model: executable, controllers } = elaborated;
  const topology = compile(executable);
  const reachable = compileReachability(executable, namedConnectors, network);
  const transport = { specification: network, ports: physicalPorts(executable) };
  const instanceTypes = new Map(executable.instances.map((instance) => [instance.id, instance.type]));
  const plans = watchPlans(namedConnectors, (instance) => topology.types.get(instanceTypes.get(instance) ?? ""));
  const measurements = new Measurements(executable, namedConnectors, plans, origins);
  const executions = new ExecutionRecorder(executable, origins);
  const { experiment: experiment2 } = executable;
  let processedEvents = 0;
  let trace = [];
  let traceTruncated = false;
  let timeline;
  let linkOutages = [];
  const networkSamples = [];
  const depth = queueDepth ? new DepthRecorder(
    ticks(experiment2.observationStartMs ?? 0),
    ticks(experiment2.observationEndMs ?? experiment2.horizonMs)
  ) : void 0;
  const flowRecorder = flow2 ? new FlowRecorder({ ...flow2, windowMs: Math.min(flow2.windowMs, experiment2.horizonMs) }) : void 0;
  for (let replication = 0; replication < experiment2.replications; replication += 1) {
    const run = new SimulationRun(executable, topology, {
      replication,
      measurements,
      executions,
      reachable,
      controllers,
      namedConnectors,
      watchPlans: plans,
      network: transport,
      eventLimit: MAX_EVENTS - processedEvents,
      ...replication === 0 && depth && { depth },
      ...replication === 0 && flowRecorder && { flow: flowRecorder }
    });
    run.run();
    networkSamples.push(run.networkSamples());
    processedEvents += run.scheduledEvents;
    if (replication === 0) {
      ({ trace, traceTruncated } = run);
      timeline = run.availabilityTimeline();
      linkOutages = run.linkOutages();
    }
  }
  const simulated = measurements.summary();
  simulated.network = summarizeNetwork(
    network,
    { start: experiment2.observationStartMs ?? 0, end: experiment2.observationEndMs ?? experiment2.horizonMs },
    networkSamples,
    { stochastic: measurements.stochastic }
  );
  const unreachable = unreachableOutputs(executable, simulated.workloads, reachable);
  return {
    experiment: { ...experiment2 },
    stochastic: measurements.stochastic,
    exact: analyzeExact(model),
    simulated,
    trace,
    traceTruncated,
    processedEvents,
    executionSequences: executions.result(),
    ...depth && { queueDepth: depth.result() },
    ...flowRecorder && { flow: flowRecorder.result() },
    ...linkOutages.length > 0 && { linkOutages },
    ...timeline && { availabilityTimeline: timeline },
    ...unreachable.length > 0 && { unreachableOutputs: unreachable }
  };
}

// js/architecture-studio/definitions.ts
var priorityOrder = [0 /* HostState */, 1 /* ServiceFinish */, 2 /* Terminal */, 3 /* Delivery */, 4 /* LaneChoice */, 5 /* Timeout */].map((priority) => EventPriority[priority]);
var kernelAxioms = {
  calendar: { title: "Event calendar", definition: "Run the earliest scheduled event. Break ties by priority and insertion order.", priorityOrder },
  admission: { title: "Finite queue admission", definition: "An up host admits a request that can start immediately or has a free waiting place. A matched reply resumes its caller without a waiting place, ahead of queued arrivals. The earliest eligible queued job gets the next free lane; a host that schedules by priority or deadline chooses after the tick's deliveries, among every job admitted by then." },
  execution: { title: "Service on a processor lane", definition: "An admitted handler holds its logical instance. Its selected service duration occupies one host lane. Release the lane before processing emissions." },
  state: { title: "Local state transition", definition: "Prefer a rule guarded by state, then the most specific event type, then request class, then the default. Commit the next state at service completion." },
  "event-order": { title: "Event type order", definition: "A type t is a u when t is u or a parent of t is a u; a rule guarded by a type handles every message that is one. An arrival takes its type from the workload\u2019s mix, or else the target\u2019s type. An emission sends the type its outcome names, else the handled type when the output\u2019s type includes it, else the output\u2019s type; a timer delivery keeps the handled type when its input\u2019s type includes it, else takes the input\u2019s type. A join continues as the join of its branches\u2019 types, the one most specific type they all are, else as its delivering role\u2019s type. Every other move keeps the type." },
  timer: { title: "Local timer", definition: "Schedule admission to a local input with the same request identity. The host epoch invalidates timers left behind by a failure." },
  draw: { title: "Seeded draw", definition: "Take the next draw on the named replication stream. For authored alternatives, use the draw to select one positive-weight interval." },
  offer: { title: "Typed offer and terminal status", definition: "Carry the request and a new invocation linked to its parent. Record admission and return completion, rejection, abortion, or failure." },
  "fifo-buffer": { title: "Finite FIFO transfer buffer", definition: "Hold at most the capacity, counting items in transfer. Transfers overlap; items leave and blocked offers enter in their arrival order." },
  "call-identity": { title: "Correlated invocation context", definition: "Give an offer a fresh invocation ID. A descendant inherits the current call context unless it starts a new call; the matching return restores the caller\u2019s context." },
  "topic-match": { title: "Exact topic match", definition: "A subscriber match equals the offered workload request class. An omitted selector accepts every class." },
  "request-set": { title: "Request-keyed set insertion", definition: "Track a set of branch endpoints and their first invocation IDs for each original request, local connector occurrence and receiver uptime epoch. Repeated insertion of the same endpoint leaves the set unchanged." },
  "set-complete": { title: "All required members present", definition: "The first insertion that completes the required set of distinct branches enables one continuation. Partial sets wait." },
  "network-route": { title: "Fixed physical route", definition: "Each inter-device transfer needs a directed path. For each payload size choose the path of least unloaded serialization and propagation delay. A down forwarding device holds its link FIFO until repair. Colocated ports need no physical link. Without explicit links, a transfer first takes the sending device\u2019s outgoing lane with its site\u2019s delay and bandwidth, then each site link on the chain of least delay." },
  "network-serialization": { title: "Directional FIFO serialization", definition: "A physical direction serializes one payload at a time; the lane is free after bytes are sent. Propagation follows serialization. A later hop starts only after receipt of the whole payload." },
  fault: { title: "Physical host failure and repair", definition: "An alternating host up/down process controls all its placed instances. Failure aborts jobs. Repair reinitializes the local state." },
  energy: { title: "Power integral", definition: "Integrate each host once using down power or base power plus incremental occupied-lane power." },
  workload: { title: "Open workload boundary", definition: "Inject once, periodically or after exponential interarrival gaps. Associate descendants with the injected request and its observation criteria." },
  "milestone-observation": { title: "Correlated output observation", definition: "Count only applicable offered requests. Time the first actual emission at the named output. Later matching emissions increment duplicates. An offered request enters the deadline denominator only when its deadline is within the experiment horizon." },
  telemetry: { title: "Routing observations", definition: "A blind controller uses membership. An ideal live probe reads the current host and queue. Sampled reports and terminal receipts traverse the return network as zero-payload control frames, with their configured additional delay." },
  "graph-members": { title: "Resolve an authored graph member", definition: "Resolve one member identifier within its containing assembly. A child assembly is one member at that boundary and exposes its declared ports." },
  "host-placement": { title: "Resolve physical placement", definition: "Resolve each executable leaf\u2019s host through its enclosing occurrence bindings. Two leaves with the same resulting host ID use one physical device." },
  "graph-binding": { title: "Read a directed binding", definition: "Resolve the source output and destination input of one connection. Read its connector mode from that binding." },
  "graph-path": { title: "Directed path", definition: "Reach a vertex by following zero or more outgoing edges in the specified subgraph." },
  "graph-copy": { title: "Copy a model record", definition: "Copy its fields into a new record with an unused identifier and the supplied replacement fields." },
  "graph-update": { title: "Set a model field", definition: "Replace the named field of a record on the edited snapshot with the specified value." },
  "compare-evidence": { title: "Compare observations", definition: "Compare eligible measurements of the chosen statistic between runs. Missing measurements are unavailable." }
};
var routerAxioms = {
  filter: { title: "Filter candidates", definition: "Retain candidates that satisfy the named predicate in the supplied snapshot." },
  rotate: { title: "Rotate candidates", definition: "Start just after the stored last selection in the bound role order." },
  minimize: { title: "Retain minimum-score candidates", definition: "Retain every candidate at the least score in its current order. Missing observations score as infinity." },
  first: { title: "Choose the first candidate", definition: "Select the first retained candidate. An empty set makes no offer." },
  random: { title: "Draw a candidate", definition: "Select from the retained candidates using equal weights or the supplied positive weights and a named seeded draw." },
  advance: { title: "Record cursor position", definition: "Set the named cursor to the selected role." },
  reserve: { title: "Record an outstanding invocation", definition: "Record an offer under its fresh invocation ID and add one to that role\u2019s outstanding count." },
  release: { title: "Settle an outstanding invocation", definition: "Remove the matching invocation once when a terminal receipt arrives." }
};
function routingChildren(definition) {
  const operations = [...definition.steps, ...definition.onChoose ?? [], ...definition.onSettle ?? []];
  return [...new Set(operations.map(({ op }) => `axiom:routing:${op}`)), "axiom:telemetry", "axiom:offer"];
}
var rulePrimitives = {
  "allow-routes": ["axiom:graph-members", "axiom:graph-binding"],
  "require-binding": ["axiom:graph-members", "axiom:graph-binding"],
  "require-path": ["axiom:graph-members", "axiom:graph-path"],
  "host-placement": ["axiom:graph-members", "axiom:host-placement"],
  "handler-pair": ["axiom:graph-members", "axiom:state", "axiom:execution"],
  "distinct-types": ["axiom:graph-members"],
  "acyclic": ["axiom:graph-path"],
  "instance-exists": ["axiom:graph-members"],
  "point-bindings-only": ["axiom:graph-members", "axiom:graph-binding"],
  "compatible-replica-ingress": ["axiom:graph-members", "axiom:graph-binding", "protocol:dispatch"],
  "valid-replica-placement": ["axiom:graph-members", "axiom:fault"],
  "no-self-binding": ["axiom:graph-binding"],
  "watched-template": ["axiom:graph-members", "axiom:graph-binding"],
  "valid-capacity": ["axiom:graph-members", "axiom:admission"],
  "blocking-branch": ["axiom:graph-binding", "protocol:call"],
  "observation-exists": ["axiom:graph-members", "axiom:workload"],
  "copy-instances": ["axiom:graph-copy", "axiom:draw"],
  "copy-outgoing-bindings": ["axiom:graph-copy", "axiom:graph-binding"],
  "copy-monitoring-attachments": ["axiom:graph-copy", "axiom:graph-binding"],
  "set-dispatch-mode": ["axiom:graph-update", "protocol:dispatch"],
  "copy-dispatch-bindings": ["axiom:graph-copy", "axiom:graph-binding", "protocol:dispatch"],
  "set-waiting-capacity": ["axiom:graph-update", "axiom:admission"],
  "replace-connection-mode": ["axiom:graph-update", "axiom:graph-binding"]
};
var elementSteps = {
  join: { title: "join", description: "Each branch crosses the connector to the receiver, where its sender and invocation ID join the set for the original request. When every attached branch has arrived, release one continuation; a set still incomplete at the timeout is dropped, naming its missing branches. The set is volatile across receiver failures.", primitives: ["request-set", "set-complete", "workload", "fault", "calendar", "offer"] },
  "buffer-shared": { title: "shared buffer", description: "Accept an offer while fewer than capacity items are held, counting items in transfer, and release its sender. When full, block the sender until an item leaves, drop the new item, or drop the oldest item not yet under way.", primitives: ["fifo-buffer", "offer"] },
  "buffer-receiver": { title: "receiver buffer", description: "Hold the items bound to one receiving attachment, first in, first out, with its own capacity and its own policy when full.", primitives: ["fifo-buffer", "offer"] },
  "distribute-all": { title: "distribute to all", description: "Select every bound receiving attachment; each gets its own copy.", primitives: ["graph-binding"] },
  "distribute-matching": { title: "distribute to matching", description: "Select every receiving attachment whose static subscription accepts the event topic.", primitives: ["graph-binding", "topic-match"] },
  "distribute-one-ready": { title: "distribute to one ready", description: "Visit receiving attachments in order from the last selection and choose the first that can take the item now. With one possible receiver the item is bound to it on acceptance.", primitives: ["graph-binding", "admission"] },
  transfer: { title: "transfer", description: "Deliver after the declared latency and any network time; transfers of different items overlap. Each delivery uses a fresh causal invocation of the receiving input.", primitives: ["calendar", "offer"] },
  "deliver-reject": { title: "deliver or reject", description: "Offer the item to the receiver; a receiver that cannot admit it drops it, counted by this connector.", primitives: ["admission", "offer"] },
  "deliver-wait": { title: "deliver when ready", description: "Keep the item at the head until the receiver\u2019s capacity changes, then offer it again.", primitives: ["admission", "fifo-buffer"] },
  "deliver-poll": { title: "deliver by polling", description: "Keep the item at the head and check the receiver again after each retry interval until admitted.", primitives: ["calendar", "admission", "fifo-buffer"] },
  reply: { title: "reply", description: "Bind the caller\u2019s return port to the request and make a timed offer to the callee. Accept the first causally matching event on the callee\u2019s reply port and send it only to that caller, as a continuation that needs no waiting place. A waiting caller holds its instance and stops with status failed on a callee failure or timeout; a continuing caller gets no continuation.", primitives: ["call-identity", "offer", "calendar", "admission"] }
};
function elementStepId(element) {
  switch (element.element) {
    case "buffer":
      return `buffer-${element.scope}`;
    case "distribute":
      return `distribute-${element.to}`;
    case "deliver":
      return `deliver-${element.whenBusy}`;
    default:
      return element.element;
  }
}
var elementLinks = (elements) => elements.map((element) => `connector-element:${elementStepId(element)}`);
function addNamedType(type, add) {
  const root = `connector-type:${type.id}`;
  const roles = type.roles.map((role3) => {
    const id3 = `${root}:role:${role3.id}`;
    add(id3, "port", `${role3.id} \xB7 ${role3.direction} \xB7 ${role3.event}`, role3, ["axiom:graph-binding", "axiom:offer"]);
    return id3;
  });
  const behavior2 = type.elements ? elementLinks(connectorElements(type)) : [`named-protocol:${type.kind}`];
  const label = connectorLabel({ kind: type.kind, elements: connectorElements(type) });
  add(root, "connector-type", `${type.id} \xB7 ${label}`, type, [...roles, ...behavior2], true);
}
function addNamedInstance(root, connector2, add, memberLink, context, atRoot = false) {
  const type = `connector-type:${connector2.type}`;
  const attachments = connector2.attachments.map((attachment2, index) => {
    const id3 = `${root}:attachment:${index}`;
    add(
      id3,
      "attachment",
      `${attachment2.role} \xB7 ${attachment2.endpoint}`,
      attachment2,
      [memberLink(attachment2.endpoint), `${type}:role:${attachment2.role}`, "axiom:graph-binding"]
    );
    return id3;
  });
  add(root, "connector-instance", `${connector2.id} \xB7 ${connector2.type}`, connector2, [type, ...attachments, ...context], atRoot);
}
var observationId = (workload2, observation2) => `workload:${workload2}:observation:${observation2}`;
function addAssemblyDefinition(template2, add) {
  const root = `assembly-definition:${template2.id}`;
  const members2 = /* @__PURE__ */ new Map();
  const children = [];
  const addChild = (name, kind2, title, data, links) => {
    const id3 = `${root}:${kind2}:${name}`;
    add(id3, kind2, title, data, links);
    children.push(id3);
    return id3;
  };
  for (const role3 of template2.hostRoles) addChild(role3, "host-role", `${role3} \xB7 host role`, { role: role3 }, ["axiom:graph-members"]);
  for (const member of template2.instances) {
    const id3 = addChild(member.id, "instance", member.id, member, [`component:${member.type}`, `${root}:host-role:${member.host}`]);
    members2.set(member.id, id3);
  }
  for (const member of template2.assemblies ?? []) {
    const id3 = addChild(
      member.id,
      "assembly",
      member.id,
      member,
      [`assembly-definition:${member.definition}`, ...Object.values(member.hosts).map((role3) => `${root}:host-role:${role3}`)]
    );
    members2.set(member.id, id3);
  }
  const memberOf2 = (endpoint) => members2.get(endpoint.split(".")[0]);
  for (const port2 of [...template2.inputs, ...template2.outputs]) {
    addChild(port2.id, "port", `${port2.id} \xB7 ${port2.event}`, port2, [memberOf2("to" in port2 ? port2.to : port2.from), "axiom:offer"]);
  }
  for (const wire of template2.connections) {
    addChild(wire.id, "connection", wire.id, wire, [memberOf2(wire.from), memberOf2(wire.to), `protocol:${wire.mode}`]);
  }
  for (const connector2 of template2.connectorInstances ?? []) {
    const id3 = `${root}:connector-instance:${connector2.id}`;
    addNamedInstance(id3, connector2, add, memberOf2, []);
    children.push(id3);
  }
  add(root, "assembly-definition", `Library definition \xB7 ${template2.label ?? template2.id}`, template2, children, true);
}
function buildDefinitionGraph(elaborated, authored2) {
  const { model, controllers } = elaborated;
  const network = PhysicalNetwork.forModel(model);
  const networkPorts = physicalPorts(model);
  function transit(from, to, control = false) {
    return physicalRoute(network, networkPorts, from, to, control)?.map((hop) => `network-link:${hop.id}`) ?? [];
  }
  const index = /* @__PURE__ */ new Map();
  const roots = [];
  const add = (id3, kind2, title, data, children, root = false) => {
    index.set(id3, { id: id3, kind: kind2, title, data, children: [...new Set(children)] });
    if (root) roots.push(id3);
  };
  const applied = /* @__PURE__ */ new Map();
  const editKinds = { instances: "instance", connections: "connection", types: "component", connectorInstances: "connector-instance" };
  for (const application of elaborated.applications) {
    const key = `tactic-application:${application.id}`;
    const affected = application.edits.map((edit) => `${editKinds[edit.collection]}:${edit.id}`);
    add(
      key,
      "tactic-application",
      `Applied ${tacticDefinitions[application.request.id].label.toLowerCase()} \xB7 ${application.id}`,
      application,
      [`tactic:${application.request.id}`, ...affected],
      true
    );
    for (const id3 of new Set(affected)) applied.set(id3, [...applied.get(id3) ?? [], key]);
  }
  const ruleNodes = (owner2, kind2, rules) => rules.map((rule, position) => {
    const id3 = `${owner2}:${kind2}:${rule.id ?? position}`;
    const primitives = [...rulePrimitives[rule.kind]];
    if (rule.kind === "replace-connection-mode" && "mode" in rule) primitives.push(`protocol:${rule.mode}`);
    add(id3, kind2, (rule.id ?? rule.kind).replaceAll("-", " "), rule, primitives);
    return id3;
  });
  for (const [id3, entry] of Object.entries(kernelAxioms)) add(`axiom:${id3}`, "axiom", entry.title, entry, []);
  for (const [id3, entry] of Object.entries(routerAxioms)) {
    add(`axiom:routing:${id3}`, "axiom", entry.title, entry, id3 === "random" ? ["axiom:draw"] : []);
  }
  for (const [mode, protocol2] of Object.entries(connectorProtocols)) {
    add(`protocol:${mode}`, "protocol", `${mode} connector protocol`, protocol2, ["axiom:offer", "axiom:admission", "axiom:calendar"], true);
  }
  for (const [id3, step] of Object.entries(elementSteps)) {
    add(`connector-element:${id3}`, "connector-operation", step.title, step, step.primitives.map((primitive) => `axiom:${primitive}`));
  }
  for (const [kind2, protocol2] of Object.entries(namedConnectorProtocols)) {
    add(
      `named-protocol:${kind2}`,
      "protocol",
      `${protocol2.label} protocol`,
      protocol2,
      elementLinks(presetElements(kind2)),
      true
    );
  }
  for (const type of authored2.connectorTypes ?? []) addNamedType(type, add);
  for (const [name, definition] of Object.entries(routingLibrary)) {
    add(`library:${name}`, "routing", name.replaceAll("-", " "), definition, routingChildren(definition), true);
  }
  for (const route3 of controllers) add(route3.id, "routing", `Routing at ${route3.output}`, route3, routingChildren(route3.definition));
  for (const type of model.types) {
    const key = `component:${type.id}`;
    add(
      key,
      "component",
      `${type.id} behavior`,
      type,
      [
        "axiom:state",
        "axiom:event-order",
        "axiom:execution",
        "axiom:timer",
        "axiom:draw",
        ...applied.get(key) ?? [],
        ...controllers.filter((route3) => route3.type === type.id).map((route3) => route3.id)
      ],
      true
    );
  }
  const { occurrences, assemblySourceMap } = elaborated;
  for (const instance of model.instances) {
    const key = `instance:${instance.id}`;
    const source = assemblySourceMap.instances[instance.id];
    const containingAssembly = source?.scope.length ? [`assembly:${source.scope.join("/")}`] : [];
    const original = source?.generated ? [`instance:${source.generated.sourceId}`] : [];
    add(
      key,
      "instance",
      instance.id,
      { ...instance, ...source && { source } },
      [
        `component:${instance.type}`,
        `host:${instance.host}`,
        ...containingAssembly,
        ...original,
        ...applied.get(key) ?? [],
        ...controllers.filter((route3) => route3.instance === instance.id).map((route3) => route3.id)
      ],
      !containingAssembly.length
    );
  }
  for (const host2 of model.hosts) add(`host:${host2.id}`, "host", `${host2.id} host`, host2, ["axiom:fault", "axiom:energy", "axiom:admission"]);
  for (const link2 of model.networkLinks ?? []) {
    add(
      `network-link:${link2.id}`,
      "network-link",
      `${link2.id} \xB7 physical link`,
      link2,
      [`host:${link2.from}`, `host:${link2.to}`, "axiom:network-route", "axiom:network-serialization"],
      true
    );
  }
  if (usesSites(model)) for (const lane of network.directions) {
    const device = lane.device ? [`host:${lane.device}`] : [];
    add(
      `network-link:${lane.id}`,
      "network-link",
      `${lane.id} \xB7 ${lane.device ? "outgoing lane" : "site link direction"}`,
      lane,
      [...device, "axiom:network-route", "axiom:network-serialization"],
      true
    );
  }
  for (const connection of model.connections) {
    const key = `connection:${connection.id}`;
    const route3 = `route:${connection.from}`;
    const source = assemblySourceMap.connections[connection.id];
    const containingAssembly = source?.scope.length ? [`assembly:${source.scope.join("/")}`] : [];
    const original = source?.generated ? [`connection:${source.generated.sourceId}`] : [];
    const returning = connectionControl(connection, controllers.find((item) => item.output === connection.from));
    add(
      key,
      "connection",
      connection.id,
      { ...connection, ...source && { source } },
      [
        `protocol:${connection.mode}`,
        `instance:${connection.from.split(".")[0]}`,
        `instance:${connection.to.split(".")[0]}`,
        ...transit(connection.from, connection.to),
        ...returning ? transit(connection.to, connection.from, true) : [],
        ...containingAssembly,
        ...original,
        ...applied.get(key) ?? [],
        ...index.has(route3) ? [route3] : []
      ],
      !containingAssembly.length
    );
  }
  const authoredWorkloads = new Map(authored2.workloads.map((workload2) => [workload2.id, workload2]));
  for (const workload2 of model.workloads) {
    const source = authoredWorkloads.get(workload2.id);
    const observations = (workload2.observations ?? []).map((observation2) => {
      const id3 = observationId(workload2.id, observation2.id);
      const output = source?.observations?.find((item) => item.id === observation2.id)?.output ?? observation2.output;
      const resolution = output !== observation2.output ? { resolvedOutput: observation2.output } : {};
      add(
        id3,
        "observation",
        `${observation2.id} \xB7 ${output}`,
        { ...observation2, output, ...resolution, deadlineMs: observation2.deadlineMs ?? workload2.deadlineMs },
        ["axiom:workload", "axiom:milestone-observation", `instance:${observation2.output.split(".")[0]}`]
      );
      return id3;
    });
    add(
      `workload:${workload2.id}`,
      "workload",
      `${workload2.id} workload`,
      workload2,
      ["axiom:workload", `instance:${workload2.target.split(".")[0]}`, `instance:${workload2.completion.split(".")[0]}`, ...observations],
      true
    );
  }
  for (const [id3, definition] of Object.entries(styleProfiles)) {
    const key = `style:${id3}`;
    add(key, "style", definition.label, definition, ruleNodes(key, "constraint", definition.rules), true);
  }
  for (const [id3, definition] of Object.entries(tacticDefinitions)) {
    const key = `tactic:${id3}`;
    const effects = definition.consequences.map((consequence, position) => {
      const effect = `${key}:consequence:${position}`;
      add(effect, "consequence", consequence.metric.replaceAll("-", " "), consequence, ["axiom:compare-evidence"]);
      return effect;
    });
    add(key, "tactic", definition.label, definition, [
      ...ruleNodes(key, "constraint", definition.applicability),
      ...ruleNodes(key, "rewrite", definition.operations),
      ...effects
    ], true);
  }
  const templates = new Map(authored2.assemblyLibrary?.map((template2) => [template2.id, template2]) ?? []);
  for (const template2 of templates.values()) addAssemblyDefinition(template2, add);
  const byScope = new Map(occurrences.map((occurrence2) => [occurrence2.id, occurrence2]));
  const namedByScope = /* @__PURE__ */ new Map();
  for (const connector2 of elaborated.namedConnectors) {
    const scope = connector2.scope.join("/");
    const occurrence2 = byScope.get(scope);
    const id3 = `connector-instance:${connector2.reference}`;
    const context = occurrence2 ? [`assembly-definition:${occurrence2.definition}:connector-instance:${connector2.id}`] : [];
    const links = namedTransportLegs(connector2).flatMap(({ from, to, control }) => transit(from.endpoint, to.endpoint, Boolean(control)));
    addNamedInstance(id3, connector2, add, (endpoint) => `instance:${endpoint.split(".")[0]}`, [...context, ...links], !scope);
    namedByScope.set(scope, [...namedByScope.get(scope) ?? [], id3]);
  }
  for (const occurrence2 of occurrences) {
    const id3 = `assembly:${occurrence2.id}`;
    const ports = [...occurrence2.inputs, ...occurrence2.outputs].map((port2) => {
      const portId = `${id3}.${port2.id}`;
      add(portId, "port", `${port2.id} \xB7 ${port2.event}`, port2, [`instance:${port2.address.split(".")[0]}`, "axiom:offer"]);
      return portId;
    });
    const immediate = occurrences.filter((child) => child.scope.length === occurrence2.scope.length + 1 && child.id.startsWith(`${occurrence2.id}/`));
    const actors = Object.entries(assemblySourceMap.instances).filter(([, source]) => source.scope.join("/") === occurrence2.id).map(([name]) => `instance:${name}`);
    const links = Object.entries(assemblySourceMap.connections).filter(([, source]) => source.scope.join("/") === occurrence2.id).map(([name]) => `connection:${name}`);
    add(
      id3,
      "assembly",
      `${occurrence2.id} \xB7 ${occurrence2.label ?? occurrence2.definition}`,
      { occurrence: occurrence2, definition: templates.get(occurrence2.definition) },
      [
        ...ports,
        ...immediate.map((item) => `assembly:${item.id}`),
        ...actors,
        ...links,
        ...namedByScope.get(occurrence2.id) ?? [],
        `assembly-definition:${occurrence2.definition}`
      ],
      occurrence2.scope.length === 1
    );
  }
  for (const claim of authored2.styleClaims ?? []) {
    const children = [`style:${claim.profile}`, `assembly:${claim.inAssembly ?? ""}`].filter((id3) => index.has(id3));
    add(`style-claim:${claim.id}`, "style", `Claim ${claim.id}`, claim, children, true);
  }
  return { roots, nodes: [...index.values()] };
}
function traceDefinitionIds(entry, nodes) {
  const { definition = "", subject, request } = entry;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const observations = request ? entry.observations?.map((observation2) => observationId(request.split(":")[0], observation2.id)) ?? [] : [];
  const exact = [definition, `connection:${definition}`, `workload:${definition}`, `host:${subject}`, `instance:${subject.split(".")[0]}`, ...observations];
  const linked = exact.filter((id3) => byId.has(id3));
  const applications = linked.flatMap((id3) => byId.get(id3).children.filter((child) => byId.get(child)?.kind === "tactic-application"));
  return [.../* @__PURE__ */ new Set([...linked, ...applications])];
}

// js/architecture-studio/reliability.ts
var MAX_FAULT_DOMAINS = 6;
function hostStates(hosts) {
  const rates = hosts.map((host2) => ({ failure: 1 / host2.mttfMs, repair: 1 / host2.mttrMs }));
  return Array.from({ length: 2 ** hosts.length }, (_, mask) => {
    let stationary = 1;
    const transitions = rates.map(({ failure, repair }, bit) => {
      const up = (mask & 1 << bit) !== 0;
      stationary *= (up ? repair : failure) / (failure + repair);
      return { to: mask ^ 1 << bit, rate: up ? failure : repair };
    });
    return { stationary, transitions };
  });
}
function solve(rows2) {
  const size = rows2.length;
  for (let column = 0; column < size; column += 1) {
    let best = column;
    for (let row4 = column + 1; row4 < size; row4 += 1) {
      if (Math.abs(rows2[row4][column]) > Math.abs(rows2[best][column])) best = row4;
    }
    [rows2[column], rows2[best]] = [rows2[best], rows2[column]];
    const pivot = rows2[column][column];
    if (!Number.isFinite(pivot) || Math.abs(pivot) <= Number.EPSILON * size) return null;
    for (let entry = column; entry <= size; entry += 1) rows2[column][entry] /= pivot;
    for (let row4 = column + 1; row4 < size; row4 += 1) {
      const factor = rows2[row4][column];
      for (let entry = column; entry <= size; entry += 1) rows2[row4][entry] -= factor * rows2[column][entry];
    }
  }
  const solution = new Array(size);
  for (let row4 = size - 1; row4 >= 0; row4 -= 1) {
    let value = rows2[row4][size];
    for (let column = row4 + 1; column < size; column += 1) value -= rows2[row4][column] * solution[column];
    if (!Number.isFinite(value) || value < 0) return null;
    solution[row4] = value;
  }
  return solution;
}
function passageTimes(states, from) {
  const indices = new Map(from.map((state, index) => [state, index]));
  const rows2 = from.map((state, index) => {
    const row4 = new Array(from.length + 1).fill(0);
    row4[index] = 1;
    const transitions = states[state].transitions;
    const total = transitions.reduce((rate, next) => rate + next.rate, 0);
    row4[from.length] = 1 / total;
    for (const next of transitions) {
      const other = indices.get(next.to);
      if (other !== void 0) row4[other] -= next.rate / total;
    }
    return row4;
  });
  const values = solve(rows2);
  return values && new Map(from.map((state, index) => [state, values[index]]));
}
function steadyOutageDuration(states, ready, repair) {
  let entryRate = 0;
  let weightedDuration = 0;
  for (const source of ready) {
    for (const transition of states[source].transitions) {
      const duration2 = repair.get(transition.to);
      if (duration2 === void 0) continue;
      const flux = states[source].stationary * transition.rate;
      entryRate += flux;
      weightedDuration += flux * duration2;
    }
  }
  const mean = weightedDuration / entryRate;
  return Number.isFinite(mean) ? mean : null;
}
function analyzeServiceLaws(model, connectors, network) {
  const faultable = model.hosts.filter((host2) => host2.mttfMs !== null);
  const absent = { availability: null, mttfMs: null, mttrMs: null };
  if (faultable.length > MAX_FAULT_DOMAINS) {
    return model.workloads.map(({ id: id3 }) => ({ id: id3, ...absent, status: "exceeds-state-limit" }));
  }
  const bits = new Map(faultable.map(({ id: id3 }, bit) => [id3, bit]));
  const reachable = compileReachability(model, connectors, network);
  const states = hostStates(faultable);
  const crashable = new Set(model.instances.flatMap(({ id: id3, mttfMs }) => typeof mttfMs === "number" ? [id3] : []));
  const withoutCrashable = (instance) => !crashable.has(instance);
  const types = new Map(model.types.map((type) => [type.id, type]));
  const spareInputs = model.instances.flatMap((instance) => instance.standby ? (types.get(instance.type)?.inputs ?? []).map((port2) => `${instance.id}.${port2.id}`) : []);
  const allUp = () => true;
  return model.workloads.map(({ id: id3, target, completion, requestClass }) => {
    if (spareInputs.some((input) => reachable(target, input, allUp, requestClass))) {
      return { id: id3, ...absent, status: "warm-spare" };
    }
    const ready = [];
    const down = [];
    let dependsOnCrashes = false;
    for (const mask of states.keys()) {
      const up = (host2) => {
        const bit = bits.get(host2);
        return bit === void 0 || (mask & 1 << bit) !== 0;
      };
      const isReady = reachable(target, completion, up, requestClass);
      if (crashable.size && isReady !== reachable(target, completion, up, requestClass, withoutCrashable)) dependsOnCrashes = true;
      (isReady ? ready : down).push(mask);
    }
    if (dependsOnCrashes) return { id: id3, ...absent, status: "covers-host-failures-only" };
    if (!down.length || !ready.length) {
      return { id: id3, ...absent, availability: down.length ? 0 : 1, status: "calculated" };
    }
    const availability = Math.min(1, ready.reduce((sum, mask) => sum + states[mask].stationary, 0));
    const firstLoss = passageTimes(states, ready);
    const restore = passageTimes(states, down);
    const mttfMs = firstLoss?.get(states.length - 1) ?? null;
    const mttrMs = restore && steadyOutageDuration(states, ready, restore);
    const status = mttfMs === null || mttrMs === null ? "numerically-ill-conditioned" : "calculated";
    return { id: id3, availability, mttfMs, mttrMs, status };
  });
}

// js/architecture-studio/sweep.ts
var MAX_CELLS = 80;
function countReplicas(model, scale) {
  if (!scale) return 1;
  const template2 = model.instances.find((instance) => instance.id === scale.instanceId);
  const ingress = model.connections.find((connection) => connection.id === scale.ingressConnectionId);
  const message = "Choose a single-delivery ingress to the replica template or a dispatch pool of the same component type and input.";
  if (!template2 || !ingress) throw new Error(message);
  const [target, input] = ingress.to.split(".");
  const group = model.connections.filter((connection) => connection.from === ingress.from);
  const compatibleTargets = new Set(model.instances.filter((instance) => instance.type === template2.type).map((instance) => `${instance.id}.${input}`));
  if (target !== template2.id || ingress.mode !== "dispatch" && group.length !== 1 || group.some((connection) => !compatibleTargets.has(connection.to))) throw new Error(message);
  return group.length;
}
function validateSweep(model, sweep) {
  if (!model.workloads.some((workload2) => workload2.id === sweep.workloadId)) throw new Error("Choose a workload to vary.");
  const replicas = [...new Set(sweep.replicaCounts)];
  const rates = [...new Set(sweep.offeredRates)];
  const policies = sweep.policies?.length ? [...new Set(sweep.policies)] : [null];
  if (!replicas.length || replicas.some((count) => !Number.isSafeInteger(count) || count < 1 || count > 64)) {
    throw new Error("Enter replica counts between 1 and 64.");
  }
  if (!rates.length || rates.some((rate) => !Number.isFinite(rate) || rate <= 0)) {
    throw new Error("Enter positive finite offered rates in requests per second.");
  }
  if (replicas.length * rates.length * policies.length > MAX_CELLS) {
    throw new Error(`Use up to ${MAX_CELLS} experiment cells in one sweep.`);
  }
  if ((replicas.some((count) => count > 1) || policies[0] !== null) && !sweep.scale) {
    throw new Error("Specify the replica template and its ingress connector to vary replicas or routing.");
  }
  const existingReplicas = countReplicas(model, sweep.scale);
  if (Math.min(...replicas) < existingReplicas) {
    throw new Error(`The selected ingress already has ${existingReplicas} replicas. Sweeps add replicas. To test a smaller pool, remove replicas in a separate design.`);
  }
  if (sweep.scale && Math.max(...replicas) - existingReplicas > sweep.scale.hosts.length) {
    throw new Error("Supply one host for each additional replica in the largest configuration.");
  }
  const { minimumOnTimeFraction, maximumP95Ms, minimumCompletionRateFraction } = sweep.targets ?? {};
  for (const target of [minimumOnTimeFraction, minimumCompletionRateFraction]) {
    if (target !== void 0 && (!Number.isFinite(target) || target < 0 || target > 1)) {
      throw new Error("Fraction targets must be between zero and one.");
    }
  }
  if (maximumP95Ms !== void 0 && (!Number.isFinite(maximumP95Ms) || maximumP95Ms < 0)) {
    throw new Error("The latency target must be finite and nonnegative.");
  }
  return { replicas, rates, policies, existingReplicas };
}
function uniqueId(base, existing) {
  const used = new Set(existing);
  const prefix = base.slice(0, 32);
  let index = 1;
  while (used.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}
function scaleModel(model, scale, additional) {
  if (!scale || additional === 0) return model;
  const ids = model.instances.map((instance) => instance.id);
  const replicas = scale.hosts.slice(0, additional).map((host2) => {
    const id3 = uniqueId(scale.instanceId, ids);
    ids.push(id3);
    return { id: id3, host: host2 };
  });
  return planTactic(model, {
    id: "replicate-and-distribute",
    instanceId: scale.instanceId,
    ingressConnectionId: scale.ingressConnectionId,
    replicas,
    requireDistinctHosts: scale.requireDistinctHosts
  }).after;
}
function selectPolicy(model, sourceId, policy2) {
  const ingress = model.connections.find((connection) => connection.id === sourceId);
  if (!ingress) throw new Error("The selected ingress connector is missing.");
  const [actorId, output] = ingress.from.split(".");
  const actor = model.instances.find((instance) => instance.id === actorId);
  const original = model.types.find((type2) => type2.id === actor.type);
  const previous = original.routes?.find((route3) => route3.output === output);
  const typeId = uniqueId(`${original.id}-sweep`, model.types.map((type2) => type2.id));
  const type = {
    ...original,
    id: typeId,
    routes: [...(original.routes ?? []).filter((route3) => route3.output !== output), { ...previous, output, policy: policy2 }]
  };
  return {
    ...model,
    types: [...model.types, type],
    instances: model.instances.map((instance) => instance.id === actorId ? { ...instance, type: typeId } : instance),
    connections: model.connections.map((connection) => connection.from === ingress.from ? { ...connection, mode: "dispatch" } : connection)
  };
}
function compare(evidence, sampling) {
  const { point: point2, minimum, interval, label, uncertainty } = evidence;
  if (point2 === null) return `${label} has no eligible observations.`;
  if (sampling === "deterministic") return point2 < minimum ? "missed" : "met";
  if (interval?.low == null || interval.high == null) {
    return uncertainty ?? `${label} has no supported interval across the replications.`;
  }
  if (interval.high < minimum) return "missed";
  if (interval.low >= minimum) return "met";
  return `${label} has a replication interval that crosses the target.`;
}
function classify(row4, workload2, targets) {
  const comparisons = [];
  if (targets?.minimumOnTimeFraction !== void 0) {
    comparisons.push({
      label: "On-time completion fraction",
      point: row4.onTimeFraction,
      minimum: targets.minimumOnTimeFraction,
      interval: workload2.successfulDeadlineProbability ?? workload2.deadlineProbability
    });
  }
  if (targets?.maximumP95Ms !== void 0) {
    comparisons.push({
      label: "95th percentile",
      point: row4.p95Ms === null ? null : -row4.p95Ms,
      minimum: -targets.maximumP95Ms,
      uncertainty: "The observed 95th percentile has no supported population bound."
    });
  }
  if (targets?.minimumCompletionRateFraction !== void 0) {
    const ratio = workload2.completionRateFraction;
    comparisons.push({
      label: "Completion rate fraction",
      point: ratio?.mean ?? null,
      minimum: targets.minimumCompletionRateFraction,
      interval: ratio
    });
  }
  if (!comparisons.length) return { status: "no-targets" };
  const outcomes = comparisons.map((evidence) => compare(evidence, row4.sampling));
  if (outcomes.includes("missed")) return { status: "misses-targets" };
  const unresolvedReasons = outcomes.filter((outcome2) => outcome2 !== "met");
  return unresolvedReasons.length ? { status: "unresolved", unresolvedReasons } : { status: "meets-targets" };
}
function measure(model, sweep, settings2, analyze) {
  try {
    const experiment2 = { ...model.experiment, ...sweep.experiment };
    const workloads2 = model.workloads.map((workload3) => workload3.id === sweep.workloadId ? {
      ...workload3,
      schedule: sweep.schedule ?? "poisson",
      intervalMs: 1e3 / settings2.requestsPerSecond,
      untilMs: experiment2.observationEndMs ?? experiment2.horizonMs
    } : workload3);
    const { simulated } = analyze({ ...model, workloads: workloads2, experiment: experiment2 });
    const workload2 = simulated.workloads.find((source) => source.id === sweep.workloadId);
    const row4 = {
      ...settings2,
      offeredPerSecond: workload2.offeredPerSecond?.mean ?? null,
      throughputPerSecond: workload2.throughputPerSecond?.mean ?? null,
      onTimeFraction: (workload2.successfulDeadlineProbability ?? workload2.deadlineProbability).mean,
      sampling: simulated.sampling,
      p95Evidence: simulated.sampling === "deterministic" ? "deterministic" : "observed-only",
      p95Ms: workload2.latency.p95Ms ?? null,
      energyJ: simulated.energyJ.mean,
      observedWindowEnergyJ: simulated.observedWindowEnergyJ.mean,
      rejections: workload2.rejected ?? null,
      resources: simulated.hosts.map((host2) => ({ id: host2.id, utilization: host2.utilization?.mean ?? null })),
      status: "unresolved"
    };
    return { ...row4, ...classify(row4, workload2, sweep.targets) };
  } catch (error) {
    return {
      ...settings2,
      offeredPerSecond: null,
      throughputPerSecond: null,
      onTimeFraction: null,
      p95Ms: null,
      energyJ: null,
      observedWindowEnergyJ: null,
      rejections: null,
      resources: [],
      status: "unresolved",
      error: error instanceof Error ? error.message : "The experiment could not finish."
    };
  }
}
function runSweep(model, sweep, analyze) {
  const { replicas, rates, policies, existingReplicas } = validateSweep(model, sweep);
  const rows2 = [];
  for (const count of replicas) {
    const scaled = scaleModel(model, sweep.scale, count - existingReplicas);
    for (const policy2 of policies) {
      const candidate = policy2 ? selectPolicy(scaled, sweep.scale.ingressConnectionId, policy2) : scaled;
      for (const requestsPerSecond of rates) {
        rows2.push(measure(candidate, sweep, { replicas: count, requestsPerSecond, policy: policy2 }, analyze));
      }
    }
  }
  const envelope = replicas.flatMap((count) => policies.map((policy2) => {
    const matching = rows2.filter((row4) => row4.replicas === count && row4.policy === policy2 && row4.status === "meets-targets");
    return { replicas: count, policy: policy2, largestObservedRate: matching.length ? Math.max(...matching.map((row4) => row4.requestsPerSecond)) : null };
  }));
  return { workloadId: sweep.workloadId, experiment: { ...model.experiment, ...sweep.experiment }, rows: rows2, envelope };
}

// js/architecture-studio/architecture-review.ts
var isRecord3 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var identifier3 = (value) => typeof value === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(value);
var validText = (value, limit = 2e3) => typeof value === "string" && value.trim().length > 0 && value.length <= limit;
function validCriteria(value) {
  if (!Array.isArray(value) || value.length > 64) return false;
  const ids = /* @__PURE__ */ new Set();
  for (const row4 of value) {
    if (!isRecord3(row4) || !identifier3(row4.id) || ids.has(row4.id)) return false;
    ids.add(row4.id);
    if (row4.markdown !== void 0) {
      if (!validText(row4.markdown, 32e3) || criterionParts.some(({ key }) => row4[key] !== void 0)) return false;
    } else if (!criterionParts.every(({ key }) => validText(row4[key]))) return false;
  }
  return true;
}
function reviewIssues(review) {
  if (review === void 0) return [];
  if (!isRecord3(review)) return [{ path: "review", message: "Provide an architecture review record." }];
  const issues = [];
  for (const [section, schema] of Object.entries(reviewSections)) {
    const { fields, noun } = schema;
    const extensions = "extensions" in schema ? schema.extensions : [];
    const items = review[section];
    if (items === void 0) continue;
    const path2 = `review.${section}`;
    if (!Array.isArray(items) || items.length > 64) {
      issues.push({ path: path2, message: `Use at most 64 records for ${section}.` });
      continue;
    }
    const ids = /* @__PURE__ */ new Set();
    items.forEach((item, index) => {
      const at = `${path2}[${index}]`;
      if (!isRecord3(item) || !identifier3(item.id) || ids.has(item.id)) {
        issues.push({ path: at, message: `Give each ${noun.toLowerCase()} its own identifier.` });
        return;
      }
      ids.add(item.id);
      for (const { key, type, label, required: required5 } of [...fields, ...extensions]) {
        const value = item[key];
        if (value === void 0 && !required5) continue;
        const valid = type === "list" ? Array.isArray(value) && value.length <= 64 && value.every(identifier3) && new Set(value).size === value.length : type === "integer" ? typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 64 : type === "story" ? isRecord3(value) && storyParts.every(({ key: key2 }) => validText(value[key2])) : type === "criteria" ? validCriteria(value) : type === "markdown" ? validText(value, 32e3) : type === "metric" ? typeof value === "string" && Object.hasOwn(scenarioMetrics, value) : type === "number" ? typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e12 && (key !== "deadlineMs" || value >= 1e-6) && (key !== "threshold" || !["on-time", "readiness"].includes(String(item.metric)) || value <= 100) : type === "text" ? validText(value) : identifier3(value);
        if (!valid) issues.push({ path: `${at}.${key}`, message: `Check \u201C${label}\u201D on ${item.id}.` });
      }
    });
  }
  return issues;
}
function assessArchitectureReview(model) {
  const { modules = [], scenarios = [], decisions = [] } = model.review ?? {};
  const findings = [];
  const add = (section, id3, message) => findings.push({ section, id: id3, message });
  const byId = new Map(modules.map((item) => [item.id, item]));
  const types = new Set(model.types.map((type) => type.id));
  const goals = new Map(scenarios.map((item) => [item.id, item]));
  function checkChain(section, item, items, next, relation) {
    let current = item;
    const visited = /* @__PURE__ */ new Set([item.id]);
    while (current) {
      const target = next(current);
      if (!target) return;
      if (visited.has(target)) return add(section, item.id, `${relation} contains a cycle through ${target}.`);
      visited.add(target);
      current = items.get(target);
      if (!current) return add(section, item.id, `${relation} refers to missing ${target}.`);
    }
  }
  for (const item of modules) {
    checkChain("modules", item, byId, (row4) => row4.parent, "Module decomposition");
    checkChain("modules", item, byId, (row4) => row4.specializes, "Module specialization");
    for (const id3 of item.realizes ?? []) if (!types.has(id3)) add("modules", item.id, `Component type ${id3} is not defined in Components.`);
    for (const id3 of item.uses ?? []) {
      const other = byId.get(id3);
      if (!other) add("modules", item.id, `Module ${id3} is missing.`);
      else if (item.layer !== void 0 && other.layer !== void 0 && !(other.layer === item.layer || other.layer === item.layer - 1)) {
        add("modules", item.id, `${item.id} on layer ${item.layer} uses ${id3} on layer ${other.layer}. Strict layering permits peers and the next layer down.`);
      }
    }
  }
  for (const scenario of scenarios) {
    checkChain("scenarios", scenario, goals, (row4) => row4.parent, "Utility tree");
    if (scenario.requirement && !model.review?.requirements?.some((item) => item.id === scenario.requirement)) {
      add("scenarios", scenario.id, `Functional requirement ${scenario.requirement} is missing.`);
    }
    const load = model.workloads.find((row4) => row4.id === scenario.workload);
    if (scenario.workload && !load) add("scenarios", scenario.id, `Workload ${scenario.workload} is missing.`);
    else if (scenario.milestone && !load?.observations?.some((row4) => row4.id === scenario.milestone)) {
      add("scenarios", scenario.id, `Choose a workload that observes ${scenario.milestone}.`);
    }
  }
  for (const decision of decisions) {
    if (decision.driver && !goals.has(decision.driver)) add("decisions", decision.id, `Driving scenario ${decision.driver} is missing.`);
  }
  return findings;
}

// js/architecture-studio/capacity.ts
function capacityBounds(demands) {
  const ids = /* @__PURE__ */ new Set();
  const resources = demands.map(({ id: id3, parallelism, visits, demandMs }) => {
    if (!id3 || ids.has(id3) || !Number.isSafeInteger(parallelism) || parallelism < 1 || !Number.isFinite(visits) || visits < 0 || !Number.isFinite(demandMs) || demandMs < 0) {
      throw new Error("Use distinct resource identifiers, positive parallelism, and finite nonnegative visits and demand.");
    }
    ids.add(id3);
    const occupancyMs = demandMs * visits;
    const upperPerSecond = occupancyMs > 0 ? parallelism * 1e3 / occupancyMs : null;
    if (!Number.isFinite(occupancyMs) || upperPerSecond !== null && !Number.isFinite(upperPerSecond)) {
      throw new Error(`The assumed demand for ${id3} exceeds the supported numerical range.`);
    }
    return { id: id3, occupancyMs, upperPerSecond };
  });
  const upper = Math.min(Infinity, ...resources.map((resource) => resource.upperPerSecond ?? Infinity));
  const limiting = resources.filter((resource) => resource.upperPerSecond === upper).map((resource) => resource.id);
  return { resources, upperPerSecond: Number.isFinite(upper) ? upper : null, limiting };
}

// js/architecture-studio/analysis.ts
function eventTypeOrder(model) {
  return EventTypeOrder.of(model);
}
function printDesignDsl(model) {
  return printArchitectureDsl(model, documentView);
}
function parseDesignDsl(source) {
  return parseDocument(source, validateArchitecture);
}
function applyArchitectureDsl(model, view, source) {
  return applyViewSource(model, view, source, validateArchitecture);
}
var ArchitectureModelError = class extends Error {
  issues;
  constructor(issues) {
    const first2 = issues[0];
    super(`${first2.path}: ${first2.message}`);
    this.name = "ArchitectureModelError";
    this.issues = issues;
  }
};
function validateArchitecture(model, { forRun = false } = {}) {
  try {
    requireModel(model, forRun);
    return [];
  } catch (error) {
    if (error instanceof ArchitectureModelError) return error.issues;
    throw error;
  }
}
function requireModel(model, forRun = false) {
  if (!model || typeof model !== "object" || !("version" in model) || model.version !== 1) {
    throw new ArchitectureModelError(validateModel(model, { forRun }));
  }
  const authored2 = model;
  let expansion;
  try {
    expansion = elaborateDesign(authored2);
  } catch (error) {
    if (error instanceof AssemblyModelError || error instanceof TacticApplicationError) throw new ArchitectureModelError([...error.issues]);
    throw error;
  }
  const order = EventTypeOrder.of(authored2);
  const issues = validateFlatModel(expansion.model, { forRun, order });
  if (issues.length) throw new ArchitectureModelError(issues.map((issue) => authoredModelIssue(issue, expansion)));
  const rules = [
    ...validateRouting(expansion.model),
    ...styleClaimIssues(authored2),
    ...networkIssues(expansion.model),
    ...reviewIssues(authored2.review),
    ...authoredSpareIssues(authored2)
  ];
  const { active: namedConnectors, issues: connectorIssues } = compileNamedConnectors(authored2, expansion, forRun);
  rules.push(...connectorIssues);
  if (rules.length) throw new ArchitectureModelError(rules);
  const executable = expansion.model;
  const network = PhysicalNetwork.forModel(executable);
  if (forRun) {
    const rulesByType = order.declared ? authoredRuleIssues(eventFlowIssues(executable, namedConnectors, order), expansion, authored2) : [];
    const paths = [
      ...rulesByType,
      ...eventSizeIssues(executable, order),
      ...networkPathIssues(network, executable, namedConnectors, expansion.sourceMap.connections)
    ];
    if (paths.length) throw new ArchitectureModelError(paths);
  }
  return { ...expansion, namedConnectors, network };
}
function authoredSpareIssues(authored2) {
  return authored2.instances.flatMap((instance, index) => instance.standby === void 0 ? [] : [{ path: `instances[${index}].standby`, message: "Only a replica that Replicate and distribute adds can be a warm spare." }]);
}
function authoredModelIssue(issue, { model, sourceMap }) {
  const match = /^(connections|instances)\[(\d+)\](.*)$/.exec(issue.path);
  let path2 = issue.path;
  if (match) {
    const collection = match[1];
    const record3 = model[collection][Number(match[2])];
    const origin = record3 && sourceMap[collection][record3.id];
    if (origin) path2 = origin.generated ? origin.path : origin.path + match[3];
  }
  const missing = issue.missingHandler;
  if (!missing) return { ...issue, path: path2 };
  return missingHandlerIssue(path2, authoredEndpoint(missing.endpoint, sourceMap), missing.typeId, missing.portId, missing.event);
}
function authoredEndpoint(address, sourceMap) {
  const [instance, port2] = address.split(".");
  const origin = sourceMap.instances[instance];
  return origin ? `${origin.reference}.${port2}` : address;
}
function authoredRuleIssues(issues, { sourceMap }, authored2) {
  const unique = /* @__PURE__ */ new Map();
  for (const issue of issues) {
    const { endpoint, typeId, portId, event } = issue.missingRule ?? issue.ambiguousRule;
    const index = authored2.types.findIndex((type) => type.id === typeId);
    const path2 = index < 0 ? issue.path : `types[${index}].handlers`;
    const at = authoredEndpoint(endpoint, sourceMap);
    const mapped2 = issue.ambiguousRule ? ambiguousRuleIssue(path2, at, typeId, portId, event, issue.ambiguousRule.handlers, issue.ambiguousRule.guards) : missingRuleIssue(path2, at, typeId, portId, event);
    unique.set(mapped2.message, mapped2);
  }
  return [...unique.values()];
}
function styleClaimIssues({ styleClaims }) {
  if (styleClaims === void 0) return [];
  if (!Array.isArray(styleClaims) || styleClaims.length > 32) {
    return [{ path: "styleClaims", message: "Enter up to 32 style claims." }];
  }
  const used = /* @__PURE__ */ new Set();
  const issues = [];
  for (const [index, claim] of styleClaims.entries()) {
    const path2 = `styleClaims[${index}]`;
    if (!claim || typeof claim.id !== "string" || !claim.id || used.has(claim.id)) {
      issues.push({ path: `${path2}.id`, message: "Enter a unique style claim identifier." });
      continue;
    }
    used.add(claim.id);
    if (typeof claim.profile !== "string" || !claim.roles || typeof claim.roles !== "object" || Array.isArray(claim.roles) || Object.values(claim.roles).some((ids) => !Array.isArray(ids) || ids.some((id3) => typeof id3 !== "string"))) {
      issues.push({ path: path2, message: "Choose a style profile and list instance identifiers for each role." });
    }
    if (claim.inAssembly !== void 0 && (typeof claim.inAssembly !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,39}(\/[A-Za-z][A-Za-z0-9_-]{0,39})*$/.test(claim.inAssembly))) {
      issues.push({ path: `${path2}.inAssembly`, message: "Use an authored assembly occurrence path such as outer/inner." });
    }
    const scope = claim.scope;
    if (scope !== void 0 && !Array.isArray(scope)) {
      if (!scope || typeof scope !== "object" || !("instances" in scope) || !Array.isArray(scope.instances) || scope.boundary !== void 0 && !["open", "closed"].includes(scope.boundary)) {
        issues.push({ path: `${path2}.scope`, message: "Enter instance identifiers and an open or closed boundary." });
      }
    }
  }
  return issues;
}
function parseArchitecture(text3) {
  if (typeof text3 !== "string" || !text3.trimStart().startsWith("{")) return parseDesignDsl(text3);
  if (text3.length > 512 * 1024) throw new Error("Choose a design smaller than 512 KB.");
  let model;
  try {
    model = JSON.parse(text3);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const issues = validateArchitecture(model);
  if (issues.length) throw new ArchitectureModelError(issues);
  return model;
}
function elaborateArchitecture2(model) {
  const { model: executable, occurrences, sourceMap, applications, namedConnectors } = requireModel(model);
  return { ...elaborateArchitecture(executable), occurrences, assemblySourceMap: sourceMap, applications, namedConnectors };
}
function reachableEventTypes2(model) {
  const { model: executable, namedConnectors, sourceMap } = requireModel(model);
  const reached = /* @__PURE__ */ new Map();
  for (const [address, events] of reachableEventTypes(executable, namedConnectors, EventTypeOrder.of(model))) {
    const endpoint = authoredEndpoint(address, sourceMap);
    reached.set(endpoint, /* @__PURE__ */ new Set([...reached.get(endpoint) ?? [], ...events]));
  }
  return reached;
}
function watchExpectations(model) {
  const { model: executable, namedConnectors } = requireModel(model);
  return monitoringExpectations(executable, namedConnectors);
}
function inspectArchitecture(model) {
  const elaborated = elaborateArchitecture2(model);
  return { ...elaborated, ...buildDefinitionGraph(elaborated, model) };
}
function singlePointsOfFailure(design) {
  const { model, namedConnectors, network } = requireModel(design, true);
  const reachable = compileReachability(model, namedConnectors, network);
  return model.workloads.map(({ id: id3, target, completion, requestClass }) => {
    const ready = (host2, component2) => reachable(target, completion, (h) => h !== host2, requestClass, (c) => c !== component2);
    if (!ready()) return { id: id3, reachable: false, hosts: [], components: [] };
    return {
      id: id3,
      reachable: true,
      hosts: model.hosts.filter((h) => !ready(h.id)).map((h) => h.id),
      components: model.instances.filter((c) => !ready(void 0, c.id)).map((c) => c.id)
    };
  });
}
function planTactic2(model, request) {
  try {
    return planAuthoredTactic(model, requireModel(model), request);
  } catch (error) {
    if (error instanceof ArchitectureModelError) throw new TacticApplicationError(error.issues);
    throw error;
  }
}
function analyzeArchitecture(model, options = {}, measure2 = {}) {
  const experiment2 = { ...model?.experiment, ...options };
  const snapshot2 = { ...model, experiment: experiment2 };
  const expansion = requireModel(snapshot2, true);
  const result = runExecutable(expansion.model, expansion.namedConnectors, expansion.network, expansion.sourceMap.instances, measure2);
  restoreObservationAddresses(result, snapshot2);
  return {
    ...result,
    styles: snapshot2.styleClaims?.flatMap((claim) => evaluateStyleClaim(snapshot2, claim, expansion)) ?? []
  };
}
function restoreObservationAddresses(result, authored2) {
  for (const workload2 of result.simulated.workloads) {
    if (!workload2.observations) continue;
    const source = authored2.workloads.find((item) => item.id === workload2.id);
    for (const observation2 of workload2.observations) {
      const output = source?.observations?.find((item) => item.id === observation2.id)?.output;
      if (!output || output === observation2.output) continue;
      observation2.resolvedOutput = observation2.output;
      observation2.output = output;
    }
  }
}
function runExecutable(executable, namedConnectors, network, origins, measure2 = {}) {
  const compiled = elaborateArchitecture(executable);
  const result = simulate(executable, compiled, namedConnectors, network, origins, measure2);
  return { ...result, exact: { ...result.exact, services: analyzeServiceLaws(executable, namedConnectors, network) } };
}
function analyzeExactArchitecture(model) {
  const { model: executable, namedConnectors, network } = requireModel(model);
  return { ...analyzeExact(executable), services: analyzeServiceLaws(executable, namedConnectors, network) };
}
function analyzeSweep(model, grid) {
  const { model: executable, namedConnectors, network } = requireModel(model, true);
  return runSweep(executable, grid, (candidate) => {
    const issues = [...validateFlatModel(candidate, { forRun: true }), ...validateRouting(candidate)];
    if (issues.length) throw new ArchitectureModelError(issues);
    const paths = networkPathIssues(network, candidate, namedConnectors);
    if (paths.length) throw new ArchitectureModelError(paths);
    return runExecutable(candidate, namedConnectors, network);
  });
}
export {
  ArchitectureDslError,
  ArchitectureModelError,
  AssemblyModelError,
  TacticApplicationError,
  admitsSeveralReceivers,
  analyzeArchitecture,
  analyzeExactArchitecture,
  analyzeSweep,
  applyArchitectureDsl,
  applySettings,
  architectureDslUsesFullDocument,
  assessArchitectureReview,
  capacityBounds,
  checkScenario,
  classifyElements,
  connectorElements,
  connectorLabel,
  connectorLegs,
  connectorProtocols,
  createLoadBalancerType,
  detectionBounds,
  elaborateArchitecture2 as elaborateArchitecture,
  elaborateAssemblies,
  elementIssues,
  elementPipeline,
  elementRules,
  evaluateStyleClaim,
  evaluateTacticConsequences,
  eventTypeOrder,
  inspectArchitecture,
  isMonitoringKind,
  messageTransit,
  monitoringEventTypes,
  namedConnectorProtocols,
  parseArchitecture,
  parseDesignDsl,
  planTactic2 as planTactic,
  presetElements,
  printArchitectureDsl,
  printDesignDsl,
  randomStream,
  reachableEventTypes2 as reachableEventTypes,
  resolvedEventSizes,
  routingLibrary,
  scenarioChecks,
  settingTargets,
  singlePointsOfFailure,
  siteOf,
  siteTable,
  styleProfiles,
  tacticDefinitions,
  traceDefinitionIds,
  usesSites,
  validateArchitecture,
  watchExpectations
};

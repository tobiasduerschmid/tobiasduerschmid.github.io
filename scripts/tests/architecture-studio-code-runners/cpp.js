// Runs the C++ framework and the design's C++ code with a C++20 compiler (`c++`, or $CXX). Each program is one
// translation unit with the framework's header, built with every warning an error in a temporary folder outside the
// repository.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { eventsOf, printedDesign } = require('./printing.js');
const cppWarnings = require('../../lib/cpp-warnings.cjs');

const styleRoles = import('../../../js/architecture-studio/code-style-roles.mjs');
const frameworkFolder = path.resolve(__dirname, '../../../js/architecture-studio/code-frameworks/cpp');
const compiler = process.env.CXX || 'c++';

function missing() {
  const run = spawnSync(compiler, ['-std=c++20', '-fsyntax-only', '-x', 'c++', '/dev/null'], { stdio: 'ignore' });
  return !run.error && run.status === 0 ? null : `${compiler} for C++20 is not installed`;
}

/** Compiles `source` with the framework on the include path and runs it; the folder is removed afterwards. */
function compileAndRun(source) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-cpp-test-'));
  try {
    fs.writeFileSync(path.join(folder, 'main.cpp'), source);
    const built = spawnSync(compiler, ['-std=c++20', ...cppWarnings, '-pthread', '-I', frameworkFolder,
      'main.cpp', '-o', 'main'], { cwd: folder, encoding: 'utf8', maxBuffer: 1 << 26 });
    if (built.status !== 0) return { built: false, output: built.stderr };
    const run = spawnSync(path.join(folder, 'main'), [], { cwd: folder, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 120000 });
    return { built: true, status: run.status, output: run.stdout, errors: run.stderr };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

function outputOf(run) {
  if (!run.built) throw new Error(run.output.split('\n').slice(0, 40).join('\n'));
  if (run.status !== 0) throw new Error(`${run.output}${run.errors}`);
  return run.output;
}

/** The fields of the framework's `Settings`, in declaration order (C++ requires designated initializers in it). */
const settingFields = { delayMs: 'delay_ms', capacity: 'capacity', overflow: 'overflow', retryMs: 'retry_ms',
  timeoutMs: 'timeout_ms', replyDelayMs: 'reply_delay_ms', blocking: 'blocking' };
const literal = value => (typeof value === 'string' ? JSON.stringify(value) : String(value));
const settingsText = settings => Object.keys(settingFields).filter(key => Object.hasOwn(settings, key))
  .map(key => `.${settingFields[key]} = ${literal(settings[key])}`).join(', ');

const describer = `
std::string text(const std::string& value) { return "\\"" + value + "\\""; }
std::string number(double value) { char out[32]; std::snprintf(out, sizeof out, "%g", value); return out; }

std::string described(const Pipeline& pipeline) {
    std::string out = "[";
    auto add = [&out](const std::string& element) { out += (out.size() > 1 ? "," : "") + element; };
    auto buffer = [](const Buffer& buffer) {
        return "{\\"element\\":\\"buffer\\",\\"scope\\":" + text(buffer.scope) + ",\\"capacity\\":" + number(buffer.capacity)
            + ",\\"whenFull\\":" + text(buffer.when_full) + "}";
    };
    if (pipeline.join) add("{\\"element\\":\\"join\\",\\"timeoutMs\\":" + number(pipeline.join->timeout_ms) + "}");
    if (pipeline.shared) add(buffer(*pipeline.shared));
    if (pipeline.distribute) add("{\\"element\\":\\"distribute\\",\\"to\\":" + text(pipeline.distribute->to) + "}");
    if (pipeline.receiver) add(buffer(*pipeline.receiver));
    add("{\\"element\\":\\"transfer\\",\\"delayMs\\":" + number(pipeline.transfer.delay_ms) + "}");
    add("{\\"element\\":\\"deliver\\",\\"whenBusy\\":" + text(pipeline.deliver.when_busy)
        + (pipeline.deliver.retry_ms ? ",\\"retryMs\\":" + number(*pipeline.deliver.retry_ms) : "") + "}");
    if (pipeline.reply) {
        const Reply& reply = *pipeline.reply;
        add("{\\"element\\":\\"reply\\",\\"timeoutMs\\":" + (reply.timeout_ms ? number(*reply.timeout_ms) : "null")
            + ",\\"replyDelayMs\\":" + number(reply.reply_delay_ms) + ",\\"callerWaits\\":" + (reply.caller_waits ? "true" : "false") + "}");
    }
    return out + "]";
}
`;

/** Per case `{ className, settings }` (document names), the pipeline the connector class builds. */
function pipelines(cases) {
  const made = cases.map(({ className, settings }, index) => {
    const given = settingsText(settings);
    return `    { ${className} connector${given ? `(Settings{${given}})` : ''}; out += std::string("${index ? ',' : ''}") + described(connector.pipeline()); }`;
  });
  const source = `#include "studio_framework.hpp"\n#include <cstdio>\n#include <string>\nusing namespace studio;\n${describer}
int main() {\n    std::string out = "[";\n${made.join('\n')}\n    std::printf("%s]\\n", out.c_str());\n}\n`;
  return JSON.parse(outputOf(compileAndRun(source)));
}

const connectorClasses = ['Pipe', 'MessageQueue', 'CompetingQueue', 'PublishSubscribe', 'Broadcast', 'CallReturn',
  'AsyncCallReturn', 'CorrelatedJoin', 'Queued', 'BlockingCall', 'Dispatch'];

/**
 * Per role class: the connector classes its outputs may bind over (asked of a component of that class), whether a
 * call it makes must wait, and the class it extends: `SendsOnlyOver` when it derives from that template and from no
 * other role class.
 */
async function roleClasses(classNames) {
  const roleNames = (await styleRoles).roleClasses().map(item => item.className);
  const describe = name => `    out += std::string(first ? "" : ",") + "\\"${name}\\":" + described<${name}>(); first = false;`;
  const source = `#include "studio_framework.hpp"
#include <cstdio>
#include <string>
#include <vector>
using namespace studio;

template <class... Allowed> std::true_type restricted(const SendsOnlyOver<Allowed...>*);
std::false_type restricted(const void*);

template <class R>
std::string described() {
    R component;
    std::string over;
${connectorClasses.map(connector => `    { ${connector} connector; if (component.may_send_over(connector, Phase::request)) over += std::string(over.empty() ? "" : ",") + "\\"${connector}\\""; }`).join('\n')}
    std::vector<std::string> bases;
${roleNames.map(role => `    if (std::is_base_of_v<${role}, R> && !std::is_same_v<${role}, R>) bases.push_back("${role}");`).join('\n')}
    std::string base = bases.size() == 1 ? bases[0]
        : bases.empty() && decltype(restricted(static_cast<R*>(nullptr)))::value ? "SendsOnlyOver" : "?";
    return "{\\"over\\":[" + over + "],\\"waits\\":" + (component.waits ? (*component.waits ? "true" : "false") : "null")
        + ",\\"base\\":\\"" + base + "\\"}";
}

int main() {
    std::string out = "{";
    bool first = true;
${classNames.map(describe).join('\n')}
    std::printf("%s}\\n", out.c_str());
}
`;
  const built = JSON.parse(outputOf(compileAndRun(source)));
  for (const facts of Object.values(built)) facts.over.sort();
  return built;
}

/** The order C++ needs: a class is declared before the classes and the wiring that use it. */
const unitOrder = ['event-type', 'policy-class', 'component-class', 'connector-class', 'assembly-class', 'wiring', 'comment-block'];

/** The design's code as one namespace that uses the framework's: an empty struct per event type, then every unit. */
async function namespaceOf(model, index) {
  const { code, names, printed } = await printedDesign('cpp', model);
  const units = [...printed].sort((left, right) => unitOrder.indexOf(left.unit.kind) - unitOrder.indexOf(right.unit.kind));
  return [`namespace design${index} {`, 'using namespace studio;',
    ...eventsOf(code, names).map(event => `struct ${event} : studio::Event {};`), '',
    ...units.map(unit => unit.text), `}  // namespace design${index}`].join('\n\n');
}

/** A fake platform: one host for every name; it keeps what the system makes and destroys it, newest first. */
const harness = `
class FakeHost : public studio::Host {
public:
    explicit FakeHost(std::vector<std::shared_ptr<void>>& kept) : kept_(kept) {}
protected:
    void start(std::unique_ptr<studio::Component> component) override {
        kept_.push_back(std::shared_ptr<studio::Component>(component.release(), [](studio::Component* running) {
            running->stop();
            delete running;
        }));
    }
private:
    std::vector<std::shared_ptr<void>>& kept_;
};

class FakePlatform : public studio::Platform {
public:
    ~FakePlatform() override { while (!kept_.empty()) kept_.pop_back(); }
    studio::Host& host(const std::string&) override { return host_; }
    studio::Restart& restart() override { throw std::logic_error("building a system restarts nothing"); }
    studio::Clock& clock() override { throw std::logic_error("building a system reads no time"); }
protected:
    void keep(std::shared_ptr<void> made) override { kept_.push_back(std::move(made)); }
private:
    std::vector<std::shared_ptr<void>> kept_;
    FakeHost host_{kept_};
};
`;

/** Compiles every design's code with the framework and builds each system; `{ name: error }` for the failures. */
async function build(designs) {
  const namespaces = [];
  for (const [index, { model }] of designs.entries()) namespaces.push(await namespaceOf(model, index));
  const runs = designs.map((design, index) => `    try { FakePlatform platform; design${index}::build_system(platform); }
    catch (const std::exception& error) { std::printf("%d\\t%s\\n", ${index}, error.what()); }`);
  const source = ['#include "studio_framework.hpp"', '#include <cstdio>', harness, ...namespaces,
    `int main() {\n${runs.join('\n')}\n    return 0;\n}\n`].join('\n\n');
  const run = compileAndRun(source);
  if (!run.built) {
    // Name each design whose namespace has an error; the rest of the message stays with the first.
    const failures = {};
    for (const [, index] of run.output.matchAll(/design(\d+)::/g)) failures[designs[Number(index)].name] = run.output.slice(0, 4000);
    return Object.keys(failures).length ? failures : { framework: run.output.slice(0, 4000) };
  }
  if (run.status !== 0) return { program: `${run.output}${run.errors}` };
  return Object.fromEntries(run.output.split('\n').filter(Boolean).map(line => {
    const [index, error] = line.split('\t');
    return [designs[Number(index)].name, error];
  }));
}

/**
 * Compiles one design's code (its namespace is `design0`) with `program` after it, a `main` that drives the design's
 * classes, and runs it; what it prints.
 */
async function run(model, program) {
  const source = ['#include "studio_framework.hpp"', '#include <chrono>', '#include <cstdio>', '#include <mutex>',
    '#include <string>', '#include <thread>', '#include <vector>', await namespaceOf(model, 0), program].join('\n\n');
  return outputOf(compileAndRun(source));
}

module.exports = { build, missing, pipelines, roleClasses, run };

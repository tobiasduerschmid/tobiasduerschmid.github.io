// Runs the TypeScript framework (its types stripped by esbuild) and type-checks and runs the design's TypeScript code
// with the repository's `typescript` package. Files go to a temporary folder outside the repository.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { eventsOf, printedDesign } = require('./printing.js');

const running = import('../architecture-studio-code-framework-typescript/load-framework.mjs');
const framework = import('../../../js/architecture-studio/code-framework.mjs');
const frameworkFile = path.resolve(__dirname, '../../../js/architecture-studio/code-frameworks/typescript/studio-framework.ts');

function missing() {
  try {
    require.resolve('typescript');
    return null;
  } catch {
    return 'the typescript package is not installed';
  }
}

/** The parameters of each element class, in document names, as the running framework holds them. */
const parameters = {
  join: ['timeoutMs'], buffer: ['scope', 'capacity', 'whenFull'], distribute: ['to'], transfer: ['delayMs'],
  deliver: ['whenBusy', 'retryMs'], reply: ['timeoutMs', 'replyDelayMs', 'callerWaits'],
};
const slots = ['join', 'shared', 'distribute', 'receiver', 'transfer', 'deliver', 'reply'];

function described(element) {
  const kind = element.constructor.name.toLowerCase();
  const values = Object.fromEntries(parameters[kind].map(name => [name, element[name]])
    .filter(([name, value]) => value !== null || name === 'timeoutMs'));
  if (typeof values.to === 'object') values.to = 'routing';
  return { element: kind, ...values };
}

/** Per case `{ className, settings }` (document names), the pipeline the connector class builds. */
async function pipelines(cases) {
  const built = await (await running).loadFramework();
  return cases.map(({ className, settings }) => {
    const connector = new built[className](...(Object.keys(settings).length ? [settings] : []));
    return slots.map(slot => connector.elements[slot]).filter(Boolean).map(described);
  });
}

/** Per role class: the framework classes its outputs may bind over, whether a call must wait, and its direct base class. */
async function roleClasses(classNames) {
  const built = await (await running).loadFramework();
  return Object.fromEntries(classNames.map(name => {
    const base = Object.getPrototypeOf(built[name]).name;
    const instance = new built[name]();
    return [name, { over: instance.sendsOver.map(kind => kind.name).sort(), waits: instance.waits, base }];
  }));
}

/**
 * The design's code as one module: the framework's classes it names unqualified imported by name, the framework as
 * `studio` for a class a design name takes, a class for each event type, every unit, and the system function exported.
 */
async function programOf(model) {
  const { frameworkClassNames, frameworkConcepts } = await framework;
  const { code, names, printed } = await printedDesign('typescript', model);
  const linked = printed.flatMap(unit => unit.lines.flatMap(line => line.links.map(link => link.concept))).filter(Boolean);
  const imported = [...new Set([...frameworkConcepts().filter(concept => !concept.startsWith('role:')),
    ...linked.filter(concept => concept.startsWith('role:'))].map(concept => frameworkClassNames[concept])), 'ConnectorSettings',
    'alsoIs']
    .filter(name => names.frameworkName(name) === name);
  const events = eventsOf(code, names).map(event => `class ${event} {\n  readonly requestClass?: string;\n}`);
  return [`import { ${imported.join(', ')} } from './studio-framework.js';`, "import * as studio from './studio-framework.js';",
    ...events, ...printed.map(unit => unit.text), 'export { buildSystem };', ''].join('\n\n');
}

/** Type-checks every design's code with `tsc --strict` and builds its system on a fake platform. */
async function build(designs) {
  const ts = require('typescript');
  const { stripTypes } = await running;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-code-typescript-'));
  try {
    fs.writeFileSync(path.join(folder, 'package.json'), '{ "type": "module" }');
    fs.copyFileSync(frameworkFile, path.join(folder, 'studio-framework.ts'));
    fs.writeFileSync(path.join(folder, 'studio-framework.js'), stripTypes(fs.readFileSync(frameworkFile, 'utf8')));
    const programs = [];
    for (const [index, { name, model }] of designs.entries()) {
      const file = path.join(folder, `design-${index}.ts`);
      const source = await programOf(model);
      fs.writeFileSync(file, source);
      fs.writeFileSync(file.replace(/\.ts$/, '.js'), stripTypes(source));
      programs.push({ name, file });
    }
    const checked = ts.createProgram(programs.map(program => program.file), {
      strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    });
    const failures = {};
    for (const diagnostic of ts.getPreEmitDiagnostics(checked)) {
      const name = programs.find(program => program.file === diagnostic.file?.fileName)?.name ?? 'framework';
      const line = diagnostic.file ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1 : 0;
      failures[name] = `${failures[name] ?? ''}${line}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}\n`;
    }
    const platform = { host: () => ({ run: (component, { queue = 0 } = {}) => Object.assign(component, { waitingPlaces: queue }) }) };
    for (const { name, file } of programs.filter(program => !failures[program.name])) {
      try {
        const { buildSystem } = await import(pathToFileURL(file.replace(/\.ts$/, '.js')).href);
        buildSystem(platform);
      } catch (error) {
        failures[name] = String(error.stack ?? error);
      }
    }
    return failures;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

module.exports = { build, missing, pipelines, roleClasses };

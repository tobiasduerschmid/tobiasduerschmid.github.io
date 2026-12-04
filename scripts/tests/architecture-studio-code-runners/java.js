// Runs the Java framework and the design's Java code with a JDK (17 or later). The framework, one file for reading,
// is cut into one file per public class of its package `studio` (scripts/lib/java-sources.mjs); each design's code is
// a package of its own that imports `studio.*`. Sources and classes go to a temporary folder outside the repository.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { eventsOf, printedDesign } = require('./printing.js');

const sources = import('../../lib/java-sources.mjs');
const frameworkFile = path.resolve(__dirname, '../../../js/architecture-studio/code-frameworks/java/StudioFramework.java');
const harnessFolder = path.resolve(__dirname, '../architecture-studio-code-framework-java');

function missing() {
  const run = spawnSync('javac', ['--release', '17', '-version'], { stdio: 'ignore' });
  return !run.error && run.status === 0 ? null : 'a JDK 17 or later is not installed';
}

/** A scratch folder outside the repository, removed after `work`. */
async function inScratch(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-java-'));
  try {
    return await work(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** The framework's files, one per public class, written under `folder/studio`. */
async function frameworkFiles(folder) {
  const { javaSourceFiles } = await sources;
  fs.mkdirSync(path.join(folder, 'studio'), { recursive: true });
  return javaSourceFiles(fs.readFileSync(frameworkFile, 'utf8')).map(({ name, text }) => {
    const file = path.join(folder, 'studio', `${name}.java`);
    fs.writeFileSync(file, text);
    return file;
  });
}

function javac(folder, files) {
  const argfile = path.join(folder, 'sources.txt');
  fs.writeFileSync(argfile, files.join('\n'));
  return spawnSync('javac', ['--release', '17', '-nowarn', '-d', path.join(folder, 'classes'), `@${argfile}`],
    { encoding: 'utf8', maxBuffer: 1 << 26 });
}

/** What `java studio.FrameworkFacts …args` prints, compiled with the framework. */
function frameworkFacts(...args) {
  return inScratch(async folder => {
    const compiled = javac(folder, [...await frameworkFiles(folder), path.join(harnessFolder, 'FrameworkFacts.java')]);
    if (compiled.status !== 0) throw new Error(compiled.stderr);
    const run = spawnSync('java', ['-cp', path.join(folder, 'classes'), 'studio.FrameworkFacts', ...args], { encoding: 'utf8' });
    if (run.status !== 0) throw new Error(run.stderr);
    return JSON.parse(run.stdout);
  });
}

const encoded = value => (typeof value === 'string' ? `s:${value}` : typeof value === 'boolean' ? `b:${value}` : `n:${value}`);

/** Per case `{ className, settings }` (document names), the pipeline the connector class builds. */
const pipelines = cases => frameworkFacts('pipelines', ...cases.map(({ className, settings }) =>
  [className, ...Object.entries(settings).map(([key, value]) => `${key}=${encoded(value)}`)].join(';')));

/** Per role class: the framework classes its outputs may bind over, whether a call must wait, and its direct base class. */
const roleClasses = classNames => frameworkFacts('roles', ...classNames);

/**
 * One design's code as a package: the wiring method inside a class, every other unit as printed, and an empty class
 * for each event type the design names; and a `Build` that runs the wiring on a fake platform.
 */
async function packageOf(model, packageName) {
  const { code, names, printed } = await printedDesign('java', model);
  const units = printed.map(({ unit, text }) => (unit.kind === 'wiring' ? `final class StudioWiring {\n${text}\n}` : text));
  const program = [`package ${packageName};`, 'import java.util.List;\nimport studio.*;', ...units,
    ...eventsOf(code, names).map(event => `final class ${event} implements studio.Item {\n}`)].join('\n\n');
  const build = [`package ${packageName};`, '',
    'public final class Build {',
    '    public static void run() {',
    '        StudioWiring.buildSystem(new studio.Platform() {',
    '            public studio.Host host(String name) {',
    '                return new studio.Host() {',
    '                    public <C extends studio.Component> C run(C component, int queue) {',
    '                        component.waitingPlaces = queue;',
    '                        return component;',
    '                    }',
    '                };',
    '            }',
    '',
    '            public studio.Restart restart() {',
    '                return null;',
    '            }',
    '',
    '            public studio.Clock clock() {',
    '                return null;',
    '            }',
    '        });',
    '    }',
    '}'].join('\n');
  return { program, build };
}

const runner = `
public final class RunAll {
    public static void main(String[] packages) {
        int failed = 0;
        for (String name : packages) {
            try {
                Class.forName(name + ".Build").getMethod("run").invoke(null);
            } catch (Throwable failure) {
                Throwable cause = failure.getCause() == null ? failure : failure.getCause();
                failed += 1;
                System.out.println(name + "\\t" + cause);
            }
        }
        System.exit(failed == 0 ? 0 : 1);
    }
}
`;

/** Compiles every design's code with the framework and builds each system; `{ name: error }` for the failures. */
async function build(designs) {
  const packages = [];
  for (const [index, { model }] of designs.entries()) packages.push({ name: `design${index}`, ...await packageOf(model, `design${index}`) });
  return inScratch(async folder => {
    const files = await frameworkFiles(folder);
    for (const [index, { name, program, build: builder }] of packages.entries()) {
      const dir = path.join(folder, 'src', name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'Design.java'), `// ${designs[index].name}\n${program}`);
      fs.writeFileSync(path.join(dir, 'Build.java'), builder);
      files.push(path.join(dir, 'Design.java'), path.join(dir, 'Build.java'));
    }
    fs.writeFileSync(path.join(folder, 'RunAll.java'), runner);
    files.push(path.join(folder, 'RunAll.java'));
    const designOf = name => designs[Number(name.slice('design'.length))].name;
    const compiled = javac(folder, files);
    if (compiled.status !== 0) {
      const failures = {};
      for (const [, name, error] of compiled.stderr.matchAll(/\S*\/src\/(design\d+)\/(\S+: error: .*)/g)) {
        failures[designOf(name)] = `${failures[designOf(name)] ?? ''}${error}\n`;
      }
      return Object.keys(failures).length ? failures : { framework: compiled.stderr };
    }
    const run = spawnSync('java', ['-cp', path.join(folder, 'classes'), 'RunAll', ...packages.map(item => item.name)],
      { encoding: 'utf8' });
    return Object.fromEntries(run.stdout.split('\n').filter(Boolean).map(line => {
      const [name, error] = line.split('\t');
      return [designOf(name), error];
    }));
  });
}

module.exports = { build, missing, pipelines, roleClasses };

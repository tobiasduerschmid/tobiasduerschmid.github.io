// The framework a design's code builds on: one hand-written source per language under code-frameworks/, cut into
// one class per concept by region markers in the language's line comment (`#` or `//`):
//
//   # region studio:{concept} {ClassName}
//   ...the class...
//   # endregion
//
// Inside a region, a trailing `# studio:uses {concept}` marks a line that composes an element, and a trailing
// `# studio:role {role id}` the line that offers a connector role. Marker lines and marks are not shown. The concepts
// are the catalogs' own: components and ports, the six connector elements, the three line modes, the catalog
// and monitoring connectors, the routing policies, the platform's named interfaces, the shared base of the style roles
// (`restriction`, the class that checks a binding against a role's connector classes), the role classes
// (`role:{profile}/{role}`), each a direct subclass of that base with its own list of connector classes, and the two
// watchdogs of the tactics layer (`watchdog:{method}`), whose Watch is written out.
import { routingLibrary } from './analysis.mjs';
import { authored } from './code-members.mjs';
import { roleClasses } from './code-style-roles.mjs';
import { lineModes, monitoringConnectorKinds, typedConnectorKinds } from './connector-catalog.mjs';

/** The six connector elements, in pipeline order (docs/architecture-studio.md, "Connector elements"). */
const elementNames = ['join', 'buffer', 'distribute', 'transfer', 'deliver', 'reply'];

/** The watch methods, one per monitoring connector, each with a watchdog class (spec section 7). */
const watchMethods = monitoringConnectorKinds.map(({ kind }) => kind);

/**
 * Every concept a framework has a class for, in the order the framework file states them.
 * @returns {string[]}
 */
export function frameworkConcepts() {
  return [
    'input-port', 'component', 'output-port',
    ...elementNames.map(name => `element:${name}`),
    'connector-role', 'connector',
    ...lineModes.map(({ mode }) => `line:${mode}`),
    ...typedConnectorKinds.map(({ id }) => `connector:${id}`),
    ...monitoringConnectorKinds.map(({ id }) => `connector:${id}`),
    'policy-interface', ...Object.keys(routingLibrary).map(id => `policy:${id}`),
    'platform', 'host', 'platform:remote', 'platform:restart', 'platform:clock',
    'restriction', ...roleClasses().map(({ concept }) => concept),
    ...watchMethods.map(method => `watchdog:${method}`),
  ];
}

/**
 * The class name of each concept, the same in every language (spec section 4). The framework files are the source:
 * `loadFramework` reads the names from their markers, and a unit test fails when a file names a class otherwise.
 * This table stands in where a caller cannot wait for a file to arrive: the naming table and the printers, which
 * must print the design's code before any framework source has loaded, and a target's label.
 */
export const frameworkClassNames = Object.freeze({
  'input-port': 'Input', component: 'Component', 'output-port': 'Output',
  'element:join': 'Join', 'element:buffer': 'Buffer', 'element:distribute': 'Distribute',
  'element:transfer': 'Transfer', 'element:deliver': 'Deliver', 'element:reply': 'Reply',
  'connector-role': 'Role', connector: 'Connector',
  'line:queue': 'Queued', 'line:call': 'BlockingCall', 'line:dispatch': 'Dispatch',
  'connector:pipe': 'Pipe', 'connector:message-queue': 'MessageQueue', 'connector:competing-queue': 'CompetingQueue',
  'connector:publish-subscribe': 'PublishSubscribe', 'connector:broadcast': 'Broadcast',
  'connector:call-return': 'CallReturn', 'connector:call-return-async': 'AsyncCallReturn',
  'connector:correlated-join': 'CorrelatedJoin', 'connector:ping-echo': 'PingEcho', 'connector:heartbeat': 'Heartbeat',
  'policy-interface': 'RoutingPolicy', 'policy:round-robin': 'RoundRobin', 'policy:uniform-random': 'UniformRandom',
  'policy:weighted-random': 'WeightedRandom', 'policy:least-outstanding': 'LeastOutstanding',
  'policy:least-reported-queue': 'LeastReportedQueue', 'policy:capacity-aware': 'CapacityAware',
  platform: 'Platform', host: 'Host', 'platform:remote': 'Remote', 'platform:restart': 'Restart', 'platform:clock': 'Clock',
  'watchdog:ping-echo': 'PingEchoWatchdog', 'watchdog:heartbeat': 'HeartbeatWatchdog',
  // The role classes are named by the rule in code-style-roles.mjs: the role, prefixed with its profile when the same
  // name permits other connectors elsewhere.
  restriction: 'SendsOnlyOver',
  ...Object.fromEntries(roleClasses().map(({ concept, className }) => [concept, className])),
});

const regionStart = /^\s*(?:#|\/\/)\s*region\s+studio:(\S+)\s+(\S+)\s*$/;
const regionEnd = /^\s*(?:#|\/\/)\s*endregion\b/;
const trailingMark = /\s*(?:#|\/\/)\s*studio:(uses|role)\s+(\S+)\s*$/;

/** What a trailing mark makes of its line: `part` is what a Code view can put in focus. */
const marks = {
  uses: concept => ({ part: concept, uses: concept }),
  role: role => ({ part: `connector-role:${role}` }),
};

/** Lines between the first and the last that are not blank. */
function trimmed(lines) {
  const first = lines.findIndex(line => line.text.trim());
  const last = lines.findLastIndex(line => line.text.trim());
  return first < 0 ? [] : lines.slice(first, last + 1);
}

/** Ranges of the whole-word names of other concepts in `text`. */
function conceptLinks(text, names, own) {
  const links = [];
  for (const match of text.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
    const concept = names.get(match[0]);
    if (concept && concept !== own) links.push({ start: match.index, end: match.index + match[0].length, concept });
  }
  return links;
}

/**
 * Cut a framework source into its classes. Each class has its text without markers, the element concepts its
 * composition uses in order, once per use (`compose`), and a line map in the printers' shape whose links lead to
 * other concepts.
 * @param {string} source
 * @returns {Map<string, { name: string, text: string, compose: string[],
 *   lines: import('./code-printers/line-writer.mjs').Line[] }>}
 */
export function parseFramework(source) {
  const regions = [];
  let open = null;
  for (const raw of source.split(/\r?\n/)) {
    const start = regionStart.exec(raw);
    if (start) {
      open = { concept: start[1], name: start[2], lines: [] };
      regions.push(open);
    } else if (regionEnd.test(raw)) {
      open = null;
    } else if (open) {
      const mark = trailingMark.exec(raw);
      const text = (mark ? raw.slice(0, mark.index) : raw).replace(/\s+$/, '');
      open.lines.push({ text, ...(mark && marks[mark[1]](mark[2])) });
    }
  }
  const names = new Map(regions.map(region => [region.name, region.concept]));
  return new Map(regions.map(({ concept, name, lines }) => {
    const kept = trimmed(lines);
    return [concept, {
      name,
      text: kept.map(line => line.text).join('\n'),
      compose: kept.map(line => line.uses).filter(Boolean),
      lines: kept.map(line => ({ member: null, ...(line.part && { part: line.part }), origin: authored,
        links: conceptLinks(line.text, names, concept) })),
    }];
  }));
}

/** Each language's framework file, relative to this module. */
const frameworkFiles = {
  python: 'code-frameworks/python/studio_framework.py',
  typescript: 'code-frameworks/typescript/studio-framework.ts',
  java: 'code-frameworks/java/StudioFramework.java',
  cpp: 'code-frameworks/cpp/studio_framework.hpp',
};

/**
 * Where a language's framework source is served: beside this module, as Jekyll copies `js/` unchanged.
 * @param {string} language A language id of `codeLanguages`.
 * @returns {URL}
 */
export function frameworkUrl(language) {
  if (!Object.hasOwn(frameworkFiles, language)) throw new Error(`No framework for the language ${language}.`);
  return new URL(frameworkFiles[language], import.meta.url);
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The framework source answered ${response.status}.`);
  return response.text();
}

// One parse per language for the page session. A failed load is forgotten, so that a later view tries again.
const loaded = new Map();

/**
 * The classes of a language's framework, read once per language.
 * @param {string} language
 * @param {(url: URL) => Promise<string>} [read] How to read the source: `fetch` in the browser, the file system in tests.
 * @returns {Promise<ReturnType<typeof parseFramework>>}
 */
export function loadFramework(language, read = fetchText) {
  if (!loaded.has(language)) {
    const parsing = Promise.resolve().then(() => read(frameworkUrl(language))).then(parseFramework);
    parsing.catch(() => loaded.delete(language));
    loaded.set(language, parsing);
  }
  return loaded.get(language);
}

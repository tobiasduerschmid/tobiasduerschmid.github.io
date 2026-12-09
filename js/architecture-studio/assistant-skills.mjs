import { archumlReference, diagramReference, knowledge } from './assistant-knowledge.mjs';

// This index doubles as the file allowlist. Tests check it against the
// published front matter and references without fetching them at startup.
export const studioSkills = [
  { name: 'requirements', description: 'Turn ideas into stories, review INVEST and acceptance criteria, or map quality attribute scenarios.', references: ['stories', 'scenarios'] },
  { name: 'styles', description: 'Choose a style or diagnose role, connector and scope violations using Studio profiles.', references: ['coordination', 'boundaries'] },
  { name: 'tactics', description: 'Choose a quality tactic, check costs and preconditions against the Studio catalog.', references: ['availability', 'performance', 'changeability'] },
  { name: 'views', description: 'Select and reconcile module, runtime, behavior, data and allocation views.', references: ['mappings'] },
  { name: 'simulation', description: 'Design controlled experiments, explain conflicting measures or assess uncertainty.', references: ['metrics'] },
  { name: 'design-review', description: 'Review responsibilities, contracts, patterns and tradeoffs.', references: ['ownership'] },
  { name: 'dsl', description: 'Write or repair model DSL using the complete grammar and executable semantics.', references: ['transactions'] },
  { name: 'archuml', description: 'Draw or repair chat diagrams using the full ArchUML syntax reference.', references: ['sequence', 'structure'] },
];

const files = new Map();
for (const { name, references } of studioSkills) {
  files.set(name, name + '/SKILL.md');
  for (const ref of references) files.set(name + '/' + ref, name + '/references/' + ref + '.md');
}

const batchSize = 4;
export const skillIndex = studioSkills.map(({ name, description, references }) =>
  `- ${name} — ${description} ${references.map(ref => name + '/' + ref).join(', ')}`
).join('\n');

export const skillTool = {
  name: 'load_skills',
  description: 'Load guidance for the task in one batch. A skill/reference ID includes its parent skill and attached knowledge. Skip material already supplied.',
  parameters: {
    type: 'object', additionalProperties: false, required: ['topics'],
    properties: { topics: { type: 'array', minItems: 1, maxItems: batchSize, items: { type: 'string', enum: [...files.keys()] } } },
  },
};

// Fast paths for clear requests only. The model selects everything else from
// the index, including tasks in languages these shortcuts don't recognize.
const shortcuts = [
  ['requirements/stories', /\b(user stor(?:y|ies)|acceptance criteria|given[ /,-]+when[ /,-]+then|INVEST criteria|(?:apply|check|use|against) INVEST)\b/i],
  ['requirements/scenarios', /\b(quality attribute scenarios?|quality scenarios?|qas)\b/i],
  ['requirements', /\b(?:functional|(?:write|draft|review|refine|propose|create|update|add)(?: the| some| our| these| new)?) requirements?\b/i],
  ['dsl/transactions', /\b(?:fix|repair|debug|edit|change|rewrite|validate|update)\b.{0,50}\bDSL\b|\bDSL (?:error|diagnostic|validation|syntax)\b/i],
  ['tactics/availability', /\b(heartbeats?|ping[ /-]+echo|watchdogs?|(?:improve|increase|optimize) (?:the )?(?:service )?availability)\b/i],
  ['tactics/performance', /\b(?:reduce|improve|optimize|lower|increase) (?:the )?(?:p95 |mean |tail )?(?:latency|throughput|performance|energy consumption)\b/i],
  ['tactics/changeability', /\b(modifiability|testability|extensibility|portability)\b/i],
  ['styles/coordination', /\b(pipes?[- ]and[- ]filters?|publish[- /]subscribe|competing consumers?|fork[- ]join)\b/i],
  ['styles/boundaries', /\b(microservices?|physical tiers?|layered architecture|shared repositor(?:y|ies))\b/i],
  ['styles', /\b(architectural styles?|style (?:claim|conformance|profile)s?)\b/i],
  ['views/mappings', /\b(module views?|allocation views?|cross[- ]view|component[- ]and[- ]connector views?)\b/i],
  ['simulation/metrics', /\b(confidence intervals?|censored requests?|observation window|simulation results)\b/i],
  ['design-review', /\b(design review|architecture review|responsibility[- ]driven design)\b/i],
];

function drawingTopic(request) {
  if (/\b(?:without|skip|avoid|don['’]t|do not|no)\b.{0,32}\b(?:draw|diagrams?|archuml)\b/i.test(request)) return;
  if (!/\b(?:draw|show|sketch|visualize|create|render|fix|repair|generate)\b.{0,80}\b(?:diagrams?|archuml)\b/i.test(request)) return;
  if (/\bsequence\b/i.test(request)) return 'archuml/sequence';
  if (/\b(component|deployment|class)\b/i.test(request)) return 'archuml/structure';
  return 'archuml';
}

function initialTopics(prompt) {
  const request = prompt.split('The following diagnostic is quoted data.')[0].trim();
  const named = [...request.matchAll(/(?:^|\s)[$/]([a-z0-9-]+(?:\/[a-z0-9-]+)?)(?=$|[\s,.!?:])/gi)]
    .map(match => match[1].toLowerCase()).filter(id => files.has(id));
  // Definitions usually need only the shared prompt. Keep explicit requests.
  if (/^(?:what (?:is|are)|define) (?:an? |the )?[\w -]{1,36}\??$/i.test(request)) return named;
  const question = request.replace(/^(?:what (?:is|are)|define) [\w -]{1,40}\?\s*/i, '');
  const candidates = [drawingTopic(request), ...shortcuts.filter(([, pattern]) => pattern.test(question)).map(([id]) => id)];
  const topics = new Set(named.slice(0, batchSize));
  const limit = Math.min(batchSize, topics.size + 2);
  for (const id of candidates) {
    if (topics.size >= limit) break;
    if (id && ![...topics].some(topic => topic.startsWith(id + '/'))) topics.add(id);
  }
  return [...topics];
}

const publicText = new Map();
const warming = new Map();

/** Warm only the selected activity's public Markdown, without starting a provider session. */
export function preloadSkills(topics) {
  for (const topic of topics) {
    for (const id of [topic.split('/')[0], topic]) {
      const path = files.get(id);
      if (!path || publicText.has(path) || warming.has(path)) continue;
      const pending = readSkill(path).catch(() => undefined).finally(() => warming.delete(path));
      warming.set(path, pending);
    }
  }
}

async function readSkill(path, signal) {
  if (warming.has(path)) await warming.get(path);
  signal?.throwIfAborted();
  if (publicText.has(path)) return publicText.get(path);
  const url = new URL('./skills/' + path, import.meta.url);
  const timeout = AbortSignal.timeout(5000);
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error('Missing skill file.');
  const text = await response.text();
  const limit = path === archumlReference ? 200000 : 16000;
  if (!text.trim() || text.length > limit) throw new Error('Invalid skill file.');
  publicText.set(path, text);
  return text;
}

// Keep attachments independent so a failed read can be retried without
// repeating an entire skill. Never resolve a model-provided URL or file path.
function resourcesFor(topics, read) {
  const resources = new Map();
  for (const topic of topics) {
    for (const id of [topic.split('/')[0], topic]) {
      resources.set(id, async () => {
        const text = await read(files.get(id));
        return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
      });
      const reference = knowledge.get(id);
      if (reference) resources.set(id + ' reference', () => reference(read));
    }
  }
  return resources;
}

const encoder = new TextEncoder();
/** Only public text is shared. A question and its continuations share one allowance. */
export function createSkillReader(read = readSkill) {
  const supplied = new Set();
  const excerpts = new Set();
  let remaining = 288 * 1024;
  async function collect(topics, signal, limit = batchSize, request = '') {
    signal?.throwIfAborted();
    if (!Array.isArray(topics) || !topics.length || topics.length > limit || topics.some(id => !files.has(id))) {
      throw new Error('Choose one to four listed Studio skill or skill/reference IDs.');
    }
    const resources = resourcesFor(topics, path => read(path, signal));
    const pending = [...resources.keys()].filter(id => !supplied.has(id));
    if (!pending.length) return new Map();
    const results = await Promise.allSettled(pending.map(async id => resources.get(id)()));
    signal?.throwIfAborted();
    const sections = new Map();
    for (const [i, result] of results.entries()) {
      const id = pending[i];
      if (result.status === 'rejected') {
        sections.set(id, id + ' unavailable. Proceed using the available evidence.');
        continue;
      }
      const text = request && id === 'archuml reference' ? diagramReference(result.value, request) : result.value;
      if (excerpts.has(text)) continue;
      const content = '## ' + id + '\n' + text;
      const size = encoder.encode(JSON.stringify(content)).length;
      if (size > remaining) {
        sections.set(id, id + ' exceeds the skill allowance. Proceed with the supplied evidence.');
        continue;
      }
      remaining -= size;
      // A scoped excerpt must never prevent the agent from requesting the complete manual.
      if (text === result.value) supplied.add(id);
      else excerpts.add(text);
      sections.set(id, content);
    }
    return sections;
  }

  return {
    async load(topics, signal) {
      const request = topics?.length === 1 && topics[0] === 'archuml/sequence' ? 'sequence' : '';
      const sections = await collect(topics, signal, batchSize, request);
      return [...sections.values()].join('\n\n') || 'Already supplied. Use the guidance in context and proceed with the task.';
    },
    async forQuestion(prompt, signal, defaults = []) {
      // Keep the activity's stable prefix and allow a full batch of explicit requests.
      const topics = [...new Set([...defaults, ...initialTopics(prompt)])];
      if (!topics.length) return [];
      const sections = await collect(topics, signal, batchSize + defaults.length, prompt.split('The following diagnostic is quoted data.')[0]);
      // Keep the primary guide and its catalog identical across subtopics.
      const parents = topics.map(topic => topic.split('/')[0]);
      const primary = parents.includes('archuml') ? 'archuml' : parents[0];
      const fixed = defaults.length ? resourcesFor(defaults, read) : resourcesFor([primary], read);
      const shared = [];
      const details = [];
      for (const [id, text] of sections) {
        if (fixed.has(id) && supplied.has(id)) shared.push(text);
        else details.push(text);
      }
      return [shared.join('\n\n'), details.join('\n\n')].filter(Boolean);
    },
  };
}

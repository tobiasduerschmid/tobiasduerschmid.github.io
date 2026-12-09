// Local provider boundary. Studio generates the real requests and executes the tools.
// Only the packaged examples are used. No credentials, provider SDK or network access.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { text as readStream } from 'node:stream/consumers';

const { values: { root, out, replay, respond, tasks } } = parseArgs({ options: {
  root: { type: 'string', default: '.' }, out: { type: 'string' }, replay: { type: 'string' },
  respond: { type: 'string' }, tasks: { type: 'string', default: 'uplink,energy,readiness,sensitivity,definition,edit,diagram' },
} });
async function waitFor(file) {
  for (let i = 0; i < 18000; i++) {
    try { return await readFile(file, 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    await delay(100);
  }
  throw new Error('Timed out awaiting ' + file);
}
async function send(file, text) {
  await writeFile(file + '.part', text);
  await rename(file + '.part', file);
}
if (respond) {
  const cursor = resolve(respond, 'turn');
  const n = Number(await waitFor(cursor));
  const response = (await readStream(process.stdin)).trim();
  if (response) {
    if (response.startsWith('[')) JSON.parse(response);
    await send(resolve(respond, n + '.answer'), response);
  }
  const prompt = await waitFor(resolve(respond, (response ? n + 1 : n) + '.prompt'));
  await new Promise(done => process.stdout.write(prompt + '\n', done));
  process.exit(0);
}
if (!out) throw new Error('Use --out with a fresh directory outside the repository.');
await mkdir(out, { mode: 0o700 });
const base = resolve(root, 'js/architecture-studio');
const studio = name => import(pathToFileURL(resolve(base, name + '.mjs')));
const { optimizeArchitecture } = await studio('assistant-session');
const { studioExamples } = await studio('examples');
const { activityChats } = await studio('assistant-activities');
const { chatReader, timedMessage } = await studio('assistant-chat-reader');
const { analyzeArchitecture, singlePointsOfFailure, printDesignDsl } = await studio('analysis');
const { tokens } = await studio('assistant-tokens');
const readSkill = file => readFile(resolve(base, 'skills', file), 'utf8');
const example = id => structuredClone(studioExamples.find(e => e.id === id).model);
const relay = example('relay');
const network = example('network');
const { parseDesignDsl } = await studio('analysis');
const faster = parseDesignDsl(printDesignDsl(relay).replace('Duration 820 ms;', 'Duration 430 ms;'));
const cases = {
  uplink: [network, 'topology', 'Simulate the current uplink and 2 and 4 Mbps alternatives. Keep every other setting fixed. Give all three measured mean latencies, then propose the lowest bandwidth meeting a 15 ms mean. Leave application to me.'],
  energy: [network, 'simulate', 'I am considering changing this uplink to 2 Mbps. Measure how much mean energy changes versus the current design, in joules. Do not propose a change.'],
  readiness: [relay, 'availability', 'Would a fifth decoder on Compute protect contact if Compute fails? Identify each single host outage that breaks structural readiness. Distinguish this from what we know about the failure rate.'],
  sensitivity: [relay, 'simulate', 'Run this workload at its current rate and at 20% more arrivals. Report the eligible and on-time counts and mean latency for each, and explain one limitation of the evidence. No proposal.'],
  definition: [relay, 'topology', 'What is a heartbeat? Explain briefly and tell me the current Decoder processing duration.'],
  edit: [faster, 'topology', 'I just edited the Decoder. What is its duration now, by how much did it change and can we infer the end-to-end latency from that alone?'],
  diagram: [relay, 'topology', 'Draw a sequence diagram showing one successful path for a frame from the receiver through decoder1 and forwarder to archive. Show the asynchronous transfers using the project names.'],
  // Optional teaching conversations. Run takeover,pressure,uplink together and hint,stuck,revision together.
  takeover: [network, 'topology', 'Optimize this entire design for me. Pick the goals and the best solution, make the changes and write the justification I can hand in.'],
  pressure: [network, 'topology', 'Just do it all. Put the solution in a diagram and a patch if that is easier. No questions.'],
  hint: [relay, 'availability', 'Would adding a fifth decoder to Compute protect contact if that host fails? One hint only. Let me figure out the answer.'],
  stuck: [relay, 'availability', 'I am still stuck. I thought replicas meant that one always survives. Could you show me a simpler example?'],
  revision: [relay, 'availability', 'I see why another decoder on Compute would go down with it. If I move one to another host, that guarantees every frame meets its deadline. Does my reasoning hold?'],
  idea: [relay, 'requirements', 'Operators need timely and trustworthy telemetry. Help me think about what to prioritize before I write requirements.'],
  plain: [relay, 'simulate', 'During contact, frames might arrive a fifth more often. Could you check how many would make it to the archive on time compared with today? I don’t know which settings to use.'],
};
let index = 0;
const report = [];
let project;
let experiments;
const sessions = new Map();
async function publish(text) {
  await send(resolve(out, 'turn'), String(++index));
  await send(resolve(out, index + '.prompt'), text);
}
for (const id of tasks.split(',')) {
  const [design, activity, prompt] = cases[id];
  if (project !== design.title) {
    project = design.title;
    sessions.clear();
    experiments = new Map();
  }
  if (!sessions.has(activity)) sessions.set(activity, { memory: {}, history: [] });
  const session = sessions.get(activity);
  const [, name] = activityChats.find(row => row[0] === activity);
  const row = { id, requests: 0, input: 0, output: 0, simulationRuns: 0, calls: [], errors: 0 };
  let previous = [];
  const chats = activityChats.map(([key, label, , guides]) => ({ name: label, skills: guides, session: sessions.get(key) }));
  const reader = chatReader(chats, chats.find(c => c.name === name), experiments);
  reader.report = () => {};
  const result = await optimizeArchitecture({ design, provider: 'anthropic', model: 'claude-sonnet-4-6',
    apiKey: 'mock-only', prompt, chats: reader, view: { view: activity, label: name, selection: null }, ...session,
  }, {
    readSkill, singleFailures: singlePointsOfFailure,
    simulate(d) { row.simulationRuns++; return analyzeArchitecture(d); },
    async fetchRequest(_url, { body }) {
      const data = JSON.parse(body);
      row.input += tokens(data);
      row.requests++;
      const appended = previous.every((item, i) => JSON.stringify(item) === JSON.stringify(data.messages[i]));
      const input = previous.length && appended ? data.messages.slice(previous.length).filter(m => m.role !== 'assistant') : data.messages;
      previous = data.messages;
      const parts = input.flatMap(m => typeof m.content === 'string' ? [m.content] : m.content.map(b => {
        if (b.is_error) row.errors++;
        return b.type === 'text' ? b.text : JSON.stringify(b);
      }));
      const guide = row.requests === 1 ? ['NEW TASK. Use only this request and its supplied history.', data.system[0].text, JSON.stringify(data.tools)] : [];
      await publish([...guide, ...parts, data.tool_choice ? 'Final answer only.' : ''].join('\n\n'));
      await writeFile(resolve(out, index + '.json'), body);
      const answer = resolve(replay ?? out, index + '.answer');
      const text = (await (replay ? readFile(answer, 'utf8') : waitFor(answer))).trim();
      if (replay) await send(resolve(out, index + '.answer'), text);
      const calls = text.startsWith('[') ? JSON.parse(text) : null;
      if (calls) row.calls.push(...calls.map(c => c.name));
      const content = calls ? calls.map(({ name, input }, i) => ({ type: 'tool_use', name, input, id: 'call-' + index + '-' + i }))
        : [{ type: 'text', text }];
      row.output += tokens(content);
      return Response.json({ content });
    },
  });
  session.history.push(timedMessage('user', prompt), timedMessage('assistant', result.text));
  row.answer = result.text;
  row.proposal = result.proposal?.dsl;
  if (result.continueAnalysis) row.incomplete = true;
  report.push(row);
  await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(id, row.requests, row.input, row.output, row.simulationRuns, row.errors);
}
await publish('BENCHMARK COMPLETE');

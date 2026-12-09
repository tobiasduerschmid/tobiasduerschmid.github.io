// Compare two local runs of benchmark-architecture-studio.mjs. This script never sends requests.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { tokens } from '../js/architecture-studio/assistant-tokens.mjs';
import { studioExamples } from '../js/architecture-studio/examples.mjs';
import { printDesignDsl } from '../js/architecture-studio/analysis.mjs';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
const uplink = printDesignDsl(studioExamples.find(item => item.id === 'network').model);
const proposal = uplink.replace('Bandwidth 1 Mbps;', 'Bandwidth 2 Mbps;');

// Optimistic warm-session scenario for the harness's Anthropic payloads.
// Credit only an identical prefix that ended at a previously written boundary.
// No credit for arbitrary shared substrings or an assumed provider-side session.
function prefixMeter() {
  const written = new Map();
  return ({ model, tools, system, messages, cache_control }) => {
    assert.equal(model, 'claude-sonnet-4-6');
    let read = 0, end = 0;
    const prefixes = [];
    for (let n = 0; n <= messages.length; n++) {
      const last = n ? messages[n - 1].content : system;
      const marked = last.at(-1)?.cache_control || (n === messages.length && cache_control);
      const prefix = { tools, system, messages: messages.slice(0, n) };
      const key = JSON.stringify(prefix);
      read = written.get(key) ?? read;
      if (!marked) continue;
      end = tokens(prefix);
      if (end >= 1024) prefixes.push([key, end]);
    }
    for (const [key, length] of prefixes) written.set(key, length);
    return { read, write: Math.max(0, end - read) };
  };
}

async function measure(dir) {
  const records = await json(join(dir, 'report.json'));
  const meter = prefixMeter();
  const results = [];
  let turn = 0;
  for (const row of records) {
    const { id, input, output, simulationRuns, calls, requests } = row;
    assert.ok(row.answer && !row.errors && !row.incomplete, id + ' needs review');
    assert.equal(row.proposal, id === 'uplink' ? proposal : undefined, id + ' unexpected proposal');
    let read = 0, write = 0, counted = 0;
    for (let round = 0; round < requests; round++) {
      const request = await json(join(dir, ++turn + '.json'));
      counted += tokens(request);
      const usage = meter(request);
      read += usage.read;
      write += usage.write;
    }
    assert.equal(counted, input);
    const uncached = (3 * input + 15 * output) / 1e6;
    const warm = (3 * (input - read - write) + 0.3 * read + 3.75 * write + 15 * output) / 1e6;
    results.push({ id, input, output, requests, tools: calls.length, simulationRuns, read, write, uncached, warm });
  }
  return results;
}

const dirs = process.argv.slice(2);
if (dirs.length !== 2) throw new Error('Pass the baseline and optimized run directories.');
const [before, after] = await Promise.all(dirs.map(measure));
assert.deepEqual(after.map(r => r.id), before.map(r => r.id));
console.table(before.flatMap((row, i) => [{ run: 'before', ...row }, { run: 'after', ...after[i] }]));
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
console.table(Object.keys(before[0]).filter(key => key !== 'id').map(metric => {
  const a = sum(before, metric);
  const b = sum(after, metric);
  return { metric, before: +a.toFixed(6), after: +b.toFixed(6), reductionPercent: a ? +(100 * (1 - b / a)).toFixed(1) : null };
}));

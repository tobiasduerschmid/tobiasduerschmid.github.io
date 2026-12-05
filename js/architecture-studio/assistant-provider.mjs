/** One user-initiated optimization request. Provider transcripts live only for this call. */
import { canonicalJson } from './comparison-runs.mjs';

export const DEFAULT_MODELS = Object.freeze({ openai: 'gpt-4.1-mini', anthropic: 'claude-sonnet-4-6' });
const maxToolRounds = 24;
const maxToolCalls = 64;

const openAI = {
  endpoint: 'https://api.openai.com/v1/responses',
  headers: key => ({ Authorization: 'Bearer ' + key }),
  request({ model, instructions, tools, finalAnswer, maxOutputTokens }, history) {
    return {
      model, instructions, input: history, store: false,
      ...(tools && { include: ['reasoning.encrypted_content'], tools: tools.map(tool => ({ type: 'function', ...tool, strict: false })) }),
      ...(maxOutputTokens && { max_output_tokens: maxOutputTokens }),
      ...(finalAnswer && { tool_choice: 'none' }),
    };
  },
  read(response) {
    if (response.status === 'incomplete') throw new Error('OpenAI stopped before completing its response. Try a smaller change.');
    if (!Array.isArray(response.output)) throw new Error('OpenAI returned an unreadable response.');
    const calls = response.output.filter(item => item.type === 'function_call')
      .map(item => ({ id: item.call_id, name: item.name, argumentsText: item.arguments }));
    const text = response.output.filter(item => item.type === 'message').flatMap(item => item.content)
      .map(part => part.text || part.refusal).filter(Boolean).join('\n');
    return { calls, text, assistantItems: response.output };
  },
  results: results => results.map(result => ({ type: 'function_call_output', call_id: result.id, output: result.content })),
};

const anthropic = {
  endpoint: 'https://api.anthropic.com/v1/messages',
  headers: key => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }),
  request({ model, instructions, tools, finalAnswer, maxOutputTokens }, history) {
    return {
      model, system: instructions, messages: history, max_tokens: maxOutputTokens || 16384,
      ...(tools && { tools: tools.map(({ name, description, parameters }) => ({ name, description, input_schema: parameters })) }),
      ...(finalAnswer && { tool_choice: { type: 'none' } }),
    };
  },
  read(response) {
    if (response.stop_reason === 'max_tokens') throw new Error('Anthropic reached its output limit. Try a smaller change.');
    if (!Array.isArray(response.content)) throw new Error('Anthropic returned an unreadable response.');
    const calls = response.content.filter(item => item.type === 'tool_use')
      .map(item => ({ id: item.id, name: item.name, input: item.input }));
    const text = response.content.filter(item => item.type === 'text').map(item => item.text).join('\n');
    return { calls, text, assistantItems: [{ role: 'assistant', content: response.content }] };
  },
  results: results => [{ role: 'user', content: results.map(result => ({
    type: 'tool_result', tool_use_id: result.id, content: result.content, is_error: result.failed,
  })) }],
};

const providers = new Map([['openai', openAI], ['anthropic', anthropic]]);

function providerForRequest(provider, apiKey) {
  if (globalThis.isSecureContext === false) throw new Error('Open Architecture Studio over HTTPS or localhost to use an API key.');
  const adapter = providers.get(provider);
  if (!adapter) throw new Error('Choose OpenAI or Anthropic.');
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]+$/.test(apiKey)) throw new Error('Enter a provider API key without whitespace.');
  return adapter;
}

function recentExchanges(history = []) {
  const messages = [];
  let bytesLeft = 64 * 1024;
  const utf8 = new TextEncoder();
  for (let end = history.length; end >= 2 && messages.length < 24; end -= 2) {
    const [question, answer] = history.slice(end - 2, end);
    if (question.role !== 'user' || answer.role !== 'assistant'
        || typeof question.content !== 'string' || typeof answer.content !== 'string') break;
    bytesLeft -= utf8.encode(question.content).length + utf8.encode(answer.content).length;
    if (bytesLeft < 0) break;
    messages.unshift({ role: 'user', content: question.content }, { role: 'assistant', content: answer.content });
  }
  return messages;
}

function requestError(status) {
  if (status === 401 || status === 403) return 'Check the provider key and its permissions.';
  if (status === 429) return 'The provider rate or spending limit was reached.';
  if (status === 404) return 'Check the model name and model access for this key.';
  if (status === 400 || status === 413) return 'Check model compatibility and the size of your request.';
  return 'Try again when the provider is available.';
}

async function requestTurn(adapter, options, history, fetchRequest) {
  const { apiKey, signal } = options;
  const data = await fetchProviderJson(adapter.endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...adapter.headers(apiKey) },
    body: JSON.stringify(adapter.request(options, history)), signal,
  }, fetchRequest);
  return adapter.read(data);
}

/** A single text request with no workspace, tool definitions, transcript, or follow-up requests. */
export async function requestBriefText({ provider, model, apiKey, instructions, prompt, signal }, fetchRequest = globalThis.fetch) {
  signal?.throwIfAborted();
  const adapter = providerForRequest(provider, apiKey);
  const settings = { model: model || DEFAULT_MODELS[provider], apiKey, instructions, signal, maxOutputTokens: 384 };
  const reply = await requestTurn(adapter, settings, [{ role: 'user', content: prompt }], fetchRequest);
  signal?.throwIfAborted();
  if (reply.calls.length || !reply.text?.trim()) throw new Error('The provider returned no spoken summary.');
  return reply.text.trim();
}

async function fetchProviderJson(endpoint, init, fetchRequest) {
  const { signal } = init;
  let response;
  try {
    response = await fetchRequest(endpoint, {
      ...init,
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
    });
  } catch {
    signal?.throwIfAborted();
    throw new Error('Could not reach the selected AI provider. Check your connection.');
  }
  // Error bodies may echo credentials or fragments of the design. Only surface the status.
  if (!response.ok) throw new Error('Provider request failed (' + response.status + '). ' + requestError(response.status));
  let data;
  try { data = await response.json(); }
  catch {
    signal?.throwIfAborted();
    throw new Error('The provider returned an unreadable response.');
  }
  return data;
}

/** Discover account-specific IDs. Pagination cursors are data, never request URLs. */
export async function listProviderModels({ provider, apiKey, signal }, fetchRequest = globalThis.fetch) {
  if (globalThis.isSecureContext === false) throw new Error('Open Architecture Studio over HTTPS or localhost.');
  const adapter = providers.get(provider);
  if (!adapter || !apiKey) throw new Error('Choose a provider and enter or unlock its key first.');
  const url = new URL('/v1/models', adapter.endpoint);
  const ids = new Map();
  const cursors = new Set();
  if (provider === 'anthropic') url.searchParams.set('limit', '1000');
  while (true) {
    const page = await fetchProviderJson(url.href, { headers: adapter.headers(apiKey), signal }, fetchRequest);
    if (!Array.isArray(page.data)) throw new Error('The provider returned an unreadable model list.');
    for (const { id, display_name } of page.data) {
      if (typeof id === 'string' && id) ids.set(id, { id, label: display_name || id });
    }
    if (provider !== 'anthropic' || !page.has_more) break;
    if (!page.last_id || cursors.has(page.last_id)) throw new Error('The provider returned an incomplete model list.');
    cursors.add(page.last_id);
    url.searchParams.set('after_id', page.last_id);
  }
  return [...ids.values()].sort((a, b) => a.label.localeCompare(b.label));
}

function toolArguments(call) {
  if (!Object.hasOwn(call, 'argumentsText')) return call.input;
  try { return JSON.parse(call.argumentsText); }
  catch { return null; }
}

async function runTool(call, args, options) {
  const failed = content => ({ id: call.id, failed: true, content });
  if (!options.tools.some(tool => tool.name === call.name)) return failed('Unknown Studio tool.');
  if (!args || typeof args !== 'object' || Array.isArray(args)) return failed('Tool arguments must be an object.');
  try {
    const result = await options.executeTool(call.name, args, { signal: options.signal, onStatus: options.onStatus });
    return { id: call.id, content: typeof result === 'string' ? result : JSON.stringify(result), failed: false };
  } catch (error) {
    options.signal?.throwIfAborted();
    // The tool executor supplies recoverable DSL or simulation diagnostics to the model.
    return failed(String(error?.message || 'Studio could not complete the tool call.').replaceAll(options.apiKey, '[redacted]'));
  }
}

async function summarize(adapter, settings, history, fetchRequest) {
  settings.signal?.throwIfAborted();
  settings.onStatus?.('Summarizing the available evidence…');
  const instructions = settings.instructions + '\nAnswer the current question using the evidence already gathered. Before any substantial list, table, code, or diagram, give a short standalone conversational takeaway with what matters and the next step. For a simple question, that takeaway may be the entire answer. Mention a missing measurement when it affects the recommendation. Only call an effect measured if a completed run supports it.';
  try {
    const final = await requestTurn(adapter, { ...settings, finalAnswer: true, instructions }, history, fetchRequest);
    settings.signal?.throwIfAborted();
    if (!final.calls.length && final.text?.trim()) return final.text;
  } catch (error) {
    settings.signal?.throwIfAborted();
    if (!settings.localSummary) throw error;
    return settings.localSummary(error.message);
  }
  if (settings.localSummary) return settings.localSummary('The provider returned no final text.');
  throw new Error('The provider returned no final answer.');
}

export function startAssistantTranscript({ history, prompt }) {
  const opening = [...recentExchanges(history), { role: 'user', content: prompt }];
  const exchanges = [];
  const messages = () => opening.concat(...exchanges);
  const add = items => exchanges.push(items);
  const byteLength = items => new TextEncoder().encode(JSON.stringify(items)).length;
  return {
    messages, add,
    continueFrom(text, request, describeWorkspace) {
      const user = { role: 'user', content: request };
      const last = [{ role: 'assistant', content: text }, user];
      add(last);
      // Keep an allowance for the next segment's tool outputs. This is a local byte budget, not a model token limit.
      const resumeBytes = 192 * 1024;
      if (byteLength(messages()) <= resumeBytes) return;
      user.content += '\nEarlier tool exchanges were compacted. All original results remain available through read_studio. Current workspace:\n'
        + JSON.stringify(describeWorkspace());
      let room = resumeBytes - byteLength(opening) - byteLength(last);
      let firstKept = exchanges.length - 1;
      while (firstKept > 0) {
        room -= byteLength(exchanges[firstKept - 1]);
        if (room < 0) break;
        firstKept--;
      }
      // Each exchange keeps its reasoning, calls and linked outputs together for both provider protocols.
      exchanges.splice(0, firstKept);
    },
  };
}

/** Append completed tool exchanges to this transcript so an explicit continuation can reuse their evidence. */
export async function runAssistantSegment(options, transcript, fetchRequest = globalThis.fetch) {
  const { provider, apiKey, signal } = options;
  const adapter = providerForRequest(provider, apiKey);
  const settings = { ...options, model: options.model || DEFAULT_MODELS[provider] };
  let callCount = 0;
  let previousBatch;
  for (let turn = 0; turn < maxToolRounds && callCount < maxToolCalls; turn++) {
    signal?.throwIfAborted();
    const reply = await requestTurn(adapter, settings, transcript.messages(), fetchRequest);
    signal?.throwIfAborted();
    if (!reply.calls.length) {
      if (!reply.text) throw new Error('The provider returned no answer. Try rephrasing the request.');
      return { text: reply.text, paused: false };
    }
    const batch = reply.calls.map(call => {
      if (typeof call.id !== 'string' || !call.id) throw new Error('The provider returned an incomplete tool call.');
      const args = toolArguments(call);
      return { call, args };
    });
    // A repeated batch can only repeat the previous evidence. Keep the previous completed exchange for synthesis.
    const signature = canonicalJson(batch.map(({ call, args }) => [call.name, args]));
    if (signature === previousBatch) break;
    const results = [];
    try {
      for (const { call, args } of batch) {
        signal?.throwIfAborted();
        if (callCount < maxToolCalls) {
          callCount++;
          results.push(await runTool(call, args, settings));
        } else {
          results.push({ id: call.id, failed: true, content: 'Unexecuted. Use the completed results for your answer.' });
        }
      }
    } finally {
      // Keep completed work on cancellation. A resumed transcript needs a linked result for every original call.
      for (const { call } of batch.slice(results.length)) {
        results.push({ id: call.id, failed: true, content: 'Interrupted before completion. Retry if this result is still needed.' });
      }
      transcript.add([...reply.assistantItems, ...adapter.results(results)]);
    }
    // A later tool in a mixed batch may have supplied a prerequisite that an earlier tool was missing.
    previousBatch = results.every(result => result.failed === results[0].failed) ? signature : undefined;
  }
  return { text: await summarize(adapter, settings, transcript.messages(), fetchRequest), paused: true };
}

/** One-shot provider interface for callers that only need a reply. */
export async function runAssistant(options, fetchRequest = globalThis.fetch) {
  const reply = await runAssistantSegment(options, startAssistantTranscript(options), fetchRequest);
  return reply.text;
}

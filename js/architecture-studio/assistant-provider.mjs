/** One user-initiated optimization request. Provider transcripts live only for this call. */
import { reasoningOptions } from './assistant-effort.mjs';
import { ProviderRequestError, requestError } from './assistant-request-error.mjs';
import { providerUsage } from './assistant-usage.mjs';
import { canonicalJson } from './comparison-runs.mjs';
import { anthropicPrompt, responsesPrompt } from './assistant-prompt-cache.mjs';

export const DEFAULT_MODELS = Object.freeze({
  openai: 'gpt-4.1-mini', anthropic: 'claude-sonnet-4-6', openrouter: 'moonshotai/kimi-k2.7-code',
  free: 'openrouter/free',
});
const maxToolRounds = 24;
const maxToolCalls = 64;
const responseLimitMinutes = 3;
// An interrupted request can resume at the last complete tool exchange.
// Every continuation must pass the same credential and budget checks again.
export class InterruptedReply extends Error {}

function validBlocks(blocks) {
  return Array.isArray(blocks) && blocks.every(block => block && typeof block === 'object' && !Array.isArray(block));
}

const openAI = {
  name: 'OpenAI',
  endpoint: 'https://api.openai.com/v1/responses',
  headers: key => ({ Authorization: 'Bearer ' + key }),
  request(options, history) {
    const { model, tools, finalAnswer, maxOutputTokens } = options;
    return {
      model, ...reasoningOptions(options), ...responsesPrompt(options, history), store: false,
      ...(tools && { include: ['reasoning.encrypted_content'], tools: tools.map(tool => ({ type: 'function', ...tool, strict: false })) }),
      ...(maxOutputTokens && { max_output_tokens: maxOutputTokens }),
      ...(finalAnswer && { tool_choice: 'none' }),
    };
  },
  read(response) {
    if (response.status === 'failed' || response.error) throw new InterruptedReply('The provider could not complete this request. Check model access and credits.');
    if (response.status === 'incomplete') throw new InterruptedReply('The provider stopped before completing its response. Try a smaller change.');
    if (!validBlocks(response.output) || response.output.some(item => item.type === 'message' && !validBlocks(item.content))) {
      throw new InterruptedReply('The provider returned an unreadable response.');
    }
    const calls = response.output.filter(item => item.type === 'function_call')
      .map(item => ({ id: item.call_id, name: item.name, argumentsText: item.arguments }));
    const text = response.output.filter(item => item.type === 'message').flatMap(item => item.content)
      .map(part => part.text || part.refusal).filter(Boolean).join('\n');
    return { calls, text, assistantItems: response.output };
  },
  results: results => results.map(result => ({ type: 'function_call_output', call_id: result.id, output: result.content })),
};

const anthropic = {
  name: 'Anthropic',
  endpoint: 'https://api.anthropic.com/v1/messages',
  headers: key => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }),
  request(options, history) {
    const { model, tools, finalAnswer, maxOutputTokens } = options;
    return {
      model, ...reasoningOptions(options), ...anthropicPrompt(options, history), max_tokens: maxOutputTokens || 16384,
      ...(tools && { tools: tools.map(({ name, description, parameters }) => ({ name, description, input_schema: parameters })) }),
      ...(finalAnswer && { tool_choice: { type: 'none' } }),
    };
  },
  read(response) {
    if (response.stop_reason === 'max_tokens') throw new InterruptedReply('Anthropic reached its output limit. Try a smaller change.');
    if (!validBlocks(response.content)) throw new InterruptedReply('Anthropic returned an unreadable response.');
    const calls = response.content.filter(item => item.type === 'tool_use')
      .map(item => ({ id: item.id, name: item.name, input: item.input }));
    const text = response.content.filter(item => item.type === 'text').map(item => item.text).join('\n');
    return { calls, text, assistantItems: [{ role: 'assistant', content: response.content }] };
  },
  results: results => [{ role: 'user', content: results.map(result => ({
    type: 'tool_result', tool_use_id: result.id, content: result.content, is_error: result.failed,
  })) }],
};

const openRouter = { ...openAI, name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1/responses' };
const providers = new Map([['openai', openAI], ['anthropic', anthropic], ['openrouter', openRouter]]);

function providerForRequest(provider, apiKey) {
  if (globalThis.isSecureContext === false) throw new Error('Open Architecture Studio over HTTPS or localhost to use an API key.');
  const adapter = provider === 'free' ? openRouter : providers.get(provider);
  if (!adapter) throw new Error('Choose a supported provider.');
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]+$/.test(apiKey)) throw new Error('Enter a provider API key without whitespace.');
  return adapter;
}

// Bound each network round, including the response body. The conversation's
// own signal must stay live so the user can resume completed tool work.
async function fetchTurn(adapter, options, history, fetchRequest) {
  const { apiKey, signal, onStatus } = options;
  const deadline = new AbortController();
  const round = signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal;
  const start = Date.now();
  const progress = onStatus && setInterval(() => {
    if (round.aborted) return;
    const seconds = Math.floor((Date.now() - start) / 1000);
    onStatus(`Waiting for ${adapter.name} · ${seconds} s elapsed…`);
  }, 15_000);
  const timeout = setTimeout(() => deadline.abort(new InterruptedReply(
    `The request to ${adapter.name} timed out after ${responseLimitMinutes} minutes.`,
  )), responseLimitMinutes * 60_000);
  try {
    return await fetchProviderJson(adapter.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...adapter.headers(apiKey) },
      body: JSON.stringify(adapter.request(options, history)), signal: round,
    }, fetchRequest);
  } finally {
    clearInterval(progress);
    clearTimeout(timeout);
  }
}

async function requestTurn(adapter, selection, history, fetchRequest) {
  // Enforce the free route at the transport boundary, including summaries, retries and continuations.
  const options = selection.provider === 'free'
    ? { ...selection, provider: 'openrouter', model: DEFAULT_MODELS.free, effort: '' } : selection;
  await options.spending?.before(options.provider, options.model);
  options.signal?.throwIfAborted();
  let response;
  try {
    response = await fetchTurn(adapter, options, history, fetchRequest);
  } catch (error) {
    if (selection.provider === 'free' && error instanceof ProviderRequestError) {
      if (error.status === 401) throw new InterruptedReply('Your OpenRouter session expired. Disconnect in ThinkMate options and sign in again.');
      if ([402, 403, 404, 429, 503].includes(error.status)) {
        throw new InterruptedReply('OpenRouter has no free model available for this request. Check your free request limits or try again later.');
      }
    }
    throw error;
  }
  const { data, headers } = response;
  const usage = providerUsage(options, data.usage, headers);
  await options.spending?.record(options.provider, options.model, usage);
  options.onUsage?.(usage);
  return adapter.read(data);
}

/** Only switch known paid models. Preserve custom deployments, router suffixes and the selected vendor. */
export function summaryModel(provider, model) {
  const router = provider === 'openrouter';
  const id = (router ? model : provider + '/' + model).replace(/-(?:\d{4}-\d{2}-\d{2}|\d{8})$/, '');
  if (/^anthropic\/claude-(?:sonnet|opus|fable|mythos)-[45](?:[.-]\d+)?$/.test(id)) {
    return router ? 'anthropic/claude-haiku-5.5' : 'claude-haiku-5-5';
  }
  if (/^openai\/(?:gpt-(?:4o|4\.1|5(?:\.\d+)?|6(?:\.\d+)?)(?:-mini|-sol|-astra|-terra)?|o3|o3-mini|o4-mini)$/.test(id)) {
    return router ? 'openai/gpt-6-luna' : 'gpt-6-luna';
  }
  return model;
}

/** Summaries have no tools or workspace. Only a rejected model choice warrants another request. */
export async function requestBriefText({ provider, model, apiKey, instructions, prompt, signal, onStatus, spending, maxOutputTokens = 384 }, fetchRequest = globalThis.fetch) {
  signal?.throwIfAborted();
  const adapter = providerForRequest(provider, apiKey);
  const selected = model || DEFAULT_MODELS[provider];
  const preferred = summaryModel(provider, selected);
  const settings = { provider, spending, apiKey, instructions, signal, onStatus, maxOutputTokens, effort: 'none' };
  const send = id => requestTurn(adapter, { ...settings, model: id }, [{ role: 'user', content: prompt }], fetchRequest);
  let reply;
  try {
    reply = await send(preferred);
  } catch (error) {
    signal?.throwIfAborted();
    if (selected === preferred || !(error instanceof ProviderRequestError) ||
        (error.kind !== 'model' && error.status !== 403)) throw error;
    reply = await send(selected);
  }
  signal?.throwIfAborted();
  if (reply.calls.length || !reply.text?.trim()) throw new Error('The provider returned no summary.');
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
    throw new InterruptedReply('Could not reach the selected AI provider. Check your connection.');
  }
  if (!response.ok) throw await requestError(response, signal);
  let data;
  try { data = await response.json(); }
  catch {
    signal?.throwIfAborted();
    throw new InterruptedReply('The provider returned an unreadable response.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InterruptedReply('The provider returned an unreadable response.');
  return { data, headers: response.headers };
}

/** Discover account-specific IDs. Pagination cursors are data, never request URLs. */
export async function listProviderModels({ provider, apiKey, signal }, fetchRequest = globalThis.fetch) {
  if (globalThis.isSecureContext === false) throw new Error('Open Architecture Studio over HTTPS or localhost.');
  const adapter = providers.get(provider);
  if (!adapter || !apiKey) throw new Error('Choose a provider and enter or unlock its key first.');
  const url = new URL('models', adapter.endpoint);
  if (provider === 'openrouter') url.searchParams.set('supported_parameters', 'tools');
  const ids = new Map();
  const cursors = new Set();
  if (provider === 'anthropic') url.searchParams.set('limit', '1000');
  while (true) {
    const { data: page } = await fetchProviderJson(url.href, { headers: adapter.headers(apiKey), signal }, fetchRequest);
    if (!Array.isArray(page.data)) throw new Error('The provider returned an unreadable model list.');
    for (const item of page.data) {
      const { id, display_name } = item;
      const router = provider === 'openrouter';
      if (router && Array.isArray(item.supported_parameters) && !item.supported_parameters.includes('tools')) continue;
      const limit = router ? item.context_length : item.max_input_tokens;
      if (typeof id === 'string' && id) ids.set(id, { id, label: router && item.name ? item.name + ' · ' + id : display_name || id,
        ...(Number.isSafeInteger(limit) && limit > 0 && { inputLimit: limit }) });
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

// Retry only a rejected request whose payload we can repair. The tool loop
// stays outside the retry so completed edits and simulations run just once.
async function requestWithHistory(adapter, settings, transcript, fetchRequest) {
  const send = () => requestTurn(adapter, settings, transcript.messages(), fetchRequest);
  try { return await send(); }
  catch (error) {
    settings.signal?.throwIfAborted();
    if (!(error instanceof ProviderRequestError)) throw error;
    const repaired = error.kind === 'signature' && settings.provider === 'anthropic'
      ? transcript.dropThinking()
      : (error.kind === 'context' || error.kind === 'tools') && settings.localSummary && transcript.summarizeTools();
    if (!repaired) throw error;
    settings.onStatus?.('Retrying with the completed Studio work…');
    return send();
  }
}

async function summarize(adapter, settings, transcript, fetchRequest) {
  settings.signal?.throwIfAborted();
  settings.onStatus?.('Summarizing the available evidence…');
  try {
    const final = await requestWithHistory(adapter, { ...settings, finalAnswer: true }, transcript, fetchRequest);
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

/** Append completed tool exchanges to this transcript so an explicit continuation can reuse their evidence. */
export async function runAssistantSegment(options, transcript, fetchRequest = globalThis.fetch) {
  const { provider, apiKey, signal } = options;
  const adapter = providerForRequest(provider, apiKey);
  const settings = { ...options, model: options.model || DEFAULT_MODELS[provider],
    snapshot: transcript.snapshot, guidance: transcript.guidance, historyEnd: transcript.historyEnd };
  let callCount = 0;
  let previousBatch;
  for (let turn = 0; turn < maxToolRounds && callCount < maxToolCalls; turn++) {
    signal?.throwIfAborted();
    let reply;
    try {
      reply = await requestWithHistory(adapter, settings, transcript, fetchRequest);
      if (!reply.calls.length && !reply.text?.trim()) throw new InterruptedReply('The provider returned no answer.');
      if (reply.calls.some(call => typeof call.id !== 'string' || !call.id.trim())) {
        throw new InterruptedReply('The provider returned an incomplete tool call.');
      }
    } catch (error) {
      signal?.throwIfAborted();
      if (!callCount || !settings.localSummary) throw error;
      if (error instanceof ProviderRequestError && [400, 413].includes(error.status)) {
        // A rejected history needs a smaller record before the next request.
        transcript.summarizeTools();
        return { text: settings.localSummary(error.message), paused: true };
      }
      if (error instanceof InterruptedReply || error instanceof ProviderRequestError) {
        return { text: error.message + ' Choose **Continue analysis** to resume with the completed tool results.', paused: true };
      }
      throw error;
    }
    signal?.throwIfAborted();
    if (!reply.calls.length) return { text: reply.text, paused: false };
    const batch = reply.calls.map(call => ({ call, args: toolArguments(call) }));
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
      const keep = results.filter((result, i) => !result.failed && batch[i].call.name === settings.retainTool)
        .map(result => result.content);
      transcript.add([...reply.assistantItems, ...adapter.results(results)], keep);
    }
    if (results.some(result => result.failed)) settings.onStatus?.('Reviewing what went wrong…');
    // A later tool in a mixed batch may have supplied a prerequisite that an earlier tool was missing.
    previousBatch = results.every(result => result.failed === results[0].failed) ? signature : undefined;
  }
  return { text: await summarize(adapter, settings, transcript, fetchRequest), paused: true };
}

/** One-shot provider interface for callers that only need a reply. */
export async function runAssistant(options, fetchRequest = globalThis.fetch) {
  const { startAssistantTranscript } = await import('./assistant-context.mjs');
  const reply = await runAssistantSegment(options, startAssistantTranscript(options), fetchRequest);
  return reply.text;
}

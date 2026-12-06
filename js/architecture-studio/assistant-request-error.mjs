// Provider errors may echo credentials, prompts or DSL. Match known causes
// locally and show only Studio-authored text. Never log or retain the body.
const guidance = {
  credentials: 'Check the provider key and its permissions.',
  rate: 'The provider rate or spending limit was reached.',
  model: 'Check the model name and model access for this key.',
  billing: 'Check your provider’s credit balance and workspace spending limit before retrying.',
  context: 'The request exceeds the provider’s size or context limit. Try a new chat or a model with a larger context window.',
  signature: 'Claude rejected signed reasoning from an earlier step.',
  tools: 'The provider rejected the tool history.',
  effort: 'The model rejected the thinking settings. Choose Provider default under Reasoning effort in ThinkMate options.',
  cache: 'The model rejected the prompt caching settings. Check the selected model in ThinkMate options.',
  invalid: 'The provider rejected the request. Check your model and reasoning settings in ThinkMate options and verify your provider account has credit.',
  other: 'Try again when the provider is available.',
};

function rejectionKind(message) {
  if (/credit balance|insufficient (?:credits|funds)|spend(?:ing)? limit|billing|insufficient_quota/i.test(message)) return 'billing';
  if (/bound to a different conversation|prefix_binding_mismatch|signature.*thinking|thinking.*signature/i.test(message)) return 'signature';
  if (/context_length_exceeded|prompt is too long|context (?:length|window)|too many (?:input )?tokens|request_too_large/i.test(message)) return 'context';
  if (/cache_control|cache breakpoint|prompt_cache/i.test(message)) return 'cache';
  if (/tool_use_id|tool_result|function_call_output/i.test(message)) return 'tools';
  if (/thinking|reasoning[._]effort|output_config.*effort/i.test(message)) return 'effort';
  return 'invalid';
}

export class ProviderRequestError extends Error {
  constructor(status, kind) {
    super('Provider request failed (' + status + '). ' + guidance[kind]);
    this.status = status;
    this.kind = kind;
  }
}

export async function requestError(response, signal) {
  const { status } = response;
  const kinds = { 401: 'credentials', 402: 'billing', 403: 'credentials', 404: 'model', 413: 'context', 429: 'rate' };
  if (status !== 400) return new ProviderRequestError(status, kinds[status] ?? 'other');
  let error;
  try { ({ error } = await response.json()); }
  catch { signal?.throwIfAborted(); }
  const detail = [error?.code, error?.param, error?.message].filter(field => typeof field === 'string').join(' ').slice(0, 2048);
  return new ProviderRequestError(status, rejectionKind(detail));
}

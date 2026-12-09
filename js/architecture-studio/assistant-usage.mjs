// The history allowance is independent of the provider's complete input.
export const chatTokenLimit = 16 * 1024;

// Only documented IDs. Prefer the selected account's model metadata and
// leave the denominator unknown for unrecognized or custom deployments.
const modelWindows = new Map([
  ['moonshotai/kimi-k2.7-code', 262144],
  ['openai/gpt-4.1-mini', 1047576], ['openai/gpt-4o', 128000],
  ['openai/gpt-5-mini', 400000], ['openai/gpt-5.4', 1050000],
  ['openai/gpt-5.5', 1050000], ['openai/gpt-5.6-sol', 1050000], ['openai/gpt-6.2-sol', 1050000],
  ['openai/gpt-6.2-astra', 1050000],
  ['anthropic/claude-sonnet-4-6', 1000000], ['anthropic/claude-sonnet-5', 1000000],
  ['anthropic/claude-sonnet-5-5', 1000000],
  ['anthropic/claude-opus-4-6', 1000000], ['anthropic/claude-opus-4-7', 1000000],
  ['anthropic/claude-opus-4-8', 1000000],
]);

const valid = value => Number.isSafeInteger(value) && value >= 0;
// Only copy public counters. Cross-origin responses may hide individual headers.
function rateSnapshot(provider, headers) {
  const claude = provider === 'anthropic';
  const fields = claude ? ['requests', 'input-tokens', 'output-tokens'] : ['requests', 'tokens', 'project-tokens'];
  function read(field) {
    const name = claude ? 'anthropic-ratelimit-' + field + '-remaining' : 'x-ratelimit-remaining-' + field;
    const raw = headers?.get?.(name);
    if (/^\d+$/.test(raw) && valid(Number(raw))) return count(Number(raw)) + ' ' + field.replace('-', ' ');
  }
  const counters = fields.map(read);
  if (claude && !counters[1] && !counters[2]) counters.push(read('tokens'));
  return counters.filter(Boolean).join(', ');
}

export function providerUsage({ provider, model, inputLimit }, usage, headers) {
  if (!valid(usage?.input_tokens)) return;
  const claude = provider === 'anthropic';
  const cached = claude ? usage.cache_read_input_tokens : usage.input_tokens_details?.cached_tokens;
  const written = claude ? usage.cache_creation_input_tokens : usage.input_tokens_details?.cache_write_tokens;
  // OpenAI's input total already includes cache hits and writes. Claude reports three disjoint counts.
  const input = usage.input_tokens + (claude ? (cached ?? 0) + (written ?? 0) : 0);
  if (!valid(input)) return;
  const limit = valid(inputLimit) && inputLimit > 0 ? inputLimit : modelWindows.get(provider === 'openrouter' ? model : provider + '/' + model);
  return { provider, model, input, limit, cached, written, output: usage.output_tokens,
    ...(provider === 'openrouter' && { cost: usage.cost }),
    remaining: rateSnapshot(provider, headers), time: new Date().toLocaleTimeString() };
}

const count = n => n.toLocaleString('en-US');
const percent = (n, limit) => Math.min(100, Math.round(1000 * n / limit) / 10);

export function showContextMeter(button, details, { usage, lastRequest, spending }) {
  const { used = 0, notedTurns = 0 } = usage ?? {};
  const history = percent(used, chatTokenLimit);
  const amount = count(used) + ' of ' + count(chatTokenLimit) + ' tokens';
  const local = 'Recent chat history · ' + amount + ' (' + history + '%)';
  let title = local;
  let fill = history;
  let actual = 'Provider usage will appear when the model reports it.';
  if (lastRequest) {
    const { model, input, output, cached, limit } = lastRequest;
    const total = count(input) + (limit ? ' of ' + count(limit) : '') + ' input tokens';
    const fraction = limit ? percent(input, limit) : undefined;
    actual = model + ' · Last request used ' + total + (limit ? ' (' + fraction + '%).' : '. Window size unavailable.');
    if (valid(cached)) actual += ' ' + count(cached) + ' cached.';
    if (valid(output)) actual += ' ' + count(output) + ' output tokens.';
    if (limit) {
      title = 'Model context · ' + total + ' (' + fraction + '%)';
      fill = fraction;
    } else title += ' · Last request used ' + total;
  }
  button.title = title + ' · Usage and rate limits';
  button.setAttribute('aria-label', title);
  button.style.setProperty('--chat-usage', fill + '%');
  details.textContent = actual + '\n' + local + '. Studio counts recent messages locally and summarizes older ones at the limit on the next send.' +
    (notedTurns ? ' Earlier messages have been summarized.' : '');
  if (spending) details.append('\nEstimated spending · ' + spending.summary());
  if (!lastRequest) return;
  const { remaining, time, provider } = lastRequest;
  const limits = remaining ? 'Rate limits at ' + time + ' · ' + remaining + ' remaining.'
    : 'Remaining rate limits unavailable in this browser.';
  const billing = details.ownerDocument.createElement('a');
  const claude = provider === 'anthropic';
  const router = provider === 'openrouter';
  billing.href = router ? 'https://openrouter.ai/settings/credits' : claude ? 'https://platform.claude.com/spending/billing' : 'https://platform.openai.com/settings/organization/billing/overview';
  billing.target = '_blank';
  billing.rel = 'noopener noreferrer';
  billing.textContent = 'Check ' + (router ? 'OpenRouter' : claude ? 'Anthropic' : 'OpenAI') + ' billing and credits (new tab)';
  details.append('\n' + limits + ' ', billing);
}

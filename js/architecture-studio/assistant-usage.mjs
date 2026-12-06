// The history allowance is independent of the provider's complete input.
export const chatTokenLimit = 12 * 1024;

// Only documented IDs. Prefer the selected account's model metadata and
// leave the denominator unknown for unrecognized or custom deployments.
const modelWindows = new Map([
  ['openai/gpt-4.1-mini', 1047576], ['openai/gpt-4o', 128000],
  ['openai/gpt-5-mini', 400000], ['openai/gpt-5.4', 1050000],
  ['openai/gpt-5.5', 1050000], ['openai/gpt-5.6-sol', 1050000], ['openai/gpt-6.2-sol', 1050000],
  ['anthropic/claude-sonnet-4-6', 1000000], ['anthropic/claude-sonnet-5', 1000000],
  ['anthropic/claude-opus-4-6', 1000000], ['anthropic/claude-opus-4-7', 1000000],
  ['anthropic/claude-opus-4-8', 1000000],
]);

const valid = value => Number.isSafeInteger(value) && value >= 0;
export function providerUsage({ provider, model, inputLimit }, usage) {
  if (!valid(usage?.input_tokens)) return;
  const claude = provider === 'anthropic';
  const cached = claude ? usage.cache_read_input_tokens : usage.input_tokens_details?.cached_tokens;
  const written = claude ? usage.cache_creation_input_tokens : usage.input_tokens_details?.cache_write_tokens;
  // OpenAI's input total already includes cache hits and writes. Claude reports three disjoint counts.
  const input = usage.input_tokens + (claude ? (cached ?? 0) + (written ?? 0) : 0);
  if (!valid(input)) return;
  const limit = valid(inputLimit) && inputLimit > 0 ? inputLimit : modelWindows.get(provider + '/' + model);
  return { model, input, limit, cached, output: usage.output_tokens };
}

const count = n => n.toLocaleString('en-US');
const percent = (n, limit) => Math.min(100, Math.round(1000 * n / limit) / 10);

export function showContextMeter(button, details, { usage, lastRequest }) {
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
  button.title = title;
  button.setAttribute('aria-label', title);
  button.style.setProperty('--chat-usage', fill + '%');
  details.textContent = actual + '\n' + local + '. Studio counts recent messages locally and summarizes older ones at the limit on the next send.' +
    (notedTurns ? ' Earlier messages have been summarized.' : '');
}

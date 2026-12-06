// Both catalogs are public. Never put credentials, project or model IDs in the request.
async function download(url) {
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error();
  return response.json();
}

async function catalog() {
  const data = await download('https://models.dev/api.json');
  const rates = new Map();
  for (const provider of ['openai', 'anthropic', 'openrouter']) {
    for (const [id, model] of Object.entries(data[provider]?.models ?? {})) {
      if (model?.cost) rates.set(provider + '/' + id, model.cost);
    }
  }
  if (!rates.size) throw new Error();
  return rates;
}

// LiteLLM publishes per-token prices. Convert once to the same units as Models.dev.
export function fallbackRates(data) {
  const rates = new Map();
  for (const [id, model] of Object.entries(data)) {
    const provider = model?.litellm_provider;
    if (provider !== 'openai' && provider !== 'anthropic') continue;
    function tier(suffix) {
      const rate = field => {
        const value = model[field + suffix];
        if (Number.isFinite(value)) return value * 1e6;
      };
      return { input: rate('input_cost_per_token'), output: rate('output_cost_per_token'),
        cache_read: rate('cache_read_input_token_cost'), cache_write: rate('cache_creation_input_token_cost') };
    }
    const price = tier('');
    price.tiers = [];
    for (const field of Object.keys(model)) {
      const match = /^input_cost_per_token(_above_(\d+)k_tokens)$/.exec(field);
      if (match) price.tiers.push({ ...tier(match[1]), tier: { type: 'context', size: Number(match[2]) * 1000 } });
    }
    rates.set(provider + '/' + id, price);
  }
  return rates;
}

let pending;
let expires = 0;
export function prices() {
  if (pending && Date.now() < expires) return pending;
  expires = Date.now() + 3600000;
  pending = catalog().catch(async () => {
    const data = await download('https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json');
    return fallbackRates(data);
  }).catch(() => {
    expires = Date.now() + 60000;
    return new Map();
  });
  return pending;
}

export function modelPrice(rates, provider, model) {
  const key = provider + '/' + model;
  return rates.get(key) ?? rates.get(key.replace(/-(?:\d{4}-\d{2}-\d{2}|\d{8})$/, ''));
}

// Catalog rates are dollars per million tokens. Store integer nanodollars to
// keep small charges and budget comparisons stable across many tool calls.
export function charge(price, usage) {
  if (usage?.provider === 'openrouter' && Number.isFinite(usage.cost) && usage.cost >= 0) {
    const amount = Math.round(usage.cost * 1e9);
    if (Number.isSafeInteger(amount)) return amount;
  }
  if (!price || !usage) return;
  const { input, cached = 0, written = 0, output } = usage;
  const ordinary = input - cached - written;
  if (![input, ordinary, cached, written, output].every(n => Number.isSafeInteger(n) && n >= 0)) return;
  let rates = price;
  if (Array.isArray(price.tiers)) {
    let threshold = 0;
    for (const tier of price.tiers) {
      if (tier?.tier?.type === 'context' && input > tier.tier.size && tier.tier.size > threshold) {
        rates = tier;
        threshold = tier.tier.size;
      }
    }
  } else if (input > 200000 && price.context_over_200k) rates = price.context_over_200k;
  let sum = 0;
  for (const [tokens, rate] of [[ordinary, rates.input], [cached, rates.cache_read],
    [written, rates.cache_write], [output, rates.output]]) {
    if (!tokens) continue;
    if (!Number.isFinite(rate) || rate < 0) return;
    sum += tokens * rate;
  }
  const cost = Math.round(sum * 1000);
  if (Number.isSafeInteger(cost)) return cost;
}

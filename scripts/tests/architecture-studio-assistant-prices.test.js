const test = require('node:test');
const assert = require('node:assert/strict');
const prices = import('../../js/architecture-studio/assistant-prices.mjs');
const usage = import('../../js/architecture-studio/assistant-usage.mjs');

test('both provider formats charge cache hits, writes and reasoning exactly once', async () => {
  const { charge } = await prices;
  const { providerUsage } = await usage;
  const rates = { input: 2, output: 10, cache_read: 0.1, cache_write: 2.5 };
  const openai = providerUsage({ provider: 'openai' }, {
    input_tokens: 1500, input_tokens_details: { cached_tokens: 300, cache_write_tokens: 200 },
    output_tokens: 100, output_tokens_details: { reasoning_tokens: 80 },
  });
  const claude = providerUsage({ provider: 'anthropic' }, {
    input_tokens: 1000, cache_read_input_tokens: 300, cache_creation_input_tokens: 200, output_tokens: 100,
  });
  for (const tokens of [openai, claude]) assert.equal(charge(rates, tokens), 3530000);
});

test('explicit long-context threshold overrides the legacy bracket and unknown prices stay unknown', async () => {
  const { charge } = await prices;
  const rates = { input: 1, output: 2, context_over_200k: { input: 7 },
    tiers: [{ tier: { type: 'context', size: 272000 }, input: 2, output: 3 }] };
  assert.equal(charge(rates, { input: 272000, output: 0 }), 272000000);
  assert.equal(charge(rates, { input: 272001, output: 0 }), 544002000);
  assert.equal(charge(rates, { input: 5, cached: 2, output: 1 }), undefined);
  assert.equal(charge(undefined, { input: 10, output: 1 }), undefined);
  assert.equal(charge(rates, { input: 5 }), undefined);
});

test('backup feed converts per-token costs and respects the original provider', async () => {
  const { charge, fallbackRates, modelPrice } = await prices;
  const rates = fallbackRates({ example: { litellm_provider: 'openai', input_cost_per_token: 0.000002,
    cache_read_input_token_cost: 0.0000001, output_cost_per_token: 0.00001 } });
  assert.equal(charge(modelPrice(rates, 'openai', 'example'), { input: 1300, cached: 300, output: 100 }), 3030000);
  assert.equal(modelPrice(rates, 'anthropic', 'example'), undefined);
});

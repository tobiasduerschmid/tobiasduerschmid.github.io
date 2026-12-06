import { BytePairEncodingCore } from '../vendor/gpt-tokenizer/4.1.2/BytePairEncodingCore.js';
import { O200K_TOKEN_SPLIT_REGEX } from '../vendor/gpt-tokenizer/4.1.2/encodingParams/constants.js';
import ranks from '../vendor/gpt-tokenizer/4.1.2/bpeRanks/o200k_base.js';

// One local unit for Studio's budgets across providers. Never interpret pasted control
// markers as special tokens or keep a shared cache of fragments from private chats.
const tokenizer = new BytePairEncodingCore({
  bytePairRankDecoder: ranks, tokenSplitRegex: O200K_TOKEN_SPLIT_REGEX,
  specialTokensEncoder: new Map(), mergeCacheSize: 0,
});

export const tokens = value => tokenizer.countNative(JSON.stringify(value));

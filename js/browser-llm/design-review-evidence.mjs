/**
 * Read an authored rubric against the learner's actual assertions. Each
 * required group is one observation, with alternative phrasings. A contrary
 * pattern describes an explicit opposing claim. Unrecognized prose goes on
 * to the semantic judge, so using different vocabulary is allowed.
 */
const NEGATION = /\b(?:not|never|cannot|no longer|without)\b/g;
const DISOWNED = /\b(?:no need to|do not need to|nobody|is unnecessary|are unnecessary|is untrue|not the problem|is harmless|would be wrong to|disagree (?:that|with))\b/;
const REPORTED = /\b(?:agent (?:says|claims)|suppose (?:that|for)|false (?:that|to say)|reject the claim that)\b/;
const SUGGESTION = /\b(?:should|recommend|propose|i would|i'd|let's|i suggest)\b/;
const IMPERATIVE = new RegExp('^(?:(?:instead|then|and|also)[, ]+)?(?:' + [
  'use', 'implement', 'switch', 'make', 'check', 'send', 'write', 'record', 'assert', 'move', 'let',
  'give', 'put', 'keep', 'define', 'declare', 'have', 'require', 'test', 'replace', 'restrict',
  'create', 'publish', 'tag', 'approve', 'accept', 'choose', 'ship', 'treat', 'sanitize', 'escape',
  'increment', 'include', 'change', 'issue', 'transfer', 'copy', 'deep copy', 'lock', 'protect',
  'enforce', 'widen', 'limit', 'return', 'add', 'expose', 'hide', 'log', 'capture', 'increase',
  'remove', 'separate', 'allow', 'store', 'set', 'count', 'take', 'introduce',
  'measure', 'trace', 'simulate', 'validate', 'resolve', 'register', 'squash',
].join('|') + ')\\b');

function normalized(passage) {
  return passage.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
    .replace(/’/g, "'").replace(/[_‐‑–-]/g, ' ').replace(/,(?=\d{3}\b)/g, '')
    .replace(/\bcan't\b/g, 'cannot').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not')
    .replace(/\s+/g, ' ').trim();
}

/** A passage explicitly proposing a change, independent of its place in the review. */
export function isProposedAction(passage) {
  const line = normalized(passage);
  return IMPERATIVE.test(line) || /^(?:i would|i'd|i recommend|i propose|we should|my fix|we could)\b/.test(line);
}

function isTermList(line) {
  const items = line.replace(/[.!?]$/, '').split(/[,;]/).map(item => item.trim());
  if (items.length < 3 || items.some(item => item.split(/\s+/).length > 5)) return false;
  if (items.some(item => /\b(is|are|has|have|gets|returns|takes|should|cannot|requires|needs)\b/.test(item))) return false;
  const beginsWithAction = item => item.includes(' ') && IMPERATIVE.test(item);
  if (beginsWithAction(items[0])) return false;
  // A single short phrase such as "log file" can be part of a long inventory.
  return items.filter(beginsWithAction).length <= (items.length >= 5 ? 1 : 0);
}

function asserts(line, expression) {
  if (line.endsWith('?') || REPORTED.test(line)) return false;
  const match = expression.exec(line);
  if (!match) return false;
  if (/\b(?:not|never|without)\s+(?:\w+ly\s+)?$/.test(line.slice(0, match.index))) return false;
  // A gap between subject and predicate must not absorb a negation. A rule
  // specifically requiring that negation (e.g., "does not fit") remains valid.
  const affirmative = match[0].replace(NEGATION, '');
  return affirmative === match[0] || !expression.test(affirmative);
}

// Keep the chosen alternative in either "A rather than B" or "Instead of B, do A".
function chosenAlternative(line) {
  return line.replace(/^(?:rather than|instead of)\b[^,]*,\s*/, '').split(/\b(?:rather than|instead of)\b/)[0];
}

/** Return the learner's supporting passages, or defer unfamiliar wording to the model. */
export function readReviewEvidence(rule, criterion, passages) {
  if (!rule || !passages.length) return null;
  const lines = passages.map(passage => normalized(passage.text));
  if (lines.every(isTermList)) return { verdict: 'no', quote: passages.map(passage => passage.quote).join(' ') };

  let followingProposal = false;
  const assertions = lines.flatMap((line, index) => {
    const chosen = chosenAlternative(line);
    const action = isProposedAction(chosen);
    const proposing = action || SUGGESTION.test(chosen);
    const continuation = followingProposal && /^(?:if|unless|then|reconsider|revisit|otherwise)\b/.test(chosen);
    followingProposal = proposing || continuation;
    if (!passages[index].labeled) {
      if (criterion === 'fix' && !followingProposal) return [];
      if (criterion !== 'fix' && action) return [];
    }
    return [{ line: chosen, index }];
  });

  function matching(patterns, candidates) {
    const expressions = patterns.map(pattern => new RegExp(pattern));
    return candidates.filter(({ line }) => expressions.some(expression => asserts(line, expression)))
      .map(({ index }) => index);
  }

  // A specific counterclaim can contain every term in the positive statement.
  // Reserve PARTLY for incompatible claims made in distinct passages.
  const opposition = matching(rule.contrary || [], assertions);
  const candidates = assertions.filter(({ line, index }) => !opposition.includes(index) && !DISOWNED.test(line));
  const groups = rule.required.map(alternatives => matching(alternatives, candidates));
  const support = groups.every(group => group.length) ? groups.flat() : [];
  if (!support.length && !opposition.length) return null;
  const selected = new Set([...support, ...opposition]);
  const quote = passages.filter((_, index) => selected.has(index)).map(passage => passage.quote).join(' ');
  if (!support.length) return { verdict: 'no', quote };
  return { verdict: opposition.length ? 'partly' : 'yes', quote };
}

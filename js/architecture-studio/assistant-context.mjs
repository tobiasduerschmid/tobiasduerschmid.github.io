const encoder = new TextEncoder();
const bytes = value => encoder.encode(JSON.stringify(value)).length;
const chatBytes = 48 * 1024;
const requestBytes = 192 * 1024;

function excerpt(text, limit) {
  if (text.length <= limit) return text;
  const head = Math.floor(limit * 0.7);
  return text.slice(0, head) + '\n[…excerpt…]\n' + text.slice(-(limit - head));
}

function startOfRecentTurns(history, first, turns, budget) {
  let start = history.length;
  while (start > first && (history.length - start) / 2 < turns) {
    const pair = history.slice(start - 2, start);
    budget -= bytes(pair);
    if (budget < 0) break;
    start -= 2;
  }
  return start;
}

/** Keep recent turns verbatim. Retire a batch at a time so the brief is not regenerated on every send. */
export function conversationContext(history, notedTurns = 0) {
  const first = 2 * notedTurns;
  let start = startOfRecentTurns(history, first, 12, chatBytes);
  if (start > first) start = startOfRecentTurns(history, first, 8, chatBytes * 0.75);
  const recent = history.slice(start);
  if (recent.length === 0 && history.length > first) {
    start = history.length - 2;
    recent.push(...history.slice(start).map(message => ({ ...message, content: excerpt(message.content, 5000) })));
  }
  return { recent, retiring: history.slice(first, start), notedTurns: start / 2 };
}

/** The summarizer gets both ends of the batch plus its previous brief. Verbatim user anchors also survive an outage. */
export function retiredContext(history, retiring, previous) {
  const firstRequest = excerpt(history[0].content, 2000);
  const recentRequests = retiring.filter(message => message.role === 'user').slice(-3)
    .map(message => excerpt(message.content, 1400));
  const messages = retiring.length <= 12 ? retiring : [...retiring.slice(0, 4), ...retiring.slice(-8)];
  const material = messages.map(message => ({ ...message, content: excerpt(message.content, 1700) }));
  const fallback = [previous, ...retiring.filter(message => message.role === 'assistant').slice(-3)
    .map(message => excerpt(message.content, 800))].filter(Boolean).join('\n');
  return { firstRequest, recentRequests, material, fallback: excerpt(fallback, 4200) };
}

/**
 * The question and current DSL stay pinned. Discard only complete exchanges of
 * provider reasoning, tool calls and their matching results. Raw tool data is
 * still available in the workspace through its original IDs.
 */
export function startAssistantTranscript({ history = [], prompt, describeWorkspace }) {
  const question = { role: 'user', content: prompt };
  const opening = [...conversationContext(history).recent, question];
  const exchanges = [];
  let openingSize = bytes(opening);
  let exchangeSize = 0;

  function add(items) {
    const size = bytes(items);
    exchanges.push({ items, size });
    exchangeSize += size;
  }

  function compact() {
    if (openingSize + exchangeSize <= requestBytes) return;
    const workspace = describeWorkspace?.();
    question.content = prompt + '\n\nEarlier tool exchanges were compacted. Their original designs and results can still be queried with read_studio.'
      + (workspace ? '\nCurrent workspace:\n' + JSON.stringify(workspace) : '');
    openingSize = bytes(opening);
    while (exchanges.length && openingSize + exchangeSize > requestBytes) exchangeSize -= exchanges.shift().size;
  }

  return {
    add,
    messages() {
      compact();
      return opening.concat(...exchanges.map(exchange => exchange.items));
    },
    continueFrom(text, request) {
      add([{ role: 'assistant', content: excerpt(text, 12000) }, { role: 'user', content: request }]);
    },
  };
}

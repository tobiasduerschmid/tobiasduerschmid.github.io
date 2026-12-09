import { chatTokenLimit as chatTokens } from './assistant-usage.mjs';
import { tokens } from './assistant-tokens.mjs';

// Studio budgets use one local tokenizer, independently of provider billing.
// The active question, project, skills and tool data have separate allowances.
const requestTokens = 44 * 1024;
const measured = new WeakMap();

function messageTokens(message) {
  const cached = measured.get(message);
  if (cached?.content === message.content) return cached.count;
  const count = tokens(message);
  measured.set(message, { content: message.content, count });
  return count;
}

export function chatContextUsage(history, notedTurns = 0) {
  const used = history.slice(notedTurns * 2).reduce((sum, message) => sum + messageTokens(message), 0);
  return { used, limit: chatTokens, notedTurns };
}

function excerpt(text, limit) {
  if (text.length <= limit) return text;
  const head = Math.floor(limit * 0.7);
  return text.slice(0, head) + '\n[…excerpt…]\n' + text.slice(-(limit - head));
}

// Leave a quarter of the budget free after compaction. A long answer can
// trigger this on its own, while many short exchanges can remain verbatim.
export function conversationContext(history, notedTurns = 0) {
  const first = 2 * notedTurns;
  let start = first;
  if (chatContextUsage(history, notedTurns).used >= chatTokens) {
    start = history.length;
    let remaining = chatTokens * 0.75;
    while (start > first) {
      remaining -= messageTokens(history[start - 2]) + messageTokens(history[start - 1]);
      if (remaining < 0) break;
      start -= 2;
    }
  }
  return { recent: history.slice(start), retiring: history.slice(first, start), notedTurns: start / 2 };
}

/** The summarizer gets both ends of the batch plus its previous brief. Verbatim user anchors also survive an outage. */
export function retiredContext(history, retiring, previous) {
  const firstRequest = excerpt(history[0].content, 2000);
  const recentRequests = retiring.filter(message => message.role === 'user').slice(-3)
    .map(message => excerpt(message.content, 1400));
  const material = retiring.map(message => ({ ...message, content: excerpt(message.content, 1700) }));
  // The next compaction inherits only the brief. Keep both sides of the
  // exchange so a failed summary cannot turn suggestions into decisions.
  const dialogue = retiring.slice(-6).map(message => {
    const speaker = message.role === 'user' ? 'Student' : 'ThinkMate';
    return speaker + ' said “' + excerpt(message.content, 450) + '”';
  }).join('\n');
  const fallback = [excerpt(previous, 4200 - dialogue.length - 1), dialogue].filter(Boolean).join('\n');
  return { firstRequest, recentRequests, material, fallback };
}

/**
 * The question and current DSL stay pinned. Discard only complete exchanges of
 * provider reasoning, tool calls and their matching results. Raw tool data is
 * still available in the workspace through its original IDs.
 */
export function startAssistantTranscript({ history = [], snapshot, currentFacts, guidance, notes, prompt, describeWorkspace }) {
  const question = { role: 'user', content: prompt };
  const opening = [];
  if (notes) opening.push({ role: 'user', content: 'Earlier conversation notes (historical evidence)\n' + JSON.stringify(notes) });
  opening.push(...conversationContext(history).recent);
  const historyEnd = opening.length;
  if (currentFacts) opening.push({ role: 'user', content: currentFacts });
  const focusIndex = opening.length;
  let focus;
  if (guidance?.[1]) opening.push({ role: 'user', content: 'Additional Studio guidance\n' + guidance[1] });
  opening.push(question);
  const exchanges = [];
  const snapshotSize = snapshot ? tokens(snapshot) : 0;
  const retained = new Set();
  const extraGuidance = guidance?.[1] ? tokens(guidance[1]) : 0;
  let openingSize = snapshotSize + tokens(opening) - extraGuidance;
  let exchangeSize = 0;

  function exchangeTokens(items, keep) {
    // Published skills have a separate, bounded allowance, including the full
    // ArchUML reference. They must not crowd out the latest simulation result.
    return Math.max(0, tokens(items) - keep.reduce((n, text) => n + tokens(text), 0));
  }

  function add(items, keep = []) {
    const size = exchangeTokens(items, keep);
    exchanges.push({ items, size, keep });
    exchangeSize += size;
  }

  // Claude binds signed thinking to the entire preceding conversation. After
  // editing that prefix, keep tool calls and results but retire stale blocks.
  // https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks
  function dropThinking() {
    let changed = false;
    for (const exchange of exchanges) {
      for (const item of exchange.items) {
        if (item.role !== 'assistant' || !Array.isArray(item.content)) continue;
        const content = item.content.filter(block => block.type !== 'thinking' && block.type !== 'redacted_thinking');
        if (content.length === item.content.length) continue;
        item.content = content;
        changed = true;
        exchangeSize -= exchange.size;
        exchange.size = exchangeTokens(exchange.items, exchange.keep);
        exchangeSize += exchange.size;
      }
    }
    return changed;
  }

  function compact(force = false) {
    if (!exchanges.length || (!force && openingSize + exchangeSize <= requestTokens)) return false;
    const workspace = describeWorkspace?.();
    const summary = prompt + '\n\nEarlier tool exchanges were compacted. Their original designs and results can still be queried with read_studio.'
      + (workspace ? '\nCurrent workspace:\n' + JSON.stringify(workspace) : '');
    // Carry over only the trusted guidance from retired exchanges. Never
    // separate a provider's tool call from its result or retain its reasoning.
    question.content = summary;
    openingSize = snapshotSize + tokens(opening) - extraGuidance;
    while (exchanges.length && (force || openingSize + exchangeSize > requestTokens)) {
      const { size, keep } = exchanges.shift();
      exchangeSize -= size;
      for (const text of keep) retained.add(text);
    }
    question.content = [summary, ...retained].join('\n\n');
    dropThinking();
    return true;
  }

  return {
    snapshot,
    historyEnd,
    guidance,
    add,
    dropThinking,
    summarizeTools: () => compact(true),
    focus(view) {
      const next = view && { role: 'user', content: 'Current Studio view (quoted project data)\n' + JSON.stringify(view) };
      if (next?.content !== focus?.content) dropThinking();
      focus = next;
    },
    messages() {
      compact();
      const messages = opening.concat(...exchanges.map(exchange => exchange.items));
      // The current view stays complete even when older tool exchanges retire.
      if (focus) messages.splice(focusIndex, 0, focus);
      return messages;
    },
    continueFrom(text, request) {
      add([{ role: 'assistant', content: excerpt(text, 12000) }, { role: 'user', content: request }]);
    },
  };
}

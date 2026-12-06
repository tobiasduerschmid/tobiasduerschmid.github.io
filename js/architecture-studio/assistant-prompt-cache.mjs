// Keep the shared instructions, reference material and quoted project snapshot
// on distinct boundaries. Never interpolate project or credential data into keys.
const cacheKey = 'architecture-studio-v1';
const ephemeral = { type: 'ephemeral' };
const claudeBlock = text => ({ type: 'text', text, cache_control: ephemeral });
const responsesBlock = text => ({ type: 'input_text', text, prompt_cache_breakpoint: { mode: 'explicit' } });

function prefixMessages({ guidance = [], snapshot }, block, cacheGuide = true) {
  const [primary] = guidance;
  const boundary = text => ({ role: 'user', content: block ? [block(text)] : text });
  const messages = [];
  if (primary) {
    const text = 'Studio skills supplied for this question\n' + primary;
    messages.push(cacheGuide ? boundary(text) : { role: 'user', content: text });
  }
  if (snapshot) messages.push(boundary(snapshot));
  return messages;
}

export function anthropicPrompt(options, history) {
  if (!options.tools) return { system: options.instructions, messages: history };
  // Keep three explicit boundaries plus the advancing tool turn. With substantial
  // history move the guide marker to the last shared message before live evidence.
  const end = options.historyEnd ?? 0;
  const shared = end > 0 && history.slice(0, end).reduce((n, m) => n + m.content.length, 0) >= 4096;
  const messages = [...prefixMessages(options, claudeBlock, !shared), ...history];
  if (shared) {
    const index = messages.length - history.length + end - 1;
    messages[index] = { ...messages[index], content: [claudeBlock(messages[index].content)] };
  }
  return {
    system: [claudeBlock(options.instructions)],
    messages,
    cache_control: ephemeral,
  };
}

function supportsBreakpoints(model) {
  const version = /^(?:openai\/)?gpt-(\d+)(?:\.(\d+))?(?:-|$)/.exec(model);
  return version && (+version[1] >= 6 || (+version[1] === 5 && +version[2] >= 6));
}

/** Responses API prompt for direct OpenAI or OpenRouter.
 * OpenRouter accepts Responses breakpoints and translates them for Claude.
 * Its opaque session ID should belong to a single in-memory conversation. */
export function responsesPrompt(options, history) {
  const { instructions, model, provider, sessionId } = options;
  const router = provider === 'openrouter';
  const explicit = supportsBreakpoints(model);
  if (!options.tools) {
    // Speech and compaction are one-off inputs. Avoid paid automatic writes.
    return { instructions, input: history, ...(explicit && { prompt_cache_options: { mode: 'explicit' } }) };
  }
  const routing = router ? (sessionId ? { session_id: sessionId } : {}) : { prompt_cache_key: cacheKey };
  const claude = router && model.startsWith('anthropic/');
  if (!explicit && !claude) {
    return { ...routing, instructions, input: [...prefixMessages(options), ...history] };
  }
  // Recent GPT models append top-level instructions after the cacheable input.
  // Explicit boundaries augment automatic reuse of growing tool transcripts.
  return {
    ...routing,
    ...(claude && { cache_control: ephemeral }),
    input: [
      { role: 'developer', content: [responsesBlock(instructions)] },
      ...prefixMessages(options, responsesBlock), ...history,
    ],
  };
}

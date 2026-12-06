// Model IDs without a published default leave the label unqualified.
// Unknown models always use the provider default, including on the wire.
const basic = ['low', 'medium', 'high'];
const extended = [...basic, 'xhigh'];
const full = [...extended, 'max'];
const optional = ['none', ...full];

export const effortLabels = {
  none: 'Off', between_tools: 'Only between tools', minimal: 'Minimal', low: 'Low',
  medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max',
};

// https://developers.openai.com/api/docs/guides/reasoning
// https://platform.claude.com/docs/en/build-with-claude/thinking
// https://platform.claude.com/docs/en/build-with-claude/effort
const profiles = [
  [/^openai\/gpt-6(?:\.2-(?:sol|astra)|-astra)$/, full],
  [/^openai\/gpt-6\.1-sol$/, full, 'Medium'],
  [/^openai\/gpt-(?:6-(?:sol|luna)|6\.1-terra|5\.6(?:-sol)?)$/, optional, 'Medium'],
  [/^openai\/gpt-5\.5$/, ['none', ...extended], 'Medium'],
  [/^openai\/gpt-5\.(?:2|4(?:-mini|-nano)?)$/, ['none', ...extended], 'Off'],
  [/^openai\/gpt-5\.1$/, ['none', ...basic], 'Off'],
  [/^openai\/gpt-5(?:-mini|-nano)?$/, ['minimal', ...basic]],
  [/^openai\/(?:o3|o3-mini|o4-mini)$/, basic],
  [/^anthropic\/claude-(?:sonnet|opus)-4-6$/, ['none', ...basic, 'max'], 'Thinking off'],
  [/^anthropic\/claude-opus-4-[78]$/, optional, 'Thinking off'],
  [/^anthropic\/claude-(?:sonnet|opus)-5$/, optional, 'High'],
  [/^anthropic\/claude-sonnet-5-5$/, ['between_tools', ...full], 'High'],
  [/^anthropic\/claude-haiku-5-5$/, optional, 'Medium'],
  [/^anthropic\/claude-opus-5-5$/, full, 'Medium'],
  [/^anthropic\/claude-(?:mythos|fable)-5(?:-[12])?$/, full, 'High'],
];

export function effortProfile(provider, model) {
  if (provider === 'openrouter') {
    const [vendor, name] = model.split('/');
    if (!name || !['openai', 'anthropic'].includes(vendor)) return { levels: [] };
    const { levels } = effortProfile(vendor, name.replace(/(claude-\w+-\d+)\.(\d+)/, '$1-$2'));
    return { levels: levels.filter(level => ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'].includes(level)) };
  }
  const id = provider + '/' + model.replace(/-(?:\d{4}-\d{2}-\d{2}|\d{8})$/, '');
  const [, levels = [], label] = profiles.find(([pattern]) => pattern.test(id)) ?? [];
  return { levels, label };
}

export function reasoningOptions({ provider, model, effort }) {
  if (!effort || !effortProfile(provider, model).levels.includes(effort)) return {};
  if (provider === 'openai' || provider === 'openrouter') return { reasoning: { effort } };
  if (effort === 'none') return { thinking: { type: 'disabled' } };
  if (effort === 'between_tools') return { thinking: { type: 'between_tools' } };
  return { thinking: { type: 'adaptive' }, output_config: { effort } };
}

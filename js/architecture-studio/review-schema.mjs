// One vocabulary for the review forms, portable text, and validation of imported work.
const field = (key, label, type = 'text', required = false) => ({ key, label, type, required });
export const reviewSections = {
  modules: { noun: 'Module', fields: [
    field('layer', 'Logical layer (1 is the base)', 'integer'),
    field('uses', 'Uses modules', 'list'), field('parent', 'Part of module', 'id'), field('specializes', 'Specializes module', 'id'),
    field('realizes', 'Component types implemented here', 'list'), field('file', 'Implementation location'), field('team', 'Responsible team'),
  ] },
  scenarios: { noun: 'Scenario', fields: [
    field('source', 'Source of stimulus', 'text', true), field('stimulus', 'Stimulus', 'text', true),
    field('environment', 'Environment', 'text', true), field('artifact', 'Affected artifact', 'text', true),
    field('response', 'Expected response', 'text', true), field('measure', 'Response measure', 'text', true),
    field('workload', 'Workload for evidence', 'workload'), field('milestone', 'Output milestone', 'milestone'),
    field('parent', 'Parent utility goal', 'id'), field('priority', 'Stakeholder priority'), field('difficulty', 'Estimated difficulty'),
  ] },
  decisions: { noun: 'Decision', fields: [
    field('driver', 'Driving quality scenario', 'scenario'), field('alternatives', 'Alternatives considered', 'text', true),
    field('choice', 'Decision', 'text', true), field('evidence', 'Evidence and assumptions'),
    field('consequences', 'Tradeoffs and risks'), field('owner', 'Decision owner'), field('revisit', 'When to revisit'),
  ] },
};

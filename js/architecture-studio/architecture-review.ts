import type { ArchitectureModel, ModelIssue } from './contracts.ts';
import { scenarioMetrics } from './scenario-checks.mjs';
import { criterionParts, reviewSections, storyParts } from './review-schema.mjs';

export interface ArchitectureModule {
  id: string; layer?: number; uses?: string[]; parent?: string; specializes?: string; realizes?: string[]; file?: string; team?: string;
}
export interface QualityScenario {
  id: string; source: string; stimulus: string; environment: string; artifact: string; response: string; measure: string;
  title?: string; quality?: string; requirement?: string; rationale?: string;
  metric?: string; threshold?: number; deadlineMs?: number;
  workload?: string; milestone?: string; parent?: string; priority?: string; difficulty?: string;
}
export interface DesignDecision {
  id: string; driver?: string; alternatives: string; choice: string; evidence?: string; consequences?: string; owner?: string; revisit?: string;
}
export interface UserStory { asA: string; iWant: string; soThat: string }
export type AcceptanceCriterion = { id: string } & ({ given: string; when: string; then: string } | { markdown: string });
export interface FunctionalRequirement {
  id: string; title: string; story?: UserStory; markdown?: string; criteria?: AcceptanceCriterion[];
}
export interface ArchitectureReview {
  modules?: ArchitectureModule[];
  requirements?: FunctionalRequirement[];
  scenarios?: QualityScenario[];
  decisions?: DesignDecision[];
}
type Section = keyof ArchitectureReview;
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(value);

const validText = (value: unknown, limit = 2000) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;

function validCriteria(value: unknown) {
  if (!Array.isArray(value) || value.length > 64) return false;
  const ids = new Set<string>();
  for (const row of value) {
    if (!isRecord(row) || !identifier(row.id) || ids.has(row.id)) return false;
    ids.add(row.id);
    if (row.markdown !== undefined) {
      if (!validText(row.markdown, 32000) || criterionParts.some(({ key }) => row[key] !== undefined)) return false;
    } else if (!criterionParts.every(({ key }) => validText(row[key]))) return false;
  }
  return true;
}

export function reviewIssues(review: unknown): ModelIssue[] {
  if (review === undefined) return [];
  if (!isRecord(review)) return [{ path: 'review', message: 'Provide an architecture review record.' }];
  const issues: ModelIssue[] = [];
  for (const [section, schema] of Object.entries(reviewSections)) {
    const { fields, noun } = schema;
    const extensions = 'extensions' in schema ? schema.extensions : [];
    const items = review[section];
    if (items === undefined) continue;
    const path = `review.${section}`;
    if (!Array.isArray(items) || items.length > 64) {
      issues.push({ path, message: `Use at most 64 records for ${section}.` });
      continue;
    }
    const ids = new Set<string>();
    items.forEach((item: unknown, index: number) => {
      const at = `${path}[${index}]`;
      if (!isRecord(item) || !identifier(item.id) || ids.has(item.id)) {
        issues.push({ path: at, message: `Give each ${noun.toLowerCase()} its own identifier.` });
        return;
      }
      ids.add(item.id);
      for (const { key, type, label, required } of [...fields, ...extensions]) {
        const value = item[key];
        if (value === undefined && !required) continue;
        const valid = type === 'list' ? Array.isArray(value) && value.length <= 64 && value.every(identifier) && new Set(value).size === value.length
          : type === 'integer' ? typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 64
          : type === 'story' ? isRecord(value) && storyParts.every(({ key }) => validText(value[key]))
          : type === 'criteria' ? validCriteria(value)
          : type === 'markdown' ? validText(value, 32000)
          : type === 'metric' ? typeof value === 'string' && Object.hasOwn(scenarioMetrics, value)
          : type === 'number' ? typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e12
            && (key !== 'deadlineMs' || value >= 0.000001)
            && (key !== 'threshold' || !['on-time', 'readiness'].includes(String(item.metric)) || value <= 100)
          : type === 'text' ? validText(value) : identifier(value);
        if (!valid) issues.push({ path: `${at}.${key}`, message: `Check “${label}” on ${item.id}.` });
      }
    });
  }
  return issues;
}

export interface ReviewFinding { section: Section; id: string; message: string }

/** Inspect documented relationships independently of runtime transport or simulated performance. */
export function assessArchitectureReview(model: ArchitectureModel): ReviewFinding[] {
  const { modules = [], scenarios = [], decisions = [] } = model.review ?? {};
  const findings: ReviewFinding[] = [];
  const add = (section: Section, id: string, message: string) => findings.push({ section, id, message });
  const byId = new Map(modules.map(item => [item.id, item]));
  const types = new Set(model.types.map(type => type.id));
  const goals = new Map(scenarios.map(item => [item.id, item]));
  function checkChain<T extends { id: string }>(section: Section, item: T, items: Map<string, T>, next: (record: T) => string | undefined, relation: string) {
    let current: T | undefined = item;
    const visited = new Set([item.id]);
    while (current) {
      const target = next(current);
      if (!target) return;
      if (visited.has(target)) return add(section, item.id, `${relation} contains a cycle through ${target}.`);
      visited.add(target);
      current = items.get(target);
      if (!current) return add(section, item.id, `${relation} refers to missing ${target}.`);
    }
  }
  for (const item of modules) {
    checkChain('modules', item, byId, row => row.parent, 'Module decomposition');
    checkChain('modules', item, byId, row => row.specializes, 'Module specialization');
    for (const id of item.realizes ?? []) if (!types.has(id)) add('modules', item.id, `Component type ${id} is not defined in Components.`);
    for (const id of item.uses ?? []) {
      const other = byId.get(id);
      if (!other) add('modules', item.id, `Module ${id} is missing.`);
      else if (item.layer !== undefined && other.layer !== undefined && !(other.layer === item.layer || other.layer === item.layer - 1)) {
        add('modules', item.id, `${item.id} on layer ${item.layer} uses ${id} on layer ${other.layer}. Strict layering permits peers and the next layer down.`);
      }
    }
  }
  for (const scenario of scenarios) {
    checkChain('scenarios', scenario, goals, row => row.parent, 'Utility tree');
    if (scenario.requirement && !model.review?.requirements?.some(item => item.id === scenario.requirement)) {
      add('scenarios', scenario.id, `Functional requirement ${scenario.requirement} is missing.`);
    }
    const load = model.workloads.find(row => row.id === scenario.workload);
    if (scenario.workload && !load) add('scenarios', scenario.id, `Workload ${scenario.workload} is missing.`);
    else if (scenario.milestone && !load?.observations?.some(row => row.id === scenario.milestone)) {
      add('scenarios', scenario.id, `Choose a workload that observes ${scenario.milestone}.`);
    }
  }
  for (const decision of decisions) {
    if (decision.driver && !goals.has(decision.driver)) add('decisions', decision.id, `Driving scenario ${decision.driver} is missing.`);
  }
  return findings;
}

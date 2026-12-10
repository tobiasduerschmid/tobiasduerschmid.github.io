// Which rule of an input handles a message. The simulator applies it to every arrival; the reachable-types analysis
// applies the same steps to every type, state and request class that can meet at an input.
import type { EventTypeOrder } from './event-types.ts';

/** The guards a rule may carry. Absent guards match anything. */
export interface RuleGuards {
  state?: string;
  requestClass?: string;
  event?: string;
}

/** What a rule is chosen for: the component's state, the request's class, and the message's type. */
export interface RuleSituation {
  state: string | undefined;
  requestClass: string | undefined;
  event: string;
}

const matches = (rule: RuleGuards, { state, requestClass, event }: RuleSituation, order: EventTypeOrder) =>
  (rule.state === undefined || rule.state === state)
  && (rule.requestClass === undefined || rule.requestClass === requestClass)
  && (rule.event === undefined || order.isA(event, rule.event));

/** Whether `rule`'s event guard is less specific than `other`'s. A rule without one is less specific than any rule with one. */
const generalizes = (rule: RuleGuards, other: RuleGuards, order: EventTypeOrder) =>
  other.event !== undefined && other.event !== rule.event && (rule.event === undefined || order.isA(other.event, rule.event));

/**
 * Steps 1 to 3 of rule choice, in authoring order: the rules whose guards all match; those with a state guard when any
 * has one; then those with the most specific event guards. More than one distinct event guard left is an ambiguity.
 */
export function mostSpecificRules<Rule extends RuleGuards>(rules: readonly Rule[], situation: RuleSituation,
  order: EventTypeOrder): Rule[] {
  let candidates = rules.filter(rule => matches(rule, situation, order));
  if (candidates.some(rule => rule.state !== undefined)) candidates = candidates.filter(rule => rule.state !== undefined);
  return candidates.filter(rule => !candidates.some(other => generalizes(rule, other, order)));
}

/**
 * The rule that handles a message: state first, then the most specific event type, then request class, then authoring
 * order. Without event guards this is the order of state, then request class, then authoring order.
 */
export function chooseRule<Rule extends RuleGuards>(rules: readonly Rule[], situation: RuleSituation,
  order: EventTypeOrder): Rule | undefined {
  const specific = mostSpecificRules(rules, situation, order);
  return specific.find(rule => rule.requestClass !== undefined) ?? specific[0];
}

/** Chooses among one input's rules. Its arguments are positional, so a choice need not allocate. */
export type RuleChooser<Rule> = (state: string | undefined, requestClass: string | undefined, event: string) => Rule | undefined;

/**
 * `chooseRule` for one fixed list of rules, prepared once. Without event guards, choice is state, then request class,
 * then authoring order, so the rules are ranked once and each choice is the first rule that matches.
 */
export function ruleChooser<Rule extends RuleGuards>(rules: readonly Rule[], order: EventTypeOrder): RuleChooser<Rule> {
  if (rules.some(rule => rule.event !== undefined)) {
    return (state, requestClass, event) => chooseRule(rules, { state, requestClass, event }, order);
  }
  const precedence = (rule: RuleGuards) => 2 * Number(rule.state !== undefined) + Number(rule.requestClass !== undefined);
  const ranked = [...rules].sort((first, second) => precedence(second) - precedence(first));
  return (state, requestClass) => {
    for (const rule of ranked) {
      if ((rule.state === undefined || rule.state === state) && (rule.requestClass === undefined || rule.requestClass === requestClass)) {
        return rule;
      }
    }
    return undefined;
  };
}

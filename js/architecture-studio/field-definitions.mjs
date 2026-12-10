/**
 * What belongs in each free-text field of the Studio's forms. A form shows the definition in the empty field.
 *
 * The rule: a field's hint defines the field; it is never an example of a value. An example reads as a default that
 * may be left in place, and it ties the form to one domain (a frame archive, a mission operator). Every form takes its
 * hints from this table, so the rule is kept in one place; a field whose hint is not listed here shows none.
 *
 * The wording of the user story and acceptance criterion parts follows the SE Book's chapter on user stories:
 * "As a [user role], I want [to perform an action] so that [I can achieve a goal]" and "Given [pre-condition / initial
 * state], When [action], Then [post-condition / outcome]".
 */
export const fieldDefinitions = {
  requirement: {
    title: 'What the system must do, in one sentence',
    // In a user story the goal can stand in for the title, so here the hint says what an empty field does.
    titleOfStory: 'Uses your goal if left blank',
  },
  story: {
    asA: 'The specific user role that benefits',
    iWant: 'The action that role wants to perform',
    soThat: 'The goal that role wants to achieve',
  },
  criterion: {
    given: 'The pre-condition: the state before the action',
    when: 'The action that is taken',
    then: 'The post-condition: the outcome that must follow',
  },
  scenario: {
    title: 'A short name for this scenario',
    quality: 'The quality this scenario is about',
    source: 'Who or what causes the stimulus',
    stimulus: 'The event that arrives at the system',
    environment: 'The conditions under which it arrives',
    artifact: 'The part of the system it reaches',
    response: 'What that part should then do',
    measure: 'How the response is measured and judged',
    rationale: 'Why this target is the right one',
  },
  link: {
    address: 'The web address the link opens, starting with https://',
  },
  // The event type choices of a component type's rules, which describe their selects to a screen reader.
  rule: {
    event: 'The event type of the messages this rule handles; more specific types are included',
    sentAs: 'The event type of the message this outcome sends on the output',
  },
  // An event type's fields in Components: its name, which renames it everywhere, and a new direct generalization.
  // A workload's event type choices: the types its requests arrive as, and the type an output must have to count.
  workload: {
    mixType: 'The event type of this share of the arriving requests',
    mixShare: 'The percentage of arriving requests that have this event type',
    completionEvent: 'The event type a message at the completion output must have to complete a request; more specific types count too',
    milestoneEvent: 'The event type a message at the observed output must have to count for this milestone; more specific types count too',
  },
  eventType: {
    id: 'The name every port, rule and workload uses for this event type',
    parent: 'A more general event type that every message of this type also is',
  },
};

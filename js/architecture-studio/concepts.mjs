/**
 * The concepts a student meets on the Studio's screens, explained for a student who has met them and forgot them.
 * A "?" beside a label, a heading, a group or a table opens the explanation (editor-hints.mjs).
 *
 * Each entry: `name`, as the screen shows it; `text`, two to four short sentences on what the concept is, what the
 * Studio does with it, and when it matters; optionally `read`, a key of `chapters`; `parts`, the ids of concepts that
 * the explanation lists together (a group whose parts would clutter the form with one "?" each); `choices`, the
 * concept of each option of the select the anchor labels, by the option's text, or 'tactics' for the tactic catalog's
 * entries that the chosen recorded tactic applies; `choiceFrom`, a selector whose element's text is the choice instead
 * of a select's (the pressed view); and `at`, where the "?" appears.
 *
 * An anchor in `at` is the exact text of a label, legend, heading, summary or table caption, a RegExp for a text with a
 * variable part, or `{ text | match, tag, selector }` to narrow it: `tag` one of label, legend, heading, summary and
 * caption; `selector` a CSS selector the anchor element itself matches or lies inside.
 *
 * The writing rules: the Studio's own labels; plain words and the technical term, no metaphor; no example of a value
 * that could read as a default; and what a run actually does, as the engine does it. An empty field's one-line hint
 * (field-definitions.mjs) says what belongs in the field; an explanation here goes further and never repeats it.
 */

/**
 * SE Book sections an explanation can point to for more. A concept links to a section only when that section says more
 * about the concept itself than the explanation does; a chapter that merely mentions the term is not a reason to link.
 */
export const chapters = {
  requirements: { title: 'Requirements', href: '/SEBook/requirements' },
  'requirement-or-design': { title: 'Requirements: Requirements vs. Design', href: '/SEBook/requirements#requirements-vs-design' },
  'user-stories': { title: 'User Stories', href: '/SEBook/userstories#format' },
  'acceptance-criteria': { title: 'User Stories: Acceptance Criteria', href: '/SEBook/userstories#acceptance-criteria' },
  scenarios: { title: 'Requirements: Quality Attribute Scenarios', href: '/SEBook/requirements#quality-attribute-scenarios' },
  'testable-scenario': { title: 'Requirements: What Makes a Scenario Testable', href: '/SEBook/requirements#what-makes-a-scenario-testable' },
  'quality-attributes': { title: 'Quality Attributes', href: '/SEBook/quality_attributes' },
  tradeoffs: { title: 'Quality Attributes: Trade-offs and Synergies', href: '/SEBook/quality_attributes#trade-offs-and-synergies' },
  views: { title: 'Software Architecture: Architectural Views', href: '/SEBook/software_architecture#architectural-views' },
  'deployment-view': { title: 'The C4 Model: Deployment View', href: '/SEBook/architecture/c4#deployment-view' },
  tactics: { title: 'Architectural Tactics', href: '/SEBook/architectural_tactics#architectural-tactics-overview' },
  'availability-tactics': { title: 'Architectural Tactics: Availability Tactics', href: '/SEBook/architectural_tactics#availability-tactics' },
  'ping-echo': { title: 'Architectural Tactics: Ping-Echo', href: '/SEBook/architectural_tactics#ping-echo' },
  heartbeat: { title: 'Architectural Tactics: Heartbeat', href: '/SEBook/architectural_tactics#heartbeat' },
  monitoring: { title: 'Architectural Tactics: Ping-Echo vs. Heartbeat', href: '/SEBook/architectural_tactics#ping-echo-vs-heartbeat' },
  styles: { title: 'Architectural Styles: Definition', href: '/SEBook/architectural_styles/index#definition' },
  'pipes-and-filters': { title: 'Pipes & Filters', href: '/SEBook/architectural_styles/pipes_and_filters' },
  pubsub: { title: 'Publish Subscribe', href: '/SEBook/architectural_styles/pubsub' },
  layers: { title: 'Layers', href: '/SEBook/architectural_styles/layers' },
  // One entry per style in the catalog of styles, and per connector type on the connectors page.
  'style-brokered-worker': { title: 'Catalog of Architectural Styles: Brokered worker', href: '/SEBook/architectural_styles/catalog#brokered-worker' },
  'style-batch-sequential': { title: 'Catalog of Architectural Styles: Batch sequential', href: '/SEBook/architectural_styles/catalog#batch-sequential' },
  'style-workflow': { title: 'Catalog of Architectural Styles: Workflow', href: '/SEBook/architectural_styles/catalog#workflow' },
  'style-fork-join': { title: 'Catalog of Architectural Styles: Fork and join', href: '/SEBook/architectural_styles/catalog#fork-and-join' },
  'style-process-control': { title: 'Catalog of Architectural Styles: Process control', href: '/SEBook/architectural_styles/catalog#process-control' },
  'style-asynchronous-messaging': { title: 'Catalog of Architectural Styles: Asynchronous messaging', href: '/SEBook/architectural_styles/catalog#asynchronous-messaging' },
  'style-implicit-invocation': { title: 'Catalog of Architectural Styles: Implicit invocation', href: '/SEBook/architectural_styles/catalog#implicit-invocation' },
  'style-data-triggered': { title: 'Catalog of Architectural Styles: Data-triggered', href: '/SEBook/architectural_styles/catalog#data-triggered' },
  'style-call-return': { title: 'Catalog of Architectural Styles: Call–return', href: '/SEBook/architectural_styles/catalog#call-return' },
  'style-client-server': { title: 'Catalog of Architectural Styles: Client–server', href: '/SEBook/architectural_styles/catalog#client-server' },
  'style-main-subroutine': { title: 'Catalog of Architectural Styles: Main program and subroutines', href: '/SEBook/architectural_styles/catalog#main-program-and-subroutines' },
  'style-object-oriented': { title: 'Catalog of Architectural Styles: Object / abstract data type', href: '/SEBook/architectural_styles/catalog#object-abstract-data-type' },
  'style-component-based': { title: 'Catalog of Architectural Styles: Component-based assembly', href: '/SEBook/architectural_styles/catalog#component-based-assembly' },
  'style-peer-to-peer': { title: 'Catalog of Architectural Styles: Peer-to-peer', href: '/SEBook/architectural_styles/catalog#peer-to-peer' },
  'style-service-oriented': { title: 'Catalog of Architectural Styles: Service-oriented', href: '/SEBook/architectural_styles/catalog#service-oriented' },
  'style-n-tier': { title: 'Catalog of Architectural Styles: N-tier', href: '/SEBook/architectural_styles/catalog#n-tier' },
  'style-physical-tiers': { title: 'Catalog of Architectural Styles: Three physically separate tiers', href: '/SEBook/architectural_styles/catalog#three-physically-separate-tiers' },
  'style-repository': { title: 'Catalog of Architectural Styles: Shared repository', href: '/SEBook/architectural_styles/catalog#shared-repository' },
  'style-blackboard': { title: 'Catalog of Architectural Styles: Blackboard', href: '/SEBook/architectural_styles/catalog#blackboard' },
  'style-shared-variables': { title: 'Catalog of Architectural Styles: Shared variables', href: '/SEBook/architectural_styles/catalog#shared-variables' },
  'style-model-view-controller': { title: 'Catalog of Architectural Styles: Model–View–Controller', href: '/SEBook/architectural_styles/catalog#model-view-controller' },
  'style-microservices': { title: 'Catalog of Architectural Styles: Microservices', href: '/SEBook/architectural_styles/catalog#microservices' },
  'style-broker': { title: 'Catalog of Architectural Styles: Broker', href: '/SEBook/architectural_styles/catalog#broker' },
  'style-industrial-edge': { title: 'Catalog of Architectural Styles: Industrial edge', href: '/SEBook/architectural_styles/catalog#industrial-edge' },
  'connector': { title: 'Connectors: What a Connector Is', href: '/SEBook/architecture/connectors#what-a-connector-is' },
  'connector-roles-and-attachments': { title: 'Connectors: Ports, Roles and Attachments', href: '/SEBook/architecture/connectors#ports-roles-and-attachments' },
  'connector-queued': { title: 'Connectors: Queued', href: '/SEBook/architecture/connectors#queued' },
  'connector-blocking-call': { title: 'Connectors: Blocking call', href: '/SEBook/architecture/connectors#blocking-call' },
  'connector-dispatch': { title: 'Connectors: Dispatch', href: '/SEBook/architecture/connectors#dispatch' },
  'connector-pipe': { title: 'Connectors: Pipe', href: '/SEBook/architecture/connectors#pipe' },
  'connector-message-queue': { title: 'Connectors: Message queue', href: '/SEBook/architecture/connectors#message-queue' },
  'connector-competing-consumers': { title: 'Connectors: Competing consumers', href: '/SEBook/architecture/connectors#competing-consumers' },
  'connector-broadcast': { title: 'Connectors: Broadcast', href: '/SEBook/architecture/connectors#broadcast' },
  'connector-call-return': { title: 'Connectors: Synchronous call–return', href: '/SEBook/architecture/connectors#synchronous-call-return' },
  'connector-async-call-return': { title: 'Connectors: Asynchronous call–return', href: '/SEBook/architecture/connectors#asynchronous-call-return' },
  'connector-join': { title: 'Connectors: Join', href: '/SEBook/architecture/connectors#join' },
};

/**
 * The section of the Architectural Tactics chapter that explains each tactic of the Studio's catalog
 * (tactic-catalog.mjs), by the tactic's id: its anchor is the id unless listed here. The chapter treats the Studio's
 * "Increase waiting capacity" under the book's name for it, and caching in a section of its own.
 */
const tacticAnchors = {
  'exception-detection-by-timeout': 'timeout',
  'increase-waiting-capacity': 'bound-queue-sizes',
  'maintain-multiple-copies-of-data': 'performance-tactic-caching',
};

/** Where to read more about the catalog's tactic `id` with the name `name`. */
export function tacticChapter(id, name) {
  return { title: `Architectural Tactics: ${name}`, href: `/SEBook/architectural_tactics#${tacticAnchors[id] ?? id}` };
}

const label = text => ({ text, tag: 'label' });
const legend = text => ({ text, tag: 'legend' });
const heading = text => ({ text, tag: 'heading' });
const summary = text => ({ text, tag: 'summary' });
const caption = text => ({ text, tag: 'caption' });

/** The views: the open one, explained beside the views (a data-studio-hint slot), and at the titles a view shows. */
const views = {
  'current-view': {
    name: 'the open view',
    choiceFrom: '#architecture-studio-views [aria-pressed="true"]',
    choices: {
      Requirements: 'view-requirements', Components: 'view-components', Architecture: 'view-architecture',
      Availability: 'view-availability', Deployment: 'view-deployment', Workloads: 'view-workloads', Results: 'view-results',
    },
    text: 'The views show one versioned design from different sides, in the order of the method: what the system must do, its component types, their composition, failures, hosts, load and the results. Each view has its own diagram and Properties, and a change in one shows in the others.',
  },
  'view-requirements': {
    name: 'Requirements', read: 'requirements',
    at: [{ text: 'Requirements', selector: '#architecture-studio-requirements-title' }],
    text: 'This view holds what the system must do and how well it must do it: functional requirements, written as free text or as user stories with acceptance criteria, and quality attribute scenarios. A scenario linked to a workload becomes a check that a run passes or fails. The simulation reads only the workloads, so a requirement without one stays a statement for people.',
  },
  'view-components': {
    name: 'Components', read: 'views',
    text: 'Component types are the reusable definitions: purpose and responsibilities, input and output ports, and the rules that say what a component does with each input. Every component placed in Architecture is an instance of a type, so a change to the type changes all of them.',
  },
  'view-architecture': {
    name: 'Architecture', read: 'views',
    text: 'The component-and-connector view: the components that exist at run time and the connectors through which they interact. A connector’s type decides whether the sender waits, who receives an item and what happens when a receiver is full. The simulation executes this view together with the hosts and workloads of the others.',
  },
  'view-availability': {
    name: 'Availability', read: 'availability-tactics',
    text: 'The Architecture diagram with what decides availability added: how often components fail, how long they take to start, and the watchdogs that detect a failure and restart the component. Architecture leaves this machinery out so the main design stays readable. A component without a mean time to failure never crashes in a run.',
  },
  'view-deployment': {
    name: 'Deployment', read: 'deployment-view',
    text: 'An allocation view: it maps each component to a host and shows the hosts with their processing lanes, power and failure figures, and the network between them. Components on one host compete for its lanes, and a message between hosts takes network time. Moving a component to another host can change both its waiting and the latency of its requests.',
  },
  'view-workloads': {
    name: 'Workloads',
    text: 'A workload is the executable part of a quality attribute scenario: requests arrive at an input port and complete at an output port within a deadline. The Experiment card sets how much simulated time each run covers and how many independent runs are made. Without a workload a run has nothing to measure.',
  },
  'view-results': {
    name: 'Results',
    at: [{ text: 'Results', selector: '#architecture-studio-results-title' }],
    text: 'The latest run: whether each workload met its response measure, where the time goes, and the risks and nonrisks the run shows. Values from runs with randomness are estimates over the replications, so read the interval as well as the value. An edit to an input of the run marks the results stale until the next run.',
  },
};

/** Functional requirements, user stories and acceptance criteria (SE Book: Requirements, User Stories). */
const requirements = {
  'requirement-format': {
    name: 'Requirement format', at: [label('Requirement format')],
    choices: { 'Free text': 'functional-requirement', 'User story': 'user-story' },
    text: 'A functional requirement can be written as free text or as a user story. Both are saved as the same kind of record and can carry acceptance criteria and linked quality attribute scenarios.',
  },
  'functional-requirement': {
    name: 'Functional requirement', read: 'requirement-or-design',
    at: [/^Functional requirements \(\d+\)$/],
    text: 'A functional requirement states a behavior the system must provide: what it does, not how well it does it. Acceptance criteria make it checkable. How fast or how reliably the behavior must happen belongs in a linked quality attribute scenario.',
  },
  'user-story': {
    name: 'User story', read: 'user-stories', parts: ['story-as-a', 'story-i-want', 'story-so-that'],
    text: 'A user story states a requirement from the view of the person who benefits, in three parts: who, what and why. The main requirement is the I want part, and the so that part gives the reason, which helps the team judge what is enough. A story stays informal until its acceptance criteria say when it is done.',
  },
  'story-as-a': {
    name: 'As a',
    text: 'The role of the user who benefits. Name a specific role rather than a generic user, because the role tells the team whose needs and context to design for.',
  },
  'story-i-want': {
    name: 'I want',
    text: 'The action the role wants to perform with the system. It is the requirement itself, so state what the user can do without prescribing how the system does it.',
  },
  'story-so-that': {
    name: 'So that',
    text: 'The goal the action serves. It explains why the story is worth building and can hint at quality constraints that acceptance criteria or a scenario then make precise.',
  },
  'acceptance-criteria': {
    name: 'Acceptance criteria', read: 'acceptance-criteria', parts: ['criterion-given', 'criterion-when', 'criterion-then'],
    at: [heading('Acceptance criteria')],
    text: 'Acceptance criteria turn a requirement into checks that decide whether it is done. Each criterion describes one situation in three steps, so that a tester can set it up, perform it and observe the result. Together they mark the scope of the requirement: behavior no criterion asks for is outside it.',
  },
  'criterion-given': {
    name: 'Given',
    text: 'The state the system and its data are in before anything happens. Stating it makes the check repeatable, because every tester starts from the same situation.',
  },
  'criterion-when': {
    name: 'When',
    text: 'The one action or event under test. Keep it to a single action, so that a failing criterion points at one behavior.',
  },
  'criterion-then': {
    name: 'Then',
    text: 'The observable result that must follow. Name something a tester can see from outside, not an internal step of the implementation.',
  },
};

/** Quality attribute scenarios and their six parts (Software Architecture in Practice, ch. 4; SE Book: Quality Attributes). */
const scenarios = {
  'quality-attribute-scenario': {
    name: 'Quality attribute scenario', read: 'scenarios',
    parts: ['scenario-source', 'scenario-stimulus', 'scenario-environment', 'scenario-artifact', 'scenario-response', 'scenario-measure'],
    at: [heading('New quality attribute scenario'), heading('Edit quality attribute scenario'), /^Quality attribute scenarios \(\d+\)$/],
    text: 'A quality attribute scenario states how well the system must respond, precisely enough to test. It has six parts: a source causes a stimulus, which reaches an artifact in a stated environment, and the response is judged by a response measure. Without a measurable response measure, neither a run nor a reviewer can check it.',
  },
  'scenario-source': {
    name: 'Source of stimulus',
    text: 'Who or what generates the stimulus: a user, another system, a sensor, an attacker or the operations team. The source can change the right response, because a request from an operator may deserve different treatment than one from an unknown client.',
  },
  'scenario-stimulus': {
    name: 'Stimulus', at: [legend('Stimulus')],
    text: 'The event that arrives and requires a response, such as a request, a crash or a change request. In the Studio a workload is the executable stimulus: its requests are what a run sends into the design.',
  },
  'scenario-environment': {
    name: 'Environment',
    text: 'The conditions the system is in when the stimulus arrives: normal operation, peak load, or a degraded mode after a failure. The same stimulus can need a different response in another environment, so a scenario names one.',
  },
  'scenario-artifact': {
    name: 'Affected artifact', at: [legend('Artifact')],
    text: 'The part of the system the stimulus reaches: the whole system, one component or a group of them. In the Studio the workload’s Arrives at port is where the artifact receives the stimulus.',
  },
  'scenario-response': {
    name: 'Expected response', at: [legend('Response')],
    text: 'What the system does as a result of the stimulus, such as processing the request, detecting the fault or recovering from it. It describes behavior; the response measure says how well it must happen.',
  },
  'scenario-measure': {
    name: 'Response measure', read: 'testable-scenario',
    at: [{ text: 'Response measure', tag: 'label', selector: '#architecture-studio-requirements' }, legend('Response measure')],
    choices: {
      'Manual verification': 'metric-manual', 'Requests on time': 'metric-on-time', 'Mean response time': 'metric-mean-latency',
      '95th percentile response time': 'metric-p95-latency', Throughput: 'metric-throughput', 'Service readiness': 'metric-readiness',
      'Mean time to repair': 'metric-recovery', 'All hosts’ energy in the observation window': 'metric-energy',
    },
    text: 'The measurable condition that decides whether the response is good enough, such as a latency, a share of requests on time or a time to recover. With a Studio metric and a target, Check scenario measures it in a run; otherwise a person verifies it.',
  },
  'quality-attribute': {
    name: 'Quality attribute', read: 'quality-attributes', at: [label('Quality attribute')],
    text: 'A measurable property that says how well the system performs its functions, such as performance, availability, security or modifiability. Naming one says which concern the scenario is about. Qualities trade off against each other, so a decision that helps one often costs another.',
  },
  'metric-manual': {
    name: 'Manual verification',
    text: 'A person checks the scenario, not a run. Use it for qualities the simulation cannot measure, such as modifiability or security, and say how the check is done.',
  },
  'metric-on-time': {
    name: 'Requests on time',
    text: 'The share of eligible requests whose response is observed within the deadline. A request is eligible only when its whole deadline window fits inside the simulated time. The target is the lowest acceptable share in percent.',
  },
  'metric-mean-latency': {
    name: 'Mean response time',
    text: 'The average time from a request’s arrival to its observed response, over the observed requests of every run. A mean can hide a slow minority, so pair it with a percentile when slow requests matter.',
  },
  'metric-p95-latency': {
    name: '95th percentile response time',
    text: 'The time within which 95% of the observed requests got their response; the slowest 5% took longer. A percentile from few requests is unreliable, so the run should observe many.',
  },
  'metric-throughput': {
    name: 'Throughput',
    text: 'Requests completed per second in the observation window. It can at most reach the offered rate, and when it stays below that rate requests are lost or still inside the design.',
  },
  'metric-readiness': {
    name: 'Service readiness',
    text: 'The share of the run in which everything the workload’s path needs was up and serving. It measures availability as a user experiences it, so it needs host or component failures in the design to say anything.',
  },
  'metric-recovery': {
    name: 'Mean time to repair',
    text: 'The average time from a failure until the service is ready again, over the repairs completed in the run. Detection, startup and waiting for a host all count, so a watchdog shortens it by detecting the failure sooner.',
  },
  'metric-energy': {
    name: 'All hosts’ energy in the observation window',
    text: 'The energy all hosts use during the observation window, in joules. It grows with idle power, with busy lanes and with the number of hosts, so it shows what added resources cost.',
  },
  target: {
    name: 'Target', at: [label('Target'), { match: /^At (least|most) \(.+\)$/, tag: 'label' }],
    text: 'The value the response measure must reach for the scenario to be met: at least this much for shares and throughput, at most this much for times and energy. Check scenario compares the run’s value with it and reports Met or Missed.',
  },
  'scenario-deadline': {
    name: 'Deadline (ms)', at: [{ text: 'Deadline (ms)', tag: 'label', selector: '#architecture-studio-requirements' }],
    text: 'For Requests on time, the time from a request’s arrival within which its response must be observed. It can differ from the workload’s own completion deadline, so one workload can be checked against several deadlines.',
  },
  'model-links': {
    name: 'Model links', parts: ['stimulus-workload', 'response-output', 'scenario-status'], at: [heading('Model links')],
    text: 'Model links connect the scenario to the simulation. With a workload and a response output linked, Check scenario measures the response measure in a run; until then the scenario reads Needs mapping.',
  },
  'stimulus-workload': {
    name: 'Stimulus workload',
    text: 'The workload whose requests are this scenario’s stimulus. Its arrival port is where the affected artifact is reached, and its arrival pattern sets the load the scenario is tested under.',
  },
  'response-output': {
    name: 'Response output',
    text: 'The output that counts as the response: the workload’s completion or one of its output milestones. A request’s response time runs from its arrival to the first time this output is observed for it.',
  },
  'scenario-status': {
    name: 'Check results',
    text: 'Needs mapping or Needs target means a link or a number is missing, and Ready to run means a run will measure it. After a run the scenario reads Met or Missed, or Insufficient evidence when no request counted, often because the simulated time was too short for a full deadline window.',
  },
};

/** Review records (Software Architecture in Practice, ch. 16 and 21). */
const review = {
  review: {
    name: 'architecture review records',
    choices: { 'Quality attribute scenario': 'quality-attribute-scenario', 'Design decision': 'design-decision', 'Static module': 'static-module' },
    text: 'A quality attribute scenario can link a stakeholder’s target to a measured output. A decision records a choice and its tradeoffs. A static module records source dependencies and their intended layers.',
  },
  'design-decision': {
    name: 'Design decision', read: 'tradeoffs',
    text: 'A design decision records a choice that shapes the architecture, the alternatives considered, the evidence and the tradeoffs and risks it accepts. Linking it to its driving scenario shows which quality it serves. A later reader can then revisit it when its assumptions change, instead of undoing it by accident.',
  },
  'static-module': {
    name: 'Static module', read: 'views',
    text: 'A module is a unit of code at design time, such as a package or a library, while a component is a unit that runs. Recording modules, their layer and the modules they use lets you check the code structure, for example that no lower layer uses a higher one. The simulation does not read modules.',
  },
  'utility-goal': {
    name: 'Parent utility goal', at: [label('Parent utility goal')],
    text: 'A utility tree arranges scenarios under refinements of quality attributes, from overall utility down to concrete scenarios. The parent goal places this scenario under one refinement, so related scenarios are reviewed together.',
  },
  'stakeholder-priority': {
    name: 'Stakeholder priority', at: [label('Stakeholder priority')],
    text: 'How much the scenario matters to the stakeholders, often rated high, medium or low. Together with the estimated difficulty it ranks the scenarios: those high in both deserve attention first.',
  },
  'estimated-difficulty': {
    name: 'Estimated difficulty', at: [label('Estimated difficulty')],
    text: 'How hard the architects expect the scenario to be to satisfy, and how strongly it would shape the architecture. A scenario that is both important and difficult is where a risky decision most likely hides.',
  },
};

/** Component types, responsibilities, ports and behavior (Documenting Software Architectures, ch. 3; Responsibility-Driven Design). */
const components = {
  'component-type': {
    name: 'Component type', read: 'views', at: [label('Component type ID'), label('Component type')],
    text: 'A component type defines what all its components share: ports, rules for each input, and responsibilities. A component is one running instance of a type, placed in Architecture with its own host and waiting capacity. Changing a type changes every component of it.',
  },
  responsibilities: {
    name: 'Responsibilities', parts: ['purpose', 'responsibility-knows', 'responsibility-does', 'responsibility-decides'],
    at: [{ match: /^Responsibilities of /, tag: 'legend' }],
    text: 'Responsibility-Driven Design describes a component type by its obligations before its mechanics: what its components must know, do or decide. Ports and rules come later and should serve these responsibilities. The simulation does not read them; they document the design and guide where behavior belongs.',
  },
  purpose: {
    name: 'Purpose',
    text: 'One sentence on why the type exists. If the sentence needs an and, the type may have two jobs that change for different reasons.',
  },
  'responsibility-knows': {
    name: 'Knows',
    text: 'Information the component holds or can provide. Other components rely on it to answer about that information, so it should not be kept anywhere else.',
  },
  'responsibility-does': {
    name: 'Does',
    text: 'An action the component carries out or makes happen. It is an obligation, which the component may meet by delegating work to its collaborators.',
  },
  'responsibility-decides': {
    name: 'Decides',
    text: 'A choice the component makes, such as which output a request takes. Keeping each decision in one component keeps the rule for it in one place.',
  },
  ports: {
    name: 'Ports', parts: ['input-port', 'output-port', 'event-type'], at: [{ match: /^Ports \(\d+\)$/, tag: 'summary' }],
    text: 'A port is a named point where a component interacts with its environment. Connectors attach to ports, and two ports can be connected only when they carry the same event type.',
  },
  'input-port': {
    name: 'Input port',
    text: 'A port where events arrive. Each input needs a rule, also called a handler, that says how long the work takes and what the component sends afterwards; a run rejects an event that no rule handles.',
  },
  'output-port': {
    name: 'Output port',
    text: 'A port through which the component sends events once it has worked on an input. The connector attached to it decides what happens next: one receiver, every receiver or a chosen one.',
  },
  'event-type': {
    name: 'Event type',
    text: 'The kind of message a port carries. Only ports with the same event type connect, and the event type’s payload size decides how long a message takes on a network link.',
  },
  behavior: {
    name: 'Behavior', parts: ['rule-when', 'rule-works-for', 'rule-sends', 'rule-outcomes', 'rule-states'],
    at: [{ match: /^Behavior of /, tag: 'legend' }],
    text: 'The behavior of a component type is a set of rules, one or more per input: when an event arrives, the component works on it for a service time and then sends events through its outputs. The simulation executes exactly these rules, so they model what the real code would do and how long it would take.',
  },
  'rule-when': {
    name: 'When … arrives',
    text: 'The input whose arrival starts the rule. An arrival waits in the component’s queue until the component is free and its host has a free lane.',
  },
  'rule-works-for': {
    name: 'it works for',
    text: 'The service time: how long the component is busy with one event, holding a processing lane of its host. Waiting comes on top when other work is ahead of it.',
  },
  'rule-sends': {
    name: 'then sends',
    text: 'The outputs the rule emits when the work is done. Each emitted event travels through the connector attached to that output.',
  },
  'rule-outcomes': {
    name: 'Outcomes and probability',
    text: 'A rule can have several outcomes, each with a probability, a service time and its own outputs. Each time the rule runs, one outcome is drawn by its probability, which is how the model expresses work that varies, such as an occasional slow request.',
  },
  'rule-states': {
    name: 'States and guards',
    text: 'A stateful type remembers a local state, and a handler can be guarded to apply only in one state or for one request class. An outcome can change the state, so the same input can be handled differently later.',
  },
  handler: {
    name: 'Handler', parts: ['rule-outcomes', 'rule-states'], at: [{ match: /^Handle \S/, tag: 'heading' }],
    text: 'A handler is the rule for one input, drawn as a node in the behavior diagram. Its guard says when it applies, and its outcomes say how long the work takes, which outputs it emits and which state follows.',
  },
};

/** Components in Architecture and their placement. */
const instances = {
  'assigned-host': {
    name: 'Assigned host', at: [label('Assigned host')],
    text: 'The host whose processing lanes run this component. Components on the same host share its lanes, and a message to a component on another host crosses the network, so placement changes both waiting and latency.',
  },
  'waiting-capacity': {
    name: 'Waiting capacity', at: [label('Waiting capacity')],
    text: 'How many arrivals may wait at this component while it is busy. An arrival that finds the component busy and every waiting place taken is rejected as queue full and is lost. A larger capacity loses fewer requests but lets the admitted ones wait longer.',
  },
  tactic: {
    name: 'tactic experiments',
    text: 'Preview shows which settings or connections the tactic changes. Compare tactic runs the before and after designs on the same workload. Apply tactic records the change, which you can edit or remove later.',
  },
  'architectural-tactic': {
    name: 'Architectural tactic', read: 'tactics', choices: 'tactics',
    at: [legend('Tactics'), summary('Tactic catalog'), { text: 'Tactic', tag: 'label', selector: '#architecture-studio-design' }],
    text: 'A tactic is a design move that improves one quality attribute, such as replicas for performance or a watchdog for availability. Each tactic also costs something, often another quality, so compare the runs before and after it.',
  },
};

/** Connectors, their roles, and the connector types the Studio offers (Documenting Software Architectures, ch. 3–4; the Studio's connector contracts). */
const connectors = {
  connector: {
    name: 'Connector type', read: 'connector', at: [label('Connector type')],
    choices: {
      Queued: 'connector-queued', 'Blocking call': 'connector-blocking-call', Dispatch: 'connector-dispatch', Pipe: 'connector-pipe',
      'Message queue': 'connector-message-queue', 'Competing consumers': 'connector-competing-consumers',
      'Publish–subscribe': 'connector-publish-subscribe', Broadcast: 'connector-broadcast',
      'Synchronous call–return': 'connector-call-return', 'Asynchronous call–return': 'connector-async-call-return',
      Join: 'connector-join', 'Ping/echo': 'connector-ping-echo', Heartbeat: 'connector-heartbeat',
    },
    text: 'A connector is the runtime pathway between components, and its type is a design decision: whether the sender waits, who receives an item, whether items are buffered and what happens when a receiver is full. The sentence under the field states what the chosen type does in a run.',
  },
  'connector-queued': {
    name: 'Queued', read: 'connector-queued',
    text: 'An asynchronous line: the sender hands each item over and goes on at once, and every connection from the output gets its own copy. The receiver’s waiting capacity is the only buffer, so a full receiver rejects its copy and the sender never learns of it. It suits notifications the sender must not wait for.',
  },
  'connector-blocking-call': {
    name: 'Blocking call', read: 'connector-blocking-call',
    text: 'A synchronous call: the caller can start no other work until the callee has finished, and a callee that rejects or fails the call fails the caller’s work too. The waiting shows in Results as time blocked in calls. It is easy to reason about, but it ties the caller’s latency and availability to the callee’s.',
  },
  'connector-dispatch': {
    name: 'Dispatch', read: 'connector-dispatch',
    text: 'Hands each item to exactly one of the connected receivers, chosen by the output’s routing policy, and the sender goes on at once. It is how a load balancer spreads work over replicas. Dispatch makes one attempt, so an item no receiver can admit is rejected.',
  },
  'connector-pipe': {
    name: 'Pipe', read: 'connector-pipe',
    text: 'The connector of the pipe-and-filter style: one writer, one reader, and items in order through a bounded buffer. A full pipe blocks the writer instead of losing items, so a slow reader slows the whole chain. Choose it when no item may be lost and order matters.',
  },
  'connector-message-queue': {
    name: 'Message queue', read: 'connector-message-queue',
    text: 'A buffer between any number of producers and one consumer, which takes the items in order when it is ready. A full queue drops the new message or blocks the producer, as its overflow setting says. It decouples the producers’ speed from the consumer’s, up to the size of the buffer.',
  },
  'connector-competing-consumers': {
    name: 'Competing consumers', read: 'connector-competing-consumers',
    text: 'One queue shared by several consumers: each item goes to exactly one of them, the next that is ready. Adding consumers adds processing capacity without changing the producers. Items leave the queue in order, but the consumers may finish them in any order.',
  },
  'connector-publish-subscribe': {
    name: 'Publish–subscribe', read: 'pubsub',
    text: 'Each published event goes to every subscriber whose subscription matches it, and the publisher neither waits nor knows who receives it. In the Studio a subscription matches on the request class, and a subscriber without one receives every event. A subscriber that cannot take an event loses its copy without affecting the others.',
  },
  'connector-broadcast': {
    name: 'Broadcast', read: 'connector-broadcast',
    text: 'Every attached receiver gets its own copy of each event, without any filter, and the sender goes on at once. A receiver that is full loses its copy while the others still get theirs. Use it when every receiver must see every event.',
  },
  'connector-call-return': {
    name: 'Synchronous call–return', read: 'connector-call-return',
    text: 'A request–reply connector: the caller sends a request and waits for the matching reply before it continues. A reply that does not arrive within the reply timeout fails the caller’s work. The caller’s response time therefore includes the callee’s.',
  },
  'connector-async-call-return': {
    name: 'Asynchronous call–return', read: 'connector-async-call-return',
    text: 'The caller sends a request and continues at once; the matching reply arrives later at a continuation input of the caller. The caller is free during the call, but its design must cope with replies that come late or, after a failure, not at all.',
  },
  'connector-join': {
    name: 'Join', read: 'connector-join',
    text: 'Collects the branches of one original request, such as the results of parallel workers, and releases a single item once every branch has arrived. A set still incomplete at the timeout is dropped. It closes a fork-and-join structure.',
  },
  'connector-ping-echo': {
    name: 'Ping/echo', read: 'ping-echo',
    text: 'The watchdog pings each watched component, which answers with an echo, and an echo later than the timeout counts as a missed check. A ping waits in the component’s queue like any request, so a busy component can be suspected although it has not failed.',
  },
  'connector-heartbeat': {
    name: 'Heartbeat', read: 'heartbeat',
    text: 'Each watched component sends a heartbeat at a fixed interval, and the watchdog suspects a component that stays silent longer than the timeout. The watchdog does not answer, so a heartbeat needs half the messages of a ping and its echo.',
  },
  'roles-and-attachments': {
    name: 'Roles and attachments', read: 'connector-roles-and-attachments',
    at: [label('Source role attached to'), label('Destination role attached to'), legend('Typed roles')],
    text: 'A connector’s ends are its roles, such as source and destination or producer and consumer. An attachment binds a role to a component’s port, and only a port carrying the role’s event type can be attached. Moving an attachment rewires the connector and keeps its type and settings.',
  },
  'transfer-delay': {
    name: 'Transfer delay (ms)', at: [label('Transfer delay (ms)')],
    text: 'A fixed time each item spends in the connector before it reaches the receiver. On an asynchronous connector the sender does not wait for it, so it adds to the request’s latency but not to the sender’s busy time. On a blocking call the reply returns over the same delay.',
  },
  'connection-weight': {
    name: 'Connection weight', at: [label('Connection weight')],
    text: 'The weight of this connection for the Weighted random routing policy: a receiver with twice the weight gets about twice the share of items. Policies that do not draw by weight ignore it.',
  },
  'payload-size': {
    name: 'Payload size', at: [label('Payload size')],
    text: 'The size of one message of this event type. Only network time depends on it: a link needs the size divided by its bandwidth to send the message, and then the propagation delay.',
  },
  'routing-policy': {
    name: 'Routing policy', at: [label('Routing policy')],
    choices: {
      'Capacity aware': 'routing-capacity-aware', 'Round robin': 'routing-round-robin', 'Uniform random': 'routing-uniform-random',
      'Weighted random': 'routing-weighted-random', 'Least outstanding': 'routing-least-outstanding', 'Least reported queue': 'routing-least-reported-queue',
    },
    text: 'A routing policy decides which receiver of a Dispatch output gets each item. Some policies spread items without looking at the receivers; others read the receivers’ load, which they know only as well as the health and queue reports allow.',
  },
  'routing-capacity-aware': {
    name: 'Capacity aware',
    text: 'Sends each item to a receiver that can admit it now, preferring the one with the least load. With live reports it avoids rejections as long as any receiver has room.',
  },
  'routing-round-robin': {
    name: 'Round robin',
    text: 'Sends items to the eligible receivers in turn. It spreads items evenly by count, so a slow receiver still gets its full share.',
  },
  'routing-uniform-random': {
    name: 'Uniform random',
    text: 'Picks an eligible receiver at random with equal chance. The load is even on average, but short bursts can pile up at one receiver.',
  },
  'routing-weighted-random': {
    name: 'Weighted random',
    text: 'Picks an eligible receiver at random in proportion to its connection weight. Use it when the receivers differ in capacity.',
  },
  'routing-least-outstanding': {
    name: 'Least outstanding',
    text: 'Sends each item to the receiver with the fewest items from this router that have not settled yet. It needs no reports, because the router counts its own items.',
  },
  'routing-least-reported-queue': {
    name: 'Least reported queue',
    text: 'Sends each item to the receiver whose last report showed the shortest queue. With delayed or sampled reports it can keep sending to a receiver whose queue has grown since.',
  },
  'health-reports': {
    name: 'Health and queue reports', at: [label('Health and queue reports')],
    text: 'What the router knows about its receivers’ health and queues. Blind means it knows nothing, Live means it sees the current state, and Sampled means it sees reports taken periodically and delivered after a delay, which can be out of date.',
  },
};

/** Failures, startup and watchdogs (Software Architecture in Practice, ch. 5; SE Book: Architectural Tactics). */
const availability = {
  'failure-and-startup': {
    name: 'Failure and startup', parts: ['mean-time-to-failure', 'startup-time'],
    at: [legend('Failure and startup')],
    text: 'These figures say how often a component crashes and how long it needs to serve again after a restart. Only a component with a mean time to failure ever crashes in a run.',
  },
  'failure-and-repair': {
    name: 'Failure and repair', parts: ['mean-time-to-failure', 'mean-time-to-repair', 'outage-at-a-set-time'], at: [summary('Failure and repair')],
    text: 'These figures say how often a host fails and how long its repair takes. While a host is down, every component on it rejects arrivals as host down.',
  },
  'warm-spare': {
    name: 'Warm spare', at: [label('Warm spare')],
    text: 'A replica that stands by instead of serving: it takes no work and is not checked. When a watchdog suspects a replica on duty, the first spare on an up host starts and serves after its startup time, and the suspected replica stands by once it is back. The run reports each takeover and the gap it left.',
  },
  'outage-at-a-set-time': {
    name: 'Outage at a set time',
    text: 'The host goes down at the start time and stays down for the stated time, in every run, so a fault can be studied at a known moment. Its random failures and repairs go on drawing as before; the host serves only when neither holds it down.',
  },
  'mean-time-to-failure': {
    name: 'Mean time to failure (ms)',
    text: 'The average time something serves before it fails; leave it empty for one that never fails. A run draws each time to failure at random from an exponential distribution with this mean, so failures come irregularly.',
  },
  'mean-time-to-repair': {
    name: 'Mean time to repair (ms)',
    text: 'The average time a failed host needs until it is up again. With the mean time to failure it gives the long-run availability: the mean time to failure divided by the sum of both.',
  },
  'startup-time': {
    name: 'Startup time (ms)',
    text: 'How long a component takes from a restart until it serves again. Arrivals during startup are rejected as component down, so a long startup lengthens every recovery.',
  },
  watchdog: {
    name: 'Watchdog', read: 'monitoring', at: [label('Watch with a watchdog'), legend('Watch')],
    text: 'A watchdog is a separate component that monitors others, by ping/echo or heartbeat, and suspects a failure when a check is missed. Set to restart, it shortens an outage to detection plus startup. Checks cost messages and processing time, and a busy component can be suspected wrongly.',
  },
};

/** Hosts, energy and the network. */
const deployment = {
  host: {
    name: 'Host', at: [label('Host ID')],
    text: 'A host is a device or processor that runs components, such as a server or a board. It has processing lanes, power figures and failure and repair figures, and it belongs to a network site. When a host is down, none of its components can serve.',
  },
  'processing-lanes': {
    name: 'Processing lanes', at: [label('Processing lanes')],
    text: 'How many jobs the host can process at the same time, like processor cores. A component processes one job at a time, but the components on one host compete for its lanes, and a job that finds no free lane waits. Utilization is the share of lane time in use.',
  },
  scheduling: {
    name: 'Scheduling', at: [label('Scheduling')],
    choices: { 'First come, first served': 'scheduling-arrival', 'Fixed priority': 'scheduling-priority', 'Earliest deadline first': 'scheduling-deadline' },
    text: 'Which waiting job a free lane of the host takes next. The choice is made only when a lane becomes free; a running job is never interrupted. Under the two other policies, replies that resume their callers and pings go first, and equal jobs keep their arrival order.',
  },
  'scheduling-arrival': {
    name: 'First come, first served',
    text: 'A free lane takes the job admitted earliest, among all components on the host. It is fair and predictable, but an urgent request waits behind every request that arrived before it.',
  },
  'scheduling-priority': {
    name: 'Fixed priority',
    text: 'A free lane takes the job whose workload has the highest priority. Important requests stay fast under load, while requests of a low priority can wait without bound; their on-time share shows it.',
  },
  'scheduling-deadline': {
    name: 'Earliest deadline first',
    text: 'A free lane takes the job whose request must complete soonest: its arrival plus its workload’s completion deadline. It meets the most deadlines while the host keeps up, but once it falls behind, many requests miss together.',
  },
  power: {
    name: 'Power', parts: ['idle-power', 'lane-power', 'down-power'], at: [summary('Power')],
    text: 'The Studio estimates each host’s energy from its power draw over the simulated time. Energy shows in Results and in the comparison of versions, so a faster design can be weighed against what it uses.',
  },
  'idle-power': {
    name: 'Idle power (W)',
    text: 'What the host draws while it is up, even without work. Each added host or replica adds its idle power for the whole run.',
  },
  'lane-power': {
    name: 'Extra power per occupied lane (W)',
    text: 'What each busy lane adds to the idle power. The energy it causes grows with the processing done, not with the number of hosts.',
  },
  'down-power': {
    name: 'Power while down (W)',
    text: 'What the host draws while it has failed. It replaces the idle and lane power until the host is repaired.',
  },
  site: {
    name: 'Site', at: [label('Site')],
    text: 'A site groups hosts at one location. A message between hosts in different sites crosses the site links between them, whose propagation delay and bandwidth add network time.',
  },
  'propagation-delay': {
    name: 'Propagation delay (ms)', at: [label('Propagation delay (ms)')],
    text: 'The time a signal needs to travel the link, whatever the message’s size. It adds to every message after the time the link needs to send it.',
  },
  network: {
    name: 'physical link timing',
    text: 'Sending 1,000 bytes at 1 Mbps takes 8 ms. The message then adds the propagation delay, and it waits behind earlier messages on the same lane. With Sites, devices in different sites need a chain of site links. With Explicit links, the two devices need a link in the direction of travel.',
  },
};

/** Workloads and the experiment: what a run is (the Studio's simulator). */
const workloads = {
  'arrival-pattern': {
    name: 'Arrival pattern', at: [label('Arrival pattern')],
    choices: { 'Single event': 'arrival-single', 'Periodic (steady rate)': 'arrival-periodic', 'Stochastic (random arrivals)': 'arrival-stochastic' },
    text: 'When the workload’s requests arrive: the load the design is tested under. Choose the pattern that matches the real source, because the same average rate with random gaps causes longer waits than with steady gaps.',
  },
  'arrival-single': {
    name: 'Single event',
    text: 'One request arrives at the start time. Use it to follow one request through the design or to test the response to a one-off event.',
  },
  'arrival-periodic': {
    name: 'Periodic (steady rate)',
    text: 'Requests arrive exactly one interval apart, like readings on a clock. Without other randomness in the design, every run repeats the same arrivals and the results are exact.',
  },
  'arrival-stochastic': {
    name: 'Stochastic (random arrivals)',
    text: 'Requests arrive at random, independent moments, with the interval as the mean gap between them. Random arrivals bunch up at times, so queues form even below full utilization, and the results become estimates over the runs.',
  },
  'arrival-rate': {
    name: 'Rate (requests/s)', at: [label('Rate (requests/s)')],
    text: 'Rate and interval are two views of one setting: the rate is how many requests arrive per second, and the interval is the time between them. Raise the rate to find where the design saturates.',
  },
  'arrival-window': {
    name: 'Arrival window and request class', parts: ['start-time', 'stop-before', 'request-class'],
    at: [summary('Arrival window and request class')],
    text: 'These settings limit when requests arrive and give them a label. The defaults suit a scenario that names no period and no kind of request.',
  },
  'start-time': {
    name: 'Start time (ms)',
    text: 'When the first request arrives, in simulated time. A later start lets another workload build up load first.',
  },
  'stop-before': {
    name: 'Stop before (ms)',
    text: 'No request arrives at or after this time. Stopping well before the horizon gives the last requests time to complete, so fewer of them lack a full deadline window.',
  },
  priority: {
    name: 'Priority', at: [label('Priority')],
    text: 'How important the workload’s requests are, from 0 to 9, higher first. Every job a request causes carries it. Only a host that schedules by fixed priority reads it; any other host ignores it.',
  },
  'request-class': {
    name: 'Request class',
    text: 'A label every request of the workload carries. Handler guards and publish–subscribe subscriptions can react to it, so different kinds of requests can take different paths.',
  },
  'arrives-at': {
    name: 'Arrives at', at: [label('Arrives at')],
    text: 'The input port where the workload’s requests enter the design. Each request’s latency is counted from its arrival here.',
  },
  'completes-at': {
    name: 'Completes at', at: [label('Completes at')],
    text: 'The output that completes a request: its first emission for the request ends the request’s latency. The completion deadline is measured to this point.',
  },
  deadline: {
    name: 'completion deadlines',
    text: 'The deadline runs from a request’s arrival to its first observed completion. On time at least (%) sets the share of requests that must meet it. Arrivals too close to the horizon, the end of the simulated time, for a full deadline window are counted separately.',
  },
  'on-time-target': {
    name: 'On time at least (%)', at: [label('On time at least (%)')],
    text: 'The share of requests that must meet the completion deadline. With random arrivals some request is late eventually, so a share below 100% is often the honest requirement. A run judges the share by its interval over the runs, so the verdict can also be undecided.',
  },
  'output-milestones': {
    name: 'Output milestones', at: [summary('Output milestones')],
    text: 'Further outputs whose time from a request’s arrival is measured, each with its own deadline. They show where along the path a request spends its time.',
  },
  'output-assertions': {
    name: 'Output assertions', at: [summary('Output assertions')],
    text: 'Checks that an output is emitted a given number of times per request. They catch a design that loses or duplicates work even when its timing looks fine.',
  },
  experiment: {
    name: 'Experiment', parts: ['horizon', 'replications', 'seed', 'observation-window'],
    at: [{ text: 'Experiment', tag: 'heading' }],
    text: 'A run is a discrete-event simulation of the model, not of real code: the Studio advances simulated time from event to event and executes the rules, connectors and hosts you defined. The experiment says how long to simulate, how many independent runs to make and where their random draws start.',
  },
  horizon: {
    name: 'Horizon (ms)',
    text: 'How much simulated time each run covers, starting from an empty system. A short horizon may end before queues build up, and requests too close to its end are not judged against the deadline.',
  },
  replications: {
    name: 'Replications',
    text: 'How many independent runs the Studio makes, each with different random draws. The results combine them, and more runs give narrower confidence intervals. A design without randomness gives the same result in every run.',
  },
  seed: {
    name: 'Seed',
    text: 'The starting point of all random draws. The same seed repeats exactly the same runs, so keep it fixed when you compare two designs, and change it to see whether a result was luck.',
  },
  'observation-window': {
    name: 'Observation window', at: [summary('Observation window')],
    text: 'The part of the simulated time the measurements count, by when requests arrive. Starting it later leaves out the warm-up, while queues are still empty and latencies look better than they will be.',
  },
  run: {
    name: 'simulation',
    text: 'Run the workloads against this design. Results start with each workload’s outcome, where the time goes, and the risks and nonrisks the run shows. Keep the seed and the workload the same when you compare changes, and save a version to compare a later design with this one.',
  },
};

/** The Results view and the comparison of versions (the Studio's result-findings and version-comparison). */
const results = {
  'workload-outcomes': {
    name: 'Workload outcomes', parts: ['outcome-verdict', 'outcome-on-time', 'outcome-throughput', 'outcome-latency', 'confidence-interval'],
    at: [heading('Workload outcomes')],
    text: 'One card per workload says whether it met its response measure in this run, then shows the numbers behind the verdict. Read the verdict together with the number of runs: a few runs with randomness can estimate a share but not prove it.',
  },
  'outcome-verdict': {
    name: 'Deadline met, missed or undecided',
    text: 'Met means the whole interval of the on-time share reaches the target; missed means it lies below, or a request was late against a 100% target. Undecided means the interval straddles the target. No miss observed means every request was on time, but the runs cannot prove that every request always will be.',
  },
  'outcome-on-time': {
    name: 'On time',
    text: 'How many eligible requests completed within the deadline. A request is eligible when its whole deadline window fits inside the run, so requests arriving just before the end are not judged.',
  },
  'outcome-throughput': {
    name: 'Throughput',
    text: 'Requests completed per second, next to the rate offered. When completed stays below offered, requests are lost or piling up inside the design.',
  },
  'outcome-latency': {
    name: 'Mean, 95% within, worst',
    text: 'The mean is the average latency, 95% within is the time 95% of the observed requests stayed under, and worst is the slowest request. The 95% value appears once at least 20 requests were observed, and the bar draws all three against the deadline.',
  },
  'confidence-interval': {
    name: 'Confidence interval',
    text: 'With randomness, each run gives a slightly different value, and the 95% confidence interval is the range the true value most likely lies in, estimated from the spread over the runs. More runs make it narrower.',
  },
  'components-and-connectors': {
    name: 'Components and connectors', at: [caption('Components and connectors')],
    parts: ['column-completed', 'column-waiting', 'column-processing', 'column-blocked', 'column-rejected'],
    text: 'Each row is a component or a buffered connector, the longest waits first. A long wait with short processing points to too little capacity at that element; long blocked time points to the elements it calls.',
  },
  'column-completed': {
    name: 'Completed',
    text: 'Services the element finished in the observation window, over all runs. Compare it with the arrivals of the workloads that pass through the element to see how much of their load reached it.',
  },
  'column-waiting': {
    name: 'Mean waiting (ms)',
    text: 'The average time an admitted job waited for the component and a lane. It is the part of the latency that more capacity removes, and it grows steeply as the host’s utilization approaches 100%.',
  },
  'column-processing': {
    name: 'Mean processing (ms)',
    text: 'The average service time, which follows from the service times and probabilities of the rule’s outcomes. More lanes do not shorten it; only a faster rule does.',
  },
  'column-blocked': {
    name: 'Mean blocked in calls (ms)',
    text: 'The average time a job kept the component occupied without processing, held up by a callee or a full connector. It shows where an element waits for the ones it depends on; an asynchronous connector can free it.',
  },
  'column-rejected': {
    name: 'Rejected or lost',
    text: 'Arrivals the element refused or lost, with the cause: queue full, host down, component down or no matching handler. Each one is a request that never completes.',
  },
  'host-utilization': {
    name: 'Host utilization', at: [caption('Host utilization')],
    parts: ['column-utilization', 'column-availability-run', 'column-long-run-availability'],
    text: 'One row per host: how busy it was and how much of the time it was up. The busiest host usually limits how much more load the design can take.',
  },
  'column-utilization': {
    name: 'Utilization',
    text: 'The share of the host’s lane time spent processing while it was up. A host saturates at 100%, and with random arrivals waits grow long well before that.',
  },
  'column-availability-run': {
    name: 'Availability in this run',
    text: 'The share of the observation window in which the host was up. In a short run with few failures it can differ a lot from the long-run value.',
  },
  'column-long-run-availability': {
    name: 'Long-run availability',
    text: 'The availability the host’s failure and repair figures imply over a long time: the mean time to failure divided by the sum of the mean times to failure and to repair. It is calculated, not measured.',
  },
  'network-link-transfer': {
    name: 'Network link transfer', at: [caption('Network link transfer')],
    text: 'One row per direction of a network link, with the frames sent and their mean transfer time: the time to send the frame, the propagation delay and any wait behind earlier frames. A long transfer time with few frames points to a slow link, and with many frames to a busy one.',
  },
  'risks-and-nonrisks': {
    name: 'Risks and nonrisks', parts: ['risk', 'nonrisk', 'sensitivity-point', 'tradeoff-point'], at: [heading('Risks and nonrisks')],
    text: 'These findings read the run the way an architecture evaluation such as ATAM does: what endangers a response measure and what is safe. Each finding names the element and gives its numbers, so check it against the tables before you act on it.',
  },
  risk: {
    name: 'Risk',
    text: 'A design decision that may lead to a response measure being missed, such as a component near saturation on the path of a workload. A risk calls for a change or for a deliberate acceptance.',
  },
  nonrisk: {
    name: 'Nonrisk',
    text: 'A decision the analysis found safe for the tested workloads. It is safe only under those conditions and can become a risk when the load or the design changes.',
  },
  'sensitivity-point': {
    name: 'Sensitivity point',
    text: 'A property, such as a service time or a number of lanes, that a response measure depends on strongly. Small changes there have large effects, so it deserves a margin.',
  },
  'tradeoff-point': {
    name: 'Tradeoff point',
    text: 'A property that moves two qualities in opposite directions, such as a waiting capacity that loses fewer requests but makes them wait longer. Changing it shifts the balance instead of improving both.',
  },
  'exact-calculations': {
    name: 'Exact model calculations', at: [heading('Exact model calculations')],
    text: 'Values calculated from the model by formula, without running it, such as the spread of a handler’s service time and the long-run availability of hosts. They are exact for the model, and long runs should agree with them.',
  },
  'simulation-estimates': {
    name: 'Simulation estimates', at: [heading('Simulation estimates')],
    text: 'Values measured in the runs. With randomness in the design they are estimates whose intervals narrow with more replications; without randomness every run repeats the first, and the values are exact.',
  },
  'time-statistics': {
    name: 'Time statistics',
    at: [caption('Observed workload latency'), caption('Output milestone latency'), caption('Simulated instance execution'), caption('Simulated instance waiting')],
    text: 'Statistics of the times measured in the runs: minimum, maximum, mean, range, standard deviation and 95th percentile. The mean shows the typical case, and the percentile and maximum show the slow cases that a mean hides.',
  },
  'deadline-results': {
    name: 'Workload deadline results', at: [caption('Workload deadline results')],
    text: 'For each workload, the arrivals eligible for judging, how many were on time, and how many arrived too late in the run for a full deadline window. The on-time fraction is on time divided by eligible, over all runs.',
  },
  'rejection-causes': {
    name: 'Rejected arrivals by cause', at: [caption('Rejected arrivals by cause')],
    text: 'Queue full means every waiting place was taken, and Host down or Component down means the element could not serve. No matching handler means no rule applied to the request in the component’s state or for its request class.',
  },
  'simulated-connectors': {
    name: 'Simulated connectors', at: [caption('Simulated connectors')],
    text: 'For each connector, the items delivered to a receiver and the items dropped because a buffer was full, a receiver refused or a call timed out. Time in the connector runs from offer to delivery for buffered connectors.',
  },
  compare: {
    name: 'comparing versions',
    text: 'Save a version before a change, then compare the versions. Every version runs with the reference version’s run settings, so differences come from the designs.',
  },
  versions: {
    name: 'Versions', at: [legend('Versions')],
    text: 'A version is a named copy of the design that you continue separately, like a branch. Save one before a change, so that you can compare the two designs on the same workload and return to the earlier one if the change does not help.',
  },
  'version-comparison': {
    name: 'Quality attributes by version', parts: ['clear-difference'], at: [caption('Quality attributes by version')],
    text: 'One column per version, the reference first, and one row per measure, grouped by quality attribute. Each other version shows its difference from the reference and whether the runs support calling it better or worse.',
  },
  'clear-difference': {
    name: 'Better, worse, no clear difference',
    text: 'A difference counts as better or worse only when the run-to-run intervals of the two versions do not overlap. Overlapping intervals read no clear difference: more runs may separate them, or the designs really perform alike. Not judged means a value from runs with randomness has no interval to compare.',
  },
  'reference-version': {
    name: 'Reference version', at: [label('Reference version')],
    text: 'The version the others are compared with, usually the one you started from. Its experiment settings apply to every version in the comparison.',
  },
};

/** Architectural styles: the general idea of each, beside the check the Studio's profile describes (Documenting Software Architectures, ch. 4; SE Book: Architectural Styles). */
const styleChoices = {
  'Pipes and filters': 'style-pipes-and-filters', 'Brokered worker': 'style-brokered-worker', 'Publish–subscribe': 'style-publish-subscribe',
  'Batch sequential': 'style-batch-sequential', Workflow: 'style-workflow', 'Fork and join': 'style-fork-join',
  'Process control': 'style-process-control', 'Asynchronous messaging': 'style-asynchronous-messaging',
  'Implicit invocation': 'style-implicit-invocation', 'Data-triggered': 'style-data-triggered', 'Call–return': 'style-call-return',
  'Client–server': 'style-client-server', 'Main program and subroutines': 'style-main-subroutine',
  'Object / abstract data type': 'style-object-oriented', 'Component-based assembly': 'style-component-based',
  'Peer-to-peer': 'style-peer-to-peer', 'Service-oriented': 'style-service-oriented',
  'Strict layers · runtime projection': 'style-layers', 'N-tier · logical three-tier model': 'style-n-tier',
  'Three physically separate tiers': 'style-physical-tiers', 'Shared repository': 'style-repository', Blackboard: 'style-blackboard',
  'Shared variables': 'style-shared-variables', 'Model–View–Controller': 'style-model-view-controller',
  Microservices: 'style-microservices', Broker: 'style-broker', 'Industrial edge': 'style-industrial-edge',
};

const styles = {
  style: {
    name: 'style checks',
    text: 'Assign the model’s components and connectors to the style’s roles, or let Suggest roles read them from the connections. Check style identifies wiring that breaks the selected rules.',
  },
  'style-profile': {
    name: 'Style profile', read: 'styles', at: [label('Style profile')], choices: styleChoices,
    text: 'An architectural style is a named set of element types, connector types and constraints on how they combine. Claiming a style for part of the design lets the Studio check the wiring against the style’s rules. Each style brings known quality tradeoffs, which are the reason to choose it.',
  },
  'style-roles': {
    name: 'Role bindings', at: [legend('Role bindings')],
    text: 'A style’s rules speak about roles, such as filter or server. Binding components to roles tells the check which rule applies to which component.',
  },
  'style-pipes-and-filters': {
    name: 'Pipes and filters', read: 'pipes-and-filters',
    text: 'Data flows through a chain of independent filters connected by pipes, each filter transforming what it reads into what it writes. Filters can be reused, replaced and run in parallel, but every item pays for every stage, and the slowest filter limits throughput.',
  },
  'style-brokered-worker': {
    name: 'Brokered worker', read: 'style-brokered-worker',
    text: 'Producers hand work to an intermediary, which passes each item on to one worker of a pool. Producers need not know the workers, and the pool can grow with the load; the intermediary adds a hop and must itself keep up.',
  },
  'style-publish-subscribe': {
    name: 'Publish–subscribe', read: 'pubsub',
    text: 'Components announce events to a channel, and every component subscribed to that kind of event receives it. Publishers and subscribers do not know each other, which makes adding a subscriber easy but makes the order and timing of reactions hard to predict.',
  },
  'style-batch-sequential': {
    name: 'Batch sequential', read: 'style-batch-sequential',
    text: 'Each stage collects a whole batch of input before the next stage processes it. It suits periodic bulk work, but no result appears until a batch is complete, so latency is long.',
  },
  'style-workflow': {
    name: 'Workflow', read: 'style-workflow',
    text: 'Tasks are steps on directed paths from an input to a result, with branches and joins. The paths make the process explicit and easy to trace; a long path adds up the times of all its steps.',
  },
  'style-fork-join': {
    name: 'Fork and join', read: 'style-fork-join',
    text: 'One request is split into branches that run in parallel, and a join waits for all of them before the result goes on. Latency becomes that of the slowest branch rather than the sum, at the cost of more resources at once.',
  },
  'style-process-control': {
    name: 'Process control', read: 'style-process-control',
    text: 'A controller reads sensor measurements of a process and sends commands to an actuator, whose effect the next measurement shows. The feedback loop keeps the process near a set point, and its timing decides how well it reacts.',
  },
  'style-asynchronous-messaging': {
    name: 'Asynchronous messaging', read: 'style-asynchronous-messaging',
    text: 'Producers put messages into a queue and go on; consumers take them when they are ready. The queue absorbs bursts and decouples the two sides, so its capacity and overflow behavior decide what happens under load.',
  },
  'style-implicit-invocation': {
    name: 'Implicit invocation', read: 'style-implicit-invocation',
    text: 'A component announces an event instead of calling another component, and the handlers registered for it run. The announcer does not depend on the handlers, which eases change but hides the control flow.',
  },
  'style-data-triggered': {
    name: 'Data-triggered', read: 'style-data-triggered',
    text: 'Changes to data in a store trigger rules, which can write derived data back. Behavior follows from the data rather than from explicit calls, so rules are easy to add but chains of triggers can be hard to follow.',
  },
  'style-call-return': {
    name: 'Call–return', read: 'style-call-return',
    text: 'A caller invokes a callee and waits for its answer, as in a procedure call or a remote call. The control flow is easy to follow, but the caller’s response time and availability depend on the callee’s.',
  },
  'style-client-server': {
    name: 'Client–server', read: 'style-client-server',
    text: 'Clients send requests to a server that provides a service and replies. The server can be shared, secured and scaled in one place, but it is a single point of failure and a possible bottleneck.',
  },
  'style-main-subroutine': {
    name: 'Main program and subroutines', read: 'style-main-subroutine',
    text: 'A main program calls subroutines, which may call lower subroutines, in a hierarchy without cycles. It is the classic structure of a single program: simple to follow, with every call synchronous.',
  },
  'style-object-oriented': {
    name: 'Object / abstract data type', read: 'style-object-oriented',
    text: 'An object keeps its state hidden behind operations that change it and operations that query it. Clients depend only on the operations, so the representation can change without changing them.',
  },
  'style-component-based': {
    name: 'Component-based assembly', read: 'style-component-based',
    text: 'The system is assembled from typed, reusable components connected through explicit connectors. Components can be replaced or reused as long as their ports stay the same.',
  },
  'style-peer-to-peer': {
    name: 'Peer-to-peer', read: 'style-peer-to-peer',
    text: 'Every peer both requests services from and provides services to other peers, with no central server. It avoids a single point of failure, but finding peers and keeping data consistent becomes harder.',
  },
  'style-service-oriented': {
    name: 'Service-oriented', read: 'style-service-oriented',
    text: 'Clients use services through published interfaces, and a registry can tell clients where a provider is. Services can be built and replaced independently, at the cost of calls across the network.',
  },
  'style-layers': {
    name: 'Strict layers · runtime projection', read: 'layers',
    text: 'The system is ordered in layers, and each layer uses only the layer directly below it. A layer can be replaced without affecting those above it, but a request passes through every layer, which costs time.',
  },
  'style-n-tier': {
    name: 'N-tier · logical three-tier model', read: 'style-n-tier',
    text: 'Presentation, application logic and data handling are separate tiers, and requests pass from one tier to the next. Each tier can change and grow on its own, and tiers may still share a device.',
  },
  'style-physical-tiers': {
    name: 'Three physically separate tiers', read: 'style-physical-tiers',
    text: 'The three tiers also run on separate hosts. Each tier can be scaled and secured on its own hardware, and every request crosses the network between tiers.',
  },
  'style-repository': {
    name: 'Shared repository', read: 'style-repository',
    text: 'Components exchange data through a central store instead of directly. They stay independent of each other, but the store becomes a shared dependency and a possible bottleneck.',
  },
  'style-blackboard': {
    name: 'Blackboard', read: 'style-blackboard',
    text: 'Independent knowledge sources read and write a shared board, and changes to the board notify them. It suits problems solved step by step by different experts, though the overall control flow is hard to predict.',
  },
  'style-shared-variables': {
    name: 'Shared variables', read: 'style-shared-variables',
    text: 'Components on one device communicate by reading and writing the same variables. Access is fast, but every component depends on the variables’ meaning, and concurrent writes need coordination.',
  },
  'style-model-view-controller': {
    name: 'Model–View–Controller', read: 'style-model-view-controller',
    text: 'The model holds the data, views present it, and controllers turn input into changes of the model, which notifies the views. Views can be added or changed without touching the model.',
  },
  'style-microservices': {
    name: 'Microservices', read: 'style-microservices',
    text: 'The system is split into small services, each owning one capability and deployed on its own, reached through a gateway. Teams can change and scale services independently, at the cost of network calls and harder testing of the whole.',
  },
  'style-broker': {
    name: 'Broker', read: 'style-broker',
    text: 'Clients send requests to a broker, which forwards each to a suitable service and returns the result. Clients need not know where services are, but every request takes the extra hop through the broker.',
  },
  'style-industrial-edge': {
    name: 'Industrial edge', read: 'style-industrial-edge',
    text: 'Sensor data is processed on an edge node near the machines before it goes to the cloud, and the edge can command local actuators. Local reactions stay fast and keep working without the cloud connection.',
  },
};

/** Text and help in the other parts of the Studio, kept with their original wording. */
const tools = {
  diagram: {
    name: 'diagram connections',
    text: 'Select the + on an output, then a compatible input port. New connectors, in the Connector catalog, sets the connector type a new connection gets. Select an existing connection to move its source or destination or to change its connector type.',
  },
  dsl: {
    name: 'DSL suggestions',
    text: 'Suggest lists keywords and model names that fit at the cursor. Choose a suggestion to insert it. Apply text checks the draft and updates the model shown in Diagram.',
  },
};

/** Every concept, by id. */
export const concepts = Object.freeze({
  ...views, ...requirements, ...scenarios, ...review, ...components, ...instances, ...connectors, ...availability,
  ...deployment, ...workloads, ...results, ...styles, ...tools,
});

const tagsOf = { label: ['LABEL'], legend: ['LEGEND'], heading: ['H2', 'H3', 'H4'], summary: ['SUMMARY'], caption: ['CAPTION'] };

function fits(anchor, element) {
  if (anchor.tag && !tagsOf[anchor.tag].includes(element.tagName)) return false;
  return !anchor.selector || Boolean(element.closest(anchor.selector));
}

// The anchors by exact text, and those with a pattern, so that a lookup does not walk every concept.
const byText = new Map();
const byPattern = [];
for (const [id, concept] of Object.entries(concepts)) {
  for (const given of concept.at ?? []) {
    const anchor = typeof given === 'string' ? { text: given } : given instanceof RegExp ? { match: given } : given;
    if (anchor.match) byPattern.push({ id, anchor });
    else byText.set(anchor.text, [...byText.get(anchor.text) ?? [], { id, anchor }]);
  }
}

/** The id of the concept explained at `element` (a label, legend, h2–h4, summary or caption) showing `text`, or null. */
export function conceptAt(element, text) {
  const found = (byText.get(text) ?? []).find(({ anchor }) => fits(anchor, element))
    ?? byPattern.find(({ anchor }) => anchor.match.test(text) && fits(anchor, element));
  return found?.id ?? null;
}

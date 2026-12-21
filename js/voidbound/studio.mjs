import { fieldGrid, readFields } from '../architecture-studio/editor-forms.mjs';
import { reviewFields } from '../architecture-studio/editor-review.mjs';
import { printProjectDsl } from '../architecture-studio/project-versions.mjs';
import { downloadDsl } from '../architecture-studio/editor-download.mjs';
import { missionDesign, modelScope } from './studio-model.mjs';
import { interviewEvidence } from './interviews.mjs';
import { button, element, libraryButton, showPanel } from './console.mjs';
import { missions } from './voyage.mjs';

export function evidencePanel(index, session) {
  const details = element('details');
  details.append(element('summary', 'Crew evidence and model assumptions'));
  for (const quote of interviewEvidence(session)) details.append(element('p', quote));
  if (session.notes.trim()) details.append(element('p', session.notes));
  details.append(element('p', modelScope(index)));
  return details;
}

function describePlan(mission, plan) {
  return mission.choices
    .filter(choice => !choice.when || choice.when(plan))
    .map(choice => choice.label + ' — ' + choice.options[plan[choice.id]])
    .join('\n');
}

function upsert(records = [], entry) {
  const prior = records.find(record => record.id === entry.id);
  return [{ ...prior, ...entry }, ...records.filter(record => record.id !== entry.id)];
}

/** Pin the interview brief to the mission scenario without rebuilding the student's architecture. */
export function withEvidence(stage, design) {
  const { index, interview } = stage;
  const original = missionDesign(index, missions[index].initial, stage.air).review.scenarios[0];
  const requirement = {
    id: original.id + '-brief', title: missions[index].objective,
    markdown: [...interviewEvidence(interview), interview.notes].join('\n\n').trim(),
  };
  const model = structuredClone(design);
  const review = model.review ??= {};
  review.requirements = upsert(review.requirements, requirement);
  const scenario = review.scenarios?.find(item => item.id === original.id) ?? original;
  review.scenarios = upsert(review.scenarios, { ...scenario, requirement: requirement.id });
  return model;
}

function decisionModel(stage, trial) {
  const design = withEvidence(stage, stage.design);
  const scenario = design.review.scenarios[0];
  design.review.decisions = upsert(design.review.decisions, {
    id: scenario.id + '-decision', driver: scenario.id,
    choice: describePlan(missions[stage.index], trial.plan),
    evidence: [...interviewEvidence(stage.interview), ...trial.trace, modelScope(stage.index)].join('\n'),
    owner: 'Stargazer engineering',
  });
  return design;
}

function rationaleFields(design, draft, defaults) {
  // Only edits enter the draft. A worked example must not follow the player
  // into the full editor or replace their words when they revise a decision.
  const fields = reviewFields('decisions', design, { ...defaults, ...draft });
  const answers = { choice: fields.choice, alternatives: fields.alternatives, consequences: fields.consequences };
  for (const [key, { control }] of Object.entries(answers)) {
    control.required = true;
    control.maxLength = 2000;
    control.setCustomValidity(control.value && !control.value.trim() ? 'Write your reasoning before deploying.' : '');
    control.addEventListener('input', () => {
      draft[key] = control.value;
      control.setCustomValidity(control.value.trim() ? '' : 'Write your reasoning before deploying.');
    });
  }
  return answers;
}

const sharedHost = 'We ruled out running both controllers on host A because a single failure of rail A would stop both.';

function guidedDecision(form, stage, trial, fields) {
  const summary = element('div', '', 'decision-summary');
  const { person, turn } = stage.interview.entries.get('air-need');
  summary.append(element('strong', 'One oxygen controller on each host'),
    element('p', person.name + ' — ' + turn.evidence),
    element('p', trial.trace.slice(1).join(' ')), element('p', sharedHost));

  const { choice, alternatives, consequences } = fields;
  const details = element('details');
  details.append(element('summary', 'Edit the decision and alternative'), fieldGrid({ choice, alternatives }));
  // An unfinished edit may also be restored after leaving the panel.
  const invalidEdit = () => [choice, alternatives].find(field => !field.control.validity.valid);
  details.open = Boolean(invalidEdit());
  details.addEventListener('invalid', () => { details.open = true; }, true);
  details.addEventListener('toggle', () => {
    if (!details.open) invalidEdit()?.control.reportValidity();
  });
  const prompt = element('p', 'In your own words, describe one risk that remains with separate hosts. How could it affect the crew?');
  prompt.id = consequences.control.id + '-prompt';
  consequences.control.setAttribute('aria-describedby', prompt.id);
  form.append(summary, evidencePanel(stage.index, stage.interview), details, prompt, fieldGrid({ consequences }));
}

const decisionPrompts = [
  'Compare your design with an alternative. Which power cut distinguishes the two, and what could still interrupt the crew’s air supply?',
  'Compare two ways to schedule the archive. Use one job’s finish time and deadline to justify your choice. What risk remains if requests keep arriving?',
  'Compare your design with an alternative. How does each handle the second delivery of order 41? Explain what could still go wrong before both teams launch.',
  'Compare your plan with another way to guide the teams back. What did you keep, what did you give up and which finish times justify that choice?',
];

function independentDecision(form, stage, trial, fields, scenario) {
  const summary = element('div', '', 'decision-summary');
  summary.append(element('strong', scenario.quality + ' · ' + scenario.title),
    element('p', scenario.measure), element('p', trial.feedback));
  summary.append(element('p', trial.trace.join('\n')));
  form.append(summary, evidencePanel(stage.index, stage.interview), element('p', decisionPrompts[stage.index]), fieldGrid(fields));
}

export function openDecision(stage, trial, { revise, submit: handoff }) {
  const design = decisionModel(stage, trial);
  const record = design.review.decisions[0];
  const guided = stage.index === 0 && stage.guided && !stage.workspace && trial.plan.placement === 'isolated';
  const defaults = { choice: record.choice };
  if (guided) defaults.alternatives = sharedHost;
  const fields = rationaleFields(design, stage.rationale, defaults);
  const form = element('form');
  if (guided) guidedDecision(form, stage, trial, fields);
  else independentDecision(form, stage, trial, fields, design.review.scenarios[0]);
  const actions = element('div', '', 'actions');
  const submit = element('button', 'Send to Kite', 'action');
  submit.type = 'submit';
  actions.append(submit, button('Revise design', revise), libraryButton());
  form.append(actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    Object.assign(record, readFields(fields));
    handoff(design);
  });
  showPanel('Architecture Studio · Step 3 of 4', 'Record decision', form);
}

export function projectDownload(deployed) {
  const view = document.querySelector('#project').content.cloneNode(true);
  view.querySelector('button').addEventListener('click', () => {
    const versions = deployed.map(({ design }, index) => ({ name: missions[index].title, design }));
    const project = { project: 1, open: versions.at(-1).name, versions };
    downloadDsl(printProjectDsl(project), 'wanderer.arch');
  });
  return view;
}

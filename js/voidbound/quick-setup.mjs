import { analyzeArchitecture } from '../architecture-studio/analysis.mjs';
import { button, element, libraryButton, showPanel } from './console.mjs';
import { timeline } from './drills.mjs';
import { evaluateMission } from './simulation.mjs';
import { missionDesign, queueJobs, rescueJobs } from './studio-model.mjs';
import { withEvidence } from './studio.mjs';

const introductions = [
  'Yesterday the backup took over when one program stopped. Today a power cut stopped both programs. The main controller runs on rail A.',
  'The archive, survey beacon and air check arrive together. The archive asks first. A blocking call makes the other jobs wait. A queue lets you schedule them together.',
  'One pod for the coast, one for the lake. Orders 41 and 42 both say “Launch one pod.” A missing receipt makes the radio repeat 41 after 42.',
  'Rail B is down. Crew air for the cabins and pod air for the docking collar need two ticks each. Voice adds two ticks to guidance. Copying full charts from the buoy adds two to the route.',
];

function buttons(label, options, select) {
  const group = element('fieldset');
  const row = element('div', '', 'drill-row');
  const choices = Object.entries(options).map(([value, text]) => {
    const control = button(text, () => select(value));
    row.append(control);
    return { value, control };
  });
  group.append(element('legend', label), row);
  return {
    group,
    show(value) {
      for (const item of choices) item.control.setAttribute('aria-pressed', String(item.value === value));
    },
  };
}

// The quick controls generate editable Studio models. Only this small set of
// built-in variants can be simulated synchronously. Custom models use Studio.
export function quickSetup(mission, stage, { evidence, interviews, expand, record }) {
  const { index, air, airDesign } = stage;
  const setup = stage.guided ??= { plan: { ...mission.initial }, tested: false };
  const { plan } = setup;
  const automatic = index < 2;
  const content = element('div', '', 'drill quick-setup');
  const measure = missionDesign(index, plan, air).review.scenarios[0].measure;
  content.append(element('p', introductions[index]), element('p', measure, 'requirement'));

  const choices = index === 0 ? [{
    id: 'placement', label: 'Where should the backup run?',
    options: { together: 'Backup on rail A', isolated: 'Backup on rail B' },
  }] : mission.choices;
  const controls = choices.map(({ id, label, options }) => {
    const choice = buttons(label, options, value => {
      if (plan[id] === value && (setup.tested || !automatic)) return;
      plan[id] = value;
      if (automatic) test();
      else {
        setup.tested = false;
        syncChoices();
        status.classList.remove('complete');
        simulate.classList.add('action');
        outcome.replaceChildren();
        status.textContent = 'Design changed. Run the simulation to check it.';
        decide.hidden = true;
      }
    });
    content.append(choice.group);
    return { ...choice, id };
  });
  const simulate = button('Run simulation', test, 'action');
  if (!automatic) content.append(simulate);
  const status = element('p', '', 'drill-feedback');
  status.setAttribute('role', 'status');
  const outcome = element('div');
  const decide = button('Record decision', () => record(design, trial), 'action');
  const tools = element('div', '', 'actions');
  tools.append(button('Open full editor', expand), button('Interviews', interviews), libraryButton());
  content.append(status, outcome, decide, evidence(), tools);

  let design, trial;
  function syncChoices() {
    for (const choice of controls) {
      choice.group.hidden = index === 1 && choice.id === 'scheduling' && !setup.tested;
      choice.show(automatic && !setup.tested ? undefined : plan[choice.id]);
    }
  }

  function test() {
    setup.tested = true;
    syncChoices();
    design = withEvidence(stage, missionDesign(index, plan, air));
    const run = analyzeArchitecture(design);
    trial = evaluateMission(index, design, run, airDesign);
    setup.trial = trial;
    status.classList.toggle('complete', trial.passed);
    const feedback = index === 0 && trial.passed
      ? 'Either rail can fail and the crew still has oxygen.'
      : trial.feedback;
    status.textContent = (trial.passed ? 'Mission tests passed. ' : 'Mission tests failed. ') + feedback;
    decide.hidden = !trial.passed;
    simulate.classList.toggle('action', !trial.passed);
    if (index === 1 || index === 3) {
      timeline(outcome, run, index === 1 ? queueJobs : rescueJobs(plan));
      if (index === 3) outcome.prepend(element('p', trial.trace[0]));
    } else {
      const list = element('ul');
      for (const observation of trial.trace) list.append(element('li', observation));
      outcome.replaceChildren(list);
    }
  }

  if (setup.tested) test();
  else {
    syncChoices();
    decide.hidden = true;
    status.textContent = [
      'Pick a rail to simulate both power cuts. You can try either choice safely.',
      'Choose how to contact the archive. Then compare the jobs’ finish times with their deadlines.',
      'Run the deliveries in order. Does the hangar launch exactly two pods?',
      'The buoy goes out of range at tick 10. The simulation uses your deployed air system.',
    ][index];
  }
  showPanel('Architecture Studio · Step 2 of 4', mission.task, content);
}

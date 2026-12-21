import { projectOf } from '../architecture-studio/project-versions.mjs';
import { missionDesign } from './studio-model.mjs';
import { evaluateMission } from './simulation.mjs';
import { withEvidence } from './studio.mjs';
import { element, button, closePanel } from './console.mjs';
import { quickSetup } from './quick-setup.mjs';

const editing = [
  'Choose Deployment. Select a controller and change its host in Properties, or move it to another host. Check the two probe connections in Architecture.',
  'Inspect the archiveRequest connection in Architecture. Compare a blocking call with a queue. The scheduler’s start handler emits the jobs in service order.',
  'Trace radio.delivery to bay.fire in Architecture. Inspect the filter’s host, states and handlers. The radio can repeat a delivery after the sender has finished.',
  'Inspect the scheduler’s start handler. Look for the cabin air job (air) and the pod air job (guests). The signal handler takes 3 ticks with voice or 1 without. Archive takes 4 ticks for full charts or 2 for the route.',
];

// A variant is an editable starting model. The acceptance decision always uses Studio's current design.
function variants(container, mission, selected) {
  const plan = { ...selected };
  const labels = mission.choices.map(choice => {
    const field = element('label', choice.label);
    const select = element('select');
    for (const [value, label] of Object.entries(choice.options)) select.add(new Option(label, value));
    select.value = plan[choice.id];
    select.onchange = () => {
      plan[choice.id] = select.value;
      update();
    };
    field.append(select);
    return field;
  });
  function update() {
    mission.choices.forEach(({ when }, i) => { labels[i].hidden = Boolean(when && !when(plan)); });
  }
  container.replaceChildren(...labels);
  update();
  return plan;
}

function mount(mission, stage, { interviews, bridge, recordModel, practice, quick }) {
  const room = document.querySelector('#studio-room');
  const find = name => room.querySelector('[data-' + name + ']');
  const side = room.querySelector('#mission-brief');
  const frame = element('iframe');
  const record = find('record');
  const verdict = find('verdict');
  const toggle = find('toggle');
  const variant = variants(find('options'), mission, stage.guided.plan);
  const model = plan => withEvidence(stage, missionDesign(stage.index, plan, stage.air));
  const initial = model(variant);
  const diagram = stage.index === 0 ? 'deployment-diagram' : 'topology';
  let controller;
  let assessed;
  let trial;

  function brief(open) {
    side.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function editor() {
    brief(false);
    frame.focus();
  }

  function showBrief() {
    brief(true);
    side.scrollTop = 0;
    side.focus();
  }

  function update({ result, busy }) {
    const fresh = result && result === assessed;
    record.hidden = !fresh || !trial?.passed || busy;
    if (fresh) return;
    assessed = trial = undefined;
    verdict.classList.remove('passed');
    verdict.textContent = busy ? 'Running the crew’s tests…' : '';
    find('guide').hidden = false;
  }

  function recordDecision() {
    const state = controller.snapshot();
    if (!state.result || state.result !== assessed || !trial?.passed || state.busy || state.unapplied) {
      showBrief();
      verdict.textContent = 'Apply or discard outstanding edits and run the current design before recording your decision.';
      return;
    }
    room.close();
    recordModel(state.model, trial);
  }

  function report(design, result, results) {
    assessed = result;
    trial = evaluateMission(stage.index, design, result, stage.airDesign);
    const title = trial.passed ? 'Mission tests passed' : 'Mission tests failed';
    const list = element('ul');
    for (const line of trial.trace) list.append(element('li', line));
    const feedback = element('div');
    feedback.append(element('strong', title), element('p', trial.feedback), list);
    verdict.classList.toggle('passed', trial.passed);
    verdict.replaceChildren(feedback.cloneNode(true));
    find('guide').hidden = true;
    const next = trial.passed ? button('Record decision', recordDecision) : button('Edit design', () => {
      controller.openView(diagram);
      frame.focus();
    });
    feedback.append(next, button('Mission brief', showBrief));
    results.prepend(feedback);
  }

  find('mission').textContent = mission.title;
  room.querySelector('#task').textContent = mission.task;
  find('measure').textContent = initial.review.scenarios[0].measure;
  find('edit').textContent = editing[stage.index];
  find('brief').textContent = mission.briefing;
  find('hint').textContent = mission.hint;
  find('bridge').onclick = () => { room.close(); bridge(); };
  room.oncancel = event => { event.preventDefault(); find('bridge').click(); };
  find('drill').onclick = () => { room.close(); practice(); };
  find('crew').onclick = () => { room.close(); interviews(); };
  find('editor').onclick = editor;
  find('quick').onclick = async () => {
    const current = controller?.snapshot();
    // A hand-edited model may have no equivalent in the quick controls.
    // Never silently replace it with the last built-in variant.
    const changed = current && (current.unapplied ||
      JSON.stringify(current.model) !== JSON.stringify(model(stage.guided.plan)));
    if (changed && !await window.SebookConfirmation.confirm({
      title: 'Return to quick setup?',
      message: 'This restores your last quick setup and discards changes made in the full editor.',
      confirmLabel: 'Restore quick setup',
    })) return;
    stage.workspace.dispose();
    stage.workspace = undefined;
    quick();
  };
  toggle.onclick = () => side.hidden ? showBrief() : editor();
  record.onclick = recordDecision;
  find('apply').disabled = true;
  find('apply').onclick = () => {
    if (!controller.apply(model(variant))) {
      verdict.textContent = 'Apply or discard pending changes in Studio before loading a variant.';
      showBrief();
      return;
    }
    controller.openView(diagram);
    if (find('editor').offsetWidth) editor();
    else showBrief();
  };

  for (const detail of side.querySelectorAll('details')) detail.open = false;
  const loading = element('p', 'Loading the full editor…');
  loading.setAttribute('role', 'status');
  frame.inert = true;
  frame.title = 'Architecture Studio';
  frame.src = new URL('../../SEBook/tools/architecture-studio', import.meta.url).href;
  const timer = setTimeout(() => {
    loading.textContent = 'The full editor is taking longer than expected. You can return to Quick setup and try again.';
  }, 12000);
  frame.studioExercise = {
    dark: true,
    project: projectOf(initial), update, report,
    connect(api) {
      clearTimeout(timer);
      controller = api;
      loading.remove();
      frame.inert = false;
      find('apply').disabled = false;
      controller.openView(diagram);
    },
  };
  update({});
  room.querySelector('.studio-frame').replaceChildren(loading, frame);
  return {
    currentTrial() {
      const state = controller?.snapshot();
      if (state?.result && state.result === assessed && !state.busy && !state.unapplied) return trial;
    },
    open(evidence) {
      find('evidence').replaceChildren(evidence);
      if (controller) {
        const state = controller.snapshot();
        if (!state.unapplied) controller.apply(withEvidence(stage, state.model));
      }
      room.showModal();
      showBrief();
    },
    dispose() {
      clearTimeout(timer);
      room.close();
      loading.remove();
      frame.remove();
      frame.studioExercise = undefined;
    },
  };
}

export function openTrial(mission, stage, actions) {
  function recordModel(design, trial) {
    if (!trial.passed) return;
    if (JSON.stringify(stage.plan) !== JSON.stringify(trial.plan)) delete stage.rationale.choice;
    stage.design = structuredClone(design);
    stage.trial = trial;
    stage.plan = trial.plan;
    actions.review(trial);
  }

  function expand() {
    closePanel();
    stage.workspace ??= mount(mission, stage, { ...actions, recordModel, quick });
    stage.workspace.open(actions.evidence());
  }
  function quick() {
    quickSetup(mission, stage, { ...actions, expand, record: recordModel });
  }
  if (stage.workspace) expand();
  else quick();
}

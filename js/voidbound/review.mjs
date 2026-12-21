import { button, element, libraryButton, showPanel } from './console.mjs';
import { proposePatch, pythonDiff } from './patch.mjs';
import { missions } from './voyage.mjs';
import { missionDesign } from './studio-model.mjs';
import { proposals, corrections } from './kite-lines.mjs';
import { cueVoice, stopVoice } from './sound.mjs';

function changedCode(label, before, after) {
  const details = element('details');
  details.append(element('summary', label));
  details.addEventListener('toggle', async () => {
    if (!details.open || details.querySelector('pre')) return;
    const view = element('pre', '', 'review-source');
    view.tabIndex = 0;
    view.setAttribute('role', 'region');
    view.setAttribute('aria-label', label);
    details.append(element('p', 'A minus sign marks a removal. A plus sign marks an addition. Studio tests the model that generates this Python.'), view);
    try {
      const diff = await pythonDiff(before, after);
      for (const line of diff.trimEnd().split('\n')) {
        const kind = line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : '';
        view.append(element('span', line || ' ', kind));
      }
    } catch {
      view.textContent = 'The Python preview is unavailable. Inspect the components in Studio’s Code view.';
    }
  });
  return details;
}

function message(index, corrected) {
  const channel = element('div', '', 'kite-channel');
  const line = element('div');
  const audio = element('button', 'Play voice', 'voice');
  line.append(element('strong', 'Kite · Coding agent'), audio, element('p', (corrected ? corrections : proposals)[index]));
  channel.append(line);
  cueVoice(audio, (corrected ? 'verified-' : 'patch-') + index);
  return channel;
}

const hints = [
  'That leaves the default rail powered. What if it fails instead?',
  'The archive finishes early, but the air check shares its processor. Look for a missed deadline.',
  'Both orders are new. Try a repeat after the filter has seen another number.',
  'The pilots have guidance. Will the docking collar have air when the survey teams arrive?',
];

export function patchReview(stage, design, { revise, deploy }) {
  const { index, air, airDesign } = stage;
  const patch = proposePatch(index, design, airDesign);
  const mission = missions[index];
  const content = element('div', '', 'patch-review');
  const actions = element('div', '', 'actions');
  const evidence = element('div', '', 'test-evidence');
  evidence.setAttribute('role', 'status');
  evidence.setAttribute('aria-atomic', 'true');
  const heading = 'Software bay · Step 4 of 4';
  const tests = element('div', '', 'test-options');
  const repair = button('Ask Kite to fix and retest', fix, 'action');
  const edit = button('Revise decision', () => { stopVoice(); revise(); });
  stage.patchStatus = 'pending';
  let failed;
  let verified;

  function probe(test, control) {
    stopVoice();
    const result = test.run();
    for (const item of tests.children) item.setAttribute('aria-pressed', String(item === control));
    const lines = [element('strong', result.passed ? 'Passed · More evidence needed' : 'Failed · Regression found'),
      element('p', result.observation)];
    if (result.passed) lines.push(element('p', hints[index]));
    else {
      failed = test;
      lines.push(element('p', 'Your design passed this test. Ask Kite to remove the shortcut and run the full mission suite.'));
    }
    stage.patchStatus = failed ? 'failed' : 'passed';
    evidence.replaceChildren(...lines);
    repair.hidden = !failed;
    if (failed) repair.focus();
  }

  function fix() {
    const result = patch.repair();
    const check = failed.verify();
    if (!result.passed || !check.passed) {
      evidence.replaceChildren(element('strong', 'Still failing. Revisit the decision and revise your design.'), element('p', result.feedback));
      return;
    }
    stage.patchStatus = 'verified';
    verified = [failed.question, 'Before repair — ' + failed.run().observation, 'After repair — ' + check.observation];
    const record = design.review.decisions[0];
    record.evidence += '\nKite regression test\n' + verified.join('\n');
    stage.trial.trace = result.trace;
    const status = element('div', '', 'test-evidence');
    status.dataset.passed = 'true';
    status.append(element('strong', 'All mission tests passed'), element('p', verified.join('\n')));
    const results = element('details');
    const list = element('ul');
    for (const text of result.trace) list.append(element('li', text));
    results.append(element('summary', 'Full simulation results'), list);
    actions.replaceChildren(button('Deploy', () => deploy(design, verified), 'action'), edit, libraryButton());
    content.replaceChildren(message(index, true), status, results,
      changedCode('Inspect the correction in Python', patch.draft, patch.approved),
      changedCode('Compare to the original ship software', missionDesign(index, mission.initial, air), patch.approved), actions);
    showPanel(heading, 'Authorize deployment', content);
  }

  for (const test of patch.tests) {
    const control = button(test.question, () => probe(test, control));
    control.setAttribute('aria-pressed', 'false');
    tests.append(control);
  }
  repair.hidden = true;
  actions.append(repair, edit, libraryButton());
  content.append(message(index, false));
  if (patch.reference) content.append(element('p', 'Kite is demonstrating the shortcut on the standard ship configuration. The final tests will use your full design.'));
  content.append(changedCode('Compare Kite’s Python to your design', patch.approved, patch.draft),
    element('h3', 'Which test will catch the shortcut?'),
    element('p', patch.measure), tests, evidence, actions);
  return () => showPanel(heading, verified ? 'Authorize deployment' : 'Review Kite’s patch', content);
}

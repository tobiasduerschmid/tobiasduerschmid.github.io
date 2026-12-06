import { fixButton, showStudioError } from './assistant-diagnostics.mjs';
import { functionalText } from './functional-requirement.mjs';
import { scenarioDetails } from './scenario-editor.mjs';
import { node } from './editor-forms.mjs';
import { proposalChanges } from './proposal-changes.mjs';
import { mountProposalPatch } from './proposal-patch.mjs';

function valueText(value, indent = '') {
  if (value === undefined) return 'Absent';
  if (value === null) return 'Unset';
  if (typeof value !== 'object') return String(value);
  const entries = Object.entries(value);
  if (!entries.length) return Array.isArray(value) ? 'Empty list' : 'Empty record';
  return entries.map(([key, item]) => {
    const label = Array.isArray(value) ? '•' : key;
    return item !== null && typeof item === 'object'
      ? indent + label + '\n' + valueText(item, indent + '  ')
      : indent + label + '  ' + valueText(item);
  }).join('\n');
}

/** Review decisions exist only in this tab. The live editor owns validation, commit, persistence and undo. */
export function mountProposalReview(root, host, { onApply, onDiscard }) {
  const panel = root.querySelector('[data-assistant-preview]');
  const find = name => panel.querySelector('[data-review-' + name + ']');
  const launcher = root.querySelector('[data-studio-review-proposal]');
  const patchPanel = find('patch-panel');
  const patch = mountProposalPatch(patchPanel);
  const requirementPreview = node('div', null, 'studio-reviewed-requirements');
  find('drawing').before(requirementPreview);
  let decisions = [];
  let plan, baseline, candidate, index, invoker;
  let selection;

  function optionLabel(i) {
    return (i + 1) + '. ' + plan.changes[i].label + ' · ' + decisions[i];
  }

  function showRequirement(change, design) {
    const [section, kind, record] = change.segments;
    const show = section === 'review' && ['requirements', 'scenarios'].includes(kind) && record?.id;
    requirementPreview.hidden = !show || !patchPanel.hidden;
    find('drawing').hidden = Boolean(show) || !patchPanel.hidden;
    requirementPreview.replaceChildren();
    if (requirementPreview.hidden) return;
    for (const [label, model] of [['Current', baseline], ['Selected changes', design]]) {
      const row = model.review?.[kind]?.find(item => item.id === record.id);
      const article = node('div');
      article.append(node('h3', label + ' · ' + record.id));
      if (row) {
        if (row.title) article.append(node('strong', row.title));
        article.append(kind === 'scenarios' ? scenarioDetails(model, row) : functionalText(row));
      } else article.append(node('p', 'Absent'));
      requirementPreview.append(article);
    }
  }

  function render() {
    const current = plan.changes[index];
    const accepted = decisions.filter(value => value === 'Accepted').length;
    const rejected = decisions.filter(value => value === 'Rejected').length;
    const pending = decisions.length - accepted - rejected;
    const include = i => decisions[i] !== 'Rejected';
    if (!selection) {
      const design = plan.merge(include);
      selection = { design, issues: host.checkProposal(design) };
    }
    const { design } = selection;
    const issues = [...selection.issues];
    const valid = !issues.length;
    if (host.hasDraft()) issues.push('Return to the studio and apply or discard your unapplied source text or requirement edits before applying these changes.');
    find('progress').textContent = 'Change ' + (index + 1) + ' of ' + decisions.length;
    find('label').textContent = current.label;
    find('decision').textContent = ({ added: 'Addition', changed: 'Modification', removed: 'Removal' })[current.change]
      + ' · ' + decisions[index];
    find('old').querySelector('pre').textContent = valueText(current.before);
    find('new').querySelector('pre').textContent = valueText(current.after);
    find('count').textContent = accepted + ' accepted · ' + rejected + ' rejected · ' + pending + ' pending';
    find('accept').setAttribute('aria-pressed', String(decisions[index] === 'Accepted'));
    find('reject').setAttribute('aria-pressed', String(decisions[index] === 'Rejected'));
    find('previous').disabled = index === 0;
    find('next').disabled = index === decisions.length - 1;
    find('jump').selectedIndex = index;
    find('apply').disabled = Boolean(pending || !accepted || issues.length);
    const problems = find('issues');
    problems.replaceChildren();
    if (issues.length) {
      const list = document.createElement('ul');
      for (const issue of issues) {
        const item = document.createElement('li');
        item.append(issue, ' ', fixButton(issue));
        list.append(item);
      }
      problems.append(list);
    }
    showRequirement(current, design);
    host.showPreview({ baseline, design, candidate, change: current, valid });
    if (!patchPanel.hidden) {
      if (find('scope').value === 'selection') patch.show(baseline, design);
      else patch.show(plan.merge(i => i !== index && include(i)), plan.merge(i => i === index || include(i)));
    }
  }

  function open(trigger) {
    if (!plan?.changes.length || launcher.disabled || !host.enabled()) return;
    const current = host.snapshot().design;
    if (!plan || baseline !== current) return;
    invoker = trigger;
    selection = undefined;
    render();
    panel.querySelector('h2').focus({ preventScroll: true });
  }
  function back(focus = true) {
    patch.stop();
    if (panel.hidden) return;
    host.closePreview();
    if (focus && invoker?.getClientRects().length) invoker.focus({ preventScroll: true });
  }
  function step(distance) {
    index = Math.max(0, Math.min(index + distance, decisions.length - 1));
    find('status').textContent = '';
    render();
    find('label').focus();
  }
  function decide(decision) {
    const reviewed = index + 1;
    if ((decisions[index] === 'Rejected') !== (decision === 'Rejected')) selection = undefined;
    decisions[index] = decision;
    find('jump').options[index].textContent = optionLabel(index);
    if (index < decisions.length - 1) step(1);
    else render();
    find('status').textContent = 'Change ' + reviewed + ' ' + decision.toLowerCase() + '.';
    if (!decisions.includes('Pending') && !find('apply').disabled) find('apply').focus();
  }
  function selectView(showPatch) {
    find('visual').setAttribute('aria-pressed', String(!showPatch));
    find('patch').setAttribute('aria-pressed', String(showPatch));
    find('drawing').hidden = showPatch;
    patchPanel.hidden = !showPatch;
    if (!showPatch) patch.stop();
  }
  launcher.addEventListener('click', () => open(launcher));
  for (const button of panel.querySelectorAll('[data-review-goto]')) {
    button.addEventListener('click', () => {
      const target = panel.ownerDocument.getElementById(button.getAttribute('aria-controls'));
      target.focus({ preventScroll: true });
      panel.scrollTop += target.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    });
  }
  find('back').addEventListener('click', () => back());
  find('accept').addEventListener('click', () => decide('Accepted'));
  find('reject').addEventListener('click', () => decide('Rejected'));
  find('previous').addEventListener('click', () => step(-1));
  find('next').addEventListener('click', () => step(1));
  find('jump').addEventListener('change', () => step(find('jump').selectedIndex - index));
  find('visual').addEventListener('click', () => { selectView(false); render(); });
  find('patch').addEventListener('click', () => { selectView(true); render(); });
  find('scope').addEventListener('change', render);
  find('discard').addEventListener('click', onDiscard);
  find('apply').addEventListener('click', () => {
    if (!plan || !host.enabled() || decisions.includes('Pending') || !decisions.includes('Accepted')) return;
    if (host.snapshot().design !== baseline || !plan) return;
    const selected = plan.merge(i => decisions[i] === 'Accepted');
    if (host.hasDraft() || host.checkProposal(selected).length) {
      selection = undefined;
      render();
      return;
    }
    const applied = onApply(selected, decisions.filter(value => value === 'Accepted').length, plan.changes.length);
    if (!applied && plan) showStudioError(find('status'), 'The studio could not apply this selection.');
  });
  return {
    open, back,
    busy(value) { launcher.disabled = value; },
    progress() { return { index, decisions: [...decisions] }; },
    offer(base, draft, progress) {
      if (baseline !== base || candidate !== draft.design) {
        baseline = base;
        candidate = draft.design;
        plan = proposalChanges(base, candidate);
        selection = undefined;
        index = progress?.index ?? 0;
        decisions = progress?.decisions ?? plan.changes.map(() => 'Pending');
        const options = document.createDocumentFragment();
        for (let i = 0; i < decisions.length; i++) options.append(new Option(optionLabel(i), String(i)));
        find('jump').replaceChildren(options);
        find('jump-field').hidden = decisions.length < 2;
        find('scope').value = 'change';
        selectView(false);
        find('status').textContent = '';
      }
      find('reason').textContent = draft.reason;
      launcher.hidden = !plan.changes.length;
      return plan.changes;
    },
    clear() {
      back(false);
      launcher.hidden = true;
      plan = baseline = candidate = invoker = selection = undefined;
      decisions.length = 0;
      find('jump').replaceChildren();
      patch.clear();
      requirementPreview.replaceChildren();
      find('reason').textContent = '';
      find('old').querySelector('pre').textContent = '';
      find('new').querySelector('pre').textContent = '';
    },
  };
}

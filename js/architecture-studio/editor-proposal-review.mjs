import { fixButton, showStudioError } from './assistant-diagnostics.mjs';
import { functionalText } from './functional-requirement.mjs';
import { scenarioDetails } from './scenario-editor.mjs';
import { node } from './editor-forms.mjs';
import { proposalChanges } from './proposal-changes.mjs';
import { mountProposalPatch } from './proposal-patch.mjs';
import { describeChange, propertyName, propertyValue } from './proposal-display.mjs';

const kinds = { added: ['+', 'Added'], changed: ['~', 'Modified'], removed: ['−', 'Removed'] };

function displayValue(container, record, text) {
  container.hidden = record === undefined;
  const value = container.querySelector('pre');
  const simple = record && typeof record === 'object' && !Array.isArray(record)
    && Object.keys(record).length && Object.values(record).every(item => item == null || typeof item !== 'object');
  value.classList.toggle('is-record', Boolean(simple));
  value.classList.toggle('is-short', !simple && text.length < 52 && !text.includes('\n'));
  if (simple) {
    value.replaceChildren();
    for (const [key, item] of Object.entries(record)) {
      const pair = node('span');
      pair.append(node('strong', propertyName(key)), ' ', propertyValue(item, key, record));
      value.append(pair);
    }
  } else value.textContent = text;
  value.scrollTop = 0;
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
  const list = find('list');
  let decisions = [];
  let descriptions = [];
  let activeButton, chatAction;
  let plan, baseline, candidate, index, invoker;
  let selection;

  function updateShortcuts() {
    const pending = decisions.filter(value => value === 'Pending').length;
    const remaining = pending ? pending + ' pending' : 'All reviewed';
    for (const button of [launcher, chatAction]) {
      button.hidden = !decisions.length;
      button.querySelector('[data-review-remaining]').textContent = remaining;
      button.setAttribute('aria-description', remaining);
    }
  }

  function optionLabel(i) {
    const { name, property } = descriptions[i];
    return (i + 1) + '. ' + [name, property, decisions[i]].filter(Boolean).join(' · ');
  }

  function changeItem(change, i) {
    const { name, property, preview } = descriptions[i];
    const item = node('li');
    const button = node('button');
    button.type = 'button';
    button.dataset.proposalChange = change.change;
    const [symbol, kind] = kinds[change.change];
    const marker = node('span', symbol, 'studio-review-marker');
    marker.setAttribute('aria-hidden', 'true');
    const content = node('span', null, 'studio-review-summary');
    content.append(node('strong', name));
    if (property) content.append(node('span', property));
    if (preview && preview !== name) content.append(node('span', preview, 'studio-review-excerpt'));
    const state = node('span', decisions[i], 'studio-review-state');
    button.dataset.decision = decisions[i];
    button.append(node('span', (i + 1) + '. ' + kind + ' ', 'sr-only'), marker, content, state);
    button.addEventListener('click', () => step(i - index));
    item.append(button);
    return item;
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
    const { name, property, current: earlier, proposed } = descriptions[index];
    find('label').textContent = [name, property].filter(Boolean).join(' · ');
    find('decision').textContent = kinds[current.change][1] + ' · ' + decisions[index];
    find('decision').dataset.decision = decisions[index];
    displayValue(find('old'), current.before, earlier);
    displayValue(find('new'), current.after, proposed);
    find('total').textContent = accepted + rejected + ' of ' + decisions.length + ' reviewed';
    find('meter').max = decisions.length;
    find('meter').value = accepted + rejected;
    find('help').textContent = pending ? 'Review each change before applying.'
      : !accepted ? 'No changes selected.' : issues.length ? 'Resolve the issues before applying.'
      : 'Apply ' + accepted + (accepted === 1 ? ' change' : ' changes') + ' as one undoable edit.';
    find('preview-note').textContent = !patchPanel.hidden && find('scope').value === 'change'
      ? 'Original proposal for this change'
      : decisions[index] === 'Rejected' ? 'Rejected change excluded from preview'
      : 'Preview includes accepted and pending changes';
    activeButton?.removeAttribute('aria-current');
    activeButton = list.children[index].querySelector('button');
    activeButton.setAttribute('aria-current', 'step');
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
    if (list.clientHeight) {
      const bounds = list.getBoundingClientRect();
      const target = activeButton.getBoundingClientRect();
      if (target.top < bounds.top || target.bottom > bounds.bottom) list.scrollTop += target.top - bounds.top;
    }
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
    panel.scrollTop = panel.querySelector('.studio-proposal-evidence').scrollTop = 0;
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
    panel.querySelector('.studio-proposal-evidence').scrollTop = 0;
    find('label').focus({ preventScroll: true });
    if (!list.clientHeight) panel.querySelector('.studio-review-detail').scrollIntoView({ block: 'nearest' });
  }
  function decide(decision) {
    const reviewed = index + 1;
    if ((decisions[index] === 'Rejected') !== (decision === 'Rejected')) selection = undefined;
    decisions[index] = decision;
    updateShortcuts();
    find('jump').options[index].textContent = optionLabel(index);
    activeButton.dataset.decision = decision;
    activeButton.querySelector('.studio-review-state').textContent = decision;
    const next = decisions.indexOf('Pending', index + 1);
    const pending = next < 0 ? decisions.indexOf('Pending') : next;
    if (pending >= 0) step(pending - index);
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
    if (!applied && plan) {
      const notice = node('p');
      find('issues').replaceChildren(notice);
      showStudioError(notice, 'The studio could not apply this selection.');
      notice.scrollIntoView({ block: 'nearest' });
    }
  });
  return {
    open, back,
    busy(value) { launcher.disabled = value; },
    progress() { return { index, decisions: [...decisions] }; },
    offer(base, draft, progress, action) {
      chatAction = action;
      if (baseline !== base || candidate !== draft.design) {
        baseline = base;
        candidate = draft.design;
        plan = proposalChanges(base, candidate);
        selection = undefined;
        index = progress?.index ?? 0;
        decisions = progress?.decisions ?? plan.changes.map(() => 'Pending');
        descriptions = plan.changes.map(change => describeChange(change, base, candidate));
        list.replaceChildren(...plan.changes.map(changeItem));
        const options = document.createDocumentFragment();
        for (let i = 0; i < decisions.length; i++) options.append(new Option(optionLabel(i), String(i)));
        find('jump').replaceChildren(options);
        find('jump').disabled = decisions.length < 2;
        find('scope').value = 'change';
        selectView(false);
        find('status').textContent = '';
      }
      find('reason').textContent = draft.reason;
      updateShortcuts();
      return descriptions.map(({ name, property, preview }, i) => {
        const [, kind] = kinds[plan.changes[i].change];
        return [kind, name, property, preview].filter(Boolean).join(' · ');
      });
    },
    clear() {
      back(false);
      launcher.hidden = true;
      if (chatAction) chatAction.hidden = true;
      chatAction = undefined;
      plan = baseline = candidate = invoker = selection = undefined;
      activeButton = undefined;
      descriptions = [];
      list.replaceChildren();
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

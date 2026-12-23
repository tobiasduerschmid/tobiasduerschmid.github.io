import { showStudioError, fixButton } from './assistant-diagnostics.mjs';
import { assessArchitectureReview } from './analysis.mjs';
import { fieldGrid, node, numberField, readFields, wrapField } from './editor-forms.mjs';
import { number } from './editor-results.mjs';
import { checkScenario, scenarioTarget } from './scenario-checks.mjs';
import { reviewSections } from './review-schema.mjs';

function reviewField(spec, value, options) {
  if (spec.type === 'integer') return numberField(spec.label, value, { min: 1, max: 64, integer: true, optional: true });
  if (options) {
    const select = node('select');
    select.append(new Option('Choose if applicable', ''), ...[...new Set([...options, ...(value ? [value] : [])])]
      .map(id => new Option(id, id)));
    select.value = value ?? '';
    return wrapField(spec.label, select);
  }
  const control = node(spec.type === 'text' ? 'textarea' : 'input');
  if (spec.type === 'text') control.rows = 2;
  control.required = Boolean(spec.required);
  control.maxLength = spec.type === 'id' ? 40 : 2000;
  control.value = Array.isArray(value) ? value.join(', ') : value ?? '';
  return wrapField(spec.label, control, () => spec.type === 'list'
    ? control.value.split(',').map(id => id.trim()).filter(Boolean) : control.value.trim());
}

/** Share Studio's record labels, editors and serialization with guided exercises. */
export function reviewFields(kind, model, record) {
  const fields = {};
  for (const spec of reviewSections[kind].fields) {
    const options = { workload: model.workloads.map(item => item.id), scenario: model.review?.scenarios?.map(item => item.id) ?? [],
      milestone: [] }[spec.type];
    fields[spec.key] = reviewField(spec, record[spec.key], options);
  }
  return fields;
}

export function mountArchitectureReview(root, host) {
  const get = name => root.querySelector(`[data-studio-review-${name}]`);
  const form = get('form');
  const kind = get('kind');
  const saved = get('saved');
  const findings = get('findings');
  const status = get('status');
  const remove = get('remove');
  let model;
  let fields;
  let evidence;
  const records = () => model.review?.[kind.value] ?? [];

  function bindMilestones(current) {
    if (!fields?.milestone) return;
    const load = model.workloads.find(item => item.id === fields.workload.read());
    const ids = (load?.observations ?? []).map(entry => entry.id);
    const select = fields.milestone.control;
    if (current && !ids.includes(current)) ids.push(current);
    select.replaceChildren(new Option('Primary completion', ''), ...ids.map(id => new Option(id, id)));
    select.value = current ?? '';
  }

  function displayRecord() {
    const record = records().find(item => item.id === saved.value) ?? {};
    fields = { id: reviewField({ label: 'Record ID', type: 'id', required: true }, record.id) };
    // Stable record names keep scenario/decision references intact.
    fields.id.control.readOnly = Boolean(record.id);
    fields.id.control.pattern = '[A-Za-z][A-Za-z0-9_\\-]{0,39}';
    Object.assign(fields, reviewFields(kind.value, model, record));
    if (record.metric && record.metric !== 'manual') {
      fields.measure.control.readOnly = true;
      fields.measure.control.value = scenarioTarget(record);
    }
    bindMilestones(record.milestone);
    fields.workload?.control.addEventListener('change', () => bindMilestones());
    const help = { modules: 'List module and component type IDs separated by commas. Layer 1 is the base. A module may use peers and the layer immediately below.',
      scenarios: 'Describe the six parts of a quality attribute scenario. Open Requirements to set a numeric target and check its evidence.',
      decisions: 'Record the driver, alternatives and choice. Include observed evidence, assumptions, risks and a condition for revisiting the choice.' };
    get('fields').replaceChildren(node('p', help[kind.value], 'studio-help'), fieldGrid(fields));
    remove.disabled = !record.id;
  }

  function refreshRecords(selected = saved.value) {
    saved.replaceChildren(new Option('New record', ''), ...records().map(item => new Option(item.id, item.id)));
    saved.value = records().some(item => item.id === selected) ? selected : '';
    displayRecord();
  }

  function refreshFindings() {
    const listed = Object.values(model.review ?? {}).some(rows => rows.length);
    if (!listed) { findings.replaceChildren(); return; }
    const issues = assessArchitectureReview(model);
    const rows = issues.map(item => {
      const row = node('li', item.id + ' — ' + item.message);
      row.append(' ', fixButton(row.textContent));
      return row;
    });
    const list = node('ul');
    list.append(...rows);
    const content = [node('h3', 'Review checks'), rows.length ? list : node('p', 'Record references and layer rules pass.')];
    for (const scenario of model.review?.scenarios ?? []) {
      if (!scenario.workload) continue;
      if (scenario.metric && scenario.metric !== 'manual') {
        const check = checkScenario(model, scenario, evidence);
        const outcome = check.actual == null ? '' : ' · ' + number(check.actual) + ' ' + check.unit;
        content.push(node('p', scenario.id + ' · ' + scenarioTarget(scenario) + ' · ' + check.status + outcome));
        continue;
      }
      const run = evidence?.simulated.workloads.find(item => item.id === scenario.workload);
      const outcome = scenario.milestone ? run?.observations?.find(item => item.id === scenario.milestone) : run;
      const message = outcome ? `${outcome.onTime} of ${outcome.eligible} eligible originals on time; observed mean ${number(outcome.latency.meanMs)} ms.`
        : 'Run the current design to see measurements for this reference.';
      content.push(node('p', `${scenario.id} · ${scenario.workload}${scenario.milestone ? ' / ' + scenario.milestone : ''} — ${message}`));
    }
    findings.replaceChildren(...content);
  }

  function save(next, id) {
    const review = { ...model.review, [kind.value]: next };
    if (!host.commit({ ...model, review }, { notice: 'Architecture review saved.' })) return;
    refreshRecords(id);
    status.textContent = id ? `Saved ${id}.` : 'Record removed.';
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = Object.fromEntries(Object.entries(readFields(fields)).filter(([, value]) =>
      value !== '' && value !== null && (!Array.isArray(value) || value.length)));
    if (!saved.value && records().some(item => item.id === values.id)) {
      showStudioError(status, 'This record ID already exists. Select the saved record to edit it.');
      return;
    }
    const original = records().find(item => item.id === saved.value);
    for (const { key } of reviewSections[kind.value].extensions ?? []) {
      if (original?.[key] !== undefined) values[key] = original[key];
    }
    save(saved.value ? records().map(item => item.id === saved.value ? values : item) : [...records(), values], values.id);
  });
  remove.addEventListener('click', () => save(records().filter(item => item.id !== saved.value), ''));
  kind.addEventListener('change', () => { status.textContent = ''; refreshRecords(''); });
  saved.addEventListener('change', () => { status.textContent = ''; displayRecord(); });
  return {
    update(next, reset) {
      model = next;
      if (reset) status.textContent = '';
      refreshRecords(reset ? '' : saved.value);
      refreshFindings();
    },
    evidence(result) { evidence = result; if (model) refreshFindings(); },
  };
}

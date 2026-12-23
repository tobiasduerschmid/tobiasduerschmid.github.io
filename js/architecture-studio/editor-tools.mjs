import { fixButton, showStudioError } from './assistant-diagnostics.mjs';
import { evaluateStyleClaim, parseDesignDsl, printDesignDsl, styleProfiles } from './analysis.mjs';
import { mountDefinitionInspector } from './editor-inspector.mjs';
import { mountTacticExperiment, mountScalabilitySweep } from './editor-experiments.mjs';
import { renderTacticCatalog } from './editor-tactic-catalog.mjs';
import { propertyLocation, tacticCategoryFor, tacticRequestFor, tacticsFor } from './tactic-catalog.mjs';
import { styleQualities, styleRequirements, suggestStyleRoles, suggestsRoles } from './style-guidance.mjs';

function selected(control) {
  return Array.from(control.selectedOptions, option => option.value);
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function mountModelSource(root, host) {
  const form = root.querySelector('[data-studio-json-form]');
  const source = form.querySelector('[data-studio-json-source]');
  const status = form.querySelector('[data-studio-json-status]');
  let loadedText;

  function reload() {
    loadedText = printDesignDsl(host.getModel());
    source.value = loadedText;
    source.removeAttribute('aria-invalid');
    status.textContent = '';
  }

  form.querySelector('[data-studio-json-reload]').addEventListener('click', reload);
  source.addEventListener('input', () => {
    source.removeAttribute('aria-invalid');
    status.textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      if (printDesignDsl(host.getModel()) !== loadedText) {
        showStudioError(status, 'The design changed. Copy your edits, then reload the current model before applying them.');
        return;
      }
      const model = parseDesignDsl(source.value);
      if (host.replaceModel(model, 'DSL model applied.', { replaceLayout: true })) {
        reload();
        status.textContent = 'DSL model applied.';
      }
    } catch (error) {
      source.setAttribute('aria-invalid', 'true');
      showStudioError(status, error.message);
    }
  });

  const hasUnappliedSource = () => loadedText !== undefined && source.value !== loadedText;
  return {
    hasUnappliedSource,
    refresh(reset = false) {
      if (!reset && hasUnappliedSource()) status.textContent = 'The workspace model changed while this draft was open. Reload it to start from the current design.';
      else reload();
    },
  };
}

function mountStyleClaims(root, host, openDefinition) {
  const form = root.querySelector('[data-studio-style-form]');
  const name = form.querySelector('[data-studio-style-id]');
  const saved = form.querySelector('[data-studio-style-saved]');
  const profile = form.querySelector('[data-studio-style-profile]');
  const context = form.querySelector('[data-studio-style-context]');
  const membership = form.querySelector('[data-studio-style-membership]');
  const explicit = form.querySelector('[data-studio-style-explicit]');
  const boundary = form.querySelector('[data-studio-style-boundary]');
  const scope = form.querySelector('[data-studio-style-scope]');
  const roles = form.querySelector('[data-studio-style-roles]');
  const status = form.querySelector('[data-studio-style-status]');
  const results = form.querySelector('[data-studio-style-results]');
  const remove = form.querySelector('[data-studio-style-remove]');
  const showCode = form.querySelector('[data-studio-style-code]');
  const requirements = form.querySelector('[data-studio-style-requirements]');
  const qualities = form.querySelector('[data-studio-style-qualities]');
  const suggest = form.querySelector('[data-studio-style-suggest]');
  const suggestHelp = form.querySelector('[data-studio-style-suggest-help]');
  let model;
  let inspection;
  let claims = [];
  // The profiles offered: every one, or those an embedding page's mission shows (host.offersStyle).
  const offeredProfiles = () => Object.entries(styleProfiles).filter(([id]) => host.offersStyle?.(id) ?? true);
  profile.replaceChildren(...offeredProfiles().map(([id, definition]) => new Option(definition.label, id)));
  form.querySelector('[data-studio-style-inspect]').addEventListener('click', () => openDefinition(`style:${profile.value}`));

  function contextDefinition() {
    if (!context.value) return model;
    const occurrence = inspection.occurrences.find(item => item.id === context.value);
    return model.assemblyLibrary?.find(item => item.id === occurrence?.definition) ?? model;
  }

  function instanceChoices(control, values = [], includeChannels = false) {
    const wanted = new Set(values);
    const owner = contextDefinition();
    const members = new Set([...owner.instances, ...owner.assemblies ?? []].map(member => member.id));
    for (const source of Object.values(inspection.assemblySourceMap.instances)) {
      if (source.generated && source.scope.join('/') === context.value) members.add(source.localId);
    }
    if (includeChannels) {
      for (const connector of inspection.namedConnectors) {
        if (connector.scope.join('/') === context.value) members.add(connector.id);
      }
    }
    control.replaceChildren(...Array.from(members, id => new Option(id, id, false, wanted.has(id))));
  }

  function scopeChoices(values) {
    instanceChoices(scope, values, true);
  }

  function refreshMembership() {
    explicit.hidden = membership.value !== 'explicit';
  }

  /** What the chosen profile requires and, where the course source states them, its quality tradeoffs. */
  function describeProfile(current) {
    form.querySelector('[data-studio-style-description]').textContent = current.description;
    requirements.replaceChildren(...styleRequirements(current).map(sentence => element('li', sentence)));
    const tradeoff = styleQualities[profile.value];
    qualities.hidden = !tradeoff;
    if (tradeoff) {
      const source = element('cite', tradeoff.source);
      qualities.replaceChildren(element('strong', 'Promotes:'), ` ${tradeoff.promotes} `,
        element('strong', 'Costs:'), ` ${tradeoff.costs} `, source);
    }
    suggest.disabled = !suggestsRoles(profile.value);
    suggestHelp.textContent = suggest.disabled
      ? `The roles of ${current.label} do not follow from the connections alone, so choose them below.`
      : 'Suggest roles reads the roles off the connections in this context. Check the result before you save it.';
  }

  /** The chosen context's members and connections, over the model's types, as suggestStyleRoles reads them. */
  function contextScope() {
    const owner = contextDefinition();
    return { ...model, instances: owner.instances, assemblies: owner.assemblies ?? [], connections: owner.connections,
      connectorInstances: owner.connectorInstances ?? [] };
  }

  function suggestRoles() {
    const suggestion = suggestStyleRoles(contextScope(), profile.value);
    for (const control of roles.querySelectorAll('select')) {
      const chosen = new Set(suggestion[control.dataset.studioStyleRole] ?? []);
      for (const option of control.options) option.selected = chosen.has(option.value);
    }
    const assigned = Object.entries(suggestion).filter(([, ids]) => ids.length).map(([role, ids]) => `${role} ${ids.join(', ')}`);
    status.textContent = assigned.length
      ? `Roles suggested from the connections: ${assigned.join('; ')}. Check style to see whether the design conforms.`
      : `No part of this context takes the roles of ${styleProfiles[profile.value].label}.`;
    results.replaceChildren();
  }

  function buildRoles(bindings = {}) {
    roles.replaceChildren();
    const current = styleProfiles[profile.value];
    describeProfile(current);
    for (const [role, definition] of Object.entries(current.roles)) {
      const control = element('select');
      control.id = `architecture-studio-style-role-${role}`;
      control.multiple = true;
      control.size = 4;
      control.dataset.studioStyleRole = role;
      instanceChoices(control, bindings[role], definition.connectorMember || (profile.value === 'publish-subscribe' && role === 'channel'));
      const label = element('label', `${role[0].toUpperCase()}${role.slice(1)} role`);
      label.htmlFor = control.id;
      const cell = element('div');
      cell.className = 'studio-field';
      cell.append(label, control);
      if (definition.minimum) {
        const note = element('span', `Choose at least ${definition.minimum}.`);
        note.id = `architecture-studio-role-help-${role}`;
        note.className = 'studio-help';
        control.setAttribute('aria-describedby', note.id);
        cell.append(note);
      }
      roles.append(cell);
    }
  }

  /** The saved claim's Code button: its roles, base classes and rules in the Code view. */
  function offerCode(claim) {
    showCode.hidden = !claim;
    if (claim) showCode.setAttribute('aria-label', `Show style claim ${claim.id} as code`);
  }
  showCode.addEventListener('click', () => {
    if (saved.value) host.showCode({ kind: 'style-claim', id: saved.value });
  });

  function useClaim(claim) {
    let newName = 'style-1';
    for (let suffix = 2; claims.some(item => item.id === newName); suffix += 1) newName = `style-${suffix}`;
    name.value = claim?.id ?? newName;
    if (claim && Object.hasOwn(styleProfiles, claim.profile)) profile.value = claim.profile;
    context.value = claim?.inAssembly ?? '';
    if (!context.value && claim?.inAssembly) context.value = '';
    membership.value = claim?.scope === undefined ? 'roles' : 'explicit';
    boundary.value = claim?.scope?.boundary ?? 'open';
    scopeChoices(Array.isArray(claim?.scope) ? claim.scope : claim?.scope?.instances);
    refreshMembership();
    buildRoles(claim?.roles);
    remove.disabled = !claim;
    offerCode(claim);
    status.textContent = '';
    results.replaceChildren();
  }

  function readClaim() {
    const previous = claims.find(claim => claim.id === saved.value);
    const assigned = Object.fromEntries(Array.from(roles.querySelectorAll('select'), control => [control.dataset.studioStyleRole, selected(control)]));
    const styleScope = Array.isArray(previous?.scope) && boundary.value === 'open'
      ? selected(scope) : { instances: selected(scope), boundary: boundary.value };
    const version = previous?.profile === profile.value ? previous.version : styleProfiles[profile.value].version;
    return {
      id: name.value.trim(), profile: profile.value, roles: assigned,
      ...(version !== undefined && { version }),
      ...(membership.value === 'explicit' && { scope: styleScope }),
      ...(context.value && { inAssembly: context.value }),
    };
  }

  function diagnosisDefinition(diagnosis, claim) {
    const connector = diagnosis.connectorId;
    const actor = diagnosis.instanceId;
    const scope = claim.inAssembly ?? '';
    if (connector || actor) {
      const channel = inspection.namedConnectors.find(item => item.scope.join('/') === scope && item.id === (connector ?? actor));
      if (channel) return `connector-instance:${channel.reference}`;
      const type = connector ? 'connections' : 'instances';
      const match = Object.entries(inspection.assemblySourceMap[type]).find(([, origin]) =>
        origin.scope.join('/') === scope && origin.localId === (connector ?? actor));
      if (match) return `${connector ? 'connection' : 'instance'}:${match[0]}`;
      const occurrence = [scope, actor].filter(Boolean).join('/');
      if (actor && inspection.occurrences.some(item => item.id === occurrence)) return `assembly:${occurrence}`;
    }
    return scope ? `assembly:${scope}` : `style:${claim.profile}`;
  }

  /** Where the element a violation names is drawn, so its type can be changed in place; null for a tactic's copy. */
  function architectureLocation(diagnosis, claim) {
    const id = diagnosis.connectorId ?? diagnosis.instanceId;
    const definition = claim.inAssembly && inspection.occurrences.find(item => item.id === claim.inAssembly)?.definition;
    const scope = definition ? model.assemblyLibrary?.find(item => item.id === definition) : model;
    if (!id || !scope) return null;
    const view = definition ? { kind: 'topology', assembly: definition } : { kind: 'topology' };
    const drawn = [['connections', 'edge', 'connection'], ['connectorInstances', 'node', 'connector-instance'],
      ['instances', 'node', 'instance'], ['assemblies', 'node', 'assembly']]
      .find(([records]) => scope[records]?.some(record => record.id === id));
    return drawn && { view, kind: drawn[1], id: `${drawn[2]}:${id}` };
  }

  function check(claim) {
    const diagnostics = evaluateStyleClaim(model, claim);
    status.textContent = diagnostics.length ? `${diagnostics.length} style ${diagnostics.length === 1 ? 'violation' : 'violations'}.` : 'No style violations.';
    const list = element('ul');
    for (const [index, diagnosis] of diagnostics.entries()) {
      const message = element('span', diagnosis.message);
      message.id = `architecture-studio-style-violation-${index}`;
      const item = element('li');
      const id = diagnosisDefinition(diagnosis, claim);
      const label = diagnosis.connectorId ?? diagnosis.instanceId ?? 'style profile';
      const inspect = element('button', `Inspect ${label}`);
      inspect.type = 'button';
      inspect.addEventListener('click', () => openDefinition(id));
      item.append(message, ' ', inspect, ' ', fixButton(diagnosis.message));
      const location = architectureLocation(diagnosis, claim);
      if (location) {
        const show = element('button', 'Show in Architecture');
        show.type = 'button';
        show.setAttribute('aria-describedby', message.id);
        show.addEventListener('click', () => host.showDiagramLocation(location));
        item.append(' ', show);
      }
      list.append(item);
    }
    results.replaceChildren(...(diagnostics.length ? [list] : []));
  }

  profile.addEventListener('change', () => {
    scopeChoices(selected(scope));
    buildRoles();
  });
  membership.addEventListener('change', refreshMembership);
  suggest.addEventListener('click', suggestRoles);
  context.addEventListener('change', () => {
    scopeChoices();
    buildRoles();
    status.textContent = '';
    results.replaceChildren();
  });
  saved.addEventListener('change', () => useClaim(claims.find(claim => claim.id === saved.value)));
  form.addEventListener('submit', event => {
    event.preventDefault();
    check(readClaim());
  });
  form.querySelector('[data-studio-style-save]').addEventListener('click', () => {
    if (!form.reportValidity()) return;
    const claim = readClaim();
    if (!claim.id) {
      showStudioError(status, 'Enter a name for the style claim.');
      name.focus();
      return;
    }
    if (claim.id !== saved.value && claims.some(item => item.id === claim.id)) {
      showStudioError(status, 'Choose a different name or select the saved claim to edit.');
      name.focus();
      return;
    }
    const next = saved.value ? claims.map(item => item.id === saved.value ? claim : item) : [...claims, claim];
    if (host.replaceModel({ ...host.getModel(), styleClaims: next }, 'Style claim saved.')) {
      saved.value = claim.id;
      useClaim(claim);
      check(claim);
    }
  });
  remove.addEventListener('click', () => {
    if (!saved.value) return;
    const next = claims.filter(claim => claim.id !== saved.value);
    if (host.replaceModel({ ...host.getModel(), styleClaims: next }, 'Style claim removed.')) {
      status.textContent = 'Style claim removed.';
      saved.focus();
    }
  });

  function refresh(expanded, authored) {
    model = authored;
    inspection = expanded;
    claims = authored.styleClaims ?? [];
    const chosen = profile.value;
    profile.replaceChildren(...offeredProfiles().map(([id, definition]) => new Option(definition.label, id)));
    if ([...profile.options].some(option => option.value === chosen)) profile.value = chosen;
    context.replaceChildren(new Option('Top-level design', ''), ...inspection.occurrences.map(item =>
      new Option(`${item.id} · ${item.label ?? item.definition}`, item.id)));
    const previous = saved.value;
    saved.replaceChildren(new Option('New style claim', ''), ...claims.map(claim => new Option(claim.id, claim.id)));
    saved.value = claims.some(claim => claim.id === previous) ? previous : '';
    useClaim(claims.find(claim => claim.id === saved.value));
  }

  /** Show the design's declared style, its first top-level claim, checked; or a new claim when none is declared. */
  function showDeclared() {
    const claim = claims.find(item => item.inAssembly === undefined);
    saved.value = claim?.id ?? '';
    useClaim(claim);
    if (claim) check(claim);
  }

  return { refresh, showDeclared };
}

export function mountStudioTools(root, host) {
  const inspector = mountDefinitionInspector(root, host);
  const openDefinition = id => {
    if (!inspector.open(id)) host.report('That definition is unavailable in the current model.');
  };
  const modelSource = mountModelSource(root, host);
  const styleClaims = mountStyleClaims(root, host, openDefinition);
  const tactics = mountTacticExperiment(root, host, openDefinition);
  const tacticStatus = root.querySelector('[data-studio-tactic-status]');

  // The recorded tactic the student last chose from an element or a finding; the catalog opens on its category.
  let chosenTactic;

  /** Open the tactic form prefilled for a recorded tactic on `item`, a component or a blocking call. */
  function useTactic(tactic, item) {
    chosenTactic = tactic;
    host.openView('design');
    tactics.prefill(tacticRequestFor(tactic, item, host.getInspection()));
  }

  const catalog = root.querySelector('[data-studio-tactic-catalog]');
  const catalogEntries = renderTacticCatalog(root.querySelector('[data-studio-tactic-catalog-entries]'), {
    use({ studio }) {
      const selected = host.selection();
      const offered = selected && tacticsFor(selected.item, selected.view, host.getModel()).some(offer => offer.tactic === studio.tactic);
      if (offered) tactics.prefill(tacticRequestFor(studio.tactic, selected.item, host.getInspection()));
      else tactics.start(studio.tactic);
    },
    locate({ studio }) {
      const location = propertyLocation(studio, host.selection(), host.getModel());
      if (location.reason) tacticStatus.textContent = location.reason;
      else host.openProperty(location.target, { field: location.field });
    },
    watch: method => host.addWatchdog(method),
    offersTactic: host.offersTactic,
  });
  catalog.addEventListener('toggle', () => {
    if (!catalog.open) return;
    catalogEntries.openCategory(tacticCategoryFor({ tactic: chosenTactic, selection: host.selection(), model: host.getModel() }));
    chosenTactic = undefined;
  });
  const sweep = mountScalabilitySweep(root, host);
  let lastModel;

  function refresh(reset = false) {
    const model = host.getModel();
    if (!reset && model === lastModel) return;
    const inspection = host.getInspection();
    lastModel = model;
    inspector.refresh(inspection);
    modelSource.refresh(reset);
    styleClaims.refresh(inspection, model);
    tactics.refresh(inspection);
    sweep.refresh(model);
  }

  function refreshLayout() {
    lastModel = host.getModel();
    modelSource.refresh();
  }

  return {
    hasUnappliedSource: modelSource.hasUnappliedSource,
    refresh, refreshLayout, openDefinition, useTactic,
    showEvidence(kind, evidence) {
      if (kind === 'sweep') sweep.showResult(evidence);
      if (kind === 'tactic') tactics.showResult(evidence);
    },
    /** Open Styles and tactics on the design's declared style, as the Architecture toolbar's Style control does. */
    openStyles() {
      host.openView('design', { focus: true });
      styleClaims.showDeclared();
    },
    /** Open a saved tactic application for editing in the tactic form. */
    editTactic(applicationId) {
      host.openView('design');
      if (!tactics.edit(applicationId)) host.report('That tactic is no longer in this design.');
    },
  };
}

const groupLabels = {
  assembly: 'Assembly instances', 'assembly-definition': 'Assemblies', component: 'Component types', instance: 'Instances', connection: 'Connections',
  protocol: 'Connector protocols', routing: 'Routing policies', style: 'Style profiles', tactic: 'Tactics',
  'connector-type': 'Named connector types', 'connector-instance': 'Named connector instances',
  attachment: 'Connector attachments', 'connector-operation': 'Connector protocol operations',
  'network-link': 'Device network links',
  'tactic-application': 'Applied tactics', workload: 'Workloads',
};

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, action) {
  const node = element('button', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function mountDefinitionInspector(root, host) {
  const selection = root.querySelector('[data-studio-definition-select]');
  const card = root.querySelector('[data-studio-definition-card]');
  let nodes = new Map();
  let roots = [];
  let current;
  let history = [];

  function populate() {
    const groups = new Map();
    const keys = current && !roots.includes(current) ? [...roots, current] : roots;
    for (const id of keys) {
      const entry = nodes.get(id);
      if (!entry) continue;
      if (!groups.has(entry.kind)) {
        const group = element('optgroup');
        group.label = groupLabels[entry.kind] ?? 'Current definition';
        groups.set(entry.kind, group);
      }
      groups.get(entry.kind).append(new Option(entry.title, entry.id));
    }
    selection.replaceChildren(...groups.values());
    selection.value = current ?? '';
  }

  function draw(focus = false) {
    populate();
    const currentNode = nodes.get(current);
    if (!currentNode) {
      card.replaceChildren(element('p', 'Choose a definition to inspect.'));
      return;
    }
    const title = element('h3', currentNode.title);
    title.tabIndex = -1;
    title.dataset.studioDefinitionTitle = '';
    const actions = element('div');
    actions.className = 'studio-actions';
    if (history.length) actions.append(button('Back to definition', () => {
      current = history.pop();
      draw(true);
    }));
    for (const id of currentNode.children) {
      const child = nodes.get(id);
      if (child) actions.append(button(child.title, () => choose(id, true)));
    }
    const data = element('pre', JSON.stringify(currentNode.data, null, 2));
    data.className = 'studio-definition-data';
    data.tabIndex = 0;
    data.setAttribute('role', 'region');
    data.setAttribute('aria-label', 'Definition data');
    card.replaceChildren(title, actions, data);
    if (focus) title.focus();
  }

  function choose(id, focus = false) {
    if (!nodes.has(id)) return false;
    if (current && current !== id) history.push(current);
    current = id;
    draw(focus);
    return true;
  }

  selection.addEventListener('change', () => {
    history = [];
    current = selection.value;
    draw();
  });

  return {
    refresh(inspection) {
      nodes = new Map(inspection.nodes.map(node => [node.id, node]));
      roots = inspection.roots;
      current = nodes.has(current) ? current : (roots.find(id => id.startsWith('assembly:')) ?? roots[0]);
      history = history.filter(id => nodes.has(id));
      draw();
    },
    open(id) {
      if (!nodes.has(id)) return false;
      host.openView('definitions');
      return choose(id, true);
    },
  };
}

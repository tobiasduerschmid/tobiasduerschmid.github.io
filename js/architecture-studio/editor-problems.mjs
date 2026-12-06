import { fixButton } from './assistant-diagnostics.mjs';

/** Keep diagnostics adjacent to Run and link the affected drawing controls to their explanation. */
export function mountStudioProblems(container, navigate) {
  const document = container.ownerDocument;
  let signature;

  function row(problem) {
    const section = document.createElement('div');
    section.className = 'studio-problem';
    const primary = problem.actions[0];
    const message = document.createElement(primary ? 'button' : 'p');
    if (problem.id) message.id = problem.id;
    if (primary) {
      message.type = 'button';
      message.className = 'studio-problem-message';
      message.addEventListener('click', () => navigate(primary.target));
    }
    if (problem.title) {
      const name = document.createElement('strong');
      name.textContent = problem.title;
      message.append(name, ' — ');
    }
    message.append(problem.message);
    section.append(message);
    const secondary = problem.actions.filter(action => action.label);
    const actions = document.createElement('div');
    actions.className = 'studio-problem-actions';
    for (const action of secondary) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.setAttribute('aria-describedby', problem.id);
      button.addEventListener('click', () => navigate(action.target));
      actions.append(button);
    }
    const help = fixButton(message.textContent, primary?.target);
    if (problem.id) help.setAttribute('aria-describedby', problem.id);
    actions.append(help);
    section.append(actions);
    return section;
  }

  return (problems, notice) => {
    const next = JSON.stringify([problems, notice]);
    if (next === signature) return;
    signature = next;
    const content = [];
    if (notice) content.push(row({
      id: 'architecture-studio-edit-notice', message: notice.message,
      actions: [...(notice.target ? [{ target: notice.target }] : []), ...(notice.actions ?? [])],
    }));
    if (problems.length) {
      content.push(row(problems[0]));
      if (problems.length > 1) {
        const other = document.createElement('details');
        const summary = document.createElement('summary');
        const count = problems.length - 1;
        summary.textContent = `Show ${count} more ${count === 1 ? 'problem' : 'problems'}`;
        other.append(summary, ...problems.slice(1).map(row));
        content.push(other);
      }
    }
    container.replaceChildren(...content);
  };
}

/** Turn the same preflight problems into a compact list of repairs before Run. */
export function mountStudioReadiness(root, navigate) {
  const label = root.querySelector('[data-studio-readiness-label]');
  const compact = root.querySelector('[data-studio-readiness-compact]');
  const body = root.querySelector('[data-studio-readiness-body]');
  const document = root.ownerDocument;
  return (problems, needsComponent) => {
    const repairs = problems.map(problem => ({
      text: problem.title ? `${problem.title} — ${problem.message}` : problem.message,
      target: problem.actions[0]?.target,
    }));
    if (needsComponent) repairs.unshift({ text: 'Place a component', target: { view: { kind: 'topology' }, tool: 'component' } });
    label.textContent = repairs.length ? 'Run readiness' : 'Ready to run';
    compact.textContent = repairs.length ? 'Check run' : 'Ready';
    if (!repairs.length) {
      const message = document.createElement('p');
      message.textContent = 'The current design has the inputs required to run.';
      body.replaceChildren(message);
      return;
    }
    const list = document.createElement('ul');
    for (const { text, target } of repairs) {
      const item = document.createElement('li');
      if (target) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.addEventListener('click', () => navigate(target));
        item.append(button);
      } else item.textContent = text;
      item.append(' ', fixButton(text, target));
      list.append(item);
    }
    body.replaceChildren(list);
  };
}

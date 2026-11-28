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
    if (secondary.length) {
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
      section.append(actions);
    }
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

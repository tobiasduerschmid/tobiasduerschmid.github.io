/** Keep diagnostics adjacent to Run and link the affected drawing controls to their explanation. */
export function mountStudioProblems(container, navigate) {
  const document = container.ownerDocument;
  let signature;

  function row(problem) {
    const section = document.createElement('div');
    section.className = 'studio-problem';
    const paragraph = document.createElement('p');
    paragraph.id = problem.id;
    if (problem.title) {
      const name = document.createElement('strong');
      name.textContent = problem.title;
      paragraph.append(name, ' — ');
    }
    paragraph.append(problem.message);
    section.append(paragraph);
    if (problem.actions.length) {
      const actions = document.createElement('div');
      actions.className = 'studio-problem-actions';
      for (const action of problem.actions) {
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

  return (problems, notice = '') => {
    const next = JSON.stringify([problems, notice]);
    if (next === signature) return;
    signature = next;
    const content = [];
    if (notice) content.push(notice);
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

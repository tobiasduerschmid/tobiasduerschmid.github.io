import { printArchitectureDsl } from './studio-dsl.mjs';

// Capture navigation separately from the chosen conversation. Read only the
// committed model and visible reports, never unrelated inputs or chat drafts.
export function selectedStudioView(place, panel, diagram, requirements) {
  if (!place) return;
  const { view, label } = place;
  if (panel.dataset.studioPanel === 'diagram') {
    return { view, label, ...diagram.assistantView() };
  }
  const selected = {};
  for (const control of panel.querySelectorAll('select[data-studio-focus$="-picker"], select[id]')) {
    if (!control.getClientRects().length || !control.value) continue;
    const name = control.labels?.[0]?.innerText.trim() || control.dataset.studioFocus || control.id;
    selected[name] = [...control.selectedOptions].map(option => option.value);
  }
  const selection = view === 'requirements' ? requirements.selection() : Object.keys(selected).length ? selected : null;
  const report = ['results', 'scalability', 'comparison', 'definitions'].includes(view) ? panel.innerText : undefined;
  return { view, label, selection, report };
}

/** Pin the whole selected projection when the portable System is too large.
 * The projection can use different declaration names, so edits still target the System. */
export function viewEvidence(current, design, { complete, source, hasRequirements }) {
  if (!current) return;
  const { view, projection } = current;
  if (complete) return { ...current };
  if (projection) {
    return { ...current, viewDsl: printArchitectureDsl(design, projection),
      ...(view === 'availability' && { hosts: design.hosts, types: design.types }) };
  }
  switch (view) {
    case 'components': return { ...current, types: design.types };
    case 'connections': return { ...current, connections: design.connections, connectorTypes: design.connectorTypes };
    case 'workload': case 'deployment': return { ...current, viewDsl: printArchitectureDsl(design, { kind: view }) };
    case 'requirements': return hasRequirements ? { ...current } : { ...current,
      requirements: design.review?.requirements ?? [], scenarios: design.review?.scenarios ?? [] };
    case 'review': return { ...current, review: design.review ?? {} };
    case 'design': return { ...current, styleClaims: design.styleClaims, tactics: design.tacticApplications };
    case 'json': return { ...current, viewDsl: source };
    default: return current;
  }
}

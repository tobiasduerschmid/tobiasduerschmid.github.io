// The parts of Architecture Studio that Stargazer brings back one by one: how the handbook names each part, and, for
// the Studio's mission mode (docs/architecture-studio.md, "A mission"), what the part adds to what the Studio shows
// (`show`) and the tour target that points at it (`highlight`), written in this one table only. A part whose `studio`
// is null cannot be shown on its own yet; an exercise that may reveal one keeps the whole Studio
// (studio-console.mjs studioMission).
export const consoleParts = Object.freeze([
  { id: 'deployment-view', label: 'The Deployment view', studio: { show: { views: ['deployment-diagram'] }, highlight: { view: 'deployment' } } },
  { id: 'properties-host', label: 'Properties: Assigned host', studio: { show: { properties: true }, highlight: { field: 'Assigned host' } } },
  // The spare is a row that the tactic adds in the primary's box; changing its host needs Properties.
  { id: 'warm-spare-row', label: 'The warm spare’s row', studio: { show: { properties: true }, highlight: { component: 'primary' } } },
  { id: 'run', label: 'Run simulation', studio: { show: { run: true }, highlight: { control: 'Run simulation' } } },
  { id: 'result-card', label: 'The result card', studio: { show: { views: ['results'], results: ['outcomes'] }, highlight: { control: 'Run simulation' } } },
  { id: 'architecture-view', label: 'The Architecture view', studio: { show: { views: ['topology'] }, highlight: { view: 'architecture' } } },
  { id: 'connection-type', label: 'A connection’s type', studio: null },
  { id: 'style-check', label: 'The style check', studio: null },
  { id: 'tactic-apply', label: 'Applying a tactic, with preview and compare', studio: null },
  { id: 'host-scheduling', label: 'A host’s scheduling', studio: null },
  { id: 'where-time-goes', label: 'Where the time goes', studio: null },
  { id: 'execution-sequences', label: 'Execution sequences', studio: null },
  { id: 'module-check', label: 'The module rules check', studio: null },
  { id: 'publish-subscribe', label: 'Publish–subscribe connections', studio: null },
  { id: 'requirements-view', label: 'The Requirements view', studio: null },
  { id: 'compare-versions', label: 'Compare versions', studio: null },
  { id: 'change-count', label: 'The change count', studio: null },
  { id: 'connection-properties', label: 'A connection’s properties', studio: null },
  { id: 'queue-depth', label: 'Queue depth over time', studio: null },
].map(Object.freeze));

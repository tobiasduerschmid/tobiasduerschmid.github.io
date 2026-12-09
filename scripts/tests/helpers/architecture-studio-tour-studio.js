// The Studio functions a tour script's rules need (`tour-spec.mjs` takes them injected): the same object the tour page
// hands the player, built from the real modules in tour-host.mjs.

async function tourStudio() {
  return (await import('../../../js/architecture-studio/tour-host.mjs')).tourStudio;
}

/**
 * `scene → context` for reading `expect` entries and a turn's checks on a scene (tour-turns.mjs expectContext), with
 * the real engine: results exist only where the scene has them (fresh, or compared).
 */
async function sceneContexts() {
  const { expectContext, sceneSource } = await import('../../../js/architecture-studio/tour-turns.mjs');
  const { analyzeArchitecture } = await import('../../../js/architecture-studio/analysis.mjs');
  const { scenarioChecks } = await import('../../../js/architecture-studio/scenario-checks.mjs');
  const { comparisonModel } = await import('../../../js/architecture-studio/version-comparison.mjs');
  const engine = { analyze: design => analyzeArchitecture(design), comparisonModel, scenarioChecks };
  return scene => expectContext(sceneSource(scene, engine));
}

module.exports = { sceneContexts, tourStudio };

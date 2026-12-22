// Counted evidence for the quality impact table, read from Architecture Studio's own checks so that a counted cell
// is computed, never written: the parts a change touches, the rules of the design's claimed styles it breaks, and
// the module rules (layers and allowed uses) of its Architecture review it breaks. Pure: designs in, plain data out.
import { designDifferences } from '../architecture-studio/design-differences.mjs';
import { assessArchitectureReview, evaluateStyleClaim } from '../architecture-studio/analysis.mjs';

const partName = ({ kind, id }) => (id === null ? kind : kind + ':' + id);

/**
 * What `after` changes against `before`, each part as `kind:id` (a setting such as the review as its kind alone).
 * Diagram positions are not differences.
 */
export function partsTouched(before, after) {
  const touched = { added: [], removed: [], changed: [] };
  for (const difference of designDifferences(before, after)) touched[difference.change].push(partName(difference));
  return touched;
}

/** Every rule of a style the design claims at its top level that the design breaks: `[{ claimId, ruleId, message }]`. */
export function styleViolations(design) {
  return (design.styleClaims ?? []).filter(claim => !claim.inAssembly).flatMap(claim => evaluateStyleClaim(design, claim)
    .map(({ claimId, ruleId, message }) => ({ claimId, ruleId, message })));
}

/** Every module rule of the design's Architecture review that it breaks: `[{ id, message }]`. */
export function moduleViolations(design) {
  return assessArchitectureReview(design).filter(finding => finding.section === 'modules')
    .map(({ id, message }) => ({ id, message }));
}

/** The checks a counted cell receives in its context. */
export const checks = Object.freeze({ partsTouched, styleViolations, moduleViolations });

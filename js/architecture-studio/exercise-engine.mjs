/**
 * The engine as the exercise rules use it. The rules take this adapter as `studio`, so each names what it needs of the
 * engine, and the page and the rules' tests use the same four operations.
 */
import { applyArchitectureDsl, elaborateArchitecture, parseDesignDsl, validateArchitecture } from './analysis.mjs';

export const exerciseEngine = Object.freeze({
  /** The design that a text in the Studio's syntax writes. Throws when the text is not a design. */
  parseDesign: parseDesignDsl,
  /** A copy of `design` with the workloads and the experiment of a `Workloads { … }` block. Throws when it does not apply. */
  applyWorkloads: (design, text) => applyArchitectureDsl(design, { kind: 'workload' }, text),
  /** The design as the simulator runs it, as `{ model }`: recorded tactics are in effect and replicas are present. */
  elaborate: elaborateArchitecture,
  /** What keeps `design` from running, as `{ path, message }` records; empty when it can run. */
  runFaults: design => validateArchitecture(design, { forRun: true }),
});

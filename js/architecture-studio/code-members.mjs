// The one way the code model makes a member: its id is its target's key, and it carries its origin and the elements
// it refers to. Shared by the class and the wiring parts of the code model, so every member has the same shape.
import { codeTargetKey } from './code-targets.mjs';

/** The origin of code that exists because the student wrote it into the design. */
export const authored = Object.freeze({ kind: 'authored' });

/**
 * @param {import('./code-model.mjs').Member['kind']} kind
 * @param {import('./code-targets.mjs').CodeTarget} target
 * @param {object} data Model facts only.
 * @param {import('./code-targets.mjs').CodeTarget[]} [refs]
 * @param {import('./code-model.mjs').Origin} [origin]
 * @returns {import('./code-model.mjs').Member}
 */
export function codeMember(kind, target, data, refs = [], origin = authored) {
  return { id: codeTargetKey(target), kind, target, origin, refs, data };
}

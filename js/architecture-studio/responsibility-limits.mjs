// What a component type may say about itself in the sense of Responsibility-Driven Design: a purpose, and obligations
// to know, do or decide. A leaf module, so that the model's validation, the text form and the Studio's forms read the
// same words and limits without importing one another. The simulation never reads a purpose or a responsibility.

/** The kinds of obligation, as the model and the text form spell them. */
export const responsibilityKinds = Object.freeze(['knows', 'does', 'decides']);

/** The longest purpose and responsibility text, in characters, and the most responsibilities a type has. */
export const responsibilityLimits = Object.freeze({ purpose: 200, text: 160, count: 12 });

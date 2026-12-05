// The languages a Code view can show, the naming table of a design in each, and the one entry point that prints a
// unit in any of them.
import { designNames } from './naming.mjs';
import { printPython, pythonLiteral, pythonReservedNames } from './python.mjs';
import { printTypeScript, typescriptLiteral, typescriptReservedNames } from './typescript.mjs';
import { javaLiteral, javaReservedNames, printJava } from './java.mjs';
import { cppLiteral, cppReservedNames, printCpp } from './cpp.mjs';

export { syntaxTokens } from './syntax.mjs';
export { codeFileName } from './naming.mjs';

/** The languages in the order the Code view offers them. */
export const codeLanguages = [
  { id: 'python', label: 'Python' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'java', label: 'Java' },
  { id: 'cpp', label: 'C++' },
];

const languages = {
  python: { print: printPython, reserved: pythonReservedNames, literal: pythonLiteral },
  typescript: { print: printTypeScript, reserved: typescriptReservedNames, literal: typescriptLiteral },
  java: { print: printJava, reserved: javaReservedNames, literal: javaLiteral },
  cpp: { print: printCpp, reserved: cppReservedNames, literal: cppLiteral },
};

function languageOf(language) {
  const entry = languages[language];
  if (!entry) throw new Error(`No code printer for the language ${language}.`);
  return entry;
}

/**
 * The naming table of a whole design in a language. Build it once per code model and language, and pass it to
 * every `printUnit` call, so that names stay distinct across units.
 * @param {string} language A language id of `codeLanguages`.
 * @param {{ units: import('../code-model.mjs').Unit[] }} codeModel
 */
export function codeNames(language, codeModel) {
  return designNames(language, codeModel, languageOf(language).reserved);
}

/**
 * Prints one code-model unit in a language, with a line map: one entry per line of `text`.
 * @param {string} language A language id of `codeLanguages`.
 * @param {import('../code-model.mjs').Unit} unit
 * @param {{ naming: ReturnType<typeof codeNames> }} options `naming` is `codeNames(language, codeModel)` of the design
 *   the unit belongs to; it names the design's classes and members, and the framework's classes as the design's code
 *   refers to them.
 * @returns {import('./line-writer.mjs').Printed}
 */
export function printUnit(language, unit, options) {
  return languageOf(language).print(unit, options);
}

/**
 * A value from the design document as a literal of the language, such as `True` or `"block"` in Python.
 * @param {string} language A language id of `codeLanguages`.
 * @param {unknown} value
 * @returns {string}
 */
export function codeLiteral(language, value) {
  return languageOf(language).literal(value);
}

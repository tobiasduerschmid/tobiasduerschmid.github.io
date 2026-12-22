import { inspectArchitecture } from '../architecture-studio/analysis.mjs';
import { buildCodeModel } from '../architecture-studio/code-model.mjs';
import { codeNames } from '../architecture-studio/code-printers/index.mjs';
import { printPythonProgram } from '../architecture-studio/code-printers/python-program.mjs';

// Kite's patch in an exercise's Guard step, shown as the change it makes to the Python program the Studio generates.
function pythonFiles(model) {
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  const { files } = printPythonProgram(code, codeNames('python', code), model, { bodies: 'solution', inspection });
  return new Map(files.filter(file => file.typeId || file.path === 'system.py').map(file => [file.path, file.content]));
}

/** Diff the two Studio-generated programs. The tests exercise their models, never arbitrary student code. */
export async function pythonDiff(from, to) {
  const vendor = await import('../vendor/jsdiff/8.0.4/diff.min.js');
  const diff = globalThis.Diff ?? vendor.default;
  const before = pythonFiles(from);
  const after = pythonFiles(to);
  const parts = [];
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const oldText = before.get(path) ?? '';
    const newText = after.get(path) ?? '';
    if (oldText === newText) continue;
    const change = diff.createTwoFilesPatch('a/' + path, 'b/' + path, oldText, newText, undefined, undefined,
      { context: 2, timeout: 500, headerOptions: diff.FILE_HEADERS_ONLY });
    if (change === undefined) throw new Error('The change is too large to preview.');
    parts.push(change);
  }
  return parts.join('\n');
}

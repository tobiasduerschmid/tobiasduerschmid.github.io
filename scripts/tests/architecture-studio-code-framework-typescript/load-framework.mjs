// The TypeScript Studio framework as a running module: its source with the types stripped by esbuild (already a
// dependency of the repository), imported from memory, so no compiled file is written. Type checking is the job of
// `tsc` in scripts/check-architecture-studio-code-frameworks.mjs; this only runs the code.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

export const frameworkPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  '../../../js/architecture-studio/code-frameworks/typescript/studio-framework.ts');

/** TypeScript source as JavaScript, with class fields defined as TypeScript defines them for ES2022. */
export function stripTypes(source) {
  return esbuild.transformSync(source, { loader: 'ts', format: 'esm', target: 'es2022' }).code;
}

/** JavaScript module source as an importable URL. */
export const moduleUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;

/** The framework's exports. Each call evaluates the source anew, so callers get a module of their own. */
export function loadFramework() {
  return import(moduleUrl(stripTypes(fs.readFileSync(frameworkPath, 'utf8'))));
}

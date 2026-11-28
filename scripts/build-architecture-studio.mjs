import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const destination = new URL('js/architecture-studio/analysis.mjs', root);
const { outputFiles } = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['js/architecture-studio/analysis.ts'],
  bundle: true,
  banner: { js: '// Generated from analysis.ts by npm run build:architecture-studio.' },
  platform: 'neutral',
  format: 'esm',
  target: 'es2022',
  write: false,
});
const output = outputFiles[0].text;

if (process.argv.includes('--check')) {
  const saved = await readFile(destination, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  if (saved !== output) {
    process.exitCode = 1;
    console.error('Architecture Studio analysis bundle is out of date. Run npm run build:architecture-studio.');
  }
} else {
  await writeFile(destination, output);
}

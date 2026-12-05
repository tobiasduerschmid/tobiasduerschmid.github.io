const dsl = import('../../js/architecture-studio/studio-dsl.mjs');
const projects = import('../../js/architecture-studio/project-versions.mjs');

async function writeDesign(design) {
  return (await dsl).printDesignDsl(design);
}

async function readProject(text) {
  return (await projects).parseProject(text);
}

/** A project download includes the flag and other versions. Diagram assertions inspect its open design. */
async function readDesign(text) {
  return (await projects).openEntry(await readProject(text)).design;
}

async function file(value, name = 'design.arch') {
  const text = value.project ? (await projects).printProjectDsl(value) : await writeDesign(value);
  return { name, mimeType: 'text/plain', buffer: Buffer.from(text) };
}

module.exports = { file, readDesign, readProject, writeDesign };

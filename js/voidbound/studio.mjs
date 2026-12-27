import { printProjectDsl } from '../architecture-studio/project-versions.mjs';
import { downloadDsl } from '../architecture-studio/editor-download.mjs';

// A Studio version name holds letters, digits, spaces, hyphens, underscores and periods only.
const versionName = title => title.replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim();

/**
 * The ship log's "Download Studio project": one Studio version per finished exercise, named by the exercise, so the
 * student keeps every design with its Architecture review. `deployed` and `names` pair entries with their titles
 * in registry order, omitting unfinished exercises.
 */
export function projectDownload(deployed, names) {
  const view = document.querySelector('#project').content.cloneNode(true);
  view.querySelector('button').addEventListener('click', () => {
    const versions = deployed.map(({ design }, index) => ({ name: versionName(names[index]), design }));
    const project = { project: 1, open: versions.at(-1).name, versions };
    downloadDsl(printProjectDsl(project), 'wanderer.arch');
  });
  return view;
}

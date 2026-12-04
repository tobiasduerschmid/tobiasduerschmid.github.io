/** Writing a JSON download from the Studio. */

const slug = text => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The file name for a design titled `title`, with an optional `suffix` such as a version name. */
export function fileName(title, suffix = '') {
  return `${[slug(title) || 'architecture-design', slug(suffix)].filter(Boolean).join('-')}.json`;
}

/** Download `value` as indented JSON under `filename`. */
export function downloadJson(value, filename) {
  const file = new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

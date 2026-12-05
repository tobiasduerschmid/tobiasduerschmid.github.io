/* Generate a unified diff away from the editor. Each review selection owns its worker. */
importScripts('../vendor/jsdiff/8.0.4/diff.min.js');
self.onmessage = ({ data: { before, after } }) => {
  const names = ['a/design.arch', 'b/design.arch'];
  const patch = Diff.createTwoFilesPatch(...names, before, after, undefined, undefined, {
    context: 3, timeout: 1200, headerOptions: Diff.FILE_HEADERS_ONLY,
  });
  if (patch !== undefined) { self.postMessage(patch); return; }
  // Preserve every line even when Myers' search exceeds its budget on a large replacement.
  const lines = text => text ? text.replace(/\n$/, '').split('\n') : [];
  const oldLines = lines(before), newLines = lines(after);
  const range = count => (count ? '1' : '0') + ',' + count;
  const replacement = ['--- ' + names[0], '+++ ' + names[1], '@@ -' + range(oldLines.length) + ' +' + range(newLines.length) + ' @@'];
  for (const line of oldLines) replacement.push('-' + line);
  if (before && !before.endsWith('\n')) replacement.push('\\ No newline at end of file');
  for (const line of newLines) replacement.push('+' + line);
  if (after && !after.endsWith('\n')) replacement.push('\\ No newline at end of file');
  self.postMessage(replacement.join('\n') + '\n');
};

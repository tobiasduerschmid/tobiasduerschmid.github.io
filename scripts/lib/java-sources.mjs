// The Java Studio framework is one file for reading, but javac wants each public class in a file of its own name.
// `javaSourceFiles` cuts such a file into one compilation unit per top-level type: each keeps the file's package line
// and imports, the comments right above its type, and the type itself up to the closing brace at the margin.

const topLevelType = /^public\s+(?:(?:abstract|final|sealed|non-sealed|static)\s+)*(?:class|interface|record|enum)\s+([A-Za-z_]\w*)/;

/**
 * @param {string} source A Java file whose top-level types start at the margin and end with `}` at the margin.
 * @returns {{ name: string, text: string }[]} One `{Name}.java` text per top-level type.
 */
export function javaSourceFiles(source) {
  const lines = source.split('\n');
  const header = lines.filter(line => /^(package|import)\s/.test(line)).join('\n');
  const units = [];
  let pending = [];
  let open = null;
  for (const line of lines) {
    if (/^(package|import)\s/.test(line)) continue;
    const start = topLevelType.exec(line);
    if (!open && start) {
      open = { name: start[1], lines: [...pending, line] };
      pending = [];
      continue;
    }
    if (open) {
      open.lines.push(line);
      if (/^}/.test(line)) {
        units.push({ name: open.name, text: `${header}\n\n${open.lines.join('\n')}\n` });
        open = null;
      }
      continue;
    }
    // Comments and blank lines between types belong to the type that follows.
    pending = line.trim() === '' && !pending.length ? [] : [...pending, line];
  }
  if (open) throw new Error(`The type ${open.name} has no closing brace at the margin.`);
  return units;
}

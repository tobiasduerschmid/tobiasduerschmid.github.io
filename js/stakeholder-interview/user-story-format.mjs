const story = /^[ \t]*(as[ \t]+(?:as[ \t]+)?a(?:n|\(n\))?)(?=[ \t]+\S)[^\n]+?([ \t]+|\n[ \t]*)(i[ \t]+want[ \t]+to)(?=[ \t]+\S)[^\n]+?([ \t]+|\n[ \t]*)(so[ \t]+that)(?=[ \t]+\S)/dgim;
const block = /^(DIV|P|LI|UL|OL)$/;

function mapText(field) {
  const segments = [];
  let text = '';
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      segments.push({node, start:text.length, end:text.length + node.length});
      text += node.data;
    } else if (node.nodeName === 'BR') {
      text += '\n';
    } else {
      const separated = block.test(node.nodeName);
      if (separated && text && !text.endsWith('\n')) text += '\n';
      node.childNodes.forEach(visit);
      if (separated && !text.endsWith('\n')) text += '\n';
    }
  }
  field.childNodes.forEach(visit);
  return {text, segments};
}

function selectionOffsets(field) {
  const selection = window.getSelection();
  if (!selection || !field.contains(selection.anchorNode) || !field.contains(selection.focusNode)) return null;
  function offset(node, position) {
    const range = document.createRange();
    range.selectNodeContents(field);
    range.setEnd(node, position);
    return range.toString().length;
  }
  return [offset(selection.anchorNode, selection.anchorOffset), offset(selection.focusNode, selection.focusOffset)];
}

function restoreSelection(field, offsets) {
  if (!offsets) return;
  const { segments } = mapText(field);
  function point(offset) {
    for (const {node} of segments) {
      if (offset < node.length) return [node, offset];
      offset -= node.length;
    }
    const last = segments.at(-1)?.node;
    return last ? [last, last.length] : [field, 0];
  }
  window.getSelection().setBaseAndExtent(...point(offsets[0]), ...point(offsets[1]));
}

export function formatUserStories(field) {
  const {text, segments} = mapText(field);
  // Indexed captures map visible text back to the original nodes. Work from
  // right to left so every offset still refers to the original text prefix.
  const edits = [];
  for (const match of text.matchAll(story)) {
    for (const group of [1, 3, 5]) {
      const [start, end] = match.indices[group];
      for (const segment of segments) {
        if (segment.end <= start || segment.start >= end || segment.node.parentElement.closest('b,strong')) continue;
        edits.push({segment, start:Math.max(start, segment.start), end:Math.min(end, segment.end)});
      }
    }
    for (const group of [2, 4]) {
      if (match[group].includes('\n')) continue;
      const [start] = match.indices[group];
      const segment = segments.find(item => item.start <= start && start < item.end);
      if (segment) edits.push({segment, start, lineBreak:true});
    }
  }
  if (!edits.length) return;
  const offsets = selectionOffsets(field);
  edits.sort((a, b) => b.start - a.start);
  for (const {segment, start, end, lineBreak} of edits) {
    const {node} = segment;
    const localStart = start - segment.start;
    if (lineBreak) {
      node.replaceData(localStart, 1, '\n');
    } else {
      const phrase = node.splitText(localStart);
      phrase.splitText(end - start);
      const bold = document.createElement('strong');
      phrase.replaceWith(bold);
      bold.append(phrase);
    }
  }
  if (offsets) restoreSelection(field, offsets);
}

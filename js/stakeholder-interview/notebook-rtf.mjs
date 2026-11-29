const paragraph = '\\par\n';
const marks = {STRONG:'b', EM:'i', U:'ul', S:'strike'};

function escapeRtf(value) {
  return value.replace(/[\\{}\t\n\u0080-\uffff]/g, character => {
    if (character === '\n') return paragraph;
    if (character === '\t') return '\\tab ';
    const code = character.charCodeAt(0);
    if (code < 128) return '\\' + character;
    return '\\u' + (code > 32767 ? code - 65536 : code) + '?';
  });
}

function richDraft(html) {
  const content = document.createElement('template');
  content.innerHTML = html;
  let result = '';
  let pendingParagraph = false;
  function append(value) {
    if (pendingParagraph && result && !result.endsWith(paragraph)) result += paragraph;
    pendingParagraph = false;
    result += value;
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.data) append(escapeRtf(node.data));
    } else if (node.nodeName === 'BR') {
      append(paragraph);
    } else {
      const tag = node.nodeName;
      const mark = marks[tag];
      const block = ['DIV', 'P', 'LI', 'OL', 'UL'].includes(tag);
      if (block) pendingParagraph = true;
      if (tag === 'LI') {
        const list = node.parentElement;
        const number = Array.from(list.children).indexOf(node) + 1;
        append(list.tagName === 'OL' ? number + '. ' : '\\bullet\\tab ');
      }
      if (mark) append('{\\' + mark + ' ');
      node.childNodes.forEach(visit);
      if (mark) result += '}';
      if (block) pendingParagraph = true;
    }
  }
  content.content.childNodes.forEach(visit);
  return result;
}

export function notebookRtf(session) {
  const { before, after } = session.notebookSections();
  const sections = [...before.map(escapeRtf), richDraft(session.notesHtml), ...after.map(escapeRtf)];
  return '{\\rtf1\\ansi\\uc1\\deff0{\\fonttbl{\\f0 Arial;}}\\f0\\fs24\n' +
    sections.join(paragraph + paragraph) + '\n}';
}

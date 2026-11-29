export function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function button(label, onClick) {
  const node = element('button', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

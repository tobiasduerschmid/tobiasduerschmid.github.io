// The two DOM helpers the board's pure-loading modules share (console.mjs has the same, but loads the game's sound).

export function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function button(label, onClick, className) {
  const control = element('button', label, className);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

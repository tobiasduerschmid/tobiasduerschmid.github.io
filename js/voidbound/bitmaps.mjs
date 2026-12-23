// Pictures are decoded in a worker. On the page itself the largest would stop
// the film for a third of a second.
let worker, asked = 0;
const waiting = new Map();

// Without a worker the page has to do it. That is slower but looks the same.
function giveUp(event) {
  event.preventDefault();
  worker?.terminate();
  worker = null;
  for (const { file, options, resolve } of waiting.values()) resolve(createImageBitmap(file, ...options));
  waiting.clear();
}

function hire() {
  if (worker !== undefined || !window.Worker) return;
  try { worker = new Worker(new URL('./decode-worker.mjs', import.meta.url), { type:'module' }); }
  catch { worker = null; return; }
  worker.onerror = worker.onmessageerror = giveUp;
  worker.onmessage = ({ data:{ id, bitmap, error } }) => {
    const { resolve, reject } = waiting.get(id);
    waiting.delete(id);
    if (bitmap) resolve(bitmap);
    else reject(new Error(error));
  };
}

/** Like createImageBitmap, for the file of a picture. */
export function decodeBitmap(file, ...options) {
  hire();
  if (!worker) return createImageBitmap(file, ...options);
  return new Promise((resolve, reject) => {
    const id = asked++;
    waiting.set(id, { file, options, resolve, reject });
    worker.postMessage({ id, file, options });
  });
}

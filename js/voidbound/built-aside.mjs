/**
 * What a worker makes of MESSAGE, while the film goes on: `result`, once it is there. Browsers that block workers get what INSTEAD makes, in one step.
 * URL is that of a module worker, which answers with a single message.
 */
export function builtAside(url, message, instead) {
  let worker, result;
  const give = made => { worker?.terminate(); worker = undefined; result ??= made ?? instead(); };
  try {
    worker = new Worker(url, { type:'module' });
    worker.onmessage = ({ data }) => give(data); worker.onmessageerror = () => give(); worker.onerror = event => { event.preventDefault(); give(); };
    worker.postMessage(message);
  } catch { give(); }
  return { get result() { return result; }, cancel() { worker?.terminate(); worker = undefined; } };
}

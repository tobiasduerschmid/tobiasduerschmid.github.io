// Get a head start on the large files for just the next set. This path only
// moves compressed bytes, so even when no rendering time is spare it doesn't
// construct a scene, touch the graphics context or run a second animation.
import { fileRoot } from './file-root.mjs';
const heavy = {
  sophia:['glass-bench'],
  reef:['reef-city','reef-life'],
  descent:['deep-ceiling','deep-ice'],
  origin:['cosmos-web'],
  listen:['listeners-fan'],
  check:['glass-grown'],
  tide:['tide-ripples'],
  launch:['launch-cradle','vessel'],
  building:['suit','building-girder'],
};
const reserved = new Map(), requested = new Set();
const address = name => (fileRoot + 'models/')+name+'.bin';
const wanted = new Set(Object.values(heavy).flat().map(address));

/** The ordinary loader takes ownership, even if the request is still in flight.
 * A failed speculative fetch never poisons the real request. */
export async function fetchAsset(url) {
  if (wanted.has(url)) requested.add(url);
  const job = reserved.get(url);
  if (job) {
    reserved.delete(url);
    // A set opened early (for example after a seek) needn't wait for the
    // previous transfer to finish before claiming a queued file.
    const bytes = await job.start('auto');
    if (bytes) return new Response(bytes);
  }
  return fetch(url);
}

function reserve(url) {
  const controller = new AbortController(), {signal} = controller;
  let ready;
  async function transfer(priority) {
    if (signal.aborted) return;
    const response = await fetch(url,{priority,signal});
    if (response.ok) return response.blob();
  }
  function start(priority) {
    return ready ??= transfer(priority).catch(() => undefined);
  }
  return {url,controller,start};
}

export function modelStream() {
  let next, pending = [];
  function cancel() {
    for (const job of pending) if (reserved.get(job.url) === job) {
      reserved.delete(job.url);
      job.controller.abort();
    }
    pending = [];
    next = undefined;
  }
  function ahead(name) {
    if (name === next) return;
    cancel();
    next = name;
    if (globalThis.navigator?.connection?.saveData) return;
    let previous;
    for (const part of heavy[name] ?? []) {
      const url = address(part);
      if (requested.has(url) || reserved.has(url)) continue;
      // One low-priority transfer at a time leaves room for the soundtrack.
      const job = reserve(url);
      reserved.set(url,job);
      pending.push(job);
      previous = Promise.resolve(previous).then(() => job.start('low'));
    }
  }
  return {ahead,cancel};
}

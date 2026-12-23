// Files of the film over a slow or shaky connection. A request is given up when
// nothing arrives any more, never because it takes long, and is then repeated.
const silence = 25000;
const pauses = [500, 2000];

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function receive(url) {
  const controller = new AbortController();
  let timer;
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), silence);
  };
  heard();
  try {
    const reply = await fetch(url, { signal:controller.signal });
    if (!reply.ok) throw new Error(url+' answered '+reply.status);
    const parts = [];
    const reader = reply.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      heard();
      parts.push(part.value);
    }
    const type = reply.headers.get('content-type') ?? '';
    const kept = !/no-store/.test(reply.headers.get('cache-control') ?? '');
    return { file:new Blob(parts, { type }), kept };
  } finally {
    clearTimeout(timer);
  }
}

async function insist(url) {
  for (const pause of pauses) {
    try { return await receive(url); }
    catch { await wait(pause); }
  }
  return receive(url);
}

// An older server answers six requests at a time. Leave room for the voices,
// which are needed at their second, beside pictures that can come later.
let lanes = 4;
const queue = [];

/**
 * The whole file as a blob. It is asked for up to three times. An `urgent` one
 * does not wait for the pictures that are on their way.
 */
export async function fetchPatiently(url, urgent = false) {
  if (urgent) return (await insist(url)).file;
  if (lanes) lanes--;
  else await new Promise(resolve => queue.push(resolve));
  try { return (await insist(url)).file; }
  finally {
    if (queue.length) queue.shift()();
    else lanes++;
  }
}

/** Loads music or effects again when they fail. `wanted` says whether they should be playing then. */
export function retryTwice(audio, wanted) {
  const left = [...pauses];
  audio.addEventListener('error', () => {
    if (!left.length) return;
    setTimeout(() => {
      audio.load();
      if (wanted()) audio.play().catch(() => { /* The next error counts. */ });
    }, left.shift());
  });
}

const staticImport = /^\s*(?:import\s*|(?:import|export)\b[^;'"]*?\bfrom\s*)['"](\.{1,2}\/[^'"]+)['"]/gm;

// Browsers remember a module that failed to load, and with it everything that
// imports it, until the page is loaded anew. So bring all parts of the module
// into the browser's cache first, where a repeated request still helps.
async function warm(url, seen) {
  if (seen.has(url)) return;
  seen.add(url);
  const { file, kept } = await insist(url);
  // A server for development may forbid the cache. Then all this is in vain.
  if (!kept) return;
  const source = await file.text();
  await Promise.all([...source.matchAll(staticImport)].map(([,part]) => warm(new URL(part,url).href, seen)));
}

/** `import(url)` for a module with many parts. */
export async function importPatiently(url) {
  // The import itself reports what is missing for good.
  await warm(url, new Set()).catch(() => {});
  return import(url);
}

import { cast } from './crew-cast.mjs';
import { faces } from './crew-geometry.mjs';
import { retouch } from './portrait-retouch.mjs';

export const sheetOf = person => cast[person].sheet ?? 'crew';
// Whose portraits stand on a sheet, from left to right.
const shown = sheet => Object.keys(faces).filter(person => sheetOf(person) === sheet).sort((a, b) => faces[a].column-faces[b].column);

/** The portraits of a sheet as they were painted, retouched for large pictures: in a worker, or where that does not work on the page, piece by piece. */
export async function retouched(file, sheet, pause) {
  const names = shown(sheet);
  let worker;
  try {
    worker = new Worker(new URL('./portrait-retouch-worker.mjs', import.meta.url), { type:'module' });
    return await new Promise((resolve, reject) => {
      worker.onerror = worker.onmessageerror = event => { event.preventDefault(); reject(event); };
      worker.onmessage = ({ data }) => data.picture ? resolve(data.picture) : reject(data.error);
      worker.postMessage({ file, names });
    });
  } catch {
    const steps = retouch(await createImageBitmap(file), names);
    for (;;) {
      const { done, value } = steps.next();
      if (done) return value;
      await pause();
    }
  } finally {
    worker?.terminate();
  }
}

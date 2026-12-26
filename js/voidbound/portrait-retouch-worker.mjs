// Retouches a sheet of portraits beside the page, see film-faces.mjs. It takes a third of a second, and the film is running.
import { retouch } from './portrait-retouch.mjs';

self.onmessage = async ({ data:{ file, names } }) => {
  try {
    const steps = retouch(await createImageBitmap(file), names);
    let step;
    do step = steps.next(); while (!step.done);
    const picture = step.value.transferToImageBitmap();
    self.postMessage({ picture }, [picture]);
  } catch (error) {
    self.postMessage({ error:String(error) });
  }
};

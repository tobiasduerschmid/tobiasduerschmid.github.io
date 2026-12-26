import { packedTelescope } from './ship-telescope-shape.mjs';

// Builds the telescope beside the film.
self.onmessage = ({ data:fineness }) => { const packed = packedTelescope(fineness); self.postMessage(packed, [packed]); };

import { globePlates } from './broken-world.mjs';
import { formsPlate } from './cloud-forms.mjs';
import { paintedPlates } from './painted-plates.mjs';

/** The pictures that the view from the bridge needs beside the nebula. They fit a film of any size. */
export const orbitPictures = ['forms','crust','relief'];

export function orbitPlates(gl,compile,compact) {
  const plates=[formsPlate(gl,compile,compact),...globePlates(gl,compile,compact)];
  return paintedPlates(gl,null,()=>plates,compact ? 1e5 : 3e5,{ anySize:true });
}

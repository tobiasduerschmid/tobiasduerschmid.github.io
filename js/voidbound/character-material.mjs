import { characterMaterial as bind, detailMap } from '../face-engine/material.mjs';
import { features } from './feature-atlas.mjs';
export { features };
export const detailURL = new URL('../../assets/voidbound/skin-detail.webp',import.meta.url).href;
export const characterMaterial = (gl,compact)=>bind(gl,compact,detailURL,features);

// The film may request the same view on every frame until the shot is ready.
let fullMaps, smallMaps;
export function prepareCharacterMaps(compact=false) {
  if (compact) return smallMaps ??= Promise.all([detailMap(features.compactURL)]);
  return fullMaps ??= Promise.all([detailMap(features.url),detailMap(detailURL)]);
}

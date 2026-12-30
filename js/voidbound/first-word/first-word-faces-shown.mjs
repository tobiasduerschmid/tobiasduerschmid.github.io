// In Firefox a face is a picture of a graphics card that has to come back into the memory of the computer before a 2D canvas can take it: 12 milliseconds for each large face, in every picture. So there the canvas
// of the face itself stands in the film, right under the sheet of the people on which it would have been drawn, and the browser puts it together with everything else on the card.
// All other browsers take a face onto a sheet for nothing, and there everything stays as it is.
import { layout } from '../film-stage.mjs';
import { soften } from './first-word-faces-softened.mjs';

export const showsFaces = /firefox/i.test(globalThis.navigator?.userAgent ?? '');

// The light on the edge of a face is stronger than the face is solid there. Firefox blurs such an edge into a yellow rim, unless another filter has first cut the light to what is possible.
const honest = 'brightness(.999)';
// For each film the sheets that are out of focus in the picture that is being drawn.
const hazy = new WeakMap();
/** Whoever is drawn on SHEET is BLUR units out of focus, as in stage.focus, without the yellow rim. */
export function focusPeople(stage, sheet, blur, ...more) {
  stage.focus(sheet, blur, ...more);
  const room = stage.scenery?.parentElement;
  if (blur && room) (hazy.get(room) ?? hazy.set(room, new Set()).get(room)).add(sheet);
  if (!showsFaces || !blur) return;
  const { style } = stage.scenery.parentElement.querySelectorAll('.film-people')[sheet];
  if (!style.filter.startsWith(honest)) style.filter = `${honest} ${style.filter.replace(/ brightness\(1(\.0+)?\)$/, '')}`;
}

// For the canvas of each face the frame in which it stands, and for each film the frames that somebody needs in the picture that is being drawn.
const frames = new WeakMap(), needed = new WeakMap();
const styled = (element, styles) => { for (const name in styles) if (element.style[name] !== styles[name]) element.style[name] = styles[name]; };

function frameOf(face) {
  if (!frames.has(face)) {
    const frame = Object.assign(document.createElement('div'), { className:'film-face' });
    styled(frame, { position:'absolute', inset:'0', pointerEvents:'none' });
    styled(face, { position:'absolute', left:'0', top:'0', transformOrigin:'0 0' });
    frame.append(face);
    frames.set(face, frame);
  }
  return frames.get(face);
}
/**
 * Shows a FACE under the sheet WHICH of the people: at LEFT and TOP, as large as SIZE on the layout, of which the upper SHARE is seen, MIRRORED, and SEEN from 0 to 1. BLUR units out of focus. EDGE is
 * a canvas with the light on the edge of the face, as `edgeLight` makes it.
 */
export function showFace(stage, which, face, { left, top, size, share, mirrored = false, seen = 1, blur = 0, edge }) {
  if (blur) soften(face, share, blur*face.width/size);
  const room = stage.scenery.parentElement, sheets = room.querySelectorAll('.film-people'), frame = frameOf(face), fits = room.clientWidth/layout.width, scale = size*fits/face.width, fine = v => v.toFixed(3);
  if (frame.nextElementSibling !== sheets[which]) room.insertBefore(frame, sheets[which]);
  styled(face, {
    width:face.width+'px', height:face.height+'px',
    transform:mirrored ? `translate(${fine((left+size)*fits)}px,${fine(top*fits)}px) scale(${-scale},${scale})` : `translate(${fine(left*fits)}px,${fine(top*fits)}px) scale(${scale})`,
    clipPath:`inset(0 0 ${fine(100*(1-share))}% 0)`,
  });
  styled(frame, { visibility:'visible', opacity:String(seen), filter:'none' });
  if (edge && edge.parentElement !== frame) frame.append(edge);
  if (edge) styled(edge, { position:'absolute', left:`${fine(left*fits)}px`, top:`${fine(top*fits)}px`, width:`${fine(size*fits)}px`, height:`${fine(size*fits)}px` });
  for (const other of frame.querySelectorAll('.film-edge')) styled(other, { display:other === edge ? 'block' : 'none' });
  needs(room, frame);
}
let edgePen, edgeUsed = 0, edgeMade = 0;
/**
 * The light that spills over the edge of a face, on a canvas of its own for somebody who hardly moves. DRAW lays it on a pen as if the face stood at 0, 0 and were as large as SIZE. That needs pictures of two graphics cards in the
 * memory of the computer, so the canvas stays for LASTS milliseconds, or as long as
 * somebody asks for it in every picture.
 */
export function edgeLight(size, lasts, draw) {
  const now = performance.now(), wide = 480;
  if (edgePen && now-edgeUsed < 1000 && now-edgeMade < lasts) { edgeUsed = now; return edgePen.canvas; }
  edgeUsed = edgeMade = now;
  edgePen ??= Object.assign(document.createElement('canvas'), { className:'film-edge', width:wide, height:wide }).getContext('2d', { willReadFrequently:true });
  edgePen.setTransform(1, 0, 0, 1, 0, 0);
  edgePen.clearRect(0, 0, wide, wide);
  edgePen.setTransform(wide/size, 0, 0, wide/size, 0, 0);
  draw(edgePen);
  // It was made to be added to the face. Laid over it, it must not cover more than it shines.
  const all = edgePen.getImageData(0, 0, wide, wide), { data } = all;
  for (let i = 0; i < data.length; i += 4) { const most = Math.max(data[i], data[i+1], data[i+2]); if (!most) { data[i+3] = 0; continue; } const k = 255/most; data[i] *= k; data[i+1] *= k; data[i+2] *= k; data[i+3] *= most/255; }
  edgePen.putImageData(all, 0, 0);
  return edgePen.canvas;
}
const needs = (room, frame) => (needed.get(room) ?? needed.set(room, new Set()).get(room)).add(frame);
let small;
/**
 * For somebody small and out of focus: a sheet that is only as large as the PART of the layout that they need, [left, top, wide, high]. A whole sheet that is BLUR units out of focus costs as much as a large face.
 * Returns the pen for it, which works on the layout like that of the sheet WHICH.
 */
export function smallSheet(stage, which, [left, top, wide, high], blur) {
  const room = stage.scenery.parentElement, sheets = room.querySelectorAll('.film-people'), fits = room.clientWidth/layout.width, { fineness } = stage;
  small ??= document.createElement('canvas').getContext('2d');
  const { canvas } = small, frame = frameOf(canvas), size = [wide, high].map(v => Math.round(v*fineness));
  if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
  if (frame.nextElementSibling !== sheets[which]) room.insertBefore(frame, sheets[which]);
  styled(canvas, { left:`${left*fits}px`, top:`${top*fits}px`, width:`${wide*fits}px`, height:`${high*fits}px` });
  styled(frame, { visibility:'visible', filter:blur ? `${honest} blur(${(blur*fits).toFixed(2)}px)` : 'none' });
  small.setTransform(1, 0, 0, 1, 0, 0);
  small.clearRect(0, 0, ...size);
  small.setTransform(fineness, 0, 0, fineness, -left*fineness, -top*fineness);
  small.imageSmoothingQuality = 'high';
  needs(room, frame);
  return small;
}
/** At the end of every picture: whoever has not been in it is hidden, and a sheet on which nobody is out of focus any more gets sharp. An empty sheet that stays out of focus costs some browsers most of their time. */
export function endPicture(stage) {
  const room = stage.scenery?.parentElement;
  if (!room) return;
  room.querySelectorAll('.film-people').forEach((sheet, which) => { if (sheet.style.filter && !hazy.get(room)?.has(which)) stage.focus(which); });
  hazy.get(room)?.clear();
  if (!showsFaces) return;
  const now = needed.get(room);
  for (const frame of room.querySelectorAll('.film-face')) if (!now?.has(frame)) styled(frame, { visibility:'hidden' });
  now?.clear();
}

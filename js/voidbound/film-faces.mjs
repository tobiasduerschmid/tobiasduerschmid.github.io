// The faces of the crew for a film that is drawn live. Every sheet of portraits has a graphics context and a canvas of its own:
// two people of different sizes in one picture would otherwise make the browser build the canvas anew twice for each picture.
import { preparePrograms } from '../face-engine/portrait-pass.mjs';
import { prepareCharacterMaps } from './character-material.mjs';
import { portraitCamera } from './crew-actor.mjs';
import { cast } from './crew-cast.mjs';
import { faces } from './crew-geometry.mjs';
import { createHairStrands } from './hair-strands.mjs';
import { hasLooseHair } from './loose-hair.mjs';
import { cardIsFree } from './between-pictures.mjs';
import { missing } from './film-stage.mjs';
import { fetchPatiently } from './patient-loading.mjs';
import { retouch } from './portrait-retouch.mjs';

const sheetOf = person => cast[person].sheet ?? 'crew';
// Whose portraits stand on a sheet, from left to right.
const shown = sheet => Object.keys(faces).filter(person => sheetOf(person) === sheet).sort((a, b) => faces[a].column-faces[b].column);

/** The portraits of a sheet as they were painted, retouched for large pictures: in a worker, or where that does not work on the page, piece by piece. */
async function retouched(file, names, pause) {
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

// A canvas that changes its size with every picture is built anew each time, so sizes go in steps.
const step = 32;

export function createFaces({ small = false } = {}) {
  // The finer eyes, lids and hair cost a millisecond more for each face.
  const sheets = new Map(), lifelike = !small;
  // The mesh of a face is so dense that four samples would shade nearly every pixel four times, and some cards need far longer
  // for that than for four times the pixels. So a face is drawn twice as wide and high as it is shown, which smooths its edges as well.
  const most = small ? 2048 : 4096;
  let gone = false, work, finer = small ? 1 : 2;

  async function open(name, pause) {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha:true, depth:true, antialias:small });
    if (!gl) throw new Error('This browser cannot draw the faces');
    const sheet = { canvas, gl };
    sheets.set(name, sheet);
    const file = await fetchPatiently(new URL('../../assets/voidbound/'+name+'.webp', import.meta.url).href).catch(missing);
    [sheet.image] = await Promise.all([lifelike ? retouched(file, shown(name), pause) : createImageBitmap(file), prepareCharacterMaps(small)]);
    return sheet;
  }

  async function prepareSheets(people, pause) {
    for (const name of new Set(people.map(sheetOf))) {
      const sheet = sheets.get(name) ?? await open(name, pause);
      if (gone || sheet.draw) continue;
      await preparePrograms(sheet.gl, pause, lifelike);
      if (gone || !sheet.image) return;
      const draw = portraitCamera(sheet.gl, sheet.image, true, small, lifelike);
      for (const person of people) if (sheetOf(person) === name) for (const _ of draw.prepare(faces[person])) await pause();
      const hair = createHairStrands(sheet.gl);
      for (const person of people) if (sheetOf(person) === name && hasLooseHair(person)) { hair.prepare(person); await pause(); }
      await draw.loaded;
      // The card translates a program when it draws with it for the first time, for up to a second in which the whole browser stands still. That is done here.
      sheet.canvas.width = sheet.canvas.height = step;
      draw(faces[people.find(person => sheetOf(person) === name)], {}, undefined, false, 1);
      const hairy = people.find(person => sheetOf(person) === name && hasLooseHair(person));
      if (hairy) hair.draw(hairy, { breath:.5 }, { direction:[0, -1], key:[0, 0, 0], fill:[0, 0, 0] });
      await cardIsFree(sheet.gl, () => gone);
      Object.assign(sheet, { draw, hair });
    }
  }
  const ready = people => people.every(person => sheets.get(sheetOf(person))?.draw);
  /**
   * Gets the faces of these PEOPLE ready, piece by piece. PAUSE waits between two pieces. The cover of a film and the click on
   * Play both ask for them and get the same work: waiting twice for the same program never ends in Firefox.
   */
  function prepare(people, pause) {
    work ??= prepareSheets(people, pause).finally(() => { work = undefined; });
    return work;
  }

  /** A graphics card that is too slow gets by with a SHARE of the finest. */
  function ease(share) { if (!small) finer = Math.max(1, 2*share); }

  /** Somebody in a pose, on a square canvas that is shown so many PIXELS wide. SHARE is the part of its height that will be seen. */
  function draw(person, pose, pixels, light, share) {
    const { canvas, gl, draw:camera, hair } = sheets.get(sheetOf(person)) ?? {};
    if (!camera || gl.isContextLost()) return;
    const wide = Math.min(most, step*Math.ceil(finer*pixels/step));
    if (canvas.width !== wide) canvas.width = canvas.height = wide;
    camera(faces[person], pose, light, false, share);
    if (hasLooseHair(person)) hair.draw(person, pose, light);
    return canvas;
  }

  const lost = () => [...sheets.values()].some(({ gl }) => gl.isContextLost());

  function dispose() {
    gone = true;
    for (const { gl } of sheets.values()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    sheets.clear();
  }
  return { prepare, ready, ease, draw, dispose, get lost() { return lost(); } };
}

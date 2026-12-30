// Expose the same moments as the prints embedded in the game, using the current
// edit and master models. Run in an isolated recording page before the film.
import { photographers, sitting } from '../../js/voidbound/other-astronomers/glass-photos.mjs';
import { checkPrint } from './archive-check.mjs';
import { strike } from '../../js/voidbound/other-astronomers/light-prepare.mjs';

// Seconds into a shot, its slot on the contact sheet, and any full-size print.
// Keep exposures from the same set together to bound working memory.
const exposures = [
  ['reef',.005,null,'reef'], ['reef',4,0], ['mind',6.6,1], ['spots',3.2,2],
  ['window',4,9], ['window',12,3], ['crowd',2,6],
  ['descent',5,4], ['detector',4.5,15], ['ice',2.5,5],
  ['watch',3.9,11], ['listen',4.8,null,'listen'], ['silent',3,7],
  ['simulation',12.8,null,'simulation'], ['tide',11,13,'tide'],
];
const posed = new Map([['glass-flame',8], ['glass-house',10], ['glass-strings',12], ['glass-children',14]]);

async function print(name,image) {
  const url = image.toDataURL('image/jpeg',.99);
  const picture = new Image();
  picture.src = url;
  await picture.decode();
  const preview = new OffscreenCanvas(320,180).getContext('2d',{willReadFrequently:true});
  preview.drawImage(picture,0,0,320,180);
  checkPrint(name,preview.getImageData(0,0,320,180));
  await globalThis.savePhotograph(name,url.split(',')[1]);
}

// Preserve the original permutation so adjacent prints always show distinct scenes.
function contactSheet() {
  const sheet = document.createElement('canvas');
  sheet.width = 0;
  // Keep the sheet in system memory while the GPU switches between sets.
  const ctx = sheet.getContext('2d', { alpha:false,willReadFrequently:true });
  function lay(image, slot) {
    if (slot === null) return;
    if (!sheet.width) {
      sheet.width = image.width;
      sheet.height = image.height;
      ctx.imageSmoothingQuality = 'high';
    }
    const index = slot*7 % 16, w = sheet.width/4, h = sheet.height/4;
    ctx.drawImage(image, index%4*w, Math.floor(index/4)*h, w, h);
  }
  return { lay, sheet };
}

/** Write the photographs through the recording page's savePhotograph binding. */
export async function printArchive(film,captureStill) {
  const { lens } = film, image = lens.renderer.domElement;
  const { lay, sheet } = contactSheet();
  async function capture(slot,large) {
    const still = await captureStill(image);
    lay(still,slot);
    if (large) await print(large,still);
  }
  for (const [time,name] of Object.keys(photographers).entries()) {
    const set = await sitting(name);
    try {
      lens.project(set,{ name, time, seconds:0, progress:0, duration:1, beats:[] },1);
      const large = name !== 'glass-strings' && name !== 'glass-children';
      await capture(posed.get(name) ?? null,large && name);
    } finally {
      lens.forget(set);
      strike(set,[]);
    }
  }
  const starts = new Map(film.shots.map(({ name,from }) => [name,from]));
  for (const [name,offset,slot,large] of exposures) {
    const time = starts.get(name)+offset;
    if (!Number.isFinite(time)) throw Error('No such shot '+name);
    await film.open(time);
    if (!film.show(time)) throw Error('Cannot photograph '+name);
    await capture(slot,large);
    film.discard(time);
  }
  await print('small',sheet);
}

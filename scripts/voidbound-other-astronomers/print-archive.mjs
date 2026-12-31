// Expose the same moments as the prints embedded in the game, using the current
// edit and master models. Run in an isolated recording page before the film.
import { photographers, sitting } from '../../js/voidbound/other-astronomers/glass-photos.mjs';
import { wallPhotographs, wallSide } from '../../js/voidbound/other-astronomers/glass-contact-sheet.mjs';
import { checkPrint } from './archive-check.mjs';
import { strike } from '../../js/voidbound/other-astronomers/light-prepare.mjs';

const fullSize = new Map([['reef',.005], ['listen',4.8], ['simulation',12.8], ['tide',11]]);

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
    const w = sheet.width/wallSide, h = sheet.height/wallSide;
    ctx.drawImage(image, slot%wallSide*w, Math.floor(slot/wallSide)*h, w, h);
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
      const slot = wallPhotographs.findIndex(([shot]) => shot === name);
      await capture(slot,large && name);
    } finally {
      lens.forget(set);
      strike(set,[]);
    }
  }
  for (const { name, from } of film.shots) {
    // Keep exposures from the same set together to bound working memory.
    const offsets = wallPhotographs.flatMap(([shot, offset], slot) => shot === name ? [{ offset, slot }] : []);
    const main = fullSize.get(name);
    if (main !== undefined && !offsets.some(({ offset }) => offset === main)) offsets.push({ offset:main, slot:null });
    for (const { offset, slot } of offsets) {
      const time = from+offset;
      await film.open(time);
      if (!film.show(time)) throw Error('Cannot photograph '+name);
      await capture(slot,offset === main && name);
      film.discard(time);
    }
  }
  await print('small',sheet);
}

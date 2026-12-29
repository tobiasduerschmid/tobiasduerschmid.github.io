import { filterSlanted } from '../face-engine/card.mjs';
import { globePlates } from './broken-world.mjs';
import { formsPlate } from './cloud-forms.mjs';
import { paintedPlates } from './painted-plates.mjs';
import { createCathedralSheet } from './cathedral-sheet.mjs';
import { shellPicture } from './shell-picture.mjs';

// The pictures of the weather and of the globe, which never change.
const paintedPictures = ['forms','crust','relief'];
/** The pictures that the view from the bridge needs beside the nebula. They fit a film of any size. */
export const orbitPictures = [...paintedPictures,shellPicture];

function blank(gl) {
  const image=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  return image;
}

export function orbitPlates(gl,compile,compact) {
  const plates=[formsPlate(gl,compile,compact),...globePlates(gl,compile,compact)];
  const painted=paintedPlates(gl,null,()=>plates,compact ? 1e5 : 3e5,{ anySize:true });
  const shell=createCathedralSheet(gl,compile), sizes=[512,1024,1536,2048];
  // Large enough for a film in which the shell is WIDE pixels across. A weak computer gets the smallest one.
  const sizeFor=wide => compact ? sizes[0] : sizes.find(size => size>=.9*wide) ?? sizes.at(-1);
  let waiting=false, storm;

  // One looks at the storm along the ground, where a pixel is far longer than wide.
  function sharpenStorm(image) {
    if (!image || image===storm) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,image);
    filterSlanted(gl,compact ? 2 : 8);
    storm=image;
  }

  return {
    get unfinished() { return waiting || painted.unfinished; },
    advance(textures) {
      if (!textures.has(shellPicture)) textures.set(shellPicture,blank(gl));
      sharpenStorm(textures.get('cyclone'));
      // The weather is made from the photograph of clouds. A shot that nobody prepared
      // hands it to the card only with its first picture, which then has a clear sky.
      const ready=textures.has('clouds') || textures.has('forms') && !waiting;
      if (!ready) {
        if (!waiting) for (const name of paintedPictures) textures.set(name,blank(gl));
        waiting=true;
        return true;
      }
      if (waiting) {
        for (const name of paintedPictures) {
          gl.deleteTexture(textures.get(name));
          textures.delete(name);
        }
        waiting=false;
      }
      return painted.advance(textures);
    },
    /** The star in its shell with the mirrors as far shut as COUNT says, for a film in which it is WIDE pixels across. ATONCE, SECONDS and MATTE see cathedral-sheet.mjs. */
    exposeShell:(textures,count,wide,atOnce,seconds,matte) => shell.expose(textures,count,sizeFor(wide),atOnce,seconds,matte),
    /** Gets it ready for the next shot, part by part. */
    shellAhead:(textures,wide,matte) => shell.ahead(textures,sizeFor(wide),matte),
    release(textures) {
      waiting=false;
      storm=undefined;
      painted.release(textures);
      shell.release();
      textures.delete(shellPicture);
    },
  };
}

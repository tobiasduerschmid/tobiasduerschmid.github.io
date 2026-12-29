import { limitOf } from '../face-engine/card.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { landPainter } from './night-land.mjs';
import { skyPainter } from './night-sky.mjs';
import { areas, closeUnit, gate } from './night-view.mjs';
import { paintedPlates } from './painted-plates.mjs';
import { wornPainter, wornSize } from './worn-surface.mjs';

// The disc of a star out of focus, in texels of the close picture.
const closeDisc=3.4;

// A width that divides evenly must not gain a texel from rounding. The stars
// would no longer fall on the pixels of the film.
const across=(length,unit)=>Math.ceil(length/unit-1e-6);

// The sky and the valley behind the ridge, for both lenses, and the wear of the
// telescope in front of them.
export function nightBackdrop(gl,compile,compact) {
  const sky=skyPainter(gl,compile,compact), land=landPainter(gl,compile), worn=wornPainter(gl,compile);
  const finish=hasFilmDetail(gl) && !compact ? wornSize.map(n=>2*n) : wornSize;
  return paintedPlates(gl,'night',(width,height)=>{
    const close=[closeUnit,closeUnit];
    const wide=[gate[0]/width,gate[1]/height];
    // The valley is wider than the film. A small card draws it coarser.
    const coarser=Math.max(1,(areas.land[2]-areas.land[0])/wide[0]/limitOf(gl,gl.MAX_TEXTURE_SIZE));
    const valley=wide.map(unit=>unit*coarser);
    const plate=(name,painter,unit,blur)=>{
      const [left,top,right,bottom]=areas[name];
      return { name, painter, unit, blur, corner:[left,top],
        size:[across(right-left,unit[0]),across(bottom-top,unit[1])] };
    };
    return [plate('sky',sky,wide),plate('land',land,valley),
      plate('farSky',sky,close,closeDisc),plate('farLand',land,close,closeDisc),
      { name:'worn', painter:worn, corner:[0,0], unit:[1,1], size:finish, repeat:true }];
  },compact ? 3e5 : 7e5);
}

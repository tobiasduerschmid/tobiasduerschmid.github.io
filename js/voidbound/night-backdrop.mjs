import { landPainter } from './night-land.mjs';
import { skyPainter } from './night-sky.mjs';
import { areas, closeUnit, gate } from './night-view.mjs';
import { paintedPlates } from './painted-plates.mjs';

// The disc of a star out of focus, in texels of the close picture.
const closeDisc=3.4;

// The sky and the valley behind the ridge, for both lenses.
export function nightBackdrop(gl,compile,compact) {
  const sky=skyPainter(gl,compile,compact), land=landPainter(gl,compile);
  return paintedPlates(gl,'night',(width,height)=>{
    const wide=[gate[0]/width,gate[1]/height], close=[closeUnit,closeUnit];
    const plate=(name,painter,unit,blur)=>{
      const [left,top,right,bottom]=areas[name];
      return { name, painter, unit, blur, corner:[left,top],
        size:[Math.ceil((right-left)/unit[0]),Math.ceil((bottom-top)/unit[1])] };
    };
    return [plate('sky',sky,wide),plate('land',land,wide),
      plate('farSky',sky,close,closeDisc),plate('farLand',land,close,closeDisc)];
  },compact ? 3e5 : 7e5);
}

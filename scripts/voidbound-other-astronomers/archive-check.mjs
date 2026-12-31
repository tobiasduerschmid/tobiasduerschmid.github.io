import { wallSide } from '../../js/voidbound/other-astronomers/glass-contact-sheet.mjs';

// A JPEG encoder can successfully encode a cleared WebGL buffer. Examine the
// decoded image, including every individual plate on the contact sheet.
export function checkPrint(name,{data,width,height}) {
  const side = name === 'small' ? wallSide : 1;
  if (!width || !height || data.length!==width*height*4) throw Error('Incomplete print '+name);
  for (let row=0;row<side;row++) for (let col=0;col<side;col++) {
    let low=255, high=0;
    const right=Math.floor(width*(col+1)/side), bottom=Math.floor(height*(row+1)/side);
    for (let y=Math.floor(height*row/side);y<bottom;y++) {
      for (let x=Math.floor(width*col/side);x<right;x++) {
        const i=(y*width+x)*4;
        const value=Math.max(data[i],data[i+1],data[i+2]);
        low=Math.min(low,value);
        high=Math.max(high,value);
      }
    }
    if (high-low<4) throw Error('Blank archive print '+name+' at row '+(row+1)+', column '+(col+1));
  }
}

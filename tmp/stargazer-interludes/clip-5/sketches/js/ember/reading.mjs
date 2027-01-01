// Keep the timing of each reaction on the live lens and in Blender.
import {fade,pulse} from '../film-architect-camera.mjs';

// The physical lamp housing, the return on the set and the actors all see
// these changes on the same absolute clock, including on a reverse seek.
export function readingLight({number,time:t,view}){
  const open=number===1?fade(4.51,7.84,t):1;
  const glass=number===18?1:0;
  const hush=number>=46?1-fade(576.96,581.43,t):0;
  const last=fade(681.47,688.97,t);
  const hand=fade(686.37,689.87,t);
  const reveal=pulse(685.73,687.15,688.97,690.81,t);
  const wide=view==='wide'||number===1;
  // Malik turns from the glass toward Sophia on "another". Later Sophia
  // looks up to the stars on "every night", then back to the probe. Leave
  // the warm lamp steady as the cooler reflected light crosses their faces.
  const ocean=glass*(1-fade(200.47,201.92,t));
  const glance=number===67?pulse(640.39,641.57,642.41,643.48,t):0;
  const rail=.121+open*((wide?.633:.208)-.063*hush-.122*hand-.021*ocean);
  const bounce=open*(.391-.084*hush-.279*hand-.036*ocean-.031*glance);
  const lampGain=1.156-.064*hush;
  const blueGain=1+.067*glass+.201*ocean+.164*glance-.139*hush-.287*last-.42*hand;
  // The cabin metal contributes a broad hemisphere of indirect light.
  // Normalize the two reflector settings against the regular close-up.
  const ambientGain=.818+.118*rail+.366*bounce;
  return {open,glass,hush,last,hand,reveal,wide,rail,bounce,lampGain,blueGain,ambientGain};
}

export function readingZoom({number,progress}){
  // Settle before the last word. The physical camera continues its own
  // short drift along the rail, so these changes stay under three percent.
  if(number===18)return 1+.016*fade(.068,.762,progress);
  if(number===67)return 1+.024*fade(.022,.683,progress);
  const lean=number===74?.048:number===52?.031:0;
  return 1+lean*fade(.038,.793,progress);
}

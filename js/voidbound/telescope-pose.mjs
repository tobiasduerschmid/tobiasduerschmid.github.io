import { dockSun, dockEarth } from './light-places.mjs';
import { cross, dot, unit, minus } from './model-kit.mjs';

// The camera of Sophia's telescope photograph, behind and above the
// instrument. The optical axis is parallel to the line of sight to "that
// star". So the star is the vanishing point of the telescope and of the
// flight past it. The camera measures y down and looks along -Z.
const lens=836, distance=8.4, turn=.40;
const through=([x,y])=>unit([(x-836)/lens,(y-470.5)/lens,-1]);
const ahead=through(dockSun);
const side=unit(cross([0,1,0],ahead)), up=cross(ahead,side);
const mix=(a,b,i)=>a*side[i]+b*up[i];
// The telescope's own three axes and its middle, as the camera sees them.
const axes=[[0,1,2].map(i=>mix(Math.cos(turn),Math.sin(turn),i)),[0,1,2].map(i=>mix(-Math.sin(turn),Math.cos(turn),i)),ahead];
const middle=[284,160,-lens].map(v=>v/lens*distance);

/** A direction given in the camera's space, in the telescope's own. */
export const towards=direction=>axes.map(axis=>dot(axis,unit(direction)));
/** Towards the Earth of the photograph. */
export const earth=towards(through(dockEarth));
/** The place of the camera in the telescope's own space. */
export const eye=axes.map(axis=>dot(axis,minus([0,0,0],middle)));

/** The projection of the telescope onto the photograph, for WebGL. */
export const projection=new Float32Array([...axes.map(axis=>[...axis,0]),[...middle,1]].flatMap(([x,y,z,w])=>
  [x*lens/836,-y*lens/470.5,-z-2*w,-z]));

// Within the photograph the entire instrument, including the two wings,
// lies in the lower right two thirds of each axis. Use the whole negative
// for that rectangle. Multiplying by W before the perspective division
// fixes the lower right corner at (1, -1), for every depth of the model.
export const plateZoom=1.5;
export const plateProjection=projection.map((value,index)=>{
  const row=index%4;
  if (row>=2) return value;
  const corner=(row===0 ? 1 : -1)*projection[index-row+3];
  return corner+plateZoom*(value-corner);
});

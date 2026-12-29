// At one end of the harbour the same city seen behind the council
// follows two arms of the reef. The launch cradle lies in deep water.
import { coast, inShot } from './launch-channel.mjs';
import { reefDistricts } from './launch-shelves.mjs';
import { nightCity } from './gathering-city.mjs';
import { balconyLights } from './gathering-light.mjs';

export async function metropolis(root) {
  const banks=balconyLights(), city=nightCity(banks,{harbour:true});
  await city.ready;
  // Each district shares the castings and rail timetables, even where
  // the two banks turn their backs on one another. Heights stop below
  // the surface at 166 metres above the old seabed.
  const sites=[
    [-coast,190, .93,2.38,1.53],
    [coast,160,-1.02,2.55,1.56],
    [-1790,-coast,.18,2.06,1.39],
    [1750,-coast,-.24,2.16,1.33],
  ];
  for(const [x,z,heading,width,height] of sites){
    const row=city.group.clone();
    row.visible=true;
    row.scale.set(width,height,width);
    row.rotation.y=heading;
    row.position.set(inShot(x),32,inShot(z));
    root.add(row);
  }
  const express=reefDistricts(root);
  return seconds=>{
    city.move(seconds);
    express(seconds);
  };
}

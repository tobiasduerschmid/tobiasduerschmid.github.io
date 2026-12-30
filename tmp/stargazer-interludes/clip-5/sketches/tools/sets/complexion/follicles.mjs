// Ship the same four-channel numerical lookup table to Blender as an
// uncompressed TGA. Preserve the player's bottom row and linear data space.
import {grainWindow} from '/js/crew/sampled-dermis.mjs';
import {dermalSample} from '/js/crew/dermis.mjs';
import {epidermis,patchWidthMM,tissueFields} from '/js/crew/relief.mjs';

const {width,height,data}=epidermis().image;
const header=Buffer.alloc(18);
header[2]=2;
header.writeUInt16LE(width,12);
header.writeUInt16LE(height,14);
header[16]=32;
header[17]=8;
const bytes=Buffer.alloc(data.length);
for(let p=0;p<data.length;p+=4){
  bytes[p]=data[p+2];
  bytes[p+1]=data[p+1];
  bytes[p+2]=data[p];
  bytes[p+3]=data[p+3];
}
const actors=process.argv.slice(2);
const profiles={},patches={};
for(const key of actors){
  profiles[key]=tissueFields(key).tissueProfile.toArray();
  patches[key]={window:grainWindow(key).toArray(),sample:dermalSample(key).toArray()};
}
process.stdout.write(JSON.stringify({patchWidthMM,profiles,patches})+'\n');
process.stdout.write(header);
process.stdout.write(bytes);

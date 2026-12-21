// Run from the checkout with Node and the project's Playwright Chromium.
// All reference images and modules are supplied to a blank tab as local data.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { features } from '../js/voidbound/feature-atlas.mjs';
import { growthRegions } from './voidbound-textures/regions.mjs';

const {columns,rows,views,width}=features;
const local = async (url,type) => 'data:'+type+';base64,'+(await readFile(url)).toString('base64');
const moduleURL=await local(new URL('./voidbound-textures/fibres.mjs',import.meta.url),'text/javascript');
const regions=Object.keys(views).map(growthRegions);
const sources={};
for(const {source} of regions) {
  sources[source] ??= await local(new URL('../assets/voidbound/'+source+'.webp',import.meta.url),'image/webp');
}

const browser=await chromium.launch({args:['--mute-audio','--disable-gpu']});
try {
  const page=await browser.newPage();
  const maps=await page.evaluate(async ({moduleURL,columns,rows,views,regions,sources,width})=>{
    const {combField,drawFibres}=await import(moduleURL);
    const resolution=width/columns;
    const atlas=new OffscreenCanvas(columns*resolution,rows*resolution);
    const ctx=atlas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='rgb(128,128,128)';
    ctx.fillRect(0,0,atlas.width,atlas.height);
    const samples=new OffscreenCanvas(resolution,resolution).getContext('2d',{willReadFrequently:true});
    for(const [i,{area,tile}] of Object.values(views).entries()){
      const region=regions[i];
      const image=new Image();
      image.src=sources[region.source];
      await image.decode();
      const [x,y,side]=area;
      samples.clearRect(0,0,side,side);
      samples.drawImage(image,-region.origin-x,-y,image.width*region.scale,image.height*region.scale);
      const field=combField(samples.getImageData(0,0,side,side),area);
      ctx.save();
      ctx.translate(tile[0]*atlas.width,tile[1]*atlas.height);
      ctx.scale(resolution/side,resolution/side);
      ctx.translate(-x,-y);
      drawFibres(ctx,field,region,71223+i*139);
      ctx.restore();
    }
    // Retain the recognisable colour and density from the cast portraits.
    // Subtract broad variations introduced by overlapping roots.
    const data=ctx.getImageData(0,0,atlas.width,atlas.height);
    ctx.filter='blur(4px)';
    ctx.drawImage(atlas,0,0);
    const blur=ctx.getImageData(0,0,atlas.width,atlas.height).data;
    for(let i=0;i<data.data.length;i+=4){
      const delta=data.data[i]-blur[i];
      data.data[i]=data.data[i+1]=data.data[i+2]=128+1.45*delta;
    }
    ctx.putImageData(data,0,0);
    const compact=new OffscreenCanvas(atlas.width/2,atlas.height/2);
    compact.getContext('2d').drawImage(atlas,0,0,compact.width,compact.height);
    return Promise.all([atlas,compact].map(async canvas=>{
      const file=await canvas.convertToBlob({type:'image/webp',quality:.94});
      if(file.type!=='image/webp') throw new Error('WebP encoder unavailable');
      const bytes=new Uint8Array(await file.arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return btoa(binary);
    }));
  },{moduleURL,columns,rows,views,regions,sources,width});
  for(const [i,url] of [features.url,features.compactURL].entries()){
    const bytes=Buffer.from(maps[i],'base64');
    await writeFile(new URL(url),bytes);
    console.log(url,bytes.length);
  }
} finally {
  await browser.close();
}

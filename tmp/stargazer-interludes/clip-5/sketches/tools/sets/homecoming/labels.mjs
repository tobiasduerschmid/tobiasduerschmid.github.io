// Paint the probe maker's actual instrument labels into a reusable UV map.
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';

const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']});
try{
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:4795/js/draft-kit.mjs');
  const artwork=await page.evaluate(async ()=>{
    const {inkTexture,inkSize:[width,height]}=await import('/js/voidbound/buoy-finish.mjs');
    const gl=document.createElement('canvas').getContext('webgl2');
    const texture=inkTexture(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    const ctx=canvas.getContext('2d');
    const image=ctx.createImageData(width,height),raw=new Uint8Array(image.data.length);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,raw);
    if(gl.getError()!==gl.NO_ERROR||!raw.some((v,i)=>i%4===0&&v>0))throw Error('Missing label ink');
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const value=raw[4*((height-1-y)*width+x)],j=4*(y*width+x);
      image.data[j]=image.data[j+1]=image.data[j+2]=value;
      image.data[j+3]=255;
    }
    ctx.putImageData(image,0,0);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await writeFile(new URL('../../../assets/clip5/homecoming/labels.png',import.meta.url),Buffer.from(artwork,'base64'));
}finally{await browser.close()}

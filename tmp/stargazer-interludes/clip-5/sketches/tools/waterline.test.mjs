// With the local Clip 5 studio running, node --test tools/waterline.test.mjs.
// Measure light on the water only, with the direct image of the source hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

async function measure(){
  const T=await import('/three/three.module.js');
  const {sea}=await import('/js/film-sea.mjs');
  const {listeners}=await import('/js/film-window-water.mjs');
  const renderer=new T.WebGLRenderer();
  const width=640,height=360;
  const target=new T.WebGLRenderTarget(width,height);
  const lamp=new T.Mesh(new T.SphereGeometry(.1,32,24),
    new T.MeshStandardMaterial({emissive:0xff0000}));
  lamp.name='Swimmer';
  const group=new T.Group();
  group.add(lamp);
  const view={eye:[0,2,5],aim:[0,0,0],lens:{fov:35}};
  const visitor=listeners(group,[{root:lamp}]);
  const ocean=await sea({renderer,fineness:0},view,{visitor});
  function frame(y,visible=true){
    lamp.position.set(.6,y,0);
    lamp.updateMatrix();
    group.visible=visible;
    renderer.setRenderTarget(target);
    ocean.updateWater(0);
    group.visible=false;
    renderer.render(ocean.scene,ocean.camera);
    const data=new Uint8Array(width*height*4);
    renderer.readRenderTargetPixels(target,0,0,width,height,data);
    return data;
  }
  const empty=frame(0,false);
  function signal(y){
    const data=frame(y);
    let power=0,x=0,row=0;
    for(let i=0;i<data.length;i+=4){
      const red=Math.max(0,data[i]-empty[i]);
      power+=red;
      x+=red*((i/4)%width);
      row+=red*Math.floor(i/(4*width));
    }
    return {power,x:x/power,row:row/power};
  }
  const projected=y=>new T.Vector3(.6,y,0).project(ocean.camera);
  const mirror=projected(-.5),real=projected(-.25);
  return {
    air:signal(.5),shallow:signal(-.25),deep:signal(-.85),again:signal(.5),
    mirrorX:(1+mirror.x)*width/2,mirrorY:(1+mirror.y)*height/2,
    unbentY:(1+real.y)*height/2,waterY:(1+projected(0).y)*height/2
  };
}

test('the ocean reflects a raised light, then refracts and absorbs it as it sinks',async t=>{
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const errors=[];
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+(process.env.FILM??4795)+'/lab/index.html');
  const result=await page.evaluate(measure);
  assert.deepEqual(errors,[]);
  const {air,shallow,deep,again,mirrorX,mirrorY,unbentY,waterY}=result;
  const details=JSON.stringify(result);
  // The waves may move the centroid about one source diameter.
  const diameter=2*.1*(waterY-mirrorY)/.5;
  assert.ok(Math.hypot(air.x-mirrorX,air.row-mirrorY)<diameter,'misplaced reflection '+details);
  assert.ok(shallow.row>unbentY&&shallow.row<waterY,'expected a shallower apparent depth '+details);
  assert.ok(shallow.power>0&&deep.power<.25*shallow.power,'expected absorption '+details);
  assert.deepEqual(again,air,'returning to the same time must restore the reflection');
});

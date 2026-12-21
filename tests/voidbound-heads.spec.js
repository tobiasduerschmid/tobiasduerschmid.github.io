const { test, expect } = require('@playwright/test');

test('Mara’s bun excludes cabin light and her cheek has one smooth silhouette during a turn', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const checks=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=724;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const image=new Image();
    image.src='/assets/voidbound/crew.webp';
    await image.decode();
    const result=[];
    for (const compact of [false,true]) {
      const draw=portraitCamera(gl,image,true,compact);
      await draw.loaded;
      draw(faces.engineer,{});
      // Two neighbouring patches in the neutral lens. The first was
      // blue cabin light, the second is the dark centre of the coil.
      function opacity(x,y) {
        const pixels=new Uint8Array(4*8*8);
        gl.readPixels(x,724-y-8,8,8,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels.reduce((sum,v,i)=>sum+(i%4===3?v:0),0)/(64*255);
      }
      const clear=opacity(101,173),curl=opacity(142,153);
      const w=65,h=52,strip=new Uint8Array(w*h*4);
      let step=0;
      for (const turn of [-.24,-.20,-.16,-.12]) {
        draw(faces.engineer,{turn,nod:.03,lean:.5,smile:.5,wide:.57,jaw:.49,mandible:.35});
        gl.readPixels(512,724-426,w,h,gl.RGBA,gl.UNSIGNED_BYTE,strip);
        // The far ear used to project a second piece of cheek which
        // ended abruptly halfway down an otherwise gradual curve.
        let last;
        for(let y=0;y<h;y++) {
          let x=0;
          while(x<w && strip[4*(y*w+x)+3]>127) x++;
          if (x===0 || x===w) throw new Error('Missing far cheek boundary');
          if (last!==undefined) step=Math.max(step,Math.abs(x-last));
          last=x;
        }
      }
      result.push({compact,clear,curl,step});
      draw.dispose();
    }
    return result;
  });
  test.skip(!checks,'WebGL2 unavailable');
  for (const {compact,clear,curl,step} of checks) {
    const mode=compact?'compact':'full';
    expect(clear,mode+' cabin').toBeLessThan(.05);
    expect(curl,mode+' coil').toBeGreaterThan(.9);
    expect(step,mode+' cheek').toBeLessThanOrEqual(2);
  }
});

test('the background never shows through Mara’s mouth during the collar reply', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const coverage=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const { auditionLine }=await import('/js/voidbound/delivery.mjs');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=480;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl || !gl.getContextAttributes().antialias) return null;
    const track=await (await fetch('/assets/voidbound/metahuman/collar.json')).json();
    const at=auditionLine('engineer','collar',track.duration,track);
    const image=new Image();
    image.src='/assets/voidbound/crew.webp';
    await image.decode();
    const draw=portraitCamera(gl,image,true);
    await draw.loaded;
    // Include both cheeks and the lip corners. With four samples per
    // pixel, even one discarded sample lets 25% of the sky through.
    const patch=new Uint8Array(96*72*4);
    let minimum=255,opened=0;
    for(let i=0;i<120;i++) {
      const pose=at(i/60);
      opened=Math.max(opened,pose.jaw);
      draw(faces.engineer,pose);
      gl.readPixels(222,480-288,96,72,gl.RGBA,gl.UNSIGNED_BYTE,patch);
      for(let j=3;j<patch.length;j+=4) minimum=Math.min(minimum,patch[j]);
    }
    draw.dispose();
    return {minimum,opened};
  });
  test.skip(!coverage,'Multisampled WebGL2 unavailable');
  expect(coverage.opened).toBeGreaterThan(.1);
  expect(coverage.minimum).toBe(255);
});

test('Sophia’s far lip corner opens without isolated bright flecks', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const result=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const image=new Image();
    image.src='/assets/voidbound/hana.webp';
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1448;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const draw=portraitCamera(gl,image,true);
    await draw.loaded;
    // Include the outer roll and the shadow below it, staying clear
    // of the incisors and the natural highlight on the lower lip.
    const width=43,height=29;
    const left=2*469-3, bottom=canvas.height-2*(48+367)-height+3;
    const pixels=new Uint8Array(width*height*4);
    let peak=0,low=255,high=0;
    for (let i=0;i<=32;i++) {
      draw(faces.hana,{jaw:.1+.01*i,mandible:.18+.004*i,smile:.08});
      gl.readPixels(left,bottom,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      // A glint split by the seam is brighter than its surroundings
      // in both directions. A continuous moving edge is not.
      for (let y=3;y<height-3;y++) for (let x=3;x<width-3;x++) {
        const at=4*(y*width+x)+1;
        const around=Math.max(pixels[at-12],pixels[at+12],pixels[at-12*width],pixels[at+12*width]);
        peak=Math.max(peak,pixels[at]-around);
        low=Math.min(low,pixels[at]);
        high=Math.max(high,pixels[at]);
      }
    }
    draw.dispose();
    return {peak,contrast:high-low};
  });
  test.skip(!result,'No WebGL2 device for the talking portrait.');
  expect(result.contrast).toBeGreaterThan(50);
  expect(result.peak).toBeLessThan(21);
});

test('closed lips stay stable through a slow turn and a blink', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const measurements=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1448;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const result=[];
    for (const [sheet,face] of [['crew',faces.engineer],['hana',faces.hana]]) {
      const image=new Image();
      image.src='/assets/voidbound/'+sheet+'.webp';
      await image.decode();
      const draw=portraitCamera(gl,image,true);
      await draw.loaded;
      const x=face.lips[0]-5, y=face.lips[1]+48;
      const w=2*(face.lips.at(-2)-x+5),h=86;
      const frames=Array.from({length:3},()=>new Uint8Array(4*w*h));
      gl.enable(gl.SCISSOR_TEST);
      const bottom=canvas.height-2*(y+20);
      gl.scissor(2*x,bottom,w,h);
      let spikes=0,contrast=0;
      for (let i=0;i<121;i++) {
        draw(face,{turn:(i-60)*.002,nod:.06,smile:.13,jaw:0,mandible:0});
        const current=frames[i%3],middle=frames[(i+2)%3],previous=frames[(i+1)%3];
        gl.readPixels(2*x,bottom,w,h,gl.RGBA,gl.UNSIGNED_BYTE,current);
        if (i<2) continue;
        // A moving feature can change intensity monotonically. Only
        // count a short-lived bright or dark reversal in the red channel.
        for (let j=0;j<current.length;j+=4) {
          const a=middle[j]-previous[j], b=middle[j]-current[j];
          if (a*b>0 && Math.min(Math.abs(a),Math.abs(b))>=24) spikes++;
          contrast=Math.max(contrast,Math.abs(a));
        }
      }
      // Freeze every control except the blink. A lash shadow previously
      // appeared at the lip corners in the same frame as the eyelids met.
      let shadow=0;
      for (const [i,blink] of [0,.5,1].entries()) {
        draw(face,{turn:-.22,nod:.04,smile:.27,round:.24,jaw:0,mandible:.1,blink});
        gl.readPixels(2*x,bottom,w,h,gl.RGBA,gl.UNSIGNED_BYTE,frames[i]);
        for (let j=0;j<frames[i].length;j+=4) {
          shadow=Math.max(shadow,frames[0][j]-frames[i][j]);
        }
      }
      gl.disable(gl.SCISSOR_TEST);
      if (gl.getError()!==gl.NO_ERROR) throw new Error('Failed to sample moving lips');
      result.push({sheet,spikes,contrast,shadow});
      draw.dispose();
    }
    return result;
  });
  test.skip(!measurements,'WebGL2 unavailable');
  for (const {sheet,spikes,contrast,shadow} of measurements) {
    expect(contrast,sheet+' should actually move').toBeGreaterThan(2);
    expect(spikes,sheet+' isolated flashes').toBeLessThan(5);
    expect(shadow,sheet+' blink shadow at lips').toBeLessThan(8);
  }
});

// Trace a single horizontal stripe of skin as the lower face turns.
// Two separated bands in a column mean that the underside of the head
// or the newly exposed neck is showing the same piece of chin again.
test('Mara has one chin through the engineering report', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const stripes=await page.evaluate(async () => {
    const { createReceiver }=await import('/js/voidbound/receiver-actor.mjs');
    const { surfaces }=await import('/js/voidbound/receiver-surfaces.mjs');
    const { compile }=await import('/js/voidbound/shader-program.mjs');
    const canvas=document.createElement('canvas');
    const source=document.createElement('canvas').getContext('2d');
    canvas.width=source.canvas.width=1672;
    canvas.height=source.canvas.height=941;
    const gl=canvas.getContext('webgl2',{ depth:true,antialias:true });
    if (!gl) return null;
    const draw=createReceiver(gl,compile);
    const plate=gl.createTexture();
    const textures=new Map([['blackout',plate]]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    const results=[];
    const times=[0,.64,1.57,2.5,3.6,4.1,5.6,8.8,12.15];
    // Include the far corner, where the throat rolls into view. The
    // broad marker follows the whole contour, the thin ones trace skin.
    const width=52, height=80;
    const pixels=new Uint8Array(width*height*4);
    const head=new Path2D(surfaces('blackout').head);
    for (const [y,thickness] of [[345,23],[357,2],[362,2],[363,2]]) {
      source.fillStyle='#383338';
      source.fillRect(0,0,canvas.width,canvas.height);
      source.save();
      source.translate(752,0);
      source.clip(head);
      source.fillStyle='#12ff12';
      source.fillRect(394,y,78,thickness);
      source.restore();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,plate);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      let visible=0;
      const duplicates=[];
      for (const time of times) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        draw(time,textures,'blackout',{mandible:0,jaw:0,speech:1});
        gl.readPixels(1159,canvas.height-397,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        for (let x=0;x<width;x++) {
          let inside=false, bands=0;
          for (let i=x*4+1;i<pixels.length;i+=4*width) {
            const bright=pixels[i]>132;
            if (bright && !inside) bands++;
            inside=bright;
          }
          if (bands>1) duplicates.push({time,x});
          if (bands) visible++;
        }
      }
      results.push({y,visible,duplicates});
    }
    if (gl.getError()!==gl.NO_ERROR) throw new Error('Chin calibration failed');
    return results;
  });
  test.skip(!stripes,'No WebGL2 device for the live head.');
  for (const {y,visible,duplicates} of stripes) {
    // Part of the outer rim rolls out of sight as she looks down.
    expect(visible,'Missing marker at '+y).toBeGreaterThan(y<360?300:40);
    expect(duplicates,'Duplicate chin at '+y).toEqual([]);
  }
});

test('the narration camera clears each crown and keeps the face opaque during a turn', async ({page}) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const observations=await page.evaluate(async () => {
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=724;
    const gl=canvas.getContext('webgl2',{ alpha:true,depth:true,antialias:true });
    if (!gl) return null;
    const measurements=[];
    const top=new Uint8Array(724*4);
    const middle=new Uint8Array(160*305*4);
    for (const sheet of ['crew','hana']) {
      const image=new Image();
      image.src='/assets/voidbound/'+sheet+'.webp';
      await image.decode();
      for (const compact of [false,true]) {
        const draw=portraitCamera(gl,image,true,compact);
        await draw.loaded;
        for (const [person,face] of Object.entries(faces)) {
          if ((person==='hana')!==(sheet==='hana')) continue;
          for (const turn of [-.25,.25]) {
            draw(face,{turn,nod:-.15,jaw:.55,mandible:.48,blink:turn<0?1:0});
            gl.readPixels(0,723,724,1,gl.RGBA,gl.UNSIGNED_BYTE,top);
            // Scan from the crown through the forehead, eyes and mouth.
            gl.readPixels(312,724-408,160,305,gl.RGBA,gl.UNSIGNED_BYTE,middle);
            const cropped=top.some((v,i)=>i%4===3 && v>0);
            const gap=middle.some((v,i)=>i%4===3 && v<240);
            measurements.push({person,compact,turn,cropped,gap});
          }
        }
        draw.dispose();
      }
    }
    if (gl.getError()!==gl.NO_ERROR) throw new Error('Portrait readback failed');
    return measurements;
  });
  test.skip(!observations,'No WebGL2 device for the live head.');
  expect(observations.length).toBeGreaterThan(0);
  expect(observations.filter(p=>p.cropped || p.gap)).toEqual([]);
});

// Creator calibration poses with the teeth together. The lips can part
// on either side of the neutral seam without dropping the chin.
for (const compact of [false, true]) {
  test('isolated lip movements respect the jaw and nose on ' + (compact ? 'compact' : 'full') + ' heads', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/games/stargazer/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
      'No WebGL2 device for the live head.');
    const results = await page.evaluate(async compact => {
      const { createFaceRenderer, solvedPose } = await import('/js/face-engine/index.mjs');
      const { faces } = await import('/js/voidbound/crew-geometry.mjs');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 724;
      const gl = canvas.getContext('webgl2', { antialias:true, depth:true });
      const results = [];
      for (const sheet of ['crew','hana']) {
        const photo = new Image();
        photo.src = '/assets/voidbound/'+sheet+'.webp';
        await photo.decode();
        const draw = createFaceRenderer(gl,photo,{ compact });
        for (const [person,face] of Object.entries(faces)) {
          if ((person === 'hana') !== (sheet === 'hana')) continue;
          const mouth = { hana:[451,375], engineer:[457,343], captain:[442,340], pilot:[470,335] };
          const [x,y] = mouth[person];
          function observe(raise,depress) {
            const constant = value => Array(9).fill(value);
            const pose = solvedPose({ duration:8/30, fps:30, channels:{
              jawOpen:constant(0), mouthUpperLipRaise:constant(raise), mouthLowerLipDepress:constant(depress),
            }}, .1);
            draw(face,pose);
            const pixels = new Uint8Array(20*160*4);
            gl.readPixels(x-10,724-y-100,20,160,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            return pixels;
          }
          const neutral = observe(0,0);
          function change(pixels, from, to) {
            let sum = 0;
            for (let row=from; row<to; row++) for (let col=0; col<20; col++) {
              const i=4*(20*(99-row)+col);
              for (let k=0; k<3; k++) sum+=Math.abs(pixels[i+k]-neutral[i+k]);
            }
            return sum/((to-from)*60);
          }
          for (const [action,frame] of [['raise',observe(.8,0)],['depress',observe(0,.8)]]) {
            results.push({ person,action, upper:change(frame,-10,-2), lower:change(frame,2,10),
              nose:change(frame,-57,-45), chin:change(frame,61,85) });
          }
        }
        draw.dispose();
      }
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Failed to read calibration poses');
      return results;
    }, compact);
    expect(results).toHaveLength(8);
    for (const result of results) {
      const { person, action, upper, lower, nose, chin } = result;
      const [moving, still] = action === 'raise' ? [upper,lower] : [lower,upper];
      expect.soft(moving, person+' '+action+' lip').toBeGreaterThan(Math.max(3,1.6*still));
      expect.soft(Math.max(nose,chin), person+' '+action+' nose and chin').toBeLessThan(1);
    }
  });
}

// Compare with a material-free draw of the same mesh, pose and colour
// portrait. Changing the light or the silhouette must not satisfy this.
for (const compact of [true,false]) {
  test('fine hair and brow detail stays on the face in '+(compact?'compact':'full')+' portraits',async ({ page })=>{
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.goto('/games/stargazer/');
    const reports=await page.evaluate(async compact=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=1024;
      const gl=canvas.getContext('webgl2',{depth:true});
      if (!gl) return null;
      const {createFaceRenderer}=await import('/js/face-engine/index.mjs');
      const {faces}=await import('/js/voidbound/crew-geometry.mjs');
      const {features}=await import('/js/voidbound/character-material.mjs');
      // Midpoints of the two brows, locks, lips, and an untextured
      // section of the collar. Coordinates in the portrait camera.
      const samples={
        captain:[[361,157],[498,171],[211,158],[434,346]],
        engineer:[[367,178],[489,178],[271,112],[457,354]],
        pilot:[[393,163],[526,168],[255,121],[485,345]],
        hana:[[392,209],[500,211],[323,95],[454,384]],
      };
      function measure(point) {
        const pixels=new Uint8Array(30*14*4);
        gl.readPixels(Math.round(point[0]*1024/724)-15,1017-Math.round(point[1]*1024/724),
          30,14,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      }
      const reports=[];
      for(const sheet of ['crew','hana']){
        const image=new Image();
        image.src='/assets/voidbound/'+sheet+'.webp';
        await image.decode();
        const painted=createFaceRenderer(gl,image,{compact});
        const withFibres=createFaceRenderer(gl,image,{compact,features});
        await withFibres.loaded;
        for(const [key,face] of Object.entries(faces)){
          if ((key==='hana')!==(sheet==='hana')) continue;
          const points=[...samples[key],[367,621]];
          painted(face,{});
          const base=points.map(measure);
          withFibres(face,{});
          const changes=points.map((point,index)=>{
            const live=measure(point);
            return live.reduce((sum,n,i)=>sum+Math.abs(n-base[index][i]),0)/(30*14*3);
          });
          reports.push([key,changes]);
        }
        painted.dispose();
        withFibres.dispose();
      }
      if (gl.getError()!==gl.NO_ERROR) throw new Error('Feature texture error');
      return reports;
    },compact);
    test.skip(!reports,'WebGL2 unavailable');
    expect(reports).toHaveLength(4);
    for (const [person,[left,right,hair,lips,collar]] of reports) {
      for(const [feature,amount] of Object.entries({left,right,hair,lips})){
        expect.soft(amount,person+' '+feature).toBeGreaterThan(.25);
      }
      expect.soft(collar,person+' collar').toBeLessThan(.05);
    }
  });
}

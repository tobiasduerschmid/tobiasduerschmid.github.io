const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

// A photograph has no landmark that can be followed to a fraction of a
// pixel. Draw a grey portrait with painted red dots instead.
async function addPaintTools(page) {
  await page.evaluate(()=>{
    // As large as the person's sheet of photographs, which it replaces.
    async function paintedPlate(name,face,paint) {
      const sheet=new Image();
      sheet.src='/assets/voidbound/'+name+'.webp';
      await sheet.decode();
      const plate=document.createElement('canvas');
      plate.width=sheet.width;
      plate.height=sheet.height;
      const ctx=plate.getContext('2d');
      ctx.fillStyle='rgb(200,200,200)';
      ctx.fillRect(0,0,plate.width,plate.height);
      ctx.scale(sheet.height/724,sheet.height/724);
      ctx.translate(724*face.column,0);
      paint((colour,x,y,rx,ry)=>{
        ctx.fillStyle=colour;
        ctx.beginPath();
        ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);
        ctx.fill();
      });
      const image=new Image();
      image.src=plate.toDataURL('image/png');
      await image.decode();
      return image;
    }
    // Centre of the red dot between two columns of the picture. The limit
    // leaves out brown eyes and flushed cheeks.
    function dotCentre(pixels,size,from=0,to=size) {
      let weight=0, sumX=0, sumY=0;
      for (let y=0; y<size; y++) for (let x=from; x<to; x++) {
        const i=4*((size-1-y)*size+x), red=pixels[i]-pixels[i+2];
        if (red<=120) continue;
        weight+=red; sumX+=red*x; sumY+=red*y;
      }
      return [sumX/weight,sumY/weight];
    }
    window.paintTools={ paintedPlate, dotCentre };
  });
}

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

test('the eyes stay on the listener through a head turn', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addPaintTools(page);
  const travel=await page.evaluate(async()=>{
    const { paintedPlate, dotCentre }=window.paintTools;
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const { headRadians, globeRadius }=await import('/js/face-engine/pose-units.mjs');
    const size=1448, pixelsPerUnit=2;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const face=faces.engineer;
    const [irisX,irisY,irisWidth,irisHeight]=face.irises[0];
    const dotY=irisY+irisHeight+11;

    // The reflection in a photographed eye moves less than the iris, and
    // the lashes cross it. Paint flat irises and one dot on the lower lid.
    const painted=await paintedPlate('crew',face,ellipse=>{
      for (const [x,y,rx,ry] of face.irises) ellipse('#000',x,y,rx,ry);
      ellipse('rgb(255,0,0)',irisX,dotY,2.5,2.5);
    });

    const draw=portraitCamera(gl,painted,true);
    await draw.loaded;
    const pixels=new Uint8Array(4*size*size);
    const at=(x,y)=>4*((size-1-y)*size+x);
    function luma(x,y) {
      const i=at(x,y);
      return .3*pixels[i]+.59*pixels[i+1]+.11*pixels[i+2];
    }
    // The middle between the two rims on one row: the longest dark run.
    function irisCentre(y,near) {
      const reach=25*pixelsPerUnit, rim=62;
      let start=null, widest=[0,0];
      for (let x=near-reach; x<=near+reach+1; x++) {
        const dark=x<=near+reach && luma(x,y)<rim;
        if (dark) start??=x;
        else if (start!==null) {
          if (x-start>widest[1]-widest[0]) widest=[start,x];
          start=null;
        }
      }
      return widest[1]-widest[0]>20 ? (widest[0]+widest[1]-1)/2 : null;
    }
    // Distance from the dot on the lid to the iris, along the turn.
    function gap(turn) {
      draw(face,{turn});
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const [dotX,dotRow]=dotCentre(pixels,size);
      const middle=Math.round(dotRow-pixelsPerUnit*(dotY-irisY));
      const centres=[];
      // The lower half of the iris is clear of the upper lid's shadow.
      for (let y=middle-2; y<=middle+10; y++) {
        const centre=irisCentre(y,Math.round(dotX));
        if (centre!==null) centres.push(centre);
      }
      centres.sort((a,b)=>a-b);
      return centres[centres.length>>1]-dotX;
    }
    const turn=.45;
    const measured=gap(-turn)-gap(turn);
    draw.dispose();
    // The rim of a turned disc is foreshortened, so it moves a little
    // less than the centre of the iris. The dot on the lid lies two
    // millimetres behind the eye, which adds up to a sixth.
    const rim=Math.cos(Math.asin(1/globeRadius));
    const needed=2*pixelsPerUnit*globeRadius*irisWidth*Math.sin(turn*headRadians.turn)*rim;
    return { measured, needed };
  });
  test.skip(!travel,'The still player has no skeletal animation.');
  expect(travel.measured/travel.needed,JSON.stringify(travel)).toBeGreaterThan(.95);
  expect(travel.measured/travel.needed,JSON.stringify(travel)).toBeLessThan(1.2);
});

test('the head turns over the neck, not around the temple', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addPaintTools(page);
  const people=await page.evaluate(async()=>{
    const { paintedPlate, dotCentre }=window.paintTools;
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const size=1024, pixelsPerUnit=size/724;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const people=[];
    for (const [person,face] of Object.entries(faces)) {
      // One dot between the eyes and one on the hair at the back of the
      // head, 30 units inside its outline and about as high as the brow.
      const front=[face.ridge[0],face.irises[0][1]];
      const [row,edge]=face.outline.reduce((a,b)=>Math.abs(b[0]-180)<Math.abs(a[0]-180)?b:a);
      const back=[edge+30,row];
      const plate=await paintedPlate(person==='hana'?'hana':'crew',face,ellipse=>{
        for (const [x,y] of [front,back]) ellipse('rgb(255,0,0)',x,y,5,5);
      });
      const draw=portraitCamera(gl,plate,true);
      await draw.loaded;
      const middle=Math.round(pixelsPerUnit*(front[0]+back[0])/2);
      function columns(turn) {
        draw(face,{turn});
        const pixels=new Uint8Array(4*size*size);
        gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return { back:dotCentre(pixels,size,0,middle)[0], front:dotCentre(pixels,size,middle)[0] };
      }
      const left=columns(-.3), right=columns(.3);
      draw.dispose();
      people.push({ person, back:(right.back-left.back)/pixelsPerUnit, front:(right.front-left.front)/pixelsPerUnit });
    }
    return people;
  });
  test.skip(!people,'No WebGL2 device for the live portrait.');
  expect(people).toHaveLength(4);
  // The back of the skull lies about as deep as the neck on which it turns. So
  // the face goes to the side and the hair at the back almost stays, in both
  // directions alike. If it came along, the whole head would slide like a card.
  for (const {person,back,front} of people) {
    const travel=`${person}: back ${back.toFixed(1)}, front ${front.toFixed(1)} units`;
    expect.soft(front,travel).toBeGreaterThan(10);
    expect.soft(Math.abs(back/front),travel).toBeLessThan(.3);
  }
});

for (const compact of [false,true]) {
  test('the chest breathes inside a frame that never moves on '+(compact?'compact':'full')+' portraits', async ({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/games/stargazer/');
    const changes=await page.evaluate(async compact=>{
      const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
      const { faces }=await import('/js/voidbound/crew-geometry.mjs');
      const size=724, face=faces.captain;
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:true});
      if (!gl) return null;
      const image=new Image();
      image.src='/assets/voidbound/crew.webp';
      await image.decode();
      const draw=portraitCamera(gl,image,false,compact);
      await draw.loaded;
      function picture(pose) {
        draw(face,pose);
        const pixels=new Uint8Array(4*size*size);
        gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      }
      // The interview camera shrinks the portrait about this point.
      const onCanvas=p=>420+(p-420)*(1-48/420);
      const box=([x,y],width,height)=>(X,Y)=>
        Math.abs(X-onCanvas(x))<width/2 && Math.abs(Y-onCanvas(y))<height/2;
      const [throatX,throatY]=face.throat;
      const chest=box([throatX,throatY+140],60,40), cabin=box([40,300],40,40);
      const border=(X,Y)=>Math.min(X,Y,size-1-X,size-1-Y)<8;
      const anywhere=()=>true;
      function changed(a,b,inside,threshold=0) {
        let count=0;
        for (let i=0;i<a.length;i+=4) {
          const X=i/4%size, Y=size-1-Math.floor(i/4/size);
          if (inside(X,Y) && [0,1,2].some(c=>Math.abs(a[i+c]-b[i+c])>threshold)) count++;
        }
        return count;
      }
      const [out,full]=[picture({breath:0}),picture({breath:1})];
      const [back,forward]=[picture({lean:-.6}),picture({lean:.6})];
      const report={
        chest:changed(out,full,chest,12),
        breathing:{border:changed(out,full,border),cabin:changed(out,full,cabin)},
        leaning:{border:changed(back,forward,border),cabin:changed(back,forward,cabin)},
        rest:changed(picture({}),picture({breath:.5}),anywhere),
      };
      draw.dispose();
      return report;
    },compact);
    test.skip(!changes,'No WebGL2 device for the live portrait.');
    expect(changes.chest,'chest pixels that move with a breath').toBeGreaterThan(300);
    expect(changes.breathing).toEqual({border:0,cabin:0});
    expect(changes.leaning).toEqual({border:0,cabin:0});
    expect(changes.rest,'half a breath is the resting pose').toBe(0);
  });
}

test('the throat follows a turn and the collar stays', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const changes=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const size=724, headroom=48, face=faces.captain;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const image=new Image();
    image.src='/assets/voidbound/crew.webp';
    await image.decode();
    const draw=portraitCamera(gl,image,true);
    await draw.loaded;
    function picture(turn) {
      draw(face,{turn});
      const pixels=new Uint8Array(4*size*size);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    const left=picture(-.3), right=picture(.3);
    // Bare throat spans these columns on the plate in the upper half of
    // the stretch between the jaw line and the collar.
    const columns=[330,470];
    function changed(top,bottom,threshold) {
      let count=0;
      for (let y=Math.round(top)+headroom;y<bottom+headroom;y++) for (let x=columns[0];x<columns[1];x++) {
        const i=4*((size-1-y)*size+x);
        if ([0,1,2,3].some(c=>Math.abs(left[i+c]-right[i+c])>threshold)) count++;
      }
      return count;
    }
    const jawLine=face.throat[1];
    const report={
      throat:changed(jawLine+16,(jawLine+face.collar)/2,12),
      // The torso is a grid. A cell that starts on the throat carries a
      // trace of its motion past the collar, too little to see.
      collar:changed(face.collar+10,face.collar+40,3),
    };
    draw.dispose();
    return report;
  });
  test.skip(!changes,'No WebGL2 device for the live portrait.');
  expect(changes.throat,'throat pixels that move with the turn').toBeGreaterThan(150);
  expect(changes.collar,'collar pixels that move with the turn').toBe(0);
});

// The outline of the far jaw and the neck, read from the film portrait,
// which is transparent around the person.
async function addOutlineTools(page) {
  await page.evaluate(()=>{
    const size=724, headroom=48;
    // Calls visit with the outline of every person in every pose, on the
    // full and the compact mesh. Returns null without WebGL2.
    async function outlines(poses,visit) {
      const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
      const { faces }=await import('/js/voidbound/crew-geometry.mjs');
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
      if (!gl) return null;
      const reports=[];
      for (const sheet of ['crew','hana']) {
        const image=new Image();
        image.src='/assets/voidbound/'+sheet+'.webp';
        await image.decode();
        for (const compact of [false,true]) {
          const draw=portraitCamera(gl,image,true,compact);
          await draw.loaded;
          for (const [person,face] of Object.entries(faces)) {
            if ((person==='hana')!==(sheet==='hana')) continue;
            for (const pose of poses) {
              draw(face,pose);
              const pixels=new Uint8Array(4*size*size);
              gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
              reports.push({person,compact,pose,...visit(outline(pixels,face))});
            }
          }
          draw.dispose();
        }
      }
      return reports;
    }
    function outline(pixels,face) {
      const [throatX,throatY]=face.throat;
      const opacity=(x,y)=>pixels[4*((size-1-y)*size+x)+3];
      // The first column outside the person, going right from the neck.
      function edge(y) {
        let x=throatX-27;
        while (x<size && opacity(x,y)>127) x++;
        return x;
      }
      // The widest clear stretch of a row between two covered ones. Loose
      // strands beside the hair cover less than `solid` pixels in a row.
      function widestGap(y,from,to) {
        const solid=8;
        let widest=0, clear=0, covered=0, inside=false;
        for (let x=from;x<to;x++) {
          if (opacity(x,y)<=200) { clear++; covered=0; continue; }
          if (++covered<solid) continue;
          if (inside) widest=Math.max(widest,clear);
          inside=true;
          clear=0;
        }
        return widest;
      }
      // Going up the neck, the jaw starts where the edge leaps outwards.
      const bareNeck=throatY+headroom+20, neckEdge=edge(bareNeck);
      let jaw=bareNeck;
      while (edge(jaw)<neckEdge+9) {
        if (--jaw<throatY-headroom) throw new Error('No jaw above the neck');
      }
      // From the upper lids to the upper lip, inside every outline.
      const [[left,eyeLine],[right]]=face.irises;
      const features={ left, right, top:Math.round(eyeLine)+headroom-30, bottom:Math.round(face.lips[1])+headroom-20 };
      const [cornerX,cornerY]=face.eyes[1].at(-1);
      const farEye=[Math.round(cornerX),Math.round(cornerY)+headroom];
      return { opacity, edge, widestGap, jaw, features, farEye };
    }
    window.outlineTools={ outlines };
  });
}

const outlineName=({person,compact,pose})=>person+(compact?' compact ':' full ')+JSON.stringify(pose);

// The furthest that a head comes round to the player and lowers its chin.
const towardPlayer={turn:-.4,nod:.42,incline:-1};
// The furthest that one turns away on the exercise's board, to think.
const lookingAway={turn:-.69,nod:.3,incline:-1};

test('no background opens between the face and the hair in any turn', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addOutlineTools(page);
  const reports=await page.evaluate(([towardPlayer,lookingAway])=>{
    const poses=[{},{turn:.3},{turn:.43},{turn:.41,nod:.25,blink:1},{turn:-.45},towardPlayer,lookingAway];
    return window.outlineTools.outlines(poses,({widestGap,farEye:[cornerX,cornerY]})=>{
      // Skin on the left and hair on the right, from the forehead down to
      // the cheekbone. Lower down single locks hang free.
      let widest=0;
      for (let y=cornerY-110;y<cornerY+30;y++) widest=Math.max(widest,widestGap(y,cornerX-60,cornerX+24));
      return { widest };
    });
  },[towardPlayer,lookingAway]);
  test.skip(!reports,'No WebGL2 device for the live portrait.');
  expect(reports).toHaveLength(4*2*7);
  for (const report of reports) {
    // At the wider turn the outermost strands leave the forehead's edge.
    const limit=report.pose.turn>.4 ? 5 : 3;
    expect.soft(report.widest,outlineName(report)+' clear pixels in a row').toBeLessThanOrEqual(limit);
  }
});

test('hair lies behind the whole rim of the ear', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addOutlineTools(page);
  const reports=await page.evaluate(towardPlayer=>{
    return window.outlineTools.outlines([{},{turn:.3},{turn:-.3},{turn:-.45,nod:.25},{turn:-.45,nod:-.25},towardPlayer],({opacity,widestGap,farEye:[cornerX,cornerY]})=>{
      // Hair on the left and the ear on the right, from its top to the lobe.
      // Below the last lock the room may show between its strands and the lobe.
      const covers=y=>{
        let pixels=0;
        for (let x=0;x<cornerX-180;x++) if (opacity(x,y)>200) pixels++;
        return pixels;
      };
      const top=cornerY-10;
      let end=top;
      while (end<cornerY+130 && covers(end+8)>.6*covers(top)) end++;
      let widest=0;
      for (let y=top;y<end;y++) widest=Math.max(widest,widestGap(y,0,cornerX-180));
      return { widest };
    });
  },towardPlayer);
  test.skip(!reports,'No WebGL2 device for the live portrait.');
  // Malik's hair ends above his ear, and Mara wears a headset over hers.
  const covered=reports.filter(({person})=>person==='hana' || person==='captain');
  expect(covered).toHaveLength(2*2*6);
  for (const report of covered) {
    // One pixel is a soft edge between two locks.
    expect.soft(report.widest,outlineName(report)+' clear pixels in a row').toBeLessThanOrEqual(1);
  }
});

test('the hair ends in a narrow edge, without a haze around it', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addOutlineTools(page);
  const reports=await page.evaluate(()=>{
    return window.outlineTools.outlines([{},{turn:-.3,nod:.2}],({opacity,farEye:[cornerX]})=>{
      // Down each column over the head, the pixels that are neither clear
      // nor covered before the hair begins.
      const hazy=[];
      for (let x=cornerX-250;x<cornerX-20;x++) {
        let haze=0, y=0;
        while (y<400 && opacity(x,y)<230) if (opacity(x,y++)>12) haze++;
        hazy.push(haze);
      }
      return { typical:hazy.sort((a,b)=>a-b)[hazy.length>>1] };
    });
  });
  test.skip(!reports,'No WebGL2 device for the live portrait.');
  expect(reports).toHaveLength(4*2*2);
  for (const report of reports) {
    expect.soft(report.typical,outlineName(report)+' hazy pixels').toBeLessThanOrEqual(6);
  }
});

test('no light of the cabin floats on the skin of Minho’s temple', async ({page})=>{
  await page.goto('/games/stargazer/');
  const bluest=await page.evaluate(async()=>{
    const image=new Image();
    image.src='/assets/voidbound/crew.webp';
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width; canvas.height=image.height;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    // Bare skin between the sideburn and the corner of the eye, and the
    // sideburn's end above the edge of the jaw.
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const left=image.height*faces.captain.column, unit=image.height/724;
    return [[246,240,30,34],[245,350,10,22]].map(([x,y,w,h])=>{
      const data=ctx.getImageData(left+x*unit,y*unit,w*unit,h*unit).data;
      let most=-255;
      for (let i=0;i<data.length;i+=4) most=Math.max(most,data[i+2]-data[i]);
      return most;
    });
  });
  for (const blue of bluest) expect(blue,'blue over red').toBeLessThan(40);
});

test('the far jaw ends in one edge', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addOutlineTools(page);
  const reports=await page.evaluate(towardPlayer=>{
    const poses=[{},{turn:-.27},{turn:-.41,nod:-.25},{turn:-.45},{nod:-.21},{nod:-.29},{nod:-.29,turn:-.35},towardPlayer];
    const rise=40;
    return window.outlineTools.outlines(poses,({opacity,edge,jaw})=>{
      // The underside of the chin also stands beside the neck, across a
      // notch. It is the jaw itself: the skin goes on right above it.
      function hangsFromJaw(x,y) {
        let most=opacity(x,y);
        for (let up=1;up<=8;up++) {
          const above=opacity(x,y-up);
          if (above<most-rise) return false;
          most=Math.max(most,above);
        }
        return true;
      }
      function hasSecondEdge(y) {
        const start=edge(y);
        let least=255;
        for (let x=start;x<=start+16;x++) {
          least=Math.min(least,opacity(x,y));
          if (opacity(x,y)>least+rise && !hangsFromJaw(x,y)) return true;
        }
        return false;
      }
      // Rows with a second edge, counted from the jaw line downwards.
      const rows=Array.from({length:78},(_,i)=>i-70);
      return { doubled:rows.filter(row=>hasSecondEdge(jaw+row)) };
    });
  },towardPlayer);
  test.skip(!reports,'No WebGL2 device for the live portrait.');
  expect(reports).toHaveLength(4*2*8);
  for (const report of reports) {
    // Mara's loose curls hang beside her cheek and end above the jaw.
    const top=report.person==='engineer' ? -24 : -70;
    const doubled=report.doubled.filter(row=>row>=top);
    // On the coarse mesh one row of this pose crosses the notch between
    // Minho's neck and the very tip of his beard, with little skin above it.
    const notch=report.person==='captain' && report.compact && report.pose.nod===-.29 && report.pose.turn===-.35;
    expect.soft(doubled.length,outlineName(report)+' rows with a second edge: '+doubled).toBeLessThanOrEqual(notch ? 1 : 0);
  }
});

test('no point between the eyes and the mouth is see-through in a turn or a blink', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addOutlineTools(page);
  const reports=await page.evaluate(towardPlayer=>{
    const poses=[{turn:-.45},{turn:.41,nod:.25,blink:1},{turn:-.41,nod:-.25,jaw:.55,mandible:.48,wide:.8,smile:.5},towardPlayer];
    return window.outlineTools.outlines(poses,({opacity,features})=>{
      const { left, right, top, bottom }=features, holes=[];
      for (let y=top;y<bottom;y++) for (let x=Math.ceil(left);x<right;x++) {
        if (opacity(x,y)<250) holes.push([x,y]);
      }
      return { holes };
    });
  },towardPlayer);
  test.skip(!reports,'No WebGL2 device for the live portrait.');
  expect(reports).toHaveLength(4*2*4);
  for (const report of reports) {
    expect.soft(report.holes.length,outlineName(report)+' see-through pixels, first at '+report.holes[0]).toBe(0);
  }
});

test('the neck keeps its width up to the jaw', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  await addOutlineTools(page);
  const reports=await page.evaluate(()=>{
    const poses=[{nod:-.21},{nod:-.3},{nod:-.3,turn:.3},{turn:-.41,nod:-.25}];
    return window.outlineTools.outlines(poses,({edge,jaw})=>{
      const lower=edge(jaw+34);
      const upper=Array.from({length:30},(_,i)=>edge(jaw+2+i));
      return { cutBack:lower-Math.min(...upper) };
    });
  });
  test.skip(!reports,'No WebGL2 device for the live portrait.');
  expect(reports).toHaveLength(4*2*4);
  for (const report of reports) {
    // Mara's neck leans by up to four pixels over this height.
    expect.soft(report.cutBack,outlineName(report)+' pixels cut off the neck').toBeLessThanOrEqual(4);
  }
});

test('the cloth reaches the bottom of the film portrait in every pose', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const rows=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const size=724, left=250, width=230;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
    if (!gl) return null;
    const image=new Image();
    image.src='/assets/voidbound/crew.webp';
    await image.decode();
    const rows=[];
    for (const compact of [false,true]) {
      const draw=portraitCamera(gl,image,true,compact);
      await draw.loaded;
      for (const pose of [{},{breath:0},{breath:1},{lean:-.6},{lean:.6}]) {
        draw(faces.captain,pose);
        const pixels=new Uint8Array(4*width);
        gl.readPixels(left,0,width,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        rows.push({compact,pose,opacity:[...pixels].filter((_,i)=>i%4===3)});
      }
      draw.dispose();
    }
    return rows;
  });
  test.skip(!rows,'No WebGL2 device for the live portrait.');
  for (const {compact,pose,opacity} of rows) {
    const rest=rows.find(row=>row.compact===compact);
    expect(Math.min(...rest.opacity)).toBeGreaterThan(0);
    const change=Math.max(...opacity.map((alpha,i)=>Math.abs(alpha-rest.opacity[i])));
    // One level of 255 is rounding.
    expect(change,(compact?'compact ':'full ')+JSON.stringify(pose)).toBeLessThanOrEqual(1);
  }
});

// A shoulder moves a fraction of a pixel per frame. An outline that is cut
// off or badly filtered stands still and then jumps by a whole pixel.
test('the shoulder line glides', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/games/stargazer/');
  const portraits=await page.evaluate(async()=>{
    const { portraitCamera }=await import('/js/voidbound/crew-actor.mjs');
    const { faces }=await import('/js/voidbound/crew-geometry.mjs');
    const size=400, steps=60, reports=[];
    for (const sheet of ['crew','hana']) {
      const image=new Image();
      image.src='/assets/voidbound/'+sheet+'.webp';
      await image.decode();
      for (const isolate of [false,true]) {
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=size;
        const gl=canvas.getContext('webgl2',{alpha:isolate,depth:true,antialias:true});
        if (!gl) return null;
        const draw=portraitCamera(gl,image,isolate);
        await draw.loaded;
        // Both sides of the chest below the head, in portrait units.
        const shoulders=[];
        for (let Y=0;Y<size;Y++) for (let X=0;X<size;X++) {
          let x=(X+.5)*724/size, y=(Y+.5)*724/size;
          if (isolate) y-=48;
          else [x,y]=[x,y].map(p=>420+(p-420)/(1-48/420));
          if (y>480 && (x<150 || x>600)) shoulders.push(4*((size-1-Y)*size+X));
        }
        for (const [person,face] of Object.entries(faces)) {
          if ((person==='hana')!==(sheet==='hana')) continue;
          let first, last, jump=0;
          const largest=(a,b)=>{
            let change=0;
            for (const at of shoulders) for (let c=0;c<4;c++) change=Math.max(change,Math.abs(a[at+c]-b[at+c]));
            return change;
          };
          for (let i=0;i<=steps;i++) {
            draw(face,{breath:.34+.32*i/steps});
            const pixels=new Uint8Array(4*size*size);
            gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            if (last) jump=Math.max(jump,largest(pixels,last));
            first??=pixels;
            last=pixels;
          }
          reports.push({person,isolate,jump,travel:largest(first,last)});
        }
        draw.dispose();
      }
    }
    return reports;
  });
  test.skip(!portraits,'No WebGL2 device for the live portrait.');
  expect(portraits).toHaveLength(8);
  for (const {person,isolate,jump,travel} of portraits) {
    const name=person+(isolate?' in the film':' in the interview');
    expect.soft(travel,name+' lifts the shoulders').toBeGreaterThan(24);
    expect.soft(jump,name+' largest step').toBeLessThanOrEqual(24);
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

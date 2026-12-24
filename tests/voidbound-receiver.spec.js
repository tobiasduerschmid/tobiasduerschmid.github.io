const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

test('the captain answers Sophia on the private channel before addressing the ship', async ({ page }) => {
  // Exercise a real continuous handoff, including the reduced-motion path
  // where no animation frame can be relied on to change the chapter. The lines
  // play at their own pace, which takes most of the usual half a minute.
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const button = name => page.getByRole('button', { name, exact:true });
  const room = page.getByRole('dialog', { name:'Private channel' });
  const ship = page.getByRole('dialog', { name:'Twelve seconds' });
  const order = ship.getByText(/All hands, brace for the jump/);
  await button('Play intro').click();
  await button('Pause').click();
  for (let i=0; i<3; i++) await button('Next scene').click();
  await expect(room).toBeVisible();
  await button('Resume').click();
  await expect(room.getByText(/What might be waiting for us there/)).toBeVisible({ timeout:12000 });
  await expect(room.getByText(/Let’s go and find out/)).toBeVisible({ timeout:12000 });
  await expect(room.locator('[data-speaker="captain"]')).toHaveCount(0);
  await expect(order).toBeVisible();
  await page.mouse.move(50,50);
  await button('Pause').click();
  await button('Previous scene').click();
  await expect(room).toBeVisible();
  await button('Next scene').click();
  await expect(order).toBeVisible();
  await expect(ship.getByText(/Let’s go and find out/)).not.toBeVisible();
});

// Capture both close-ups at their common camera scale. Sample this
// browser's own output so the checks need no device-specific bitmaps.
// At zoom 1 a pixel is one texel of the photograph.
async function prepareCamera(page,zoom=1) {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no skeletal animation.');
  return page.evaluateHandle(async zoom => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const actors = await createCloseups();
    const stage = document.createElement('div');
    const camera = createVista(() => {},1680*zoom);
    const frame = document.createElement('canvas');
    frame.width = 920*zoom;
    frame.height = 757*zoom;
    const ctx = frame.getContext('2d', { willReadFrequently:true });

    return async (id,seconds,time) => {
      const shot = { ...prologue.find(s => s.id === id) };
      if (id === 'crossing') shot.scene = 'signal';
      const pose = { ...actors.receiver(shot,time), nod:0, incline:0 };
      while (!camera(stage,shot.scene,seconds,0,undefined,pose)) {
        if (camera.needsFallback()) throw new Error(shot.title+' could not render');
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(stage.querySelector('canvas'),-752*zoom,0,1672*zoom,941*zoom);
      return ctx;
    };
  },zoom);
}

test('the private reply moves Minho’s own mouth without pulling his ear or fingers', async ({ page }) => {
  const camera = await prepareCamera(page);
  const [lips, fingers, receiver, nose] = await camera.evaluate(async render => {
    // Hold the lighting and angle fixed while he pronounces a vowel.
    async function capture(time) {
      const ctx = await render('crossing',14,time);
      return [[327,350,102,52],[545,316,140,85],[555,210,40,52],[316,282,65,35]]
        .map(box => ctx.getImageData(...box).data);
    }
    const rest = await capture(1.65);
    const vowel = await capture(1.2);
    return rest.map((pixels,i) => pixels.reduce((n,v,j) => n+(Math.abs(v-vowel[i][j])>15),0));
  });
  expect(lips).toBeGreaterThan(500);
  expect(fingers).toBe(0);
  expect(receiver).toBe(0);
  expect(nose).toBe(0);
});

function trackLandmarks(camera,scene,times,points) {
  return camera.evaluate(async (render,{scene,times,points}) => {
    async function capture(seconds) {
      const ctx = await render(scene,seconds,-1);
      return ctx.getImageData(0,0,920,757).data;
    }
    const first = await capture(0);
    // Track a 15-pixel patch around each landmark. Green is least
    // affected by the changing red emergency lights on the skin.
    function locate(frame,x,y) {
      let best = Infinity, offset;
      for (let dy=-18; dy<=18; dy++) for (let dx=-18; dx<=18; dx++) {
        let error = 0;
        for (let v=y-7; v<=y+7; v++) for (let u=x-7; u<=x+7; u++) {
          const p = (920*v+u)*4+1;
          error += (first[p]-frame[p+(920*dy+dx)*4])**2;
        }
        if (error < best) { best = error; offset = [dx,dy]; }
      }
      return offset;
    }
    const samples = [];
    for (const t of times) {
      const frame = await capture(t);
      samples.push(Object.fromEntries(Object.entries(points).map(([name,[x,y]]) =>
        [name,locate(frame,x,y)])));
    }
    return samples;
  },{scene,times,points});
}

test('the captain listens on the private channel without rocking his head and wrist', async ({ page }) => {
  const camera = await prepareCamera(page);
  const samples = await trackLandmarks(camera,'distress',[0,1.5,2.7,4.5,6,7.6,9,10.7,12.2,13.7],{
    nose:[342,300], grip:[626,314], receiver:[560,245],
  });
  // At this scale the earpiece light is about ten pixels wide. He
  // looks up when Sophia speaks, but the grip should stay within it.
  for (const key of ['nose','grip','receiver']) {
    const heights = samples.map(frame => frame[key][1]);
    const travel = Math.max(...heights)-Math.min(...heights);
    expect(travel,key).toBeLessThan(10);
    expect(travel,key).toBeGreaterThan(1);
  }
  for (const {grip,receiver} of samples) {
    expect(Math.hypot(grip[0]-receiver[0],grip[1]-receiver[1])).toBeLessThan(3);
  }
});

test('Mara’s hand, headset and hair go with her head, while her other palm stays on the console', async ({ page }) => {
  const camera = await prepareCamera(page);
  // Reading, looking up, looking for the backup, both ends of the “no”, the
  // log, and the captain again.
  const motions = await trackLandmarks(camera,'air-loss',[1.4,3.95,6.35,7.95,8.1,9.15,11.85,14.15],{
    knuckle:[291,307], radio:[296,276], hair:[207,212], bun:[285,60], nose:[420,271],
    cuff:[197,603], sleeve:[187,621],
    palm:[792,634], thumb:[703,677], nail:[797,704],
  });
  const separation = ([x,y],[u,v]) => Math.hypot(x-u,y-v);
  const report = JSON.stringify(motions);
  expect(Math.max(...motions.map(m => Math.hypot(...m.nose))),report).toBeGreaterThan(12);
  expect(Math.max(...motions.map(m => Math.hypot(...m.radio))),report).toBeGreaterThan(8);
  for (const {knuckle,radio,hair,bun,cuff,sleeve,palm,thumb,nail} of motions) {
    expect(separation(knuckle,radio),report).toBeLessThan(2.5);
    // A solid head that turns and leans by a few degrees shifts these
    // against each other by no more than that: the bun sits 216 pixels
    // above the headset. Curls arrive a moment later.
    // The hair falls away behind the cup, so it travels a little less.
    expect(separation(hair,radio),report).toBeLessThan(12);
    expect(separation(bun,radio),report).toBeLessThan(12);
    // Cloth either side of the seam must stay together, even when the
    // wrist follows a head turn.
    expect(separation(cuff,sleeve),report).toBeLessThan(2.5);
    for (const anchor of [palm,thumb,nail]) expect(Math.hypot(...anchor),report).toBeLessThan(1.5);
  }
});

test('Mara’s headset sits on her head even while she shakes it', async ({ page }) => {
  const camera = await prepareCamera(page);
  // The middle of a swing of her “no”, where a headset that came late would be
  // farthest from its place.
  const swing = 8.25, light = [296,276];
  const [{ radio }] = await trackLandmarks(camera,'air-loss',[swing],{ radio:light });
  // Where a solid head takes the light on the front of the cup from the first
  // picture, with which the tracker compares.
  const carried = await page.evaluate(async ({ swing,light }) => {
    const [{ receiverPerformance },{ receiverMeasurements },{ receiverRig,camera,focus,lens }] =
      await Promise.all(['receiver-actor','receiver-geometry','receiver-rig'].map(name => import('/js/voidbound/'+name+'.mjs')));
    const mara = receiverMeasurements('blackout'), { center, radii } = mara.receiver, rig = receiverRig(mara);
    const [x,y,z] = camera([...light,center[2]+radii[2]]);
    const [from,to] = [0,swing].map(seconds => {
      const { skull } = rig(receiverPerformance('blackout',seconds).body);
      const [X,Y,Z] = [0,1,2].map(i => skull[i]*x+skull[i+4]*y+skull[i+8]*z+skull[i+12]);
      return [X,Y].map((v,i) => focus[i]+(v-focus[i])*lens/(lens-Z));
    });
    return [to[0]-from[0],to[1]-from[1]];
  },{ swing,light });
  expect(Math.hypot(...carried),'she moves her head').toBeGreaterThan(6);
  expect(Math.hypot(radio[0]-carried[0],radio[1]-carried[1]),`${radio} instead of ${carried}`).toBeLessThan(1.5);
});

test('a large figure keeps looking at the same point while the head turns', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const eye = await page.evaluate(async () => {
    const { createReceiver } = await import('/js/voidbound/receiver-actor.mjs');
    const { facing } = await import('/js/face-engine/neck.mjs');
    const { compile } = await import('/js/voidbound/shader-program.mjs');
    const { globeRadius } = await import('/js/face-engine/pose-units.mjs');
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const gl = canvas.getContext('webgl2',{ depth:true,antialias:true });
    if (!gl) return null;

    // Paint a flat black iris over one of Mara's eyes.
    const [irisX,irisY,irisWidth,irisHeight] = [364,229,7.1,7.7];
    const plate = document.createElement('canvas');
    plate.width = 1672;
    plate.height = 941;
    const ctx = plate.getContext('2d');
    ctx.fillStyle = 'rgb(200,200,200)';
    ctx.fillRect(0,0,plate.width,plate.height);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(752+irisX,irisY,irisWidth,irisHeight,0,0,2*Math.PI);
    ctx.fill();
    const texture = gl.createTexture();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plate);
    gl.generateMipmap(gl.TEXTURE_2D);

    // Hold the gaze, the lids and the face still, and undo the turn of the
    // skull in the picture. What still moves is the eye in its socket.
    const names = new Map();
    const locate = gl.getUniformLocation.bind(gl);
    gl.getUniformLocation = (program,name) => {
      const location = locate(program,name);
      if (location) names.set(location,name);
      return location;
    };
    const held = { eyes:[0,0,0,0], action:[0,0,0,0], emotion:[0,0,0,0], lidTarget:[0] };
    for (const method of ['uniform4fv','uniform4f','uniform1f']) {
      const send = gl[method].bind(gl);
      gl[method] = (location,...values) => {
        const still = held[names.get(location)];
        if (!still) send(location,...values);
        else if (method === 'uniform4fv') send(location,still);
        else send(location,...still);
      };
    }
    let turned;
    const sendBone = gl.uniformMatrix4fv.bind(gl);
    gl.uniformMatrix4fv = (location,transpose,bone) => {
      if (names.get(location) !== 'skull') return sendBone(location,transpose,bone);
      turned = facing(bone.slice(8,11));
      sendBone(location,transpose,[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    };

    const draw = createReceiver(gl,compile);
    const zoom = 8, { width, height } = canvas;
    const pixels = new Uint8Array(4*width*height);
    function look(seconds) {
      gl.viewport(width/2-zoom*(752+irisX),height/2-zoom*(941-irisY),zoom*1672,zoom*941);
      gl.clear(gl.COLOR_BUFFER_BIT);
      draw(seconds,new Map([['blackout',texture]]),'blackout',{});
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      // The middle between the two rims, on rows clear of both lids. A
      // shade remains on the white where the painted iris was, so follow
      // the black outwards and stop well below that shade.
      const centres = [];
      for (let row=height/2-20; row<=height/2+4; row+=4) {
        const black = x => pixels[4*(row*width+x)+1] < 30;
        let from = width/2, to = width/2;
        while (black(from-1)) from--;
        while (black(to+1)) to++;
        centres.push((from+to)/2);
      }
      centres.sort((a,b) => a-b);
      return { yaw:turned[0], iris:centres[centres.length>>1] };
    }
    const views = Array.from({ length:32 },(_,i) => look(i/2)).sort((a,b) => a.yaw-b.yaw);
    const left = views[0], right = views.at(-1);
    // The rim of a turned disc is foreshortened and moves a little less
    // than the centre of the iris.
    const rim = Math.cos(Math.asin(1/globeRadius));
    return {
      turn:right.yaw-left.yaw,
      measured:left.iris-right.iris,
      needed:zoom*globeRadius*irisWidth*rim*(Math.sin(right.yaw)-Math.sin(left.yaw)),
    };
  });
  test.skip(!eye,'The still player has no skeletal animation.');
  const report = JSON.stringify(eye);
  expect(eye.turn,report).toBeGreaterThan(.05);
  expect(eye.measured/eye.needed,report).toBeGreaterThan(.9);
  expect(eye.measured/eye.needed,report).toBeLessThan(1.1);
});

// A pattern inside one texel cannot show at one pixel per unit. Three
// pixels resolve it, like the film on a large screen.
const closeZoom = 3;

// Photograph one shot at several film times. Return each box, given in
// units of the photograph, as rows of [r,g,b].
async function closeUps(page,id,times,boxes) {
  const camera = await prepareCamera(page,closeZoom);
  return camera.evaluate(async (render,{id,times,boxes,zoom}) => {
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const pictures = [];
    for (const time of times) {
      const ctx = await render(id,sceneTime(id,timing(id).lead/1000+time),-1);
      pictures.push(boxes.map(([x,y,width,height]) => {
        const { data, width:row } = ctx.getImageData(x*zoom,y*zoom,width*zoom,height*zoom);
        return Array.from({ length:height*zoom },(_,j) => Array.from({ length:row },(_,i) =>
          [...data.slice(4*(j*row+i),4*(j*row+i)+3)]));
      }));
    }
    return pictures;
  },{id,times,boxes,zoom:closeZoom});
}

const mean = values => values.reduce((sum,v) => sum+v,0)/values.length;
const brightness = pixels => pixels.map(row => row.map(mean));

// Lay all texels of a box on top of each other, each pixel relative to the
// texel-sized patch around it. Edges and shades that belong to the picture
// cancel out. A piece that every texel repeats stays.
function repeatedContrast(pixels) {
  const phases = Array.from({ length:closeZoom**2 },() => []);
  const light = brightness(pixels);
  for (let y=1; y<light.length-1; y++) for (let x=1; x<light[y].length-1; x++) {
    const patch = light.slice(y-1,y+2).flatMap(row => row.slice(x-1,x+2));
    phases[y%closeZoom*closeZoom+x%closeZoom].push(light[y][x]-mean(patch));
  }
  const average = phases.map(mean);
  return Math.max(...average)-Math.min(...average);
}

test('nothing is repeated where a hand uncovers what is behind it', async ({ page }) => {
  const minho = await closeUps(page,'distress',[1.8,3.3],[[652,272,6,5],[692,322,6,5]]);
  const mara = await closeUps(page,'air-loss',[5.3,6.6],[[274,311,5,5]]);
  for (const box of [...minho,...mara].flat()) expect(repeatedContrast(box)).toBeLessThan(1.5);
});

// The darkest unit in each row, averaged over the rows. A single dark
// strand counts little, a line along the whole edge counts fully.
function darkestAcross(pixels) {
  return mean(brightness(pixels).map(row =>
    Math.min(...row.slice(closeZoom-1).map((_,i) => mean(row.slice(i,i+closeZoom))))));
}

test('no dark line opens around the headset when she turns', async ({ page }) => {
  // From the hair to just inside the cup, wherever the turn takes its edge.
  const [ahead,...turned] = await closeUps(page,'air-loss',[.2,5.3,6.6],[[250,244,36,48]]);
  for (const [edge] of turned) expect(darkestAcross(edge)).toBeGreaterThan(darkestAcross(ahead[0])-6);
});

function colourSpread(pixels) {
  const colours = pixels.flat();
  const middle = [0,1,2].map(i => mean(colours.map(c => c[i])));
  return Math.sqrt(mean(colours.map(c => c.reduce((sum,v,i) => sum+(v-middle[i])**2,0))));
}

// A place that a single curl passes as the head moves, when it is there and
// when it has gone, with the plain room beside it.
const curls = [
  { id:'air-loss', there:-.9, gone:5.4, place:[187,108,5,22], room:[172,108,5,22] },
  { id:'distress', there:2.7, gone:6, place:[164,85,5,30], room:[150,85,5,30] },
];

for (const { id, there, gone, place, room } of curls) {
  test('single hairs go with the head and leave nothing behind in '+id, async ({ page }) => {
    const [[hair,wall],[left]] = await closeUps(page,id,[there,gone],[place,room]);
    const [curl,plain,rest] = [hair,wall,left].map(colourSpread);
    expect(curl).toBeGreaterThan(5*plain);
    expect(rest-plain).toBeLessThan(.15*(curl-plain));
  });
}

// How well the drawn picture shows the details of a photograph, from -1 to 1:
// one row for each time, one number for each box.
async function likeness(page,id,times,photograph,boxes) {
  const camera = await prepareCamera(page);
  return camera.evaluate(async (render,{id,times,photograph,boxes}) => {
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const image = new Image();
    image.src = '/assets/voidbound/'+photograph+'.webp';
    await image.decode();
    const plate = document.createElement('canvas').getContext('2d',{ willReadFrequently:true });
    plate.canvas.width = 920;
    plate.canvas.height = 757;
    plate.drawImage(image,-752,0);
    const details = (picture,box) => {
      const { data } = picture.getImageData(...box);
      const light = Array.from({ length:data.length/4 },(_,i) => data[4*i]+data[4*i+1]+data[4*i+2]);
      const mean = light.reduce((sum,v) => sum+v,0)/light.length;
      return light.map(v => v-mean);
    };
    const dot = (x,y) => x.reduce((sum,v,i) => sum+v*y[i],0);
    const rows = [];
    for (const time of times) {
      const drawn = await render(id,sceneTime(id,timing(id).lead/1000+time),-1);
      rows.push(boxes.map(box => {
        const [a,b] = [details(drawn,box),details(plate,box)];
        return dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b));
      }));
    }
    return rows;
  },{id,times,photograph,boxes});
}

test('beside Minho’s hair and before his uniform the room is the painted one', async ({ page }) => {
  // The frame of the window, a lamp behind a strand, and the edge of the desk.
  const rows = await likeness(page,'distress',[0,3,7],'signal',[[100,40,44,170],[664,168,40,56],[250,660,400,40]]);
  for (const [frame,lamp,desk] of rows) {
    expect(frame,JSON.stringify(rows)).toBeGreaterThan(.8);
    expect(lamp,JSON.stringify(rows)).toBeGreaterThan(.8);
    expect(desk,JSON.stringify(rows)).toBeGreaterThan(.9);
  }
});

// One of the large figures alone. The handle takes the seconds since its
// picture began, uniforms to hold still and a box, and returns the pixels of
// the box. DRAWING replaces the photograph and is drawn twice as large: 'eyes'
// are white with black irises in red skin, and a list of dots `[x, y, colour]`
// marks points of a gray figure.
async function largeFigure(page,scene,drawing) {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows one face.');
  return page.evaluateHandle(async ({scene,drawing}) => {
    const { createReceiver } = await import('/js/voidbound/receiver-actor.mjs');
    const { receiverMeasurements } = await import('/js/voidbound/receiver-geometry.mjs');
    const { compile } = await import('/js/voidbound/shader-program.mjs');
    const { prepareCharacterMaps } = await import('/js/voidbound/character-material.mjs');
    await prepareCharacterMaps();
    const zoom = drawing ? 2 : 1, size = { width:zoom*1672, height:zoom*941 };
    const canvas = Object.assign(document.createElement('canvas'),size);
    const gl = canvas.getContext('webgl2',{ depth:true,antialias:true });
    function painted(ground) {
      const ctx = Object.assign(document.createElement('canvas'),{ width:1672, height:941 }).getContext('2d');
      ctx.fillStyle = ground;
      ctx.fillRect(0,0,1672,941);
      ctx.translate(752,0);
      return ctx;
    }
    function dotted() {
      const ctx = painted('#303030');
      for (const [x,y,colour] of drawing) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(x,y,4.5,0,2*Math.PI);
        ctx.fill();
      }
      return ctx.canvas;
    }
    function flatEyes() {
      const ctx = painted('#c80000');
      const irises = [[364,229,7.1,7.7],[442,214,7.1,7.7]];
      for (const [i,lids] of receiverMeasurements(scene).sockets.entries()) {
        const eye = new Path2D();
        for (const [x,upper] of lids) eye.lineTo(x,upper);
        for (const [x,,lower] of [...lids].reverse()) eye.lineTo(x,lower);
        ctx.save();
        ctx.clip(eye);
        ctx.fillStyle = '#d0d0d0';
        ctx.fill(eye);
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.ellipse(...irises[i],0,0,2*Math.PI);
        ctx.fill();
        ctx.restore();
      }
      return ctx.canvas;
    }
    const textures = new Map();
    for (const key of [scene,scene+'-empty']) {
      const image = new Image();
      image.src = '/assets/voidbound/'+key+'.webp';
      await image.decode();
      textures.set(key,gl.createTexture());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.bindTexture(gl.TEXTURE_2D,textures.get(key));
      const picture = !drawing || key !== scene ? image : drawing === 'eyes' ? flatEyes() : dotted();
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    const names = new Map(), locate = gl.getUniformLocation.bind(gl);
    gl.getUniformLocation = (program,name) => {
      const location = locate(program,name);
      if (location) names.set(location,name);
      return location;
    };
    let held = {};
    const send4fv = gl.uniform4fv.bind(gl), send4f = gl.uniform4f.bind(gl), sendBone = gl.uniformMatrix4fv.bind(gl);
    gl.uniform4fv = (location,values) => send4fv(location,held[names.get(location)] ?? values);
    gl.uniform4f = (location,...values) => send4f(location,...held[names.get(location)] ?? values);
    gl.uniformMatrix4fv = (location,transpose,bone) => sendBone(location,transpose,held[names.get(location)] ?? bone);
    const draw = createReceiver(gl,compile);
    const frame = Object.assign(document.createElement('canvas'),size).getContext('2d',{ willReadFrequently:true });
    function show(seconds) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      draw(seconds,textures,scene,{});
      frame.clearRect(0,0,canvas.width,canvas.height);
      frame.drawImage(canvas,0,0);
    }
    // SHOWN tells that the picture of this moment has just been drawn.
    return (seconds,still,[x,y,width,height],shown = false) => {
      held = still;
      if (!shown) show(seconds);
      return frame.getImageData(zoom*(752+x),zoom*y,zoom*width,zoom*height).data;
    };
  },{scene,drawing});
}

// The pixels of some boxes at one moment. They travel as text, because a list
// of so many numbers takes seconds.
async function look(figure,seconds,still,boxes) {
  const sent = await figure.evaluate((draw,{seconds,still,boxes}) =>
    boxes.map((box,i) => String.fromCharCode(...draw(seconds,still,box,i > 0))),{seconds,still,boxes});
  return sent.map(text => Buffer.from(text,'latin1'));
}

// Holds the head where the photograph has it, and the face at rest.
const atRest = brow => ({ eyes:[0,0,0,brow], emotion:[0,0,0,0], skull:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] });

// The contrast of the skin: how far a pixel lies from the ones around it.
function skinContrast(data,width) {
  const light = Array.from({ length:data.length/4 },(_,i) => data[4*i]+data[4*i+1]+data[4*i+2]), height = light.length/width;
  const off = [];
  for (let v=3; v<height-3; v++) for (let u=3; u<width-3; u++) {
    const around = [];
    for (let dv=-3; dv<=3; dv++) around.push(...light.slice((v+dv)*width+u-3,(v+dv)*width+u+4));
    off.push(Math.abs(light[v*width+u]-mean(around)));
  }
  return mean(off);
}

for (const [scene,folds,cheek] of [['signal',[292,160,40,42],[330,300,40,40]],['blackout',[384,182,32,32],[356,262,24,24]]]) {
  test('the frown opens and deepens with the brows, and the cheek stays as it is, in '+scene, async ({ page }) => {
    const face = await largeFigure(page,scene), contrast = [];
    for (const brow of [0,.8,-.8]) {
      const [folded,smooth] = await look(face,0,atRest(brow),[folds,cheek]);
      contrast.push(skinContrast(folded,folds[2]),skinContrast(smooth,cheek[2]));
    }
    const [frown,skin,lifted,skinLifted,knit,skinKnit] = contrast, report = JSON.stringify(contrast);
    expect(lifted/frown,report).toBeLessThan(.8);
    expect(knit/frown,report).toBeGreaterThan(1.15);
    for (const moved of [skinLifted,skinKnit]) expect(Math.abs(moved/skin-1),report).toBeLessThan(.03);
  });
}

// What one sees of an eye between red lids: how high it stands open, how much
// of it is iris, and where the iris stands between the corners, from 0 to 1.
function visibleEye(data,width) {
  const open = Array(width).fill(0), dark = Array(width).fill(0);
  for (let i=0; i<data.length/4; i++) {
    const [r,g] = data.slice(4*i,4*i+2);
    if (g < .45*r || r+g < 4) continue;
    open[i%width]++;
    if (r < 95) dark[i%width]++;
  }
  const sum = values => values.reduce((a,b) => a+b,0), columns = open.flatMap((n,x) => n ? [x] : []);
  const at = sum(dark.map((n,x) => n*x))/sum(dark);
  return { height:Math.max(...open), iris:sum(dark)/sum(open), place:(at-columns[0])/(columns.at(-1)-columns[0]) };
}

test('when Mara reads, her lids come down a little and one sees where her irises point', async ({ page }) => {
  const face = await largeFigure(page,'blackout','eyes');
  const eyes = async seconds => {
    const boxes = [[322,205,72,56],[402,190,74,56]];
    return (await look(face,seconds,{},boxes)).map((data,i) => visibleEye(data,2*boxes[i][2]));
  };
  const awake = await eyes(3.95);
  // The breaker, the other bank, the test log and the gauge. All but the
  // second lie left of the captain, at whom she looks before.
  for (const [seconds,left] of [[1.4,true],[6.35,false],[10.65,true],[11.75,true],[15.5,true]]) {
    for (const [i,eye] of (await eyes(seconds)).entries()) {
      const report = seconds+' s: '+JSON.stringify([awake[i],eye]), open = eye.height/awake[i].height;
      // Lids at half height look sleepy.
      expect(open,report).toBeGreaterThan(.6);
      expect(open,report).toBeLessThan(.92);
      expect(eye.iris,report).toBeGreaterThan(.35);
      if (left) expect(eye.place,report).toBeLessThan(awake[i].place-.04);
    }
  }
});

test('the skin and the sleeves of Mara’s arms never stretch while she reports', async ({ page }) => {
  // Neighbours in a row lie on one part of an arm. Each dot differs in colour
  // from the dots around it.
  const rows = [
    [[284,334,'#f00'],[272,440,'#00f'],[243,505,'#ff0'],[214,585,'#f0f']],
    [[196,425,'#f00'],[165,500,'#0f0'],[215,632,'#0ff']],
    [[668,430,'#f00'],[735,535,'#0f0'],[752,585,'#00f'],[790,655,'#ff0']],
  ];
  const figure = await largeFigure(page,'blackout',rows.flat());
  const seen = await figure.evaluate((draw,rows) => {
    const side = 52;
    // The middle of the pixels in the colour of a dot, in a box around the
    // place where the photograph has it.
    function find([x,y,colour],seconds,again) {
      const data = draw(seconds,{},[x-side/2,y-side/2,side,side],again), on = [...colour.slice(1)].map(digit => digit === 'f');
      let count = 0, across = 0, down = 0;
      for (let i=0; i<data.length/4; i++) {
        const pixel = data.slice(4*i,4*i+3), most = Math.max(...pixel);
        if (most < 40 || !on.every((lit,k) => lit ? pixel[k] > .55*most : pixel[k] < .42*most)) continue;
        count++;
        across += i%(2*side);
        down += Math.floor(i/(2*side));
      }
      return count > 12 ? [x+across/count/2,y+down/count/2] : null;
    }
    return Array.from({ length:102 },(_,i) => rows.map((row,k) => row.map((dot,n) => find(dot,i/6,k+n > 0))));
  },rows);
  for (const [k,row] of rows.entries()) for (let n=1; n<row.length; n++) {
    const part = 'between '+row[n-1].slice(0,2)+' and '+row[n].slice(0,2);
    const lengths = seen.map(places => {
      const [from,to] = [places[k][n-1],places[k][n]];
      expect(from && to,part+' one sees both dots').toBeTruthy();
      return Math.hypot(to[0]-from[0],to[1]-from[1]);
    });
    const change = (Math.max(...lengths)-Math.min(...lengths))/Math.max(...lengths);
    expect(change,part).toBeLessThan(.04);
  }
});

const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

test('the captain answers Sophia on the private channel before addressing the ship', async ({ page }) => {
  // Exercise a real continuous handoff, including the reduced-motion path
  // where no animation frame can be relied on to change the chapter.
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const button = name => page.getByRole('button', { name, exact:true });
  const room = page.getByRole('dialog', { name:'Private channel' });
  const ship = page.getByRole('dialog', { name:'Twelve seconds' });
  const order = ship.getByText(/All hands, brace for the jump/);
  await button('Play intro').click();
  await button('Pause dialogue').click();
  for (let i=0; i<3; i++) await button('Next scene').click();
  await expect(room).toBeVisible();
  await button('Resume dialogue').click();
  await expect(room.getByText(/What might be waiting for us there/)).toBeVisible({ timeout:12000 });
  await expect(room.getByText(/Let’s go and find out/)).toBeVisible({ timeout:12000 });
  await expect(room.locator('[data-speaker="captain"]')).toHaveCount(0);
  await expect(order).toBeVisible();
  await page.mouse.move(50,50);
  await button('Pause dialogue').click();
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

test('Mara’s grip follows the headset while the supporting fingers stay on the console', async ({ page }) => {
  const camera = await prepareCamera(page);
  const motions = await trackLandmarks(camera,'air-loss',[1.4,2.4,6.8,8.2,11.8,15.1,16.5,17.3],{
    tip:[338,319], joint:[291,307], radio:[296,276],
    cuff:[197,603], sleeve:[187,621],
    palm:[792,634], thumb:[703,677], nail:[797,704],
  });
  const separation = ([x,y],[u,v]) => Math.hypot(x-u,y-v);
  // Fixed bone lengths alone allow an apparent contraction if the arm
  // swings towards the lens. With the grip held, the tip and cuff
  // seam are two high-contrast ends of the same reach in the picture.
  const spans = motions.map(({tip,cuff}) =>
    Math.hypot(338-197+tip[0]-cuff[0],319-603+tip[1]-cuff[1]));
  expect(Math.max(...spans)-Math.min(...spans)).toBeLessThan(3);
  expect(Math.max(...motions.map(m => Math.hypot(...m.tip)))).toBeGreaterThan(4);
  for (const {tip,joint,radio,cuff,sleeve,palm,thumb,nail} of motions) {
    expect(separation(tip,joint)).toBeLessThan(2.5);
    expect(separation(tip,radio)).toBeLessThan(3);
    // The elbow bears weight. Cloth either side of the seam must
    // stay together, even when the wrist follows a head turn.
    expect(separation(cuff,sleeve)).toBeLessThan(2.5);
    expect(Math.hypot(...cuff)).toBeLessThan(4);
    for (const anchor of [palm,thumb,nail]) expect(Math.hypot(...anchor)).toBeLessThan(1.5);
  }
});

test('a large figure keeps looking at the same point while the head turns', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  const eye = await page.evaluate(async () => {
    const { createReceiver } = await import('/js/voidbound/receiver-actor.mjs');
    const { facing } = await import('/js/voidbound/receiver-rig.mjs');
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
      turned = facing(bone);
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
  const minho = await closeUps(page,'distress',[1.8,3.3],[[646,262,6,5]]);
  const mara = await closeUps(page,'air-loss',[5.3,6.6],[[268,316,8,7]]);
  for (const [box] of [...minho,...mara]) expect(repeatedContrast(box)).toBeLessThan(1.5);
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

test('no hair stays behind on the still background', async ({ page }) => {
  // The tip of a curl in the photograph, and plain background beside it.
  // Close to the head the wall itself gets darker by a few steps of 255.
  const wallShade = 5;
  const pictures = await closeUps(page,'distress',[0,6],[[670,244,8,8],[700,244,8,8]]);
  for (const [tip,background] of pictures) {
    expect(colourSpread(tip)).toBeLessThan(colourSpread(background)+wallShade);
  }
});

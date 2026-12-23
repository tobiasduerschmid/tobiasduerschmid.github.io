// Pictures of young Sophia from the opening film, with one part of what moves
// her replaced. The rest of the film stays as it is, camera and wind included.
const width = 1280, height = 720;

// Replaces one export of a module of the film. `source` is the body of a
// function that gets the original export and returns the new one.
async function replaceExport(page, file, name, source) {
  await page.route(`**/voidbound/${file}*`,route => route.request().url().includes('original') ? route.continue()
    : route.fulfill({ contentType:'text/javascript', body:`
      import * as original from './${file}?original';
      export * from './${file}?original';
      export const ${name} = (original => { ${source} })(original.${name});` }));
}

// The close lens follows her pose. Lets it aim as if `window[name]`, by which a
// test changes that pose, were not there. Then only she moves.
const holdLens = (page, name) => replaceExport(page,'ridge-aim.mjs','aimAt',`return (...moment) => {
  const changed = window.${name};
  window.${name} = undefined;
  const aim = original(...moment);
  window.${name} = changed;
  return aim;
};`);

// Opens the page of the film and starts it. Returns false on a machine without
// WebGL2.
async function openFilm(page) {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/games/stargazer/');
  return startFilm(page);
}

// Starts the film, once more if it runs already, with everything prepared
// afresh. `window.brightnessAt` then gives the picture of a moment, `wide`
// pixels wide. `count` dims the star, if not as the film does.
function startFilm(page, wide = width) {
  return page.evaluate(async ({ width,height }) => {
    const [{ createVista },{ sceneTime,timing },{ dimming },{ prologue }] = await Promise.all(
      ['vista','edit','count','narrative'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const shot = prologue.find(({ id }) => id === 'lost');
    const paint = createVista(() => {},width);
    const stage = document.createElement('div');
    const picture = document.createElement('canvas');
    picture.width = width;
    picture.height = height;
    const ctx = picture.getContext('2d',{ willReadFrequently:true });
    window.pictureAt = async (time,count = dimming(shot,time)) => {
      const deadline = performance.now()+20000;
      while (!paint(stage,'lost',sceneTime('lost',timing('lost').lead/1000+time),count,undefined,undefined,undefined,time)) {
        if (paint.needsFallback() || performance.now() > deadline) return;
        await new Promise(resolve => setTimeout(resolve,30));
      }
      return stage.querySelector('canvas');
    };
    window.brightnessAt = async (time,count) => {
      const film = await window.pictureAt(time,count);
      if (!film) return;
      ctx.drawImage(film,0,0,width,height);
      const { data } = ctx.getImageData(0,0,width,height);
      return Float32Array.from({ length:width*height },(_,i) => .3*data[i*4]+.59*data[i*4+1]+.11*data[i*4+2]);
    };
    // Where small pieces of one picture, given as [x, y], lie in another.
    window.follow = (before,after,pieces,[wide,high] = [9,9],reach = 16) => pieces.map(([x,y]) => {
      let best = Infinity, place;
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        let error = 0;
        for (let v = -high; v <= high; v++) for (let u = -wide; u <= wide; u++)
          error += (after[(y+dy+v)*width+x+dx+u]-before[(y+v)*width+x+u])**2;
        if (error < best) { best = error; place = [dx,dy]; }
      }
      return place;
    });
    return !!await window.brightnessAt(11);
  },{ width:wide,height:wide*height/width });
}

module.exports = { width, height, replaceExport, holdLens, openFilm, startFilm };

// Three pictures of young Sophia for fit-light.py, three seconds into the film
// and as wide as a large screen: as the painting showed her, and her drawn
// clothes in the light of the lamp alone and of the sky alone.
//
//   node scripts/voidbound-girl/render-light.mjs <folder> <painted> <drawn>
//
// PAINTED is the address of the last film that showed the painting, commit
// ff83e71d, for example from `git archive ff83e71d` in a folder of its own.
// DRAWN is the address of this one. Both take scripts/local-site-server.js or
// any other server of static files.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [folder,painted,drawn] = process.argv.slice(2);
if (!drawn) throw new Error('node scripts/voidbound-girl/render-light.mjs <folder> <painted> <drawn>');

const width = 3456, moment = 3;
// The part around her, in pixels of the painting. fit-light.py knows it too.
const region = [905,290,215,600];

// What changes in the modules of the film for each picture. The ponytail
// would hide the coat.
const noHair = ['hill-figure.mjs','hair.draw(story,air,aside,root);',''];
const pictures = [
  { name:'painted', address:painted, changes:[] },
  { name:'lamp', address:drawn, changes:[noHair,['hill-cloth.mjs','seen.w*seen.w+vec3(','seen.w*seen.w+0.*vec3('],['hill-cloth.mjs','vec3 sheen=vec3(','vec3 sheen=0.*vec3(']] },
  { name:'sky', address:drawn, changes:[noHair,['hill-cloth.mjs','vec3 light=flicker*','vec3 light=0.*flicker*']] },
];

async function render(page, { address,changes }) {
  for (const file of new Set(changes.map(([name]) => name))) await page.route(`**/voidbound/${file}*`,async route => {
    const response = await route.fetch();
    let code = await response.text();
    for (const [name,from,to] of changes) if (name === file) {
      if (!code.includes(from)) throw new Error(`${file} no longer contains: ${from}`);
      code = code.replace(from,to);
    }
    await route.fulfill({ response,body:code });
  });
  await page.goto(new URL('/games/stargazer/',address).href);
  const data = await page.evaluate(async ({ width,moment,region }) => {
    const [{ createVista },{ sceneTime,timing },{ closeUpStart }] = await Promise.all(
      ['vista','edit','discovery'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const paint = createVista(() => {},width), stage = document.createElement('div'), lead = timing('lost').lead/1000;
    while (!paint(stage,'lost',sceneTime('lost',lead+moment),0,undefined,undefined,undefined,moment)) {
      if (paint.needsFallback()) throw new Error('No WebGL2 device for the film.');
      await new Promise(resolve => setTimeout(resolve,30));
    }
    // Where the wide camera shows the painting, see seenAt() in hill-gaze.mjs.
    const ease = (from,to) => { const u = Math.max(0,Math.min(1,(moment-from)/(to-from))); return u*u*(3-2*u); };
    const advance = .17*ease(-1,closeUpStart+1)+.042*ease(closeUpStart-1.1,closeUpStart+.36), near = 1-advance;
    const track = .465-ease(-1,closeUpStart+1.64), pixel = width/1672;
    const [x,y,w,h] = region, [left,top] = [((x-836+183*track)/near+836)*pixel,((y-470.5+140*advance-26*track-44)/near+470.5)*pixel];
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w*pixel/near);
    canvas.height = Math.round(h*pixel/near);
    canvas.getContext('2d').drawImage(stage.querySelector('canvas'),-Math.round(left),-Math.round(top));
    return canvas.toDataURL('image/png').split(',')[1];
  },{ width,moment,region });
  return Buffer.from(data,'base64');
}

mkdirSync(folder,{ recursive:true });
const browser = await chromium.launch({ args:['--mute-audio','--enable-gpu',...process.platform === 'darwin' ? ['--use-angle=metal'] : []] });
try {
  for (const picture of pictures) {
    const page = await browser.newPage({ reducedMotion:'reduce' });
    writeFileSync(`${folder}/${picture.name}.png`,await render(page,picture));
    await page.close();
    console.log(`${folder}/${picture.name}.png`);
  }
} finally {
  await browser.close();
}

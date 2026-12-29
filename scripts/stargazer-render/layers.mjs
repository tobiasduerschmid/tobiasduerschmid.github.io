// Adapter for the original WebGL camera, the layered film stage and the
// short passages. Leave the story, acting, timing and artwork in their reels.
import { storyFilms,passageFilm } from '../../js/voidbound/story-films.mjs';
import { createVista } from '../../js/voidbound/vista.mjs';
import { resolveGrid } from './resolve.mjs';
import { cutTimes, shutterSpan, shutterTimes } from './shutter.mjs';

// The opening's name and counting guides are DOM layers. Use the player's
// actual layout and typography so their place survives an offscreen render.
function guide(pen,label,x,y) {
  const { left,top,width,height } = label.getBoundingClientRect();
  const sheet = getComputedStyle(label);
  pen.fillStyle = sheet.backgroundColor;
  pen.fillRect(left-x,top-y,width,height);
  pen.fillStyle = sheet.borderInlineStartColor;
  pen.fillRect(left-x,top-y,parseFloat(sheet.borderInlineStartWidth),height);
  const text = document.createTreeWalker(label,NodeFilter.SHOW_TEXT);
  while (text.nextNode()) {
    const node = text.currentNode;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (!rect.width) continue;
    const ink = getComputedStyle(node.parentElement);
    pen.font = ink.font;
    pen.fillStyle = ink.color;
    pen.textBaseline = 'middle';
    pen.fillText(node.data.trim(),rect.x-x,rect.y-y+rect.height/2);
    if (node.parentElement.matches('.dim-history span')) {
      const dot = getComputedStyle(node.parentElement,'::after');
      const cell = parseFloat(dot.width)/Number(node.data);
      const start = node.parentElement.getBoundingClientRect().x-x;
      for (let i=0;i<Number(node.data);i++) pen.fillRect(start+i*cell,rect.bottom-y,cell*.58,parseFloat(dot.height));
    }
  }
}

function composite(host,width,height) {
  const sheet = Object.assign(document.createElement('canvas'),{ width,height });
  const pen = sheet.getContext('2d',{ alpha:false });
  function collect() {
    pen.reset();
    pen.imageSmoothingQuality = 'high';
    const {left,top} = host.getBoundingClientRect();
    for (const layer of host.children) {
      if (layer.hidden || layer.matches('.film-engine')) continue;
      const style = getComputedStyle(layer);
      if (style.visibility==='hidden' || style.display==='none' || +style.opacity<=0) continue;
      pen.save();
      pen.globalAlpha = +style.opacity;
      const box = layer.getBoundingClientRect();
      const canvas = layer.matches('canvas') ? layer : layer.querySelector('canvas:not([hidden])');
      if (canvas?.width && canvas.height) {
        pen.filter = style.filter;
        pen.drawImage(canvas,box.left-left,box.top-top,box.width,box.height);
      } else if (layer.matches('.clip-dark')) {
        pen.fillStyle = style.backgroundColor;
        pen.fillRect(0,0,width,height);
      } else if (layer.matches('.crew-name,.dim-history')) guide(pen,layer,left,top);
      pen.restore();
    }
    return sheet;
  }
  return collect;
}

export async function layers(host,job) {
  const {id,width,height,samples} = job;
  const sourceWidth = width*Math.sqrt(samples), sourceHeight = height*Math.sqrt(samples);
  // Lay out each guide in the source grid. Its size relative to the film
  // must survive the final downsample, even with a small preview target.
  if (id==='opening' || id==='dead-air') host.style.fontSize = Math.max(16*Math.sqrt(samples),sourceWidth/80)+'px';
  const view = createVista(()=>{},sourceWidth);
  const film = storyFilms[id] ?? passageFilm(id);
  const pictures = await film.live(host,view);
  const collect = composite(host,sourceWidth,sourceHeight);
  const grid = samples>1 && resolveGrid(job);
  const offsets = shutterTimes(Math.sqrt(samples));
  const cuts = [...cutTimes(film),film.length];
  const loading = new AbortController();
  let shot;
  async function pose(time) {
    const here = film.scenes.findLast(s => s.at<=time);
    if (!shot || shot!==here || !pictures.show(time)) {
      await pictures.open(time,loading.signal);
      const start = performance.now();
      while (!pictures.show(time)) {
        if (performance.now()-start>120000) throw Error('Could not prepare '+id+' at '+time);
        await new Promise(requestAnimationFrame);
      }
      shot = here;
    }
    return collect();
  }
  async function draw(time) {
    const span = job.shutter ? shutterSpan(job.shutter,job.fps,
      time-(cuts.findLast(t=>t<=time) ?? 0),cuts.find(t=>t>time)-time) : 0;
    const times = span ? offsets : [0];
    for (const [index,offset] of times.entries()) {
      const plate = await pose(time+offset*span);
      if (grid) grid.draw(plate,index,times.length);
    }
  }
  function dispose() {
    loading.abort();
    pictures.dispose();
    if (grid) grid.dispose();
  }
  return { image:grid ? grid.image : collect(),draw,dispose, report:()=>({sourceWidth,sourceHeight}) };
}

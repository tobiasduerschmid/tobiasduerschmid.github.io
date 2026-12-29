// node scripts/render-voidbound-jump.mjs
// The software player supplies its own moving sky, reflected bands and
// engine trails. The hull, antenna and boulder share one file.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { root } from './stargazer-render/job.mjs';
import { withFiles } from './stargazer-render/local-files.mjs';

async function expose() {
  const { compile } = await import('/js/voidbound/shader-program.mjs');
  const { cruiseVertex } = await import('/js/voidbound/departure.mjs');
  const { flightStock } = await import('/js/voidbound/wanderer-stock.mjs');
  const { configureFilmDetail } = await import('/js/voidbound/film-detail.mjs');
  const { createLaunch } = await import('/js/voidbound/launch-uniforms.mjs');
  const { launchAt } = await import('/js/voidbound/launch.mjs');
  const { createWanderer } = await import('/js/voidbound/wanderer.mjs');
  const { shipSampling } = await import('/js/voidbound/wanderer-sampling.mjs');
  const { createJumpDebris } = await import('/js/voidbound/jump-debris.mjs');
  const { jumpPlate } = await import('/js/voidbound/jump-flight.mjs');
  const { ignition,impact,secondsPerFilm } = await import('/js/voidbound/flight-time.mjs');
  const canvas = (width,height) => Object.assign(document.createElement('canvas'),{ width,height });
  const frame = canvas(3344,1882);
  const gl = frame.getContext('webgl2',{ alpha:true, antialias:false });
  configureFilmDetail(gl,{ fixedWidth:frame.width });
  const stock = flightStock(gl,2);
  await stock.ready;
  const hull = stock.get();
  if (!hull?.skin) throw Error('Detailed hull unavailable');
  // Expose the turning dish separately so it can come loose. Keep the
  // normal flight camera and its geometry in both exposures.
  const vertexSource = cruiseVertex.replace('void main()', 'void poseShip()')+`
uniform bool dishOnly;
void main() {
  poseShip();
  if ((floor(kind/instrumentStep) == 1.) != dishOnly) gl_Position = vec4(2.,2.,2.,1.);
}`;
  let dishOnly = false;
  const draw = createWanderer(gl,compile,shipSampling(gl,compile,() => false),{
    ship:{ ...hull, additive:0 }, vertexSource,
    aim:({program}) => gl.uniform1i(gl.getUniformLocation(program,'dishOnly'),dishOnly),
  });
  const maps = new Map();
  for (const key of ['yard','hull','machinery','alloy']) {
    const image = new Image();
    image.src = '/assets/voidbound/'+key+'.webp';
    await image.decode();
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    const wrap = key==='yard' ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT;
    for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,wrap);
    gl.generateMipmap(gl.TEXTURE_2D);
    maps.set(key,texture);
  }
  // Both rings are closed, with the bells still dim before the burn.
  const time = ignition-.25;
  createLaunch(gl)(launchAt('jump',time,{}),2);
  const plate = canvas(1672,941);
  const ctx = plate.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  // In this exposure the navigation boom projects at (1178.17,278.1).
  // Register it to the bow in jump-flight and keep the old camera roll.
  const { bow, dish, mount } = jumpPlate;
  for (dishOnly of [false,true]) {
    draw.expose(time,maps,2);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    draw(time,maps,2);
    if (gl.getError() || gl.isContextLost()) throw Error('Ship exposure failed');
    ctx.save();
    if (dishOnly) ctx.translate(dish[0]+dish[2]/2-mount[0],dish[1]+dish[3]/2-mount[1]);
    ctx.translate(...bow);
    ctx.rotate(-.08);
    ctx.scale(1.35,1.35);
    ctx.drawImage(frame,-1178.17,-278.1,1672,941);
    ctx.restore();
  }
  stock.cancel();
  // Before contact the boulder crosses (1350,371). Include a clear
  // margin so mip filtering can never carry its pixels into the ship.
  const debris = createJumpDebris(gl,compile);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  debris.striking(impact-jumpPlate.rockLead/secondsPerFilm,true);
  if (gl.getError() || gl.isContextLost()) throw Error('Rock exposure failed');
  ctx.drawImage(frame,2*(1350-48),2*(371-48),192,192,...jumpPlate.rock);
  // A camera change must not write an empty or clipped sprite.
  for (const rect of [jumpPlate.crop,dish,jumpPlate.rock]) {
    const { width,height,data } = ctx.getImageData(...rect);
    let area = 0;
    for (let i=3; i<data.length; i+=4) {
      if (!data[i]) continue;
      const x = (i>>2)%width, y = Math.floor(i/(4*width));
      if (x<4 || y<4 || x>=width-4 || y>=height-4) throw Error('Clipped sprite at '+rect);
      area++;
    }
    if (area < width*height*.1) throw Error('Missing sprite at '+rect);
  }
  return plate.toDataURL('image/webp',.96).split(',')[1];
}

await withFiles({ project:root },async origin => {
  const args = ['--mute-audio','--enable-gpu'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  const browser = await chromium.launch({ args });
  try {
    const page = await browser.newPage();
    await page.goto(origin+'/');
    const data = await page.evaluate(expose);
    await writeFile(new URL('../assets/voidbound/jump.webp',import.meta.url),Buffer.from(data,'base64'));
  } finally {
    await browser.close();
  }
});

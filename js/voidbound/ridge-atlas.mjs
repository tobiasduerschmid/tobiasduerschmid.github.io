import { liftHair } from './ridge-matte.mjs';
import { splitEyes } from './ridge-lid-skin.mjs';
import { eyeParts } from './ridge-lids.mjs';
import { bareTeeth } from './ridge-teeth.mjs';

// Coverage belongs to the photographed material, not the polygons that
// carry it. Trace the silhouettes in the original 1672 x 941 camera gate.
// Each island has a separate border of transparent texels so mip filtering
// never brings a neighbour's sky, sleeve or hair into a moving edge.
const shoulders = {
  offset: [-416,245],
  path: `M462 941 Q486 845 518 798 C542 779 550 759 594 743
    Q589 724 593 706 L615 696 Q637 667 660 664 L697 615
    Q719 608 767 604 Q779 580 820 557 L928 494 L1269 455
    L1331 632 Q1398 675 1406 753 Q1452 777 1507 828
    L1556 941 Z`,
};
const ponytail = {
  offset: [-320,8],
  loose: true,
  path: `M1169 526 Q1280 515 1276 414 L1300 300 L1322 210 L1322 0
    L1672 0 L1672 770 L1590 800 L1562 792 L1545 779 L1500 779 L1490 800 L1481 779 Q1436 733 1397 721
    Q1369 684 1290 615 L1181 601 Z`,
};
const portrait = {
  offset: [-648,0],
  loose: true,
  path: `M690 60 L760 0 L1322 0 L1322 210 Q1336 250 1338 300
    L1338 370 Q1336 420 1318 458 L1310 464 Q1247 533 1172 525
    C1139 523 1119 547 1073 554 Q1000 575 928 566
    Q844 568 812 547 L800 575 L690 575 Z`,
};
// Where the loose hair of a painting lies and what helps to lift it off.
//   strands  the part of the painting that holds every loose strand
//   solid    what no sky shows through: the head, the body of the ponytail
//   feather  width of the passage from the solid hair into the strands
//   glints   locks that shine as blue as the sky, which hides them
//   strays   slips of the painter
//   darkest  least blue of the sky
const nearHair = {
  strands: [688,0,984,800],
  solid: `M958 42 Q1045 30 1130 51 Q1210 80 1268 128 Q1312 180 1325 235
  Q1332 290 1331 370 Q1330 420 1325 450 L1345 463 Q1372 484 1398 520
  Q1430 560 1445 604 Q1456 645 1462 690 Q1470 720 1481 752 L1490 880
  L1180 880 L1169 640 L830 640 L815 552 Q790 525 774 493 Q764 450 765 400
  Q765 350 780 300 Q798 250 805 200 Q815 150 850 100 Q895 60 958 42 Z`,
  feather: 4,
  // A wisp that starts in mid-air, on both sides of the strand it crosses,
  // and a drop beside a tip.
  strays: `M1613 476 L1672 476 L1672 526 L1591 527 L1601 508 L1609 494 Z
  M1555 507 L1582 507 L1574 525 L1555 525 Z
  M1581 741 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0 Z`,
};
// What is computed from the painting. Her eyes are taken out of the portrait
// and lie beside it, far one first, because the lids close over skin. Next to
// them lie the grain of that skin and the teeth that her lips can bare.
// `source` is the part of the painting that all this needs, as x, y, width and
// height. No mesh samples the band between the portrait and the shoulders,
// where the tiles lie. Left and right of the portrait the skin and the
// ponytail reach further than their own outlines.
const hidden = {
  source: [790,190,330,270],
  eyes: [[-616,396],[-910,394]],
  grain: [[-336,396],[-378,394]],
  between: 915,
  teeth: [-510,204],
};

const layouts = {
  wonder: { width: 1408, height: 1186, islands: [shoulders,ponytail,portrait], hair: nearHair, tiles: hidden },
};

export function actorTexture(key) {
  return Object.hasOwn(layouts,key);
}

const gate = [1672,941];

function canvasOf(width,height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// The bitmap decoder has already flipped the source for WebGL. Paint in
// camera coordinates here and let the normal canvas upload flip the atlas.
function drawPlate(ctx, source) {
  ctx.save();
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    ctx.translate(0,gate[1]);
    ctx.scale(1,-1);
  }
  ctx.drawImage(source,0,0,...gate);
  ctx.restore();
}

// Fill the outline several times, each a little further in, for an edge
// that passes gradually into the loose strands.
function solidMask({ strands,solid,feather,glints = [] }) {
  const outline = new Path2D(solid);
  const [x,y,width,height] = strands;
  const mask = canvasOf(width,height), ctx = mask.getContext('2d');
  const step = canvasOf(width,height), pen = step.getContext('2d');
  pen.translate(-x,-y);
  for (let i = 0; i < 6; i++) {
    pen.globalCompositeOperation = 'copy';
    pen.fill(outline);
    pen.globalCompositeOperation = 'destination-out';
    pen.lineWidth = 1+feather*i;
    pen.stroke(outline);
    ctx.globalAlpha = 1/(i+1);
    ctx.drawImage(step,0,0);
  }
  ctx.translate(-x,-y);
  // Short steps along a lock let it taper and fade towards its tip.
  for (const lock of glints) for (let i = 0; i < (lock.length-1)*8; i++) {
    const [a,b] = [lock[i>>3],lock[(i>>3)+1]], u = (i%8)/8;
    const left = 1-i/((lock.length-1)*8);
    ctx.globalAlpha = .4*Math.min(1,2.4*left);
    ctx.beginPath();
    ctx.arc(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,.4+1.1*Math.min(1,2.*left),0,2*Math.PI);
    ctx.fill();
  }
  const { data } = ctx.getImageData(0,0,width,height);
  return Uint8Array.from({ length:width*height },(_,i) => data[i*4+3]);
}

function hairPlate(source, hair) {
  const { strands,strays,darkest } = hair;
  const canvas = canvasOf(...gate);
  const ctx = canvas.getContext('2d',{ willReadFrequently:true });
  drawPlate(ctx,source);
  const image = ctx.getImageData(...strands);
  liftHair(image,solidMask(hair),darkest);
  ctx.putImageData(image,strands[0],strands[1]);
  if (strays) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(new Path2D(strays));
  }
  return canvas;
}

function layTiles(ctx, painting, { source,eyes,grain,teeth }, [dx,dy]) {
  const portrait = painting.getContext('2d').getImageData(...source);
  const lay = ({ x,y,width,height },pixels,[u,v]) => ctx.putImageData(new ImageData(pixels,width,height),x+u,y+v);
  splitEyes(portrait,source).forEach((eye,i) => {
    lay(eye,eye.skin,[dx,dy]);
    lay(eye,eye.front,eyes[i]);
    lay(eye,eye.grain,grain[i]);
  });
  const crowns = bareTeeth(portrait,source);
  lay(crowns,crowns.pixels,teeth);
}

export function actorAtlas(key, source) {
  const {width,height,islands,hair,tiles} = layouts[key];
  const canvas = canvasOf(width,height);
  const ctx = canvas.getContext('2d');
  const lifted = hairPlate(source,hair);
  for (const {offset:[x,y],path,loose} of islands) {
    ctx.save();
    ctx.translate(x,y);
    ctx.clip(new Path2D(path),'evenodd');
    if (loose) ctx.drawImage(lifted,0,0);
    else drawPlate(ctx,source);
    ctx.restore();
  }
  if (tiles) layTiles(ctx,lifted,tiles,portrait.offset);
  return canvas;
}

const offset = ([x,y]) => `vec2(${x},${y})`;
const byEye = tiles => `(q.x<${hidden.between}. ? ${tiles.map(offset).join(' : ')})`;
// Eyeball, rim and fringe of an eye share a tile. The lid itself is skin like
// that around it and lies in the portrait.
export const actorUV = `
vec2 materialUV(vec2 q, float part, vec2 size) {
  vec2 origin = part==2. ? ${offset(shoulders.offset)} : part==3. ? ${offset(ponytail.offset)}
    : part==${eyeParts.globe}. || part==${eyeParts.rim}. || part==${eyeParts.fringe}. ? ${byEye(hidden.eyes)}
    : part==4. ? ${offset(hidden.teeth)} : ${offset(portrait.offset)};
  vec2 uv = (q+origin)/size;
  return vec2(uv.x,1.-uv.y);
}
vec2 grainUV(vec2 q, vec2 size) {
  vec2 uv = (q+${byEye(hidden.grain)})/size;
  return vec2(uv.x,1.-uv.y);
}`;

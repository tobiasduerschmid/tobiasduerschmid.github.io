import { liftHair } from './ridge-matte.mjs';
import { coveredEyes } from './ridge-lid-skin.mjs';
import { bareTeeth } from './ridge-teeth.mjs';

// Coverage belongs to the photographed material, not the polygons that
// carry it. Trace the silhouettes in the original 1672 x 941 camera gate.
// Each island has a separate border of transparent texels so mip filtering
// never brings a neighbour's sky, sleeve or hair into a moving edge.
const trousers = {
  offset: [-907,-512],
  path: `M941 547 L1068 547 C1068 575 1063 591 1062 613
    L1057 658 Q1062 662 1061 683 L1063 721 L1062 753
    Q1059 764 1062 773 L1057 788 L1059 795 L1056 807
    Q1056 823 1060 844 L1060 856 L1020 857 L1017 810
    L1015 810 L1019 844 L1016 849 L964 849 L965 839
    Q968 834 976 830 L976 807 L973 795 L968 789
    L969 779 Q964 758 964 738 L963 700 Q941 580 941 547 Z
    M1007 630 C1005 676 1010 705 1010 734 L1016 765
    L1018 765 C1019 707 1011 657 1007 630 Z`,
};
const coat = {
  offset: [-695,-280],
  path: `M988 311 Q978 312 966 326 L955 333 L955 336 L938 345
    L943 359 Q932 387 931 413 L932 434 Q923 445 930 460
    Q920 477 932 498 Q927 522 938 543 L937 554 L1071 551
    L1070 536 Q1075 512 1070 492 Q1097 467 1099 441
    Q1098 422 1086 376 L1074 340 L1051 317 Q1017 308 988 311 Z`,
};
const profile = {
  offset: [-948,156],
  path: `M988 315 Q991 299 989 297 Q975 289 977 282
    L981 267 Q982 263 989 259 Q990 252 995 247
    Q1008 231 1021 231 Q1041 232 1052 247
    Q1069 268 1054 291 L1047 299 Q1040 311 1036 315 Z`,
};
const ribbon = {
  offset: [-850,93],
  loose: true,
  path: `M1045 294 Q1050 284 1056 292 L1090 288 L1150 290 L1190 306
    L1190 372 L1150 412 L1099 412 L1093 392 L1088 376 L1081 366 L1066 355 Q1042 339 1045 294 Z`,
};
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
const farHair = {
  strands: [1040,276,156,140],
  solid: `M1048 303 L1050 294 L1056 295 L1066 304 L1077 317 L1090 330 L1100 345 L1110 355
    L1099 361 L1087 368 L1078 362 L1068 355 L1058 350 L1050 337 L1047 320 Z`,
  feather: .8,
  glints: [
    [[1056,295],[1066,298.6],[1077,302.6],[1091,304.3],[1106,304],[1116,301],[1124,299],[1134,298.6]],
    [[1071,308],[1081,317],[1091,321.7],[1106,324],[1119,322.6],[1130,318],[1140,314],[1151,314.3],[1163,319.3]],
  ],
  darkest: 50,
};

// Tiles that are computed from the painting: her eyes when they are covered,
// far one first, and her teeth when her lips bare them. `source` is the part
// of the painting that they need, as x, y, width and height. No mesh samples
// the band between the portrait and the shoulders, where the tiles lie. Left
// and right of the portrait the skin and the ponytail reach further than
// their own outlines.
const hidden = {
  source: [790,190,330,270],
  eyes: [[-616,396],[-910,394]],
  between: 915,
  teeth: [-510,204],
};

const layouts = {
  stargazing: { width: 448, height: 528, islands: [trousers,coat,profile,ribbon], hair: farHair },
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

function layTiles(ctx, painting, { source,eyes,teeth }) {
  const portrait = painting.getContext('2d').getImageData(...source);
  const lay = ({ x,y,width,height,pixels },[dx,dy]) => ctx.putImageData(new ImageData(pixels,width,height),x+dx,y+dy);
  coveredEyes(portrait,source).forEach((tile,i) => lay(tile,eyes[i]));
  lay(bareTeeth(portrait,source),teeth);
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
  if (tiles) layTiles(ctx,lifted,tiles);
  return canvas;
}

const offset = island => `vec2(${island.offset.join(',')})`;
export const actorUV = `
vec2 materialUV(vec2 q, float part, vec2 size) {
  vec2 origin = part==6. ? ${offset(trousers)} : part==7. ? ${offset(coat)}
    : part==8. ? ${offset(profile)} : part==9. ? ${offset(ribbon)}
    : part==2. ? ${offset(shoulders)} : part==3. ? ${offset(ponytail)}
    : part==11. ? (q.x<${hidden.between}. ? ${hidden.eyes.map(o => `vec2(${o.join(',')})`).join(' : ')})
    : part==4. ? vec2(${hidden.teeth.join(',')}) : ${offset(portrait)};
  vec2 uv = (q+origin)/size;
  return vec2(uv.x,1.-uv.y);
}`;

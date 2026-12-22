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
  path: `M1045 294 Q1050 284 1056 292 Q1083 306 1130 296
    L1174 310 L1183 359 L1130 407 Q1091 373 1072 364
    Q1042 339 1045 294 Z`,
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
  offset: [-320,-130],
  path: `M1169 526 Q1280 515 1276 414 Q1337 336 1312 225 L1583 199 L1671 440
    L1653 782 L1517 790 L1481 779 Q1436 733 1397 721
    Q1369 684 1290 615 L1181 601 Z`,
};
const portrait = {
  offset: [-648,0],
  path: `M735 201 Q742 70 834 10 L946 0 L1203 0 Q1360 81 1364 306
    L1361 408 L1310 464 Q1247 533 1172 525
    C1139 523 1119 547 1073 554 Q1000 575 928 566
    Q844 568 812 547 Q737 502 716 466 Q664 374 735 201 Z`,
};

const layouts = {
  stargazing: { width: 448, height: 528, islands: [trousers,coat,profile,ribbon] },
  wonder: { width: 1408, height: 1186, islands: [shoulders,ponytail,portrait] },
};

export function actorTexture(key) {
  return Object.hasOwn(layouts,key);
}

// The bitmap decoder has already flipped the source for WebGL. Paint in
// camera coordinates here and let the normal canvas upload flip the atlas.
export function actorAtlas(key, source) {
  const {width,height,islands} = layouts[key];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const gate = [1672,941];
  for (const {offset:[x,y],path} of islands) {
    ctx.save();
    ctx.translate(x,y);
    ctx.clip(new Path2D(path),'evenodd');
    if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
      ctx.translate(0,gate[1]);
      ctx.scale(1,-1);
    }
    ctx.drawImage(source,0,0,...gate);
    ctx.restore();
  }
  return canvas;
}

const offset = island => `vec2(${island.offset.join(',')})`;
export const actorUV = `
vec2 materialUV(vec2 q, float part, vec2 size) {
  vec2 origin = part==6. ? ${offset(trousers)} : part==7. ? ${offset(coat)}
    : part==8. ? ${offset(profile)} : part==9. ? ${offset(ribbon)}
    : part==2. ? ${offset(shoulders)} : part==3. ? ${offset(ponytail)} : ${offset(portrait)};
  vec2 uv = (q+origin)/size;
  return vec2(uv.x,1.-uv.y);
}`;

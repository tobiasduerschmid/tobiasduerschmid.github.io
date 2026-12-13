import { fitBrows } from './portrait-brows.mjs';
import { fitFeatures } from './portrait-features.mjs';
import { fitValHair } from './val-hair.mjs';
import { loadSceneImage } from './scene-image.mjs';

/**
 * Close-up materials for the three interview rigs. Each map is registered by
 * the midpoint of the pupils and the distance to the mouth in the source art.
 * The existing cast projects the temples, brow, cheeks and nose at different
 * depths when the head turns. Eyes, lids, jaw and lips belong to the actor.
 */
const surfaces = {
  ari: {
    width:1254, height:1254, x:636, eyes:554, mouth:833, chin:1059,
    complexion:'#cf8b67', pupils:[514,756], radius:24, lips:[638,835,111,.09,.115], neck:[447,1068,400,79],
    brows:[[178,176.1,175.5,175.5,176],[178.2,175.9,175.3,175.4,176]], forehead:[.78,165,7,.22],
    lashes:.52, temple:2.7, leftTemple:.55,
    lid:[451,561, 484,535, 530,528, 577,566, 537,568, 492,576],
    perimeter:'M0 0H1254V779H918C894 950 774 1056 642 1059C485 1052 389 930 363 778H0Z',
    hair:'M211 503C335 502 327 566 350 605C390 285 462 404 792 323C917 363 910 480 927 564Q939 502 1047 489V0H211Z',
  },
  noor: {
    width:1254, height:1254, x:629, eyes:650, mouth:925, chin:1102,
    complexion:'#84472c', pupils:[500,757], radius:26, lips:[632,927,119,.13,.175], neck:[374,709,115,100],
    brows:[[174.4,172.7,172.4,173.1,174.1],[173.7,172.4,172.4,173.1,174]], forehead:[.93,195,8,.39],
    curls:[[362,168,10.4,9.1],[395,167.3,12,8.3],[437,170,8.3,9]],
    lashes:1, temple:3.8,
    lid:[436,650, 469,624, 529,622, 564,662, 531,667, 477,679],
    perimeter:'M0 0H1254V1101H866Q866 1040 827 1010C715 1135 537 1130 432 1012Q397 1025 386 1102H0Z',
    hair:'M0 0H1254V1118H848Q828 1022 815 1016C940 828 975 690 866 591Q850 570 861 542L842 523Q798 549 772 520Q752 500 761 459Q738 469 721 451Q715 500 682 499Q667 544 637 527C632 582 602 594 569 565Q538 564 512 536Q487 552 445 527Q450 564 395 578C301 659 327 853 437 1014Q401 1018 370 1115H0Z',
  },
  val: {
    width:971, height:1619, x:500, eyes:494, mouth:740, chin:895,
    complexion:'#b97955', pupils:[395,604], radius:21, lips:[502,743,100,.1,.135], neck:[371,900,252,52],
    brows:[[179,176,174.5,175.1,176.6],[178.3,175.5,174.5,175.1,176.2]], forehead:[.83,164,7,.13],
    lashes:.65, temple:1.4,
    lid:[348,496, 374,475, 415,469, 447,507, 412,504, 382,516],
    perimeter:'M0 0H971V1057C950 1074 938 1042 918 1027Q940 1062 931 1091Q928 1064 915 1049Q928 1077 919 1085Q916 1067 906 1058C909 1085 894 1104 903 1152Q890 1126 889 1098C880 1133 911 1197 886 1294C875 1342 853 1363 870 1417Q854 1391 858 1360C850 1424 922 1471 874 1579Q889 1531 866 1497C882 1538 859 1596 827 1608Q845 1577 831 1547C815 1506 776 1495 758 1447Q766 1471 795 1511C708 1418 765 1343 784 1281Q800 1212 754 1141Q779 1186 777 1221C765 1123 655 1094 670 938Q665 979 671 1003Q665 973 666 826Q511 968 335 817C348 940 325 1002 304 1037Q324 988 322 960C308 1070 232 1113 211 1190Q222 1159 230 1123C214 1162 173 1184 176 1263C179 1314 217 1374 172 1445Q188 1408 181 1385C177 1481 100 1514 109 1603Q96 1564 120 1508C75 1541 72 1542 69 1594Q64 1557 95 1514C163 1421 55 1301 90 1181Q78 1203 76 1237Q77 1157 121 1051Q102 1070 87 1124Q90 1080 104 1040C76 1078 70 1077 45 1093Q63 1077 76 1046Q56 1079 0 1104Z',
    hair:'M0 0H971V801H675C752 690 792 457 648 395C581 351 561 264 508 225Q366 372 314 402C231 528 247 710 316 801H0Z',
  },
};
const svg = (type, attrs, parent) => window.SongKit.svg(type, attrs, parent);

// Positions and radii in pupil distances from the eye line. The live SVG
// and its cached image share the same light sources and falloff.
const windowLights = [
  ['skylight', -.61, -.51, 1.53, 2.65, '#19233d', .16],
  ['dawn', -1.49, .48, .69, 1.47, '#ff6638', .31],
  ['pendant', 1.43, -.28, .76, 2.02, '#ff9740', .24],
];
const lightStops = [[0,1], [.54,.55], [1,0]];

// Each brow, eye, lip and cheek samples the same pattern. Composite the
// static light at the image's native resolution once per material, so
// moving these samples doesn't have to re-rasterize the mask and gradients.
const litAtlases = new WeakMap();
async function bakeWindowLight(image, map) {
  const canvas = document.createElement('canvas');
  try {
    if (!canvas.toBlob || !URL.createObjectURL) return;
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sx = canvas.width / map.width, sy = canvas.height / map.height;
    const span = map.pupils[1] - map.pupils[0];
    for (const [,cx,cy,rx,ry,color,opacity] of windowLights) {
      ctx.setTransform(rx*span*sx, 0, 0, ry*span*sy, (map.x+cx*span)*sx, (map.eyes+cy*span)*sy);
      const ramp = ctx.createRadialGradient(0,0,0,0,0,1);
      for (const [offset,amount] of lightStops) {
        ramp.addColorStop(offset, color + Math.round(255*opacity*amount).toString(16).padStart(2,'0'));
      }
      ctx.fillStyle = ramp;
      ctx.fillRect(-1,-1,2,2);
    }
    // Mask all the lights together before placing the hair and face behind
    // them. This preserves the original translucent fringe, strand by strand.
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(image,0,0);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(image,0,0);
    const png = await new Promise(resolve => canvas.toBlob(resolve));
    if (png && !ctx.isContextLost?.()) return URL.createObjectURL(png);
  } catch {
    // Canvas export may be disabled. The original SVG stays in use.
  } finally {
    canvas.width = 0;
  }
}

async function useLitAtlas(texture, atlas, map) {
  const src = await litAtlases.get(map);
  if (!src || !atlas.isConnected || !texture.decode) return;
  const lit = texture.cloneNode(false);
  lit.id = atlas.id;
  lit.setAttribute('href', src);
  // Check in the actual portrait document, including its image policy.
  try { await lit.decode(); } catch { return; }
  if (atlas.isConnected) atlas.replaceWith(lit);
}

function windowLight(texture, map, scale, prefix) {
  const atlas = svg('g', {});
  // Keep the mask and its source together when the cached image takes over.
  const defs = svg('defs', {}, atlas);
  texture.id = prefix + 'source';
  atlas.append(texture);
  const silhouette = svg('mask', {id:prefix + 'silhouette', 'mask-type':'alpha'}, defs);
  svg('use', {href:'#' + texture.id}, silhouette);
  const light = svg('g', {mask:'url(#' + silhouette.id + ')'}, atlas);
  const span = (map.pupils[1] - map.pupils[0]) * scale;
  const plane = svg('g', {transform:`translate(${2 + map.x*scale} ${2 + map.eyes*scale}) scale(${span})`}, light);
  for (const [name,cx,cy,rx,ry,color,opacity] of windowLights) {
    const ramp = svg('radialGradient', {id:prefix + name}, defs);
    for (const [offset, amount] of lightStops) {
      svg('stop', {offset, 'stop-color':color, 'stop-opacity':opacity*amount}, ramp);
    }
    svg('ellipse', {cx,cy,rx,ry,fill:'url(#' + ramp.id + ')'}, plane);
  }
  void useLitAtlas(texture, atlas, map);
  return atlas;
}

function fitMaterials(head, map, texture, defs, lighting) {
  const scale = 40 / (map.mouth - map.eyes);
  const x = 400 - map.x * scale;
  const y = 185 - map.eyes * scale;
  const prefix = head.dataset.heroStyleScope + '-surface-';
  const slot = name => head.querySelector(`[data-hero-slot="${name}"]`);
  const plane = name => slot(name)?.closest('[data-hero-turn-plane]');
  const cheek = plane('face-clear');
  const hair = plane('hairline');
  const nose = head.querySelector('[data-hero-nose-layer]');
  if (!cheek || !hair || !nose) return;

  // The contours follow the hair roots and jaw in native texture coordinates.
  function contour(name, d) {
    const clip = svg('clipPath', {id:prefix + name}, defs);
    svg('path', {d, 'clip-rule':'evenodd', transform:`translate(${x} ${y}) scale(${scale})`}, clip);
    return `url(#${clip.id})`;
  }
  const outline = contour('outline', map.perimeter);
  const fringe = contour('hair', map.hair);
  const pattern = svg('pattern', {
    id:prefix + 'material', patternUnits:'userSpaceOnUse', x:x-2, y:y-2,
    width:map.width * scale + 4, height:map.height * scale + 4,
  }, defs);
  const atlas = lighting === 'window-dawn' ? windowLight(texture, map, scale, prefix) : texture;
  atlas.id = prefix + 'atlas';
  pattern.append(atlas);
  const paint = 'url(#' + pattern.id + ')';
  function surface(parent, clip) {
    return svg('g', {'clip-path':clip}, parent);
  }
  function coat(parent, attrs) {
    svg('rect', {x, y, width:map.width * scale, height:map.height * scale, fill:paint, ...attrs}, parent);
  }

  // Each brow has an independent pivot. Use the nearby forehead as the
  // backing under the hairs so a raised brow never reveals flat paint.
  function falloff(name, color) {
    const fade = svg('radialGradient', {id:prefix + name}, defs);
    for (const [offset, opacity] of [[0,1],[.67,1],[1,0]]) {
      svg('stop', {offset, 'stop-color':color, 'stop-opacity':opacity}, fade);
    }
    return 'url(#' + fade.id + ')';
  }
  const fade = falloff('fade', 'black');
  const edge = falloff('edge', 'white');
  const gaps = svg('mask', {id:prefix + 'sockets', maskUnits:'userSpaceOnUse', x:300, y:60, width:200, height:320}, defs);
  svg('rect', {x:300, y:60, width:200, height:320, fill:'white'}, gaps);
  function socket(cx, cy, rx, ry) {
    svg('ellipse', {cx, cy, rx, ry, fill:fade}, gaps);
  }
  // Only replace the flat colours after the texture has decoded. Keep the
  // live brow, eye and mouth geometry and Val's fitted glasses intact.
  for (const name of ['hair', 'hairline', 'hair-root', 'ear-shape', 'facial-hair','head-shape','face-clear']) {
    slot(name)?.setAttribute('opacity', '0');
  }
  for (const original of head.querySelectorAll('[data-hero-polish="face"],[data-hero-cheek-surface],[data-hero-face-detail-surface],[data-hero-head-feature-layer]')) {
    original.setAttribute('opacity','0');
  }
  // Keep the occlusion on the head side of the moving collar. Its dense
  // centre hides under the chin and falls off across the upper neck.
  const shadow = svg('radialGradient',{id:prefix+'jaw-shadow'},defs);
  for (const [offset,opacity] of [[0,.89],[.39,.73],[.66,.32],[1,0]]) {
    svg('stop',{offset,'stop-color':'#210d09','stop-opacity':opacity},shadow);
  }
  const contact = svg('ellipse',{cx:400,cy:y + map.chin*scale - 4,rx:31,ry:14,
    fill:'url(#'+shadow.id+')'},cheek);
  const skin = surface(cheek, outline);
  // Sample inside the temples. Noor's fringe covers the whole forehead,
  // so the light on the upper cheek provides her corresponding skin tone.
  const [crop,top,height,depth] = map.forehead;
  const width = 80*crop;
  const browShade = svg('linearGradient', {id:prefix+'under-brow', x1:'0%', x2:'0%', y1:'0%', y2:'100%'},defs);
  for (const [offset,opacity] of [[0,0],[.43,depth*.44],[.75,depth],[1,depth+.07]]) {
    svg('stop',{offset,'stop-color':'#38180d','stop-opacity':opacity},browShade);
  }
  const area = {x:360,y:165,width:80,height:19};
  svg('rect',{...area,fill:sample('forehead',map.x-width/(2*scale),map.eyes+(top-185)/scale,width/scale,height/scale)},skin);
  svg('rect',{...area,fill:'url(#'+browShade.id+')'},skin);
  const socketShade = svg('radialGradient',{id:prefix+'socket-shade'},defs);
  svg('stop',{offset:0,'stop-color':'#31140b','stop-opacity':.27},socketShade);
  svg('stop',{offset:1,'stop-color':'#31140b','stop-opacity':0},socketShade);
  for (const cx of [391,409]) {
    svg('ellipse',{cx,cy:179,rx:11,ry:6,fill:'url(#'+socketShade.id+')'},skin);
  }
  // Keep the shadow of the fringe on the forehead as the brow pulls away.
  for (const [cx,cy,rx,ry] of map.curls ?? []) {
    svg('ellipse',{cx,cy,rx:rx*1.21,ry:ry*1.35,fill:fade,opacity:.34},skin);
  }
  coat(skin, {mask:`url(#${gaps.id})`});
  const settleHair = map === surfaces.val ? fitValHair(skin, y, scale) : null;
  // The mandible rotates about the ears. Only the front edge of the chin
  // drops visibly in this camera angle. Feather its join below the lower lip.
  const jawFade = svg('linearGradient', {id:prefix + 'jaw-fade', gradientUnits:'userSpaceOnUse',
    x1:0, y1:229, x2:0, y2:241}, defs);
  svg('stop', {offset:0, 'stop-color':'black'}, jawFade);
  svg('stop', {offset:1, 'stop-color':'white'}, jawFade);
  const jawMask = svg('mask', {id:prefix + 'jaw'}, defs);
  svg('path', {d:'M364 229H436Q430 245 417 261H383Q370 245 364 229Z', fill:'url(#' + jawFade.id + ')'}, jawMask);
  const jaw = surface(cheek, outline);
  coat(jaw, {x:364, y:229, width:72, height:32, mask:'url(#' + jawMask.id + ')'});
  coat(surface(surface(hair, outline), fringe));
  // The eyebrows pass behind the curls, including when the inner ends
  // lift up to the fringe. The curl silhouette stays with the scalp.
  if (map.curls) plane('eyebrow')?.after(hair);
  // Feather the nasal bridge into the cheeks as the tip turns toward
  // the viewer. A hard outline shows a second bridge in oblique poses.
  const bridge = svg('mask', {id:prefix + 'nose'}, defs);
  svg('ellipse', {cx:400,cy:203,rx:14,ry:16,fill:edge},bridge);
  coat(nose, {x:386,y:187,width:28,height:32,mask:'url(#' + bridge.id + ')'});
  const express = fitBrows({slot,defs,map,prefix,coat,socket,edge,fade});

  // Reuse the decoded texture at the scale of each moving surface. The
  // pupil moves within the eyelids and the lips have independent bounds.

  function sample(name, left, top, width, height, fallback) {
    const region = [2 + left*scale, 2 + top*scale, width*scale, height*scale];
    const tile = svg('pattern', {
      id:prefix + name, width:1, height:1, preserveAspectRatio:'none',
      viewBox:region.join(' '),
    }, defs);
    // WebKit can resolve the image reference a frame after the pattern.
    if (fallback) svg('rect', {x:region[0], y:region[1], width:region[2], height:region[3], fill:fallback}, tile);
    svg('use', {href:'#' + atlas.id}, tile);
    return 'url(#' + tile.id + ')';
  }
  const neck = head.closest('.oc-figure').querySelector('[data-mars-neck]');
  if (neck) neck.setAttribute('fill', sample('neck', ...map.neck));
  const {blink,speak} = fitFeatures({head, defs, map, prefix, sample, scale, paint, edge});
  // Only retire the stage face when all of its replacements are mounted.
  if (blink && speak && express) head.setAttribute('data-portrait-features','');
  let previous;
  return (amount, speech, width = 1, pose, chin = speech) => {
    settleHair?.(pose);
    express?.(pose);
    blink?.(amount, pose);
    speak?.(pose,speech,width);
    if (previous === chin) return;
    previous = chin;
    const drop = 'translate(0 ' + (chin * 2.9).toFixed(2) + ')';
    jaw.setAttribute('transform', drop);
    contact.setAttribute('transform', drop);
  };
}

function fitNeck(figure, map) {
  const neck = figure.querySelector('[data-hero-neck-base]');
  if (!neck) return;
  // The hood is open below Ari's beard. The collar conceals most of a
  // flight jacket's neck. Keep the jaw shadow attached through head turns.
  const openCollar = figure.classList.contains('oc-figure--casual-hoodie');
  const width = openCollar ? 1.6 : 1.38;
  neck.setAttribute('transform', 'translate(400 0) scale(' + width + ' 1) translate(-400 0)');
  const defs = svg('defs', {}, neck);
  const id = neck.ownerSVGElement.dataset.heroStyleScope;
  const form = svg('linearGradient', {id:id + '-neck-form'}, defs);
  // With the hood down the exposed neck starts much lower, under the
  // beard. Let the shadow taper off just before it reaches the collar.
  const shadow = svg('radialGradient', {id:id + '-neck-light', cx:openCollar ? .48 : .53,
    cy:openCollar ? .55 : .32, r:openCollar ? .44 : .49}, defs);
  for (const [offset, color, opacity] of [[0,'#341907',.93],[.25,map.complexion,.98],[.51,'#532616',.45],
    [.78,map.complexion,1],[1,'#562d1c',.97]]) {
    svg('stop', {offset, 'stop-color':color, 'stop-opacity':opacity}, form);
  }
  for (const [offset, opacity] of [[0,.89],[.32,.65],[.67,.24],[1,.02]]) {
    svg('stop', {offset, 'stop-color':'#2d130b', 'stop-opacity':opacity}, shadow);
  }
  const d = 'M384 208C386 225 388 241 384 253Q383 259 375 262Q400 273 425 262Q418 258 416 253C412 239 414 225 416 208Z';
  svg('path', {d, fill:'url(#' + form.id + ')'}, neck);
  svg('path', {d, fill:'none', 'data-mars-neck':'', opacity:.49}, neck);
  svg('path', {d:'M386 232Q388 250 398 261Q391 249 386 232M414 232Q412 250 403 261Q410 249 414 232',
    fill:map.complexion, opacity:.16}, neck);
  svg('path', {d, fill:'url(#' + shadow.id + ')'}, neck);
}

// Keep image events in the player. WebKit suppresses handlers inside the
// sandboxed portrait frame. Optional detail never holds up a conversation.
const images = new WeakMap();
export function prepareMaterial(person, priority) {
  if (!Object.hasOwn(surfaces, person.portraitMaterial) || (priority === 'low' && navigator.connection?.saveData)) return;
  if (!images.has(person)) {
    const src = new URL('../../assets/stakeholder-interviews/cast/materials/' + person.portraitMaterial + '.webp', import.meta.url);
    const image = new Image();
    image.fetchPriority = priority;
    images.set(person, loadSceneImage(image, src).then(ok => {
      if (!ok) images.delete(person);
      const map = surfaces[person.portraitMaterial];
      // At most one object URL per registered portrait for this document's
      // lifetime, including rapid switches, replays and interview restarts.
      if (ok && person.scene?.lighting === 'window-dawn' && !litAtlases.has(map)) {
        litAtlases.set(map, bakeWindowLight(image, map));
      }
      return ok ? image : null;
    }));
  }
  return images.get(person);
}

/** A blocked map leaves the complete vector portrait in place. */
export async function finishPortrait(figure, person) {
  if (!Object.hasOwn(surfaces, figure.dataset.portraitMaterial)) return;
  const map = surfaces[figure.dataset.portraitMaterial];
  const assembly = figure.querySelector('[data-hero-head-assembly]');
  if (!map || !assembly) return;
  const head = assembly.ownerSVGElement;
  // Scale about the base of the skull. The collar and neck stay attached
  // to the shoulders, including when the optional texture is unavailable.
  const flight = person.cast === 'flight-crew';
  const fit = svg('g', {transform:flight
    ? 'translate(400 200) scale(.79) translate(-400 -205)'
    : 'translate(400 205) scale(.81) translate(-400 -205)'});
  assembly.before(fit);
  fit.append(assembly);
  fitNeck(figure, map);
  const image = await prepareMaterial(person, 'auto');
  if (!image || !figure.isConnected) return;
  const defs = svg('defs', {}, head);
  const scale = 40 / (map.mouth - map.eyes);
  const texture = svg('image', {href:image.src, x:2, y:2, width:map.width * scale, height:map.height * scale}, defs);
  return fitMaterials(head, map, texture, defs, person.scene?.lighting);
}

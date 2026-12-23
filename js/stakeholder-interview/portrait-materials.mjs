import { fitBrows } from './portrait-brows.mjs';
import { fitFeatures } from './portrait-features.mjs';
import { fitDrape, fitGlasses } from './portrait-hair.mjs';
import { fitLines } from './portrait-lines.mjs';
import { lipPose } from './portrait-mouth.mjs';
import { loadSceneImage } from './scene-image.mjs';
import { skinTones } from './portrait-skin.mjs';
import { tintHands } from './wardrobe.mjs';

/**
 * A painted close-up worn over the cast's head. An actor's `material` registers the painting by
 * the midpoint of the pupils and the distance to the mouth (cast.mjs). The cast projects the
 * temples, brow, cheeks and nose at different depths when the head turns. Eyes, lids, jaw and
 * lips belong to the actor.
 */
const svg = (type, attrs, parent) => window.SongKit.svg(type, attrs, parent);

// A rig's face lights are placed in pupil distances from the eye line. The live SVG
// and its cached image share the same sources and falloff.
const lightStops = [[0,1], [.54,.55], [1,0]];

// Work in the painting's registered coordinates for both the full face and
// the small sampling window that supplies the hands with their colours.
function paintLights(ctx, map, lights) {
  const span = map.pupils[1] - map.pupils[0];
  for (const {cx,cy,rx,ry,color,strength} of lights) {
    ctx.save();
    ctx.transform(rx*span, 0, 0, ry*span, map.x+cx*span, map.eyes+cy*span);
    const ramp = ctx.createRadialGradient(0,0,0,0,0,1);
    for (const [offset,amount] of lightStops) {
      ramp.addColorStop(offset, color + Math.round(255*strength*amount).toString(16).padStart(2,'0'));
    }
    ctx.fillStyle = ramp;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
}

// Each brow, eye, lip and cheek samples the same pattern. Composite the
// static light at the image's native resolution once per material, so
// moving these samples doesn't have to re-rasterize the mask and gradients.
const litAtlases = new WeakMap();
const litAtlas = (map, lights) => litAtlases.get(map)?.get(lights);
async function bakeLight(image, map, lights) {
  const canvas = document.createElement('canvas');
  try {
    if (!canvas.toBlob || !URL.createObjectURL) return;
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(canvas.width / map.width, canvas.height / map.height);
    paintLights(ctx, map, lights);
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

async function useLitAtlas(texture, atlas, map, lights) {
  const src = await litAtlas(map, lights);
  if (!src || !atlas.isConnected || !texture.decode) return;
  const lit = texture.cloneNode(false);
  lit.id = atlas.id;
  lit.setAttribute('href', src);
  // Check in the actual portrait document, including its image policy.
  try { await lit.decode(); } catch { return; }
  if (atlas.isConnected) atlas.replaceWith(lit);
}

function sceneLight(texture, map, scale, prefix, lights) {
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
  for (const {name,cx,cy,rx,ry,color,strength} of lights) {
    const ramp = svg('radialGradient', {id:prefix + name}, defs);
    for (const [offset, amount] of lightStops) {
      svg('stop', {offset, 'stop-color':color, 'stop-opacity':strength*amount}, ramp);
    }
    svg('ellipse', {cx,cy,rx,ry,fill:'url(#' + ramp.id + ')'}, plane);
  }
  void useLitAtlas(texture, atlas, map, lights);
  return atlas;
}

function fitMaterials(head, map, texture, defs, lights, shadeNeck) {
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
  const atlas = lights.length ? sceneLight(texture, map, scale, prefix, lights) : texture;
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
  const contact = svg('ellipse',{cx:400,cy:y + map.chin*scale - 4,rx:29,ry:12,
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
  if (map.glasses) fitGlasses(head);
  const settleHair = map.drape ? fitDrape(skin, y, scale, map.drape) : null;
  const crease = fitLines({skin, map, scale});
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
  const neck = head.closest('.oc-figure').querySelector('[data-portrait-neck]');
  if (neck) neck.setAttribute('fill', sample('neck', ...map.neck));
  const {blink,speak} = fitFeatures({head, defs, map, prefix, sample, scale, paint, edge});
  // Only retire the stage face when all of its replacements are mounted.
  if (blink && speak && express) head.setAttribute('data-portrait-features','');
  let previous;
  return (amount, speech, width = 1, pose, chin = speech) => {
    settleHair?.(pose);
    const lips = lipPose(pose, speech, width);
    crease(pose, lips);
    express?.(pose);
    blink?.(amount, pose);
    speak?.(lips);
    shadeNeck?.(pose, chin);
    if (previous === chin) return;
    previous = chin;
    const drop = 'translate(0 ' + (chin * 4.6).toFixed(2) + ')';
    jaw.setAttribute('transform', drop);
    contact.setAttribute('transform', drop);
  };
}

/**
 * The neck joins a head of any size to the cast's collar: a column that is narrowest under the
 * jaw and widens into the shoulders, with the two muscles that run from behind the ears to the
 * pit of the throat. `anatomy.neck` gives its landmarks in the head's units (portrait-build.mjs).
 */
function fitNeck(figure, map, {neck:{top, chin, base, halfWidth:w}}) {
  const neck = figure.querySelector('[data-hero-neck-base]');
  if (!neck) return;
  // The fitted neck replaces the narrow column from the stage costume.
  neck.replaceChildren();
  const defs = svg('defs', {}, neck);
  const id = neck.ownerSVGElement.dataset.heroStyleScope;
  const length = base - chin;
  const dip = base + .1 * length;
  const at = (side, across, down) => (400 + side * across * w).toFixed(2) + ' ' + (chin + down * length).toFixed(2);
  const edge = side => `C${at(side,1.02,.89)} ${at(side,.97,.7)} ${at(side,.96,.45)}C${at(side,.95,.2)} ${at(side,1,0)} ${(400+side*1.05*w).toFixed(2)} ${top.toFixed(2)}`;
  // The collar covers the widening into the shoulders, so the column ends just inside it.
  const d = `M${(400-1.05*w).toFixed(2)} ${top.toFixed(2)}C${at(-1,1,0)} ${at(-1,.95,.2)} ${at(-1,.96,.45)}C${at(-1,.97,.7)} ${at(-1,1.02,.89)} ${at(-1,1.14,1)}`
    + `Q400 ${dip.toFixed(2)} ${at(1,1.14,1)}${edge(1)}Z`;
  // The column turns away from the light at both sides, a little more on the far one.
  const form = svg('linearGradient', {id:id + '-neck-form'}, defs);
  for (const [offset, color] of [[0,'#401b0e'],[.21,map.complexion],[.82,map.complexion],[1,'#592818']]) {
    svg('stop', {offset, 'stop-color':color}, form);
  }
  // The jaw's shadow is deepest right under the chin and tapers off before the collar.
  const shadow = svg('radialGradient', {id:id + '-neck-light', gradientUnits:'userSpaceOnUse',
    cx:0, cy:0, r:1}, defs);
  for (const [offset, opacity] of [[0,.68],[.38,.46],[.65,.16],[.87,.04],[1,0]]) {
    svg('stop', {offset, 'stop-color':'#2d130b', 'stop-opacity':opacity}, shadow);
  }
  // The pit of the throat between the two muscles.
  const hollow = svg('radialGradient', {id:id + '-neck-hollow'}, defs);
  for (const [offset, opacity] of [[0,.36],[.6,.14],[1,0]]) {
    svg('stop', {offset, 'stop-color':'#2d130b', 'stop-opacity':opacity}, hollow);
  }
  if (map.drape) {
    const behind = svg('linearGradient', {id:id + '-neck-hair'}, defs);
    for (const [offset, opacity] of [[0,0],[.22,1],[.78,1],[1,0]]) {
      svg('stop', {offset, 'stop-color':map.drape.shade, 'stop-opacity':opacity}, behind);
    }
    svg('rect', {x:400 - 2.1*w, y:top, width:4.2*w, height:base - top, fill:'url(#' + behind.id + ')'}, neck);
  }
  svg('path', {d, fill:'url(#' + form.id + ')'}, neck);
  svg('path', {d, fill:'none', 'data-portrait-neck':'', opacity:.28}, neck);
  // Paired sternomastoid muscles taper toward the hollow between the clavicles.
  const ridge = svg('radialGradient', {id:id+'-neck-ridge'}, defs);
  for (const [offset, opacity] of [[0,.19],[.55,.08],[1,0]]) {
    svg('stop', {offset, 'stop-color':'#ffdbb4', 'stop-opacity':opacity}, ridge);
  }
  for (const side of [-1,1]) {
    svg('ellipse', {cx:0, cy:0, rx:.19*w, ry:.67*length, fill:'url(#'+ridge.id+')',
      transform:`translate(${at(side,.59,.34)}) rotate(${side*24})`}, neck);
  }
  svg('ellipse', {cx:400, cy:chin + .96*length, rx:.3*w, ry:.2*length, fill:'url(#' + hollow.id + ')'}, neck);
  svg('path', {d, fill:'url(#' + shadow.id + ')'}, neck);
  function shade({yaw = 0, nod = 0, tilt = 0}, jaw) {
    const x = 400 + 4.8*yaw, y = chin + 4.1*nod + 3.8*jaw;
    shadow.setAttribute('gradientTransform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${1.42*w} ${.91*length})`);
  }
  shade({}, 0);
  return shade;
}

// Keep image events in the player. WebKit suppresses handlers inside the
// sandboxed portrait frame. Optional detail never holds up a conversation.
const images = new WeakMap();
export function prepareMaterial(actor, priority) {
  const map = actor.material;
  if (!map || (priority === 'low' && navigator.connection?.saveData)) return;
  if (!images.has(map)) {
    const src = new URL('../..' + map.image, import.meta.url);
    const image = new Image();
    image.fetchPriority = priority;
    images.set(map, loadSceneImage(image, src).then(ok => {
      if (!ok) images.delete(map);
      return ok ? image : null;
    }));
  }
  const lights = actor.lighting?.face ?? [];
  // At most one object URL per painting and light for this document's
  // lifetime, including rapid switches, replays and interview restarts.
  if (lights.length && !litAtlas(map, lights)) {
    if (!litAtlases.has(map)) litAtlases.set(map, new Map());
    litAtlases.get(map).set(lights, images.get(map).then(image => image && bakeLight(image, map, lights)));
  }
  return images.get(map);
}

// A single character can appear under different lights in two scenes.
const skins = new WeakMap();
function tones(image, actor) {
  if (!skins.has(actor)) {
    const {material, lighting} = actor;
    skins.set(actor, skinTones(image, material, ctx => paintLights(ctx, material, lighting?.face ?? [])));
  }
  return skins.get(actor);
}

/**
 * Seat the head on the body by the actor's build, then dress it in its painting.
 * A blocked painting leaves the complete vector portrait in place, at the same size.
 */
export async function finishPortrait(figure, actor, anatomy, body) {
  // Cast the hand and cuff shadows away from the scene's edge light,
  // even while the face loads or if its pixels cannot be sampled.
  const rim = actor.lighting?.rim;
  if (rim) body?.light?.([rim.offset, -1]);
  const map = actor.material;
  const assembly = figure.querySelector('[data-hero-head-assembly]');
  if (!anatomy || !assembly) return;
  const head = assembly.ownerSVGElement;
  // The collar and neck stay attached to the shoulders, including when
  // the optional texture is unavailable.
  const fit = svg('g', {transform:anatomy.transform});
  assembly.before(fit);
  fit.append(assembly);
  if (!map) return;
  const shadeNeck = fitNeck(figure, map, anatomy);
  const image = await prepareMaterial(actor, 'auto');
  if (!image || !figure.isConnected) return;
  // Only infer direction from the cheeks in a scene without an explicit light.
  const skin = tones(image, actor);
  if (skin) {
    tintHands(figure, { ...skin, ...actor.hands });
    if (!rim) body?.light?.(skin.key);
  }
  const defs = svg('defs', {}, head);
  const scale = 40 / (map.mouth - map.eyes);
  const texture = svg('image', {href:image.src, x:2, y:2, width:map.width * scale, height:map.height * scale}, defs);
  return fitMaterials(head, map, texture, defs, actor.lighting?.face ?? [], shadeNeck);
}

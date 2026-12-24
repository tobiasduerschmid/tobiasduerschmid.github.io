import { borders, underJaw } from './borders.mjs';

// Rasterize once at texture upload. Mip filtering then gives the same
// antialiased edge when the actor moves, turns or scales down on a phone.
// Red is solid coverage. Green limits strand recovery to the hairline.
export function silhouetteAtlas(portraits, limit) {
  const canvas = document.createElement('canvas');
  canvas.height = Math.min(1448, Math.floor(limit / portraits.length));
  canvas.width = canvas.height * portraits.length;
  const ctx = canvas.getContext('2d', { alpha:false });
  if (!ctx) return;
  ctx.scale(canvas.height/724,canvas.height/724);
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#f00';
  for (const { hair, roots, loose, cheek, body, jaw, jawline, wisps, jawShadow } of portraits) {
    ctx.fill(new Path2D(hair + ' ' + cheek + ' ' + body));
    // The green channel is reserved for the independently lit hair.
    // Keep the painted wisps in a soft band around the main silhouette.
    const locks = new Path2D(hair+' '+roots);
    ctx.fillStyle='#0f0';
    ctx.fill(locks);
    // Where the background is visible between curls, the traced
    // locks already include the outermost usable colour.
    if (!wisps) {
      ctx.strokeStyle='rgb(0,19,0)';
      for (let radius=1;radius<=7;radius++) {
        ctx.lineWidth=2*radius;
        ctx.stroke(locks);
      }
    }
    // The head ends at the underside of the jaw. The costume and neck
    // stay behind the chin when the mandible swings forward.
    ctx.fillStyle = '#00f';
    ctx.fill(new Path2D(hair+' '+cheek+' '+jawline));
    // Reduce coverage only on the inside of a contour. The yellow
    // multiplier softens just the blue (skin) channel over the throat.
    // Black thins all layers at the loose curls, including the scalp, but not
    // the bare face beside them: the scene would shine through a cheek.
    function feather(path, colour, width, within) {
      const boundary = new Path2D(path);
      ctx.save();
      if (within) ctx.clip(within,'evenodd');
      ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = colour;
      ctx.lineCap = 'round';
      for (let i=1; i<=12; i++) {
        ctx.lineWidth=width*i/6;
        ctx.stroke(boundary);
      }
      ctx.restore();
    }
    if (wisps) {
      const density=ctx.createLinearGradient(0,0,724,0);
      for (const [at,amount] of wisps) density.addColorStop(at/724,'rgba(0,0,0,'+amount+')');
      const allButFace=new Path2D();
      allButFace.rect(0,0,724,724);
      allButFace.addPath(new Path2D(hair+' '+cheek+' '+jawline));
      allButFace.addPath(locks);
      feather(hair,density,14,allButFace);
    }
    // Locks that hang free are traced one by one, down to their tips.
    if (loose) {
      ctx.fillStyle='#fff';
      ctx.fill(new Path2D(loose));
    }
    if (jawShadow) {
      const fade=ctx.createLinearGradient(jawShadow.start,0,jawShadow.end,0);
      fade.addColorStop(0,'rgba(255,255,0,.20)');
      fade.addColorStop(1,'rgba(255,255,0,0)');
      feather(jaw,fade,9);
    }
    ctx.fillStyle = '#f00';
    ctx.translate(724,0);
  }
  return canvas;
}

// Material boundaries are measured in the bind camera. The visible edge
// of the hair and the outline of the entire head are different curves.
// The channels store locks, hardware, and two coordinates for the hidden
// skin. No per-frame searches or repeated texture bands at disocclusions.
//
// The film and the bridge show the same people with contexts of their own.
// The second one takes over what the first has worked out, because this
// takes a quarter of a second and the film ends in the middle of a movement.
const known=new WeakMap();
// Two thirds of a point covered, out of 255: from here on the shader draws the
// scalp in the shade of the hair.
const mostly=170;
export function materialFields(outlines,side) {
  return outlines.map(outline=>{
    if (known.get(outline)?.side!==side) known.set(outline,{ side, fields:workOut([outline],side)[0] });
    return known.get(outline).fields;
  });
}

function workOut(outlines,side) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.scale(side/724,side/724);
  ctx.lineJoin='round';
  function coverage(path,clearance=0,filled=true) {
    ctx.clearRect(0,0,724,724);
    const region=new Path2D(path);
    if (filled) ctx.fill(region);
    if (clearance) {
      ctx.save();
      if (clearance<0) ctx.globalCompositeOperation='destination-out';
      ctx.lineWidth=2*Math.abs(clearance);
      ctx.stroke(region);
      ctx.restore();
    }
    const data=ctx.getImageData(0,0,side,side).data;
    const alpha=new Uint8Array(side*side);
    for (let i=0;i<alpha.length;i++) alpha[i]=data[i*4+3];
    return alpha;
  }
  return outlines.map(({hair,roots,loose='',cheek,jaw,jawline,nape,body,equipment='',cable=''})=>{
    const scalp=coverage(hair+' '+roots+' '+loose);
    // Reserve a strip of skin under every root for the relative travel
    // of brow, hair and skull. A coarse mip average misses narrow parts
    // in the fringe. Erode the actual contour in camera units instead.
    const interior=coverage(hair+' '+roots,-9);
    const mask=coverage(equipment);
    const occlusion=coverage(equipment,1.25);
    const wire=cable && coverage(cable,2);
    // At the edge of the locks the skin shows the painting, as the locks do.
    // The colour of the bare skin beside them would stand there as a row of
    // dots: it is brighter, and a point takes it whole or not at all.
    for (let i=0;i<scalp.length;i++) {
      if (scalp[i]>=mostly) occlusion[i]=Math.max(occlusion[i],scalp[i]);
    }
    // The jaw swings over the neck and takes its shadow along, so a wide strip of
    // the neck beside it has to be free of both. The hair behind an ear stays
    // where it is. A wide strip there would only replace neck that is painted.
    const head=coverage(hair+' '+cheek+' '+jawline,3), swing=coverage(jaw,12,false);
    for (let i=0;i<head.length;i++) head[i]=Math.max(head[i],swing[i]);
    if (wire) for (let i=0;i<head.length;i++) head[i]=Math.max(head[i],wire[i]);
    const behind=backgroundField(head,side);
    // Only the actual neck and costume may show through behind a moving
    // silhouette. Extend their visible colour up under the mandible,
    // never across from the cabin, a plume of hair or an earpiece.
    const torso=coverage(nape+' '+body);
    for (let i=0;i<torso.length;i++) behind[4*i]=torso[i];
    underJaw(behind,head,side,side);
    const materials=backgroundField(occlusion,side);
    for (let i=0;i<scalp.length;i++) {
      // Red distinguishes bare skin, root shadow and fully hidden scalp.
      materials[4*i]=interior[i]===255 ? 255 : Math.round(.75*scalp[i]);
      materials[4*i+1]=mask[i];
    }
    // A narrow microphone crosses skin, then the dark shadow beneath
    // the jaw. Interpolate the two visible banks at each cross section.
    // Nearest-colour extension alone leaves a hard medial line here.
    if (wire) {
      for (let x=0;x<side;x++) {
        for (let y=0;y<side;y++) {
          if (!wire[y*side+x]) continue;
          const first=y;
          while (y<side && wire[y*side+x]) y++;
          for (let j=first;j<y;j++) {
            const k=4*(j*side+x);
            materials[k+1]=64;
            materials[k+2]=j-first+1;
            materials[k+3]=y-j;
          }
        }
      }
    }
    return [materials,behind];
  });
}

function backgroundField(mask,side) {
  const data=new Uint8Array(4*side*side);
  data.fill(255);
  borders(data,mask,side,side);
  return data;
}

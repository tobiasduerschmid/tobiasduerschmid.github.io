// Landmarks follow each arch from temple to glabella, in the coordinate
// system of the eye pivots. The two tails on a face are rarely symmetric.
const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const paint = node => 'url(#' + node.id + ')';
const round = n => +n.toFixed(3);

export function fitBrows({slot, defs, map, prefix, coat, socket, edge, fade}) {
  const brows = slot('eyebrow');
  if (!brows) return;
  brows.replaceChildren();
  const joints = [];
  for (const [index,points] of map.brows.entries()) {
    const side = index ? -1 : 1;
    const pivot = 400 - side * 22;
    const arch = svg('g',{},brows);
    // Follow the full arch underneath. Stop just inside the outer roots
    // on the moving part so the rim light at the temple stays put.
    const cover = svg('mask',{id:prefix+'brow-'+index},defs);
    for (const [i,y] of points.entries()) {
      const tailInset = i === 0 ? side*(index ? map.temple : map.leftTemple ?? map.temple) : 0;
      const cx = pivot + side * (i-2)*5.6 + tailInset;
      const ry = i === 0 ? 3.28 : 4.68;
      const rx = i === 0 ? 3.39 : i === 4 ? 6.54 : 6.04;
      socket(cx,y,rx,ry);
      svg('ellipse',{cx:cx+tailInset*.45,cy:y,rx,ry:ry*.94,fill:edge},cover);
    }
    // Exclude overhanging curls in the source as well as in the final
    // pose. Otherwise lowering the brow drags a second curl out with it.
    for (const [cx,cy,rx,ry] of map.curls ?? []) {
      svg('ellipse',{cx,cy,rx,ry,fill:fade},cover);
    }
    // The inner end can lift in concern while the temple stays nearly
    // still. The two portions meet at the same point above the pupil.
    const blend = svg('linearGradient',{id:prefix+'brow-weight-'+index,gradientUnits:'userSpaceOnUse',
      x1:pivot-side*2.5,x2:pivot+side*2.5},defs);
    for (const [offset,color] of [[0,'black'],[1,'white']]) {
      svg('stop',{offset,'stop-color':color},blend);
    }
    const weights = svg('mask',{id:prefix+'brow-joint-'+index},defs);
    svg('rect',{x:pivot-20,y:164,width:40,height:21,fill:paint(blend)},weights);
    const tail = svg('g',{},arch);
    const root = svg('g',{},arch);
    const attrs = {y:165,height:19,mask:paint(cover)};
    coat(tail,{...attrs,x:side === 1 ? pivot-17 : pivot-2.5,width:19.5});
    coat(svg('g',{mask:paint(weights)},root),{...attrs,x:pivot-18,width:36});
    joints.push({side,pivot,arch,tail,root,y:points[2]});
  }

  let previous;
  return ({brow,browBias,misery,frown,wide,happy}) => {
    const state = [brow,browBias,misery,frown,wide,happy].map(round).join();
    if (state === previous) return;
    previous = state;
    for (const {side,pivot,arch,tail,root,y} of joints) {
      const raised = brow + (side > 0 ? 1 : -.48) * browBias;
      const draw = side * (1.24*frown + .67*misery);
      // In sorrow the inner end lifts and the brows draw together. A brow is anchored
      // along its length, so it bows there. It does not swing up like a hinge.
      const peak = -3.3*raised - .52*wide - .84*misery + 1.3*frown + .28*happy;
      const inner = -3.1*raised - 3.5*misery + 4.16*frown;
      const outer = -1.42*raised - .32*wide + .32*misery;
      const rotate = angle => 'rotate(' + round(side * angle) + ' ' + pivot + ' ' + y + ')';
      arch.setAttribute('transform','translate(' + round(draw) + ' ' + round(peak) + ')');
      tail.setAttribute('transform',rotate(4.8*(peak-outer)));
      root.setAttribute('transform',rotate(3.84*(inner-peak)));
    }
  };
}

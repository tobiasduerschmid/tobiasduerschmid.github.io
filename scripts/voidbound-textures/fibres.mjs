// Bake signed relief offline. The neutral value is 128. A dark shaft and
// its much finer lit edge survive mip filtering as a single soft strand.
export function drawFibres(ctx, field, region, seed) {
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const signed=()=>2*random()-1;
  function strand(path, width, strength) {
    ctx.lineWidth=width;
    ctx.strokeStyle=strength>0?'white':'black';
    ctx.globalAlpha=Math.min(.95,Math.abs(strength));
    ctx.stroke(path);
  }
  function filament(x,y,cx,cy,u,v,width,strength) {
    // A single closed crescent avoids the square tips of a stroked line.
    const norm=width/Math.max(1,Math.hypot(u-x,v-y));
    const dx=norm*(y-v), dy=norm*(u-x);
    const path=new Path2D();
    path.moveTo(x,y);
    path.quadraticCurveTo(cx+dx,cy+dy,u,v);
    path.quadraticCurveTo(cx-dx,cy-dy,x,y);
    ctx.fillStyle=strength>0?'white':'black';
    ctx.globalAlpha=Math.min(.95,Math.abs(strength));
    ctx.fill(path);
  }
  function trace(contour) {
    const [start]=contour[0], end=contour.at(-1)[0];
    const length=Math.abs(end-start);
    function point(t, across) {
      const x=start+(end-start)*t;
      let i=1;
      while(i<contour.length-1 && t>(contour[i][0]-start)/(end-start)) i++;
      const a=contour[i-1], b=contour[i];
      const f=(x-a[0])/(b[0]-a[0]);
      const y=k=>a[k]+f*(b[k]-a[k]);
      return [x,y(1)+(y(2)-y(1))*across];
    }
    // Medial roots grow nearly upright, converging into overlapping
    // fans above and below the arch. The tail follows the bone.
    for(let i=0;i<length*2.35;i++) {
      const t=random()*.975;
      const top=random()<.32;
      const root=top ? .02+.39*random() : .57+.45*random();
      const lift=top ? .09+.18*random() : -.31-.31*random();
      const span=Math.min(1.01-t,(.045+.17*Math.min(1,t*5))*(.42+.83*random()));
      const [x,y]=point(t,root);
      const [u,v]=point(t+span,root+lift);
      const [cx,cy]=point(t+span*.4,root+lift*.76);
      const angle=1.45*signed();
      // Thin wisps in the foreground cross Sophia's brow.
      const behind=region.wisps?.some(([from,to])=>x>=from&&x<=to);
      const strength=(.37+.53*random())*(behind ? .32 : 1);
      const tip=v+signed();
      filament(x,y+angle,cx,cy-1.3,u,tip,.6+.45*random(),-strength);
      filament(x,y+angle-.43,cx,cy-1.94,u,tip-.3,.34+.22*random(),strength*(.19+.34*random()));
    }
  }

  function cover(outline, step, length, curl) {
    const path=new Path2D(outline);
    ctx.save();
    ctx.clip(path);
    const [left,top,side]=field.area;
    // Fade the roots into the temple or cheek. A hard polygon edge is
    // particularly visible where sparse stubble gives way to bare skin.
    const mask=new OffscreenCanvas(side,side).getContext('2d');
    mask.translate(-left,-top);
    mask.filter='blur(5px)';
    mask.fill(path);
    const density=mask.getImageData(0,0,side,side).data;
    for(let j=0;j<side*side/step;j++) {
      let x=left+random()*side, y=top+random()*side;
      const alpha=density[4*(Math.floor(x-left)+Math.floor(y-top)*side)+3]/255;
      if (alpha<.14) continue;
      let angle=field.flow(x,y)+.18*signed();
      const extent=length*(.56+.64*random());
      const bend=curl*signed();
      const curve=new Path2D();
      curve.moveTo(x,y);
      for(let d=0;d<extent;d+=1.4) {
        // A structure tensor gives an axis, with no preferred direction.
        // Choose the continuation nearest the previous tangent.
        angle+=.26*Math.sin(2*(field.flow(x,y)-angle))+bend;
        x+=1.4*Math.cos(angle);
        y+=1.4*Math.sin(angle);
        curve.lineTo(x,y);
      }
      strand(curve,.32+random()*.63,signed()*(.29+.48*random())*alpha*alpha);
    }
    ctx.restore();
  }
  cover(region.scalp,region.length*.64,region.length,region.bend);
  if(region.beard) cover(region.beard,4.8,9,.12);
  if(region.stubble) cover(region.stubble,3,2.8,.08);
  for(const contour of region.brows) trace(contour);
  for(const [index,eye] of region.eyes.entries()) {
    const size=(eye.at(-1)[0]-eye[0][0])/64;
    for(let i=1;i<eye.length;i++) {
      const [x,y]=eye[i-1], [u,v]=eye[i];
      for(let j=x+random();j<u;j+=size*(.9+random())) {
        const root=y+(v-y)*(j-x)/(u-x);
        const arc=Math.sin(Math.PI*(j-eye[0][0])/(64*size));
        const reach=(3.2+5.6*random())*size*arc;
        const fan=(index?1:-1)*(.15+.65*random())*reach;
        filament(j,root-.5,j+.2*fan,root-reach*.66,j+fan,root-reach,.73*size,-.65);
      }
    }
  }
  // Vertical furrows fan out from the two lip margins. Leave the
  // opening empty so no lines cross the teeth in the engineering shot.
  const seam=region.lips;
  const width=seam.at(-1)[0]-seam[0][0];
  for(let i=1;i<seam.length;i++) {
    const [x,top,bottom]=seam[i-1], [u,a,b]=seam[i];
    for(let j=x+random();j<u;j+=.83+random()) {
      const f=(j-x)/(u-x), arc=2*(j-seam[0][0])/width-1;
      for(const side of [-1,1]) {
        const margin=side<0 ? top+(a-top)*f : bottom+(b-bottom)*f;
        const start=margin+side*(1+random()*3);
        const length=side*width*(.03+.084*random())*(1-arc*arc);
        const tip=j+signed()+2.5*arc;
        filament(j,start,j+signed(),start+length*.42,tip,start+length,.7,-.24);
        filament(j+.5,start,j+.6,start+length*.42,tip+.5,start+length,.51,.22);
      }
    }
  }
  ctx.globalAlpha=1;
}

// Estimate the local comb direction from the lighting gradients on the
// reference. Smooth second moments, so opposite gradients reinforce.
export function combField(image,area) {
  const [left,top,side]=area;
  const pixels=image.data;
  const luma=Float32Array.from({length:side*side},(_,i)=>
    .25*pixels[4*i]+.6*pixels[4*i+1]+.15*pixels[4*i+2]);
  const xx=new Float32Array(luma.length),xy=new Float32Array(luma.length);
  for(let i=side;i<luma.length-side;i++) {
    const dx=luma[i+1]-luma[i-1], dy=luma[i+side]-luma[i-side];
    xx[i]=dx*dx-dy*dy;
    xy[i]=2*dx*dy;
  }
  const theta=new Float32Array(luma.length);
  for(let y=3;y<side-3;y++) for(let x=3;x<side-3;x++) {
    let a=0,b=0;
    for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++) {
      const i=x+k+(y+j)*side;
      a+=xx[i];
      b+=xy[i];
    }
    theta[x+y*side]=.5*Math.atan2(-b,-a);
  }
  return {area,flow:(x,y)=>theta[Math.round(x-left)+side*Math.round(y-top)] ?? 0};
}

const up=[0,-1,0];
export const fir=13;

// A fir as three layers: boughs around the trunk, twigs along each bough,
// sprays of needles along each twig. Every tree draws its own habit first,
// so no two have the same outline. The normal of a point carries what the
// night does to it: how green it looks and how much sky it faces. BARE is
// how far up the first bough grows, TOP where a storm broke the trunk.
export function growFir({point,indices,quad},random,[x,y,z],h,{boughs,twigs,sprays,breadth,green=.4,bare=.05,crooked=0,top=1}) {
  const lean=(random()-.5)*(.05+.1*crooked), bow=(random()-.5)*(.05+.22*crooked);
  const reach=breadth*(.9+.25*random());
  const taper=.72+.3*random();
  const gaps=.18+.16*random();
  const spine=u=>x+h*(lean*(u-1)+bow*(u*u-1));
  const place=(px,py,pz,shade,sky,u)=>point([px,py,pz],[green,sky,0],fir,u,shade);

  // The trunk follows the same curve as the boughs that hide it.
  let left, right;
  for (let i=0;i<=8;i++) {
    const u=top*i/8, r=h*.008*(1.05-u);
    const a=place(spine(u)-r,y-u*h,z,.04,0,u), b=place(spine(u)+r,y-u*h,z,.04,0,u);
    if (i) quad(left,right,b,a);
    [left,right]=[a,b];
  }

  const turn=6*random();
  let below=0;
  for (let i=0;i<boughs;i++) {
    // Some boughs are missing or stunted, and the sky shows there.
    below=(i+.9*random())/boughs;
    const u=top*.995-(top*.995-bare)*below**1.25;
    const stunted=i%3===1 ? .4 : random()<gaps ? .5+.3*random() : 1;
    const length=h*(reach*(1.005-u)**taper+.014)*(.66+.5*random())*stunted;
    const angle=turn+i*2.4+1.1*random();
    const dx=Math.sin(angle), dz=Math.cos(angle);
    // Old boughs hang and turn up at the tip. Young ones near the top rise.
    const droop=.95*(1-u)*(.6+.8*random())-.35*u*random(), lift=.28+.4*random();
    const px=spine(u), py=y-u*h;
    const along=t=>[px+dx*length*t,py+length*(droop*t-lift*droop*t*t-.05*Math.sin(3*t)),z+dz*length*t];
    const front=.5+.5*dz, light=(.28+.5*random())*(.5+.7*front);
    const [ax,ay,az]=along(0), [mx,my,mz]=along(.5), [ex,ey,ez]=along(1);
    const thick=.035*length;
    quad(place(ax,ay-thick,az,.3,.2,u),place(mx,my-thick,mz,light,.5,u),place(ex,ey,ez,light,.5,u),place(mx,my+thick,mz,.2,0,u));
    for (let j=0;j<twigs;j++) {
      const t=.1+.88*(j+.8*random())/twigs;
      const side=j%2 ? -1 : 1;
      const [bx,by,bz]=along(t);
      const size=length*(.42-.24*t)*(.5+.9*random())/Math.sqrt(stunted);
      const outward=.45+.5*random(), across=side*(.4+.5*random());
      const fall=-.18+.95*random()*random()+.3*(1-u)*random();
      const vx=dx*outward-dz*across, vz=dz*outward+dx*across;
      const width=.115*(.7+.8*random());
      const lit=light*(.75+.5*random()), sky=.35+.65*random();
      const root=place(bx,by,bz,.4*lit,.1,u);
      const back=place(bx+size*(.5*vx),by+size*(.42*fall-width),bz+size*.5*vz,lit,sky,u);
      const tip=place(bx+size*vx,by+size*(fall-.12),bz+size*vz,1.2*lit,.8*sky,u);
      const belly=place(bx+size*(.46*vx),by+size*(.55*fall+width),bz+size*.46*vz,.35*lit,0,u);
      quad(root,back,tip,belly);
      for (let k=0;k<sprays;k++) {
        // Needles hang below a twig and fan out past its tip.
        const s=.3+.6*(k+random())/sprays, over=k%2 ? -1 : .75;
        const sx=bx+size*s*vx, sy=by+size*s*(fall-.06), sz=bz+size*s*vz;
        const e=size*(.2+.26*random());
        const spray=place(sx+e*(.8*vx+.35*(random()-.5)),sy+e*over*(.45+.45*random()),sz+e*.8*vz,(over<0 ? 1.25 : .6)*lit,over<0 ? sky : .1,u);
        indices.push(k%2 ? back : belly,spray,tip);
      }
    }
  }
  // The leader stands above the last bough, unless a storm took it.
  if (top<1) return;
  indices.push(place(spine(1)-.004*h,y-.965*h,z,.4,.3,1),place(spine(1.02),y-1.02*h,z,.5,.4,1),place(spine(1)+.004*h,y-.965*h,z,.3,.2,1));
}

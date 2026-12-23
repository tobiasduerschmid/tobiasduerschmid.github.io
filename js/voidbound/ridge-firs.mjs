export const fir=13;

// A fir as sprays of needles on boughs around a trunk. A spray is a flat
// piece that the shader cuts into needles, so few points give a fine edge.
// Every tree draws its own habit first, and no two have the same outline.
//
// The normal of a point carries what the shader needs: how green the tree is,
// how much sky the point faces, and its place across the spray, from -1 to 1.
// The two material values are the place along the spray and the light on it.
// Bark is a spray with a place along of -1.
//
// An EVEN fir stands alone and has light from all sides: whole whorls of level
// boughs with raised tips, an unbroken outline and finer needles. A greenness
// above 2 tells the shader about the needles.
//
// BARE is how far up the first bough grows, TOP where a storm broke the trunk.
export function growFir({point,quad},random,[x,y,z],h,{boughs,twigs,breadth,green=.4,bare=.05,crooked=0,top=1,even=false}) {
  const lean=(random()-.5)*(.05+.1*crooked), bow=(random()-.5)*(.05+.22*crooked);
  const reach=breadth*(.9+.25*random());
  const taper=(even ? .62 : .8)+(even ? .05 : .25)*random();
  const gaps=.2+.2*random();
  const spine=u=>x+h*(lean*(u-1)+bow*(u*u-1));
  const place=(px,py,pz,sky,across,along,shade)=>point([px,py,pz],[green+(even ? 2 : 0),sky,across],fir,along,shade);

  // One spray from A towards the end of V, WIDTH of its length to each side.
  // It turns its flat side to the viewer, and its upper edge to the sky.
  function spray([ax,ay,az],[vx,vy,vz],width,shade,sky) {
    const flat=Math.hypot(vx,vy)+1e-6, length=Math.hypot(vx,vy,vz);
    const facing=vx<0 ? -1 : 1;
    const wx=facing*vy/flat*length*width, wy=-facing*vx/flat*length*width;
    const at=(t,s)=>place(ax+vx*t+wx*s,ay+vy*t+wy*s,az+vz*t,s>0 ? sky : .1*sky,s,t,shade*(s>0 ? 1.15 : .5)*(.45+.7*t));
    quad(at(0,-1),at(0,1),at(1,1),at(1,-1));
  }

  // Bark shows only near the tip. Farther down the boughs hide the trunk.
  const open=Math.max(bare,.72);
  let left, right;
  for (let i=0;i<=4;i++) {
    const u=open+(top-open)*i/4, r=h*.0055*(1.12-u);
    const a=place(spine(u)-r,y-u*h,z,0,-1,-1,.05), b=place(spine(u)+r,y-u*h,z,0,1,-1,.05);
    if (i) quad(left,right,b,a);
    [left,right]=[a,b];
  }

  const turn=6*random();
  for (let i=0;i<boughs;i++) {
    const nth=even ? 5*Math.floor(i/5)+2.4*random() : i+.9*random();
    const u=top*.99-(top*.99-bare)*(nth/boughs)**1.2;
    const px=spine(u), py=y-u*h;
    // The inner crown is dark and closed.
    const inner=h*(reach*(1-u)*.5+.006);
    spray([px+inner*(random()-.5)*.8,py-inner*.35,z-.2*inner],[inner*(random()-.5)*.9,inner*(.9+.4*random()),0],.5,.1+.08*random(),.12);

    // Some boughs are missing or stunted, and the sky shows there.
    const length=h*(reach*(1.005-u)**taper+.009)*(even ? .8+.36*random() : .5+.75*random())*(random()<gaps && !even ? .4 : 1);
    const angle=turn+i*(even ? 1.38 : 2.4)+(even ? .5 : 1.1)*random();
    const dx=Math.sin(angle), dz=Math.cos(angle);
    // Old boughs hang and turn up at the tip. Young ones near the top rise.
    const hang=(.35+.75*(1-u))*(.6+.8*random())-.75*u**3*random(), rise=.3+.5*random();
    const droop=even ? .75*hang-.5*u**3 : hang, lift=even ? .55+rise : rise;
    const along=t=>[px+dx*length*t,py+length*(droop*t-lift*droop*t*t-.05*Math.sin(3*t)),z+dz*length*t];
    const front=.5+.5*dz, light=(.26+.62*random())*(.3+.9*front);
    const [ex,ey,ez]=along(1);
    spray(along(.12),[(ex-px)*.98,ey-along(.12)[1],(ez-z)*.98],even ? .07 : .13,light,.6);
    for (let j=0;j<twigs;j++) {
      const t=.12+.84*(j+.7*random())/twigs, side=j%2 ? -1 : 1;
      const size=length*(.5-.24*t)*(.65+.7*random());
      const outward=.55+.45*random(), across=side*(.3+.45*random());
      const fall=(even ? -.4 : -.15)+.95*random()*random()+.45*(1-u)*random();
      spray(along(t),[size*(dx*outward-dz*across),size*fall,size*(dz*outward+dx*across)],(even ? .1 : .2)+.08*random(),light*(.7+.6*random()),.35+.65*random());
    }
  }
  // The leader stands above the last bough, unless a storm took it.
  if (top===1) spray([spine(.965),y-.965*h,z],[spine(1.02)-spine(.965),-.055*h,0],.16,.3,.4);
}

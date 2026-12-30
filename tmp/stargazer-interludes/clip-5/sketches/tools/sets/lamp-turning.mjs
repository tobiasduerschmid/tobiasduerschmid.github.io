// A cylindrical height and finish map for the two spun housings.
// Radius 71 mm at the foot, 56 mm at the crown. Distances in millimetres.
const tau=Math.PI*2;
function line(x,half,edge){
  const t=Math.max(0,Math.min(1,(Math.abs(x)-half+.5*edge)/edge));
  return 1-t*t*(3-2*t);
}

function marks(z,angle){
  const collar=z>0?z-112:z+229;
  const radius=z>0?56:71;
  const band=line(collar,5.5,1.2);
  const step=angle*(z>0?78:96);
  const tooth=(.5+.5*Math.cos(step+.84*collar))**2;
  const cross=(.5+.5*Math.cos(step-.84*collar))**2;
  const knurl=band*(tooth+cross)*.5;
  const groove=line(Math.abs(collar)-6.05,.45,.52);
  const seam=line(z+126,.51,.56)+line(z+183,.79,.56);
  // Four small alignment marks and witness lines on the service collar.
  // An arrow mates with the longer cut when the cell is locked.
  const x=Math.atan2(Math.sin(angle*4),Math.cos(angle*4))*radius*.25;
  const y=z+202;
  const notch=line(Math.abs(x)-3.2,.61,.62)*line(y-1.4,1.86,.74);
  const index=line(x,.85,.77)*line(y-1.2,3.42,.7);
  const pointer=line(y+5.6,1.73,.56)*line(x,Math.max(0,1.7-y-5.6),.67);
  const trace=line(y+2.32,.39,.6)*line(x,9,.86);
  const bronze=Math.max(line(z+131,.83,.69),.84*pointer,.69*index,.45*notch);
  const recess=.49*knurl+.61*groove+.58*seam+.49*trace+.18*(index+pointer+notch);
  return [1.-recess,bronze,.55*seam+.38*knurl+.63*groove+.53*trace];
}

export function batteries(width,height){
  const scan=Buffer.alloc(height*(3*width+1));
  for(let j=0;j<height;j++){
    const z=150-(j+.5)*400/height;
    for(let i=0;i<width;i++){
      const k=j*(3*width+1)+1+i*3;
      if((z> -115&&z<100)||z< -240||z>123){
        scan[k]=255;
        continue;
      }
      const data=marks(z,tau*(i+.5)/width);
      for(let c=0;c<3;c++)scan[k+c]=Math.round(255*Math.max(0,Math.min(1,data[c])));
    }
  }
  return scan;
}

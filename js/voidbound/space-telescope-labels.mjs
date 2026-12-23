// The small print on the space telescope: a name plate, warnings, and one
// number for each mirror segment. All of it shares one picture.
const width=1024, height=640;
const areas={ name:[8,8,496,176], voltage:[520,8,240,112], optics:[776,8,240,112],
  connectors:[776,132,240,64], valve:[8,200,240,64], stripes:[520,208,496,48] };
export const segmentLabels=Array.from({length:18},(_,i)=>'segment'+(i+1));
segmentLabels.forEach((name,i)=>{ areas[name]=[8+168*(i%6),288+112*Math.floor(i/6),152,96]; });

/** Where a label lies in the picture: [left, top, right, bottom] in shares. */
export function labelArea(name) {
  const [x,y,w,h]=areas[name];
  return [x/width,y/height,(x+w)/width,(y+h)/height];
}
/** Width divided by height, to size the plate that carries the label. */
export const labelAspect=name=>areas[name][2]/areas[name][3];

export function printLabels() {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  const on=(name,paper,ink,draw)=>{
    const [x,y,w,h]=areas[name];
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle=paper;
    // Bleed over the edge, so that the small copies keep a clean border.
    ctx.fillRect(-4,-4,w+8,h+8);
    ctx.fillStyle=ctx.strokeStyle=ink;
    ctx.textBaseline='middle';
    draw(w,h);
    ctx.restore();
  };
  const text=(line,x,y,size,weight=700)=>{
    ctx.font=`${weight} ${size}px Arial, Helvetica, sans-serif`;
    ctx.fillText(line,x,y);
  };
  on('name','#d3d6d8','#14181d',(w,h)=>{
    ctx.lineWidth=4;
    ctx.strokeRect(10,10,w-20,h-20);
    text('DEEP SKY OBSERVATORY',28,50,35);
    ctx.fillRect(28,78,w-56,3);
    text('INSTRUMENT MODULE',28,104,24,400);
    text('FLIGHT UNIT 1     SER 0047',28,138,24,400);
    for (let i=0;i<34;i++) if (i*i*7%11>3) ctx.fillRect(390+2.2*i,94,1.6,54);
  });
  on('voltage','#e3b02a','#16130c',(w,h)=>{
    ctx.beginPath();
    ctx.moveTo(56,16);
    ctx.lineTo(100,94);
    ctx.lineTo(12,94);
    ctx.fill();
    ctx.fillStyle='#e3b02a';
    text('!',47,68,48);
    ctx.fillStyle='#16130c';
    text('HIGH',116,40,34);
    text('VOLTAGE',116,76,26);
  });
  on('optics','#e9ebeb','#b3261c',(w,h)=>{
    ctx.fillRect(0,0,w,36);
    text('DO NOT TOUCH',14,62,28);
    text('OPTICAL SURFACE',14,92,22,400);
    ctx.fillStyle='#f3f4f4';
    text('CAUTION',14,20,26);
  });
  on('connectors','#15171b','#dcdfe2',()=>text('J1  J2  J3  J4',18,34,34));
  on('valve','#e6e8e8','#1a1d22',()=>text('He  310 bar',18,34,36));
  on('stripes','#d9a51f','#14151a',(w,h)=>{
    for (let x=-h;x<w;x+=48) {
      ctx.beginPath();
      ctx.moveTo(x,h+4);
      ctx.lineTo(x+h+4,-4);
      ctx.lineTo(x+h+28,-4);
      ctx.lineTo(x+24,h+4);
      ctx.fill();
    }
  });
  segmentLabels.forEach((name,i)=>on(name,'#dfe2e3','#15181d',()=>{
    text('M1-'+String(i+1).padStart(2,'0'),10,34,44);
    for (let k=0;k<30;k++) if ((k*k+i*k)%7>2) ctx.fillRect(12+4*k,62,2.6,24);
  }));
  return canvas;
}

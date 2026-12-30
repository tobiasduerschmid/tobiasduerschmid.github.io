// One seamless metre-scale stock for Cycles and Three. R is the oxide layer,
// G the tooth left by finishing, B the depth of pits and dragged tools.
// Generate under Node 22 with node sketches/tools/sets/ship-grain.mjs.
import {writeFile} from 'node:fs/promises';
import {crc32,deflateSync} from 'node:zlib';

const width=1536;
const area=width*width;
let state=421969;
const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
const wrap=x=>(x+width)%width;
const ease=x=>x*x*(3-2*x);
const lerp=(a,b,t)=>a+(b-a)*t;
const byte=x=>Math.round(Math.max(0,Math.min(255,x)));

function addGrain(field,across,along,amount) {
  const tile=Float32Array.from({length:across*along},()=>2*random()-1);
  for(let row=0;row<width;row++){
    const y=row*along/width,j=Math.floor(y),dy=ease(y-j);
    const upper=j*across,lower=(j+1)%along*across;
    for(let col=0;col<width;col++){
      const x=col*across/width,i=Math.floor(x),next=(i+1)%across;
      const dx=ease(x-i);
      const a=lerp(tile[upper+i],tile[upper+next],dx);
      const b=lerp(tile[lower+i],tile[lower+next],dx);
      field[row*width+col]+=amount*lerp(a,b,dy);
    }
  }
}

function stamps(field,x,y,radius,depth){
  for(let j=Math.floor(y-radius);j<=y+radius;j++){
    for(let i=Math.floor(x-radius);i<=x+radius;i++){
      const d=((i-x)**2+(j-y)**2)/(radius*radius);
      if(d>=1)continue;
      const k=wrap(j)*width+wrap(i);
      field[k]=Math.max(field[k],depth*(1-d)**2);
    }
  }
}

function score(field,x,y,angle,curve){
  const length=14+183*random()**3;
  const width=1.1+2.4*random()**2;
  const cut=(.14+.86*random()**2)*215;
  for(let i=0;i<length;i++){
    const t=i/length;
    const edge=.35+.65*Math.sin(t*Math.PI);
    stamps(field,x,y,width*edge,cut*(.48+.52*random())*edge);
    angle+=curve;
    x+=Math.cos(angle);
    y+=Math.sin(angle);
  }
}

function abrasion(){
  const field=new Float32Array(area);
  for(let i=0;i<12600;i++){
    stamps(field,width*random(),width*random(),.72+4.8*random()**6,37+201*random()**4);
  }
  for(let i=0;i<345;i++){
    const x=width*random(),y=width*random(),direction=random()*Math.PI*2;
    const curve=.006*(random()-.5),count=1+Math.floor(6*random()**3);
    for(let j=0;j<count;j++){
      score(field,x+23*random(),y+16*random(),direction+.08*random(),curve);
    }
  }
  return field;
}

function stock(){
  const oxide=new Float32Array(area),tooth=new Float32Array(area);
  for(const [n,w] of [[4,42],[11,32],[24,23],[69,19],[186,14],[511,9],[1171,8]]){
    addGrain(oxide,n,n,w);
  }
  for(const [x,y,w] of [[12,149,15],[38,689,28],[71,1343,21],[165,123,12],[481,497,16],[1284,1277,32]]){
    addGrain(tooth,x,y,w);
  }
  const cut=abrasion(),scan=Buffer.alloc(area*3+width);
  for(let i=0;i<area;i++){
    const offset=1+Math.floor(i/width)+i*3;
    scan[offset]=byte(128+oxide[i]);
    scan[offset+1]=byte(128+tooth[i]+54*(random()-.5));
    scan[offset+2]=byte(cut[i]);
  }
  return scan;
}

// Store the three measurements losslessly, with no display transfer curve.
function chunk(tag,bytes){
  const data=Buffer.alloc(12+bytes.length);
  data.writeUInt32BE(bytes.length);
  data.write(tag,4);
  bytes.copy(data,8);
  data.writeUInt32BE(crc32(data.subarray(4,-4)),data.length-4);
  return data;
}
async function publish(name,w,h,pixels){
  const header=Buffer.alloc(13);
  header.writeUInt32BE(w,0);
  header.writeUInt32BE(h,4);
  header.set([8,2],8);
  const file=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels,{level:7})),chunk('IEND',Buffer.alloc(0))]);
  await writeFile(new URL('../../assets/clip5/'+name+'.png',import.meta.url),file);
}

await publish('ship-grain',width,width,stock());
const around=2048,rows=1024;
const {batteries}=await import('./lamp-turning.mjs');
await publish('lamp-turning',around,rows,batteries(around,rows));

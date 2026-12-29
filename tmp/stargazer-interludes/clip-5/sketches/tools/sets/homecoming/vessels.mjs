// Use the survey buoy's own folded geometry and the high-detail flight
// model, in metres. Nothing in the project scene imports a game renderer.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {meshwork,stride} from '../../../../../../../js/voidbound/buoy-mesh.mjs';
import {fineBuoy} from '../../../../../../../js/voidbound/buoy-fine.mjs';
import {buoyAt} from '../../../../../../../js/voidbound/buoy-motion.mjs';
import {outOf} from '../../../../../../../js/voidbound/frames.mjs';
import {shipSection} from '../../../../../../../js/voidbound/ship-columns.mjs';
import {bridgeQuads,hallQuads} from '../../../../../../../js/voidbound/wanderer-bridge.mjs';
import {hallInset,shuttleDoor} from '../../../../../../../js/voidbound/wanderer-fit.mjs';
import {hullShader} from '../../../../../../../js/voidbound/other-astronomers/ship-skin.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const archive=resolve(here,'../../../../../../../assets/voidbound/other-astronomers/models');
const folder=resolve(here,'../../../assets/clip5/homecoming');
const read=filename=>readFile(resolve(archive,filename));
const unpack=async key=>gunzipSync(await read(key+'.bin'));

async function keep(key,parts,about={}){
  const data=[],meshes=[];
  let bytes=0;
  function part(array){
    const start=bytes;
    data.push(Buffer.from(array.buffer,array.byteOffset,array.byteLength));
    bytes+=array.byteLength;
    return [start,array.length];
  }
  for(const {name,points,faces,fine=0,finish} of parts){
    if(points.length%stride||faces.length%3)throw Error('Truncated '+name);
    if(!points.every(Number.isFinite)||faces.some(f=>f>=points.length/stride))throw Error('Invalid mesh '+name);
    meshes.push({name,points:part(points),faces:part(faces),finish,fine});
  }
  const raw=Buffer.concat(data);
  const compressed=gzipSync(raw,{level:7});
  await writeFile(resolve(folder,key+'.json'),JSON.stringify({stride,meshes,...about},null,1));
  await writeFile(resolve(folder,key+'.bin'),compressed);
  console.log(key,meshes.length,'meshes',Math.round(compressed.length/1024),'KiB');
}

// Survey finishes from the launch model. The physical bay is damp, so
// polished faces are presented at the underside of their dry roughness.
const surveyCoats={
   8:[0xd8962d,.34,.53],12:[0x8d8372,.37,.51],
  16:[0x0c4154,.063,.67],17:[0x6d3f1b,.079,.81],18:[0x262d35,.31,.24],
  20:[0xb1bec4,.29,.33],21:[0xddd5bf,.35,.21],22:[0xbabebd,.32,.48],
  23:[0xe6ac53,.25,.87],24:[0x5c6f7f,.27,.87],25:[0x131c26,.24,.6],
  26:[0x181d24,.47,.1],27:[0xcfe1e5,.155,.94],28:[0xf0781b,.322,.24],
  29:[0x232d3c,.42,.56],30:[0x18448b,.22,.66],31:[0xadbed0,.27,.72],
  32:[0x8794a8,.32,.82],33:[0x4a5261,.3,.5],34:[0xe4cf9b,.47,.16],
  35:[0xd2caac,.37,.16],36:[0x161c27,.19,.54],37:[0x37404c,.24,.79],
  38:[0xff8c29,.135,.23,2.94],39:[0x9fdafa,.15,.31,.76],40:[0x4d5870,.56,.07],
  41:[0xe7e6d9,.26,.56],42:[0xd9dae1,.19,.91]
};

async function survey(){
  const pose=buoyAt('launch',0).parts;
  const shop=meshwork(),ranges=new Map();
  for(const [name,build] of fineBuoy()){
    const start=ranges.get(name)?.[0]||shop.mark();
    build(shop);
    ranges.set(name,[start,shop.mark()]);
  }
  const {corners,faces}=shop.finish();
  const parts=[];
  for(const [name,[start,stop]] of ranges){
    const {basis,origin}=pose[name];
    const points=corners.slice(start[0],stop[0]);
    for(let j=0;j<points.length;j+=stride){
      const p=outOf(basis,points.subarray(j,j+3));
      const normal=outOf(basis,points.subarray(j+3,j+6));
      points.set(p.map((v,i)=>(v+origin[i]-pose.hub.origin[i])*.01),j);
      points.set(normal,j+3);
    }
    const main=stop[1]-start[1],fine=stop[2]-start[2];
    const index=new Uint32Array(main+fine);
    for(let list=0;list<2;list++){
      const ids=faces[list].subarray(start[list+1],stop[list+1]);
      for(let i=0;i<ids.length;i++)index[(list?main:0)+i]=ids[i]-start[0]/stride;
    }
    parts.push({name,points,faces:index,fine});
  }
  await keep('survey',parts,{coats:surveyCoats});
}

async function pressureHull(){
  const raw=await unpack('ship-exterior');
  const columns=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  const count=columns.length/6,points=new Float32Array(count*stride);
  for(let i=0;i<count;i+=3){
    const f=i*6;
    const x=columns[f+6]-columns[f],y=columns[f+7]-columns[f+1],z=columns[f+8]-columns[f+2];
    const a=columns[f+12]-columns[f],b=columns[f+13]-columns[f+1],c=columns[f+14]-columns[f+2];
    const n=[y*c-z*b,z*a-x*c,x*b-y*a];
    const length=Math.hypot(...n)||1;
    for(let k=0;k<3;k++){
      const j=f+k*6,u=(i+k)*stride;
      points.set(columns.subarray(j,j+3),u);
      points.set(n.map(v=>v/length),u+3);
      points.set([columns[j+4],columns[j+5],1,columns[j+3]],u+6);
    }
  }
  return {name:'Hull',finish:'Hull',points,faces:Uint32Array.from({length:count},(_,i)=>i)};
}

async function fittings(key,range,about){
  const {meshes,read}=shipSection(await unpack('ship-'+key));
  const parts=[];
  for(const [i,id] of Object.keys(range).entries()){
    const spec=about.meshes[id];
    const {corners,indices}=meshes[i];
    const points=new Float32Array(corners*stride);
    const p=read.words(corners,3,3,Int16Array);
    const normal=read.bytes(corners,3,3,Int8Array);
    const uv=read.words(corners,2,2,Uint16Array);
    const marks=read.bytes(corners,4,4,Uint8Array);
    const lamps=read.bytes(corners,4,4,Uint8Array);
    const faces=Uint32Array.from(read.indices(indices,corners));
    const center=spec.middle.slice();
    if(key==='hall')center[2]-=hallInset;
    for(let j=0;j<corners;j++){
      const offset=j*stride;
      for(let k=0;k<3;k++){
        points[offset+k]=center[k]+spec.half*Math.max(-1,p[j*3+k]/32767);
        points[offset+k+3]=Math.max(-1,normal[j*3+k]/127);
      }
      points.set([spec.reach*uv[2*j]/65535,spec.reach*uv[2*j+1]/65535,
        (lamps[j*4+3]+marks[j*4+3])/510,marks[4*j]/255],offset+6);
    }
    parts.push({name:key+' '+id,finish:spec.surface,points,faces});
  }
  return parts;
}

async function stargazer(){
  const about=JSON.parse(await read('ship.json'));
  const body=await pressureHull();
  const bridge=await fittings('bridge',bridgeQuads,about);
  const hall=await fittings('hall',hallQuads,about);
  const [aft,fore]=shuttleDoor.along,[floor,roof]=shuttleDoor.high;
  const portal=[(aft+fore)/2,(floor+roof)/2,(fore-aft)/2,(roof-floor)/2];
  const shader=hullShader(code=>code);
  await keep('stargazer',[body,...bridge,...hall],{portal,shader});
}

await mkdir(folder,{recursive:true});
await survey();
await stargazer();

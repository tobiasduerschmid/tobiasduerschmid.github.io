// Run with node --test tools/ship-detail.test.mjs from sketches.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {deck,runoff,streams,fall,echo} from '../js/film-homecoming-water.mjs';
import {sillLens} from '../js/film-sill-lens.mjs';

test('the camera rounds the lamp without stopping or cutting at the ship cue',async()=>{
  const path=new URL('../assets/clip5/costumes/seated/carry.json',import.meta.url);
  const meta=JSON.parse(await readFile(path,'utf8'));
  const data=await readFile(new URL('carry.bin',path));
  const block=([offset,count])=>new Float32Array(data.buffer,data.byteOffset+offset,count);
  const carry=block(meta.lens).slice(-9),base=block(meta.track).slice(-9,-6);
  const pose=t=>sillLens(t,carry,base);
  assert.deepEqual(pose(-2),carry,'the hand carry keeps its recorded camera');
  const before=pose(-.0001),cue=pose(0),after=pose(.0001);
  for(const [i,value] of cue.entries()){
    assert.ok(Math.abs(after[i]-before[i])<.001,'continuous eye, aim and optics');
    assert.ok(Math.abs(after[i]+before[i]-2*value)<.000001,'no change of velocity at the cue');
  }
  assert.ok(before[2]>cue[2]&&cue[2]>after[2],'still moving outwards on both sides');
  let crossings=0,lastZ=pose(-.75)[2];
  for(let frame=-17;frame<=30;frame++){
    const [x,y,z,a,b,c,field]=pose(frame/24);
    const aim=[a-x,b-y,c-z],filament=[base[0]-x,base[1]+.244-y,base[2]-z];
    const dot=aim.reduce((sum,axis,i)=>sum+axis*filament[i],0);
    assert.ok(dot>Math.cos(field*.2*Math.PI/180)*Math.hypot(...aim)*Math.hypot(...filament),
      'the light stays within the central 40% of the view');
    if((z< -1.86)!==(lastZ< -1.86)){
      crossings++;
      assert.ok(Math.abs(x-.911)<.947&&Math.abs(y-1.74)<.411,'the camera clears the rim');
    }
    lastZ=z;
  }
  assert.equal(crossings,1,'one pass through the pane');
});

test('the jets fall into the pan, thin under gravity and stop before the camera leaves',()=>{
  for(const dock of [0,1,2]){
    const sample=streams(runoff(dock));
    const start=sample(0);
    assert.ok(start.filter(Boolean).length>0,'a freshly returned machine drains');
    for(let f=0;f<3.47*24;f++){
      for(const path of sample(f/24)){
        if(!path)continue;
        assert.ok(path.every(r=>r.every(Number.isFinite)&&r[3]>=0));
        assert.ok(path.every((p,k)=>k===0||p[1]<path[k-1][1]),'the column cannot fold upwards');
        const end=path.at(-1);
        assert.ok(Math.abs(end[1]-deck)<.001,'the water meets its receiver within 1 mm');
        if(f===0)assert.ok(end[3]<path[0][3],'a faster stream has a narrower radius');
      }
    }
    assert.ok(sample(3.47).every(p=>!p));
    assert.deepEqual(sample(0),start,'seeking restarts the flow');
  }
});

test('a parcel inside a stream creates surface waves without drawing a second body',()=>{
  const events=runoff(1);
  const parcel=events.find(p=>p.stream&&p.t>0&&echo(p,p.t+p.path+.003));
  assert.ok(parcel,'there are stream impacts in the shot');
  assert.equal(fall(parcel,parcel.t+.01),undefined);
  assert.equal(echo(parcel,parcel.t+parcel.path-.001),undefined);
  const wave=echo(parcel,parcel.t+parcel.path+.01);
  assert.ok(wave.size[0]>0&&Math.abs(wave.center[1]-deck)<.001);
  const free=events.find(p=>!p.stream&&p.t>0);
  assert.ok(fall(free,free.t+.01));
});

async function fittings(name){
  const path=fileURLToPath(new URL('../assets/clip5/homecoming/'+name,import.meta.url));
  const [descriptor,data]=await Promise.all([readFile(path+'.json','utf8'),readFile(path+'.bin')]);
  return vertices(JSON.parse(descriptor).meshes,data);
}

function* vertices(meshes,data){
  for(const mesh of meshes){
    const {offset,count,size}=mesh.attributes.position;
    const points=new Float32Array(data.buffer,data.byteOffset+offset,count*size);
    for(let i=0;i<points.length;i+=size)yield points.subarray(i,i+3);
  }
}

test('interior fixings stay behind the seal and out of the reach at the sill',async()=>{
  let vertices=0;
  for(const [x,y,z] of await fittings('port-trim')){
    assert.ok(z<=.09&&z>=.081,'between the inner lip and the outermost plane of the seal');
    assert.ok(y>-.49,'clear lower return for the carried lamp');
    const r=Math.hypot(Math.max(0,Math.abs(x)-.947),Math.max(0,Math.abs(y)-.411));
    assert.ok(r>.296&&r<.38,'rest on the flange beyond the illuminated guide');
    vertices++;
  }
  assert.ok(vertices>0);
});

test('the outer fittings frame the light and the service walk follows the sloping hull',async()=>{
  let window=false,walk=false;
  for(const [x,y,z] of await fittings('shutters')){
    if(y< -1.55){
      // Measured from the two hull triangles directly below the pressure window.
      const height=y+(.0039592*x-.2043835*z+1.94895372)/.9788829;
      assert.ok(height>=-.007&&height<.175,'tray or rail within the deck envelope');
      assert.ok(z> -3.4&&z<.8&&Math.abs(x)<8.4,'remain on the starboard plating');
      walk=true;
    }else{
      const clear=Math.hypot(Math.max(0,Math.abs(x)-.867),Math.max(0,Math.abs(y)-.361));
      assert.ok(clear>.197,'nothing blocking the light through the clear pane');
      window=true;
    }
  }
  assert.ok(window&&walk);
});

test('both cameras fit the existing bore with a clear optical path through the stops',async()=>{
  const apertures=[Infinity,Infinity],front=[0,0];
  for(const [x,y,z] of await fittings('objectives')){
    const camera=x<0?0:1;
    const r=Math.hypot(Math.abs(x)-.17,y+.61);
    assert.ok(r<=.1115&&z>-.510&&z<-.48,'inside the holding ring');
    if(z>=-.493&&z<=-.487)apertures[camera]=Math.min(r,apertures[camera]);
    if(r<.002)front[camera]=Math.max(front[camera],-z);
  }
  assert.ok(front.every(z=>z>.50),'each entrance pupil is covered by glass');
  assert.ok(apertures.every(r=>r>.02&&r<.06));
  assert.ok(apertures[1]>apertures[0],'the heat instrument admits a wider cone of light');
});

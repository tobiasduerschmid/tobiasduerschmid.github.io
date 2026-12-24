const { test } = require('node:test');
const assert = require('node:assert/strict');

for (const compact of [false,true]) {
  test('the lids meet at one depth across both eyes on '+(compact?'compact':'full')+' portraits',async()=>{
    const { faces, portraitModel, vertexSize } = await import('../../js/voidbound/crew-geometry.mjs');
    for (const [name,face] of Object.entries(faces)) {
      const { points } = portraitModel(face,compact);
      // In a blink all the interior points between the two margins
      // collapse onto the same curve, even at an oblique camera angle.
      const depths = new Map();
      for (let i=0; i<points.length; i+=vertexSize) {
        if (points[i+3]!==1 || points[i+8]<=0) continue;
        const x = points[i], z = points[i+2];
        if (!depths.has(x)) depths.set(x,z);
        assert.ok(Math.abs(depths.get(x)-z)<.001, name+' leaves space between closed lids at '+x);
      }
      for (const eye of face.eyes) {
        assert.ok([...depths.keys()].some(x=>x>eye[0][0] && x<eye.at(-1)[0]), name+' missing an eye');
      }
    }
  });

  test('lip rolls join the skin and hair has no skin triangles on '+(compact?'compact':'full')+' heads', async()=>{
    const { faces, portraitModel, vertexSize } = await import('../../js/voidbound/crew-geometry.mjs');
    const { margins } = await import('../../js/voidbound/head-loops.mjs');
    const { receiverMesh,receiverStride } = await import('../../js/voidbound/receiver-geometry.mjs');
    function check(view,points,indices,stride) {
      // Every outer lip edge must support both the face and the roll.
      // A coincident but unconnected edge can split under rotation.
      const rim=margins[2];
      const edge=(a,b)=>Math.min(a,b)*65536+Math.max(a,b);
      const joins=new Map(rim.map((a,i)=>[edge(a,rim[(i+1)%rim.length]),0]));
      let hair=0;
      let first=0;
      while (points[first*stride+3]===5) first++;
      for (let j=0;j<indices.length;j+=3) {
        for (let k=0;k<3;k++) {
          const a=indices[j+k],b=indices[j+(k+1)%3];
          if (points[a*stride+3]===8) {
            if (points[b*stride+3]!==8) assert.fail(view+' joins hair to skin');
            hair++;
          }
          const id=edge(a-first,b-first);
          if (joins.has(id)) joins.set(id,joins.get(id)+1);
        }
      }
      assert.ok(hair>0,view+' missing groom');
      for (const [id,n] of joins) assert.equal(n,2,view+' broken lip edge '+id);
    }
    for (const [name,face] of Object.entries(faces)) {
      const {points,triangles}=portraitModel(face,compact);
      check(name,points,triangles,vertexSize);
    }
    for (const scene of ['signal','blackout']) {
      const {points,indices}=receiverMesh(scene,compact);
      check(scene,points,indices,receiverStride);
    }
  });
}

test('Sophia’s gathered hair stays pinned while the ends of her fringe can move', async () => {
  const { headFor } = await import('../../js/voidbound/portrait-heads.mjs');
  for (const compact of [true,false]) {
    const { layers } = headFor('hana').geometry(compact);
    for (const { name, vertices } of layers) {
      let travel=0;
      for (let k=3;k<vertices.length;k+=4) travel=Math.max(travel,Math.abs(vertices[k]));
      if (name==='fringe') assert.ok(travel>0 && travel<.2,'free tips should yield slightly');
      else assert.equal(travel,0,name+' must follow the skull');
    }
  }
});

test('the three hair meshes tile each camera once and agree on depth and motion along their joins', async () => {
  const { headFor } = await import('../../js/voidbound/portrait-heads.mjs');
  for (const view of ['hana','engineer','captain','pilot','signal','blackout']) {
    for (const compact of [true,false]) {
      const { layers } = headFor(view).geometry(compact);
      assert.deepEqual(new Set(layers.map(m=>m.name)),new Set(['fringe','crown','nape']));
      const points=new Map(), joins=new Set(), triangles=new Set();
      let area=0, left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
      for (const { name, vertices, indices } of layers) {
        assert.ok(vertices.length>0 && vertices.every(Number.isFinite),view+' '+name);
        const keys=[];
        for (let k=0;k<vertices.length;k+=4) {
          const [x,y,z,bend]=vertices.subarray(k,k+4);
          const key=x+','+y;
          const other=points.get(key);
          if (other && other.name!==name) {
            assert.equal(z,other.z,view+' depth seam at '+key);
            assert.equal(bend,other.bend,view+' motion seam at '+key);
            joins.add(name);
            joins.add(other.name);
          }
          left=Math.min(left,x); right=Math.max(right,x);
          top=Math.min(top,y); bottom=Math.max(bottom,y);
          points.set(key,{name,z,bend});
          keys.push(key);
        }
        for (let i=0;i<indices.length;i+=3) {
          const [a,b,c]=indices.subarray(i,i+3);
          const id=[keys[a],keys[b],keys[c]].sort().join('/');
          if (triangles.has(id)) assert.fail(view+' repeats a hair triangle at '+id);
          triangles.add(id);
          const dx=k=>vertices[k*4]-vertices[a*4];
          const dy=k=>vertices[k*4+1]-vertices[a*4+1];
          area+=Math.abs(dx(b)*dy(c)-dx(c)*dy(b))/2;
        }
      }
      assert.equal(joins.size,3,view+' disconnected locks');
      assert.ok(Math.abs(area-(right-left)*(bottom-top))<.01,view+' incomplete or overlapping coverage');
    }
  }
});

test('hair keeps its place on a skull at any depth', async () => {
  const { bindHead } = await import('../../js/face-engine/head.mjs');
  const { margins } = await import('../../js/voidbound/head-loops.mjs');
  const { default:data } = await import('../../js/voidbound/head-data.mjs');
  // One camera sees the skull at its usual depth, one 70 units nearer. Both look
  // from far away, so that a nearer skull is no larger.
  const { eye, ...lens }=data.cameras.engineer, [x,y,z]=lens.origin, nearer=70;
  const cameras={ usual:lens, near:{...lens,origin:[x,y,z+nearer]} };
  const fit={bounds:[61,0,637,490],part:274,ear:97};
  for (const compact of [false,true]) {
    const [usual,near]=Object.keys(cameras).map(view=>
      bindHead({...data,cameras},view,fit,margins).geometry(compact).layers);
    usual.forEach(({name,vertices},layer)=>{
      for (let k=0;k<vertices.length;k+=4) {
        const moved=near[layer].vertices[k+2]-vertices[k+2];
        assert.ok(Math.abs(moved-nearer)<.01,`${name}${compact?' compact':''}: the hair at `
          +`${vertices.subarray(k,k+2)} moves ${moved.toFixed(1)} units with a skull that moves ${nearer}`);
      }
    });
  }
});

test('hair keeps its shape while the head turns', async () => {
  const { faces, portraitModel, vertexSize } = await import('../../js/voidbound/crew-geometry.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const turns=[-.45,.45].map(turn=>turn*headRadians.turn), nods=[-.45,.45].map(nod=>nod*headRadians.nod);
  const poses=[...turns.map(yaw=>[yaw,0]),...nods.map(pitch=>[0,pitch])];
  for (const [name,face] of Object.entries(faces)) for (const compact of [false,true]) {
    const { points, triangles, hairCount }=portraitModel(face,compact);
    assert.ok(hairCount>0,name+' has no hair');
    // Seen from far away a triangle keeps its size wherever the joint is.
    const area=(corners,yaw,pitch)=>{
      const [[ax,ay],[bx,by],[cx,cy]]=corners.map(k=>{
        const [x,y,z]=points.subarray(k*vertexSize,k*vertexSize+3);
        return [x*Math.cos(yaw)+z*Math.sin(yaw),y*Math.cos(pitch)+z*Math.sin(pitch)];
      });
      return (bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
    };
    for (let i=triangles.length-hairCount;i<triangles.length;i+=3) {
      const corners=[...triangles.subarray(i,i+3)], rest=area(corners,0,0);
      for (const [yaw,pitch] of poses) {
        const change=area(corners,yaw,pitch)/rest;
        assert.ok(change>.2 && change<2,`${name}${compact?' compact':''}: a lock at `
          +`${points.subarray(corners[0]*vertexSize,corners[0]*vertexSize+2)} changes its size ${change.toFixed(2)} times`);
      }
    }
  }
});

test('the neck borrows only visible material below the jaw, including at the limit of the packed offsets', async () => {
  const { borders, underJaw } = await import('../../js/face-engine/borders.mjs');
  const width=9, height=160;
  const pixels=new Uint8Array(4*width*height).fill(255);
  const mask=Uint8Array.from({length:width*height},(_,i)=>i%width===4 && i<140*width?255:0);
  borders(pixels,mask,width,height);
  underJaw(pixels,mask,width,height);
  for (let y=13;y<140;y++) {
    const k=(y*width+4)*4;
    assert.equal(pixels[k+2],128);
    assert.equal(y+pixels[k+3]-128,140);
  }
  for (const y of [12,140]) {
    const k=(y*width+4)*4;
    assert.equal(pixels[k+2],128,'no sideways donor from the face');
    assert.equal(pixels[k+3],128,'no wrapping into the chin');
  }
});

test('a slanted neck borrows across its edge', async () => {
  const { borders, underJaw } = await import('../../js/face-engine/borders.mjs');
  const width=120, height=100, reach=24;
  // The neck narrows downwards on both sides: gently on the left, and on
  // the right along a ledge that runs farther than a point may borrow.
  // The head hides everything above the row `chin`.
  const chin=60, right=60;
  const left=y=>10+Math.floor(y/4);
  const inNeck=(x,y)=>x>=left(y) && x<(y<chin-5 ? right+40 : right);
  const pixels=new Uint8Array(4*width*height).fill(255);
  const head=Uint8Array.from({length:width*height},(_,i)=>i<chin*width?255:0);
  borders(pixels,head,width,height);
  for (let i=0;i<width*height;i++) pixels[4*i]=inNeck(i%width,Math.floor(i/width))?255:0;
  underJaw(pixels,head,width,height);

  const donor=(x,y)=>{
    const k=4*(y*width+x), dx=pixels[k+2]-128, dy=pixels[k+3]-128;
    return dx || dy ? [x+dx,y+dy] : null;
  };
  let slanted=0;
  for (let y=0;y<chin;y++) for (let x=0;x<width;x++) {
    if (!inNeck(x,y)) continue;
    const from=donor(x,y);
    if (from) {
      const [X,Y]=from;
      assert.ok(Y>=chin && inNeck(X,Y),`${x},${y} borrows from ${X},${Y}, which is no visible neck`);
      assert.ok(Math.abs(X-x)<=reach,`${x},${y} borrows from ${X-x} columns away`);
      if (X!==x) slanted++;
      continue;
    }
    // Only the limit itself may leave a point beside a coloured one empty.
    for (const near of [x-1,x+1]) {
      const other=inNeck(near,y) && donor(near,y);
      if (other) assert.equal(Math.abs(other[0]-near),reach,`${x},${y} stays empty beside a donor`);
    }
  }
  assert.ok(slanted>0,'No point borrows across the edge');
  assert.equal(donor(right+39,10),null,'The far end of the ledge is out of reach');
});

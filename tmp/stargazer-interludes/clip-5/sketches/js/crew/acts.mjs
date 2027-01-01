// Plays `pose.controls` (MetaHuman's own control names, 0 to 1) on the head that is installed today:
// one shape a control and Epic's correctives for two controls at once, solved offline by RigLogic
// (tools/sets/faces/act_bank.py). A head with its own live rig reads `pose.controls` itself and does not need this.
const regions=['furrow','forehead','crow','folds'];
// How much of the rig's wrinkle signal the drawn creases of the skin take (film-crew-folds.mjs).
const creasing={furrow:.62,forehead:.5,crow:.62,folds:.6};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));

/** Adds the shapes to a head that has just been loaded. Returns settle(pose), to be called before the head is posed; null without the files. */
export async function feelingShapes(key,meta,buf,assets){
  const listed=await fetch(assets.face(key+'-acts.json')).catch(()=>null);
  if(!listed?.ok)return null;
  const acts=await listed.json(),data=await (await fetch(assets.face(key+'-acts.bin'))).arrayBuffer();
  const pairs=[];
  for(const [name,[at,delta]] of Object.entries(acts.shapes)){
    meta.shapes[name]=[new Uint16Array(data,...at),new Int16Array(data,...delta)];
    if(name.includes('*'))pairs.push([name,...name.split('*')]);
  }
  // How far each shape opens the lips at seven places, in millimetres.
  const [upper,lower]=acts.lips,rest=new Float32Array(buf,...meta.position);
  const neutral=upper.map((u,i)=>1000*(rest[3*u+1]-rest[3*lower[i]+1]));
  const opening={};
  for(const [name,[at,delta]] of Object.entries(meta.shapes)){
    if(/^(lip|blink|push)/.test(name)||name==='lidArc')continue;
    const index=ArrayBuffer.isView(at)?at:new Uint16Array(buf,...at),move=ArrayBuffer.isView(delta)?delta:new Int16Array(buf,...delta);
    const place=new Map();index.forEach((p,i)=>place.set(p,i));
    const rise=p=>place.has(p)?.001*move[3*place.get(p)+1]:0;
    const g=upper.map((u,i)=>rise(u)-rise(lower[i]));
    if(g.some(v=>Math.abs(v)>.02))opening[name]=g;
  }
  // How far each shape draws the middle of a lip back: the upper one towards the fixed upper row, the lower one towards its own row of teeth.
  let row=-1;
  for(let i=meta.teeth[0];i<meta.teeth[1];i++){
    if(Math.abs(rest[3*i])<.003&&rest[3*i+1]<rest[3*lower[3]+1]-.001&&(row<0||rest[3*i+2]>rest[3*row+2]))row=i;
  }
  const back={U:{},D:{}};
  for(const [name,[at,delta]] of Object.entries(meta.shapes)){
    if(/^(lip|blink|push)/.test(name))continue;
    const index=ArrayBuffer.isView(at)?at:new Uint16Array(buf,...at),move=ArrayBuffer.isView(delta)?delta:new Int16Array(buf,...delta);
    const depth=p=>{const i=index.indexOf(p);return i<0?0:.001*move[3*i+2];};
    const u=-depth(upper[3]),l=depth(row)-depth(lower[3]);
    if(Math.abs(u)>.02)back.U[name]=u;
    if(Math.abs(l)>.02)back.D[name]=l;
  }
  const support=(pose,which,free,most)=>{
    let in_=0;
    for(const [name,value] of Object.entries(back[which]))if(pose[name])in_+=pose[name]*value;
    if(in_>free)pose['push'+which]=in_-free-(most-free)*Math.tanh((in_-free)/(most-free));
  };
  return function settle(pose){
    const c=pose.controls;
    if(!c)return;
    const open=1-clamp(pose.blink??0);
    for(const [name,value] of Object.entries(c))if(meta.shapes[name])pose[name]=(pose[name]??0)+value;
    for(const [name,a,b] of pairs){
      const both=(c[a]??0)*(c[b]??0);
      if(both>.012)pose[name]=both;
    }
    const mean=name=>.5*((c[name+'L']??0)+(c[name+'R']??0));
    pose.wide=clamp((pose.wide??0)+open*(.75*mean('eyeWiden')+.5*mean('eyeUpperLidUp')-.9*mean('eyeRelax')),-.45,.95);
    for(const region of regions)for(const side of ['L','R']){
      let sum=0;
      for(const [name,creases] of Object.entries(acts.creases)){
        if(c[name]&&creases[region+side])sum=Math.max(sum,c[name]*creases[region+side]);
      }
      pose[region+side]=clamp((pose[region+side]??0)+creasing[region]*sum);
    }
    // A lifted brow and a raised cheek hold the lids apart by up to .8 mm at the bottom of a blink (acting/shut.mjs). They close all the way.
    const held=.35*mean('browRaiseIn')+.35*mean('browRaiseOuter')+.3*mean('eyeCheekRaise');
    pose.blink=(pose.blink??0)*(1+(.05+.1*held)*(pose.blink??0)**4);
    support(pose,'U',1.8,3.6);support(pose,'D',1.8,3.8);
    // The lips may press on each other but not pass through each other, whatever speech and feeling add up to.
    const seal=clamp(pose.lipsMeet??0),gap=[...neutral],said=[...neutral];
    for(const [name,g] of Object.entries(opening)){
      const value=pose[name];
      if(!value)continue;
      const voice=name.startsWith('voice');
      for(let i=0;i<7;i++){gap[i]+=value*g[i];if(voice)said[i]+=value*g[i];}
    }
    for(let i=0;i<7;i++){
      const stop=Math.min(neutral[i]-.12,-.4),miss=stop-gap[i];
      const apart=miss<=-.15?0:miss<.15?(miss+.15)**2/.6:miss;
      // On M, B and P they meet as the voice alone would have them.
      pose['lip'+i]=apart*(1-seal)+(said[i]-gap[i])*seal;
    }
  };
}

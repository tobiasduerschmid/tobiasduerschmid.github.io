// Sample on the projector's absolute clock. A short review requested at an
// exact time includes that time even if it falls between output frames.
function selected(value) {
  if(value===undefined)return ()=>true;
  const ranges=value.split(',').map(token=>{
    if(!/^[1-9]\d*(-[1-9]\d*)?$/.test(token))throw Error('Bad shot selection '+token);
    const [a,b=a]=token.split('-').map(Number);
    if(a>b)throw Error('Reversed shot range '+token);
    return [a,b];
  });
  return n=>ranges.some(([lo,hi])=>n>=lo&&n<=hi);
}

export function windows(shots,{shots:selection,from=0,to=Infinity,fps=24}={}){
  if(!Number.isFinite(from)||from<0||!(to>from)||!Number.isFinite(fps)||fps<=0)throw Error('Invalid scan window or frame rate');
  const choose=selected(selection), runs=[];
  for(const [i,shot] of shots.entries()){
    if(!choose(shot.number))continue;
    const next=shots[i+1];
    const tail=next?Math.min(next.dissolve??0,next.duration):0;
    const start=Math.max(shot.from,from),end=Math.min(shot.from+shot.duration+tail,to);
    if(!(end>start))continue;
    if(runs.at(-1)?.scene!==shot.scene)runs.push({scene:shot.scene,segments:[]});
    runs.at(-1).segments.push({shot,start,end,fps});
  }
  if(!runs.length)throw Error('No matching time in the selected shots');
  return runs;
}

export function* exposures({start,end,fps},swept=false){
  let last=start;
  yield start;
  for(let k=Math.floor(start*fps)+1;k/fps<end;k++){
    if(k/fps<=last)continue;
    last=k/fps;
    yield last;
  }
  // Follow the last fraction of a frame right up to the cut.
  const final=end-1e-6;
  if(swept&&final>last)yield final;
}

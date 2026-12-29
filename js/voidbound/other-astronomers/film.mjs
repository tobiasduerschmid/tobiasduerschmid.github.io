import {sceneAt} from '../film-in-words.mjs';
import {ease} from './sea.mjs';
import {lens} from './lens.mjs';
import {running} from './light-fineness.mjs';
import {beforeCut,nextPicture,rests,strike} from './light-prepare.mjs';
import {modelStream} from './model-stream.mjs';

/** The suits come from another film, whose modules use every quiet moment to prepare the acting of its whole crew: a second in which our pictures stand still. */
async function withoutIdleWork(load){
  const {requestIdleCallback:idle}=globalThis;
  globalThis.requestIdleCallback=undefined;
  try { return await load(); } finally { globalThis.requestIdleCallback=idle; }
}

// A set whose movements were written in seconds of the film says when its first shot began then. If the film gets longer before it, its clock is put back by as much.
const locations = [
  ['return', async options=> (await import('./arrival.mjs')).createArrival(options)],
  ['sophia glass library', async options=> (await import('./glass-room.mjs')).createGlassRoom(options)],
  ['listen everywhere silent', async options=> (await import('./listeners-take.mjs')).createListeners(options)],
  ['reef mind spots window child crowd', async options=> (await import('./reef.mjs')).createReef(options)],
  ['descent detector ice', async options=> (await import('./detector.mjs')).createDetector(options)],
  ['watch measure count recognition other meaning', async options=> (await import('./observatory.mjs')).createObservatory(options), 108.19],
  ['check record question', async options=> (await import('./glass-lantern.mjs')).createGlassLantern(options)],
  ['simulation', async options=> (await import('./simulation.mjs')).createSimulation(options)],
  ['models gravity', async options=> (await import('./models.mjs')).createModels(options)],
  ['tide', async options=> (await import('./tide.mjs')).createTide(options)],
  ['origin', async options=> (await import('./origin.mjs')).createOrigin(options), 88.7],
  ['launch', async options=> (await import('./launch.mjs')).createLaunch(options)],
  ['building', async options=> (await withoutIdleWork(()=>import('./building.mjs'))).createBuilding(options)],
  ['star', async options=> (await import('./star.mjs')).createStar(options)],
];
// Start preparing the next set in idle time, then reserve short slices before the cut.
const aheadSeconds=16, cutLead=6;
const factory = new Map(locations.flatMap(([names,create])=>names.split(' ').map(name=>[name,create])));
const written = new Map(locations.filter(([,,began])=>began!==undefined).flatMap(([names,,began])=>names.split(' ').map((name,i,all)=>[name,{first:all[0],began}])));

export function createFilm(host,timeline,capture) {
  const shots=timeline.scenes, sets=new Map(), pending=new Map();
  const files = modelStream();
  const lensOf=lens(host,capture,shots);
  const beats=timeline.lines.flatMap(({at,peakOnsets=[]})=>peakOnsets.map(offset=>at+offset));
  const cues=timeline.cues??{};
  const cue = time => {
    const shot=sceneAt(timeline,time);
    const seconds=Math.min(shot.duration,time-shot.from);
    const clock=written.get(shot.name), late=clock?shots.find(one=>one.name===clock.first).from-clock.began:0;
    return {...shot,seconds,time:time-late,beats:beats.map(beat=>beat-late),cues,progress:seconds/shot.duration};
  };
  // A set is made with { renderer, rest, fineness }. Fineness is 2, 1 or 0, as frame.fineness says for every picture. During long work of its
  // own it can say "await rest()" often: that costs nothing while little time has passed, and otherwise lets the film draw a picture first.
  function prepare(name) {
    const make=factory.get(name);
    if(!pending.has(make)) pending.set(make,make({renderer:lensOf.renderer,rest:rests(),fineness:lensOf.best,capture}).then(set=>{
      sets.set(make,set);
      return set;
    }));
    return pending.get(make);
  }
  // A cut, unless the two pictures make a third one: the telescope sinks into the early fire, the gold rows light the lantern of the evening,
  // the small worlds settle on the sand, and the night of the gathering opens into the light under the surface.
  const overlap={origin:1.2,crowd:.77,listen:.67,tide:.88};
  function transition(frame){
    const duration=overlap[frame.name];
    if(!duration||frame.seconds>=duration) return;
    // The shot that goes runs on while it fades. Nothing that moves stands still in a dissolve.
    const previous=cue(frame.from-.001), on=frame.seconds+.001;
    return {frame:{...previous,seconds:previous.seconds+on,time:previous.time+on,progress:previous.progress+on/previous.duration},mix:ease(0,duration,frame.seconds)};
  }
  const ready=new Set(), opened=new WeakMap();
  let displayed = 0;
  function show(time){
    const frame=cue(time), set=sets.get(factory.get(frame.name));
    if(gone||!set) return false;
    const gain=ease(0,1.6,time)*(1-ease(timeline.length-4.4,timeline.length-.35,time));
    const outgoing=transition(frame);
    if(outgoing){
      outgoing.set=sets.get(factory.get(outgoing.frame.name));
      if(!outgoing.set) return false;
    }
    lensOf.project(set,frame,gain,outgoing,time);
    displayed=time;
    return true;
  }
  // Skip and replay can arrive while another set is building a cube map or
  // uploading geometry. Release its targets before disposing the WebGL renderer.
  const draws = new Set();
  async function drawing(task) {
    if(gone) return;
    const work=task();
    draws.add(work);
    try { return await work; } finally { draws.delete(work); }
  }
  let requested=0;
  function open(time) {
    const ticket=++requested;
    return drawing(()=>openAt(time,ticket));
  }
  async function openAt(time,ticket){
    const frame=cue(time),previous=transition(frame);
    // While a jump gets its set ready in larger steps, the picture before it stays and the page keeps answering.
    for(const at of [previous?.frame,frame]) if(at&&!gone){
      const set=await prepare(at.name);
      if(gone) return;
      // A second seek into the same set must wait for the first warm-up too.
      if(!opened.has(set)) opened.set(set,lensOf.warm(set,[at],rests(24),()=>gone));
      await opened.get(set);
    }
    // On a seek just before a cut, there may be no idle frames left to build
    // the next set. Give it a head start while the sound is still stopped.
    if(capture || gone || ticket!==requested) return;
    const next=runsFrom(time)[1];
    if(next && next.shots[0].from-time<=cutLead && !sets.has(next.make)){
      try { await prepare(next.shots[0].name); }
      catch { pending.delete(next.make); } // Retry on demand, as for an early fetch.
    }
  }
  async function still(time){
    await open(time);
    return show(time);
  }
  // The next sets are fetched and made ready, one after the other, long before they are needed. What is over makes room, but the city, the lantern
  // and its glass come back several times and stay, except on small computers.
  const lasting=new Set(['reef','watch','record'].map(name=>factory.get(name)));
  let working, gone=false, looked=-1;
  /** What comes from TIME on, as runs of shots in one set after the other. */
  function runsFrom(time){
    const runs=[];
    for(const shot of shots) if(shot.from+shot.duration>time){
      const make=factory.get(shot.name);
      if(runs.at(-1)?.make===make) runs.at(-1).shots.push(shot); else runs.push({make,shots:[shot]});
    }
    return runs;
  }
  async function makeReady({make,shots}){
    const ticket=requested;
    const stale=()=>gone || ticket!==requested;
    if (running()) await nextPicture();
    if (stale() || (running() && factory.get(cue(displayed).name) === make)) return;
    const set=await prepare(shots[0].name);
    // Compile the first view of an incoming set before the camera gets there.
    // Once visible it belongs exclusively to the playback clock.
    if (running()) {
      const cut=shots[0].from;
      const stop=()=>stale() || displayed>=cut || factory.get(cue(displayed).name)===make;
      if (!stop()) await lensOf.warm(set,[cue(cut+.02)],rests(),stop);
      return;
    }
    const stop=()=>stale()||running();
    if (stop()) return;
    const frames = shots.flatMap(shot=>Array.from({length:Math.ceil(shot.duration)+1},(_,i)=>cue(Math.min(shot.from+.02+i,shot.from+shot.duration-.02))));
    await lensOf.warm(set,frames,rests(),stop);
    if (!stop()) ready.add(shots.at(-1).name);
  }
  // A quiet preview can keep more sets than a player already falling behind.
  // An unknown memory limit is not a reason to keep the entire film on the card.
  const roomy=()=>!capture && lensOf.fineness===2 && navigator.deviceMemory>=8;
  function keepSets(needed) {
    if (draws.size) return;
    for(const [make,set] of sets) if(!needed.has(make)){
      sets.delete(make); pending.delete(make);
      for(const name of ready) if(factory.get(name)===make) ready.delete(name);
      lensOf.forget(set);
      strike(set,sets.values());
    }
  }
  /** Offline, retire a set after its last exposure, including a dissolve. */
  function discard(time) {
    if (!capture || gone) return;
    const frame = cue(time), outgoing = transition(frame);
    const needed = new Set([factory.get(frame.name)]);
    if (outgoing) needed.add(factory.get(outgoing.frame.name));
    keepSets(needed);
  }
  /** Frees what is over, and begins with what comes next if nothing is being made ready.  Returns the work, or nothing when all is done.
   *  SOON: only what begins within so many seconds, so that the work beside the running film is spread over all of it. */
  function goOn(time,soon=Infinity){
    if(gone || capture) return;
    const ahead=[2,3,4][lensOf.fineness], comes=runsFrom(time);
    const upcoming=comes[1];
    files.ahead(upcoming && !sets.has(upcoming.make) && upcoming.shots[0].from-time <= aheadSeconds
      ? upcoming.shots[0].name : undefined);
    if(working) return working;
    const needed=new Set(comes.slice(0,ahead).map(run=>run.make));
    const previous=transition(cue(time));
    if(previous) needed.add(factory.get(previous.frame.name));
    if(lensOf.fineness===2) for(const {make} of comes) if(lasting.has(make)&&sets.has(make)) needed.add(make);
    if(!roomy()) keepSets(needed);
    const next=comes.slice(0,ahead).find((run,i)=> (!running() || (i===1&&!sets.has(run.make))) &&
      !ready.has(run.shots.at(-1).name)&&run.shots[0].from<time+soon);
    if(!next) return;
    // Whatever goes wrong here shows itself again, and is reported, when the set is needed.
    const cut=next.shots[0].from, ticket=requested;
    const due=()=>!gone && ticket===requested && displayed>=cut-cutLead && displayed<cut;
    return working=drawing(()=>beforeCut(due,()=>makeReady(next))).catch(error=>{
      ready.add(next.shots.at(-1).name);
      if(!sets.has(next.make)) pending.delete(next.make);
      console.error(error);
    }).finally(()=>{working=undefined;});
  }
  function anticipate(time){
    if(Math.abs(time-looked)<.5) return;
    looked=time;
    void goOn(time,running()?aheadSeconds:Infinity);
  }
  /** Behind the title page: gets everything ready that this computer has room for, until SIGNAL says that the film begins. */
  async function settle(signal){
    for(const shot of shots.slice(0,3)) if(!signal?.aborted&&!gone&&!running()) await open(shot.from);
    while(!signal?.aborted&&!gone&&!running()){ const work=goOn(0); if(!work) return; await work; }
  }
  function rest(){ anticipate(displayed); }
  async function dispose(){
    if(gone) return;
    gone=true;
    files.cancel();
    if(draws.size) await Promise.allSettled(draws);
    for(const set of sets.values()) strike(set,[]);
    pending.clear();
    sets.clear();
    lensOf.dispose();
  }
  return {shots,open,show,still,anticipate,settle,rest,discard,dispose,lens:lensOf,cover:timeline.cover};
}

import { modes, sample, first, late, sectors, powerBudget, travel } from './lattice-model.mjs';
import { shutterCrops } from './scene-sun.mjs';
import { dimLength, lastPrime } from './count.mjs';

const arc = Math.PI*2/sectors;
const gold = '#ffc46b', ice = '#94eaff';
const atlas = new Image();
const {width,height,grid} = shutterCrops.bridge;

// Each slice samples the existing bridge shutter atlas, with a shared
// truss and camera. The artifact outside the photograph is instrument UI.
function picture(canvas,frame,active,still) {
  const c = canvas.getContext('2d');
  c.setTransform(2,0,0,2,416,396);
  c.fillStyle = '#050e1b';
  c.fillRect(-208,-198,416,396);
  function tile(i) {
    c.drawImage(atlas,i%grid*width,Math.floor(i/grid)*height,width,height,-208,-173,width,height);
  }
  c.save();
  c.beginPath();
  c.arc(0,0,144,0,2*Math.PI);
  c.clip();
  tile(0);
  if (!still) frame.closure.forEach((value,i)=>{
    if (!value) return;
    c.save();
    c.beginPath();
    c.moveTo(0,0);
    c.arc(0,0,145,(i-3.5)*arc,(i-2.5)*arc);
    c.clip();
    const pose = value*(grid*grid-1);
    tile(Math.floor(pose));
    if (pose%1) {
      c.globalAlpha = pose%1;
      tile(Math.ceil(pose));
    }
    c.restore();
  });
  c.restore();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 24px system-ui';
  for (let i=0;i<sectors;i++) {
    c.save();
    c.rotate(i*arc);
    const selected = active===i;
    c.fillStyle = selected ? gold : '#e3f2ff';
    for (let j=0;j<sectors;j++) {
      c.strokeStyle = selected ? gold : '#62859a';
      c.lineWidth = 6;
      c.beginPath();
      const angle = -Math.PI/2-arc/2+j*arc/sectors;
      c.arc(0,0,152,angle+.006,angle+arc/sectors-.006);
      c.stroke();
    }
    if (selected) {
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0,0);
      c.arc(0,0,144,-Math.PI/2-arc/2,-Math.PI/2+arc/2);
      c.closePath();
      c.stroke();
    }
    c.translate(0,-173);
    c.rotate(-i*arc);
    c.fillText(String(i+1),0,0);
    c.restore();
  }
  c.fillStyle = ice;
  c.fillRect(-9,-195,18,5);
}

function traceFor(canvas,mode) {
  const c = canvas.getContext('2d');
  const end = modes[mode].end;
  const series = mode==='fault' ? [false,true] : [false];
  for (const outer of series) {
    c.beginPath();
    for (let x=0;x<=720;x+=2) {
      const point = sample(mode,end*x/720,outer);
      const loss = mode==='fault' ? point.closure[outer ? late-1 : 0] : 1-point.flux;
      c.lineTo(x,10+loss*90*(mode==='survey'?20:mode==='count'?2:1));
    }
    c.strokeStyle = outer ? gold : ice;
    c.lineWidth = 4;
    c.stroke();
  }
}

const waveforms = new Map();
function waveform(canvas,mode,time) {
  if (!waveforms.has(mode)) {
    const layer = canvas.cloneNode();
    traceFor(layer,mode);
    waveforms.set(mode,layer);
  }
  const c = canvas.getContext('2d');
  const end = modes[mode].end;
  c.clearRect(0,0,720,110);
  c.drawImage(waveforms.get(mode),0,0);
  c.fillStyle = 'white';
  c.fillRect(Math.min(716,716*time/end),0,4,110);
}

export function setupLattice(trigger,stop) {
  const dialog = document.querySelector('#lattice');
  if (!dialog || !trigger) return;
  const [disk,trace] = dialog.querySelectorAll('canvas');
  const [play,back,next,replay] = dialog.querySelectorAll('.lattice-buttons button');
  const picker = dialog.querySelector('select');
  const [slider,still] = dialog.querySelectorAll('input');
  const field = (id,value)=>{dialog.querySelector('#lattice-'+id).textContent=value;};
  const budget = powerBudget();
  field('power','During a group, each square metre of sheet budgets '+budget.drive.toFixed(2)+
    ' watts for motion against '+budget.supply.toFixed(1)+' watts generated at just 1% conversion. This uses '+
    (100*budget.share).toFixed(2)+'% of that electrical output. The moving area is about '+Math.round(budget.area/1e15)+' quadrillion square metres.'+
    ' At that scale the motors alone average about '+(budget.drive*budget.area/1e15).toFixed(0)+' quadrillion watts during a group.');
  let time=0, request=0, origin, lastTick;
  function render(t) {
    const mode = picker.value;
    const {end,step} = modes[mode];
    time = Math.min(end,Math.max(0,t));
    const frame = sample(mode,time);
    const mapping = mode==='survey', fault = mode==='fault';
    const active = mapping ? frame.index : fault ? late-1 : -1;
    const label = mapping ? 'Sector '+(active+1)+' of 12' : fault ? 'Sector '+late+' · '+Math.round(time*1000)+' ms' :
      'Pulse '+(first+frame.index)+' of '+lastPrime;
    field('readout',label+' · '+(frame.flux*100).toFixed(1)+'% direct light');
    if (fault) {
      const buoy = sample(mode,time,true);
      field('time','Inner world +'+time.toFixed(2)+' s · Outer probe +'+buoy.localTime.toFixed(2)+' s ('+
        (100*buoy.flux).toFixed(1)+'% light). Event clocks aligned by '+travel+' s. Radio delivery excluded.');
    } else field('time',mapping ? 'One assembly · 12 wedges · 144 cells' : 'Original cadence · '+step+' seconds per beat');
    slider.value = time;
    slider.setAttribute('aria-valuetext',label+', '+time.toFixed(2)+' seconds');
    if (atlas.naturalWidth) picture(disk,frame,active,still.checked);
    waveform(trace,mode,time);
  }
  function pause() {
    cancelAnimationFrame(request);
    request=0;
    play.textContent = 'Play';
  }
  function tick(now) {
    // Static playback advances the instruments without cycling the image.
    if (now-lastTick >= (still.checked ? 80 : 1000/30) || now-origin>=modes[picker.value].end*1000) {
      render((now-origin)/1000);
      lastTick=now;
    }
    if (time>=modes[picker.value].end) pause();
    else request=requestAnimationFrame(tick);
  }
  function start() {
    pause();
    if (time>=modes[picker.value].end) render(0);
    lastTick=0;
    origin=performance.now()-time*1000;
    play.textContent='Pause';
    request=requestAnimationFrame(tick);
  }
  function seek(t) { pause(); render(t); }
  function reset() {
    const mode=picker.value;
    slider.max=modes[mode].end;
    slider.step=.001;
    field('note',{
      survey:'Follow the notch at twelve o’clock. Each numbered wedge controls the bank below it. Play the nine-second scan or step through the sectors.',
      fault:'The first peak is at 120 ms. Compare the first dip with the later dip. Step in 20 millisecond intervals.',
      count:'This is an excerpt from the final prime group. All twelve sectors turn together.',
    }[mode]);
    field('text',{
      survey:'Clockwise from 1 to 12, each wedge holds twelve cells. Sophia’s artifact counts the whole, its wedges and its cells together. 1 + 12 + 144 = 157. The trace magnifies the light loss twentyfold.',
      fault:'Eleven sectors peak at 120 ms. Sector '+late+' peaks at 220 ms, 100 ms late. The traces show a normal sector and sector '+late+'. Each observer sees a different fraction of that sector.',
      count:'151, 152, 153, 154, 155, 156, 157. Two empty beats follow. The count restarts at two.',
    }[mode]);
    seek(mode==='fault' ? dimLength/2 : 0);
  }
  picker.onchange=reset;
  slider.oninput=()=>seek(Number(slider.value));
  still.onchange=()=>render(time);
  function step(direction) {
    const mode=picker.value;
    if (mode==='fault') return seek(time+direction*modes.fault.step);
    const index=sample(mode,time).index+direction;
    const peak=mode==='survey' ? modes.survey.step/2 : dimLength/2;
    seek(index*modes[mode].step+peak);
  }
  back.onclick=()=>step(-1);
  next.onclick=()=>step(1);
  play.onclick=()=>request ? pause() : start();
  replay.onclick=()=>{seek(0);start();};
  dialog.addEventListener('close',pause);
  atlas.onload=()=>render(time);
  trigger.addEventListener('click',()=>{
    stop();
    still.checked=matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !!document.querySelector('[data-reduce-motion][aria-pressed=true]');
    if (!atlas.src) atlas.src=new URL('../../assets/voidbound/flight/bridge-shutter.webp',import.meta.url);
    dialog.showModal();
    reset();
  });
}

// The counting paths share their landing times with the bites in the garden.
import * as T from '/three/three.module.js';
import { write } from './draft-kit.mjs';
import { ease, mix } from './film-garden-camera.mjs';

const width=1280, height=720;
// Follow the row of stems in perspective. A dip hangs below the two
// numbers it connects. Both arrivals remain distinct at 6 and 12.
const schools=[
  {step:2,colour:'#a2e6ff',depth:31,landing:29,dash:[.85,8.9],cue:'two'},
  {step:3,colour:'#ffda7c',depth:64,landing:36,dash:[9.5,8.2],cue:'three'}
];

function hop(pen,a,b,{landing,depth},u){
  const x=mix(a.x,b.x,u), y=mix(a.y,b.y,u)+landing;
  const tip=y+4*depth*u*(1-u);
  // Split the quadratic at u. The moving glint stays on the ink.
  pen.beginPath();
  pen.moveTo(a.x,a.y+landing);
  pen.quadraticCurveTo((a.x+x)/2,(a.y+landing+y)/2+2*depth*u,x,tip);
  pen.save();
  pen.lineWidth+=2.6;
  pen.strokeStyle='rgba(2,12,29,.54)';
  pen.stroke();
  pen.restore();
  pen.stroke();
  pen.beginPath();
  pen.arc(x,tip,u<1?5.2:3.3,0,Math.PI*2);
  pen.fill();
}

function path(pen,school,marks,sites,frame,fade){
  const {step,colour,depth,landing,dash,cue}=school;
  const {time,from,cues,number}=frame;
  const long=number===38;
  const begin=long ? from+(step===2 ? .94 : 1.36) : cues[cue]-.58;
  let start=begin;
  if(time<start)return;
  pen.save();
  pen.globalAlpha*=ease(start,start+.23,time);
  const a=marks[step],b=marks[2*step];
  const mid=(a.y+b.y)/2+landing+depth;
  pen.shadowColor='rgba(0,6,18,.94)';
  pen.shadowBlur=6;
  write(pen,step+'×',(a.x+b.x)/2,mid+24,27,colour,Math.sqrt(fade),800);
  pen.globalAlpha*=fade;
  pen.lineWidth=4.45;
  pen.lineCap='round';
  pen.setLineDash(dash);
  pen.strokeStyle=pen.fillStyle=colour;
  pen.shadowBlur=3;
  const last=long?12:6;
  for(let n=step*2;n<=last;n+=step){
    const end=long?sites[n-1].at:mix(begin,cues.eat-.12,(n-step)/(6-step));
    const u=T.MathUtils.smoothstep(time,start,end);
    hop(pen,marks[n-step],marks[n],school,u);
    if(u<1)break;
    start=end;
  }
  pen.restore();
}

function numbers(pen,marks,sites,{time,seconds,cues,number},last){
  const long=number===38;
  pen.save();
  pen.shadowColor='rgba(1,7,19,.95)';
  pen.shadowBlur=6;
  for(let n=1;n<marks.length;n++){
    const {x,y}=marks[n];
    const enter=ease(.12+n*.065,.52+n*.065,seconds);
    const bite=long?sites[n-1].at:n===6?cues.eat:undefined;
    const gone=bite===undefined?0:ease(bite,bite+.24,time);
    const survivor=long?n>1&&!sites[n-1].empty:n===7;
    const lit=survivor?last:!long&&n===6?ease(.65,1.36,seconds)*(1-gone):0;
    const pulse=bite===undefined?0:ease(bite-.25,bite,time)*(1-gone);
    const inside=ease(18,45,Math.min(x,width-x));
    const alpha=inside*enter*(1-.12*gone)*(1-(survivor?0:.08)*last);
    const size=31+5*lit+5*pulse;
    const tint=lit||pulse?'#fff0b2':gone?'#d3e6f4':'#f2faff';
    write(pen,String(n),x,y+5*(1-enter),size,tint,alpha,800);
    if(survivor&&lit>0){
      pen.save();
      pen.globalAlpha*=enter*lit;
      pen.shadowColor='#ffc158';
      pen.shadowBlur=10;
      pen.fillStyle=tint;
      pen.fillRect(x-14,y+22,28,3.5);
      pen.restore();
    }
  }
  pen.restore();
}

// Draw only the portion of the frame carrying lettering. Keep the ink
// in focus in both renderers as the lens moves in towards the last flower.
function lettering(root,paint,top=0,strip=240){
  if(typeof document==='undefined')return ()=>{};
  const page=document.createElement('canvas');
  page.width=width*2;
  page.height=strip*2;
  const pen=page.getContext('2d'),map=new T.CanvasTexture(page);
  pen.scale(2,2);
  pen.translate(0,-top);
  map.colorSpace=T.SRGBColorSpace;
  map.minFilter=T.LinearFilter;
  map.generateMipmaps=false;
  const ink=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map,transparent:true,depthFunc:T.AlwaysDepth,alphaTest:.02,fog:false
  }));
  ink.name='Garden | Flower intervals';
  ink.visible=false;
  ink.renderOrder=90;
  ink.userData.throwsShadow=false;
  ink.frustumCulled=false;
  root.add(ink);
  function project(pos,camera){
    const p=pos.clone().project(camera);
    return {x:width*(1+p.x)/2,y:height*(1-p.y)/2};
  }
  return (frame,camera,opacity)=>{
    ink.material.opacity=opacity;
    ink.visible=ink.material.opacity>0;
    if(!ink.visible)return;
    const focus=camera.userData.focus;
    const high=2*focus*Math.tan(camera.fov*Math.PI/360);
    ink.position.copy(camera.position);
    ink.quaternion.copy(camera.quaternion);
    ink.translateZ(-focus).translateY(high*(height-strip-2*top)/(2*height));
    ink.scale.set(high*camera.aspect,high*strip/height,1);
    pen.clearRect(0,top,width,strip);
    paint(pen,frame,pos=>project(pos,camera));
    map.needsUpdate=true;
  };
}

// Introduce the two periods on the actual blooms. Each pearl is one year.
function interval(pen,x,years,colour,t){
  const on=ease(0,.39,t);
  if(!on)return;
  const center=T.MathUtils.clamp(x,161,width-161);
  pen.save();
  pen.shadowColor='rgba(1,7,19,.95)';
  pen.shadowBlur=6;
  write(pen,'every '+years+' years',center,539,33,colour,on,800);
  pen.fillStyle=colour;
  pen.strokeStyle='rgba(2,6,14,.84)';
  pen.lineWidth=3;
  for(let i=0;i<years;i++){
    const f=i/(years-1),light=ease(.13+.71*f,.36+.71*f,t);
    pen.globalAlpha=light;
    pen.beginPath();
    pen.arc(center+(i-(years-1)/2)*21,574+10*Math.sin(Math.PI*f),5*light,0,Math.PI*2);
    pen.stroke();
    pen.fill();
  }
  pen.restore();
}

export function intervalMarks(pair,early,late){
  const show=lettering(pair,(pen,{time,cues},project)=>{
    interval(pen,project(early.tip??early.start.position).x,7,'#e3f4ff',time-cues.seven-1.13);
    interval(pen,project(late.tip??late.start.position).x,11,'#ffbc94',time-cues.eleven-.73);
  },483,128);
  return (frame,camera)=>{
    const {number,time,cues,seconds,duration}=frame;
    const active=number===35&&time>cues.seven+1.13;
    show(frame,camera,active?1-ease(duration-.67,duration-.05,seconds):0);
  };
}

export function yearMarks(root,rows){
  const seven=Array.from({length:5},(_,i)=>root.getObjectByName('Garden | Year '+(i+1)).position);
  seven.push(rows.sixth.start.position,rows.preserved.start.position);
  const thirteen=rows.sites.map(site=>site.flower.start.position);
  const show=lettering(root,(pen,frame,project)=>{
    const {time,cues}=frame,long=frame.number===38;
    // Use the stationary base of each stem, even after a fish takes the
    // flower. Leave room for the label and its underline above the paths.
    const marks=[null,...(long?thirteen:seven).map(pos=>{
      const {x,y}=project(pos);
      return {x,y:y+44};
    })];
    const reveal=long?cues.left:cues.seventh;
    const last=ease(reveal-.33,reveal+.41,time);
    const fade=long?1-.38*last:1-ease(reveal+.12,reveal+1,time);
    for(const school of schools)path(pen,school,marks,rows.sites,frame,fade);
    numbers(pen,marks,rows.sites,frame,last);
  },350,264);
  return (frame,camera)=>{
    const {duration,seconds}=frame;
    show(frame,camera,1-ease(duration-.56,duration,seconds));
  };
}

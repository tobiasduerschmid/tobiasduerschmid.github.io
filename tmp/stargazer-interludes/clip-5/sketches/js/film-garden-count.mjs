// The counting paths share their landing times with the bites in the garden.
import * as T from '/three/three.module.js';
import { write } from './draft-kit.mjs';
import { ease, mix } from './film-garden-camera.mjs';

const width=1280, height=720, strip=240, baseline=196;
const schools=[
  {step:2,colour:'#8fdcff',crest:123,landing:172,dash:[1,7],cue:'two'},
  {step:3,colour:'#ffd16b',crest:68,landing:163,dash:[9,7],cue:'three'}
];

// Split the quadratic at u so the glint and the ink have the same endpoint.
function hop(pen,x0,x1,{landing:y,crest},u){
  // Separate the endpoints vertically so both arrivals read at 6 and 12.
  const rise=y-crest, x=mix(x0,x1,u), tip=y-4*rise*u*(1-u);
  pen.beginPath();
  pen.moveTo(x0,y);
  pen.quadraticCurveTo((x0+x)/2,y-2*rise*u,x,tip);
  pen.stroke();
  pen.beginPath();
  pen.arc(x,tip,u<1?4.6:3,0,Math.PI*2);
  pen.fill();
}

function path(pen,school,x,sites,frame,fade){
  const {step,colour,crest,dash,cue}=school;
  const {time,from,cues,number}=frame;
  const long=number===38;
  const begin=long ? from+(step===2 ? .94 : 1.36) : cues[cue]-.58;
  let start=begin;
  if(time<start)return;
  pen.save();
  pen.globalAlpha*=ease(start,start+.23,time);
  write(pen,step+'×',mix(x[step],x[2*step],.5),crest-23,25,colour,Math.sqrt(fade),700);
  pen.globalAlpha*=fade;
  pen.lineWidth=3;
  pen.lineCap='round';
  pen.setLineDash(dash);
  pen.strokeStyle=pen.fillStyle=pen.shadowColor=colour;
  pen.shadowBlur=7;
  const last=long?12:6;
  for(let n=step*2;n<=last;n+=step){
    const end=long?sites[n-1].at:mix(begin,cues.eat-.12,(n-step)/(6-step));
    const u=T.MathUtils.smoothstep(time,start,end);
    hop(pen,x[n-step],x[n],school,u);
    if(u<1)break;
    start=end;
  }
  pen.restore();
}

function numbers(pen,x,sites,{time,seconds,cues,number},last){
  const long=number===38;
  for(let n=1;n<x.length;n++){
    const enter=ease(.12+n*.065,.52+n*.065,seconds);
    const bite=long?sites[n-1].at:n===6?cues.eat:undefined;
    const gone=bite===undefined?0:ease(bite,bite+.24,time);
    const survivor=long?n>1&&!sites[n-1].empty:n===7;
    const lit=survivor?last:!long&&n===6?ease(.65,1.36,seconds)*(1-gone):0;
    const pulse=bite===undefined?0:ease(bite-.25,bite,time)*(1-gone);
    const inside=ease(18,45,Math.min(x[n],width-x[n]));
    const alpha=inside*enter*(1-.45*gone)*(1-(survivor?0:.26)*last);
    const size=29+6*lit+6*pulse;
    const tint=lit||pulse?'#fff0b2':'#e3f4ff';
    write(pen,String(n),x[n],baseline+5*(1-enter),size,tint,alpha,600);
    if(survivor&&lit>0){
      pen.save();
      pen.globalAlpha*=enter*lit;
      pen.shadowColor='#ffc158';
      pen.shadowBlur=10;
      pen.fillStyle=tint;
      pen.fillRect(x[n]-13,baseline+23,26,2.5);
      pen.restore();
    }
  }
}

// Only the top third needs ink. Put it at the plane of focus for both the
// player and the offline lens, and track the actual stems during the dolly.
function lettering(root,paint){
  if(typeof document==='undefined')return ()=>{};
  const page=document.createElement('canvas');
  page.width=width*2;
  page.height=strip*2;
  const pen=page.getContext('2d'),map=new T.CanvasTexture(page);
  pen.scale(2,2);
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
  const point=new T.Vector3();
  return (frame,camera,opacity)=>{
    ink.material.opacity=opacity;
    ink.visible=ink.material.opacity>0;
    if(!ink.visible)return;
    const focus=camera.userData.focus;
    const high=2*focus*Math.tan(camera.fov*Math.PI/360);
    ink.position.copy(camera.position);
    ink.quaternion.copy(camera.quaternion);
    ink.translateZ(-focus).translateY(high*(1-strip/height)/2);
    ink.scale.set(high*camera.aspect,high*strip/height,1);
    pen.clearRect(0,0,width,strip);
    paint(pen,frame,pos=>width*(1+point.copy(pos).project(camera).x)/2);
    map.needsUpdate=true;
  };
}

// Introduce the two periods on the actual blooms. Each pearl is one year.
function interval(pen,x,years,colour,t){
  const on=ease(0,.39,t);
  if(!on)return;
  const center=T.MathUtils.clamp(x,161,width-161);
  write(pen,'every '+years+' years',center,79,32,colour,on);
  pen.save();
  pen.shadowColor=pen.fillStyle=colour;
  pen.shadowBlur=8;
  for(let i=0;i<years;i++){
    const f=i/(years-1),light=ease(.13+.71*f,.36+.71*f,t);
    pen.globalAlpha=light;
    pen.beginPath();
    pen.arc(center+(i-(years-1)/2)*21,127-12*Math.sin(Math.PI*f),4.6*light,0,Math.PI*2);
    pen.fill();
  }
  pen.restore();
}

export function intervalMarks(pair,early,late){
  const show=lettering(pair,(pen,{time,cues},project)=>{
    interval(pen,project(early.tip??early.start.position),7,'#e3f4ff',time-cues.seven-1.13);
    interval(pen,project(late.tip??late.start.position),11,'#ffbc94',time-cues.eleven-.73);
  });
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
    const x=[null,...(long?thirteen:seven).map(project)];
    const reveal=long?cues.left:cues.seventh;
    const last=ease(reveal-.33,reveal+.41,time);
    const fade=long?1-.64*last:1-ease(reveal+.12,reveal+1,time);
    for(const school of schools)path(pen,school,x,rows.sites,frame,fade);
    numbers(pen,x,rows.sites,frame,last);
  });
  return (frame,camera)=>{
    const {duration,seconds}=frame;
    show(frame,camera,1-ease(duration-.56,duration,seconds));
  };
}

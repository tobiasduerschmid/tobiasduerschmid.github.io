// The three strokes cut *into* a curved bronze sill. A little material rises
// at the cut edge. Reuse that same geometry after the oxide has grown back.
import * as T from '/three/three.module.js';
import { lots } from './draft-kit.mjs';

const tau=2*Math.PI;
const width=1.68,height=.446;
const half=width/2;
export const centre=[-.365,-1.48,7.176];

export function copperLine(x) {
  return -.071*x*x;
}

/** The six-sided nested cells, one origin with nine rays, four ripples. */
function trace(push) {
  function ring(x,y,r,count,phase) {
    return Array.from({length:count+1},(_,i)=>{
      const angle=tau*i/count+phase;
      return [x+r*Math.sin(angle),y+r*Math.cos(angle)];
    });
  }
  for(const size of [1,.66,.33])push(ring(-.543,.001,.158*size,6,.046),.0071);
  push([[-.543,.001]],.0121);
  push([[.006,-.115]],.0142);
  for(let i=0;i<9;i++){
    const a=Math.PI*(-.379+.76*i/8),at=r=>[.006+r*Math.sin(a),-.115+r*Math.cos(a)];
    push([at(.035),at(.231)],.0056);
    push([at(.256)],.009);
  }
  for(let row=0;row<4;row++)push(Array.from({length:44},(_,i)=>{
    const u=i/43;
    return [.342+.358*u,-.108+.071*row+.022*Math.sin(5*Math.PI*u-.52)];
  }),.0063);
}

function incisions(nx,ny){
  const random=lots(1421),pitch=width/nx,rise=height/ny;
  const groove=new Float32Array((nx+1)*(ny+1)).fill(9);
  function cut(a,b,gauge){
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.max(1e-12,dx*dx+dy*dy);
    const margin=gauge*2;
    const x0=Math.max(0,Math.floor((Math.min(a[0],b[0])-margin+half)/pitch));
    const x1=Math.min(nx,Math.ceil((Math.max(a[0],b[0])+margin+half)/pitch));
    const y0=Math.max(0,Math.floor((Math.min(a[1],b[1])-margin+.5*height)/rise));
    const y1=Math.min(ny,Math.ceil((Math.max(a[1],b[1])+margin+.5*height)/rise));
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const vx=i*pitch-half-a[0],vy=j*rise-.5*height-a[1];
      const t=Math.max(0,Math.min(1,(vx*dx+vy*dy)/length));
      const x=vx-dx*t,y=vy-dy*t;
      const k=j*(nx+1)+i;
      groove[k]=Math.min(groove[k],Math.sqrt(x*x+y*y)/gauge);
    }
  }
  trace((points,depth)=>{
    if(points.length===1)return cut(points[0],points[0],depth);
    let last=points[0];
    for(let i=1;i<points.length;i++){
      const end=points[i],a=points[i-1],dx=end[0]-a[0],dy=end[1]-a[1];
      const count=Math.ceil(Math.hypot(dx,dy)/.016);
      for(let step=1;step<=count;step++){
        const t=step/count,gap=step===count?.0:.0018;
        const q=[a[0]+t*dx+(random()-.5)*gap,a[1]+t*dy+(random()-.5)*gap];
        cut(last,q,depth*(.86+.31*random()));
        last=q;
      }
    }
  });
  return groove;
}

export function chasing(fine,worn) {
  const nx=fine?978:594,ny=fine?264:160;
  const groove=incisions(nx,ny);
  const p=new Float32Array(groove.length*3),rgb=new Float32Array(p.length);
  const triangles=new Uint32Array(nx*ny*6);
  const rand=lots(57),smooth=T.MathUtils.smoothstep;
  let index=0;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const k=j*(nx+1)+i,x=width*(i/nx-.5),y=height*(j/ny-.5);
    const d=groove[k],edge=Math.min(half-Math.abs(x),height/2-Math.abs(y));
    const score=1-smooth(d,.68,1.09);
    const shaved=Math.max(0.,1-d);
    const burr=Math.exp(-Math.pow((d-1.17)/.15,2));
    const bands=.5+.21*Math.sin(21*x+24*y+Math.sin(y*31)*3.8)+
      .12*Math.sin(90*x+183*y+Math.cos(77*x))+.26*(rand()-.5);
    const filling=worn?.19+.2*bands:.0;
    const metal=Math.sin(76*x+159*y)*Math.sin(237*y-47*x)*.00024+(rand()-.5)*.00018;
    const shoulder=smooth(edge,0,.024);
    const lip=.0078*Math.exp(-Math.pow((edge-.018)/.0095,2));
    const damage=.0066*shaved*(1-filling)-.0011*burr;
    const xx=x+centre[0],yy=y+centre[1]+.0037*Math.cos(4*x)+.0049*x;
    const z=centre[2]+copperLine(xx)+metal+lip-damage+.0175*shoulder-.017*y*y;
    p.set([xx,yy,z],3*k);
    const reflection=score*(.7+.43*bands)*(.47+.53*smooth(d,.03,.46))+burr*.22+.13*lip/.008;
    const edgeWear=reflection*(worn?.36+.17*bands:.89);
    const haze=worn?.059+.026*bands:.02*bands;
    rgb.set([.12+.064*bands+1.06*edgeWear+haze,.051+.043*bands+.78*edgeWear+haze,
      .025+.026*bands+.426*edgeWear+haze*.86],3*k);
    if(i===nx||j===ny)continue;
    const a=k+nx+1;
    triangles[index++]=k;triangles[index++]=k+1;triangles[index++]=a;
    triangles[index++]=a;triangles[index++]=k+1;triangles[index++]=a+1;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  g.setIndex(new T.BufferAttribute(triangles,1));
  g.computeVertexNormals();
  return g;
}

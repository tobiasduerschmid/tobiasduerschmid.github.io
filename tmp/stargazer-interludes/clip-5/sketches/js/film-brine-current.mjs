// In hall coordinates. R is displacement about mean level, G entrained
// particles, B the penumbra of passing wings, A the compressed leading edge.
// Rebuild from the pose on every seek. No state accumulates between frames.
import * as T from '/three/three.module.js';
import {surface} from './film-shore.mjs';
import {fade} from './film-architect-camera.mjs';

const resolution=224, span=28, density=resolution/span;
const pixel=m=>(m/span+.5)*resolution-.5;

export function currentMap(){
  const field=new Float32Array(resolution*resolution*4);
  const bytes=new Uint8Array(field.length);
  const texture=new T.DataTexture(bytes,resolution,resolution);
  texture.magFilter=texture.minFilter=T.LinearFilter;
  texture.name='The boundary · pressure and shadow';

  // A local ellipse follows the swimmer, irrespective of where the camera is.
  function ellipse(x,z,dx,dz,width,length,pressure,cloud,shadow){
    const cx=pixel(x),cz=pixel(z),reach=density*Math.max(width,length);
    const x0=Math.max(0,Math.ceil(cx-reach)),x1=Math.min(resolution-1,Math.floor(cx+reach));
    const z0=Math.max(0,Math.ceil(cz-reach)),z1=Math.min(resolution-1,Math.floor(cz+reach));
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const u=(i-cx)/density,v=(j-cz)/density;
      const across=(u*dz-v*dx)/width,along=(u*dx+v*dz)/length;
      const r=across*across+along*along;
      if(r>=1)continue;
      const weight=(1-r)**2,index=4*(j*resolution+i);
      field[index]+=pressure*weight*(4*r-1);
      field[index+1]+=cloud*weight*(.19+5*r);
      field[index+2]+=shadow*weight;
      field[index+3]+=pressure*weight*4*r;
    }
  }

  function swimmer(world,sun){
    const m=world.elements;
    const size=Math.hypot(m[0],m[1],m[2]);
    if(size<.01)return;
    const x=m[12],z=m[14],height=m[13]-surface;
    if(height>5.8||height< -2.8*size)return;
    const horizontal=Math.hypot(m[8],m[10]);
    const dx=horizontal>1e-5?-m[8]/horizontal:1,dz=horizontal>1e-5?-m[10]/horizontal:0;
    // Project the wings along the actual key light. With distance the
    // penumbra broadens and loses contrast in the water.
    if(height>0){
      const scale=height/Math.max(.5,sun.y-m[13]);
      const amount=.78*fade(0,.38,height)*(1-fade(.38,5.8,height));
      ellipse(x+(x-sun.x)*scale,z+(z-sun.z)*scale,dx,dz,
        1.22*size+.25*height,.86*size+.28*height,0,0,amount);
    }
    // Breast first, then the root of the tail. The disturbance travels
    // down the swimmer's back as the wing tips leave the upper layer.
    const wet=1-fade(.05,1.08,Math.abs(height)/size);
    if(wet>0)ellipse(x,z,dx,dz,1.25*size,.93*size,.048*size*wet,.53*wet,0);
    const trail=1-fade(0,.84,Math.abs(height+1.13*m[9])/size);
    if(trail>0)ellipse(x+1.13*m[8],z+1.13*m[10],dx,dz,.54*size,1.09*size,.021*trail,.28*trail,0);
  }
  const world=new T.Matrix4();
  function update(bodies,sun){
    field.fill(0);
    for(const mesh of bodies){
      if(mesh.isInstancedMesh){
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,world);
          swimmer(world.premultiply(mesh.matrixWorld),sun);
        }
      }else swimmer(mesh.matrixWorld,sun);
    }
    for(let i=0;i<field.length;i+=4){
      bytes[i]=Math.round(Math.max(0,Math.min(255,128+field[i]*800)));
      bytes[i+1]=Math.min(255,field[i+1]*255);
      bytes[i+2]=Math.min(255,field[i+2]*255);
      bytes[i+3]=Math.min(255,field[i+3]*5100);
    }
    texture.needsUpdate=true;
  }
  return {texture,update};
}

export const pressureField=`
  uniform sampler2D brineField;
  vec2 fieldAt(vec2 p){return p/${span.toFixed(1)}+.5;}
  float liftAt(vec2 uv){return (texture2D(brineField,uv).r*255.-128.)/800.;}
  vec2 pressureSlope(vec2 uv){
    const vec2 stepX=vec2(1./${resolution.toFixed(1)},0.);
    return ${(density/2).toFixed(1)}*vec2(liftAt(uv+stepX)-liftAt(uv-stepX),
                                      liftAt(uv+stepX.yx)-liftAt(uv-stepX.yx));
  }`;

// Camera tracks and the water crossing for the Listeners.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {ease} from './sea.mjs';
import {view} from './set.mjs';

/** A smooth way through [second, value …], which starts and ends at rest. */
export function track(...keys){
  const size=keys[0].length-1;
  const slope=(i,k)=>{
    if(i===0||i===keys.length-1) return 0;
    const [a,b,c]=[keys[i-1],keys[i],keys[i+1]], left=(b[k]-a[k])/(b[0]-a[0]), right=(c[k]-b[k])/(c[0]-b[0]);
    // A value that turns round rests there. Between two others it never overshoots.
    return left*right<=0?0:2*left*right/(left+right);
  };
  return t=>{
    let i=0;
    while(i<keys.length-2&&t>keys[i+1][0]) i++;
    const a=keys[i], b=keys[i+1], h=b[0]-a[0], p=T.MathUtils.clamp((t-a[0])/h,0,1), q=p*p*(3-2*p), r=p*(1-p);
    return Array.from({length:size},(_,k)=>a[k+1]+(b[k+1]-a[k+1])*q+h*r*(slope(i,k+1)*(1-p)-slope(i+1,k+1)*p));
  };
}

export const surfacing=10.9;
const eye=track([0,9.6,-26,12.6],[3.9,7.2,-24.7,13.9],[7.4,5,-19.6,18.6],[9.2,4.6,-13,19.6],[surfacing,4.2,0,22.4],[11.75,4.4,3.5,23.8],[12.6,4.9,4.5,25.4],[15.5,13,21.5,56],[17.4,13.5,22,57],[22.6,8,6.4,37],[25,7.4,6.1,36.4]);
const target=track([0,.5,-11,0],[3.6,.3,-9.5,0],[7.4,.6,-7.6,0],[9.3,.8,-1.6,2],[surfacing,1.8,6.8,0],[12,2.8,6.2,0],[12.7,3.1,6,0],[15.5,11.5,12.2,0],[17.4,11.5,12.4,0],[22.6,6,6.8,0],[25,6,7,0]);
export const crossing=eye(surfacing);

// Place the fan between the tower and the bright band of the galaxy.
// Even the fully spread tips must leave room to see both.
const waterline={at:[6.3,1.14,45.5],target:[6,4.05,0]};

export function createListenerCamera(){
  const camera=new T.PerspectiveCamera(39,16/9,.08,3200);

  function watchFan(at,to,hub,aperture,roll=0){
    view(camera,at,to,roll);
    camera.userData.focus=Math.hypot(at[0],at[1]-hub,at[2]);
    camera.userData.aperture=aperture;
  }

  // The camera crosses the surface on the clock of this take. The cuts
  // follow Sophia's two sentences on the clock of the whole film.
  function aim({time,innerCuts=[]},s,hub){
    const [approach,level]=innerCuts;
    if(approach===undefined || time<approach){
      const wide=ease(12.4,15.5,s)*(1-ease(17.55,21.3,s));
      watchFan(eye(s),target(s),hub,.5-.18*wide,.03*Math.sin(s*.31)*ease(0,2,s));
    }else if(time<level){
      const p=(time-approach)/(level-approach);
      // Follow the swimmer's reach, holding focus between the hands and the hub.
      view(camera,[.85-1.08*p,7.07-1.62*p,14.74-3.07*p],
        [3.34-.62*p,1.8-.38*p,5.18-1.61*p]);
      camera.userData.aperture=.32;
    }else{
      watchFan(waterline.at,waterline.target,hub,.5);
    }
    camera.updateMatrixWorld();
  }
  return {camera,aim};
}

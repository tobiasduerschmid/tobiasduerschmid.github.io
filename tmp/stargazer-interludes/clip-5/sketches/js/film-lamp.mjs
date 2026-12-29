// The little lamp. The sides have grown to different lengths and the lid never sat square.
import * as T from '/three/three.module.js';
import { bronze, glass, nacre } from '/js/materials.mjs';
import { grow, hoop, oval, put, tau, turn } from './film-forms.mjs';
import { halo } from './draft-kit.mjs';

function cap(parent,metal,rim) {
  turn(parent,metal,[[0,-.025],[.062,-.023],[.081,-.015],[.106,-.013],[.108,-.009],[.104,.002],[.091,.006],[.085,.012],[.069,.016],[0,.016]]);
  for(const [radius,y] of [[.107,-.008],[.094,.005],[.078,.012]]) {
    hoop(parent,rim,{radius,at:[0,y,0],gauge:.0024}).rotation.x=Math.PI/2;
  }
}

export function crookedLamp(parent, at, power=2.8) {
  const root=put(parent,new T.Group(),at);
  const metal=bronze({silt:0,wear:.78,scale:.23,roughness:.85});
  const rim=bronze({silt:0,scale:.15,wear:1.2,roughness:.54});
  const base=put(root,new T.Group(),[0,-.165,0]), lid=put(root,new T.Group(),[.048,.132,.013]);
  lid.rotation.z=-.245;
  lid.rotateX(Math.PI);
  lid.updateMatrix();
  cap(base,metal,rim);
  cap(lid,metal,rim);
  for(let i=0; i<6; i++){
    const a=tau*(i+.29)/6, x=.095*Math.cos(a), z=.095*Math.sin(a);
    const top=new T.Vector3(x,0,-z).applyMatrix4(lid.matrix).toArray();
    grow(root,metal,[[x,-.165,z],[1.09*x+.018,-.06,1.1*z],[x*1.11+.035,.064,z*1.09],top],
      t=>.0045+.007*(2*t-1)**6);
    oval(root,rim,top,[.012,.015,.012]);
  }
  const hook=hoop(root,metal,{radius:.066,gauge:.006,at:[.052,.212,.01]});
  hook.rotation.y=-.15;
  const pane=glass({thick:.94,side:T.DoubleSide});
  oval(root,pane,[.018,-.025,0],[.093,.153,.094],64).rotation.z=-.15;
  const seed=nacre({glow:power*2.1,scale:.089});
  oval(root,seed,[.018,-.04,0],[.054,.113,.054],48).rotation.z=-.125;
  const light=put(root,new T.PointLight(0xffa041,power,12),[.018,-.026,.022]);
  light.userData.size=.083;
  const glow=put(root,halo(new T.Color(.90,.33,.042),1.05),[.018,-.024,.096]);
  glow.material.opacity=.28;
  glow.renderOrder=18;
  return root;
}

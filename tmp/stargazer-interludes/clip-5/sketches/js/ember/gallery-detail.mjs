// Where the gallery beams come from. Narrow banks of nacre stand in
// recesses behind the audience. The bottom of a light well opens over a
// hooded lantern on the level below.
import * as T from '/three/three.module.js';
import {bronze,nacre} from '/js/materials.mjs';
import {hoop,pose,put,scatter,skin,tau,vec} from '../film-forms.mjs';
import {beam} from '../film-light.mjs';

function rib(path,radius) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p=>vec(...p))),24,radius,7);
}

// The shoulders of each shell bulge above the centre. Raised veins turn
// slightly with the metal as it tapers into the point at the bottom.
function panel(u,v) {
  const height=-.04+5.05*u;
  const bow=Math.sin(Math.PI*u);
  const width=.042+1.49*Math.pow(bow,.72)*(.8+.4*u);
  const x=(2*v-1)*width+.177*bow*Math.sin(u*tau+.3);
  const flute=.062*Math.sin(5*Math.PI*v)**2;
  return [x,height,-bow*(.213+.29*Math.sin(Math.PI*v)+flute)];
}

// A narrow, convex lens in the seam. The shell diffuses a little of
// its light sideways. Only three occupied bays have a working lantern.
function aperture(u,v) {
  const breadth=Math.sin(Math.PI*u);
  const seam=.5+.078*Math.sin(tau*u-.8);
  const edge=(2*v-1)*(.012+.153*breadth);
  const p=panel(.084+.84*u,seam+edge);
  p[2]-=.049+.041*breadth*(1-(2*v-1)**2);
  return p;
}

function moulding(path,v,radius,stand=.026) {
  const line=Array.from({length:29},(_,i)=>{
    const p=path(i/28,v);
    p[2]-=stand;
    return p;
  });
  return rib(line,radius);
}

export function galleryRecesses(scene) {
  const room=put(scene,new T.Group());
  room.name='Gallery light wells';
  const dormant=[],warm=[],housings=[],anchors=[],lights=[];
  const dark=bronze({scale:.62,metalness:.68,silt:.21,wear:.97,roughness:.74});
  const lip=bronze({scale:.35,metalness:.75,silt:.13,wear:1.19,roughness:.42});
  const spill=nacre({scale:2.4,color:0x72544b,side:T.DoubleSide});
  const lens=nacre({scale:1.1,color:0x887055,side:T.DoubleSide});
  const centre=vec(...aperture(.604,.5));
  centre.z-=.12;
  for(let bank=0;bank<3;bank++){
    const floor=4.9+5.8*bank;
    for(let i=0;i<24;i++){
      const a=tau*(i+.5)/24;
      const mark=(r,y)=>pose([r*Math.sin(a),y,r*Math.cos(a)],[0,a,0]);
      housings.push(mark(23.62,floor-.78));
      // Each bay sits between the buttresses. Keep the central rear
      // section in shade so the first light remains distinct.
      const b=a-tau/48;
      // The crown gallery steps in by 2.2 metres. Lean its panels inward
      // so the spines bear against the narrow underside of that sill too.
      const lean=bank===2?-Math.atan2(2.2,5.05):0;
      const wall=pose([26.53*Math.sin(b),floor,26.53*Math.cos(b)],
        [lean,b,0,'YXZ'],[1,1/Math.cos(lean),1]);
      if(bank===0&&[2,9,14].includes(i)){
        warm.push(wall);
        // A short throw across the backs of the first standing row.
        // In the left bay visitors stand just outside the central aisle.
        const lamp=beam(room,{
          from:centre.clone().applyMatrix4(wall).toArray(),
          to:vec(i===14?1.69:0,1.94,-3.53).applyMatrix4(wall).toArray(),
          tint:0xffbb74,power:0,wide:.86,edge:.72,far:7.24
        });
        lamp.name='Amber through the gallery shell';
        lamp.userData.noHaze=true;
        lights.push(lamp);
      }else dormant.push(wall);
      anchors.push(wall);
    }
  }
  const pane=skin(26,20,panel);
  scatter(room,pane,dark,dormant);
  scatter(room,pane,spill,warm);
  scatter(room,skin(26,14,aperture),lens,warm);
  for(const v of [0,1])scatter(room,moulding(aperture,v,.043,-.021),lip,warm);
  for(const v of [0,.2,.8,1]){
    const heavy=v===0||v===1;
    scatter(room,moulding(panel,v,heavy?.094:.037),heavy?dark:lip,anchors);
  }
  // The hoods are suspended from the gallery sill rather than floating
  // above the crowd. Their wings pick up the edges of the working light.
  for(const side of [-1,1]){
    const path=[[0,.34,0],[.28*side,.27,.04],[.56*side,.02,.15],
      [.96*side,.123,.13],[1.33*side,.45,.09]];
    scatter(room,rib(path,.039),lip,housings);
  }
  return level=>{
    const gain=level*level;
    lens.emissiveIntensity=.117*gain;
    spill.emissiveIntensity=.017*gain;
    for(const lamp of lights)lamp.intensity=31.4*gain;
  };
}

// Six polished saddles fan out under the foot. The high part of each
// curve is just below the lip, clear of fingers when the lamp is lifted.
export function lampSeat({lamp,peg}){
  const seat=put(lamp.parent,new T.Group(),peg);
  seat.name='Lamp socket on the landing';
  const band=bronze({scale:.123,silt:.032,wear:1.21,metalness:.76,roughness:.42});
  const stem=bronze({scale:.18,silt:.10,wear:1.06,roughness:.63});
  const feet=[],curls=[];
  for(let i=0;i<12;i++){
    const a=tau*(i+.5)/12;
    curls.push(pose([0,0,0],[0,a,0]));
    if(i%2===0)feet.push(pose([0,0,0],[0,a,0]));
  }
  // A raised bearing supports the base of the lamp above the sediment.
  hoop(seat,band,{at:[0,-.025,0],radius:.061,gauge:.008,segments:48}).rotation.x=Math.PI/2;
  scatter(seat,rib([[0,-.024,.052],[.019,-.023,.083],[.021,-.014,.135],
    [0,-.021,.177]],.0052),band,feet);
  scatter(seat,rib([[0,-.1,.124],[.027,-.133,.165],[.041,-.126,.23],
    [.019,-.07,.264],[0,-.019,.29],[0,.013,.256]],.009),stem,curls);
  scatter(seat,rib([[0,-.076,.271],[.026,-.05,.284],
    [.019,-.011,.284],[0,.009,.262]],.0039),band,curls);
}

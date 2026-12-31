// Pressure fairings, fitted to a single one of the twelve glass bays.
// Distances are metres. Coordinates around a rib are fractions of a bay.
// The painted shoulders take the axial load. Windows remain between them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const brass = [.89,.48,.13,.88,.24,0], copper = [.47,.18,.044,.78,.36,0];
const deep = [.012,.031,.052,.63,.36,0], jade = [.013,.18,.195,.53,.28,0];
const pearl = [.65,.67,.51,.36,.29,0], turquoise = [.032,.66,.77,.24,.24,.49];
const amber = [1,.45,.083,.18,.29,.77];

export const crownHeight = 33.81;

export function pressureCase(wall) {
  const points = [], shade = [], surface = [], index = [];
  function radius(y) {
    const i = wall.findIndex(([height])=>height>=y);
    const [low,r] = wall[i-1], [high,s] = wall[i];
    return r+(s-r)*(y-low)/(high-low);
  }
  // Lay a rolled sheet over the curved wall. Both its edges turn under
  // the enamel. The turns and the gaps stay dark against the backlight.
  function sheet(finish, rows, columns, sample) {
    const first = points.length/3, stride = columns+1;
    for (let i=0;i<=rows;i++) for (let j=0;j<=columns;j++) {
      const [u,y,lift,open=1] = sample(i/rows,2*j/columns-1);
      const a = u*Math.PI/6, r = radius(y)+lift;
      points.push(r*Math.cos(a),y,r*Math.sin(a));
      shade.push(finish[0],finish[1],finish[2],1);
      surface.push(open,finish[3],finish[4],finish[5]);
      if (i<rows && j<columns) {
        const k = first+stride*i+j;
        index.push(k,k+stride,k+1,k+1,k+stride,k+stride+1);
      }
    }
  }

  // Curved pressure tiles with a split raised keel. The narrow lights sit
  // inside the metal border, leaving the old bronze limbs visible between bays.
  function leaf(low, high, waist, rise, finish, enamel) {
    function shape(t,v) {
      const span = Math.sin(Math.PI*t), width = waist*(.21+.79*span**.64);
      const shoulder = .14+.86*span**.44;
      const y = low+(high-low)*t;
      const h = rise*shoulder*(1.-.45*v*v+.16*Math.cos(2.*Math.PI*v));
      return [.5+width*v,y,.088+h,.55+.45*shoulder];
    }
    // An armoured flange at each end ties the keel into the two
    // neighbouring pressure rings, with a curved return around the glass.
    for (const end of [0,1]) {
      sheet(deep,8,20,(f,v)=>{
        const t = end ? 1.-f : f;
        const h = .14+.04*Math.cos(v*Math.PI*2.);
        const overlap = end && high>44 ? .28 : .49+.42*v*v;
        return [.5+v*(.48-.37*t), (end ? high : low)+(end ? -1 : 1)*(1.46*t-overlap),h*(1.-.38*t)];
      });
    }
    sheet(finish,32,20,shape);
    for (const side of [-1,1]) {
      function inset(metal,low,high,v,width,offset) {
        sheet(metal,24,4,(f,w)=>{
          const [u,y,h] = shape(low+(high-low)*f,side*v+w*width);
          return [u,y,h+offset*(1.-1.36*w*w),1.-.44*w*w];
        });
      }
      inset(brass,.012,.988,.965,.048,.046);
      inset(deep,.079,.902,.45,.181,.033);
      inset(enamel,.112,.861,.45,.073,.055);
    }
    // Three short locks pinch the middle seam.
    for (const t of [.21,.31,.79]) {
      sheet(copper,4,12,(f,v)=>{
        const [u,y,h] = shape(t+(f-.5)*.16/(high-low),.64*v);
        return [u,y,h+.078-.1*(2*f-1)**2];
      });
    }
  }

  // A dark gasket between two rounded lips. A row of inset lamps, with a
  // little gold between each pair, marks the pressure seal above the crew.
  function collar(y, width, lift, lamp) {
    sheet(deep,8,28,(t,v)=>[v*.5,y+width*(2*t-1),lift*(1.-.77*(2*t-1)**4)]);
    for (const side of [-1,1]) {
      sheet(brass,6,28,(t,v)=>[v*.5,y+width*(side*.81+(t-.5)*.30),lift*(1.17-.54*(2*t-1)**2)]);
    }
    for (let j=0;j<5;j++) {
      const centre=.18*(j-2);
      sheet(j===2 ? copper : lamp,6,12,(t,v)=>{
        const w = 2*t-1, r = 1-.81*w*w;
        return [centre+.066*r*v,y+width*.48*w,lift*(1.11-.15*(v*v+w*w))];
      });
    }
  }

  // Long nacre petals protect the two gas tanks. Keep their luminous
  // crescents exposed in the gaps and the full crew deck clear from 4 to 18 m.
  leaf(-40.92,-31.19,.31,.36,jade,amber);
  leaf(-30.13,-24.97,.21,.24,pearl,turquoise);
  leaf(-23.5,-10.71,.26,.34,jade,amber);
  leaf(-9.96,-3.92,.17,.29,pearl,turquoise);
  collar(-38.9,.41,.41,turquoise);
  collar(-20.2,.316,.40,amber);
  collar(-2.10,.34,.31,turquoise);
  collar(18.31,.29,.26,amber);
  collar(3.71,.25,.24,amber);
  leaf(19.66,24.95,.21,.19,jade,turquoise);
  collar(26.03,.27,.24,turquoise);
  leaf(26.45,38.86,.37,.24,jade,amber);
  collar(crownHeight,.26,.28,amber);
  leaf(39.38,44.37,.33,.16,pearl,copper);

  const shape = new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shape.setAttribute('tint',new T.Float32BufferAttribute(shade,4));
  shape.setAttribute('surface',new T.Float32BufferAttribute(surface,4));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

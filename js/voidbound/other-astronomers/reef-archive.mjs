// The night watch slides each glass record into a radial slot. The next
// observations go in the next fan, along the curve of the chamber.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { patched } from './reef-surface.mjs';

const bays = [[-60,4],[60,4],[-90,2],[90,1]];
const turn = Math.PI / 180, bottom = -3, spacing = 1.28;

// Only lift the original racks and their upright plates from the baked mesh.
// The desks, instruments, lamp cages and loose glass are part of it too.
export function inShelf(x,y,z,plates=false) {
  const r = Math.hypot(x,z);
  if (r < (plates ? 5.27 : 5.49) || r > 6.46 || y < -3.72 || y > 1.9) return false;
  const bearing = Math.atan2(x,z)/turn;
  return bays.some(([angle,count]) => {
    const d = Math.abs(bearing-angle);
    const top = bottom+spacing*(count-1);
    if (d>12.48 || y>top+1.04) return false;
    if (plates) return true;
    if (d>11.56 && Math.abs(r-5.55)<.055) return true;
    const h = (y-bottom+.1+spacing)%spacing-.1;
    return y>bottom-.04 && (Math.abs(h)<.032 || Math.abs(h-.86)<.032);
  });
}

// A pressed glass leaf tapers at its grip. The brighter edge bends toward
// the reader, and remains visible when the rack is seen end-on.
function record() {
  const shape = new T.Shape();
  shape.moveTo(-.014,0);
  shape.bezierCurveTo(-.021,.39,-.134,.64,-.024,1);
  shape.bezierCurveTo(.12,.78,.044,.36,.014,0);
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{depth:.032,bevelSize:.006,bevelThickness:.006,bevelSegments:2,curveSegments:9});
}

// A double helix of brass and pale spheres, held from pole to pole. The
// large drop sits inside it, with ample room between the two windings.
const opalShape = new T.SphereGeometry(1,40,24);
function tideGlass(cradle, kit, nucleus) {
  const { wire, pearl, brass, honey, put } = kit;
  for (const side of [-1,1]) {
    const points = [];
    for (let i=0; i<=36; i++) {
      const q = i/36, r = Math.sin(Math.PI*q)**.7;
      const a = 1.2+side*.09+q*turn*413;
      const p = [side*.379*r*Math.cos(a), .14+.824*q, side*.228*r*Math.sin(a)];
      points.push(p);
      if (i%4===2) pearl(cradle,...p,.014+.02*r,i%8===2?honey:brass);
    }
    wire(cradle,points,.013);
  }
  const axis = put(cradle,opalShape,nucleus,0,.55,0);
  for (const side of [-1,1]) {
    pearl(cradle,0,.55+side*.268,0,.041,brass);
    for (let i=0;i<8;i++) {
      const rib=wire(cradle,[[0,.55+side*.29,0],[.073,.55+side*.247,.011],[.105,.55+side*.187,.032]],.007);
      rib.rotation.y=i*turn*45;
    }
  }
  axis.scale.set(.148,.27,.144);
  wire(cradle,[[0,.094,0],[0,.93,0],[0,.99,-.095]],.014,brass);
  for (let i=0;i<7;i++) {
    const t = turn*i*360/7;
    pearl(cradle,.153*Math.cos(t),.55+.029*Math.sin(t),.153*Math.sin(t),.018,honey);
  }
}

// The hollow probes are stored tip up. Each has its own grip and a
// separate luminous seed at the end of the glass capillary.
function quills(cradle, kit, seedGlass, spine) {
  const { wire, pearl, honey, brass } = kit;
  for (let i=-3; i<=3; i++) {
    const u = i/3, x = .4*u, height = .79-.211*u*u+.044*Math.sin(i*3.8);
    const z = i%2===0 ? -.054 : .091;
    const stem = [[.036*u,.05,0],[.52*x-.026,.21,z*.48],
      [.91*x-.029,.63*height,z*.92],[x,height-.104,z]];
    wire(cradle,stem,.015,spine);
    wire(cradle,stem.map(([x,y,z])=>[x,y,z+.013]),.005);
    const pod = new T.Group();
    pod.position.set(x,height-.104,z);
    pod.rotation.z = -.19-.245*u;
    cradle.add(pod);
    pearl(pod,0,0,0,.024,brass);
    pearl(pod,0,.087,0,.048,seedGlass[i%2===0?0:1]).scale.y=.092;
    for (let j=0;j<5;j++) {
      const rib = wire(pod,[[0,0,0],[.047,.06,.011],[.047,.105,.024],[0,.185,.0]],.0042);
      rib.rotation.y=j*turn*72;
    }
    pearl(pod,0,.185,0,.012,honey);
  }
}

function seed(tint) {
  return patched(new T.MeshStandardMaterial({color:tint,roughness:.22,metalness:.53}),'opal bud',{
    declare:'varying vec3 bud;\n',
    vertex:{begin_vertex:'bud=position;'},
    fragment:{emissivemap_fragment:`
      float h = bud.y+.10*sin(bud.x*6.+bud.z*2.);
      float centre = smoothstep(-.95,.64,h);
      float veins = .5+.5*cos(42.*h);
      float fade=1.-smoothstep(.05,.19,fwidth(h));
      vec3 glow=mix(diffuseColor.rgb*.7,vec3(2.,.97,.27),pow(centre,7.));
      totalEmissiveRadiance+=glow*(.36+.64*centre+.3*veins*veins*fade);`},
  });
}

function etchedGlass(tint) {
  // A luminous cut through the centre of each slate divides its two
  // tracks. Let the glancing edges catch the colour of the water.
  return patched(new T.MeshStandardMaterial({
    color:tint,roughness:.28,metalness:.52,emissive:tint,emissiveIntensity:.14,
  }),'etched fan',{
    declare:'varying vec3 slate;\n',
    vertex:{begin_vertex:'slate=position;'},
    fragment:{emissivemap_fragment:`
      float q=slate.y;
      float face=smoothstep(.18,.34,q)*(1.-smoothstep(.86,1.,q));
      float vein=abs(slate.x-.019*sin(4.8*q+.44));
      float fringe=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
      float groove=1.-smoothstep(.002,.012+fwidth(vein),vein);
      float script=pow(.5+.5*sin(98.*q-71.*vein),5.)*(1.-smoothstep(.015,.05,fwidth(q)));
      float grain=.5+.5*cos(280.*q+6.*sin(47.*slate.x+9.*q));
      float fine=pow(grain,3.)*(1.-smoothstep(.004,.019,fwidth(q)));
      diffuseColor.rgb*=(.37+.52*face)*(.79+.21*fine);
      totalEmissiveRadiance+=vec3(.018,.34,.32)*(.34*fringe+face*(.32*script+.51*groove+.15*fine));
      totalEmissiveRadiance+=vec3(.36,.16,.022)*(1.-smoothstep(.0,.031,abs(q-.791)));`},
  });
}

export function archives(shelf, kit) {
  const { wire, pearl, bell, brass, honey, put } = kit;
  const glass = record(), lamps = [];
  const palette = [0x036062,0x06456e,0x048383,0x362e7d];
  const seaGlass = palette.map(etchedGlass);
  const seeds = [0x02848f,0x513f93].map(seed);
  const spine = new T.MeshStandardMaterial({color:0x0b5469,roughness:.32,metalness:.6,emissive:0x05142d});
  // Through the surface of the opal one can see a luminous core and fine
  // whorls. The inclusions turn with the object, even in the moving shot.
  const nucleus = patched(new T.MeshStandardMaterial({
    color:0x06485b,roughness:.17,metalness:.37,
  }),'opal nucleus',{
    declare:'varying vec3 inclusion;\n',
    vertex:{begin_vertex:'inclusion=position;'},
    fragment:{emissivemap_fragment:`
      vec3 p = normalize(inclusion);
      float ring = length(p.xy+vec2(.12,-.07));
      float whorl = sin(31.*ring+3.1*sin(5.*p.x+2.5*p.z)+p.y*7.);
      float shell = .5+.5*sin(172.*ring+4.*whorl+2.7*sin(28.*p.y));
      float blue = pow(.5+.5*whorl,4.)+.18*shell*(1.-smoothstep(.01,.04,fwidth(ring)));
      float core = exp(-ring*ring*21.);
      float lip = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=vec3(.006,.39,.53)*(.066+.56*blue+.72*lip)+vec3(3.2,1.75,.46)*core;`},
  });
  const root = new T.Group();
  for (const [bearing, count] of bays) {
    const rack = new T.Group();
    rack.rotation.y = bearing*turn;
    if (Math.abs(bearing)===90) rack.position.y = -.31;
    root.add(rack);
    // A rail ends in a pair of sockets inside the shell. Use the actual
    // radius at each height so the feet never protrude through the nacre.
    for (const side of [-1,1]) {
      const rail=[];
      const socket = y => {
        const wall = 7.05-.35*((y+rack.position.y)/3.75)**2;
        const x = side*.77, z = Math.sqrt((wall-.074)**2-x*x);
        pearl(rack,x,y,z,.068,brass);
        return [x,y,z];
      };
      rail.push(socket(bottom-.39));
      for (let row=0;row<count;row++) rail.push([.81*side,bottom+row*spacing+.038,6.044]);
      rail.push(socket(bottom+(count-1)*spacing+.52));
      wire(rack,rail,.024);
    }
    for (let row=0; row<count; row++) {
      const height = bottom+row*spacing;
      const track = [-.81,-.45,0,.45,.81].map(x=>[x,height-.06+.15*x*x,6.10-.086*x*x]);
      wire(rack,track,.033);
      wire(rack,track.map(([x,y,z])=>[x,y-.047,z]),.011,honey);
      // Three scallops to a rail. The nearer set turns out toward the passage.
      for (const bay of [-1,0,1]) {
        const cradle = new T.Group();
        const near = bearing===-60 && bay===-1;
        const full = near && row>0;
        const span = near ? 1.15 : .71;
        if (!near) cradle.scale.set(.74,.83,.74);
        cradle.position.set(.81*bay,height+.095*bay*bay,5.68-.07*bay*bay);
        cradle.rotation.y = Math.PI + bay*.16 + (near ? 1.23 : .21*Math.sin(row+bay));
        rack.add(cradle);
        wire(rack,[[bay*.81,height-.06+.098*bay*bay,6.10-.056*bay*bay],[bay*.81,height-.1+.095*bay*bay,5.92],[...cradle.position]],.034);
        // The two thin ribs encircle the base of the leaves.
        for (const sign of [-1,1]) {
          const points = [[0,-.08,.01],[.19,-.01,.04],[.42,.21,.035],[.47,.48,.016],[.39,.68,-.034],[.22,.86,-.078],[0,.99,-.095]];
          wire(cradle,points.map(([x,y,z])=>[sign*x*span,y,z]),.017);
          wire(cradle,[[0,0,.04],[sign*.23*span,.16,.07],[sign*.32*span,.49,.06],[sign*.22*span,.81,.02]],.009);
        }
        pearl(cradle,0,.99,-.095,.033,brass);
        pearl(cradle,0,-.08,.01,.034,brass);
        wire(cradle,[[0,-.08,.01],[0,.04,0],[0,.116,.025]],.019);
        const slot = (row+bay+count)%3;
        if (slot===2) {
          tideGlass(cradle,kit,nucleus);
        } else if (slot===1) {
          quills(cradle,kit,seeds,spine);
        } else {
          const width = near ? 6 : 4;
          for (let i=-width; i<=width; i++) {
            if (i===2 && !near) continue;
            const u=i/width, a=-.62*u*span;
            const len=.84-.226*u*u+.042*Math.cos(i*2+row)+(i===-2 ? .09 : 0);
            const leaf = new T.Group();
            leaf.rotation.z=a;
            leaf.position.set(.066*u,.06,.036-.11*u*u);
            leaf.scale.set(span*.88,len,1);
            cradle.add(leaf);
            put(leaf,glass,seaGlass[(i+width+row)%seaGlass.length]);
            wire(leaf,[[0,0,.046],[-.025,.38,.046],[-.055,.75,.046],[-.024,.998,.046]],.007,brass);
            if (i%2===0) {
              pearl(leaf,-.037,.87,.044,.022,brass);
              pearl(leaf,-.037,.87,.061,.011,honey);
            }
          }
        }
        if (full) {
          bell(cradle,0,.103,.115,.60);
          cradle.updateWorldMatrix(true,false);
          const at = new T.Vector3(0,.103,.115).applyMatrix4(cradle.matrixWorld);
          lamps.push({at:at.toArray(),size:.94,strength:1.43});
        } else {
          pearl(cradle,0,.075,.08,.079,brass);
          pearl(cradle,0,.076,.143,.032,honey);
        }
      }
    }
  }
  shelf.add(root);
  return lamps;
}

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

// The raised rim, liner and bearing all share an axis. Local +z faces the
// reader, +y runs from the lamp to the crown of the setting.
const middle = .455, rise = 1.06, radius = .50;
const foot = middle-radius*rise, crown = middle+radius*rise;
const pinDepth = -.045;

// Profiles are given as [radius, depth] from the front of the setting.
function turned(profile, segments = 96) {
  const points = profile.map(([r,z]) => new T.Vector2(r,z));
  return new T.LatheGeometry(points,segments).rotateX(Math.PI/2);
}

function setting(kit) {
  const { put, pearl, brass, wire } = kit;
  const frame = new T.Group();
  const rim = turned([
    [.464,-.097],[.496,-.097],[.507,-.076],[.507,-.016],
    [.499,-.007],[.47,-.007],[.456,-.021],[.456,-.079],[.464,-.097],
  ]);
  put(frame,rim,brass,0,middle).scale.y=rise;
  // Both lips close on themselves. A single continuous surface replaces
  // the two short free-ended wires that cut across the instruments.
  for (const [r,tube,depth] of [[radius,.011,-.008],[.461,.007,-.012]]) {
    put(frame,new T.TorusGeometry(r,tube,8,96),brass,0,middle,depth).scale.y=rise;
  }
  const back = turned([
    [0,-.293],[.12,-.286],[.24,-.253],[.36,-.194],[.466,-.108],
    [.47,-.082],[.448,-.09],[.36,-.163],[.24,-.224],[.12,-.258],[0,-.267],
  ]);
  const blueSteel = new T.MeshStandardMaterial({
    color:0x0a3949,metalness:.52,roughness:.34,emissive:0x010914,
  });
  put(frame,back,blueSteel,0,middle).scale.y=rise;
  for (const y of [foot,crown]) pearl(frame,0,y,pinDepth,.054,brass);
  wire(frame,[[0,foot,pinDepth],[0,.12,pinDepth]],.023);
  return frame;
}

// Each object has one socket behind the lamp, deep enough to receive the
// individual glass roots. The reading lamp stands on its own forward arm.
function lampFoot(frame, kit, lit) {
  const { brass, honey, pearl, wire, put, bell } = kit;
  const mount = turned([
    [0,-.029],[.089,-.029],[.103,-.017],[.103,.016],[.096,.026],[0,.026],
  ],40);
  put(frame,mount,brass,0,.095,pinDepth);
  if (!lit) {
    pearl(frame,0,.095,-.013,.064,brass);
    pearl(frame,0,.095,.041,.032,honey);
    return;
  }
  const lamp = new T.Vector3(0,.097,.137);
  wire(frame,[[0,foot,pinDepth],[0,foot,.073],[0,-.057,lamp.z],[0,-.014,lamp.z]],.018);
  bell(frame,lamp.x,lamp.y,lamp.z,.60);
  return lamp;
}

// A single blade occupies a narrow angular sector. The mould and its inlay
// start inside the socket and scale together along each spoke.
function record() {
  const shape = new T.Shape();
  shape.moveTo(-.004,.106);
  shape.lineTo(-.04,.773);
  shape.quadraticCurveTo(-.049,.883,0,.995);
  shape.quadraticCurveTo(.049,.883,.04,.773);
  shape.lineTo(.004,.106);
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{
    depth:.012,bevelSize:.0014,bevelThickness:.0014,bevelSegments:2,curveSegments:8,
  });
}

function glassFan(frame, kit, glass, palette) {
  const { brass, honey, put, pearl, wire } = kit;
  const rootY = .061, reach = .401;
  for (let i=-6;i<=6;i++) {
    // Measure back from the same inset ellipse for every blade. In
    // particular, the two outside tips have the same clearance as the top.
    const a = i*15*turn;
    const x = reach*Math.sin(a), y = middle+reach*rise*Math.cos(a)-rootY;
    const length = Math.hypot(x,y);
    const leaf = new T.Group();
    leaf.position.set(0,rootY,pinDepth-.006);
    leaf.rotation.z=-Math.atan2(x,y);
    leaf.scale.set(length,length,1);
    frame.add(leaf);
    put(leaf,glass,palette[Math.abs(i)%palette.length]);
    wire(leaf,[[0,.115,.012],[0,.831,.012]],.0057);
    pearl(leaf,0,.831,.012,.018,brass);
    pearl(leaf,0,.831,.028,.008,honey);
  }
}

const opalShape = new T.SphereGeometry(1,40,28);

// Opposite strands share both bearings, with every pearl seated on a
// strand. The opal has its own pair of fitted caps on the spindle.
function tideGlass(frame, kit, nucleus) {
  const { wire, pearl, brass, honey, put } = kit;
  const centre = .525, half = .331, width = .137, height = .231;
  const depth = -.019;
  put(frame,opalShape,nucleus,0,centre,depth).scale.set(width,height,width);
  for (const side of [-1,1]) {
    const points = [];
    for (let i=0;i<=40;i++) {
      const a = Math.PI*i/40, twist = 1.64*Math.cos(a);
      const p = [side*.318*Math.sin(a)*Math.cos(twist),
        centre-half*Math.cos(a),depth+side*.155*Math.sin(a)*Math.sin(twist)];
      points.push(p);
      if (i%5===0 && i>0 && i<40) {
        const lit = i%10===0;
        pearl(frame,...p,lit ? .019 : .023,lit ? honey : brass);
      }
    }
    wire(frame,points,.011);
    const pivotY = centre+side*half;
    const mountY = side<0 ? .111 : crown;
    wire(frame,[[0,centre+side*height,depth],[0,pivotY,depth],[0,mountY,pinDepth]],.015);
    pearl(frame,0,pivotY,depth,.032,brass);
    pearl(frame,0,centre+side*height,depth,.039,brass);
    const edge = 35*turn, grip = width+.004;
    const rim = new T.TorusGeometry(grip*Math.sin(edge),.006,6,36);
    put(frame,rim,brass,0,centre+side*(height+.004)*Math.cos(edge),depth).rotation.x=Math.PI/2;
    for (let j=0;j<8;j++) {
      const a=j*45*turn;
      const arc = Array.from({length:6},(_,k) => {
        const v = edge*k/5, r=grip*Math.sin(v);
        return [r*Math.cos(a),centre+side*(height+.004)*Math.cos(v),depth+r*Math.sin(a)];
      });
      wire(frame,arc,.0054);
    }
  }
}

// Each cage follows the same ellipsoid as its seed. The metal stays clear
// of the glass until it meets the ferrules at the two poles.
function probeHead(kit, material) {
  const { wire, pearl, honey, brass } = kit;
  const pod = new T.Group();
  pearl(pod,0,0,0,.021,brass);
  pearl(pod,0,.083,0,.038,material).scale.y=.076;
  for (let j=0;j<5;j++) {
    const arc = Array.from({length:11},(_,k) => {
      const a = k*Math.PI/10;
      return [.044*Math.sin(a),.083*(1-Math.cos(a)),0];
    });
    wire(pod,arc,.0036).rotation.y=j*72*turn;
  }
  pearl(pod,0,.166,0,.012,honey);
  return pod;
}

function quills(frame, kit, heads, spine) {
  const { wire, pearl, brass } = kit;
  // The stem finishes on the probe axis. All seven tips trace one arc
  // inside the rim, with separate sockets at the base.
  const roots=[];
  for (let i=-3;i<=3;i++) {
    const a = i*26*turn, tilt = a/2;
    const x = Math.sin(a)*.388, y = middle+Math.cos(a)*.388*rise;
    const start = new T.Vector3(.136*Math.sin(tilt),.066+.136*Math.cos(tilt),pinDepth);
    const axis = new T.Vector3(Math.sin(tilt),Math.cos(tilt),0);
    const end = new T.Vector3(x,y,-.023).addScaledVector(axis,-.166);
    const curve = new T.CubicBezierCurve3(start,start.clone().addScaledVector(axis,.093),
      end.clone().addScaledVector(axis,-.102),end);
    const path = curve.getPoints(8).map(p=>p.toArray());
    wire(frame,path,.0105,spine);
    wire(frame,path.map(([x,y,z])=>[x,y,z+.009]),.0037);
    roots.push(start.toArray());
    pearl(frame,...start,.014,brass);
    const pod = heads[Math.abs(i)%2].clone();
    pod.position.copy(end);
    pod.rotation.z=-tilt;
    frame.add(pod);
  }
  wire(frame,roots,.012);
  wire(frame,[[0,.15,pinDepth],[0,.202,pinDepth]],.018);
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
      float vein=abs(slate.x);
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

// The smaller bays stay on the back wall throughout both visits. Give
// them fewer segments at construction time so detail never switches in shot.
function wallSettings(trays) {
  const shared = new Map();
  function smaller(g) {
    const p = g.parameters;
    switch (g.type) {
      case 'SphereGeometry': return g===opalShape ? new T.SphereGeometry(1,24,14) : new T.SphereGeometry(1,10,6);
      case 'LatheGeometry': return new T.LatheGeometry(p.points,48).rotateX(Math.PI/2);
      case 'TorusGeometry': return new T.TorusGeometry(p.radius,p.tube,6,Math.min(48,p.tubularSegments));
      case 'TubeGeometry': return new T.TubeGeometry(p.path,Math.ceil(p.tubularSegments/2),p.radius,5);
      default: return g;
    }
  }
  return trays.map(tray => {
    const copy = tray.clone();
    copy.traverse(part => {
      if (!part.isMesh) return;
      const g = part.geometry;
      if (!shared.has(g)) shared.set(g,smaller(g));
      part.geometry = shared.get(g);
    });
    return copy;
  });
}

// The side rails and the crossbars must meet behind the deepest point
// of the turned settings, including the inward bend at the wall sockets.
function railPoint(row, x) {
  return [x,bottom+row*spacing-.06+.15*x*x,6.30-.086*x*x];
}

export function archives(shelf, kit) {
  const { wire, pearl, brass, honey } = kit;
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
  // Reuse each setting and its contents. The batch assembler shares
  // geometry between all the copies, including the curved filigree.
  const ring = setting(kit), heads = seeds.map(material=>probeHead(kit,material));
  const trays = [ring.clone(),ring.clone(),ring.clone()];
  const lit = new T.Group(), unlit = new T.Group();
  const bulb = lampFoot(lit,kit,true);
  lampFoot(unlit,kit,false);
  glassFan(trays[0],kit,glass,seaGlass);
  quills(trays[1],kit,heads,spine);
  tideGlass(trays[2],kit,nucleus);
  const wall = wallSettings(trays);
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
        const shell = 7.05-.35*((y+rack.position.y)/3.75)**2;
        const x = side*.77, z = Math.sqrt((shell-.074)**2-x*x);
        pearl(rack,x,y,z,.068,brass);
        return [x,y,z];
      };
      rail.push(socket(bottom-.39));
      for (let row=0;row<count;row++) rail.push(railPoint(row,.81*side));
      rail.push(socket(bottom+(count-1)*spacing+.52));
      wire(rack,rail,.024);
    }
    for (let row=0; row<count; row++) {
      const height = bottom+row*spacing;
      const track = [-.81,-.45,0,.45,.81].map(x=>railPoint(row,x));
      wire(rack,track,.033);
      wire(rack,track.map(([x,y,z])=>[x,y-.036,z]),.011,honey);
      // Three scallops to a rail. The nearer set turns out toward the passage.
      for (const bay of [-1,0,1]) {
        const near = bearing===-60 && bay===-1;
        const cradle = (near ? trays : wall)[(row+bay+count)%3].clone();
        if (!near) cradle.scale.setScalar(.66);
        cradle.position.set(.81*bay,height+.095*bay*bay,5.68-.07*bay*bay);
        cradle.rotation.y = Math.PI + bay*.16 + (near ? 1.23 : .21*Math.sin(row+bay));
        rack.add(cradle);
        const reading = near && row>0;
        cradle.add((reading ? lit : unlit).clone());
        cradle.updateWorldMatrix(true,false);
        // The bracket must meet the bottom bearing, even on a turned tray.
        const pivot = new T.Vector3(0,foot,pinDepth).applyMatrix4(cradle.matrix);
        const [x,y,z] = track[2+2*bay];
        wire(rack,[[x,y,z],[x,y-.096,z-.19],pivot.toArray()],.028);
        if (reading) {
          const at = bulb.clone().applyMatrix4(cradle.matrixWorld).toArray();
          lamps.push({at,size:.94,strength:1.43});
        }
      }
    }
  }
  shelf.add(root);
  return lamps;
}

// One petal of the polar observatory. Read the actual ends of the glass
// from deep-ice.bin. The control mesh and the recording both keep these
// coordinates, including the ends inside the six pairs of brass ferrules.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';

const count=36, tension=.154, coreRatio=.30;
const stations=[6,11,17,23,30,35];
const gold=[.93,.69,.32], copper=[.78,.47,.17], patina=[.18,.38,.40], silver=[.59,.83,.86];
const range=(steps,at)=>Array.from({length:steps+1},(_,i)=>at(i/steps,i));

function measure({attributes:{position,surface}}) {
  const mean=()=>({p:new T.Vector3(),n:0});
  const strings=Array.from({length:count},()=>[mean(),mean(),mean()]);
  const ends=[[mean(),mean()],[mean(),mean()]];
  for (let i=0;i<position.count;i++) {
    const number=Math.round(surface.getY(i)*(count+1));
    const u=surface.getX(i), end=u===0?0:u===1?1:-1;
    if (end<0 && (!number || Math.abs(u-.5)>.003)) continue;
    const marker=number ? strings[number-1][end<0?1:2*end] : ends[position.getZ(i)<0?0:1][end];
    marker.p.x+=position.getX(i); marker.p.y+=position.getY(i); marker.p.z+=position.getZ(i);
    marker.n++;
  }
  const centre=({p,n})=>p.divideScalar(n);
  return {strings:strings.map(row=>row.map(centre)), ends:ends.map(row=>row.map(centre))};
}

// Move a ring along the centreline, transporting its frame through the
// bends. Shared corners give the glass an unbroken normal at its seam.
function tubes(glass) {
  const position=[], normal=[], tint=[], surface=[], index=[], section=[], axis=[];
  function sweep(nodes,sides) {
    const across=new T.Vector3(0,1,0);
    const ahead=new T.Vector3(), up=new T.Vector3();
    const side=Math.sign(nodes[Math.floor(nodes.length/2)][0].z);
    let metres=0;
    nodes.forEach(([p,r,finish],i)=>{
      const first=position.length/3;
      const next=nodes[Math.min(nodes.length-1,i+1)], previous=nodes[Math.max(0,i-1)];
      const before=p.distanceTo(previous[0]), after=p.distanceTo(next[0]);
      metres+=before;
      // A recessed shoulder holds salt and oxide. The edge on either
      // side is worn down to brighter metal. Use the profile in metres.
      const recess=glass || !before || !after ? 0 :
        T.MathUtils.clamp((next[1]-r)/after-(r-previous[1])/before,-1,1);
      const pocket=Math.max(0,recess);
      const roughness=finish===patina ? .46 : finish===gold ? .23 : .31;
      ahead.subVectors(next[0],previous[0]);
      const slope=(next[1]-previous[1])/ahead.length(), scale=1/Math.sqrt(1+slope*slope);
      ahead.normalize();
      if (Math.abs(across.dot(ahead))>.98) across.set(0,0,1);
      up.crossVectors(ahead,across).normalize();
      across.crossVectors(up,ahead);
      for (let k=0;k<sides;k++) {
        const a=2*Math.PI*k/sides, c=Math.cos(a), s=Math.sin(a);
        const x=c*across.x+s*up.x, y=c*across.y+s*up.y, z=c*across.z+s*up.z;
        position.push(p.x+r*x,p.y+r*y,p.z+r*z);
        normal.push(scale*(x-slope*ahead.x),scale*(y-slope*ahead.y),scale*(z-slope*ahead.z));
        if (glass) {
          surface.push(i/(nodes.length-1),finish,c,s);
          section.push(metres,r,side);
          axis.push(ahead.x,ahead.y,ahead.z);
        } else {
          tint.push(finish[0],finish[1],finish[2],1);
          surface.push((finish===patina ? .56 : .96)-.32*pocket,.05+.63*pocket,.96,roughness+.07*recess);
        }
        if (!i) continue;
        const b=first+k, next=first+(k+1)%sides;
        index.push(b-sides,next-sides,b,b,next-sides,next);
      }
    });
  }
  function turn(origin,axis,profile,sides) {
    sweep(profile.map(([along,r,finish])=>[origin.clone().addScaledVector(axis,along),r,finish]),sides);
  }
  function geometry() {
    const result=new T.BufferGeometry();
    result.setAttribute('position',new T.Float32BufferAttribute(position,3));
    result.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    result.setAttribute('surface',new T.Float32BufferAttribute(surface,4));
    if (glass) {
      result.setAttribute('section',new T.Float32BufferAttribute(section,3));
      result.setAttribute('spine',new T.Float32BufferAttribute(axis,3));
    } else result.setAttribute('tint',new T.Float32BufferAttribute(tint,4));
    result.setIndex(index);
    return result;
  }
  return {sweep,turn,geometry};
}

// A stepped collar bears on the rail. A smaller socket passes the pull of
// the string into that collar, along the tangent of the stretched glass.
function anchor(metal,p,axis,toward,r,heavy) {
  const sides=opticsSize(8,16);
  if (!heavy) {
    metal.turn(p,axis,[
      [-.032,.91*r,copper],[-.024,1.16*r,gold],[-.016,1.21*r,gold],
      [-.011,1.12*r,patina],[.011,1.12*r,patina],[.016,1.21*r,gold],[.024,1.16*r,gold],[.032,.91*r,copper],
    ],sides);
  }
  // Every sixth crimp has a double lip already cast into the cradle.
  const seat=heavy?r+.015:1.1*r;
  metal.turn(p,toward,[
    [seat-.020,.026,patina],[seat,.031,gold],[seat+.013,.028,copper],
    [seat+.021,.020,gold],[seat+.033,.018,silver],[seat+.038,.009,copper],
  ],opticsSize(6,12));
}

function stringBetween([left,middle,right],number,glass) {
  const midpoint=left.clone().lerp(right,.5), span=left.distanceTo(right);
  // Use the sculpted direction of the bow, but tension each string in
  // proportion to its span. The short strings near each tip stay taut.
  const bow=middle.clone().sub(midpoint).setLength(tension*span+.011);
  const line=t=>left.clone().lerp(right,t).addScaledVector(bow,4*t*(1-t));
  glass.sweep(range(opticsSize(12,42),t=>[line(t),.0118,number+1]),opticsSize(6,12));
  return [line(.012).sub(left).normalize(),line(.988).sub(right).normalize()];
}

async function rail(samples,towards,metal,glass,rest) {
  const path=new T.CatmullRomCurve3(samples);
  const stops=opticsSize(2,5)*(samples.length-1);
  const gauge=t=>.066*(1-.45*(.08+.875*t));
  // The thin heart of the rail stays visible against bright ice, even
  // where the outer glass is almost perfectly clear.
  glass.sweep(range(stops,t=>[path.getPoint(t),gauge(t),0]),opticsSize(12,24));
  await rest();
  metal.sweep(range(stops,t=>[path.getPoint(t),coreRatio*gauge(t),copper]),opticsSize(6,12));
  for (let i=0;i<count;i++) {
    if (i%8===0) await rest();
    const t=(i+1)/(samples.length-1);
    anchor(metal,samples[i+1],path.getTangent(t),towards[i],gauge(t),i%6===3);
  }
  for (const end of [0,1]) {
    const size=gauge(end);
    metal.turn(path.getPoint(end),path.getTangent(end),[
      [-.084,.84*size,patina],[-.067,1.28*size,gold],[-.048,1.3*size,gold],
      [-.038,1.18*size,patina],[.038,1.18*size,patina],[.048,1.3*size,gold],[.067,1.28*size,gold],[.084,.84*size,patina],
    ],opticsSize(10,20));
  }
}

// The old tips are isolated components beyond the open span, separated
// from the rest of the casting by over three metres. Keep the casting and
// replace just those components with a fitting that starts at the glass.
function casting(flower) {
  const root=new T.BufferGeometry(), index=[];
  for (const [name,a] of Object.entries(flower.attributes)) root.setAttribute(name,a);
  const {position}=flower.attributes, corners=flower.index.array;
  for (let i=0;i<corners.length;i+=3) {
    if (position.getX(corners[i])<4) index.push(corners[i],corners[i+1],corners[i+2]);
  }
  root.setIndex(index);
  return root;
}

function tip(ends,metal) {
  const point=new T.Vector3(6.88,-9.68,0), pin=new T.Vector3(.44,-.36,0).normalize();
  const around=opticsSize(10,18);
  ends.forEach(([,start],i)=>{
    const bend=new T.CatmullRomCurve3([start,new T.Vector3(6.74,-9.51,i ? .085 : -.085),point]);
    const steps=opticsSize(9,18);
    metal.sweep(range(steps,t=>[bend.getPoint(t),.046+.014*Math.cos(4*t)**2,patina]),around);
    for (const side of [-1,1]) metal.sweep(range(steps,t=>{
      const off=new T.Vector3(.021,.024,(i?1:-1)*side*.041);
      return [bend.getPoint(t).addScaledVector(off,Math.sin(Math.PI*t)),.009,gold];
    }),opticsSize(5,9));
  });
  metal.turn(point,pin,[
    [-.055,.053,copper],[-.035,.079,gold],[.012,.082,gold],[.020,.070,patina],[.054,.060,patina],
    [.064,.070,gold],[.076,.067,gold],[.088,.046,copper],[.18,.045,silver],[.29,.055,patina],
    [.42,.032,patina],[.51,.020,gold],[.56,.001,copper],
  ],around);
  const up=new T.Vector3(-pin.y,pin.x,0);
  for (const side of [-1,1]) metal.sweep(range(opticsSize(9,24),t=>{
    const p=point.clone().addScaledVector(pin,.047+.452*t);
    const a=1.87*Math.PI*t, r=.063-.039*t*t;
    p.z+=side*r*Math.sin(a);
    return [p.addScaledVector(up,side*r*Math.cos(a)),.009,gold];
  }),opticsSize(5,9));
}

// A pair of raised wires climbs each suspension rod and disappears
// under four stepped brass collars. One assembly serves all six rods.
function stays(metal) {
  const posts=[[.532,-3.35],[.80,-3.9],[1.23,-4.8],[1.55,-5.6],[1.79,-6.41],[1.97,-7.33]];
  const path=new T.CatmullRomCurve3(posts.map(([x,y])=>new T.Vector3(x,y,0)));
  const fork=(posts.length-2)/(posts.length-1);
  const around=opticsSize(8,16), n=opticsSize(24,60);
  const radius=t=>.027+.023*Math.abs(2*t-1)**3;
  metal.sweep(range(n,t=>[path.getPoint(t),radius(t),patina]),around);
  for (const hand of [-1,1]) metal.sweep(range(n,progress=>{
    const t=fork*progress, p=path.getPoint(t), way=path.getTangent(t), r=hand*radius(t);
    const a=progress*3*Math.PI;
    p.x-=way.y*r*Math.cos(a);
    p.y+=way.x*r*Math.cos(a);
    p.z=r*Math.sin(a);
    return [p,.007,gold];
  }),opticsSize(5,9));
  for (const t of [.012,.09,.32,.62,fork]) {
    const r=radius(t);
    metal.turn(path.getPoint(t),path.getTangent(t),[
      [-.074,r,copper],[-.05,r+.018,gold],[-.038,r+.018,gold],[-.030,r+.010,patina],
      [.030,r+.010,patina],[.038,r+.018,gold],[.05,r+.018,gold],[.074,r,copper],
    ],around);
  }
}

function pendants(metal) {
  for (const [h,length,radius] of [[-3.34,.98,.205],[-9.425,.78,.114]]) {
    metal.sweep(range(opticsSize(12,28),t=>{
      const a=.63*t, r=.002+.018*Math.sin(Math.PI*t)+radius*(1-t)**1.54;
      return [new T.Vector3(r*Math.cos(a),h-length*t,r*Math.sin(a)),.002+.013*(1-t),gold];
    }),opticsSize(6,9));
  }
}

// The sockets are turned about the actual lamp axes of polar_cradle.py.
// Each large one also anchors a stay. The smaller ones sit in the seal.
function sockets(metal,level) {
  const stem=new T.Vector3(1.985,level+.24,0);
  metal.turn(stem,new T.Vector3(0,1,0),[
    [-.038,.095,copper],[-.016,.121,gold],[.033,.121,gold],[.045,.111,patina],
    [.099,.097,patina],[.107,.103,gold],[.126,.094,gold],[.157,.040,copper],
  ],opticsSize(12,28));
  // A hoop clasp overlaps the meeting edges of the two adjoining castings.
  const side=Math.PI/6, centre=new T.Vector3(1.99*Math.cos(side),level+.24,1.99*Math.sin(side));
  metal.turn(centre,new T.Vector3(-Math.sin(side),0,Math.cos(side)),[
    [-.026,.069,copper],[-.020,.081,gold],[-.012,.084,gold],
    [-.006,.079,patina],[.006,.079,patina],[.012,.084,gold],[.020,.081,gold],[.026,.069,copper],
  ],opticsSize(12,28));
  for (let k=-2;k<=3;k++) {
    const a=k*Math.PI/18, r=k ? .036 : .10;
    const axis=new T.Vector3(Math.cos(a),0,Math.sin(a));
    const p=axis.clone().multiplyScalar(2.034);
    p.y=level+.111;
    metal.turn(p,axis,[
      [-.43*r,1.03*r,copper],[-.34*r,1.22*r,gold],[-.04*r,1.18*r,gold],
      [.01*r,1.10*r,copper],[.025*r,.84*r,patina],[.12*r,.71*r,gold],[.16*r,.54*r,gold],
    ],k?opticsSize(8,16):opticsSize(16,32));
  }
  // The gilt lip continues down the centre of the blue panel.
  metal.sweep(range(opticsSize(10,22),t=>{
    const a=.50*t;
    return [new T.Vector3(1.99*Math.cos(a),level+.025-1.94*Math.sin(a),0),.004+.022*(1-t),gold];
  }),opticsSize(6,12));
}

export async function harpShapes(template,flower,level,rest) {
  const {strings,ends}=measure(template);
  const glass=tubes(true), metal=tubes(false);
  const tangents=[];
  for (const [i,points] of strings.entries()) {
    if (i%8===0) await rest();
    tangents.push(stringBetween(points,i,glass));
  }
  for (const [side,[base,tip]] of ends.entries()) {
    await rest();
    const samples=[base,...strings.map(points=>points[side*2]),tip];
    await rail(samples,tangents.map(pair=>pair[side]),metal,glass,rest);
  }
  await rest();
  tip(ends,metal);
  stays(metal);
  pendants(metal);
  sockets(metal,level);
  await rest();
  const bands=stations.map(i=>{
    const [p]=strings[i];
    return new T.Vector4(Math.hypot(p.x,p.z),p.y,Math.abs(Math.atan2(p.z,p.x)),i);
  });
  const fibres=glass.geometry();
  await rest();
  const fittings=metal.geometry();
  await rest();
  return {glass:fibres,fittings,casting:casting(flower),bands};
}

// On the thick arches the trailing streaks inside the molten glass follow
// the transported frame of each bend. Two overlapping projections avoid a
// visible join on the back and keep the texture anchored to its own rail.
export const railGlaze=/* glsl */`
  uniform sampler2D iceMap;
  void glazeRail(vec3 incident, vec3 m, vec3 ray, float front, float back, float fibre, inout vec3 colour, out float alpha) {
    vec2 seam=normalize(on.zw)*gauge.y;
    vec2 origin=vec2(.341,.173)*floor(petal+.5)+vec2(.439,.261)*gauge.z;
    vec2 ribbon=vec2(gauge.x*.61,dot(seam,vec2(2.91,-1.65)))+origin;
    vec2 second=vec2(gauge.x*1.36,dot(seam,vec2(2.17,4.21)))+.73*origin;
    vec3 drift=texture2D(iceMap,ribbon).rgb;
    vec3 chip=texture2D(iceMap,second).rgb;
    float along=on.x*${(count+1).toFixed(1)};
    float shoulder=abs(fract(along+.5)-.5);
    float seal=1.-smoothstep(.057,.19+fwidth(along),shoulder);
    float bloom=smoothstep(.41,.77,.62*drift.b+.38*chip.b+.22*seal);
    float veil=.5+.5*cos(4.7*gauge.x+3.2*drift.b+petal);
    // Refract through the actual cross-section. The copper conductor
    // intercepts rays within 30 percent of its radius, as in rail().
    vec3 axis=normalize(tangentAlong);
    vec3 transmitted=refract(incident,m,1.333/1.57);
    vec3 through=normalize(transmitted-axis*dot(axis,transmitted));
    float offset=dot(through,cross(m,axis));
    float footprint=fwidth(offset);
    float coreDistance=abs(offset)-${coreRatio};
    float copper=1.-smoothstep(-.04,.03+.32*footprint,coreDistance);
    vec3 farWall=normalize(reflect(m,through));
    vec3 echo=reflect(transmitted,farWall);
    // Light refracted at the far wall is dimmer, shifted toward cobalt
    // and separated from the sharper, ice-white outside reflection.
    vec2 roof=at.xz-ray.xz*at.y/max(.16,ray.y);
    float ceiling=texture2D(iceMap,roof*.092).b;
    float high=smoothstep(.23,.79,ray.y);
    float halo=coreDistance-.04;
    float width=.054+.47*footprint;
    float edge=exp(-halo*halo/(width*width))*(.054/width);
    vec3 body=mix(vec3(.009,.041,.13),vec3(.015,.24,.31),.72*drift.b+.28*veil);
    colour*=mix(vec3(.66,.81,.93),vec3(.93,1.04,1.),bloom)*(.84+.35*chip.b);
    colour*=mix(1.,.28+1.41*ceiling,high);
    colour+=body*(.19+.31*front)+polarSky(echo)*(.043+.092*bloom)*(1.-copper);
    colour+=vec3(.33,.62,.70)*bloom*(.11+.36*chip.b);
    colour+=vec3(.066,.35,.51)*edge;
    colour+=polarGold*(.012+.49*fibre+.19*copper*(.33+veil))*(.54+.46*front)*(1.-.51*bloom);
    colour+=vec3(.06,.17,.21)*pow(front,3.)*(.27+.1*sin(on.x*9.-seconds*.7+petal));
    colour*=1.-.24*seal;
    alpha=.33+.47*back+.12*bloom+.058*seal+.072*copper*front;
  }`;

// In the curved sapphire the rails are only a few pixels wide. Intersect
// the reflected ray with a sequence of cones fitted to the real arches,
// then recover the width of the petal and which string crosses the ray.
export const reflectedHarp=/* glsl */`
  uniform vec4 harpBands[${stations.length}];
  vec3 reflectedHarp(vec3 p,vec3 d) {
    float t=0., pitch=1.;
    vec4 hit=vec4(1.,0.,1.,0.);
    for (int i=0;i<${stations.length-1};i++) {
      vec4 a=harpBands[i], span=harpBands[i+1]-a;
      float slope=span.x/span.y, r=a.x+slope*(p.y-a.y), delta=slope*d.y;
      float A=dot(d.xz,d.xz)-delta*delta;
      float B=dot(p.xz,d.xz)-r*delta;
      float C=dot(p.xz,p.xz)-r*r;
      float distanceToWall=-C/max(.0001,B+sqrt(max(0.,B*B-A*C)));
      float q=(p.y+d.y*distanceToWall-a.y)/span.y;
      if (distanceToWall>0. && q>=0. && q<=1.) {
        t=distanceToWall;
        hit=a+span*q;
        pitch=length(span.xy)/span.w;
      }
    }
    vec2 where=p.xz+t*d.xz;
    float bearing=atan(where.y,where.x+.00001)+.80;
    float angle=abs(mod(bearing+.523599,1.047198)-.523599);
    float across=angle/hit.z;
    float sag=(${2*tension}*hit.x*sin(hit.z)+.011)*max(0.,1.-across*across);
    float strand=hit.w-sag/pitch;
    float gap=(angle-hit.z)*hit.x;
    float width=.055+.38*fwidth(gap);
    float rail=exp(-gap*gap/(width*width))*(.055/width);
    float line=pow(polarLobe(3.141593*strand),4.)*(1.-smoothstep(.18,.65,fwidth(strand)));
    float visible=smoothstep(-9.16,-8.68,hit.y)*(1.-smoothstep(-3.1,-2.36,hit.y));
    float socket=mix(.23,pow(polarLobe(3.141593*hit.w),6.),1.-smoothstep(.13,.46,fwidth(hit.w)));
    vec3 edge=mix(vec3(.24,.85,1.11),vec3(1.85,.97,.25),socket);
    vec3 frame=edge*rail+vec3(.85,.61,.33)*line*(1.-smoothstep(.93,1.,across));
    return frame*visible;
  }`;

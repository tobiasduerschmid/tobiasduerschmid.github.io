// Radial sections of the long houses. Make the castings in local space
// once per shape. A curved centreline, height and girth belong to the site.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film } from './light-fineness.mjs';

export const shells=[
  // Height up the trunk, radius, and the amount of gold on this ledge.
  [[0,1,0],[.25,.61,0],[.46,.54,0],[.54,.69,0],[.56,.88,1],[.58,.93,0],
    [.64,.92,0],[.68,.80,0],[.705,.68,1],[.72,.54,0],[.80,.46,0],[.86,.52,0],
    [.89,.65,1],[.925,.7,0],[.955,.64,0],[.985,.35,0],[1,.01,1]],
  [[0,1.34,0],[.27,.92,0],[.48,.6,.63],[.63,.57,0],[.69,.67,1],[.705,.80,0],
    [.75,.84,0],[.78,.80,0],[.81,.65,0],[.84,.36,1],[.88,.21,0],[.96,.12,1],[1,.01,0]],
  [[0,.9,0],[.29,.58,0],[.46,.58,0],[.56,.74,0],[.625,.93,.75],[.72,1,0],
    [.80,.92,0],[.84,.81,.7],[.877,.65,0],[.913,.42,0],[.93,.36,1],
    [.94,.35,0],[.98,.16,0],[1,.01,1]],
  [[0,1.4,0],[.24,.91,0],[.49,.57,0],[.54,.81,.8],[.56,.75,0],[.60,.58,0],
    [.65,.54,0],[.70,.93,1],[.715,.92,0],[.73,.78,0],[.76,.57,0],[.79,.51,0],
    [.84,.72,1],[.86,.55,0],[.89,.4,0],[.94,.16,0],[1,.01,1]],
];

// The stations that carry a wraparound gallery still belong to the shell.
// Keep a shaded band directly below the overhang, even in the far rows.
export function landings(profile) {
  return profile.filter(([h,,ledge])=>ledge && h<.94);
}

const deck=[
  [0,.64,0],[.146,.905,.16],[.22,1,.8],[.25,1.014,1],
  [.31,1.014,.6],[.353,.929,0],[.711,.913,0],
  [.744,1.016,.76],[.795,1.028,1],[.86,1,.66],[1,.63,0],
];
const lantern=[
  [0,.085,.6],[.072,.37,1],[.132,.432,.1],[.176,.697,.72],
  [.207,.778,.85],[.239,.71,.18],[.405,.963,0],
  [.45,.955,.13],[.472,1.023,1],[.49,1.023,.8],[.51,.987,0],
  [.627,.952,0],[.762,.652,.18],[.802,.72,.91],
  [.841,.572,.64],[.935,.293,.9],[1,.059,.5],
];

function grid(columns,rows,place){
  const positions=[], normals=[], uv=[], index=[];
  for(let y=0;y<=rows;y++) for(let x=0;x<=columns;x++){
    const i=positions.length/3, j=i+columns+1;
    if(y<rows&&x<columns) index.push(i,j,i+1,j,j+1,i+1);
    place(x/columns,y,positions,normals,uv);
  }
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  return geometry;
}

// Monotone Hermite tangents keep the rim of each lobe at its designed
// radius. The derivatives are also the slopes of interpolated normals.
function stations(profile,round){
  const rise=i=>(profile[i+1][1]-profile[i][1])/(profile[i+1][0]-profile[i][0]);
  const rows=profile.map(([h,r,edge],i)=>{
    const a=rise(Math.max(0,i-1)), b=rise(Math.min(profile.length-2,i));
    return [h,r,edge,a*b<=0?0:2*a*b/(a+b)];
  });
  if(!round) return rows;
  return rows.flatMap((row,i)=>{
    if(i===rows.length-1) return [row];
    const [h,r,b,m]=row, [top,end,lip,slope]=rows[i+1], width=top-h;
    return [row,[(h+top)/2,(r+end)/2+width*(m-slope)/8,
      (b+lip)/2,1.5*(end-r)/width-.25*(m+slope)]];
  });
}

// Eight upright flutes carry the galleries. Twist the section as it rises,
// carrying the front of every dwelling along the same spiral. Include the
// change in radius around the flute and along the spiral in its normal.
function cast(profile,columns,twist,round=false){
  const rows=stations(profile,round);
  return grid(columns,rows.length-1,(u,row,p,n,uv)=>{
    const [h,r,edge,slope]=rows[row];
    const angle=2*Math.PI*u-twist*h, a=Math.cos(angle), b=Math.sin(angle);
    const phase=16*Math.PI*u, crest=.5+.5*Math.cos(phase);
    const flute=.95+.038*Math.cos(phase)+.043*crest**8;
    const change=-Math.sin(phase)*(.304+1.376*crest**7);
    const across=change/flute;
    p.push(a*r*flute,h,b*r*flute);
    n.push(a+b*across,-slope*flute-twist*r*change,b-a*across);
    uv.push(u,edge);
  });
}

export const twist=.08*Math.PI;

// A terrace and the ribs bolted to it share these dimensions. Its
// thickness follows the local span, independent of the tower's height.
export function terrace({x,z,y,bottom,lean,r,turn},[h,radius]){
  const level=bottom+(y-bottom)*h, width=r*(radius+.153);
  const depth=Math.min(.358*r,.064*(y-bottom));
  return {x:x+lean*h*h,z,width,turn:turn-twist*h,top:level+depth*.62,bottom:level-depth*.38};
}
export const houses=(profile,near)=>cast(profile,film.ultra?(near?64:32):near?24:16,twist,near&&film.ultra);

export function arcade(near){
  if(film.ultra&&near) return cast(deck,48,0);
  const outline=deck.filter(([h])=>h!==.146&&h!==.744&&h!==.86);
  return cast(outline,film.ultra?32:16,0);
}

export function beacon(){
  const outline=film.ultra?lantern:lantern.filter(([h])=>h<.065||h>.935||h>.135&&h<.85&&h!==.45&&h!==.49);
  return cast(outline,film.ultra?32:16,.18);
}

// A broad glass cabin under a narrow dorsal fin that grips the guideway.
// The two short necks sit immediately either side of the moving joint.
export function carriage(){
  const profile=[[0,.22,0],[.042,.25,0],[.095,.65,0],[.18,.91,0],[.33,1,0],
    [.67,1,0],[.82,.91,0],[.905,.65,0],[.958,.25,0],[1,.22,0]];
  const rings=stations(profile,false);
  return grid(16,rings.length-1,(u,row,p,n,uv)=>{
    const [h,r,,slope]=rings[row], angle=2*Math.PI*u;
    const side=Math.cos(angle), down=Math.sin(angle);
    const fin=.43*Math.max(0,-down)**8;
    p.push(h,r*side,r*(down-fin));
    n.push(-slope,side,down);
    uv.push(u,r);
  });
}

// Swollen joints where each flying buttress meets the shell. The gauge
// derivative tilts the normal at each socket, independent of its size.
export function span(fine){
  const shaft=film.ultra && !fine;
  const stops=shaft
    ? [0,.032,.065,.079,.101,.133,.181,.256,.33,.41,.5,.59,.68,.75,.815,.85,.874,.896,.915,.944,.962,.982,1]
    : Array.from({length:fine?8:11},(_,i)=>i/(fine?7:10));
  return grid(fine?5:film.ultra?8:5,stops.length-1,(u,row,p,n,uv)=>{
    const t=stops[row], angle=2*Math.PI*u;
    let width=1, slope=0;
    if(shaft) for(const [at,spread] of [[.079,.031],[.874,.025]]){
      const x=(t-at)/spread, bead=.24*Math.exp(-x*x);
      width+=bead;
      slope-=2*x*bead/spread;
    }
    // A small glass socket in the last section of the aerial. Store its
    // derivative too, so short and long needles have the same bevel.
    const x=(t-.944)/.027, spark=1.89*Math.exp(-x*x);
    p.push(t,Math.cos(angle),Math.sin(angle));
    n.push(width,slope,spark);
    uv.push(u,-2*x*spark/.027);
  });
}

import { faceGeometry } from './young-sophia.mjs';
import { eyeGeometry } from './ridge-lids.mjs';
import { mouthGeometry } from './ridge-mouth.mjs';

// All dimensions are in the capture camera's pixel units. Positive z
// points toward the viewer. Each section gives y, sides, centre depth,
// and the fore-aft radius. Tissue and clothing rotate about different joints.
function costume(put, triangles, compact) {
  return (part, rows, leg=0) => {
    const slices=compact ? 24 : 48;
    // Each section is half an ellipse. Differentiate across neighbouring
    // sections once, then interpolate that slope along the garment so
    // both sides of a seam shade with the same tangent.
    const slopes=rows.map((row,i)=>{
      const before=rows[i-1] ?? row, after=rows[i+1] ?? row;
      return after.map((v,k)=>(v-before[k])/(after[0]-before[0]));
    });
    let last;
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1], b=rows[i];
      const steps=Math.ceil((b[0]-a[0])/(compact ? 17 : 9));
      for (let j=i===1 ? 0 : 1;j<=steps;j++) {
        const [y,l,r,z,depth]=a.map((v,k)=>v+(b[k]-v)*j/steps);
        const [,dl,dr,dz,dd]=slopes[i-1].map((v,k)=>v+(slopes[i][k]-v)*j/steps);
        const row=[];
        for (let k=0;k<=slices;k++) {
          const u=k/slices;
          const angle=Math.PI*(u-.5);
          const sine=Math.sin(angle), cosine=Math.cos(angle);
          const x=(l+r)*.5+(r-l)*.5*sine;
          const dx=(dl+dr)*.5+(dr-dl)*.5*sine;
          const nx=2*sine/(r-l), nz=cosine/depth, ny=-dx*nx-(dz+dd*cosine)*nz;
          const length=Math.hypot(nx,ny,nz);
          const id=put(x,y,z+depth*cosine,part,leg,Math.min(u,1-u)*2,nx/length,ny/length,nz/length);
          row.push(id);
          if (k && last) triangles.push(last[k-1],last[k],id,last[k-1],id,row[k-1]);
        }
        last=row;
      }
    }
  };
}

function closePonytail(loft) {
  // Draw the rear layers first so an antialiased edge already has its
  // true background in the colour buffer when it writes depth.
  // The ponytail and flyaways meet the crown at the hair tie.
  // Their roots turn with the head.
  loft(3,[
    [0,1128,1760,-86,54],[232,1128,1760,-92,54],[304,1128,1760,-101,64],
    [409,1128,1760,-101,75],[518,1125,1760,-105,92],[607,1155,1760,-104,72],
    [716,1271,1760,-110,61],[818,1401,1760,-112,35],
  ]);
}

function closeCoat(loft) {
  // Jacket and the neck behind the underside of the jaw.
  loft(2,[
    [479,875,1252,-14,45],[551,839,1297,-16,71],[564,814,1302,-17,82],
    [600,768,1317,-30,105],[611,691,1322,-40,109],[659,650,1390,-40,133],
    [698,588,1409,-58,157],[738,586,1421,-63,170],[789,514,1493,-68,184],
    [832,488,1522,-69,190],[941,451,1568,-82,193],
  ]);
}

// The parts in the order of drawing, because each covers those before it.
// Loose strands go on top of the `back`. The eyes and the teeth lie behind the skin that opens over them, and the lashes in front.
export function ridgeGeometry(compact) {
  const vertices=[];
  function put(x,y,z,part,a=0,b=0,X=0,Y=0,Z=0) {
    const index=vertices.length/9;
    vertices.push(x,y,z,part,a,b,X,Y,Z);
    return index;
  }
  const ranges={};
  const indices=[];
  function range(name,triangles) {
    ranges[name]={ start:indices.length, count:triangles.length };
    for (const index of triangles) indices.push(index);
  }
  function lofted(build) {
    const triangles=[];
    build(costume(put,triangles,compact));
    return triangles;
  }
  range('back',lofted(closePonytail));
  range('coat',lofted(closeCoat));
  const skin=faceGeometry(compact,put);
  const { inside,fringe }=eyeGeometry(compact,put,skin.eyeDepth,skin.skinDepth);
  range('openings',[...inside,...mouthGeometry(compact,put,skin.mouthDepth)]);
  range('skin',skin.triangles);
  range('lashes',fringe);
  return {ranges, vertices:new Float32Array(vertices), indices:new Uint16Array(indices)};
}

// The 724-unit portraits were painted in different
// poses. Coordinates are in each region's own camera, y down, depth toward us.
// Each eye follows the actual lash and waterline [x, upper y, lower y].
// Skin bounds are [row, left, right], inside the hairline, headset and
// collar. Fringe and lip lines are alternating x,y pairs. The fringe
// traces locks crossing the eyebrows that should only turn with the skull.
// The wider head contours include the outermost moving locks.
// The coarse outline limits head motion near the background. The fine
// visible contours are independent of mesh spacing in crew-silhouettes.
// A separate jaw envelope crosses the visible chin into the shadow on
// the neck. Each joint gives the hinge centre and forward X component
// in the three-quarter view. The upper lip belongs to the skull.
export const faces = {
  hana: {
    outline: [[0,269,407],[13,235,439],[32,208,471],[69,176,505],[125,151,539],
      [157,144,548],[208,140,556],[261,167,552],[293,195,548],[337,221,532],
      [385,241,517],[411,259,507],[445,271,487],[456,197,472],[465,173,456],
      [477,164,455],[491,156,507],[515,153,548],[537,147,568],[557,72,573],
      [573,35,571],[597,19,616],[616,0,663],[657,0,724]],
    // The cheek needs the full distance from the nose to the lip
    // seam to take up a smile without buckling under the nostrils.
    column: 3, temple: [362,246], nose: [426,493,340,32],
    joint: [345,261,39,.38],
    jaw: [[306,302,526],[382,310,540],[419,332,527],
      [447,359,506],[471,408,487],[491,432,457]],
    // Blend over the whole visible brow, including the fine wisps
    // crossing it. Only the solid locks are fixed to the cranium.
    fringe: [340,243, 365,210, 403,170, 447,231, 471,231, 495,172, 529,235],
    fringeBlend: 48,
    skin: [[168,380,489],[192,357,512],[242,333,524],[303,308,540],
      [373,311,524],[427,353,505],[451,390,490],[463,400,474],[482,415,457]],
    head: [[0,165,505],[126,113,574],[253,99,587],[372,163,563],[462,285,485]],
    eyes: [
      [[358,252,252],[368,245,251],[378,240,252],[390,236,254],[401,235,255],[410,237,255],[417,244,254],[422,255,255]],
      [[481,253,253],[486,244,252],[494,237,251],[503,234,251],[512,234,250],[519,238,249],[524,248,248]],
    ],
    lips: [408,376, 417,375, 427,375, 440,374, 451,375, 461,376, 471,375, 481,374, 491,373, 498,374],
  },
  engineer: {
    outline: [[0,227,395],[26,142,451],[66,103,512],[115,89,539],[149,96,555],
      [176,133,560],[224,118,573],[264,122,605],[300,118,600],[361,156,595],
      [408,166,582],[431,187,584],[463,183,562],[469,228,521],[485,211,555],
      [500,199,575],[543,185,592],[549,165,624],[565,97,677],[585,65,708],
      [611,29,724],[637,0,724]],
    column: 0, temple: [341,225], nose: [412,504,306,35],
    joint: [337,249,51,.33],
    jaw: [[292,293,541],[376,304,546],[410,336,529],
      [436,367,508],[454,407,496],[488,439,477]],
    fringe: [310,205, 323,154, 350,118, 413,74, 465,91, 499,131, 529,177],
    skin: [[100,364,464],[146,333,505],[182,315,525],[224,312,534],[280,307,551],
      [350,310,544],[369,323,544],[387,405,540],[416,410,537],[438,410,518],
      [450,410,499],[462,410,483],[475,417,475]],
    head: [[0,111,485],[110,79,579],[254,96,622],[363,106,620],[431,172,590],[466,310,505]],
    eyes: [
      [[337,229,229],[346,221,227],[357,215,227],[371,211,228],[383,213,228],[394,219,228],[405,229,229]],
      [[470,227,227],[479,218,224],[488,212,224],[501,209,225],[510,211,225],[519,218,226],[526,227,227]],
    ],
    lips: [402,355, 414,355, 430,350, 445,345, 457,343, 469,344, 479,343, 490,343, 500,346, 508,351, 514,352],
  },
  captain: {
    outline: [[0,327,416],[12,273,443],[39,216,456],[45,200,501],[76,167,529],
      [113,132,545],[159,116,545],[191,104,556],[239,104,561],[280,105,545],
      [307,112,545],[347,121,539],[389,139,531],[421,147,525],[449,156,515],
      [469,175,488],[504,168,481],[523,163,503],[544,156,523],[556,143,521],
      [567,81,524],[581,0,527],[608,0,529],[625,0,569],[680,0,708],
      [693,0,724]],
    column: 1, temple: [327,217], nose: [396,490,302,35],
    joint: [321,247,59,.35],
    jaw: [[296,227,544],[388,228,551],[442,294,536],
      [466,350,514],[492,393,495],[504,430,466]],
    skin: [[131,278,506],[153,279,516],[220,256,531],[298,263,538],
      [360,270,529],[403,275,532],[447,325,526],[468,371,509],[490,383,478]],
    head: [[0,163,494],[112,114,561],[238,90,565],[355,91,550],[466,216,514]],
    eyes: [
      [[324,204,204],[335,199,202],[345,194,202],[356,191,203],[367,190,203],[377,193,204],[387,201,207],[396,210,210]],
      [[464,216,216],[472,209,214],[482,204,214],[491,202,215],[502,203,217],[512,209,219],[521,222,222]],
    ],
    lips: [380,351, 395,349, 412,344, 430,339, 442,340, 454,342, 466,343, 475,346, 484,353, 490,356],
  },
  pilot: {
    outline: [[0,345,405],[12,293,446],[34,252,475],[72,219,516],[110,197,541],
      [159,179,557],[221,178,561],[264,196,574],[301,197,576],[332,210,570],
      [357,243,568],[406,251,561],[440,253,548],[462,254,522],[476,238,522],
      [497,221,521],[513,211,520],[546,201,558],[565,181,561],[575,129,561],
      [596,32,559],[614,0,607],[645,0,658],[675,0,724]],
    column: 2, temple: [357,213], nose: [436,536,291,41],
    joint: [350,242,53,.38],
    jaw: [[285,300,572],[376,312,564],[420,367,549],
      [452,405,529],[479,451,522],[494,475,508]],
    skin: [[93,369,475],[139,332,536],[188,318,553],[229,311,558],[279,305,573],
      [351,312,565],[389,332,560],[423,374,551],[446,396,533],[468,423,514],[481,455,497]],
    head: [[0,237,491],[135,164,567],[259,172,583],[361,218,585],[462,296,545]],
    eyes: [
      [[355,212,212],[368,205,210],[381,200,210],[393,198,210],[403,200,209],[414,205,210],[426,212,212]],
      [[496,213,213],[505,207,212],[516,202,212],[527,201,213],[535,203,214],[544,209,215],[551,216,216]],
    ],
    lips: [425,345, 436,345, 447,342, 458,339, 470,335, 485,335, 496,336, 510,335, 520,336, 530,339, 540,345, 545,346],
  },
};

// Cubic segments keep the lid and lip tangents continuous as they close.
// Flatten at a change in slope so a highlight never crosses a margin.
function curved(t, width, a, b, left, right) {
  const step = b-a;
  function tangent(delta) {
    return step*delta <= 0 ? 0 : 2*step*delta/(step+delta);
  }
  const start = tangent(left*width), end = tangent(right*width);
  return a + t*step + t*(1-t)*((1-t)*(start-step) + t*(step-end));
}

function heightAt(points,x,blend = false) {
  if (x <= points[0]) return points[1];
  for (let i=2; i<points.length; i+=2) {
    if (x <= points[i]) {
      const f = (x-points[i-2])/(points[i]-points[i-2]);
      if (!blend) return points[i-1]+(points[i+1]-points[i-1])*f;
      const slope = j => (points[j+1]-points[j-1])/(points[j]-points[j-2]);
      return curved(f,points[i]-points[i-2],points[i-1],points[i+1],
        i>2 ? slope(i-2) : 0, i+2<points.length ? slope(i+2) : 0);
    }
  }
  return points.at(-1);
}

export function eyelid(eyes,x) {
  const lid = eyes[x < (eyes[0].at(-1)[0]+eyes[1][0][0])/2 ? 0 : 1];
  const left = lid[0][0], right = lid.at(-1)[0];
  const at = Math.min(right, Math.max(left,x));
  let i = 1;
  while (lid[i][0] < at) i++;
  const [x0,top,bottom] = lid[i-1], [x1,a,b] = lid[i];
  const t = (at-x0)/(x1-x0);
  function interpolate(y0,y1,col) {
    const slope = j => (lid[j][col]-lid[j-1][col])/(lid[j][0]-lid[j-1][0]);
    return curved(t,x1-x0,y0,y1,slope(Math.max(1,i-1)),slope(Math.min(lid.length-1,i+1)));
  }
  const upper = interpolate(top,a,1), lower = interpolate(bottom,b,2);
  // The globe stops at the corners. The last few lashes extend
  // past them, so keep the signed distance beyond the aperture.
  const width = right-left;
  const along = (at-left)/width;
  // The closed margins make one shallow arc between the corners.
  // Following the open waterline all the way down would also copy
  // the tear duct's sharp bend into the moving upper lashes.
  const closed = lid[0][1]+(lid.at(-1)[1]-lid[0][1])*along + .105*width*along*(1-along);
  return [upper, lower, lower-upper, 2*(x-left)/width-1, closed-upper];
}

// scripts/fit-voidbound.py measures depth and skull influence on a 4px
// lattice. Sample both at each vertex, including the subpixel lip seams.
const side = 182;
export const depthBytes = 3 * side * side * 4;
export const vertexSize = 14;

function smooth(t) {
  const u = Math.max(0,Math.min(1,t));
  return u*u*(3-2*u);
}

function margin(contour,x,y) {
  let i = 1;
  while (i < contour.length-1 && contour[i][0] < y) i++;
  const [start,left,right] = contour[i-1];
  const [end,l,r] = contour[i];
  const t = Math.max(0,Math.min(1,(y-start)/(end-start)));
  return Math.min(x-left-t*(l-left),right+t*(r-right)-x);
}

// Keep spoken expressions inside the face. The depth estimator can mistake
// individual locks for the background. Rotate those around a common skull,
// preserving the measured relief of the nose, cheeks and chin.
function rig(face, depth, x, y) {
  const [z,foreground] = sample(depth,face.column===3 ? 0 : face.column,x,Math.max(0,y));
  const edge = Math.min(margin(face.skin,x,y),y-face.skin[0][0],face.skin.at(-1)[0]-y);
  const skin = smooth(edge/19);
  // Keep the cabin behind the performer stationary even when the depth
  // map groups a bright instrument or a patch of sky with a lock of hair.
  const head = Math.max(foreground,smooth(1+margin(face.head,x,y)/67))
    *smooth(1+margin(face.outline,x,y)/42);
  const cap = 113 - 21*((x-face.temple[0])/266)**2 - 12*((y-205)/219)**2;
  return [cap+(z-cap)*smooth((edge+25)/62),head,skin];
}
function sample(depth, column, x, y) {
  const u = Math.min(side-1, x/4), v = Math.min(side-1, y/4);
  const a = Math.min(side-2, Math.floor(u)), b = Math.min(side-2, Math.floor(v));
  const index = 4 * ((column*side + b)*side + a);
  function row(offset) {
    const left = depth.getUint16(offset,true);
    return left + (depth.getUint16(offset+4,true)-left)*(u-a);
  }
  function field(i) {
    const top = row(i);
    return top + (row(i+4*side)-top)*(v-b);
  }
  return [field(index)/128-64, field(index+2)/65535];
}

// A raised brow cannot pull on the hair that crosses it. Measure
// clearance to adjacent strands too, so the brow doesn't rise into
// sharp peaks in the narrow spaces between locks.
function hairline({fringe,fringeBlend},x) {
  if (!fringe) return 0;
  if (fringeBlend) return heightAt(fringe,x,true);
  let boundary = heightAt(fringe,x);
  for (let i=0;i<fringe.length;i+=2) {
    const dx = x-fringe[i];
    boundary = Math.max(boundary,fringe[i+1]-dx*dx/52);
  }
  return boundary;
}

// Even the small projection passes through every measured lip and
// eyelid landmark. Both grids use the same depth field and joint weights.
function portraitColumns(face, compact) {
  const columns = new Set();
  for (let x=0; x<=312; x+=compact ? 8 : 6) columns.add(x);
  for (let x=317; x<=565; x+=compact ? 2 : 1) columns.add(x);
  for (let x=570; x<=726; x+=compact ? 8 : 6) columns.add(x);
  columns.add(726);
  for (const eye of face.eyes) for (const [x] of eye) columns.add(x);
  for (let i=0; i<face.lips.length; i+=2) columns.add(face.lips[i]);
  return [...columns].sort((a,b)=>a-b);
}

// Shared borders keep the skin watertight. The tessellation concentrates
// around the eyelids and lips, with separate rows for cornea and oral cavity.
export function bust(face, depth, compact = false) {
  const lips = face.lips;
  const middle = (lips[0]+lips.at(-2))/2;
  const half = middle-lips[0];
  const columns = portraitColumns(face, compact);
  const rows = compact ? [29, 7, 28, 9, 43] : [39, 12, 34, 14, 69];
  const height = rows.reduce((n,r)=>n+r+1,0);
  // Allocate the upload buffers once. Growing two JS arrays per face
  // used to leave several full meshes for GC at the first spoken line.
  const points = new Float32Array(columns.length*height*vertexSize);
  const triangles = new Uint16Array((columns.length-1)*(height-rows.length)*6);
  let vertex=0, index=0;
  for (let c=0;c<columns.length;c++) {
    const x = columns[c];
    const [lash,sill,span,offset,closing] = eyelid(face.eyes,x);
    // The lids meet on the same cornea. Retain the measured depth around
    // the orbit but give both margins the same closing depth at each x.
    const cornea = rig(face,depth,x,(lash+sill)/2)[0];
    const line = heightAt(lips,x,true);
    const fringe = hairline(face,x);
    const bounds = [-20,lash,sill,line,line,726];
    const u = (x-middle)/half;
    const lip = Math.max(0,1-u*u);
    for (let band=0;band<rows.length;band++) {
      const steps = rows[band];
      for (let k=0;k<=steps;k++) {
        // Spend the existing vertex budget on lash and lip margins.
        const t = k/steps;
        const v = band===0 ? t*(1.76-.76*t) : band===4 ? t*(.28+.72*t)
          : band===2 ? t+t*(1-t)*(2*t-1)*.61 : t;
        const y = bounds[band]+v*(bounds[band+1]-bounds[band]);
        const i = vertex++;
        const [relief,skull,skin] = rig(face,depth,x,y);
        const socket = smooth(span/5)*smooth(1-Math.max(0,lash-y,y-sill)/20);
        const h = y-line;
        // The depth field is too coarse to separate the lip rolls. Fit
        // convex vermilion and a recessed contact line at mesh resolution.
        const roll = h < 0 ? (h+6)/7 : (h-8)/8;
        const profile = lip * (3.4*Math.exp(-roll*roll) - 1.4*Math.exp(-h*h/10));
        const z = relief+socket*(cornea-relief)+profile;
        const muscle = skin*smooth((y-fringe)/(face.fringeBlend ?? 24));
        const jaw = y < 290 ? 0 : smooth(.5+Math.min(margin(face.jaw,x,y),face.jaw.at(-1)[0]-y)/40);
        points.set([x,y,z,band, v,u,h, y-lash,span,offset,closing, skull,muscle,jaw],i*vertexSize);
        if (c && k) {
          const prev = i-height;
          triangles.set([prev-1,i-1,i, prev-1,i,prev],index);
          index += 6;
        }
      }
    }
  }
  // Keep the dental arch in this mesh's coordinates. A different mouth
  // height can put the teeth completely outside the aperture.
  const mouthFrame = [half, heightAt(lips,middle,true)];
  return { points, triangles, mouthFrame };
}

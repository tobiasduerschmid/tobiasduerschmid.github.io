// The dark core and frosty lips of a fracture scatter light differently.
// Keep them in separate, mipmapped channels as the camera moves past.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { sequence } from './sea.mjs';

const extent = 18;

function segments() {
  const random = sequence(942), breaks = [], cuts = [];
  for (let i=0;i<19;i++) {
    breaks.push({
      x:extent*random(), y:extent*random(), direction:Math.PI*random(),
      span:3+8*random(), width:.012+.029*random(), strength:.55+.45*random(), depth:0,
    });
  }
  // A split changes direction between grains. Smaller tributaries leave
  // it obliquely and run out long before they can cross the whole sheet.
  for (const start of breaks) {
    let { x,y,direction } = start;
    const { span,width,strength,depth } = start;
    const steps = Math.ceil(span/(.15/(1+depth))), step = span/steps;
    for (let i=0;i<steps;i++) {
      direction += (random()-.5)*(random()<.077 ? 1.26 : .24);
      const dx = Math.cos(direction)*step, dy = Math.sin(direction)*step;
      const taper = Math.sqrt(Math.sin(Math.PI*(i+.5)/steps));
      const radius = width*(.74+.51*random())*taper;
      cuts.push({ x,y,dx,dy,radius,strength });
      if (depth<2 && random()<step*(.85+depth*.75)*taper) {
        breaks.push({
          x,y,direction:direction+(random()<.5 ? 1 : -1)*(.35+.86*random()),
          span:Math.min(2.6,span*(.12+.37*random())), width:radius*(.37+.27*random()),
          strength:strength*.79, depth:depth+1,
        });
      }
      x+=dx;
      y+=dy;
    }
  }
  return cuts;
}

/** The point nearest the fracture determines each texel's coverage.
 * Wrap both axes so a split can continue across the edge of a tile. */
export async function iceFissures(rest) {
  const size = opticsSize(512,2048), scale = size/extent;
  const bytes = new Uint8Array(size*size*2);
  await rest();
  const cuts = segments();
  for (let k=0;k<cuts.length;k++) {
    if (k%48===0) await rest();
    const cut = cuts[k], x = cut.x*scale, y = cut.y*scale;
    const dx = cut.dx*scale, dy = cut.dy*scale;
    const width = .74*cut.radius*scale, span = 1/(dx*dx+dy*dy);
    const blur = .75+.44*width, pad = width+blur+1;
    const energy = 255*cut.strength*Math.min(1,width*1.8);
    const xmax = x+Math.max(dx,0)+pad, ymax = y+Math.max(dy,0)+pad;
    for (let j=Math.floor(y+Math.min(dy,0)-pad);j<=ymax;j++) {
      const row = (j & (size-1))*size;
      for (let i=Math.floor(x+Math.min(dx,0)-pad);i<=xmax;i++) {
        const a = i-x, b = j-y, t = Math.max(0,Math.min(1,(a*dx+b*dy)*span));
        const u = a-dx*t, v = b-dy*t, d = Math.sqrt(u*u+v*v)-width;
        const core = Math.min(1,.5-d), frost = 1-Math.abs(d-.42)/blur;
        const index = (row+(i & (size-1)))*2;
        if (core<=0 && frost<=0) continue;
        // At a bend only the outside of the entire split is frosted.
        bytes[index] = Math.max(bytes[index],core*energy);
        const lip = Math.max(bytes[index+1],frost*energy);
        bytes[index+1] = Math.min(lip,Math.max(0,255-2*bytes[index]));
      }
    }
  }
  const texture = new T.DataTexture(bytes,size,size,T.RGFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

// Fractures continue obliquely through the sheet. The young stem below
// the ridge splits more finely, along its own vertical crystal walls.
export const icePlanes = /* glsl */`
  uniform sampler2D splits;
  vec2 fissures(vec3 p, float wall, float run) {
    vec2 xy = mat2(.784,-.621,.621,.784)*p.xz+vec2(.37,-.15)*p.y;
    vec2 vertical = vec2(p.x-p.z,p.y*1.56+.38*p.z);
    vec2 plate = texture2D(splits,xy/${extent}.+vec2(.43,.66)).rg;
    plate += texture2D(splits,xy.yx*.11+vec2(.26,.47)).rg*.34;
    vec2 stem = texture2D(splits,vertical*1.6/${extent}.+vec2(.31,.8)).rg;
    return mix(plate,stem,.62*wall+.32*run);
  }
`;

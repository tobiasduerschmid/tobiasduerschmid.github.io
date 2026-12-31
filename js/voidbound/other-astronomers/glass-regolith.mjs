// The quarry floor in the moving photograph. All lengths are lunar metres.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { ease, sequence } from './sea.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave, finishFor, finish } from './surface-detail.mjs';

const lot = (x, y, z) => { const v = Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453; return v-Math.floor(v); };

// A single continuous, non-tiling height field in lunar metres.
function relief(x,z) {
  const a=Math.floor(x), b=Math.floor(z), u=ease(0,1,x-a), v=ease(0,1,z-b);
  const row = j => T.MathUtils.lerp(lot(a,j,87),lot(a+1,j,87),u);
  return 2*T.MathUtils.lerp(row(b),row(b+1),v)-1;
}

/** Soft noise from -1 to 1, in several sizes one over the other: broken rock. */
export function broken(x, y, z) {
  let sum = 0, strong = .55;
  for (let k = 0; k < 5; k++) {
    const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), [u, v, w] = [x-i, y-j, z-l].map(t => t*t*(3-2*t));
    let value = 0;
    for (let c = 0; c < 8; c++) { const a = c&1, b = c>>1&1, d = c>>2; value += lot(i+a, j+b, l+d)*(a ? u : 1-u)*(b ? v : 1-v)*(d ? w : 1-w); }
    // Sharp ridges between flat faces, as stone breaks.
    sum += strong*(1-2*Math.abs(2*value-1)); strong *= .52; x *= 2.07; y *= 2.03; z *= 2.11;
  }
  return sum;
}

// Rows run along rays of starlight. The short steps are by the base
// of the stone where a few centimetres still cover several pixels.
function grid(sun) {
  const steps = opticsSize(240, 720), width = steps + 1;
  const floor = new T.BufferGeometry();
  const at = new T.BufferAttribute(new Float32Array(width*width*3),3);
  const faces = new Uint32Array(steps*steps*6);
  floor.setIndex(new T.BufferAttribute(faces,1));
  floor.setAttribute('position', at);
  const xs = Float32Array.from({ length:width }, (_, i) => {
    const s = 2*i/steps - 1;
    return s*(8 + 37*s*s);
  });
  const rows = Float32Array.from({ length:width }, (_, j) => {
    const q = 1 - j/steps;
    // The oblique rows must extend past the right foot of the slab.
    return 11 - q*(17 + 79*q*q);
  });
  const colour = new T.BufferAttribute(new Float32Array(at.count*3), 3);
  const light = new T.BufferAttribute(new Float32Array(at.count), 1);
  floor.setAttribute('color', colour).setAttribute('day', light);
  const tops = new Float32Array(at.count);
  return { floor, faces, at, tops, colour, light, xs, rows, width, slant:-sun.z/sun.x, rise:-sun.y/sun.x };
}

async function impacts({ at, faces, tops, colour, xs, rows, width, slant }, rest) {
  const random = sequence(88);
  const pits = Array.from({ length:320 }, () => ({
    x:(random()-.5)*73, z:9-67*random(), radius:.36+3.7*random()**5,
    aspect:.81+.38*random(), lip:.036+.056*random(),
  }));
  // Younger craters in the clearing, with small secondary impacts.
  for (const [x,z,radius] of [[-3.15,-5.65,.83],[-.36,-3.9,.46],[-1.96,-11.4,1.42],[-5.8,-15.6,.65]]) {
    pits.push({ x, z, radius, aspect:.96, lip:.087 });
    for (let k=0; k<7; k++) {
      const a = random()*2*Math.PI, r = radius*(1.42 + 2.3*random());
      pits.push({ x:x + r*Math.cos(a), z:z + r*Math.sin(a), radius:.08+.17*random(), aspect:1.1, lip:.07 });
    }
  }

  for (let j=0; j<width; j++) {
    await rest();
    const row = rows[j], nearby = pits.filter(p => Math.abs(row - p.z - slant*p.x) < 3*p.radius);
    for (let i=0; i<width; i++) {
      const index = j*width + i, x = xs[i], z = row - slant*x;
      const distant = ease(9,45,-z), ridge = relief(x*.073+3.4,z*.065), grit = relief(x*1.73,z*1.73);
      const scarps = 1 - Math.abs(relief(x*.48+.35*grit,z*.56+.21*ridge));
      let y = distant*(2.1 + 1.27*ridge + .62*relief(.197*x,.197*z) + .38*scarps);
      y += .25*ridge + .12*relief(.31*x,.31*z) + .068*scarps + .044*grit;
      let albedo = .90 + .16*ridge + .10*grit + .12*relief(.53*x+8,.53*z);
      if (film.ultra) {
        const scree = relief(4.5*x+grit, 3.5*z+scarps);
        y += .017*scree;
        albedo += .11*scree;
      }
      for (const pit of nearby) {
        const dx = x-pit.x, dz = (z-pit.z)*pit.aspect;
        if (Math.abs(dx)>2*pit.radius || Math.abs(dz)>2*pit.radius) continue;
        const angle = Math.atan2(dz, dx), fan = Math.sin(7*angle+grit) + .54*Math.sin(13*angle+.4);
        const r = Math.hypot(dx,dz)/pit.radius + .064*grit + .032*fan;
        const rim = Math.exp(-32*(r-1)**2), bowl = 1-ease(.28,1,r);
        const rays = ease(.84,1.1,r)*(1-ease(1.18,1.94,r))*Math.max(0, Math.sin(21*angle+grit*1.8)+.72*fan);
        y += pit.radius*((pit.lip+.021*fan)*rim - .245*bowl + .013*rays);
        albedo += .22*rim - .12*bowl + .11*rays;
      }
      at.setXYZ(index,x,y,z);
      tops[index] = y;
      colour.setXYZ(index,albedo,albedo,albedo);
      if (i && j) {
        const a = index-width-1, b = index-1, d = index-width;
        faces.set([a,b,d, b,index,d], 6*((j-1)*(width-1)+i-1));
      }
    }
  }
}

// Shards fracture on a few planes. Vary the cut, then leave a trace of
// the original curve in the normals so that the edges catch the low sun.
function shard(variant, detail) {
  const geometry = new T.IcosahedronGeometry(1,detail);
  const { position, normal } = geometry.attributes;
  const p = new T.Vector3(), direction = new T.Vector3();
  const axis = new T.Vector3(Math.sin(variant), .36, Math.cos(variant)).normalize();
  for (let i=0; i<position.count; i++) {
    p.fromBufferAttribute(position,i);
    const chip = broken(p.x+variant,p.y,p.z);
    p.multiplyScalar(1 + .28*chip);
    p.addScaledVector(axis, -Math.max(0, p.dot(axis)-.68-.13*chip));
    p.y = Math.min(p.y,.69-p.x*.24+.17*chip);
    position.setXYZ(i,p.x,p.y,p.z);
  }
  geometry.computeVertexNormals();
  for (let i=0; i<normal.count; i++) {
    p.fromBufferAttribute(normal,i).lerp(direction.fromBufferAttribute(position,i),.53).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
  }
  return geometry;
}

// The swimmer floats several metres clear of the wall. Integrate the
// stellar disc in light space so the fine shadows of the harness and
// fingers soften without crawling as the camera moves. Contact shadows
// on the ground and on the suit keep their small, ordinary filter.
function slabShadow() {
  return /* glsl */`
    #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
      float onStone(sampler2DShadow map, vec2 size, float intensity, float bias, float radius, vec4 coord) {
        vec3 p=coord.xyz/coord.w;
        if (any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
        const int taps=${opticsSize(16,48)};
        // Five centimetres on the wall, in the sun camera's 12 by 11 metre field.
        vec2 spread=.05/vec2(12.,11.);
        float lit=0.;
        for(int i=0;i<taps;i++){
          vec2 offset=vogelDiskSample(i,taps,0.)*spread;
          lit+=texture(map,vec3(p.xy+offset,p.z+bias));
        }
        return mix(1.,lit/float(taps),intensity);
      }
      #define getShadow onStone
    #endif
  `;
}

// The slab and the rubble come from one rock. Sawing reveals the beds
// of fine ash but removes the raised chips and opens fewer fissures.
export function quarryStone(material, wire) {
  const fragments = !wire;
  if (!film.ultra && fragments) return material;
  material.customProgramCacheKey = () => (fragments ? 'chips' : 'slab') + film.ultra;
  material.onBeforeCompile = shader => {
    const at = fragments ? 'instanceMatrix*vec4(position,1.)' : 'vec4(position,1.)';
    const cut = fragments ? '0.' : 'smoothstep(-4.16,-3.39,rawStone.y)';
    const contact = fragments ? '.46+.54*smoothstep(-.19,.38,position.y)' : '1.';
    const varying = 'varying vec3 rawStone; varying float baseLight;\n';
    shader.vertexShader = varying+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      rawStone=(${at}).xyz;
      baseLight=${contact};
    `);
    shader.fragmentShader = varying+shader.fragmentShader;
    if (wire) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',
        '#include <shadowmap_pars_fragment>\n'+slabShadow());
      // The kerf stays hot along the entire length in contact with the saw.
      shader.uniforms.cutLine = wire;
      shader.fragmentShader = 'uniform float cutLine;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float gap=abs(rawStone.y-cutLine)+2.*abs(rawStone.z-1.10);
        totalEmissiveRadiance+=vec3(.85,.26,.036)*exp(-gap*23.);
      `);
    }
    if (!film.ultra) return;
    shader.fragmentShader = finishFor()+shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float cut=${cut};
      vec3 p=rawStone;
      float ash=mineral(p*vec3(3.,17.,3.));
      float bed=mineral(p*vec3(1.6,7.,1.6)+.32*ash);
      float grain=mineral(p*56.), fine=seenAt(p*56.);
      float pores=mineral(p*133.), close=seenAt(p*133.);
      float fracture=mineral(p*vec3(7.,15.,7.)+.39*bed+.063*grain);
      float seam=exp(-34.*abs(fracture-.52))*smoothstep(.33,.73,ash)*seenAt(p*41.)*(1.-.79*cut);
      float grit=(grain-.5)*fine+(pores-.5)*close;
      diffuseColor.rgb*=baseLight*(1.+.34*(bed-.5)+.23*(ash-.5)+.47*grit-.44*seam);
      roughnessFactor=clamp(.94-.22*cut-.11*grit,.48,1.);
      normal=raisedBy(normal,-vViewPosition,.005*grain-.004*seam,fine*(1.-.81*cut));
      normal=raisedBy(normal,-vViewPosition,.0017*pores,close*(1.-.75*cut));
      // The wire scores the cut face in parallel passes.
      float lines=lineAt(rawStone.y*655.+sin(rawStone.x*5.))*cut;
      diffuseColor.rgb*=1.+lines*.086;
    `);
  };
  return material;
}

async function scatter({ at, tops, colour, xs, rows, width, slant }, rest) {
  const random = sequence(350), variants = opticsSize(2,4);
  const shapes = Array.from({ length:2*variants }, () => []);
  for (let n=0; n<770; n++) {
    if (n%32===0) await rest();
    const depth = 1+53*random()**2, x = -5-.25*depth + (6.1+.62*depth)*random();
    const size = (.025+.137*random()**5)*(1+.034*depth);
    lodge(x,-depth,size);
    // A broken face leaves a fan of smaller pieces near the parent.
    for (let k=0; k<3; k++) {
      const a = 2*Math.PI*random(), r = size*(1.6+random()*4);
      lodge(x+r*Math.cos(a),-depth+r*Math.sin(a),size*(.14+.34*random()));
    }
  }
  const rock = quarryStone(new T.MeshStandardMaterial({ color:0x6c6763, roughness:.91 }));
  const holder = new T.Object3D();
  const rubble = [];
  for (const [j,pieces] of shapes.entries()) {
    await rest();
    const detail = j<variants ? opticsSize(0,1) : opticsSize(1,5);
    const chips = new T.InstancedMesh(shard(j,detail),rock,pieces.length);
    pieces.forEach(({ x,y,z,r,h,tint }, i) => {
      holder.position.set(x,y,z);
      holder.scale.set(r,h,r*(.56+.37*random()));
      holder.rotation.set(.29*(random()-.5),random()*2*Math.PI,.47*(random()-.5));
      holder.updateMatrix();
      chips.setMatrixAt(i,holder.matrix);
      chips.setColorAt(i,new T.Color(tint,tint,tint));
    });
    chips.castShadow = chips.receiveShadow = true;
    rubble.push(chips);
  }
  return rubble;

  function lodge(x,z,r) {
    // Cull by apparent size only after drawing the same rocks from the
    // same seed. The largest pieces stay put in every version.
    const h = r*(.32+.58*random()), tint = .38+.68*random();
    const large = r>.006*(6-z), variant = Math.floor(random()*variants);
    if (!film.ultra && r<.0037*(6-z)) return;
    const row = z + slant*x;
    const i = xs.findIndex(v=>v>=x), j = rows.findIndex(v=>v>=row);
    if (i<=0 || j<=0) return;
    // Sample the actual triangle under the centre so small fragments stay grounded.
    const u = (x-xs[i-1])/(xs[i]-xs[i-1]), v = (row-rows[j-1])/(rows[j]-rows[j-1]);
    const y = (a,b) => at.getY((j-1+b)*width + i-1+a);
    const base = u+v<1 ? (1-u-v)*y(0,0)+u*y(1,0)+v*y(0,1)
                       : (u+v-1)*y(1,1)+(1-u)*y(0,1)+(1-v)*y(1,0);
    shapes[variant+(large ? variants : 0)].push({ x, y:base+.09*h, z, r, h, tint });

    let left = i, first = j;
    while (left>0 && xs[left-1]>x-1.65*r) left--;
    while (first>0 && rows[first-1]>row-2*r) first--;
    for (let b=first; b<width && rows[b]<row+2*r; b++) {
      for (let a=left; a<width && xs[a]<x+1.65*r; a++) {
        const index = b*width+a, d = Math.hypot(xs[a]-x,at.getZ(index)-z)/r;
        const shade = .31 + .69*ease(.53,1.61,d), c = colour.getX(index)*shade;
        colour.setXYZ(index,c,c,c);
        if (d<.78) tops[index] = Math.max(tops[index],base+h*Math.sqrt(.62-d*d));
      }
    }
  }
}

// The lamp is fixed. Sweep its horizon across each row once, including
// rocks well beyond the camera used for the moving swimmer's shadow.
async function sideLight({ width, xs, rows, rise, slant, at, tops, light, floor }, rest) {
  const normal = new T.BufferAttribute(new Float32Array(at.count*3),3);
  floor.setAttribute('normal',normal);
  for (let j=0; j<width; j++) {
    if (j%8===0) await rest();
    const top = Math.min(width-1,j+1), bottom = Math.max(0,j-1);
    let height = -Infinity;
    for (let i=0; i<width; i++) {
      const index = j*width+i;
      if (i) height -= (xs[i]-xs[i-1])*rise;
      const penumbra = .013+.0008*Math.abs(at.getZ(index));
      light.setX(index, 1-ease(.001,penumbra,height-at.getY(index)));
      height = Math.max(height,tops[index]);
      // Convert slopes along our skewed rows back to world coordinates.
      const left = Math.max(0,i-1), right = Math.min(width-1,i+1);
      const z = (at.getY(top*width+i)-at.getY(bottom*width+i))/(rows[top]-rows[bottom]);
      const x = (at.getY(j*width+right)-at.getY(j*width+left))/(xs[right]-xs[left]) + slant*z;
      const length = Math.sqrt(x*x + 1 + z*z);
      normal.setXYZ(index,-x/length,1/length,-z/length);
    }
  }
}

export async function lunarFloor(sun, rest) {
  const field = grid(sun);
  await impacts(field,rest);
  const rubble = await scatter(field,rest);
  await sideLight(field,rest);
  const ground = new T.Mesh(field.floor,lunarDust());
  ground.receiveShadow = true;
  return [ground,...rubble];
}

// Read a speck's height and both slopes analytically. Fade the octave
// before a single pixel spans several specks at grazing angles.
function lunarDust() {
  const dust = new T.MeshStandardMaterial({ color:0x6d6a68, roughness:1, vertexColors:true });
  dust.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float day; varying vec3 groundAt;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n groundAt=vec3(position.xz,day);');
    shader.fragmentShader = `
      ${finishFor('sand')}
      varying vec3 groundAt;
      float grainAt(vec2 cell) {
        vec3 p=fract(cell.xyx*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z)-.5;
      }
      vec3 flecks(vec2 p) {
        vec2 q=floor(p), uv=fract(p), s=uv*uv*(3.-2.*uv);
        float a=grainAt(q), b=grainAt(q+vec2(1,0));
        float c=grainAt(q+vec2(0,1)), d=grainAt(q+vec2(1,1));
        vec2 slope=vec2(mix(b-a,d-c,s.y),mix(c-a,d-b,s.x))*6.*uv*(1.-uv);
        float dust=mix(mix(a,b,s.x),mix(c,d,s.x),s.y);
        return vec3(dust,slope)*(1.-smoothstep(.38,1.25,length(fwidth(p))));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 grit=.25*flecks(8.*groundAt.xy)+.36*flecks(24.*groundAt.xy)+.48*flecks(75.*groundAt.xy);
      ${engrave('grit+=.28*flecks(3.1*groundAt.xy)+.37*flecks(43.*groundAt.xy);')}
      diffuseColor.rgb*=1.+grit.x;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(normal-.23*mat3(viewMatrix)*vec3(grit.y,0.,grit.z));
      ${finish('sand','vec3(groundAt.xy*.3,0.)')}
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.directDiffuse*=groundAt.z;
      reflectedLight.directSpecular*=groundAt.z;
    `);
  };
  return dust;
}

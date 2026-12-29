// The ground of the builders' home: basalt columns, an arch, sand, and the edge of the trench. tools/models/reef_ground.py builds it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture, masterModel, sculptFor } from './assets.mjs';
import { unpacked } from './reef-store.mjs';
import { measured, patched, threeWays } from './reef-surface.mjs';
import { engrave, finish, finishFor } from './surface-detail.mjs';
import { film } from './light-fineness.mjs';

/** Rock with what grows on it, and sand that has settled in the hollows. All in metres of the world. */
export async function stony({ sandy = true } = {}) {
  const [rock, growth, sand, deposits] = await Promise.all([
    picture('reef-rock'),picture('reef-growth'),picture('reef-sand'),
    film.ultra ? import('./reef-minerals.mjs').then(m=>m.seabed(sandy)) : {},
  ]);
  const material = measured(new T.MeshStandardMaterial({ roughness:.92, metalness:0 }));
  return patched(material, 'stony' + sandy, {
    uniforms:{ rockMap:{ value:rock }, growthMap:{ value:growth }, sandMap:{ value:sand }, ...deposits.uniforms },
    declare:'varying vec3 groundAt,groundUp;\n',
    vertex:{ project_vertex:`
      vec4 placed=vec4(transformed,1.);vec3 turnedUp=objectNormal;
      #ifdef USE_INSTANCING
        placed=instanceMatrix*placed;turnedUp=mat3(instanceMatrix)*turnedUp;
      #endif
      groundAt=(modelMatrix*placed).xyz;groundUp=mat3(modelMatrix)*turnedUp;` },
    fragmentDeclare:`
      uniform sampler2D rockMap,growthMap,sandMap;
      ${threeWays}
      ${deposits.declaration ?? ''}
      ${finishFor('rock','sand')}
      vec3 slope;float rough;`,
    fragment:{
      color_fragment:`
        vec3 n=normalize(groundUp+vec3(1e-4)),w=facing(n),p=groundAt;
        afar=distance(p,cameraPosition)>11.*relief_;
        vec4 wide=relief(rockMap,p*.137,n,w),near=relief(rockMap,p*.61,n,w),crust=relief(growthMap,p*.83,n,w);
        float patches=texture2D(rockMap,p.xz*.031+p.y*vec2(.021,-.017),2.5).b*.6+texture2D(rockMap,p.zy*.083+p.x*.03,2.).b*.4;
        float open=openness.r,up=n.y;
        // Dark basalt, rusty where iron has come out of it, paler on worn edges.
        vec3 stone=mix(vec3(.030,.033,.034),vec3(.085,.078,.066),smoothstep(.3,.8,near.a*.6+wide.a*.5));
        stone=mix(stone,vec3(.095,.050,.026),.55*smoothstep(.52,.72,patches+.2*(near.a-.5)));
        // Growth needs light and moving water: it is thick on edges and upper faces, thin in corners and below ledges.
        float living=smoothstep(.30,.68,open*.55+.28*up+.55*(patches-.3)+.22*(crust.a-.5));
        vec3 skin=mix(vec3(.16,.115,.068),vec3(.26,.21,.15),smoothstep(.35,.8,crust.a));
        skin=mix(skin,vec3(.062,.070,.030),smoothstep(.47,.60,wide.a+.35*(patches-.5)));
        skin=mix(skin,vec3(.21,.105,.080),.8*smoothstep(.56,.68,patches));
        skin*=.45+1.1*crust.a;
        slope=near.xyz*.95+wide.xyz*.8;
        vec3 color=mix(stone,skin,living);
        slope=mix(slope,crust.xyz*1.1+wide.xyz*.6,living);
        rough=mix(.80+.2*(1.-near.a),.95,living);
        ${deposits.basalt ?? ''}
        ${sandy ? `
        // Sand lies where the maker of the ground laid it, and as dust on everything that is flat.
        vec4 ripple=texture2D(sandMap,p.xz*vec2(.42,.55)+.1*wide.xz);
        float dust=smoothstep(.72,.97,up+.35*(near.a-.5)+.25*(patches-.5))*(1.-smoothstep(.42,.80,near.a))*.85;
        float bed=max(smoothstep(.35,.62,openness.b+.45*(near.a-.5)),dust);
        // Broad pools of skylight between the columns. A drift of amber over
        // blue shell sand stays fixed in the bed while the caustics pass over it.
        float bank=smoothstep(.32,.68,.68*patches+.32*wide.a);
        vec3 grains=mix(vec3(.124,.165,.31),vec3(.48,.28,.156),bank)*(.67+.46*ripple.b);
        vec2 crest=1.-2.*ripple.rg;
        color=mix(color,grains,bed);slope=mix(slope,vec3(-crest.x,0.,-crest.y)*.8,bed);rough=mix(rough,.97,bed);
        ${deposits.drift ?? ''}` : ''}
        diffuseColor.rgb=color;`,
      roughnessmap_fragment:'roughnessFactor=rough;',
      normal_fragment_maps:`normal=normalize(normal+mat3(viewMatrix)*(slope-n*dot(slope,n)));
        ${sandy ? engrave(`
          vec3 stoneTone=diffuseColor.rgb, stoneNormal=normal;
          float stoneRough=roughnessFactor;
          basaltGrain(p,-vViewPosition,stoneTone,stoneRough,stoneNormal);
          shellSand(p,-vViewPosition,diffuseColor.rgb,roughnessFactor,normal);
          diffuseColor.rgb=mix(stoneTone,diffuseColor.rgb,bed);
          normal=normalize(mix(stoneNormal,normal,bed));
          roughnessFactor=mix(stoneRough,roughnessFactor,bed);
        `) : finish('rock','p')}`,
    },
  });
}

/** Columns of basalt from the rings that were stored, in fields of FIELD metres, so that those behind the camera need not be drawn. Near the way of the camera they have worn edges and every joint, at FINENESS 2 farther than at 1; at 0 all are plain. */
async function columns({ heads, x, y, z, light }, { low, size }, fineness, rest, field = 26) {
  const fields = new Map(), scale = size/65535;
  let place, facing, shade, index;
  let from = 0, lit = 0;
  const point = (p, n, l) => {
    const long = 127/(Math.hypot(...n) || 1);
    place.push(...p); facing.push(n[0]*long, n[1]*long, n[2]*long, 0); shade.push(l[0], l[1], 0, 255);
    return place.length/3-1;
  };
  const lid = (ring, middle, shadeOf, shadeMiddle, up) => {
    const centre = point(middle, [0,up,0], shadeMiddle), rim = ring.map((p, i) => point(p, [0,up,0], shadeOf(i)));
    rim.forEach((a, i) => { const b = rim[(i+1)%rim.length]; if (up > 0) index.push(centre, a, b); else index.push(centre, b, a); });
  };
  const mean = ring => ring.reduce((m, p) => m.map((v, k) => v+p[k]/ring.length), [0,0,0]);
  for (let c = 0; c < heads.length; c += 5) {
    if (c % 500 === 0) await rest();
    const [corners, rows, free, worn, near] = heads.subarray(c, c+5), all = corners*rows, rings = [];
    const values = [x,y,z].map(axis => {
      const out = new Uint16Array(all);
      for (let i = 0; i < all; i++) out[i] = axis[from+i]+(i >= corners ? out[i-corners] : i ? out[i-1] : 0);
      return out;
    });
    for (let r = 0; r < rows; r++) rings.push(Array.from({ length:corners }, (_, i) => values.map((axis, k) => low[k]+axis[r*corners+i]*scale)));
    const at = i => [light[(lit+i)*2], light[(lit+i)*2+1]], shadeAt = (r, i) => at(1+r*corners+i%corners);
    const fine = near < [0,12,18][fineness], bevelled = near < [0,10,14][fineness], last = rows-1;
    // What is far from the way of the camera lies in the haze.
    if (fineness === 0 && near > 50) { from += all; lit += 1+all; continue; }
    const name = Math.floor((low[0]+values[0][0]*scale)/field)+' '+Math.floor((low[2]+values[2][0]*scale)/field);
    if (!fields.has(name)) fields.set(name, [[],[],[],[]]);
    [place, facing, shade, index] = fields.get(name);
    // Without joints a column is its worn top, its upper edge and its two lower ends.
    const kept = rings.map((_, r) => r).filter(r => fine || r === 1 || r >= rows-(free ? 1 : 2));
    lid(rings[fine ? 0 : 1], mean(rings[0]), i => shadeAt(0, i), at(0), 1);
    if (free) lid(rings[last], mean(rings[last]), i => shadeAt(last, i), shadeAt(last, 0), -1);
    // Every side has its own two points at each ring. Between two sides lies the worn edge, which takes its roundness from both.
    const made = kept.map((r, q) => {
      const ring = rings[r], above = rings[kept[Math.max(0,q-1)]], below = rings[kept[Math.min(kept.length-1,q+1)]];
      const tall = (one, other) => Math.abs(one[0][1]-other[0][1]), [upper, lower] = tall(above, ring) > tall(ring, below) ? [above, ring] : [ring, below];
      return ring.map((p, i) => {
        const j = (i+1)%corners, next = ring[j], e = next.map((v, k) => v-p[k]), long = Math.hypot(...e), h = upper[i].map((v, k) => v-lower[i][k]);
        const n = [e[1]*h[2]-e[2]*h[1], e[2]*h[0]-e[0]*h[2], e[0]*h[1]-e[1]*h[0]], cut = bevelled ? Math.min(worn/1000, .3*long)/long : 0;
        return [point(p.map((v, k) => v+e[k]*cut), n, shadeAt(r, i)), point(p.map((v, k) => v+e[k]*(1-cut)), n, shadeAt(r, j))];
      });
    });
    for (let q = 0; q < made.length-1; q++) for (let i = 0; i < corners; i++) {
      const [a, b] = made[q][i], [d, e] = made[q+1][i];
      index.push(a, d, e, a, e, b);
      if (!bevelled) continue;
      const [f] = made[q][(i+1)%corners], [g] = made[q+1][(i+1)%corners];
      index.push(b, e, g, b, g, f);
    }
    from += all;
    lit += 1+all;
  }
  return [...fields.values()].map(parts => built(...parts));
}

/** The bed of sand. Where nobody can see it the net has holes. */
function sands({ sand, 'sand light':light }, { low, size, bed }, fineness) {
  const [wide, deep] = bed.many, step = fineness === 2 ? 1 : 2, place = [], facing = [], shade = [], index = [], names = new Int32Array(wide*deep).fill(-1);
  const height = (i, k) => sand[Math.min(wide-1,Math.max(0,i))*deep+Math.min(deep-1,Math.max(0,k))]*size/65535+low[1];
  for (let i = 0; i < wide; i += step) for (let k = 0; k < deep; k += step) {
    const at = i*deep+k;
    if (!sand[at]) continue;
    const dx = height(i-1,k)-height(i+1,k), dz = height(i,k-1)-height(i,k+1), edge = !sand[Math.max(0,at-1)] || !sand[at+1] || !sand[Math.max(0,at-deep)] || !sand[at+deep], n = edge ? [0,1,0] : [dx,2*bed.step,dz], long = 127/Math.hypot(...n);
    names[at] = place.length/3;
    place.push(bed.x+i*bed.step, height(i,k), bed.z+k*bed.step); facing.push(n[0]*long, n[1]*long, n[2]*long, 0); shade.push(light[at*2], light[at*2+1], 255, 255);
  }
  for (let i = 0; i < wide-step; i += step) for (let k = 0; k < deep-step; k += step) {
    const [a, b, c, d] = [names[i*deep+k], names[i*deep+k+step], names[(i+step)*deep+k+step], names[(i+step)*deep+k]];
    if (Math.min(a,b,c,d) >= 0) index.push(a,b,c, a,c,d);
  }
  return built(place, facing, shade, index);
}

function built(place, facing, shade, index) {
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(place, 3));
  shape.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int8Array(facing), 4), 3, 0, true));
  shape.setAttribute('light', new T.BufferAttribute(new Uint8Array(shade), 4, true));
  shape.setIndex(index);
  return shape;
}

export async function terrainMeshes() {
  const { rows, about } = await unpacked('reef-ground');
  const rock = await columns(rows,about,2,async () => {});
  return { ...rock, sand:sands(rows,about,2), about:{} };
}

/** Returns { fine(level) }: 2, 1 or 0, how much this computer can draw. */
export async function reefGround(scene, rest = async () => {}) {
  const master = await masterModel('reef-ground');
  if (master) {
    const { shingle } = await import('./reef-shingle.mjs');
    shingle(scene,master.sand);
    const material = await stony();
    for (const shape of Object.values(master)) if (shape.isBufferGeometry) {
      const mesh = new T.Mesh(shape,material);
      mesh.userData.throwsShadow = shape !== master.sand;
      scene.add(mesh);
    }
    return { fine() {} };
  }
  const sculpt = sculptFor('reef-ground');
  const [{ rows, about }, material] = await Promise.all([unpacked('reef-ground', rest), stony()]);
  // All three are made now, so that nothing stops the film when it finds out how fast the computer is.
  const levels = [];
  for (const level of [0,1,2]) {
    const group = new T.Group();
    const rock = await columns(rows, about, level, rest), sand = sands(rows, about, level);
    if (level===2) await sculpt({ ...rock,sand },rest);
    for (const shape of [...rock,sand]) {
      const mesh = new T.Mesh(shape, material);
      mesh.userData.throwsShadow = false;
      group.add(mesh);
    }
    levels.push(group);
    scene.add(group);
    await rest();
  }
  // The plain columns throw the shadows of all. In the picture itself nothing of this one is drawn.
  const caster = new T.Mesh((await columns(rows, about, 0, rest, 1e4))[0], material);
  caster.userData.throwsShadow = true;
  caster.geometry.setDrawRange(0, 0);
  caster.onBeforeShadow = () => caster.geometry.setDrawRange(0, Infinity);
  caster.onAfterShadow = () => caster.geometry.setDrawRange(0, 0);
  scene.add(caster);
  const fine = level => levels.forEach((group, i) => { group.visible = i === level; });
  fine(2);
  return { fine };
}

// The asking stone. tools/models/mind_stone.py says how far its surface stands out at each angle and height; here it becomes a body again.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { root, thinking, thought } from './reef-mind-light.mjs';
import { stony } from './reef-ground.mjs';
import { patched } from './reef-surface.mjs';
import { film } from './light-fineness.mjs';

/** The middle of the stone at a height, as in mind_stone.py. */
const middle = (y, { foot, tall }) => [foot[0]+.9*(y/tall)**2, foot[1]+y, foot[2]-.25*Math.sin(y/tall*3)];

/** All points of the stone, and the way each of them faces, also as a picture. Smaller shapes take only some of the points, but keep all the ways. */
async function points(radii, about, angles, heights, rest) {
  const { around, up } = about, place = new Float32Array(around*up*3), normal = new Float32Array(around*up*3), ways = new Uint8Array(around*up*4);
  for (let j = 0; j < up; j++) {
    const [x,y,z] = middle(heights[j], about);
    for (let i = 0; i < around; i++) {
      const r = radii[j*around+i]/65535*4, at = (j*around+i)*3;
      place[at] = x+Math.sin(angles[i])*r; place[at+1] = y; place[at+2] = z+Math.cos(angles[i])*r;
    }
    if (j % 8 === 0) await rest();
  }
  for (let j = 0; j < up; j++) {
    const under = Math.max(0, j-1)*around, over = Math.min(up-1, j+1)*around;
    for (let i = 0; i < around; i++) {
      const at = j*around+i, a = (j*around+(i+around-1) % around)*3, b = (j*around+(i+1) % around)*3, c = (under+i)*3, d = (over+i)*3;
      const ux = place[b]-place[a], uy = place[b+1]-place[a+1], uz = place[b+2]-place[a+2], vx = place[d]-place[c], vy = place[d+1]-place[c+1], vz = place[d+2]-place[c+2];
      const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx, long = Math.hypot(x, y, z) || 1;
      normal[at*3] = x/long; normal[at*3+1] = y/long; normal[at*3+2] = z/long;
      for (let k = 0; k < 3; k++) ways[at*4+k] = Math.round((normal[at*3+k]*.5+.5)*255);
    }
    if (j % 8 === 0) await rest();
  }
  return { place, normal, ways };
}

function map(values, wide, high) {
  const made = new T.DataTexture(values, wide, high, T.RGBAFormat, T.UnsignedByteType);
  made.wrapS = T.RepeatWrapping;
  made.magFilter = T.LinearFilter;
  made.minFilter = T.LinearMipmapLinearFilter;
  made.generateMipmaps = made.needsUpdate = true;
  made.anisotropy = 8;
  return made;
}

/** The stone with every STEP-th column and every RISE-th row of its points. */
function body({ place, normal }, { around, up }, step, rise) {
  const rows = [...Array(Math.floor((up-1)/rise)).keys()].map(j => j*rise).concat(up-1), columns = around/step+1, many = rows.length*columns, index = [];
  const shape = new T.BufferGeometry(), at = new Float32Array(many*3), ways = new Float32Array(many*3), uv = new Float32Array(many*2), light = new Float32Array(many*4);
  rows.forEach((j, row) => {
    for (let i = 0; i < columns; i++) {
      const from = (j*around+i*step % around)*3, to = row*columns+i;
      at.set(place.subarray(from, from+3), to*3);
      ways.set(normal.subarray(from, from+3), to*3);
      uv.set([(i*step+.5)/around, (j+.5)/up], to*2);
      light.set([.95, .55+.45*Math.max(0, normal[from+1]), 0, .5], to*4);
      if (i < columns-1 && row < rows.length-1) index.push(to, to+1, to+columns, to+columns, to+1, to+columns+1);
    }
  });
  for (const [name, values, size] of [['position', at, 3], ['normal', ways, 3], ['uv', uv, 2], ['light', light, 4]]) shape.setAttribute(name, new T.BufferAttribute(values, size));
  shape.setIndex(index);
  return shape;
}

export async function askingStone(scene, { stone, angles, heights }, radii, shell, rest) {
  const all = await points(radii, stone, angles, heights, rest), warm = { value:new T.Vector4(...stone.at, 0) };
  const material = patched(await stony({ sandy:false }), 'asking stone', {
    uniforms:{ ...thinking, shell:{ value:map(shell, stone.around, stone.up) }, ways:{ value:map(all.ways, stone.around, stone.up) }, warm }, declare:'varying vec2 shellAt;\n', vertex:{ begin_vertex:'shellAt=uv;' },
    fragmentDeclare:thought + 'uniform sampler2D shell,ways; uniform vec4 warm; vec4 grown;',
    fragment:{
      // After the colour of the rock has been found.
      alphamap_fragment:`
        // Nothing grows where wings are laid. The hollows of the relief are dark with age, its edges are polished.
        grown=texture2D(shell,shellAt);
        float touched=exp(-dot(groundAt-warm.xyz,groundAt-warm.xyz)*.22), deep=(1.-smoothstep(.30,.85,grown.a));
        vec3 bare=mix(vec3(.105,.098,.088),vec3(.27,.245,.205),smoothstep(.25,.8,near.a*.6+wide.a*.4))*(.72+.5*crust.a);
        diffuseColor.rgb=mix(diffuseColor.rgb*.8,bare,clamp(.45+.75*touched,0.,.95))*mix(1.,.30,deep);
        rough=mix(rough,.40+.3*near.a,.8*touched*(1.-deep));slope*=mix(.45,.22,touched);`,
      normal_fragment_begin:'normal=normalize((viewMatrix*vec4(texture2D(ways,shellAt).xyz*2.-1.,0.)).xyz);',
      emissivemap_fragment:`
        // Light inside the stone: it comes out where the stone is thin, reddish at the edges as through a hand.
        float thin=smoothstep(.25,.85,near.a*.55+crust.a*.45), spread=grown.g*(.35+.9*thin);
        vec3 run=thoughtAt(vec3(grown.b*${(4/root).toFixed(3)},.9,.5),.5,.45);
        totalEmissiveRadiance+=run*(grown.r*(.35+.9*thin)*.55+spread*vec3(.82,.58,.30)*.6);
        // What the wing asks and what it is told glows in a wide place under it.
        vec3 off=groundAt-warm.xyz; float away=length(off);
        totalEmissiveRadiance+=vec3(1.,.66,.24)*warm.w*exp(-away*away*1.5)*(.2+.8*thin*thin)*(.3+.7*(1.-grown.a)+.5*grown.g);`,
    },
  });
  const forms = [];
  for (const [step, rise] of [[5,7], [3,4], film.ultra ? [1,1] : [2,3]]) { forms.push(body(all, stone, step, rise)); await rest(); }
  const mesh = new T.Mesh(forms[2], material);
  mesh.name = 'mind stone';
  scene.add(mesh);
  /** GLOW: how brightly it answers the wing. */
  return { mesh, material, touch:stone.at, out:[Math.sin(stone.touch[0]), 0, Math.cos(stone.touch[0])], glow(value) { warm.value.w = value; }, draw(fineness) { mesh.geometry = forms[fineness]; } };
}

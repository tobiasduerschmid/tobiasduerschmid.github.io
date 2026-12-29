// The sand that one sees: the bed of js/tide-bed.mjs as a surface of single grains. Coarse dark grains and bits of shell gather in the troughs,
// the finest and palest sand lies on the crests, and the topmost layer slides to and fro with the water.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film } from './light-fineness.mjs';
import { engrave, finishFor } from './surface-detail.mjs';
import { picture } from './assets.mjs';
import { patched } from './reef-surface.mjs';
import { land } from './tide-bed.mjs';

const GRAINS = .16, COARSE = .9;

/** Nets for three finenesses: how many meshes wide, and how small the smallest ones are, in metres. */
const NETS = [[290, .0075], [440, .0052], [520, .0045]], REACH = 150;

/** A net whose meshes are smallest round the middle and grow outwards. */
async function net([mx, mz], [cells, finest], rest) {
  const half = cells/2, stretch = grow => finest/grow*Math.sinh(grow*half);
  let low = 1e-5, high = .1;
  for (let i = 0; i < 60; i++) { const mid = (low + high)/2; if (stretch(mid) < REACH) low = mid; else high = mid; }
  const way = Float32Array.from({ length:cells + 1 }, (_, i) => finest/low*Math.sinh(low*(i - half)));
  const points = new Float32Array(3*(cells + 1)**2), wide = new Float32Array((cells + 1)**2), index = new Uint32Array(6*cells*cells);
  const step = i => finest*Math.cosh(low*(i - half));
  for (let j = 0, k = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++, k++) {
      points[3*k] = mx + way[i]; points[3*k + 2] = mz + way[j];
      wide[k] = Math.max(step(i), step(j));
    }
    await rest();
  }
  // Nearest rows first, so that what is hidden behind a crest is not painted in vain.
  for (let j = 0, k = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++, k += 6) {
      const a = (cells - 1 - j)*(cells + 1) + i, b = a + 1, c = a + cells + 1, d = c + 1;
      index[k] = a; index[k + 1] = index[k + 4] = c; index[k + 2] = index[k + 3] = b; index[k + 5] = d;
    }
    await rest();
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(points, 3));
  shape.setAttribute('wide', new T.BufferAttribute(wide, 1));
  shape.setIndex(new T.BufferAttribute(index, 1));
  return shape;
}

const look = `
  uniform sampler2D grainsForm,grainsTone,coarseForm,coarseTone,kindMap; uniform float swing,sweeps;
  vec3 slopeOfSand; vec4 here; float shine,gleam;
  vec3 sandHere() {
    vec2 p=lies.xz, q=bedPlace(p); here=texture2D(bed,q);
    float around=textureLod(bed,q,bedLod(5.5)).r, high=clamp((here.r-around)/.014,-1.,1.), low=max(-high,0.);
    float metres=distance(lies,cameraPosition), near=(1.-smoothstep(.6,5.,metres));
    // The topmost grains go with the water, most of all on the crests.
    vec2 slid=p-vec2(swing*(.004+.009*max(high,0.)),0.);
    vec2 g=slid/${GRAINS}, g2=mat2(.788,.616,-.616,.788)*slid/${(GRAINS*1.37).toFixed(3)};
    float blend=smoothstep(.35,.65,texture2D(kindMap,p*.71).b);
    vec4 form=texture2D(grainsForm,g); vec3 tone=texture2D(grainsTone,g).rgb;
    #ifndef PLAIN
      form=mix(form,texture2D(grainsForm,g2),blend); tone=mix(tone,texture2D(grainsTone,g2).rgb,blend);
    #endif
    tone=mix(tone,tone*tone*2.6,.45*near);
    vec2 slope=(form.xy-.5)*2.; shine=form.z;
    float wide=texture2D(kindMap,p*.083).b, middle=texture2D(kindMap,mat2(.8,.6,-.6,.8)*p*.37).b;
    // Quartz catches the late sun at the top. Heavier dark grains
    // settle in the hollows where the cool light from above dominates.
    tone*=mix(vec3(.47,.55,.84),vec3(1.20,1.03,.79),smoothstep(-.9,.8,high))*(.71+.35*wide+.27*middle);
    // Heavy pieces stay where the water is slowest.
    vec2 c=p/${COARSE}; vec4 piece=texture2D(coarseForm,c); float many=.10+.62*smoothstep(.15,.9,low)+.22*(middle-.5);
    float lie=smoothstep(1.-many,1.06-many,piece.b)*step(.06,piece.b);
    tone=mix(tone,texture2D(coarseTone,c).rgb,lie); slope=mix(slope,(piece.xy-.5)*1.7,lie); shine=mix(shine,.35,lie);
    ${engrave(`
    // Quartz inclusions slip with the finest grains. Wet glints break
    // along their facets, shell fragments in the lee hold a cooler rim.
    vec3 place=vec3(slid*1580.,.78);
    float facet=mineral(place), cut=seenAt(place)*(1.-lie);
    float quartz=smoothstep(.65,.85,facet)*cut;
    float lip=lie*lineAt(piece.b*153.+dot(p,vec2(680.,1214.)));
    slope+=vec2(facet-.5,mineral(place.yzx)-.5)*.56*cut;
    shine=max(shine,quartz);
    tone*=1.+cut*.43*(facet-.49)+.135*lip;
    tone+=vec3(.058,.077,.092)*quartz;
    `)}
    // The sand just below a crest sees blue skylight but no direct sun.
    tone*=mix(vec3(.57,.82,1.17),vec3(1.),smoothstep(.06,.91,here.a));
    // Where the water has just swept a crest bare, the grains lie close and wet, and mirror the low sun for a moment.
    float swept=.5+.5*sin(sweeps-9.*wide-1.2*middle); gleam=smoothstep(.05,.7,high)*swept*swept*(1.-lie)*(1.-smoothstep(2.,9.,metres));
    slope*=1.-.55*gleam;
    slopeOfSand=vec3(-here.g,1.,-here.b)-vec3(slope.x,0.,slope.y)*mix(.14,.32,near);
    return tone;
  }`;

/** The material of the sand. The PLAIN one lays its grains only once instead of in two mixed sizes. */
function surface(uniforms, plain) {
  const material = new T.MeshStandardMaterial({ roughness:.9, metalness:0, transparent:true });
  if (plain) material.defines.PLAIN = 1;
  patched(material, 'tide sand' + plain, {
    uniforms,
    declare:'varying vec3 lies;\n', vertexDeclare:`attribute float wide;${land}\n`,
    vertex:{ begin_vertex:`
      transformed.y+=textureLod(bed,bedPlace(position.xz),max(log2(wide/.0039),0.)).r+swells(position.xz); lies=transformed;` },
    fragmentDeclare:land + finishFor() + look + '\n',
    fragment:{
      color_fragment:`diffuseColor.rgb=sandHere();
        // Far away the bank dissolves in the water, so that no line shows where the ground ends.
        diffuseColor.a=1.-smoothstep(-.005,.05,normalize(lies-cameraPosition).y);`,
      roughnessmap_fragment:'roughnessFactor=mix(mix(.92,.38,gleam),.27,smoothstep(.79,.98,shine)*(1.-smoothstep(.4,1.8,distance(lies,cameraPosition))));',
      normal_fragment_maps:'normal=normalize(mat3(viewMatrix)*slopeOfSand);',
    },
  });
  const before = material.onBeforeCompile, sunny = 'directLight.color*=sunInWater(vWet);';
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    if (!T.ShaderChunk.lights_fragment_begin.includes(sunny)) throw Error('The light in the water has changed');
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(sunny, sunny + 'directLight.color*=here.a;'));
  };
  return material;
}

export async function createSand(scene, bed, { middle, rest }) {
  const [grainsForm, grainsTone, coarseForm, coarseTone, kindMap] = await Promise.all([picture('tide-grains-form', { flip:false }), picture('tide-grains-tone', { color:true, flip:false }),
    picture('tide-coarse-form', { flip:false }), picture('tide-coarse-tone', { color:true, flip:false }), picture('stuff-sand-kind')]);
  const swing = { value:0 }, sweeps = { value:0 };
  const uniforms = { ...bed.uniforms, swing, sweeps, ...Object.fromEntries(Object.entries({ grainsForm, grainsTone, coarseForm, coarseTone, kindMap }).map(([name, value]) => [name, { value }])) };
  const plain = surface(uniforms, true), full = surface(uniforms, false);
  const nets = [];
  for (const size of film.ultra ? [[1152,.00195]] : NETS) {
    const sand = new T.Mesh(await net(middle, size, rest), size === NETS[0] ? plain : full);
    sand.frustumCulled = false;
    sand.receiveShadow = true;
    nets.push(sand);
  }
  scene.add(...nets);
  return ({ goes, phase }, fineness) => {
    swing.value = goes;
    sweeps.value = phase;
    nets.forEach((sand, i) => { sand.visible = film.ultra || i === fineness; });
  };
}

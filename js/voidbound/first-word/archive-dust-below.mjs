// The dust on the clear floor as one sees it from below, against the light. Between the shots they have gone on wiping, both of them, so there is a large clear place now. Around it nothing ends at a line: each stroke of a glove takes away most of what it
// meets and leaves the rest in fine streaks, so where three of them have gone the glass is clear, where only one has gone a film is left that glows in the lamp, and beyond it lies the dust as it always lay, and lets nothing through.
// There are two such paintings: `dust`, where she has wiped and leans on the glass, and `door`, the floor around the opening, on which both of them kneel.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass } from '../other-astronomers/light-pass.mjs';
import { rods, span, untouched } from './archive-dust-traces.mjs';
import { dustColour } from './archive-regolith.mjs';
import { window_ } from './hall-measures.mjs';

const real = v => Number(v).toFixed(5), pair = v => `vec2(${v.map(real).join(',')})`, degrees = Math.PI/180;
/** The same numbers in every showing, 0 to 1. */
const chance = n => { const x = Math.sin(n*77.3+2.9)*43758.5453; return x-Math.floor(x); };
/** A stroke is an arc around somebody's shoulder: [x and z of the shoulder, how far from it, half as wide as the glove is long], [angles from and to, how much of the dust it takes, a number of its own]. An angle of 0 goes towards us. */
const stroke = (n, [x, z], far, wide, from, to, takes) => ({ where:new T.Vector4(x, z, far, wide), way:new T.Vector4(from*degrees, to*degrees, takes, 13.7*chance(n))});
/** Nobody keeps the shoulder still while wiping, so no two arcs run beside each other. */
const leaning = (n, [x, z], much) => [x+much*(chance(n+.13)-.5), z+much*(chance(n+.47)-.5)];
/** So MANY strokes of her around her shoulder, to and fro, from FAR to near. */
const hers = (many, shoulder, far, step) => Array.from({ length:many }, (_, i) => {
  const late = i/(many-1), reach = 46-9*late+16*(chance(i+.2)-.5), other = 38-4*late+16*(chance(i+.6)-.5);
  return stroke(i, leaning(i, shoulder, .30), far-step*i+.06*(chance(i+.9)-.5), .066+.036*chance(i+.4), i%2 ? -reach : other, i%2 ? other : -reach, .93+.05*chance(i+.8));
});
/** And of him, who wipes towards her. */
const his = (many, shoulder, near) => Array.from({ length:many }, (_, i) => stroke(i+40, leaning(i+40, shoulder, .22), near+.070*i+.05*chance(i+.1), .066+.026*chance(i+.3), 8+16*chance(i+.5), 70+20*chance(i+.7), .93+.05*chance(i+.9)));
/**
 * The paintings: the part of the floor in the x and z of three.js, and in how many places it is kept; the strokes, first his, then hers, and at last some that were only begun;
 * `rests`, where knees, boots and toes press on it, as [x, z, half as long, half as wide, turned by]; `lies`, GLSL for how thick the dust has lain at P, and
 * `beyond`, how thick it is outside of the painting.
 */
const paintings = {
  dust:{
    middle:[-.12, -.15], wide:[1.76, 1.36], places:[1584, 1224],
    // It ends just above her helmet. What is still missing there her glove opens while we look. One stroke goes farther, where her lamp will be at the end.
    strokes:[...his(8, [-.90, -.86], .40), stroke(75, [-.04, -.78], .955, .074, 36, 7, .95), ...hers(17, [-.10, -.80], .87, .034)], rests:[[-.11, -.58, .078, .060, 0], [.37, -.47, .148, .052, 70], [-.92, -.71, .078, .062, 20], [-.41, -.81, .150, .054, 70]],
    lies:'5.5+3.*(cloudy(p*6.)-.5)', beyond:'6.',
  },
  door:{
    middle:[-.10, -.50], wide:[3.40, 2.60], places:[1700, 1300],
    strokes:[...his(7, [-.78, -.95], .30), ...hers(13, [.12, -.98], .80, .036), stroke(81, [.12, -.98], .42, .060, 38, 76, .62), stroke(82, [.12, -.98], .50, .050, 82, 104, .60), stroke(83, [-.78, -.95], .42, .060, -30, -74, .64), stroke(84, [.10, -.96], .30, .050, -60, -96, .5)],
    rests:[[-.035, -.62, .078, .060, 0], [.41, -.40, .150, .052, 78], [.03, -1.00, .046, .056, 0], [-.78, -.63, .078, .062, 25], [-.28, -.53, .150, .054, 62], [-.93, -1.01, .046, .056, 25]],
    // In front of the opening, over us, it is clean but for a breath. Behind it the film gets thicker with every hand's breadth. In the opening there is no glass at all.
    lies:`mix(.004+.016*pow(cloudy(p*vec2(3.,23.)),2.),5.5+3.*(cloudy(p*6.)-.5),smoothstep(.62,1.25,-p.y+.30*(cloudy(p*4.)-.5)+.22*max(0.,abs(p.x+.1)-.75)))*smoothstep(-.004,.010,max(abs(p.x+.02)-.690,abs(p.y+.02)-.310))`, beyond:'(world.z > -.35 ? 0. : 6.)',
  },
};

/** What was there before the first moment that we see from below, and what her palm takes away while we look: how thick the dust is before and after, as light counts it, and when each place changes. */
const painting = ({ middle, wide, strokes, rests, lies }, many) => `
  uniform vec4 where[${strokes.length}], way[${strokes.length}]; uniform vec4 palms[${many}]; uniform float times[${many}]; in vec2 at; out vec4 now; ${untouched}
  const float never=99.; const vec4 rests[${rests.length}]=vec4[${rests.length}](${rests.map(([x, z, a, b]) => `vec4(${[x, z, a, b].map(real).join(',')})`).join(',')}); const vec2 turned[${rests.length}]=vec2[${rests.length}](${rests.map(([, , , , turn]) => pair([Math.sin(turn*degrees), Math.cos(turn*degrees)])).join(',')});
  // How far a place is from the flat hand on a wrist W whose palm lies towards A: below 0 inside.
  float hand(vec2 p,vec2 w,vec2 a) { vec2 d=p-w, q=vec2(dot(d,a),dot(d,vec2(-a.y,a.x))); float far=9.; ${rods.map(([a, b, c, d, r]) => `{ vec2 u=q-${pair([a, b])}, v=${pair([c-a, d-b])}; far=min(far,length(u-v*clamp(dot(u,v)/dot(v,v),0.,1.))-${real(.80*r)}); }`).join(' ')} return far; }
  void main() {
    vec2 p=${pair(middle)}+(at-.5)*${pair(wide)}; float clumps=.7+.6*cloudy(p*31.), thick=${lies};
    for (int i=0;i<${strokes.length};i++) {
      vec2 d=p-where[i].xy; float a=atan(d.x,d.y), v=(a-way[i].x)/(way[i].y-way[i].x), own=way[i].w, far=where[i].z+.022*sin(a*3.1+own)+.009*sin(a*8.3+own*2.), across=(length(d)-far)/where[i].w, long_=abs(way[i].y-way[i].x)*far;
      if (abs(across) > 1.5 || v < -.4 || v > 1.4) continue;
      // The glove lies on the glass with its edges and its seams. What escapes below them stays in streaks, which wander a little.
      float at_=across*where[i].w*1000.+own*40., run=v*long_, streaks=.55*cloudy(vec2(at_*.55,run*5.+own))+.30*cloudy(vec2(at_*1.7,run*9.))+.15*cloudy(vec2(at_*5.,run*17.)), uneven=cloudy(p*17.+own);
      float edge=smoothstep(1.04+.10*(uneven-.5)+.34*(cloudy(p*88.+own)-.5)+.22*(cloudy(p*260.)-.5),.80,abs(across)), sets=smoothstep(-.012,.045,run+.03*(uneven-.5))*smoothstep(-.010,.050,long_-run+.03*(uneven-.5)), takes=edge*sets*way[i].z*(1.-.30*streaks*streaks)*(.93+.07*uneven);
      // What it has pushed aside lies beside the way, and most of it at the end. Where there was little, little is pushed.
      float heap=(exp(-pow((abs(across)-1.08)/.060,2.))*sets*.42*cloudy(p*13.+own*3.)*cloudy(p*13.+own*3.)+exp(-pow((run-long_-.012)/.013,2.))*edge*1.7)*min(1.,thick*1.5+.02);
      thick=thick*(1.-clamp(takes,0.,.985))+heap*(.35+1.3*cloudy(p*vec2(83.,97.)))*step(-.03,run);
    }
    // Where a knee or a boot presses on the glass there is hardly any dust between them, and around it lies what had to go.
    for (int i=0;i<${rests.length};i++) { vec2 d=p-rests[i].xy, q=vec2(dot(d,turned[i]),dot(d,vec2(-turned[i].y,turned[i].x))); float far=(length(q/rests[i].zw)-1.)*rests[i].w+.006*(cloudy(p*60.)-.5); thick=mix(thick,.05+.30*cloudy(p*95.)*cloudy(p*95.),smoothstep(.004,-.006,far))+smoothstep(-.002,.006,far)*exp(-max(0.,far)/.014)*(.25+1.1*cloudy(p*41.)); }
    // Where she leans on the glass nobody has wiped a second time, so there a film is left around her palm. While we look the palm slides, and takes with it what is there.
    if (times[0] > 0.) { vec2 d=p-palms[0].xy-palms[0].zw*.10; float near_=exp(-dot(d,d)/.030); thick+=near_*(.10+.55*pow(cloudy(vec2(dot(d,vec2(.94,.34))*24.,dot(d,vec2(-.34,.94))*150.)),2.)); }
    float after=thick, when_=never;
    // The glove does not take the dust evenly: it leaves streaks along its way, and at the border, where it hardly presses, more of it. The border itself is ragged, because the dust breaks off in clumps.
    float ragged=.006*(cloudy(p*30.)-.5)+.008*(cloudy(p*140.)-.5)+.006*(cloudy(p*420.)-.5);
    for (int i=0;i<${many};i++) {
      if (times[i] < 0.) continue;
      float far=hand(p,palms[i].xy,palms[i].zw)+ragged; if (far < .004 && when_ > 90.) when_=times[i];
      vec2 goes=i+1 < ${many} && times[i+1] > 0. ? palms[i+1].xy-palms[i].xy : palms[i].xy-palms[max(0,i-1)].xy, way_=length(goes) > .002 ? normalize(goes) : palms[i].zw;
      float streaks=cloudy(vec2(dot(p,vec2(-way_.y,way_.x))*170.,dot(p,way_)*7.)), leaves_=.002+.17*pow(streaks,4.)+.05*smoothstep(-.012,.0,far)*cloudy(p*160.);
      after=min(after,thick*mix(1.,leaves_,smoothstep(.005,-.005,far)));
    }
    now=vec4(thick*clumps,after*clumps,when_,1.);
  }`;
/** Her palm at some moments between FROM and TO as [x and z of the wrist, where the fingers point], and the moment, or -1 where it does not touch the glass. */
function palmsOf({ handAt, from, to, touches }) {
  const every = 1/24, moments = Array.from({ length:Math.ceil((to-from)/every)+1 }, (_, i) => from+i*every), hands = moments.map(handAt);
  return {
    palms:hands.map(({ w, p }) => { const [x, z] = [p[0]-w[0], p[2]-w[2]], long = Math.hypot(x, z), scale = long/span; return new T.Vector4(p[0]-x/scale, p[2]-z/scale, x/long, z/long); }),
    times:hands.map(({ p }, i) => p[1] < touches ? moments[i] : -1),
  };
}

/**
 * Lets a THING that adds light tell the lens how sharp it is, see archive-soft.mjs, which asks whether its material writes distances. It really writes none: the corners get dark by them, and every point of writing would stand there as a step before the two.
 */
export function onlyTellsTheLens(thing) {
  thing.onBeforeRender = () => { thing.userData.tells = thing.material.depthWrite; thing.material.depthWrite = false; };
  thing.onAfterRender = () => { thing.material.depthWrite = thing.userData.tells; };
  return thing;
}
/**
 * One of the paintings, not painted yet, as { passes, hang(renderer, tiles) }: the passes can be started before, see archive-programs.mjs. WIPES says, when her palm lies on the glass meanwhile, { handAt, from, to, touches }, where handAt(time) gives wrist and palm as { w, p }.
 * `hang` paints it and hangs it under the floor; TILES are those of archive-regolith.mjs. What it answers has a `root`, `dustOver` for
 * others who have to know where the glass is clear, as { glsl, uniforms }, and `live(after, light, below)` shows it in
 * the light of a lamp over the floor and of one under it.
 */
export function prepareBelow(name, wipes) {
  const about = paintings[name], { strokes } = about, { palms, times } = wipes ? palmsOf(wipes) : { palms:[new T.Vector4()], times:[-1] };
  const painter = pass(painting(about, palms.length), { where:strokes.map(one => one.where), way:strokes.map(one => one.way), palms, times });
  return { passes:[painter], hang:(renderer, tiles) => hung(renderer, about, painter, tiles) };
}
function hung(renderer, { middle, wide, places, beyond }, painter, tiles) {
  const painted = canvas({ generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 });
  painted.setSize(...places);
  painter.draw(renderer, painted);
  renderer.setRenderTarget(null);
  painter.dispose();
  /** For shaders: how thick the dust lies over P, in the x and z of three.js, for the light. */
  const dustOver = `uniform sampler2D painted; uniform float time;
    float dustOver(vec2 p) { vec2 q=(p-${pair(middle)})/${pair(wide)}+.5, rim=smoothstep(vec2(0.),vec2(.05),min(q,1.-q)); vec4 kept=texture2D(painted,q); return mix(${beyond.replaceAll('world.z', 'p.y')},mix(kept.r,kept.g,smoothstep(-.05,.05,time-kept.b)),rim.x*rim.y); }
    // 1 where her glove has taken dust away while we look.
    float freshOver(vec2 p) { vec4 kept=texture2D(painted,(p-${pair(middle)})/${pair(wide)}+.5); return kept.b < 90. ? smoothstep(-.05,.35,time-kept.b)*smoothstep(.6,2.4,kept.r) : 0.; }`;
  const uniforms = { painted:{ value:painted.texture }, dustNear:{ value:tiles.near }, lampAt:{ value:new T.Vector3() }, lamp:{ value:0 }, belowAt:{ value:new T.Vector3() }, below:{ value:0 }, time:{ value:0 } }, shape = new T.PlaneGeometry(2*window_.half, 2*window_.half), root = new T.Group();
  /** It is drawn in two parts, because our lens has to know how far the thick dust is from it: first all that lets nothing through, and at last, over people and night, the thin rest. */
  const materials = [false, true].map(thin => new T.ShaderMaterial({
    uniforms, side:T.DoubleSide, transparent:thin, depthWrite:!thin, premultipliedAlpha:true,
    vertexShader:'varying vec3 world; void main(){ vec4 p=modelMatrix*vec4(position,1.); p.y+=.00025; world=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader:`varying vec3 world; uniform vec3 lampAt, belowAt; uniform float lamp, below; uniform sampler2D dustNear; ${dustOver}
      void main() {
        vec4 grain=texture2D(dustNear,world.xz*4.1667), fine=texture2D(dustNear,world.zx*11.3);
        // How thick it is for the light. One sees through a film between its grains.
        float thick=dustOver(world.xz)*(.40+1.2*grain.b)*(.55+.9*fine.b); if (${thin ? 'thick > 3.2' : 'thick <= 3.2'}) discard;
        vec3 toLamp=lampAt-world, look=normalize(world-cameraPosition), toLock=belowAt-world; float far2=dot(toLamp,toLamp), falls=lamp*max(0.,toLamp.y/sqrt(far2))/(.02+far2), along=dot(normalize(toLamp),look), hides=1.-exp(-thick), lock2=dot(toLock,toLock);
        // Such fine dust throws light mostly onwards. So the film is brightest beside the lamp, and glows around it far out. What comes through a thick layer comes from everywhere.
        float onwards=.46/pow(1.54-1.46*along,1.5), one=thick*exp(-1.15*thick), many=hides*exp(-.62*thick), glow_=falls/(1.+.16*falls), thrown=below*max(0.,-toLock.y/sqrt(lock2))/(.05+lock2);
        gl_FragColor=vec4(vec3(${dustColour.map(real)})*(vec3(1.,.96,.89)*glow_*(.105*onwards*one+.026*many)+vec3(1.,.965,.90)*thrown*.24*hides*(.5+.8*grain.b)+vec3(.044,.100,.270)*(.55*one+.30*many)+vec3(.0070,.0150,.0400)*hides*(.6+.8*fine.b)),hides);
        ${thin ? `// Where the glass has just become clear one sees out again: the light around her lamp, and some stars. They stay where they are in the sky.
        float fresh=freshOver(world.xz); if (fresh > 0.) { vec2 sky=look.xz/look.y*34., cell=floor(sky), own=fract(sin(vec2(dot(cell,vec2(127.1,311.7)),dot(cell,vec2(269.5,183.3))))*43758.5453), off=(fract(sky)-.2-.6*own)/max(fwidth(sky.x),.02); gl_FragColor.rgb+=fresh*(1.-hides)*(vec3(1.,.95,.87)*.006*glow_*(.3+onwards*.05)+vec3(.0012,.0026,.0080)+vec3(.8,.9,1.)*1.6*own.x*own.x*step(.60,own.y)*exp(-dot(off,off)*.7)); }` : ''}
      }`,
  }));
  /** Adds no light. It only says that the lens finds dust here, and not the two behind it: grain by grain, where it is thick enough to hide them. A thin film is as soft as what one sees through it, or their outlines would be torn by it. */
  materials.push(new T.ShaderMaterial({
    uniforms, side:T.DoubleSide, transparent:true, depthWrite:true, blending:T.AdditiveBlending, vertexShader:materials[0].vertexShader,
    fragmentShader:`varying vec3 world; uniform sampler2D dustNear; ${dustOver}
      void main() { float grain=texture2D(dustNear,world.xz*4.1667).b, fine=texture2D(dustNear,world.zx*11.3).b; if (dustOver(world.xz)*(.40+1.2*grain)*(.55+.9*fine) < 1.1) discard; gl_FragColor=vec4(0.); }`,
  }));
  materials.forEach((material, n) => { const one = new T.Mesh(shape, material); one.rotation.x = -Math.PI/2; one.renderOrder = 10*n; root.add(n === 2 ? onlyTellsTheLens(one) : one); });
  return {
    root, dustOver:{ glsl:dustOver, uniforms:{ painted:uniforms.painted, time:uniforms.time } },
    live(after, light, under) {
      uniforms.time.value = after;
      uniforms.lamp.value = light.intensity;
      uniforms.lampAt.value.copy(light.position);
      uniforms.below.value = under?.intensity ?? 0;
      if (under) uniforms.belowAt.value.copy(under.position);
    },
    dispose() { painted.dispose(); shape.dispose(); for (const material of materials) material.dispose(); },
  };
}
